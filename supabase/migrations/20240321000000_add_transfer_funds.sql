-- Create trigger function for updating timestamps
CREATE OR REPLACE FUNCTION public.trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create transfers table to track fund transfers
CREATE TABLE IF NOT EXISTS public.transfers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trilovation_id UUID NOT NULL REFERENCES trilovations(id),
  amount DECIMAL NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add RLS policies for transfers table
ALTER TABLE public.transfers ENABLE ROW LEVEL SECURITY;

-- Allow all authenticated users to view transfers
CREATE POLICY "Authenticated users can view transfers" ON public.transfers
  FOR SELECT
  TO authenticated
  USING (true);

-- Allow all authenticated users to create transfers
CREATE POLICY "Authenticated users can create transfers" ON public.transfers
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Add updated_at trigger
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.transfers
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at(); 