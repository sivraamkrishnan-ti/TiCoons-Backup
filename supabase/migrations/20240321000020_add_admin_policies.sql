-- Update existing policies to include admin role

-- Users table policies
DROP POLICY IF EXISTS "Anyone can view users" ON users;
DROP POLICY IF EXISTS "Users can update their own profile" ON users;

CREATE POLICY "Anyone can view users" ON users FOR SELECT USING (true);
CREATE POLICY "Users can update their own profile or admins can update any profile" ON users 
    FOR UPDATE TO authenticated 
    USING (auth.uid() = id OR EXISTS (
        SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
    ));

-- Trilovations table policies
DROP POLICY IF EXISTS "Anyone can view trilovations" ON trilovations;
DROP POLICY IF EXISTS "TiCoons can create trilovations" ON trilovations;

CREATE POLICY "Anyone can view trilovations" ON trilovations FOR SELECT USING (true);
CREATE POLICY "TiCoons and admins can create trilovations" ON trilovations 
    FOR INSERT TO authenticated 
    WITH CHECK (EXISTS (
        SELECT 1 FROM users 
        WHERE id = auth.uid() 
        AND (role = 'ticoon' OR role = 'both' OR role = 'admin')
    ));
CREATE POLICY "Admins can update trilovations" ON trilovations
    FOR UPDATE TO authenticated
    USING (EXISTS (
        SELECT 1 FROM users
        WHERE id = auth.uid()
        AND role = 'admin'
    ));
CREATE POLICY "Admins can delete trilovations" ON trilovations
    FOR DELETE TO authenticated
    USING (EXISTS (
        SELECT 1 FROM users
        WHERE id = auth.uid()
        AND role = 'admin'
    ));

-- Ticoon_trilovations table policies
DROP POLICY IF EXISTS "View ticoon_trilovations" ON ticoon_trilovations;
DROP POLICY IF EXISTS "TiCoons can manage their trilovations" ON ticoon_trilovations;

CREATE POLICY "View ticoon_trilovations" ON ticoon_trilovations FOR SELECT USING (true);
CREATE POLICY "TiCoons can manage their trilovations or admins can manage all" ON ticoon_trilovations 
    FOR ALL TO authenticated 
    USING (EXISTS (
        SELECT 1 FROM users 
        WHERE id = auth.uid() 
        AND (role = 'ticoon' OR role = 'both' OR role = 'admin')
    ));

-- Investments table policies
DROP POLICY IF EXISTS "View investments" ON investments;
DROP POLICY IF EXISTS "Investors can create investments" ON investments;

CREATE POLICY "View investments" ON investments FOR SELECT USING (true);
CREATE POLICY "Investors and admins can create investments" ON investments 
    FOR INSERT TO authenticated 
    WITH CHECK (EXISTS (
        SELECT 1 FROM users 
        WHERE id = auth.uid() 
        AND (role = 'investor' OR role = 'both' OR role = 'admin')
    ));
CREATE POLICY "Admins can manage investments" ON investments
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM users
        WHERE id = auth.uid()
        AND role = 'admin'
    ));

-- Revenue entries table policies
DROP POLICY IF EXISTS "View revenue entries" ON revenue_entries;
DROP POLICY IF EXISTS "TiCoons can add revenue to their trilovations" ON revenue_entries;

CREATE POLICY "View revenue entries" ON revenue_entries FOR SELECT USING (true);
CREATE POLICY "TiCoons can add revenue to their trilovations or admins can add to any" ON revenue_entries 
    FOR INSERT TO authenticated 
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM ticoon_trilovations 
            WHERE ticoon_id = auth.uid() 
            AND trilovation_id = revenue_entries.trilovation_id
        ) OR 
        EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND role = 'admin'
        )
    );
CREATE POLICY "Admins can manage revenue entries" ON revenue_entries
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM users
        WHERE id = auth.uid()
        AND role = 'admin'
    ));

-- Cost records table policies
DROP POLICY IF EXISTS "Authenticated users can view cost records" ON cost_records;

CREATE POLICY "Authenticated users can view cost records" ON cost_records
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Admins can manage cost records" ON cost_records
    FOR ALL TO authenticated
    USING (EXISTS (
        SELECT 1 FROM users
        WHERE id = auth.uid()
        AND role = 'admin'
    )); 