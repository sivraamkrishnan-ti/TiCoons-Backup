-- Create audit log table
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_name TEXT NOT NULL,
    record_id UUID NOT NULL,
    operation TEXT NOT NULL,
    old_data JSONB,
    new_data JSONB,
    changed_by UUID REFERENCES auth.users(id),
    changed_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    transaction_id BIGINT
);

-- Enable RLS on audit_logs
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Only allow database administrators to view audit logs
CREATE POLICY "Only database administrators can view audit logs" ON audit_logs
    FOR SELECT TO authenticated
    USING (auth.jwt()->>'role' = 'service_role' OR 
           EXISTS (
               SELECT 1 
               FROM pg_user 
               WHERE usename = current_user 
               AND usesuper = true
           ));

-- Explicitly deny all other operations through RLS
CREATE POLICY "No one can modify audit logs" ON audit_logs
    FOR ALL TO authenticated
    USING (false);

-- Create audit trigger function
CREATE OR REPLACE FUNCTION process_audit_trigger()
RETURNS TRIGGER AS $$
DECLARE
    old_data JSONB;
    new_data JSONB;
BEGIN
    -- Get the transaction ID
    -- Convert old/new data to JSONB, excluding system columns
    IF (TG_OP = 'DELETE') THEN
        old_data = to_jsonb(OLD);
        new_data = null;
    ELSIF (TG_OP = 'UPDATE') THEN
        old_data = to_jsonb(OLD);
        new_data = to_jsonb(NEW);
    ELSE
        old_data = null;
        new_data = to_jsonb(NEW);
    END IF;

    -- Remove system columns if they exist
    old_data = CASE WHEN old_data IS NOT NULL THEN 
        old_data - 'created_at' - 'updated_at' 
    ELSE old_data END;
    new_data = CASE WHEN new_data IS NOT NULL THEN 
        new_data - 'created_at' - 'updated_at'
    ELSE new_data END;

    -- Insert audit log entry
    INSERT INTO audit_logs (
        table_name,
        record_id,
        operation,
        old_data,
        new_data,
        changed_by,
        transaction_id
    )
    VALUES (
        TG_TABLE_NAME::TEXT,
        CASE 
            WHEN TG_OP = 'DELETE' THEN (OLD).id
            ELSE (NEW).id
        END,
        TG_OP,
        old_data,
        new_data,
        auth.uid(),
        txid_current()
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create audit triggers for each table
CREATE TRIGGER audit_users_trigger
    AFTER INSERT OR UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION process_audit_trigger();

CREATE TRIGGER audit_trilovations_trigger
    AFTER INSERT OR UPDATE OR DELETE ON trilovations
    FOR EACH ROW EXECUTE FUNCTION process_audit_trigger();

CREATE TRIGGER audit_ticoon_trilovations_trigger
    AFTER INSERT OR UPDATE OR DELETE ON ticoon_trilovations
    FOR EACH ROW EXECUTE FUNCTION process_audit_trigger();

CREATE TRIGGER audit_investments_trigger
    AFTER INSERT OR UPDATE OR DELETE ON investments
    FOR EACH ROW EXECUTE FUNCTION process_audit_trigger();

CREATE TRIGGER audit_revenue_entries_trigger
    AFTER INSERT OR UPDATE OR DELETE ON revenue_entries
    FOR EACH ROW EXECUTE FUNCTION process_audit_trigger();

-- Add index to improve audit log queries
CREATE INDEX idx_audit_logs_table_record ON audit_logs(table_name, record_id);
CREATE INDEX idx_audit_logs_changed_at ON audit_logs(changed_at);
CREATE INDEX idx_audit_logs_changed_by ON audit_logs(changed_by); 