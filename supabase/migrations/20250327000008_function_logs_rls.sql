-- Enable RLS on function_logs table
ALTER TABLE public.function_logs ENABLE ROW LEVEL SECURITY;

-- Create policy to allow service_role full access
CREATE POLICY function_logs_service_role_policy
    ON public.function_logs
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Revoke all access from public
REVOKE ALL ON public.function_logs FROM PUBLIC;

-- Grant all access to service_role (postgres)
GRANT ALL ON public.function_logs TO service_role;

-- Grant usage on sequence if it exists (assuming id is a sequence)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role; 