-- Create a table to store function execution logs
CREATE TABLE IF NOT EXISTS function_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    function_name TEXT NOT NULL,
    execution_time TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    success BOOLEAN NOT NULL,
    error_message TEXT,
    details JSONB
);

-- Add logging to our daily costs function
CREATE OR REPLACE FUNCTION invoke_daily_costs_edge_function()
RETURNS void AS $$
DECLARE
    v_project_ref text := current_setting('app.settings.project_ref');
    v_region text := current_setting('app.settings.region');
    v_edge_function_url text;
    v_cron_secret text;
    v_start_time timestamp;
    v_response_status int;
BEGIN
    v_start_time := clock_timestamp();
    
    -- Construct Edge Function URL
    v_edge_function_url := format('https://%s.functions.supabase.%s/process-daily-costs', v_project_ref, v_region);
    
    -- Get cron secret from settings
    v_cron_secret := current_setting('app.settings.cron_secret');
    
    -- Make HTTP request to edge function
    SELECT status INTO v_response_status FROM net.http_post(
        url := v_edge_function_url,
        headers := jsonb_build_object(
            'Authorization', format('Bearer %s', v_cron_secret),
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
            'response_status', v_response_status,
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
            'error_detail', SQLSTATE
        )
    );
    RAISE;
END;
$$ LANGUAGE plpgsql;

-- Create a view to see recent function executions
CREATE OR REPLACE VIEW recent_function_executions AS
SELECT 
    function_name,
    execution_time,
    success,
    error_message,
    details,
    details->>'duration_ms' as duration_ms
FROM function_logs
ORDER BY execution_time DESC
LIMIT 100;

-- Function to view recent executions
CREATE OR REPLACE FUNCTION get_recent_executions(
    p_function_name TEXT DEFAULT NULL,
    p_hours INT DEFAULT 24
)
RETURNS TABLE (
    function_name TEXT,
    execution_time TIMESTAMP WITH TIME ZONE,
    success BOOLEAN,
    error_message TEXT,
    duration_ms TEXT,
    details JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        l.function_name,
        l.execution_time,
        l.success,
        l.error_message,
        l.details->>'duration_ms',
        l.details
    FROM function_logs l
    WHERE (p_function_name IS NULL OR l.function_name = p_function_name)
    AND l.execution_time >= NOW() - (p_hours || ' hours')::interval
    ORDER BY l.execution_time DESC;
END;
$$ LANGUAGE plpgsql; 