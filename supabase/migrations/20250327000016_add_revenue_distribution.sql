-- Create revenue_distributions table
CREATE TABLE IF NOT EXISTS public.revenue_distributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    revenue_entry_id UUID NOT NULL REFERENCES revenue_entries(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    share_percentage DECIMAL(5,2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT positive_amount CHECK (amount >= 0),
    CONSTRAINT valid_share_percentage CHECK (share_percentage > 0 AND share_percentage <= 100)
);

-- Add RLS policies for revenue_distributions
ALTER TABLE public.revenue_distributions ENABLE ROW LEVEL SECURITY;

-- Allow all authenticated users to view revenue distributions
CREATE POLICY "Anyone can view revenue distributions" 
    ON public.revenue_distributions 
    FOR SELECT 
    USING (true);

-- Allow TiCoons to create revenue distributions for their trilovations
CREATE POLICY "TiCoons can create revenue distributions for their trilovations" 
    ON public.revenue_distributions 
    FOR INSERT TO authenticated 
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM revenue_entries re
            JOIN ticoon_trilovations tt ON tt.trilovation_id = re.trilovation_id
            WHERE re.id = revenue_distributions.revenue_entry_id
            AND tt.ticoon_id = auth.uid()
        )
    );

-- Update record_revenue function to use revenue_distributions
CREATE OR REPLACE FUNCTION record_revenue(
    p_trilovation_id UUID,
    p_amount DECIMAL
) RETURNS void AS $$
DECLARE
    v_revenue_entry_id UUID;
    v_ticoon_record RECORD;
    v_ticoon_count INTEGER;
    v_equal_share_percentage DECIMAL;
BEGIN
    -- Get count of TiCoons
    SELECT COUNT(*)
    INTO v_ticoon_count
    FROM ticoon_trilovations
    WHERE trilovation_id = p_trilovation_id;

    IF v_ticoon_count = 0 THEN
        RAISE EXCEPTION 'No TiCoons found for this trilovation';
    END IF;

    -- Calculate equal share percentage
    v_equal_share_percentage := 100.0 / v_ticoon_count;

    -- Start transaction
    BEGIN
        -- Add to trilovation's funds and total revenue
        UPDATE trilovations
        SET 
            current_funds = current_funds + p_amount,
            total_revenue = total_revenue + p_amount
        WHERE id = p_trilovation_id;

        -- Record the revenue entry
        INSERT INTO revenue_entries (trilovation_id, amount)
        VALUES (p_trilovation_id, p_amount)
        RETURNING id INTO v_revenue_entry_id;

        -- Distribute revenue to TiCoons based on equal share
        FOR v_ticoon_record IN 
            SELECT 
                tt.ticoon_id
            FROM ticoon_trilovations tt
            WHERE tt.trilovation_id = p_trilovation_id
        LOOP
            -- Update user's capital
            UPDATE users
            SET capital = capital + (p_amount * v_equal_share_percentage / 100)
            WHERE id = v_ticoon_record.ticoon_id;

            -- Record the distribution
            INSERT INTO revenue_distributions (
                revenue_entry_id,
                user_id,
                amount,
                share_percentage
            ) VALUES (
                v_revenue_entry_id,
                v_ticoon_record.ticoon_id,
                p_amount * v_equal_share_percentage / 100,
                v_equal_share_percentage
            );
        END LOOP;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to record revenue: %', SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql;

-- Add index to improve query performance
CREATE INDEX idx_revenue_distributions_revenue_entry ON revenue_distributions(revenue_entry_id);
CREATE INDEX idx_revenue_distributions_user ON revenue_distributions(user_id); 