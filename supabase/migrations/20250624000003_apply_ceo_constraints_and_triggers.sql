-- Migration 3: Apply CEO constraints and automatic succession triggers
-- This migration adds the strict constraints and full automatic CEO succession system

-- First, ensure all ACTIVE trilovations have CEOs before applying constraints
-- This is a safety check
DO $$
DECLARE
    missing_ceo_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO missing_ceo_count
    FROM trilovations t
    WHERE t.status = 'ACTIVE' AND t.ceo_id IS NULL;
    
    IF missing_ceo_count > 0 THEN
        RAISE EXCEPTION 'Cannot apply CEO constraints: % ACTIVE trilovations are missing CEOs. Run migration 2 first.', missing_ceo_count;
    END IF;
    
    RAISE NOTICE 'Safety check passed: All ACTIVE trilovations have CEOs assigned.';
END $$;

-- Add constraint for ACTIVE Trilovations to require CEOs
-- Note: CHECK constraints cannot be deferrable, so we handle circular dependency differently
-- The circular dependency is resolved by creating trilovations with non-ACTIVE status first
ALTER TABLE trilovations 
ADD CONSTRAINT active_trilovations_must_have_ceo 
CHECK (status != 'ACTIVE' OR ceo_id IS NOT NULL);

-- Create automatic CEO succession function
CREATE OR REPLACE FUNCTION handle_automatic_ceo_succession()
RETURNS TRIGGER AS $$
DECLARE
    affected_trilovations UUID[];
    current_ceo_name TEXT;
    next_ceo_name TEXT;
    next_ceo_relationship_id UUID;
BEGIN
    -- Determine which trilovations are affected based on the triggering table
    CASE TG_TABLE_NAME
        WHEN 'users' THEN
            -- User role change or deletion - find ACTIVE trilovations where this user is CEO
            SELECT ARRAY_AGG(DISTINCT t.id)
            INTO affected_trilovations
            FROM trilovations t
            JOIN ticoon_trilovations tt ON tt.id = t.ceo_id
            WHERE tt.ticoon_id = COALESCE(NEW.id, OLD.id)
            AND t.status = 'ACTIVE'
            AND (
                -- User role changed away from ticoon
                (TG_OP = 'UPDATE' AND OLD.role IN ('ticoon', 'both') AND NEW.role NOT IN ('ticoon', 'both'))
                OR
                -- User deleted
                (TG_OP = 'DELETE')
            );
            
        WHEN 'ticoon_trilovations' THEN
            -- Direct relationship deletion - check if deleted relationship was CEO
            IF OLD.id IS NOT NULL THEN
                SELECT ARRAY_AGG(DISTINCT t.id)
                INTO affected_trilovations
                FROM trilovations t
                WHERE t.ceo_id = OLD.id
                AND t.status = 'ACTIVE';
            END IF;
            
        ELSE
            -- For other tables, no action needed
            RETURN COALESCE(NEW, OLD);
    END CASE;

    -- Handle each affected trilovation
    IF affected_trilovations IS NOT NULL THEN
        FOR i IN 1..array_length(affected_trilovations, 1)
        LOOP
            DECLARE
                current_trilovation_id UUID := affected_trilovations[i];
                current_trilovation_name TEXT;
            BEGIN
                CONTINUE WHEN current_trilovation_id IS NULL;
                
                -- Get trilovation details for error messages
                SELECT name INTO current_trilovation_name
                FROM trilovations 
                WHERE id = current_trilovation_id;
                
                -- Get current CEO name for logging
                SELECT u.full_name INTO current_ceo_name
                FROM users u
                WHERE u.id = COALESCE(NEW.id, OLD.id);
                
                -- Find the next available CEO (alphabetically, excluding the departing one)
                SELECT tt.id, u.full_name
                INTO next_ceo_relationship_id, next_ceo_name
                FROM ticoon_trilovations tt
                JOIN users u ON u.id = tt.ticoon_id
                WHERE tt.trilovation_id = current_trilovation_id
                AND tt.ticoon_id != COALESCE(NEW.id, OLD.id)  -- Exclude departing CEO
                AND u.role IN ('ticoon', 'both')  -- Must be active TiCoon
                ORDER BY u.full_name ASC  -- Alphabetical order
                LIMIT 1;
                
                -- Check if we found a replacement
                IF next_ceo_relationship_id IS NULL THEN
                    -- No replacement available - prevent the transition
                    RAISE EXCEPTION 'Cannot complete operation: TiCoon "%" is the only member of ACTIVE Trilovation "%" (ID: %). Add another TiCoon to this Trilovation before changing roles or removing the relationship.', 
                        current_ceo_name, current_trilovation_name, current_trilovation_id;
                ELSE
                    -- Automatic succession: appoint the next CEO
                    UPDATE trilovations 
                    SET ceo_id = next_ceo_relationship_id
                    WHERE id = current_trilovation_id;
                    
                    -- Log the succession for audit purposes
                    RAISE NOTICE 'Automatic CEO succession in "%" (ID: %): "%" → "%"', 
                        current_trilovation_name, current_trilovation_id, 
                        current_ceo_name, next_ceo_name;
                END IF;
            END;
        END LOOP;
    END IF;
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create function to prevent removing the last TiCoon from an ACTIVE Trilovation
CREATE OR REPLACE FUNCTION prevent_last_ticoon_removal()
RETURNS TRIGGER AS $$
DECLARE
    remaining_ticoons INTEGER;
    trilovation_name TEXT;
