-- Update the function to use the working syntax
CREATE OR REPLACE FUNCTION invoke_daily_costs_edge_function()
RETURNS void AS $$
DECLARE
    v_edge_function_url text;
    v_start_time timestamp;
    v_call_number int;
BEGIN
    v_start_time := clock_timestamp();
    
    -- Use direct URL to the edge function
    v_edge_function_url := 'https://iilbnohjtfpsshadysdu.supabase.co/functions/v1/process-daily-costs';
    
    -- Make HTTP request to edge function using the working syntax
    SELECT http_post INTO v_call_number FROM net.http_post(
        url:=v_edge_function_url,
        headers:='{"Content-Type": "application/json", "Authorization": "Bearer 239hn5w67ijnp9nkjn-cron-secret"}'::jsonb,
        body:='{}'::jsonb
    );

    -- Log successful execution
    INSERT INTO function_logs (function_name, success, details)
    VALUES (
        'invoke_daily_costs_edge_function',
        TRUE,
        jsonb_build_object(
            'duration_ms', EXTRACT(EPOCH FROM (clock_timestamp() - v_start_time)) * 1000,
            'call_number', v_call_number,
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