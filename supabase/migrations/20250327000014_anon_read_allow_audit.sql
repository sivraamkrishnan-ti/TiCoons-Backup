
-- Drop any existing read policy on audit_log table
DROP POLICY IF EXISTS "Anyone can view audit logs" ON public.audit_logs;

-- Create new policy to allow anyone to view audit logs (including anonymous users)
CREATE POLICY "Anyone can view audit logs" ON public.audit_logs
  FOR SELECT
  USING (true);
