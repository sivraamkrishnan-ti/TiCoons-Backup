-- Create enum for user roles
CREATE TYPE user_role AS ENUM ('ticoon', 'investor', 'both');

-- Create users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'both',
    capital DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Create trilovations table
CREATE TABLE trilovations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    weekly_cost DECIMAL(10,2) NOT NULL,
    current_funds DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total_revenue DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Create ticoon_trilovations table (mapping TiCoons to their Trilovations)
CREATE TABLE ticoon_trilovations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticoon_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    trilovation_id UUID NOT NULL REFERENCES trilovations(id) ON DELETE CASCADE,
    ownership_percentage DECIMAL(5,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    UNIQUE(ticoon_id, trilovation_id)
);

-- Create investments table
CREATE TABLE investments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    investor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    trilovation_id UUID NOT NULL REFERENCES trilovations(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    investment_date TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Create revenue_entries table
CREATE TABLE revenue_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trilovation_id UUID NOT NULL REFERENCES trilovations(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    entry_date TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Create RLS policies
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE trilovations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticoon_trilovations ENABLE ROW LEVEL SECURITY;
ALTER TABLE investments ENABLE ROW LEVEL SECURITY;
ALTER TABLE revenue_entries ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can view all users" ON users FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can update their own profile" ON users FOR UPDATE TO authenticated USING (auth.uid() = id);

CREATE POLICY "Anyone can view trilovations" ON trilovations FOR SELECT USING (true);
CREATE POLICY "TiCoons can create trilovations" ON trilovations FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND (role = 'ticoon' OR role = 'both'))
);

CREATE POLICY "View ticoon_trilovations" ON ticoon_trilovations FOR SELECT USING (true);
CREATE POLICY "TiCoons can manage their trilovations" ON ticoon_trilovations FOR ALL TO authenticated USING (ticoon_id = auth.uid());

CREATE POLICY "View investments" ON investments FOR SELECT USING (true);
CREATE POLICY "Investors can create investments" ON investments FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND (role = 'investor' OR role = 'both'))
);

CREATE POLICY "View revenue entries" ON revenue_entries FOR SELECT USING (true);
CREATE POLICY "TiCoons can add revenue to their trilovations" ON revenue_entries FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
        SELECT 1 FROM ticoon_trilovations 
        WHERE ticoon_id = auth.uid() 
        AND trilovation_id = revenue_entries.trilovation_id
    )
);

-- Create function to calculate runway
CREATE OR REPLACE FUNCTION calculate_runway(trilovation_id UUID)
RETURNS INTEGER AS $$
DECLARE
    weekly_cost DECIMAL;
    current_funds DECIMAL;
BEGIN
    SELECT t.weekly_cost, t.current_funds
    INTO weekly_cost, current_funds
    FROM trilovations t
    WHERE t.id = trilovation_id;
    
    IF weekly_cost = 0 THEN
        RETURN 0;
    END IF;
    
    RETURN FLOOR(current_funds / weekly_cost)::INTEGER;
END;
$$ LANGUAGE plpgsql; 