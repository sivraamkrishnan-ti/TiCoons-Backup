-- Add ownership_percentage column to investments table
ALTER TABLE investments
ADD COLUMN ownership_percentage DECIMAL(5,2);

-- Set a default value for existing records (assuming equal distribution among investors per trilovation)
UPDATE investments i
SET ownership_percentage = (
    SELECT 100.0 / COUNT(*)
    FROM investments i2
    WHERE i2.trilovation_id = i.trilovation_id
)
WHERE ownership_percentage IS NULL;

-- Make the column NOT NULL and add the range constraint
ALTER TABLE investments
ALTER COLUMN ownership_percentage SET NOT NULL,
ADD CONSTRAINT ownership_percentage_range CHECK (ownership_percentage > 0 AND ownership_percentage <= 100);

-- Create a function to get total ownership percentage for a trilovation
CREATE OR REPLACE FUNCTION get_total_ownership_percentage(p_trilovation_id UUID)
RETURNS DECIMAL AS $$
DECLARE
    v_total_ownership DECIMAL;
BEGIN
    -- Sum ownership from both investments and ticoon_trilovations
    WITH total_ownership AS (
        SELECT COALESCE(SUM(ownership_percentage), 0) as investment_ownership
        FROM investments
        WHERE trilovation_id = p_trilovation_id
        UNION ALL
        SELECT COALESCE(SUM(ownership_percentage), 0) as ticoon_ownership
        FROM ticoon_trilovations
        WHERE trilovation_id = p_trilovation_id
    )
    SELECT SUM(investment_ownership) INTO v_total_ownership
    FROM total_ownership;

    RETURN COALESCE(v_total_ownership, 0);
END;
$$ LANGUAGE plpgsql;

-- Update make_investment function to handle ownership percentage
CREATE OR REPLACE FUNCTION make_investment(
    p_investor_id UUID,
    p_trilovation_id UUID,
    p_amount DECIMAL,
    p_ownership_percentage DECIMAL
) RETURNS JSONB
SECURITY DEFINER
AS $$
DECLARE
    v_investor_capital DECIMAL;
    v_total_ownership DECIMAL;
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

    -- Validate ownership percentage range
    IF p_ownership_percentage <= 0 OR p_ownership_percentage > 100 THEN
        RAISE EXCEPTION 'Ownership percentage must be between 0 and 100';
    END IF;

    -- Get current total ownership
    SELECT get_total_ownership_percentage(p_trilovation_id) INTO v_total_ownership;

    -- Check if total ownership would exceed 100%
    IF (v_total_ownership + p_ownership_percentage) > 100 THEN
        RAISE EXCEPTION 'Total ownership percentage would exceed 100%%. Current total: %s%%, Requested: %s%%', 
            v_total_ownership::text, 
            p_ownership_percentage::text;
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

        -- Record the investment with ownership percentage
        INSERT INTO investments (
            investor_id, 
            trilovation_id, 
            amount, 
            ownership_percentage
        )
        VALUES (
            p_investor_id, 
            p_trilovation_id, 
            p_amount, 
            p_ownership_percentage
        )
        RETURNING jsonb_build_object(
            'id', id,
            'amount', amount,
            'ownership_percentage', ownership_percentage
        ) INTO v_result;

        RETURN v_result;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to process investment: %', SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql; 