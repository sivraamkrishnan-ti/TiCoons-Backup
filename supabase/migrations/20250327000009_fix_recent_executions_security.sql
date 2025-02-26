-- Drop the existing view
DROP VIEW IF EXISTS recent_function_executions;

-- Recreate the view with explicit SECURITY INVOKER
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

-- Enable RLS on function_logs table
ALTER TABLE function_logs ENABLE ROW LEVEL SECURITY;

-- Create policies for function_logs - only postgres and supabase_admin can read
CREATE POLICY "Allow read access to DB admins only" ON function_logs
    FOR SELECT
    USING (current_user = 'postgres' OR current_user = 'supabase_admin');

-- Only allow system processes to insert logs
CREATE POLICY "Allow insert for system processes" ON function_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.jwt()->>'role' = 'service_role' OR auth.jwt()->>'role' = 'postgres');

COMMENT ON VIEW recent_function_executions IS 'View showing the 100 most recent function executions, accessible only by database administrators'; 