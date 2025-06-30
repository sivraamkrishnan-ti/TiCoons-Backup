-- Add admin permissions to milestone RLS policies

-- Update the UPDATE policy to include admin role
DROP POLICY IF EXISTS "Connected users can update milestones" ON public.milestones;
CREATE POLICY "Connected users and admins can update milestones" ON public.milestones
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.ticoon_trilovations tt
      WHERE tt.trilovation_id = milestones.trilovation_id
      AND tt.ticoon_id = auth.uid()
    )
    OR
    EXISTS (
      SELECT 1 FROM public.investments i
      WHERE i.trilovation_id = milestones.trilovation_id
      AND i.investor_id = auth.uid()
    )
    OR
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
      AND u.role = 'admin'
    )
  );

-- Update the INSERT policy to include admin role
DROP POLICY IF EXISTS "Ticoons can create milestones for their trilovations" ON public.milestones;
CREATE POLICY "Ticoons and admins can create milestones" ON public.milestones
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.ticoon_trilovations tt
      WHERE tt.trilovation_id = milestones.trilovation_id
      AND tt.ticoon_id = auth.uid()
    )
    OR
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
      AND u.role = 'admin'
    )
  );

-- Add DELETE policy for admins (previously missing)
CREATE POLICY "Admins can delete milestones" ON public.milestones
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
      AND u.role = 'admin'
    )
  ); 