-- Create cost_records table
CREATE TABLE IF NOT EXISTS public.cost_records (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    trilovation_id UUID NOT NULL REFERENCES trilovations(id),
    amount DECIMAL NOT NULL,
    deduction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT positive_amount CHECK (amount >= 0)
);

-- Add RLS policies for cost_records
ALTER TABLE public.cost_records ENABLE ROW LEVEL SECURITY;

-- Allow all authenticated users to view cost records
CREATE POLICY "Authenticated users can view cost records" ON public.cost_records
    FOR SELECT
    TO authenticated
    USING (true);

-- Create a function to process cost in a transaction
CREATE OR REPLACE FUNCTION process_trilovation_cost(
    p_trilovation_id UUID,
    p_amount DECIMAL,
    p_date DATE
) RETURNS void AS $$
BEGIN
    -- Start transaction implicitly

    -- Update trilovation funds
    UPDATE trilovations
    SET current_funds = current_funds - p_amount
    WHERE id = p_trilovation_id;

    -- Record the cost
    INSERT INTO cost_records (
        trilovation_id,
        amount,
        deduction_date
    ) VALUES (
        p_trilovation_id,
        p_amount,
        p_date
    );

    -- Transaction commits automatically if no errors
END;
$$ LANGUAGE plpgsql;

-- Create a function to get total costs for a trilovation in a date range
CREATE OR REPLACE FUNCTION get_trilovation_costs(
    p_trilovation_id UUID,
    p_start_date DATE,
    p_end_date DATE
) RETURNS TABLE (
    total_cost DECIMAL,
    days_with_costs INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COALESCE(SUM(amount), 0) as total_cost,
        COUNT(DISTINCT deduction_date)::INTEGER as days_with_costs
    FROM cost_records
    WHERE trilovation_id = p_trilovation_id
    AND deduction_date BETWEEN p_start_date AND p_end_date;
END;
$$ LANGUAGE plpgsql; 