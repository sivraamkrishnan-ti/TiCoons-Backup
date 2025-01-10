-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create a function to invoke the edge function
CREATE OR REPLACE FUNCTION invoke_daily_costs_edge_function()
RETURNS void AS $$
DECLARE
    v_project_ref text := current_setting('app.settings.project_ref');
    v_region text := current_setting('app.settings.region');
    v_edge_function_url text;
    v_cron_secret text;
BEGIN
    -- Construct Edge Function URL
    v_edge_function_url := format('https://%s.functions.supabase.%s/process-daily-costs', v_project_ref, v_region);
    
    -- Get cron secret from settings
    v_cron_secret := current_setting('app.settings.cron_secret');
    
    -- Make HTTP request to edge function
    PERFORM net.http_post(
        url := v_edge_function_url,
        headers := jsonb_build_object(
            'Authorization', format('Bearer %s', v_cron_secret),
            'Content-Type', 'application/json'
        ),
        body := '{}'
    );
END;
$$ LANGUAGE plpgsql;

-- Schedule the function to run daily at midnight UTC
SELECT cron.schedule(
    'process-daily-costs',
    '0 0 * * *',
    'SELECT invoke_daily_costs_edge_function()'
); 