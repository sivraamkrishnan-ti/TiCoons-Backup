-- First, add the column as nullable
ALTER TABLE public.transfers
ADD COLUMN investor_id UUID REFERENCES users(id);

-- If there are any existing records, you might want to delete them since they're not valid anymore
DELETE FROM public.transfers;

-- Now make the column NOT NULL
ALTER TABLE public.transfers
ALTER COLUMN investor_id SET NOT NULL;

-- Drop and recreate the transfer_funds function with investor_id
CREATE OR REPLACE FUNCTION public.transfer_funds(
  p_trilovation_id UUID,
  p_amount DECIMAL,
  p_investor_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_funds DECIMAL;
  v_investor_capital DECIMAL;
  v_result JSONB;
BEGIN
  -- Get current funds and investor capital
  SELECT current_funds INTO v_current_funds
  FROM trilovations
  WHERE id = p_trilovation_id;

  SELECT capital INTO v_investor_capital
  FROM users
  WHERE id = p_investor_id;

  IF v_current_funds IS NULL THEN
    RAISE EXCEPTION 'Trilovation not found';
  END IF;

  IF v_investor_capital IS NULL THEN
    RAISE EXCEPTION 'Investor not found';
  END IF;

  -- Check if there are sufficient funds in investor's capital
  IF v_investor_capital < p_amount THEN
    RAISE EXCEPTION 'Insufficient funds. Available: $%, Requested: $%', v_investor_capital, p_amount;
  END IF;

  -- Update investor capital (subtract the amount)
  UPDATE users
  SET capital = capital - p_amount
  WHERE id = p_investor_id;

  -- Update trilovation funds (add the amount)
  UPDATE trilovations
  SET current_funds = current_funds + p_amount
  WHERE id = p_trilovation_id
  RETURNING jsonb_build_object(
    'id', id,
    'current_funds', current_funds
  ) INTO v_result;

  -- Record the transfer in a new transfers table
  INSERT INTO transfers (
    trilovation_id,
    investor_id,
    amount,
    created_at
  ) VALUES (
    p_trilovation_id,
    p_investor_id,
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