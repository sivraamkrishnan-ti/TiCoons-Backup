-- Fix ceo_history INSERT policy to allow function inserts
-- The current policy blocks ALL inserts with WITH CHECK (false)
-- We need to allow inserts from authorized users/functions

DROP POLICY IF EXISTS "Only system can insert ceo_history" ON ceo_history;

-- Allow inserts from:
-- 1. Admins (who can manage CEO changes)
-- 2. TiCoons who are members of the trilovation (for their own trilovations)
-- 3. Functions that run with elevated privileges
CREATE POLICY "Authorized users can insert ceo_history" ON ceo_history 
    FOR INSERT TO authenticated 
    WITH CHECK (
        -- Allow if user is admin
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE id = auth.uid() 
            AND role = 'admin'
        )
        OR
        -- Allow if user is a TiCoon member of this trilovation
        EXISTS (
            SELECT 1 FROM ticoon_trilovations 
            WHERE ticoon_id = auth.uid() 
            AND trilovation_id = ceo_history.trilovation_id
        )
    );
