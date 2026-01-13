-- Update transfer_funds function to also create an investment record
-- This is required because holding sale requests depend on the investments table
CREATE OR REPLACE FUNCTION public.transfer_funds(
  p_trilovation_id UUID,
  p_amount DECIMAL,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_funds DECIMAL;
  v_user_capital DECIMAL;
  v_new_balance DECIMAL;
  v_result JSONB;
  v_investment_id UUID;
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

  -- Calculate what the new balance would be after the transfer
  v_new_balance := v_user_capital - p_amount;

  -- Check if the new balance would go below -30,000
  IF v_new_balance < -30000 THEN
    RAISE EXCEPTION 'Investment exceeds credit limit. Your current balance is $% and you can invest up to $% more (credit limit: -$30,000). You are trying to invest $%.', 
      v_user_capital, (v_user_capital + 30000), p_amount;
  END IF;

  -- Update user capital (subtract the amount)
  UPDATE users
  SET capital = capital - p_amount
  WHERE id = p_user_id;

  -- Update trilovation funds (add the amount)
  UPDATE trilovations
  SET current_funds = current_funds + p_amount
  WHERE id = p_trilovation_id;

  -- Create investment record (required for holding sale requests)
  INSERT INTO investments (
    investor_id,
    trilovation_id,
    amount,
    status
  )
  VALUES (
    p_user_id,
    p_trilovation_id,
    p_amount,
    'ACTIVE'
  )
  RETURNING id INTO v_investment_id;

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
  );

  -- Build result object
  SELECT jsonb_build_object(
    'id', v_investment_id,
    'amount', p_amount,
    'status', 'ACTIVE'
  ) INTO v_result;

  RETURN v_result;
END;
$$;
