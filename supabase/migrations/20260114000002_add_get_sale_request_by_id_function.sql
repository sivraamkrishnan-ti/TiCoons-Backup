-- Create a SECURITY DEFINER function to get a single sale request by ID
-- This bypasses RLS policies and allows the API route to fetch sale requests
CREATE OR REPLACE FUNCTION get_sale_request_by_id(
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
