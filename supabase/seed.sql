-- Insert sample users
INSERT INTO users (id, email, full_name, role, capital) VALUES
  ('00000000-0000-0000-0000-000000000001', 'demo@example.com', 'Demo User', 'both', 10000),
  ('00000000-0000-0000-0000-000000000002', 'alice@trilogy.com', 'Alice Smith', 'ticoon', 5000),
  ('00000000-0000-0000-0000-000000000003', 'bob@trilogy.com', 'Bob Johnson', 'investor', 50000),
  ('00000000-0000-0000-0000-000000000004', 'carol@trilogy.com', 'Carol Williams', 'both', 25000);

-- Insert sample trilovations
INSERT INTO trilovations (id, name, description, daily_cost, current_funds, total_revenue) VALUES
  ('00000000-0000-0000-0000-000000000101', 'AI Assistant', 'An AI-powered personal assistant for productivity', 142.86, 10000, 2000),
  ('00000000-0000-0000-0000-000000000102', 'Smart Home Hub', 'Central control system for home automation', 114.29, 8000, 1500),
  ('00000000-0000-0000-0000-000000000103', 'Health Monitor', 'Wearable device for health tracking', 171.43, 15000, 3000);

-- Connect TiCoons to their Trilovations
INSERT INTO ticoon_trilovations (ticoon_id, trilovation_id, ownership_percentage) VALUES
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000101', 60),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000102', 80),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000103', 90);

-- Add some investments
INSERT INTO investments (investor_id, trilovation_id, amount, ownership_percentage) VALUES
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000101', 5000, 25),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000101', 2000, 15),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000102', 3000, 15),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000102', 1000, 5); 