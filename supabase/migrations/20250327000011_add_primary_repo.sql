-- Add primaryRepo column to trilovations table
ALTER TABLE trilovations
ADD COLUMN primary_repo TEXT;

-- Update RLS policies to ensure they work with the new column
DROP POLICY IF EXISTS "TiCoons and admins can create trilovations" ON trilovations;
CREATE POLICY "TiCoons and admins can create trilovations" ON trilovations 
    FOR INSERT TO authenticated 
    WITH CHECK (EXISTS (
        SELECT 1 FROM users 
        WHERE id = auth.uid() 
        AND (role = 'ticoon' OR role = 'both' OR role = 'admin')
    )); 