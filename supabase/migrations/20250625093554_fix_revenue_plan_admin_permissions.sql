-- Fix revenue plan policy to allow admin access
-- The revenue plan policy was missing admin permissions, causing CEO transfers to fail

DROP POLICY IF EXISTS "TiCoons can update their trilovation revenue plan" ON trilovations;

CREATE POLICY "TiCoons and admins can update trilovation revenue plan" ON trilovations 
FOR UPDATE TO authenticated 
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
)
WITH CHECK (
    -- Same check for updates
    EXISTS (
        SELECT 1 FROM ticoon_trilovations 
        WHERE ticoon_id = auth.uid() 
        AND trilovation_id = trilovations.id
    )
    OR
    EXISTS (
        SELECT 1 FROM public.users 
        WHERE id = auth.uid() 
        AND role = 'admin'
    )
);
