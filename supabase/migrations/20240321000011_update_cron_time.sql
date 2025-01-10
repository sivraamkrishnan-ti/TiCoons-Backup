-- Update the cron schedule to run at 12:45 UTC
SELECT cron.unschedule('process-daily-costs');

SELECT cron.schedule(
    'process-daily-costs',
    '45 12 * * *',
    'SELECT invoke_daily_costs_edge_function()'
); 