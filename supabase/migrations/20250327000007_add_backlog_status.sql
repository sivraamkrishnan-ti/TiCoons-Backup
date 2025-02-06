-- Add INBACKLOG to trilovation_status enum
ALTER TYPE trilovation_status ADD VALUE IF NOT EXISTS 'INBACKLOG';

-- Update RLS policies to ensure they work with the new status
DROP POLICY IF EXISTS "TiCoons and admins can create trilovations" ON trilovations;
CREATE POLICY "TiCoons and admins can create trilovations" ON trilovations 
    FOR INSERT TO authenticated 
    WITH CHECK (EXISTS (
        SELECT 1 FROM users 
        WHERE id = auth.uid() 
        AND (role = 'ticoon' OR role = 'both' OR role = 'admin')
    )); 