-- Rename investor_id to user_id in transfers table
ALTER TABLE transfers 
RENAME COLUMN investor_id TO user_id;

-- Drop the existing function first
DROP FUNCTION IF EXISTS public.transfer_funds(UUID, DECIMAL, UUID);

-- Create the new function with user_id
CREATE OR REPLACE FUNCTION public.transfer_funds(
  p_trilovation_id UUID,
  p_amount DECIMAL,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_funds DECIMAL;
  v_user_capital DECIMAL;
  v_result JSONB;
BEGIN
  -- Get current funds and user capital
  SELECT current_funds INTO v_current_funds
  FROM trilovations
  WHERE id = p_trilovation_id;

  SELECT capital INTO v_user_capital
  FROM users
  WHERE id = p_user_id;

  IF v_current_funds IS NULL THEN
    RAISE EXCEPTION 'Trilovation not found';
  END IF;

  IF v_user_capital IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  -- Check if there are sufficient funds in user's capital
  IF v_user_capital < p_amount THEN
    RAISE EXCEPTION 'Insufficient funds. Available: $%, Requested: $%', v_user_capital, p_amount;
  END IF;

  -- Update user capital (subtract the amount)
  UPDATE users
  SET capital = capital - p_amount
  WHERE id = p_user_id;

  -- Update trilovation funds (add the amount)
  UPDATE trilovations
  SET current_funds = current_funds + p_amount
  WHERE id = p_trilovation_id
  RETURNING jsonb_build_object(
    'id', id,
    'current_funds', current_funds
  ) INTO v_result;

  -- Record the transfer
  INSERT INTO transfers (
    trilovation_id,
    user_id,
    amount,
    created_at
  ) VALUES (
    p_trilovation_id,
    p_user_id,
    p_amount,
    NOW()
  )
  RETURNING jsonb_build_object(
    'id', id,
    'amount', amount
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- Drop the existing process_trilovation_cost function first
DROP FUNCTION IF EXISTS process_trilovation_cost(UUID, DECIMAL, DATE);

-- Update process_trilovation_cost function to create transfer records
CREATE OR REPLACE FUNCTION process_trilovation_cost(
    p_trilovation_id UUID,
    p_amount DECIMAL,
    p_date DATE
) RETURNS void AS $$
DECLARE
    v_current_funds DECIMAL;
    v_shortfall DECIMAL;
    v_amount_from_funds DECIMAL;
    v_ticoon_count INTEGER;
    v_equal_share DECIMAL;
    v_ticoon RECORD;
BEGIN
    -- Validate amount is not negative
    IF p_amount < 0 THEN
        RAISE EXCEPTION 'Amount must not be negative' USING ERRCODE = '22003';
    END IF;

    -- Return early if amount is zero
    IF p_amount = 0 THEN
        RETURN;
    END IF;

    -- Validate trilovation exists
    IF NOT EXISTS (SELECT 1 FROM trilovations WHERE id = p_trilovation_id) THEN
        RAISE EXCEPTION 'trilovation not found';
    END IF;

    -- Validate TiCoons exist for this trilovation
    IF NOT EXISTS (
        SELECT 1 FROM ticoon_trilovations
        WHERE trilovation_id = p_trilovation_id
    ) THEN
        RAISE EXCEPTION 'No associated TiCoons found for trilovation';
    END IF;

    -- Skip processing if it's a weekend
    IF EXTRACT(DOW FROM p_date) IN (0, 6) THEN
        -- 0 is Sunday, 6 is Saturday
        RETURN;
    END IF;
    
    -- Get current funds
    SELECT current_funds INTO v_current_funds
    FROM trilovations
    WHERE id = p_trilovation_id;

    -- Calculate how much can be covered by funds and how much is shortfall
    IF v_current_funds >= p_amount THEN
        v_amount_from_funds := p_amount;
        v_shortfall := 0;
    ELSE
        v_amount_from_funds := v_current_funds;
        v_shortfall := p_amount - v_current_funds;
    END IF;

    -- Handle amount from funds
    IF v_amount_from_funds > 0 THEN
        -- Update trilovation funds
        UPDATE trilovations
        SET current_funds = current_funds - v_amount_from_funds
        WHERE id = p_trilovation_id;

        -- Record the cost from funds
        INSERT INTO cost_records (
            trilovation_id,
            amount,
            deduction_date
        ) VALUES (
            p_trilovation_id,
            v_amount_from_funds,
            p_date
        );
    END IF;

    -- If there's a shortfall, distribute it to TiCoons
    IF v_shortfall > 0 THEN
        -- Get count of TiCoons
        SELECT COUNT(*)
        INTO v_ticoon_count
        FROM ticoon_trilovations
        WHERE trilovation_id = p_trilovation_id;

        -- Calculate equal share
        v_equal_share := v_shortfall / v_ticoon_count;
        
        -- Update each TiCoon's capital with equal share and create transfer records
        FOR v_ticoon IN (
            SELECT tt.ticoon_id
            FROM ticoon_trilovations tt
            WHERE tt.trilovation_id = p_trilovation_id
        ) LOOP
            -- Update TiCoon's capital
            UPDATE users
            SET capital = capital - v_equal_share
            WHERE id = v_ticoon.ticoon_id;

            -- Create transfer record for each TiCoon's contribution
            INSERT INTO transfers (
                trilovation_id,
                user_id,
                amount,
                created_at
            ) VALUES (
                p_trilovation_id,
                v_ticoon.ticoon_id,
                v_equal_share,
                NOW()
            );
        END LOOP;

        -- Record the shortfall as a separate cost record
        INSERT INTO cost_records (
            trilovation_id,
            amount,
            deduction_date
        ) VALUES (
            p_trilovation_id,
            v_shortfall,
            p_date
        );
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Update foreign key name
ALTER TABLE transfers 
DROP CONSTRAINT transfers_investor_id_fkey,
ADD CONSTRAINT transfers_user_id_fkey 
    FOREIGN KEY (user_id) 
    REFERENCES users(id);

-- Update RLS policies (recreate them with new column name)
DROP POLICY IF EXISTS "Anyone can view transfers" ON public.transfers;
DROP POLICY IF EXISTS "Authenticated users can create transfers" ON public.transfers;

CREATE POLICY "Anyone can view transfers" ON public.transfers
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can create transfers" ON public.transfers
  FOR INSERT
  TO authenticated
  WITH CHECK (true); 