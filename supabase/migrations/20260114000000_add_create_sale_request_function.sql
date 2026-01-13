-- Create a SECURITY DEFINER function to create sale requests
-- This bypasses RLS policies and allows the API route to insert sale requests
CREATE OR REPLACE FUNCTION create_sale_request(
    p_seller_id UUID,
    p_buyer_id UUID,
    p_trilovation_id UUID,
    p_amount DECIMAL
) RETURNS JSONB
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sale_request_id UUID;
    v_result JSONB;
BEGIN
    -- Validate inputs
    IF p_seller_id IS NULL OR p_buyer_id IS NULL OR p_trilovation_id IS NULL OR p_amount IS NULL THEN
        RAISE EXCEPTION 'All parameters are required';
    END IF;

    IF p_amount <= 0 THEN
        RAISE EXCEPTION 'Amount must be greater than 0';
    END IF;

    IF p_seller_id = p_buyer_id THEN
        RAISE EXCEPTION 'Cannot create sale request to yourself';
    END IF;

    -- Insert the sale request (bypasses RLS due to SECURITY DEFINER)
    INSERT INTO holding_sale_requests (
        seller_id,
        buyer_id,
        trilovation_id,
        amount,
        status
    )
    VALUES (
        p_seller_id,
        p_buyer_id,
        p_trilovation_id,
        p_amount,
        'PENDING'
    )
    RETURNING id INTO v_sale_request_id;

    -- Build result object
    SELECT jsonb_build_object(
        'id', v_sale_request_id,
        'seller_id', p_seller_id,
        'buyer_id', p_buyer_id,
        'trilovation_id', p_trilovation_id,
        'amount', p_amount,
        'status', 'PENDING'
    ) INTO v_result;

    RETURN v_result;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Failed to create sale request: %', SQLERRM;
END;
$$ LANGUAGE plpgsql;
