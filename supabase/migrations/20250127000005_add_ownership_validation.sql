-- Update process_trilovation_cost function to handle all-zero ownership case
CREATE OR REPLACE FUNCTION process_trilovation_cost(
    p_trilovation_id UUID,
    p_amount DECIMAL,
    p_date DATE
) RETURNS void AS $$
DECLARE
    v_current_funds DECIMAL;
    v_shortfall DECIMAL;
    v_ticoon_record RECORD;
    v_amount_from_funds DECIMAL;
    v_total_ownership DECIMAL;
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

    -- If there's a shortfall, distribute it to TiCoons
    IF v_shortfall > 0 THEN
        -- Calculate total ownership and count of TiCoons
        SELECT 
            COALESCE(SUM(ownership_percentage), 0),
            COUNT(*)
        INTO v_total_ownership, v_ticoon_count
        FROM ticoon_trilovations
        WHERE trilovation_id = p_trilovation_id;

        -- If total ownership is 0, treat all TiCoons as equal owners
        IF v_total_ownership = 0 THEN
            v_equal_share := v_shortfall / v_ticoon_count;
            
            -- Update each TiCoon's capital with equal share
            UPDATE users u
            SET capital = capital - v_equal_share
            FROM ticoon_trilovations tt
            WHERE tt.trilovation_id = p_trilovation_id
            AND u.id = tt.ticoon_id;
        ELSE
            -- Distribute shortfall based on ownership percentages
            FOR v_ticoon_record IN 
                SELECT 
                    tt.ticoon_id,
                    tt.ownership_percentage
                FROM ticoon_trilovations tt
                WHERE tt.trilovation_id = p_trilovation_id
            LOOP
                -- Deduct proportional shortfall from TiCoon's capital
                UPDATE users
                SET capital = capital - (v_shortfall * v_ticoon_record.ownership_percentage / 100)
                WHERE id = v_ticoon_record.ticoon_id;
            END LOOP;
        END IF;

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