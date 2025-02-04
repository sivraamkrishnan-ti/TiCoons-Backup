-- Create milestones table
CREATE TABLE IF NOT EXISTS public.milestones (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  trilovation_id UUID NOT NULL REFERENCES public.trilovations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  beneficiary TEXT NOT NULL,
  benefit TEXT NOT NULL,
  due_date TIMESTAMPTZ NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Add indexes for common queries
CREATE INDEX IF NOT EXISTS idx_milestones_trilovation_id ON public.milestones(trilovation_id);
CREATE INDEX IF NOT EXISTS idx_milestones_due_date ON public.milestones(due_date);
CREATE INDEX IF NOT EXISTS idx_milestones_completed ON public.milestones(completed);

-- Add RLS policies
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;

-- Allow any authenticated user to view milestones
CREATE POLICY "Authenticated users can view milestones" ON public.milestones
  FOR SELECT
  TO authenticated
  USING (true);

-- Allow ticoons and investors to update milestones of their trilovations
CREATE POLICY "Connected users can update milestones" ON public.milestones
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
  );

-- Allow ticoons to create milestones for their trilovations
CREATE POLICY "Ticoons can create milestones for their trilovations" ON public.milestones
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.ticoon_trilovations tt
      WHERE tt.trilovation_id = milestones.trilovation_id
      AND tt.ticoon_id = auth.uid()
    )
  );

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.milestones
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at(); 