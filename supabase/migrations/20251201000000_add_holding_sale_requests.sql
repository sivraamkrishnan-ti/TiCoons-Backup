-- Create enum for holding sale request status
CREATE TYPE holding_sale_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- Create holding_sale_requests table
CREATE TABLE holding_sale_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    trilovation_id UUID NOT NULL REFERENCES trilovations(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    status holding_sale_status NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    CONSTRAINT positive_amount CHECK (amount > 0),
    CONSTRAINT different_users CHECK (seller_id != buyer_id)
);

CREATE INDEX idx_holding_sale_requests_seller ON holding_sale_requests(seller_id);
CREATE INDEX idx_holding_sale_requests_buyer ON holding_sale_requests(buyer_id);
CREATE INDEX idx_holding_sale_requests_status ON holding_sale_requests(status);

-- Create enum for investment status
CREATE TYPE investment_status AS ENUM ('ACTIVE', 'TRANSFERRED');

-- Modify investments table to add status tracking
ALTER TABLE investments 
ADD COLUMN status investment_status NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN transferred_to_investment_id UUID REFERENCES investments(id);

CREATE INDEX idx_investments_status ON investments(status);
CREATE INDEX idx_investments_investor_trilovation ON investments(investor_id, trilovation_id) WHERE status = 'ACTIVE';

-- Function to calculate user holdings
CREATE OR REPLACE FUNCTION get_user_holdings(
    p_user_id UUID,
    p_trilovation_id UUID
) RETURNS DECIMAL AS $$
DECLARE
    v_total_holdings DECIMAL;
BEGIN
    SELECT COALESCE(SUM(amount), 0)
    INTO v_total_holdings
    FROM investments
    WHERE investor_id = p_user_id
    AND trilovation_id = p_trilovation_id
    AND status = 'ACTIVE';
    
    RETURN v_total_holdings;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to transfer holdings with transaction safety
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
    
    -- Verify seller has enough holdings (with lock on investments)
    SELECT COALESCE(SUM(amount), 0)
    INTO v_seller_holdings
    FROM investments
    WHERE investor_id = v_request.seller_id
    AND trilovation_id = v_request.trilovation_id
    AND status = 'ACTIVE'
    FOR UPDATE;  -- Lock investments to prevent concurrent transfers
    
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

-- Enable RLS on holding_sale_requests
ALTER TABLE holding_sale_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policies for holding_sale_requests
-- Sellers can view their own requests
CREATE POLICY "Users can view their sale requests" ON holding_sale_requests
    FOR SELECT
    TO authenticated
    USING (seller_id = auth.uid() OR buyer_id = auth.uid());

-- Sellers can create requests
CREATE POLICY "Users can create sale requests" ON holding_sale_requests
    FOR INSERT
    TO authenticated
    WITH CHECK (seller_id = auth.uid());

-- Buyers can update (approve/reject) requests
CREATE POLICY "Buyers can update sale requests" ON holding_sale_requests
    FOR UPDATE
    TO authenticated
    USING (buyer_id = auth.uid() AND status = 'PENDING');
