-- Add revenue_plan column to trilovations table
ALTER TABLE trilovations
ADD COLUMN revenue_plan TEXT;

-- Create RLS policy for updating revenue plan
CREATE POLICY "TiCoons can update their trilovation revenue plan" ON trilovations 
FOR UPDATE TO authenticated 
USING (
    EXISTS (
        SELECT 1 FROM ticoon_trilovations 
        WHERE ticoon_id = auth.uid() 
        AND trilovation_id = trilovations.id
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM ticoon_trilovations 
        WHERE ticoon_id = auth.uid() 
        AND trilovation_id = trilovations.id
    )
); 