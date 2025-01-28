-- Allow 0% ownership in ticoon_trilovations table
ALTER TABLE ticoon_trilovations
DROP CONSTRAINT IF EXISTS ownership_percentage_range;

ALTER TABLE ticoon_trilovations
ADD CONSTRAINT ownership_percentage_range CHECK (ownership_percentage >= 0 AND ownership_percentage <= 100); 