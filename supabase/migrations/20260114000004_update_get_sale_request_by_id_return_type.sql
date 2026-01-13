-- Update get_sale_request_by_id to return SETOF instead of TABLE
-- This matches the pattern used by get_sale_requests which works correctly
DROP FUNCTION IF EXISTS get_sale_request_by_id(UUID);

CREATE FUNCTION get_sale_request_by_id(
    p_request_id UUID
) RETURNS SETOF holding_sale_requests
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT *
    FROM holding_sale_requests
    WHERE id = p_request_id;
END;
$$ LANGUAGE plpgsql;

-- Re-grant permissions
GRANT EXECUTE ON FUNCTION get_sale_request_by_id(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION get_sale_request_by_id(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_sale_request_by_id(UUID) TO anon;
