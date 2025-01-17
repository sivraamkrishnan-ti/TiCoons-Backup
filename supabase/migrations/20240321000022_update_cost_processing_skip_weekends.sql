-- Update process_trilovation_cost function to skip weekends
CREATE OR REPLACE FUNCTION process_trilovation_cost(
    p_trilovation_id UUID,
    p_amount DECIMAL,
    p_date DATE
) RETURNS void AS $$
BEGIN
    -- Skip processing if it's a weekend
    IF EXTRACT(DOW FROM p_date) IN (0, 6) THEN
        -- 0 is Sunday, 6 is Saturday
        RETURN;
    END IF;

    -- Update trilovation funds
    UPDATE trilovations
    SET current_funds = current_funds - p_amount
    WHERE id = p_trilovation_id;

    -- Record the cost
    INSERT INTO cost_records (
        trilovation_id,
        amount,
        deduction_date
    ) VALUES (
        p_trilovation_id,
        p_amount,
        p_date
    );

    -- Transaction commits automatically if no errors
END;
$$ LANGUAGE plpgsql; 