-- Update make_investment function to auto-create user if they don't exist
-- This handles the case where database was reset but user is still authenticated
CREATE OR REPLACE FUNCTION make_investment(
    p_investor_id UUID,
    p_trilovation_id UUID,
    p_amount DECIMAL
) RETURNS JSONB
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_investor_capital DECIMAL;
    v_result JSONB;
    v_investment_id UUID;
    v_auth_user_email TEXT;
    v_auth_user_name TEXT;
BEGIN
    -- Get investor's current capital, or create user if they don't exist
    SELECT capital INTO v_investor_capital
    FROM users
    WHERE id = p_investor_id;

    -- If user doesn't exist, try to create them from auth.users
    IF v_investor_capital IS NULL THEN
        -- Get user info from auth.users
        SELECT email, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1))
        INTO v_auth_user_email, v_auth_user_name
        FROM auth.users
        WHERE id = p_investor_id;

        -- If auth user exists, create the public.users record
        IF v_auth_user_email IS NOT NULL THEN
            INSERT INTO users (id, email, full_name, role, capital)
            VALUES (
                p_investor_id,
                v_auth_user_email,
                v_auth_user_name,
                'watcher',  -- Default role
                10000       -- Default starting capital
            )
            ON CONFLICT (id) DO NOTHING
            RETURNING capital INTO v_investor_capital;

            -- If still NULL after insert attempt, user creation failed
            IF v_investor_capital IS NULL THEN
                SELECT capital INTO v_investor_capital
                FROM users
                WHERE id = p_investor_id;
            END IF;
        END IF;

        -- If still NULL, user doesn't exist in auth either
        IF v_investor_capital IS NULL THEN
            RAISE EXCEPTION 'User not found. Please sign out and sign back in to create your user profile.';
        END IF;
    END IF;

    -- Check if investor has enough capital
    IF v_investor_capital < p_amount THEN
        RAISE EXCEPTION 'Insufficient capital. Available: %s, Required: %s', v_investor_capital::text, p_amount::text;
    END IF;

    -- Deduct from investor's capital
    UPDATE users
    SET capital = capital - p_amount
    WHERE id = p_investor_id;

    -- Add to trilovation's funds
    UPDATE trilovations
    SET current_funds = current_funds + p_amount
    WHERE id = p_trilovation_id;

    -- Record the investment with explicit status
    INSERT INTO investments (
        investor_id, 
        trilovation_id, 
        amount,
        status
    )
    VALUES (
        p_investor_id, 
        p_trilovation_id, 
        p_amount,
        'ACTIVE'
    )
    RETURNING id INTO v_investment_id;

    -- Build result object
    SELECT jsonb_build_object(
        'id', v_investment_id,
        'amount', p_amount,
        'status', 'ACTIVE'
    ) INTO v_result;

    RETURN v_result;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Failed to process investment: %', SQLERRM;
END;
$$ LANGUAGE plpgsql;
