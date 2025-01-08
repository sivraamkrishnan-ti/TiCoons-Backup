-- Drop the old policy
DROP POLICY IF EXISTS "TiCoons can manage their trilovations" ON ticoon_trilovations;

-- Create the new policy that allows any TiCoon to manage trilovations
CREATE POLICY "TiCoons can manage their trilovations" ON ticoon_trilovations FOR ALL TO authenticated 
USING (EXISTS (
    SELECT 1 FROM users 
    WHERE id = auth.uid() 
    AND (role = 'ticoon' OR role = 'both')
)); 