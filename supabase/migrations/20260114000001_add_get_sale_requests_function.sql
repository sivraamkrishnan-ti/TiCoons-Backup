-- Create a SECURITY DEFINER function to get sale requests
-- This bypasses RLS policies and allows the API route to fetch sale requests
CREATE OR REPLACE FUNCTION get_sale_requests(
    p_user_id UUID,
    p_status TEXT DEFAULT NULL,
    p_role TEXT DEFAULT NULL
) RETURNS TABLE (
    id UUID,
    seller_id UUID,
    buyer_id UUID,
    trilovation_id UUID,
    amount DECIMAL,
    status holding_sale_status,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
)
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        hsr.id,
        hsr.seller_id,
        hsr.buyer_id,
        hsr.trilovation_id,
        hsr.amount,
        hsr.status,
        hsr.created_at,
        hsr.updated_at
    FROM holding_sale_requests hsr
    WHERE (
        -- Filter by role if provided
        CASE 
            WHEN p_role = 'seller' THEN hsr.seller_id = p_user_id
            WHEN p_role = 'buyer' THEN hsr.buyer_id = p_user_id
            ELSE (hsr.seller_id = p_user_id OR hsr.buyer_id = p_user_id)
        END
    )
    AND (
        -- Filter by status if provided
        CASE 
            WHEN p_status IS NOT NULL THEN hsr.status::TEXT = p_status
            ELSE TRUE
        END
    )
    ORDER BY hsr.created_at DESC;
END;
$$ LANGUAGE plpgsql;
