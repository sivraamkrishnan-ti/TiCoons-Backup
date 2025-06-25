-- Migration 4: Add CEO history tracking and bankruptcy CEO removal
-- This migration adds comprehensive CEO history tracking and automatic CEO removal on bankruptcy

-- Create enum for CEO event types (consistent with existing codebase pattern)
CREATE TYPE ceo_event_type AS ENUM ('APPOINTED', 'REMOVED_BANKRUPTCY', 'REMOVED_SUCCESSION', 'REMOVED_MANUAL');

-- Create simplified CEO history table - only store essential business data
-- Audit system handles who/when, user names looked up from users table
CREATE TABLE ceo_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trilovation_id UUID NOT NULL REFERENCES trilovations(id) ON DELETE CASCADE,
    ticoon_relationship_id UUID REFERENCES ticoon_trilovations(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    event_type ceo_event_type NOT NULL,
    event_reason TEXT, -- Additional context about the event
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);


-- Add CEO history table to audit system
CREATE TRIGGER audit_ceo_history_trigger
    AFTER INSERT OR UPDATE OR DELETE ON ceo_history
    FOR EACH ROW EXECUTE FUNCTION process_audit_trigger();



-- Enhanced CEO succession function with history logging
CREATE OR REPLACE FUNCTION handle_ceo_succession_with_history(
    p_trilovation_id UUID,
    p_old_ceo_user_id UUID,
    p_event_type TEXT,
    p_event_reason TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
    old_ceo_relationship_id UUID;
    old_ceo_name TEXT;
    next_ceo_relationship_id UUID;
    next_ceo_user_id UUID;
    next_ceo_name TEXT;
    trilovation_name TEXT;
BEGIN
    -- Get trilovation name for logging
    SELECT name INTO trilovation_name
    FROM trilovations 
    WHERE id = p_trilovation_id;
    
    -- Get current CEO details
    SELECT tt.id, u.full_name
    INTO old_ceo_relationship_id, old_ceo_name
    FROM trilovations t
    JOIN ticoon_trilovations tt ON tt.id = t.ceo_id
    JOIN users u ON u.id = tt.ticoon_id
    WHERE t.id = p_trilovation_id;
    
    -- Log the removal event
    IF old_ceo_relationship_id IS NOT NULL THEN
        INSERT INTO ceo_history (
            trilovation_id,
            ticoon_relationship_id,
            user_id,
            event_type,
            event_reason
        ) VALUES (
            p_trilovation_id,
            old_ceo_relationship_id,
            p_old_ceo_user_id,
            p_event_type::ceo_event_type,
            p_event_reason
        );
        
        RAISE NOTICE 'CEO removed from "%" (ID: %): "%" - %', 
            trilovation_name, p_trilovation_id, old_ceo_name, p_event_reason;
    END IF;
    
    -- Find the next available CEO (next alphabetically after the removed one)
    SELECT tt.id, tt.ticoon_id, u.full_name
    INTO next_ceo_relationship_id, next_ceo_user_id, next_ceo_name
    FROM ticoon_trilovations tt
    JOIN users u ON u.id = tt.ticoon_id
    WHERE tt.trilovation_id = p_trilovation_id
    AND tt.ticoon_id != p_old_ceo_user_id  -- Exclude removed CEO
    AND u.role IN ('ticoon', 'both')  -- Must be active TiCoon
    AND u.full_name > (
        -- Get the name of the CEO being removed
        SELECT removed_ceo.full_name 
        FROM users removed_ceo 
        WHERE removed_ceo.id = p_old_ceo_user_id
    )
    ORDER BY u.full_name ASC  -- Next alphabetically after removed CEO
    LIMIT 1;
    
    -- If no one found after the removed CEO, wrap around to the beginning
    IF next_ceo_relationship_id IS NULL THEN
        SELECT tt.id, tt.ticoon_id, u.full_name
        INTO next_ceo_relationship_id, next_ceo_user_id, next_ceo_name
        FROM ticoon_trilovations tt
        JOIN users u ON u.id = tt.ticoon_id
        WHERE tt.trilovation_id = p_trilovation_id
        AND tt.ticoon_id != p_old_ceo_user_id  -- Exclude removed CEO
        AND u.role IN ('ticoon', 'both')  -- Must be active TiCoon
        ORDER BY u.full_name ASC  -- Start from beginning
        LIMIT 1;
    END IF;
    
    -- Check if we found a replacement
    IF next_ceo_relationship_id IS NULL THEN
        -- Handle based on the type of removal
        IF p_event_type = 'REMOVED_BANKRUPTCY' THEN
            -- For bankruptcy: reassign the same person as CEO
            -- This handles the case where there's only one TiCoon in the trilovation
            SELECT tt.id, u.full_name
            INTO next_ceo_relationship_id, next_ceo_name
            FROM ticoon_trilovations tt
            JOIN users u ON u.id = tt.ticoon_id
            WHERE tt.trilovation_id = p_trilovation_id
            AND tt.ticoon_id = p_old_ceo_user_id  -- The same person being removed
            AND u.role IN ('ticoon', 'both');
            
            IF next_ceo_relationship_id IS NOT NULL THEN
                -- Reassign the same person as CEO
                next_ceo_user_id := p_old_ceo_user_id;
                
                RAISE NOTICE 'Only one TiCoon in trilovation "%" - reassigning same person "%" as CEO after bankruptcy removal', 
                    trilovation_name, next_ceo_name;
            ELSE
                -- Truly no eligible TiCoons (shouldn't happen in normal cases)
                RAISE EXCEPTION 'Cannot complete CEO removal: No eligible TiCoons found for ACTIVE Trilovation "%" (ID: %)', 
                    trilovation_name, p_trilovation_id;
            END IF;
        ELSE
            -- For non-bankruptcy removals: prevent the transition with appropriate error
            RAISE EXCEPTION 'Cannot remove the last TiCoon from ACTIVE Trilovation "%" (ID: %). Change the Trilovation status first or add another TiCoon.', 
                trilovation_name, p_trilovation_id;
        END IF;
    END IF;
    
    -- At this point, we have a valid replacement CEO
    -- Appoint the next CEO
    UPDATE trilovations 
    SET ceo_id = next_ceo_relationship_id
    WHERE id = p_trilovation_id;
    
    -- Log the appointment event
    INSERT INTO ceo_history (
        trilovation_id,
        ticoon_relationship_id,
        user_id,
        event_type,
        event_reason
    ) VALUES (
        p_trilovation_id,
        next_ceo_relationship_id,
        next_ceo_user_id,
        'APPOINTED'::ceo_event_type,
        'Automatic succession after ' || LOWER(p_event_type)
    );
    
    -- Log the succession for audit purposes
    RAISE NOTICE 'Automatic CEO succession in "%" (ID: %): "%" → "%"', 
        trilovation_name, p_trilovation_id, old_ceo_name, next_ceo_name;
    
    RETURN next_ceo_relationship_id;
END;
$$ LANGUAGE plpgsql;

-- Function to handle CEO removal on bankruptcy
CREATE OR REPLACE FUNCTION handle_bankruptcy_ceo_removal(
    p_trilovation_id UUID,
    p_shortfall_amount DECIMAL
) RETURNS void AS $$
DECLARE
    current_ceo_user_id UUID;
    trilovation_status trilovation_status;
    trilovation_name TEXT;
BEGIN
    -- Get trilovation status and name for logging
    SELECT status, name INTO trilovation_status, trilovation_name
    FROM trilovations 
    WHERE id = p_trilovation_id;
    
    -- Only remove CEO for ACTIVE trilovations
    IF trilovation_status != 'ACTIVE' THEN
        RAISE NOTICE 'Skipping CEO removal for % trilovation "%" during bankruptcy', 
            trilovation_status, trilovation_name;
        RETURN;
    END IF;
    
    -- Get current CEO
    SELECT tt.ticoon_id INTO current_ceo_user_id
    FROM trilovations t
    JOIN ticoon_trilovations tt ON tt.id = t.ceo_id
    WHERE t.id = p_trilovation_id;
    
    IF current_ceo_user_id IS NULL THEN
        -- No CEO found (shouldn't happen for ACTIVE trilovations, but be safe)
        RAISE WARNING 'ACTIVE Trilovation "%" has no CEO during bankruptcy processing', trilovation_name;
        RETURN;
    END IF;
    
    -- Handle CEO succession due to bankruptcy
    PERFORM handle_ceo_succession_with_history(
        p_trilovation_id,
        current_ceo_user_id,
        'REMOVED_BANKRUPTCY',
        FORMAT('Trilovation went bankrupt with shortfall of $%s', p_shortfall_amount)
    );
    
    RAISE NOTICE 'CEO removed due to bankruptcy in Trilovation "%" (shortfall: $%)', 
        trilovation_name, p_shortfall_amount;
    
END;
$$ LANGUAGE plpgsql;

-- Drop the separate triggers and replace with unified trigger
DROP TRIGGER IF EXISTS handle_ceo_succession_on_relationship_deletion ON ticoon_trilovations;
DROP TRIGGER IF EXISTS prevent_last_ticoon_removal_trigger ON ticoon_trilovations;

-- Create unified trigger function for ticoon_trilovations deletions
CREATE OR REPLACE FUNCTION handle_ticoon_trilovation_deletion()
RETURNS TRIGGER AS $$
DECLARE
    remaining_ticoons INTEGER;
    trilovation_status trilovation_status;
    trilovation_name TEXT;
    is_ceo_relationship BOOLEAN := FALSE;
BEGIN
    -- Only process for ACTIVE trilovations
    SELECT status, name INTO trilovation_status, trilovation_name
    FROM trilovations 
    WHERE id = OLD.trilovation_id;
    
    -- Only check ACTIVE trilovations
    IF trilovation_status != 'ACTIVE' THEN
        RETURN OLD;
    END IF;
    
    -- Check if this relationship is the current CEO
    SELECT EXISTS (
        SELECT 1 FROM trilovations t
        WHERE t.ceo_id = OLD.id
        AND t.status = 'ACTIVE'
    ) INTO is_ceo_relationship;
    
    -- Count remaining TiCoons after this removal
    SELECT COUNT(*) INTO remaining_ticoons
    FROM ticoon_trilovations tt 
    JOIN users u ON u.id = tt.ticoon_id
    WHERE tt.trilovation_id = OLD.trilovation_id 
    AND tt.id != OLD.id  -- Exclude the one being removed
    AND u.role IN ('ticoon', 'both');
    
    -- If removing the last TiCoon, block the operation
    IF remaining_ticoons = 0 THEN
        RAISE EXCEPTION 'Cannot remove the last TiCoon from ACTIVE Trilovation "%" (ID: %). Change the Trilovation status first or add another TiCoon.', 
            trilovation_name, OLD.trilovation_id;
    END IF;
    
    -- If this is a CEO relationship, handle succession
    IF is_ceo_relationship THEN
        PERFORM handle_ceo_succession_with_history(
            OLD.trilovation_id,
            OLD.ticoon_id,
            'REMOVED_SUCCESSION',
            'TiCoon-Trilovation relationship removed'
        );
    END IF;
    
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Install the unified trigger
CREATE TRIGGER handle_ticoon_trilovation_deletion_trigger
    BEFORE DELETE ON ticoon_trilovations
    FOR EACH ROW 
    EXECUTE FUNCTION handle_ticoon_trilovation_deletion();

-- Update the existing CEO succession trigger function to NOT handle ticoon_trilovations
-- (since we now have a dedicated trigger for that)
CREATE OR REPLACE FUNCTION handle_automatic_ceo_succession()
RETURNS TRIGGER AS $$
DECLARE
    affected_trilovations UUID[];
    current_ceo_name TEXT;
    current_user_id UUID;
BEGIN
    -- Only handle users table changes, not ticoon_trilovations
    -- (ticoon_trilovations deletions are handled by the dedicated trigger)
    IF TG_TABLE_NAME != 'users' THEN
        RETURN COALESCE(NEW, OLD);
    END IF;
    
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
    
    current_user_id := COALESCE(NEW.id, OLD.id);
    
    -- Handle each affected trilovation
    IF affected_trilovations IS NOT NULL THEN
        FOR i IN 1..array_length(affected_trilovations, 1)
        LOOP
            DECLARE
                current_trilovation_id UUID := affected_trilovations[i];
                event_reason TEXT;
            BEGIN
                CONTINUE WHEN current_trilovation_id IS NULL;
                
                -- Determine the reason for succession
                IF TG_OP = 'DELETE' THEN
                    event_reason := 'User account deleted';
                ELSE
                    event_reason := FORMAT('User role changed from %s to %s', OLD.role, NEW.role);
                END IF;
                
                -- Handle the succession with history logging
                PERFORM handle_ceo_succession_with_history(
                    current_trilovation_id,
                    current_user_id,
                    'REMOVED_SUCCESSION',
                    event_reason
                );
            END;
        END LOOP;
    END IF;
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Update existing manual CEO transfer function to include history logging
CREATE OR REPLACE FUNCTION transfer_ceo_role(
    p_trilovation_id UUID,
    p_new_ceo_ticoon_id UUID
) RETURNS void AS $$
DECLARE
    old_ceo_relationship_id UUID;
    old_ceo_ticoon_id UUID;
    old_ceo_full_name TEXT;
    new_ceo_relationship_id UUID;
    new_ceo_full_name TEXT;
    new_ceo_role user_role;
BEGIN
    -- Get current CEO details
    SELECT 
        tt.id,
        tt.ticoon_id,
        u.full_name
    INTO old_ceo_relationship_id, old_ceo_ticoon_id, old_ceo_full_name
    FROM trilovations t
    JOIN ticoon_trilovations tt ON tt.id = t.ceo_id
    JOIN users u ON u.id = tt.ticoon_id
    WHERE t.id = p_trilovation_id;
    
    IF old_ceo_ticoon_id IS NULL THEN
        RAISE EXCEPTION 'No current CEO found for Trilovation ID: %', p_trilovation_id;
    END IF;
    
    -- Check if the current CEO is the same as the new CEO
    IF old_ceo_ticoon_id = p_new_ceo_ticoon_id THEN
        RAISE NOTICE 'User is already the CEO of this Trilovation';
        RETURN;
    END IF;
    
    -- Validate new CEO and get their relationship ID
    SELECT 
        tt.id,
        u.full_name,
        u.role
    INTO new_ceo_relationship_id, new_ceo_full_name, new_ceo_role
    FROM ticoon_trilovations tt
    JOIN users u ON u.id = tt.ticoon_id
    WHERE tt.trilovation_id = p_trilovation_id
    AND tt.ticoon_id = p_new_ceo_ticoon_id;
    
    IF new_ceo_relationship_id IS NULL THEN
        RAISE EXCEPTION 'User ID % is not a member of Trilovation ID %', p_new_ceo_ticoon_id, p_trilovation_id;
    END IF;
    
    IF new_ceo_role NOT IN ('ticoon', 'both') THEN
        RAISE EXCEPTION 'User "%" is not an active TiCoon (current role: %)', new_ceo_full_name, new_ceo_role;
    END IF;
    
    -- Log the removal of old CEO
    INSERT INTO ceo_history (
        trilovation_id,
        ticoon_relationship_id,
        user_id,
        event_type,
        event_reason
    ) VALUES (
        p_trilovation_id,
        old_ceo_relationship_id,
        old_ceo_ticoon_id,
        'REMOVED_MANUAL'::ceo_event_type,
        'Manual CEO transfer'
    );
    
    -- Perform the transfer
    UPDATE trilovations 
    SET ceo_id = new_ceo_relationship_id
    WHERE id = p_trilovation_id;
    
    -- Log the appointment of new CEO
    INSERT INTO ceo_history (
        trilovation_id,
        ticoon_relationship_id,
        user_id,
        event_type,
        event_reason
    ) VALUES (
        p_trilovation_id,
        new_ceo_relationship_id,
        p_new_ceo_ticoon_id,
        'APPOINTED'::ceo_event_type,
        'Manual CEO transfer'
    );
    
    RAISE NOTICE 'CEO transferred for Trilovation ID %: "%" → "%"', 
        p_trilovation_id, old_ceo_full_name, new_ceo_full_name;
END;
$$ LANGUAGE plpgsql;

-- Update initial CEO appointment function to include history logging
CREATE OR REPLACE FUNCTION appoint_initial_ceo(
    p_trilovation_id UUID,
    p_ticoon_id UUID DEFAULT NULL
) RETURNS void AS $$
DECLARE
    ceo_relationship_id UUID;
    ceo_user_id UUID;
    ceo_name TEXT;
BEGIN
    -- Check if Trilovation already has a CEO
    IF EXISTS (
        SELECT 1 FROM trilovations 
        WHERE id = p_trilovation_id 
        AND ceo_id IS NOT NULL
    ) THEN
        RAISE NOTICE 'Trilovation already has a CEO assigned';
        RETURN;
    END IF;
    
    -- If no specific TiCoon provided, select first one alphabetically
    IF p_ticoon_id IS NULL THEN
        SELECT tt.id, tt.ticoon_id, u.full_name
        INTO ceo_relationship_id, ceo_user_id, ceo_name
        FROM ticoon_trilovations tt
        JOIN users u ON u.id = tt.ticoon_id
        WHERE tt.trilovation_id = p_trilovation_id
        AND u.role IN ('ticoon', 'both')
        ORDER BY u.full_name ASC
        LIMIT 1;
    ELSE
        -- Use the specified TiCoon
        SELECT tt.id, tt.ticoon_id, u.full_name
        INTO ceo_relationship_id, ceo_user_id, ceo_name
        FROM ticoon_trilovations tt
        JOIN users u ON u.id = tt.ticoon_id
        WHERE tt.trilovation_id = p_trilovation_id
        AND tt.ticoon_id = p_ticoon_id
        AND u.role IN ('ticoon', 'both');
    END IF;
    
    IF ceo_relationship_id IS NULL THEN
        IF p_ticoon_id IS NULL THEN
            RAISE EXCEPTION 'No eligible TiCoons found for Trilovation ID %', p_trilovation_id;
        ELSE
            RAISE EXCEPTION 'Specified user is not an eligible TiCoon for Trilovation ID %', p_trilovation_id;
        END IF;
    END IF;
    
    -- Appoint the CEO
    UPDATE trilovations 
    SET ceo_id = ceo_relationship_id
    WHERE id = p_trilovation_id;
    
    -- Log the initial appointment
    INSERT INTO ceo_history (
        trilovation_id,
        ticoon_relationship_id,
        user_id,
        event_type,
        event_reason
    ) VALUES (
        p_trilovation_id,
        ceo_relationship_id,
        ceo_user_id,
        'APPOINTED'::ceo_event_type,
        'Initial CEO appointment'
    );
    
    RAISE NOTICE 'Initial CEO appointed for Trilovation ID %: "%"', p_trilovation_id, ceo_name;
END;
$$ LANGUAGE plpgsql;

-- Update create_trilovation_with_ceo function to include history logging
CREATE OR REPLACE FUNCTION create_trilovation_with_ceo(
    p_name TEXT,
    p_description TEXT,
    p_status trilovation_status,
    p_ceo_user_id UUID,
    p_daily_cost DECIMAL DEFAULT 0,
    p_current_funds DECIMAL DEFAULT 0
) RETURNS UUID AS $$
DECLARE
    trilovation_id UUID;
    ticoon_trilovation_id UUID;
    temp_status trilovation_status;
    ceo_name TEXT;
BEGIN
    -- Validate CEO user exists and is a TiCoon
    SELECT full_name INTO ceo_name
    FROM users 
    WHERE id = p_ceo_user_id 
    AND role IN ('ticoon', 'both');
    
    IF ceo_name IS NULL THEN
        RAISE EXCEPTION 'Invalid CEO: User % is not an active TiCoon', p_ceo_user_id;
    END IF;

    -- Use temporary status if creating ACTIVE trilovation (to avoid CHECK constraint)
    temp_status := CASE 
        WHEN p_status = 'ACTIVE' THEN 'PAUSED'::trilovation_status 
        ELSE p_status 
    END;

    -- Create trilovation with temporary status first
    INSERT INTO trilovations (name, description, status, daily_cost, current_funds)
    VALUES (p_name, p_description, temp_status, p_daily_cost, p_current_funds)
    RETURNING id INTO trilovation_id;

    -- Create the ticoon_trilovations relationship
    INSERT INTO ticoon_trilovations (trilovation_id, ticoon_id)
    VALUES (trilovation_id, p_ceo_user_id)
    RETURNING id INTO ticoon_trilovation_id;

    -- Update trilovation to set CEO
    UPDATE trilovations 
    SET ceo_id = ticoon_trilovation_id
    WHERE id = trilovation_id;

    -- Log the initial CEO appointment
    INSERT INTO ceo_history (
        trilovation_id,
        ticoon_relationship_id,
        user_id,
        event_type,
        event_reason
    ) VALUES (
        trilovation_id,
        ticoon_trilovation_id,
        p_ceo_user_id,
        'APPOINTED'::ceo_event_type,
        'Initial CEO appointment during trilovation creation'
    );

    -- Finally, set the correct status (now that CEO is assigned)
    UPDATE trilovations 
    SET status = p_status
    WHERE id = trilovation_id;

    RAISE NOTICE 'Trilovation "%" created with initial CEO: "%"', p_name, ceo_name;

    RETURN trilovation_id;
END;
$$ LANGUAGE plpgsql;

-- Enhanced process_trilovation_cost function with bankruptcy CEO removal
CREATE OR REPLACE FUNCTION process_trilovation_cost(
    p_trilovation_id UUID,
    p_amount DECIMAL,
    p_date DATE
) RETURNS void AS $$
DECLARE
    v_current_funds DECIMAL;
    v_shortfall DECIMAL;
    v_amount_from_funds DECIMAL;
    v_ticoon_count INTEGER;
    v_equal_share DECIMAL;
    v_ticoon RECORD;
BEGIN
    -- Validate amount is not negative
    IF p_amount < 0 THEN
        RAISE EXCEPTION 'Amount must not be negative' USING ERRCODE = '22003';
    END IF;

    -- Return early if amount is zero
    IF p_amount = 0 THEN
        RETURN;
    END IF;

    -- Validate trilovation exists
    IF NOT EXISTS (SELECT 1 FROM trilovations WHERE id = p_trilovation_id) THEN
        RAISE EXCEPTION 'trilovation not found';
    END IF;

    -- Validate TiCoons exist for this trilovation
    IF NOT EXISTS (
        SELECT 1 FROM ticoon_trilovations
        WHERE trilovation_id = p_trilovation_id
    ) THEN
        RAISE EXCEPTION 'No associated TiCoons found for trilovation';
    END IF;

    -- Skip processing if it's a weekend
    IF EXTRACT(DOW FROM p_date) IN (0, 6) THEN
        -- 0 is Sunday, 6 is Saturday
        RETURN;
    END IF;
    
    -- Get current funds
    SELECT current_funds INTO v_current_funds
    FROM trilovations
    WHERE id = p_trilovation_id;

    -- Calculate how much can be covered by funds and how much is shortfall
    IF v_current_funds >= p_amount THEN
        v_amount_from_funds := p_amount;
        v_shortfall := 0;
    ELSE
        v_amount_from_funds := v_current_funds;
        v_shortfall := p_amount - v_current_funds;
    END IF;

    -- Handle amount from funds
    IF v_amount_from_funds > 0 THEN
        -- Update trilovation funds
        UPDATE trilovations
        SET current_funds = current_funds - v_amount_from_funds
        WHERE id = p_trilovation_id;

        -- Record the cost from funds
        INSERT INTO cost_records (
            trilovation_id,
            amount,
            deduction_date
        ) VALUES (
            p_trilovation_id,
            v_amount_from_funds,
            p_date
        );
    END IF;

    -- If there's a shortfall, handle bankruptcy and distribute costs to TiCoons
    IF v_shortfall > 0 THEN
        -- *** BANKRUPTCY DETECTED - HANDLE CEO REMOVAL ***
        PERFORM handle_bankruptcy_ceo_removal(p_trilovation_id, v_shortfall);
        
        -- Get count of TiCoons
        SELECT COUNT(*)
        INTO v_ticoon_count
        FROM ticoon_trilovations
        WHERE trilovation_id = p_trilovation_id;

        -- Calculate equal share
        v_equal_share := v_shortfall / v_ticoon_count;
        
        -- Update each TiCoon's capital with equal share and create transfer records
        FOR v_ticoon IN (
            SELECT tt.ticoon_id
            FROM ticoon_trilovations tt
            WHERE tt.trilovation_id = p_trilovation_id
        ) LOOP
            -- Update TiCoon's capital
            UPDATE users
            SET capital = capital - v_equal_share
            WHERE id = v_ticoon.ticoon_id;

            -- Create transfer record for each TiCoon's contribution
            INSERT INTO transfers (
                trilovation_id,
                user_id,
                amount,
                created_at
            ) VALUES (
                p_trilovation_id,
                v_ticoon.ticoon_id,
                v_equal_share,
                NOW()
            );
        END LOOP;

        -- Record the shortfall as a separate cost record
        INSERT INTO cost_records (
            trilovation_id,
            amount,
            deduction_date
        ) VALUES (
            p_trilovation_id,
            v_shortfall,
            p_date
        );
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Query helper function: Get CEO history for a Trilovation
CREATE OR REPLACE FUNCTION get_trilovation_ceo_history(p_trilovation_id UUID)
RETURNS TABLE (
    id UUID,
    user_id UUID,
    user_full_name TEXT,
    event_type TEXT,
    event_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE,
    changed_by UUID,
    changed_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ch.id,
        ch.user_id,
        u.full_name as user_full_name,
        ch.event_type,
        ch.event_reason,
        ch.created_at,
        al.changed_by,
        al.changed_at
    FROM ceo_history ch
    LEFT JOIN users u ON u.id = ch.user_id
    LEFT JOIN audit_logs al ON al.table_name = 'ceo_history' AND al.record_id = ch.id AND al.operation = 'INSERT'
    WHERE ch.trilovation_id = p_trilovation_id
    ORDER BY ch.created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Query helper function: Get all CEO changes for a user
CREATE OR REPLACE FUNCTION get_user_ceo_history(p_user_id UUID)
RETURNS TABLE (
    id UUID,
    trilovation_id UUID,
    trilovation_name TEXT,
    event_type TEXT,
    event_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE,
    changed_by UUID,
    changed_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ch.id,
        ch.trilovation_id,
        t.name,
        ch.event_type,
        ch.event_reason,
        ch.created_at,
        al.changed_by,
        al.changed_at
    FROM ceo_history ch
    JOIN trilovations t ON t.id = ch.trilovation_id
    LEFT JOIN audit_logs al ON al.table_name = 'ceo_history' AND al.record_id = ch.id AND al.operation = 'INSERT'
    WHERE ch.user_id = p_user_id
    ORDER BY ch.created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Query helper function: Get recent CEO events across all trilovations
CREATE OR REPLACE FUNCTION get_recent_ceo_events(p_limit INTEGER DEFAULT 50)
RETURNS TABLE (
    id UUID,
    trilovation_id UUID,
    trilovation_name TEXT,
    user_full_name TEXT,
    event_type TEXT,
    event_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE,
    changed_by UUID,
    changed_by_name TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ch.id,
        ch.trilovation_id,
        t.name,
        u.full_name,
        ch.event_type,
        ch.event_reason,
        ch.created_at,
        al.changed_by,
        changer.full_name as changed_by_name
    FROM ceo_history ch
    JOIN trilovations t ON t.id = ch.trilovation_id
    LEFT JOIN users u ON u.id = ch.user_id
    LEFT JOIN audit_logs al ON al.table_name = 'ceo_history' AND al.record_id = ch.id AND al.operation = 'INSERT'
    LEFT JOIN users changer ON changer.id = al.changed_by
    ORDER BY ch.created_at DESC
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql;

-- Set up RLS policies for CEO history table
ALTER TABLE ceo_history ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view CEO history for trilovations they're associated with
CREATE POLICY "Users can view ceo_history for their trilovations" ON ceo_history 
    FOR SELECT TO authenticated 
    USING (
        -- Allow if user is associated with the trilovation
        EXISTS (
            SELECT 1 FROM ticoon_trilovations 
            WHERE ticoon_id = auth.uid() 
            AND trilovation_id = ceo_history.trilovation_id
        )
        OR
        -- Allow if user is admin
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE id = auth.uid() 
            AND role = 'admin'
        )
    );

-- Policy: Only system functions can insert CEO history records
CREATE POLICY "Only system can insert ceo_history" ON ceo_history 
    FOR INSERT TO authenticated 
    WITH CHECK (false); -- Prevents direct inserts, only function calls allowed

-- Final validation and summary
DO $$
DECLARE
    table_count INTEGER;
    function_count INTEGER;
    trigger_count INTEGER;
BEGIN
    RAISE NOTICE 'CEO HISTORY AND BANKRUPTCY REMOVAL SYSTEM INSTALLATION';
    RAISE NOTICE '========================================================';
    
    -- Check table creation
    SELECT COUNT(*) INTO table_count
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'ceo_history';
    
    -- Check functions are installed
    SELECT COUNT(*) INTO function_count
    FROM information_schema.routines 
    WHERE routine_schema = 'public' 
    AND routine_name LIKE '%ceo%history%' OR routine_name LIKE '%bankruptcy%';
    
    -- Check triggers are still working
    SELECT COUNT(*) INTO trigger_count
    FROM pg_trigger 
    WHERE tgname LIKE '%ceo%';
    
    RAISE NOTICE 'CEO history table created: %', (table_count > 0);
    RAISE NOTICE 'New CEO functions installed: %', function_count;
    RAISE NOTICE 'CEO triggers active: %', trigger_count;
    
    RAISE NOTICE '';
    RAISE NOTICE 'NEW FEATURES ACTIVE:';
    RAISE NOTICE '- CEO history tracking for all appointments and removals';
    RAISE NOTICE '- Automatic CEO removal on trilovation bankruptcy';
    RAISE NOTICE '- Enhanced CEO succession with detailed event logging';
    RAISE NOTICE '- Query functions for CEO history analysis';
    RAISE NOTICE '- Full audit integration (who/when captured automatically)';
    RAISE NOTICE '';
    RAISE NOTICE 'BANKRUPTCY RULE: When process_trilovation_cost() detects a shortfall,';
    RAISE NOTICE 'the current CEO is automatically removed and replaced with the next';
    RAISE NOTICE 'available TiCoon (alphabetically) before TiCoons pay the shortfall.';
    RAISE NOTICE '';
    RAISE NOTICE 'AUDIT INTEGRATION:';
    RAISE NOTICE '- All CEO history changes captured in audit_logs table';
    RAISE NOTICE '- Who made changes: audit_logs.changed_by';
    RAISE NOTICE '- When changes were made: audit_logs.changed_at';
    RAISE NOTICE '- User names looked up live from users table';
    RAISE NOTICE '========================================================';
END $$;