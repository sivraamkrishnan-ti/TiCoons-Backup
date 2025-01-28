-- Create enum for trilovation status
CREATE TYPE trilovation_status AS ENUM ('ACTIVE', 'PAUSED', 'ABANDONED', 'SOLD');

-- Add status column to trilovations table with default value
ALTER TABLE trilovations ADD COLUMN status trilovation_status NOT NULL DEFAULT 'ACTIVE';

-- Update RLS policies to allow status updates by TiCoons and admins
CREATE POLICY "TiCoons can update their trilovation status" ON trilovations FOR UPDATE TO authenticated 
USING (
    -- Allow if user is TiCoon who owns the trilovation
    EXISTS (
        SELECT 1 FROM ticoon_trilovations 
        WHERE ticoon_id = auth.uid() 
        AND trilovation_id = trilovations.id
    )
    OR
    -- Allow if user is admin
    EXISTS (
        SELECT 1 FROM public.users 
        WHERE id = auth.uid() 
        AND role = 'admin'
    )
); 