BEGIN
    -- Only check for ACTIVE trilovations
    IF EXISTS (
        SELECT 1 FROM trilovations t
        WHERE t.id = OLD.trilovation_id
        AND t.status = 'ACTIVE'
    ) THEN
        -- Count remaining TiCoons after this removal
        SELECT COUNT(*) INTO remaining_ticoons
        FROM ticoon_trilovations tt 
        JOIN users u ON u.id = tt.ticoon_id
        WHERE tt.trilovation_id = OLD.trilovation_id 
        AND tt.id != OLD.id  -- Exclude the one being removed
        AND u.role IN ('ticoon', 'both');
        
        IF remaining_ticoons = 0 THEN
            SELECT name INTO trilovation_name 
            FROM trilovations 
            WHERE id = OLD.trilovation_id;
            
            RAISE EXCEPTION 'Cannot remove the last TiCoon from ACTIVE Trilovation "%" (ID: %). Change the Trilovation status first or add another TiCoon.', 
                trilovation_name, OLD.trilovation_id;
        END IF;
    END IF;
    
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Create function for safe user role changes with CEO transition handling
CREATE OR REPLACE FUNCTION safe_user_role_change(
    p_user_id UUID,
    p_new_role user_role,
    p_force BOOLEAN DEFAULT FALSE
) RETURNS void AS $$
DECLARE
    current_role user_role;
    ceo_trilovations_count INTEGER;
    ceo_trilovations_names TEXT;
BEGIN
    -- Get current role
    SELECT role INTO current_role FROM users WHERE id = p_user_id;
    
    IF current_role IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;
    
    -- Check if user is currently a TiCoon and will no longer be one
    IF current_role IN ('ticoon', 'both') AND p_new_role NOT IN ('ticoon', 'both') THEN
        -- Check if user is CEO of any ACTIVE Trilovations
        SELECT COUNT(*), STRING_AGG(t.name, ', ')
        INTO ceo_trilovations_count, ceo_trilovations_names
        FROM trilovations t
        JOIN ticoon_trilovations tt ON tt.id = t.ceo_id
        WHERE tt.ticoon_id = p_user_id
        AND t.status = 'ACTIVE';
        
        IF ceo_trilovations_count > 0 THEN
            IF p_force THEN
                RAISE NOTICE 'Forcing role change - automatic CEO succession will occur for: %', ceo_trilovations_names;
            ELSE
                RAISE EXCEPTION 'Cannot change role: User is CEO of % ACTIVE Trilovation(s): %. Use p_force=TRUE to force succession or transfer CEO roles manually first.', 
                    ceo_trilovations_count, ceo_trilovations_names;
            END IF;
        END IF;
    END IF;
    
    -- Perform the role change (triggers will handle CEO succession automatically)
    UPDATE users SET role = p_new_role WHERE id = p_user_id;
    
    RAISE NOTICE 'User role changed from % to %', current_role, p_new_role;
END;
$$ LANGUAGE plpgsql;

-- Install triggers for automatic CEO succession

-- Trigger for user role changes and deletions
CREATE TRIGGER handle_ceo_succession_on_user_changes
    BEFORE UPDATE OF role OR DELETE ON users
    FOR EACH ROW 
    EXECUTE FUNCTION handle_automatic_ceo_succession();

-- Trigger for ticoon_trilovations deletions
CREATE TRIGGER handle_ceo_succession_on_relationship_deletion
    BEFORE DELETE ON ticoon_trilovations
    FOR EACH ROW 
    EXECUTE FUNCTION handle_automatic_ceo_succession();

-- Prevent removing the last TiCoon
CREATE TRIGGER prevent_last_ticoon_removal_trigger
    BEFORE DELETE ON ticoon_trilovations
    FOR EACH ROW 
    EXECUTE FUNCTION prevent_last_ticoon_removal();

-- Run final validation to ensure everything is working correctly
DO $$
DECLARE
    validation_record RECORD;
    issue_count INTEGER := 0;
    trigger_count INTEGER;
    function_count INTEGER;
BEGIN
    RAISE NOTICE 'FINAL VALIDATION: CEO constraint system installation';
    RAISE NOTICE '===================================================';
    
    -- Check for CEO-related issues
    FOR validation_record IN 
        SELECT * FROM validate_all_trilovation_ceos()
    LOOP
        issue_count := issue_count + 1;
        RAISE WARNING 'ISSUE: % (%) - %', 
            validation_record.trilovation_name, 
            validation_record.status,
            validation_record.issue_description;
    END LOOP;
    
    -- Check triggers are installed
    SELECT COUNT(*) INTO trigger_count
    FROM pg_trigger 
    WHERE tgname LIKE '%ceo%';
    
    -- Check functions are installed
    SELECT COUNT(*) INTO function_count
    FROM information_schema.routines 
    WHERE routine_schema = 'public' 
    AND routine_name LIKE '%ceo%';
    
    RAISE NOTICE 'Installed functions: %', function_count;
    RAISE NOTICE 'Installed triggers: %', trigger_count;
    
    IF issue_count = 0 THEN
        RAISE NOTICE 'VALIDATION PASSED: CEO constraint system successfully installed!';
        RAISE NOTICE '';
        RAISE NOTICE 'FEATURES ACTIVE:';
        RAISE NOTICE '- ACTIVE trilovations must have CEOs (database constraint)';
        RAISE NOTICE '- Automatic CEO succession when CEOs leave or change roles';
        RAISE NOTICE '- Prevention of last TiCoon removal from ACTIVE trilovations';  
        RAISE NOTICE '- Manual CEO transfer functions available';
        RAISE NOTICE '- Comprehensive validation and query helpers available';
    ELSE
        RAISE WARNING 'VALIDATION FAILED: Found % issue(s) that need attention.', issue_count;
    END IF;
    
    RAISE NOTICE '===================================================';
END $$; 