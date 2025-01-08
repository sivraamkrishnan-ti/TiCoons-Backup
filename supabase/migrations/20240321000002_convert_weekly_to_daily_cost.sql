-- Update process_weekly_costs function to use daily costs
CREATE OR REPLACE FUNCTION process_weekly_costs() RETURNS void AS $$
DECLARE
    v_trilovation RECORD;
BEGIN
    FOR v_trilovation IN 
        SELECT id, daily_cost * 7 as weekly_cost, current_funds
        FROM trilovations
        WHERE current_funds >= (daily_cost * 7)
    LOOP
        UPDATE trilovations
        SET current_funds = current_funds - (daily_cost * 7)
        WHERE id = v_trilovation.id;
    END LOOP;
END;
$$ LANGUAGE plpgsql; 