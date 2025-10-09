-- Insert sample users
INSERT INTO users (id, email, full_name, role, capital) VALUES
  ('00000000-0000-0000-0000-000000000001', 'demo@example.com', 'Demo User', 'both', 10000),
  ('00000000-0000-0000-0000-000000000002', 'alice@trilogy.com', 'Alice Smith', 'ticoon', 5000),
  ('00000000-0000-0000-0000-000000000003', 'bob@trilogy.com', 'Bob Johnson', 'investor', 50000),
  ('00000000-0000-0000-0000-000000000004', 'carol@trilogy.com', 'Carol Williams', 'both', 25000);

-- Insert sample trilovations and assign CEOs (handling circular dependency)
-- This uses a transaction to handle the circular dependency between trilovations and ticoon_trilovations
DO $$
DECLARE
    ai_assistant_id UUID := '00000000-0000-0000-0000-000000000101';
    smart_home_id UUID := '00000000-0000-0000-0000-000000000102';
    health_monitor_id UUID := '00000000-0000-0000-0000-000000000103';
    alice_id UUID := '00000000-0000-0000-0000-000000000002';
    carol_id UUID := '00000000-0000-0000-0000-000000000004';
    demo_id UUID := '00000000-0000-0000-0000-000000000001';
    alice_ai_relationship_id UUID;
    carol_smart_relationship_id UUID;
    demo_health_relationship_id UUID;
BEGIN
    -- Step 1: Insert trilovations with PAUSED status first (avoids CHECK constraint violation)
    INSERT INTO trilovations (id, name, description, daily_cost, current_funds, total_revenue, status) VALUES
      (ai_assistant_id, 'AI Assistant', 'An AI-powered personal assistant for productivity', 142.86, 10000, 2000, 'PAUSED'),
      (smart_home_id, 'Smart Home Hub', 'Central control system for home automation', 114.29, 8000, 1500, 'PAUSED'),
      (health_monitor_id, 'Health Monitor', 'Wearable device for health tracking', 171.43, 15000, 3000, 'PAUSED');

    -- Step 2: Create ticoon_trilovations relationships and capture the IDs
    INSERT INTO ticoon_trilovations (ticoon_id, trilovation_id) VALUES
      (alice_id, ai_assistant_id) RETURNING id INTO alice_ai_relationship_id;
    
    INSERT INTO ticoon_trilovations (ticoon_id, trilovation_id) VALUES
      (carol_id, smart_home_id) RETURNING id INTO carol_smart_relationship_id;
    
    INSERT INTO ticoon_trilovations (ticoon_id, trilovation_id) VALUES
      (demo_id, health_monitor_id) RETURNING id INTO demo_health_relationship_id;

    -- Step 3: Update trilovations to set CEOs using the relationship IDs
    UPDATE trilovations SET ceo_id = alice_ai_relationship_id WHERE id = ai_assistant_id;
    UPDATE trilovations SET ceo_id = carol_smart_relationship_id WHERE id = smart_home_id;
    UPDATE trilovations SET ceo_id = demo_health_relationship_id WHERE id = health_monitor_id;

    -- Step 4: Now set all trilovations to ACTIVE status (CHECK constraint will pass)
    UPDATE trilovations SET status = 'ACTIVE' WHERE id IN (ai_assistant_id, smart_home_id, health_monitor_id);

    -- Step 5: Verify all ACTIVE trilovations have CEOs
    IF EXISTS (SELECT 1 FROM trilovations WHERE status = 'ACTIVE' AND ceo_id IS NULL) THEN
        RAISE EXCEPTION 'Seed data error: Some ACTIVE trilovations are missing CEOs';
    END IF;

    RAISE NOTICE 'Successfully seeded trilovations with CEOs:';
    RAISE NOTICE '- AI Assistant: CEO is Alice Smith';
    RAISE NOTICE '- Smart Home Hub: CEO is Carol Williams'; 
    RAISE NOTICE '- Health Monitor: CEO is Demo User';
END $$;

