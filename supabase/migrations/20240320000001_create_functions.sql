-- Function to make an investment
CREATE OR REPLACE FUNCTION make_investment(
    p_investor_id UUID,
    p_trilovation_id UUID,
    p_amount DECIMAL
) RETURNS void
SECURITY DEFINER
AS $$
DECLARE
    v_investor_capital DECIMAL;
BEGIN
    -- Get investor's current capital
    SELECT capital INTO v_investor_capital
    FROM users
    WHERE id = p_investor_id;

    -- Check if investor has enough capital
    IF v_investor_capital < p_amount THEN
        RAISE EXCEPTION 'Insufficient capital';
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

        -- Record the investment
        INSERT INTO investments (investor_id, trilovation_id, amount)
        VALUES (p_investor_id, p_trilovation_id, p_amount);
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to process investment: %', SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql;

-- Function to record revenue
CREATE OR REPLACE FUNCTION record_revenue(
    p_trilovation_id UUID,
    p_amount DECIMAL
) RETURNS void AS $$
DECLARE
    v_ticoon_record RECORD;
BEGIN
    -- Start transaction
    BEGIN
        -- Add to trilovation's funds and total revenue
        UPDATE trilovations
        SET 
            current_funds = current_funds + p_amount,
            total_revenue = total_revenue + p_amount
        WHERE id = p_trilovation_id;

        -- Record the revenue entry
        INSERT INTO revenue_entries (trilovation_id, amount)
        VALUES (p_trilovation_id, p_amount);

        -- Distribute revenue to TiCoons based on ownership percentage
        FOR v_ticoon_record IN 
            SELECT 
                tt.ticoon_id,
                tt.ownership_percentage
            FROM ticoon_trilovations tt
            WHERE tt.trilovation_id = p_trilovation_id
        LOOP
            UPDATE users
            SET capital = capital + (p_amount * v_ticoon_record.ownership_percentage / 100)
            WHERE id = v_ticoon_record.ticoon_id;
        END LOOP;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to record revenue: %', SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql;

-- Function to process weekly costs
CREATE OR REPLACE FUNCTION process_weekly_costs() RETURNS void AS $$
DECLARE
    v_trilovation RECORD;
BEGIN
    FOR v_trilovation IN 
        SELECT id, weekly_cost, current_funds
        FROM trilovations
        WHERE current_funds >= weekly_cost
    LOOP
        UPDATE trilovations
        SET current_funds = current_funds - weekly_cost
        WHERE id = v_trilovation.id;
    END LOOP;
END;
$$ LANGUAGE plpgsql; 