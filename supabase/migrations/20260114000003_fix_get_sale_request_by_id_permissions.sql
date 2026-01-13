-- Ensure get_sale_request_by_id function has proper permissions
-- Grant execute permission to service_role (though SECURITY DEFINER should handle this)
GRANT EXECUTE ON FUNCTION get_sale_request_by_id(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION get_sale_request_by_id(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_sale_request_by_id(UUID) TO anon;

-- Verify the function exists and is correct
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'get_sale_request_by_id' 
        AND pronargs = 1
    ) THEN
        RAISE EXCEPTION 'Function get_sale_request_by_id does not exist';
    END IF;
END $$;