-- Add some investments
INSERT INTO investments (investor_id, trilovation_id, amount) VALUES
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000101', 5000),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000101', 2000),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000102', 3000),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000102', 1000);

-- Add transfer records for AI Assistant (single contributor - Alice)
INSERT INTO transfers (id, trilovation_id, user_id, amount, created_at) VALUES
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000002', 500, NOW() - INTERVAL '30 days'),
  ('00000000-0000-0000-0000-000000000202', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000002', 750, NOW() - INTERVAL '20 days'),
  ('00000000-0000-0000-0000-000000000203', '00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-000000000002', 1000, NOW() - INTERVAL '10 days');

-- Add transfer records for Smart Home Hub (two contributors - Carol and Bob)
INSERT INTO transfers (id, trilovation_id, user_id, amount, created_at) VALUES
  -- Carol's transfers (TiCoon/both)
  ('00000000-0000-0000-0000-000000000204', '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-000000000004', 600, NOW() - INTERVAL '25 days'),
  ('00000000-0000-0000-0000-000000000205', '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-000000000004', 800, NOW() - INTERVAL '15 days'),
  -- Bob's transfers (Investor)
  ('00000000-0000-0000-0000-000000000206', '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-000000000003', 1200, NOW() - INTERVAL '20 days'),
  ('00000000-0000-0000-0000-000000000207', '00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-000000000003', 1500, NOW() - INTERVAL '10 days');

-- Add CEO history events to test bankruptcy tracking
-- Simulate that AI Assistant had 2 bankruptcy events and Smart Home Hub had 1
INSERT INTO ceo_history (id, trilovation_id, ticoon_relationship_id, user_id, event_type, event_reason, created_at) VALUES
  -- AI Assistant: First bankruptcy (Alice removed)
  ('00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-000000000101', NULL, '00000000-0000-0000-0000-000000000002', 'REMOVED_BANKRUPTCY', 'Insufficient funds to cover daily costs', NOW() - INTERVAL '15 days'),
  -- AI Assistant: Carol appointed as new CEO
  ('00000000-0000-0000-0000-000000000302', '00000000-0000-0000-0000-000000000101', NULL, '00000000-0000-0000-0000-000000000004', 'APPOINTED', 'Automatic succession after bankruptcy', NOW() - INTERVAL '15 days'),
  -- AI Assistant: Second bankruptcy (Carol removed)
  ('00000000-0000-0000-0000-000000000303', '00000000-0000-0000-0000-000000000101', NULL, '00000000-0000-0000-0000-000000000004', 'REMOVED_BANKRUPTCY', 'Insufficient funds to cover daily costs', NOW() - INTERVAL '8 days'),
  -- AI Assistant: Alice re-appointed as CEO
  ('00000000-0000-0000-0000-000000000304', '00000000-0000-0000-0000-000000000101', NULL, '00000000-0000-0000-0000-000000000002', 'APPOINTED', 'Automatic succession after bankruptcy', NOW() - INTERVAL '8 days'),
  
  -- Smart Home Hub: One bankruptcy event (Carol removed)
  ('00000000-0000-0000-0000-000000000305', '00000000-0000-0000-0000-000000000102', NULL, '00000000-0000-0000-0000-000000000004', 'REMOVED_BANKRUPTCY', 'Insufficient funds to cover daily costs', NOW() - INTERVAL '12 days'),
  -- Smart Home Hub: Demo User appointed as new CEO
  ('00000000-0000-0000-0000-000000000306', '00000000-0000-0000-0000-000000000102', NULL, '00000000-0000-0000-0000-000000000001', 'APPOINTED', 'Automatic succession after bankruptcy', NOW() - INTERVAL '12 days'),
  
  -- Health Monitor: No bankruptcy events (remains stable with Demo User as CEO)
  ('00000000-0000-0000-0000-000000000307', '00000000-0000-0000-0000-000000000103', NULL, '00000000-0000-0000-0000-000000000001', 'APPOINTED', 'Initial CEO appointment', NOW() - INTERVAL '30 days'); 