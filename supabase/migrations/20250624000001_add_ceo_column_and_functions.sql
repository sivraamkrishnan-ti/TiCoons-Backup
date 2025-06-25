-- Migration 1: Add CEO column and core functions
-- This migration adds the basic infrastructure for CEO management without strict constraints

-- Add CEO column to trilovations table with deferrable constraint
-- This allows creating trilovations and ticoon_trilovations in the same transaction
ALTER TABLE trilovations 
ADD COLUMN ceo_id UUID;

-- Add the foreign key constraint as deferrable
ALTER TABLE trilovations 
ADD CONSTRAINT fk_trilovations_ceo_id 
FOREIGN KEY (ceo_id) REFERENCES ticoon_trilovations(id) 
ON DELETE RESTRICT
DEFERRABLE INITIALLY DEFERRED;

-- Create index for performance
CREATE INDEX idx_trilovations_ceo_id ON trilovations(ceo_id);

-- Create unique index to ensure only one Trilovation can reference each ticoon_trilovations record as CEO
-- This prevents the same person from being CEO of multiple Trilovations
CREATE UNIQUE INDEX unique_ceo_per_person 
ON trilovations(ceo_id) 
WHERE ceo_id IS NOT NULL;

-- Core function: Manual CEO transfer between TiCoons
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
    
    -- Perform the transfer
    UPDATE trilovations 
    SET ceo_id = new_ceo_relationship_id
    WHERE id = p_trilovation_id;
    
    RAISE NOTICE 'CEO transferred for Trilovation ID %: "%" → "%"', 
        p_trilovation_id, old_ceo_full_name, new_ceo_full_name;
END;
$$ LANGUAGE plpgsql;

-- Function to appoint the first CEO when creating a Trilovation
CREATE OR REPLACE FUNCTION appoint_initial_ceo(
    p_trilovation_id UUID,
    p_ticoon_id UUID DEFAULT NULL
) RETURNS void AS $$
DECLARE
    ceo_relationship_id UUID;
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
        SELECT tt.id, u.full_name
        INTO ceo_relationship_id, ceo_name
        FROM ticoon_trilovations tt
        JOIN users u ON u.id = tt.ticoon_id
        WHERE tt.trilovation_id = p_trilovation_id
        AND u.role IN ('ticoon', 'both')
        ORDER BY u.full_name ASC
        LIMIT 1;
    ELSE
        -- Use the specified TiCoon
        SELECT tt.id, u.full_name
        INTO ceo_relationship_id, ceo_name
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
    
    RAISE NOTICE 'Initial CEO appointed for Trilovation ID %: "%"', p_trilovation_id, ceo_name;
END;
$$ LANGUAGE plpgsql;

