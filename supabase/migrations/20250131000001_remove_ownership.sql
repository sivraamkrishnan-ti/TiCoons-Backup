-- Remove ownership columns and constraints
ALTER TABLE investments DROP COLUMN ownership_percentage;
ALTER TABLE ticoon_trilovations DROP COLUMN ownership_percentage;

-- Drop existing functions first
DROP FUNCTION IF EXISTS get_total_ownership_percentage(UUID);
DROP FUNCTION IF EXISTS make_investment(UUID, UUID, DECIMAL, DECIMAL) CASCADE;
DROP FUNCTION IF EXISTS make_investment(UUID, UUID, DECIMAL) CASCADE;
DROP FUNCTION IF EXISTS process_trilovation_cost(UUID, DECIMAL, DATE);
DROP FUNCTION IF EXISTS record_revenue(UUID, DECIMAL);

-- Update process_trilovation_cost function to use equal distribution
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

    -- Calculate how much we can take from funds
    v_amount_from_funds := LEAST(v_current_funds, p_amount);
    -- Calculate shortfall if any
    v_shortfall := p_amount - v_amount_from_funds;

    -- Use available funds first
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

    -- If there's a shortfall, distribute it equally among TiCoons
    IF v_shortfall > 0 THEN
        -- Get count of TiCoons
        SELECT COUNT(*)
        INTO v_ticoon_count
        FROM ticoon_trilovations
        WHERE trilovation_id = p_trilovation_id;

        -- Calculate equal share
        v_equal_share := v_shortfall / v_ticoon_count;
        
        -- Update each TiCoon's capital with equal share
        UPDATE users u
        SET capital = capital - v_equal_share
        FROM ticoon_trilovations tt
        WHERE tt.trilovation_id = p_trilovation_id
        AND u.id = tt.ticoon_id;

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

-- Update make_investment function to remove ownership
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

        -- Record the investment without ownership percentage
        INSERT INTO investments (
            investor_id, 
            trilovation_id, 
            amount
        )
        VALUES (
            p_investor_id, 
            p_trilovation_id, 
            p_amount
        )
        RETURNING jsonb_build_object(
            'id', id,
            'amount', amount
        ) INTO v_result;

        RETURN v_result;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to process investment: %', SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql;

-- Update record_revenue function to use equal distribution
CREATE OR REPLACE FUNCTION record_revenue(
    p_trilovation_id UUID,
    p_amount DECIMAL
) RETURNS void AS $$
DECLARE
    v_ticoon_count INTEGER;
    v_equal_share DECIMAL;
BEGIN
    -- Get count of TiCoons
    SELECT COUNT(*)
    INTO v_ticoon_count
    FROM ticoon_trilovations
    WHERE trilovation_id = p_trilovation_id;

    -- Calculate equal share
    v_equal_share := p_amount / v_ticoon_count;

    -- Distribute revenue equally to all TiCoons
    UPDATE users u
    SET capital = capital + v_equal_share
    FROM ticoon_trilovations tt
    WHERE tt.trilovation_id = p_trilovation_id
    AND u.id = tt.ticoon_id;

    -- Record the revenue
    INSERT INTO revenue_records (
        trilovation_id,
        amount,
        record_date
    ) VALUES (
        p_trilovation_id,
        p_amount,
        CURRENT_DATE
    );
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Failed to record revenue: %', SQLERRM;
END;
$$ LANGUAGE plpgsql; 