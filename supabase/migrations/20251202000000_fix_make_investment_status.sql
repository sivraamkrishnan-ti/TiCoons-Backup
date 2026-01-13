-- Fix make_investment function to explicitly set status column
CREATE OR REPLACE FUNCTION make_investment(
    p_investor_id UUID,
    p_trilovation_id UUID,
    p_amount DECIMAL
) RETURNS JSONB
SECURITY DEFINER
AS $$
DECLARE
    v_investor_capital DECIMAL;
    v_result JSONB;
BEGIN
    -- Get investor's current capital
    SELECT capital INTO v_investor_capital
    FROM users
    WHERE id = p_investor_id;

    -- Check if investor has enough capital
    IF v_investor_capital < p_amount THEN
        RAISE EXCEPTION 'Insufficient capital. Available: %s, Required: %s', v_investor_capital::text, p_amount::text;
    END IF;

    -- Start transaction
    BEGIN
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
        RETURNING jsonb_build_object(
            'id', id,
            'amount', amount,
            'status', status
        ) INTO v_result;

        RETURN v_result;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to process investment: %', SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql;
