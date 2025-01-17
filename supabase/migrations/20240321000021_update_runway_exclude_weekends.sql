-- Update calculate_runway function to only count weekdays
CREATE OR REPLACE FUNCTION calculate_runway_weekdays(trilovation_id UUID)
RETURNS INTEGER AS $$
DECLARE
    daily_cost DECIMAL;
    current_funds DECIMAL;
    remaining_funds DECIMAL;
    weekday_count INTEGER := 0;
    current_check_date DATE;
BEGIN
    -- Get the trilovation data
    SELECT t.daily_cost, t.current_funds
    INTO daily_cost, current_funds
    FROM trilovations t
    WHERE t.id = trilovation_id;
    
    IF daily_cost = 0 THEN
        RETURN 0;
    END IF;
    
    -- Initialize variables
    remaining_funds := current_funds;
    current_check_date := CURRENT_DATE;
    
    -- Keep counting weekdays until we run out of funds
    WHILE remaining_funds >= daily_cost LOOP
        -- Only count and subtract costs on weekdays (1-5, Monday to Friday)
        IF EXTRACT(DOW FROM current_check_date) NOT IN (0, 6) THEN
            remaining_funds := remaining_funds - daily_cost;
            weekday_count := weekday_count + 1;
        END IF;
        
        current_check_date := current_check_date + 1;
    END LOOP;
    
    RETURN weekday_count;
END;
$$ LANGUAGE plpgsql;

-- Drop the old function if it exists
DROP FUNCTION IF EXISTS calculate_runway(UUID); 