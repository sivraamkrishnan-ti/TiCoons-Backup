-- Update transfer_funds function to auto-create user if they don't exist
-- This handles the case where database was reset but user is still authenticated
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
  v_auth_user_email TEXT;
  v_auth_user_name TEXT;
BEGIN
  -- Get current funds
  SELECT current_funds INTO v_current_funds
  FROM trilovations
  WHERE id = p_trilovation_id;

  IF v_current_funds IS NULL THEN
    RAISE EXCEPTION 'Trilovation not found';
  END IF;

  -- Get user capital, or create user if they don't exist
  SELECT capital INTO v_user_capital
  FROM users
  WHERE id = p_user_id;

  -- If user doesn't exist, try to create them from auth.users
  IF v_user_capital IS NULL THEN
    -- Get user info from auth.users
    SELECT email, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1))
    INTO v_auth_user_email, v_auth_user_name
    FROM auth.users
    WHERE id = p_user_id;

    -- If auth user exists, create the public.users record
    IF v_auth_user_email IS NOT NULL THEN
      INSERT INTO users (id, email, full_name, role, capital)
      VALUES (
        p_user_id,
        v_auth_user_email,
        v_auth_user_name,
        'watcher',  -- Default role
        10000       -- Default starting capital
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING capital INTO v_user_capital;

      -- If still NULL after insert attempt, user creation failed
      IF v_user_capital IS NULL THEN
        SELECT capital INTO v_user_capital
        FROM users
        WHERE id = p_user_id;
      END IF;
    END IF;

    -- If still NULL, user doesn't exist in auth either
    IF v_user_capital IS NULL THEN
      RAISE EXCEPTION 'User not found. Please sign out and sign back in to create your user profile.';
    END IF;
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
