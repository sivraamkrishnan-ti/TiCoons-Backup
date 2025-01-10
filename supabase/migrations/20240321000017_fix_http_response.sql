-- Update the function to properly handle http response
CREATE OR REPLACE FUNCTION invoke_daily_costs_edge_function()
RETURNS void AS $$
DECLARE
    v_edge_function_url text;
    v_start_time timestamp;
    v_response jsonb;
BEGIN
    v_start_time := clock_timestamp();
    
    -- Use direct URL to the edge function
    v_edge_function_url := 'https://iilbnohjtfpsshadysdu.functions.supabase.co/process-daily-costs';
    
    -- Make HTTP request to edge function
    SELECT response::jsonb INTO v_response FROM net.http_post(
        url := v_edge_function_url,
        headers := jsonb_build_object(
            'Authorization', 'Bearer 239hn5w67ijnp9nkjn-cron-secret',
            'Content-Type', 'application/json'
        ),
        body := '{}'
    );

    -- Log successful execution
    INSERT INTO function_logs (function_name, success, details)
    VALUES (
        'invoke_daily_costs_edge_function',
        TRUE,
        jsonb_build_object(
            'duration_ms', EXTRACT(EPOCH FROM (clock_timestamp() - v_start_time)) * 1000,
            'response', v_response,
            'url', v_edge_function_url
        )
    );

EXCEPTION WHEN OTHERS THEN
    -- Log error
    INSERT INTO function_logs (function_name, success, error_message, details)
    VALUES (
        'invoke_daily_costs_edge_function',
        FALSE,
        SQLERRM,
        jsonb_build_object(
            'duration_ms', EXTRACT(EPOCH FROM (clock_timestamp() - v_start_time)) * 1000,
            'error_detail', SQLSTATE,
            'url', v_edge_function_url
        )
    );
    RAISE;
END;
$$ LANGUAGE plpgsql;

-- Update the cron schedule to run at 13:31 UTC
SELECT cron.unschedule('process-daily-costs');

SELECT cron.schedule(
    'process-daily-costs',
    '31 13 * * *',
    'SELECT invoke_daily_costs_edge_function()'
); 