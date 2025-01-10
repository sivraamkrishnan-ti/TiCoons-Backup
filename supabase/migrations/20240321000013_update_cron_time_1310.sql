-- Update the cron schedule to run at 13:10 UTC
SELECT cron.unschedule('process-daily-costs');

SELECT cron.schedule(
    'process-daily-costs',
    '10 13 * * *',
    'SELECT invoke_daily_costs_edge_function()'
); 