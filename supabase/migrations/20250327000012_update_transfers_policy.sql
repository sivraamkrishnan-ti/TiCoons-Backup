-- Drop the existing policy that requires authentication
DROP POLICY IF EXISTS "Authenticated users can view transfers" ON public.transfers;

-- Create new policy to allow anyone to view transfers (including anonymous users)
CREATE POLICY "Anyone can view transfers" ON public.transfers
  FOR SELECT
  USING (true);

-- Keep the existing policy for creating transfers (requires authentication)
DROP POLICY IF EXISTS "Authenticated users can create transfers" ON public.transfers;
CREATE POLICY "Authenticated users can create transfers" ON public.transfers
  FOR INSERT
  TO authenticated
  WITH CHECK (true); 