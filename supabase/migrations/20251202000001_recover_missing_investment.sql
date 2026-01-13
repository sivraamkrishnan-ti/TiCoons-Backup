-- Function to recover a missing investment record
-- This should be used when capital was deducted but investment record is missing
CREATE OR REPLACE FUNCTION recover_missing_investment(
    p_investor_id UUID,
    p_trilovation_id UUID,
    p_amount DECIMAL,
    p_investment_date TIMESTAMP WITH TIME ZONE DEFAULT NOW()
) RETURNS JSONB
SECURITY DEFINER
AS $$
DECLARE
    v_result JSONB;
    v_existing_investment_count INTEGER;
BEGIN
    -- Check if investment already exists
    SELECT COUNT(*) INTO v_existing_investment_count
    FROM investments
    WHERE investor_id = p_investor_id
    AND trilovation_id = p_trilovation_id
    AND amount = p_amount
    AND status = 'ACTIVE';
    
    IF v_existing_investment_count > 0 THEN
        RAISE EXCEPTION 'Investment record already exists for this user, trilovation, and amount';
    END IF;
    
    -- Insert the missing investment record
    INSERT INTO investments (
        investor_id,
        trilovation_id,
        amount,
        status,
        investment_date
    )
    VALUES (
        p_investor_id,
        p_trilovation_id,
        p_amount,
        'ACTIVE',
        p_investment_date
    )
    RETURNING jsonb_build_object(
        'id', id,
        'investor_id', investor_id,
        'trilovation_id', trilovation_id,
        'amount', amount,
        'status', status,
        'investment_date', investment_date
    ) INTO v_result;
    
    RETURN v_result;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Failed to recover investment: %', SQLERRM;
END;
$$ LANGUAGE plpgsql;