-- Query helper function: Get CEO information for a Trilovation
CREATE OR REPLACE FUNCTION get_trilovation_ceo(p_trilovation_id UUID)
RETURNS TABLE (
    user_id UUID,
    full_name TEXT,
    email TEXT,
    relationship_id UUID,
    appointed_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        u.id,
        u.full_name,
        u.email,
        tt.id,
        tt.created_at
    FROM trilovations t
    JOIN ticoon_trilovations tt ON tt.id = t.ceo_id
    JOIN users u ON u.id = tt.ticoon_id
    WHERE t.id = p_trilovation_id;
END;
$$ LANGUAGE plpgsql;

-- Query helper function: Get all eligible CEO candidates for a Trilovation
CREATE OR REPLACE FUNCTION get_ceo_candidates(p_trilovation_id UUID)
RETURNS TABLE (
    user_id UUID,
    full_name TEXT,
    email TEXT,
    relationship_id UUID,
    is_current_ceo BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        u.id,
        u.full_name,
        u.email,
        tt.id,
        (t.ceo_id = tt.id) as is_current_ceo
    FROM ticoon_trilovations tt
    JOIN users u ON u.id = tt.ticoon_id
    JOIN trilovations t ON t.id = tt.trilovation_id
    WHERE tt.trilovation_id = p_trilovation_id
    AND u.role IN ('ticoon', 'both')
    ORDER BY u.full_name ASC;
END;
$$ LANGUAGE plpgsql;

-- Query helper function: Check if a user is CEO of any ACTIVE Trilovations
CREATE OR REPLACE FUNCTION is_user_ceo_of_active_trilovations(p_user_id UUID)
RETURNS TABLE (
    trilovation_id UUID,
    trilovation_name TEXT,
    relationship_id UUID
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.name,
        tt.id
    FROM trilovations t
    JOIN ticoon_trilovations tt ON tt.id = t.ceo_id
    WHERE tt.ticoon_id = p_user_id
    AND t.status = 'ACTIVE';
END;
$$ LANGUAGE plpgsql;

-- Function to create a new Trilovation with CEO (handles circular dependency)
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
BEGIN
    -- Validate CEO user exists and is a TiCoon
    IF NOT EXISTS (
        SELECT 1 FROM users 
        WHERE id = p_ceo_user_id 
        AND role IN ('ticoon', 'both')
    ) THEN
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

    -- Finally, set the correct status (now that CEO is assigned)
    UPDATE trilovations 
    SET status = p_status
    WHERE id = trilovation_id;

    RETURN trilovation_id;
END;
$$ LANGUAGE plpgsql;

-- Basic validation function (without constraints)
CREATE OR REPLACE FUNCTION validate_ceo_appointment()
RETURNS TRIGGER AS $$
DECLARE
    ticoon_user_id UUID;
    ticoon_role TEXT;
    trilovation_id UUID;
BEGIN
    -- Only validate when CEO is being set
    IF NEW.ceo_id IS NOT NULL THEN
        -- Get the user and trilovation from the ticoon_trilovations record
        SELECT tt.ticoon_id, tt.trilovation_id, u.role
        INTO ticoon_user_id, trilovation_id, ticoon_role
        FROM ticoon_trilovations tt
        JOIN users u ON u.id = tt.ticoon_id
        WHERE tt.id = NEW.ceo_id;
        
        -- Validate the relationship exists
        IF ticoon_user_id IS NULL THEN
            RAISE EXCEPTION 'Invalid CEO appointment: ticoon_trilovations record does not exist';
        END IF;
        
        -- Validate the relationship is for this trilovation
        IF trilovation_id != NEW.id THEN
            RAISE EXCEPTION 'Invalid CEO appointment: TiCoon is not a member of this Trilovation';
        END IF;
        
        -- Validate the user is still a TiCoon
        IF ticoon_role NOT IN ('ticoon', 'both') THEN
            RAISE EXCEPTION 'Invalid CEO appointment: User is not an active TiCoon (current role: %)', ticoon_role;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create basic CEO validation trigger
CREATE TRIGGER validate_ceo_appointment_trigger
    BEFORE INSERT OR UPDATE OF ceo_id ON trilovations
    FOR EACH ROW 
    EXECUTE FUNCTION validate_ceo_appointment();

-- Validation function to check CEO status across all Trilovations
CREATE OR REPLACE FUNCTION validate_all_trilovation_ceos()
RETURNS TABLE (
    trilovation_id UUID,
    trilovation_name TEXT,
    status TEXT,
    issue_description TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.name,
        t.status::TEXT,
        CASE 
            WHEN t.status = 'ACTIVE' AND t.ceo_id IS NULL THEN 
                'ACTIVE Trilovation missing CEO'
            WHEN t.ceo_id IS NOT NULL AND tt.id IS NULL THEN 
                'Invalid CEO reference (relationship does not exist)'
            WHEN t.ceo_id IS NOT NULL AND u.role NOT IN ('ticoon', 'both') THEN 
                'CEO is not an active TiCoon (role: ' || u.role || ')'
            WHEN t.ceo_id IS NOT NULL AND tt.trilovation_id != t.id THEN 
                'CEO relationship belongs to different Trilovation'
            ELSE 
                'OK'
        END as issue_description
    FROM trilovations t
    LEFT JOIN ticoon_trilovations tt ON tt.id = t.ceo_id
    LEFT JOIN users u ON u.id = tt.ticoon_id
    WHERE 
        (t.status = 'ACTIVE' AND t.ceo_id IS NULL) OR
        (t.ceo_id IS NOT NULL AND tt.id IS NULL) OR
        (t.ceo_id IS NOT NULL AND u.role NOT IN ('ticoon', 'both')) OR
        (t.ceo_id IS NOT NULL AND tt.trilovation_id != t.id)
    ORDER BY t.name;
END;
$$ LANGUAGE plpgsql;

-- Create RLS policies for CEO functionality
CREATE POLICY "TiCoons can update CEO in their trilovations" ON trilovations 
    FOR UPDATE TO authenticated 
    USING (
        -- Allow if user is TiCoon who owns the trilovation
        EXISTS (
            SELECT 1 FROM ticoon_trilovations 
            WHERE ticoon_id = auth.uid() 
            AND trilovation_id = trilovations.id
        )
        OR
        -- Allow if user is admin
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE id = auth.uid() 
            AND role = 'admin'
        )
    )
    WITH CHECK (
        -- Same check for updates
        EXISTS (
            SELECT 1 FROM ticoon_trilovations 
            WHERE ticoon_id = auth.uid() 
            AND trilovation_id = trilovations.id
        )
        OR
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE id = auth.uid() 
            AND role = 'admin'
        )
    );
