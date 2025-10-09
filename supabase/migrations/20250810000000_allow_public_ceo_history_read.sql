-- Allow all authenticated users to read CEO history for leaderboard
-- CEO history is considered public information for transparency

DROP POLICY IF EXISTS "Users can view ceo_history for their trilovations" ON ceo_history;

-- Allow all authenticated users to view CEO history
-- This is needed for features like the leaderboard that show public statistics
CREATE POLICY "Anyone can view ceo_history" ON ceo_history 
    FOR SELECT TO authenticated 
    USING (true);

