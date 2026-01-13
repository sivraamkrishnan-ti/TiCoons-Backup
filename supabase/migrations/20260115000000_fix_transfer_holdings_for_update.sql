-- Fix transfer_holdings function: Remove FOR UPDATE from aggregate query
-- FOR UPDATE cannot be used with aggregate functions like SUM()
-- Locking is already handled by FOR UPDATE in the investment loop

CREATE OR REPLACE FUNCTION transfer_holdings(
    p_request_id UUID
) RETURNS JSONB AS $$
DECLARE
    v_request RECORD;
    v_seller_holdings DECIMAL;
    v_investment RECORD;
    v_remaining_amount DECIMAL;
    v_transfer_amount DECIMAL;
    v_new_investment_id UUID;
    v_total_transferred DECIMAL := 0;
    v_buyer_capital DECIMAL;
    v_new_buyer_balance DECIMAL;
    v_rows_updated INTEGER;
BEGIN
    -- CRITICAL: Lock the request row to prevent concurrent approvals
    -- This ensures only one transaction can process this request
    SELECT * INTO v_request
    FROM holding_sale_requests
    WHERE id = p_request_id
    FOR UPDATE NOWAIT;  -- NOWAIT prevents blocking, fails immediately if locked
    
    -- Verify request is still pending (atomic check after lock)
    IF v_request.status != 'PENDING' THEN
        RAISE EXCEPTION 'Sale request is not pending. Current status: %', v_request.status;
    END IF;
    
    -- Verify seller has enough holdings
    -- NOTE: Removed FOR UPDATE from aggregate query - cannot use FOR UPDATE with SUM()
    -- Locking is handled by FOR UPDATE in the investment loop below
    SELECT COALESCE(SUM(amount), 0)
    INTO v_seller_holdings
    FROM investments
    WHERE investor_id = v_request.seller_id
    AND trilovation_id = v_request.trilovation_id
    AND status = 'ACTIVE';
    
    IF v_seller_holdings < v_request.amount THEN
        RAISE EXCEPTION 'Insufficient holdings. Available: %, Requested: %', 
            v_seller_holdings, v_request.amount;
    END IF;
    
    -- Get and validate buyer's current capital (with lock)
    SELECT capital INTO v_buyer_capital
    FROM users
    WHERE id = v_request.buyer_id
    FOR UPDATE;  -- Lock user row to prevent concurrent capital changes
    
    IF v_buyer_capital IS NULL THEN
        RAISE EXCEPTION 'Buyer not found';
    END IF;
    
    -- Calculate new balance after purchase
    v_new_buyer_balance := v_buyer_capital - v_request.amount;
    
    -- Check if buyer has sufficient capital (respecting -30k credit limit)
    IF v_new_buyer_balance < -30000 THEN
        RAISE EXCEPTION 'Insufficient buyer capital. Available: %, Required: %, Credit limit: -30000', 
            v_buyer_capital, v_request.amount;
    END IF;
    
    -- All validations passed. Now perform atomic transfer.
    -- If any step fails, entire transaction rolls back automatically.
    
    -- Transfer investments (FIFO - oldest first)
    v_remaining_amount := v_request.amount;
    
    FOR v_investment IN
        SELECT * FROM investments
        WHERE investor_id = v_request.seller_id
        AND trilovation_id = v_request.trilovation_id
        AND status = 'ACTIVE'
        ORDER BY investment_date ASC, created_at ASC
        FOR UPDATE  -- Lock each investment row
    LOOP
        EXIT WHEN v_remaining_amount <= 0;
        
        v_transfer_amount := LEAST(v_investment.amount, v_remaining_amount);
        
        -- Create new investment for buyer
        INSERT INTO investments (
            investor_id,
            trilovation_id,
            amount,
            investment_date,
            status
        ) VALUES (
            v_request.buyer_id,
            v_request.trilovation_id,
            v_transfer_amount,
            v_investment.investment_date,
            'ACTIVE'
        ) RETURNING id INTO v_new_investment_id;
        
        -- If partial transfer, create remaining investment for seller
        IF v_transfer_amount < v_investment.amount THEN
            INSERT INTO investments (
                investor_id,
                trilovation_id,
                amount,
                investment_date,
                status
            ) VALUES (
                v_request.seller_id,
                v_request.trilovation_id,
                v_investment.amount - v_transfer_amount,
                v_investment.investment_date,
                'ACTIVE'
            );
        END IF;
        
        -- Mark original as transferred
        UPDATE investments
        SET status = 'TRANSFERRED',
            transferred_to_investment_id = v_new_investment_id
        WHERE id = v_investment.id;
        
        -- Update capital: seller gets money, buyer pays money
        UPDATE users
        SET capital = capital + v_transfer_amount
        WHERE id = v_request.seller_id;
        
        UPDATE users
        SET capital = capital - v_transfer_amount
        WHERE id = v_request.buyer_id;
        
        v_total_transferred := v_total_transferred + v_transfer_amount;
        v_remaining_amount := v_remaining_amount - v_transfer_amount;
    END LOOP;
    
    -- Atomic status update: Only succeeds if still PENDING (prevents double-approval)
    UPDATE holding_sale_requests
    SET status = 'APPROVED',
        updated_at = NOW()
    WHERE id = p_request_id
    AND status = 'PENDING'  -- Critical: Only update if still pending
    RETURNING 1 INTO v_rows_updated;
    
    -- Verify the update succeeded (protects against race conditions)
    IF v_rows_updated = 0 THEN
        RAISE EXCEPTION 'Request status changed during transfer. Transaction rolled back.';
    END IF;
    
    RETURN jsonb_build_object(
        'success', true,
        'amount_transferred', v_total_transferred
    );
    
EXCEPTION
    WHEN SQLSTATE '55P03' THEN
        -- Lock not available - another transaction is processing this request
        RAISE EXCEPTION 'Request is being processed by another transaction. Please try again.';
    WHEN OTHERS THEN
        -- Any other error causes automatic rollback
        RAISE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
