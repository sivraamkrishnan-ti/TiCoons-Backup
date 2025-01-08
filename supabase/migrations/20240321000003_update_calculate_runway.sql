-- Update calculate_runway function to return days instead of weeks
CREATE OR REPLACE FUNCTION calculate_runway(trilovation_id UUID)
RETURNS INTEGER AS $$
DECLARE
    daily_cost DECIMAL;
    current_funds DECIMAL;
BEGIN
    SELECT t.daily_cost, t.current_funds
    INTO daily_cost, current_funds
    FROM trilovations t
    WHERE t.id = trilovation_id;
    
    IF daily_cost = 0 THEN
        RETURN 0;
    END IF;
    
    -- Calculate days of runway by dividing current funds by daily cost
    RETURN FLOOR(current_funds / daily_cost)::INTEGER;
END;
$$ LANGUAGE plpgsql; 