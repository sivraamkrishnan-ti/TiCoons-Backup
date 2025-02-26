-- Drop and recreate the view with explicit SECURITY INVOKER
DROP VIEW IF EXISTS recent_function_executions;

CREATE VIEW recent_function_executions
WITH (security_barrier = false, security_invoker = true)
AS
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