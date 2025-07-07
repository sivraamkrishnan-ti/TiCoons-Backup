-- Update record_revenue function to match pie chart logic (transfers only, excluding watchers)
CREATE OR REPLACE FUNCTION record_revenue(
    p_trilovation_id UUID,
    p_amount DECIMAL,
    p_comment TEXT DEFAULT NULL,
    p_dry_run BOOLEAN DEFAULT FALSE
) RETURNS void AS $$
DECLARE
    v_revenue_entry_id UUID;
    v_contributor_record RECORD;
    v_total_contributions DECIMAL;
    v_user_contribution DECIMAL;
    v_user_percentage DECIMAL;
    v_user_amount DECIMAL;
BEGIN
    -- Calculate total contributions from transfers only (matches pie chart logic)
    -- Exclude watchers from financial calculations
    SELECT COALESCE(SUM(t.amount), 0)
    INTO v_total_contributions
    FROM transfers t
    JOIN users u ON t.user_id = u.id
    WHERE t.trilovation_id = p_trilovation_id
    AND u.role IN ('ticoon', 'investor', 'both', 'admin');

    -- If no contributions exist, raise an exception
    IF v_total_contributions = 0 THEN
        RAISE EXCEPTION 'No contributions found for this trilovation. Revenue cannot be distributed without contributions.';
    END IF;

    -- Show what would happen in dry-run mode
    IF p_dry_run THEN
        RAISE NOTICE 'DRY RUN: Would update trilovation %', p_trilovation_id;
        RAISE NOTICE 'DRY RUN: Current funds: %, adding: %, new total: %',
            (SELECT current_funds FROM trilovations WHERE id = p_trilovation_id),
            p_amount,
            (SELECT current_funds FROM trilovations WHERE id = p_trilovation_id) + p_amount;
        RAISE NOTICE 'DRY RUN: Current revenue: %, adding: %, new total: %',
            (SELECT total_revenue FROM trilovations WHERE id = p_trilovation_id),
            p_amount,
            (SELECT total_revenue FROM trilovations WHERE id = p_trilovation_id) + p_amount;
        RAISE NOTICE 'DRY RUN: Would create revenue entry with amount: %', p_amount;
        RAISE NOTICE 'DRY RUN: Total contributions found (transfers only): %', v_total_contributions;
        IF p_comment IS NOT NULL THEN
            RAISE NOTICE 'DRY RUN: Revenue comment: %', p_comment;
        END IF;
    END IF;

    -- Start transaction
    BEGIN
        -- Add to trilovation's funds and total revenue
        IF NOT p_dry_run THEN
            UPDATE trilovations
            SET 
                current_funds = current_funds + p_amount,
                total_revenue = total_revenue + p_amount
            WHERE id = p_trilovation_id;

            -- Record the revenue entry with comment
            INSERT INTO revenue_entries (trilovation_id, amount, comment)
            VALUES (p_trilovation_id, p_amount, p_comment)
            RETURNING id INTO v_revenue_entry_id;
        ELSE
            -- For dry-run, generate a fake ID for distribution calculations
            v_revenue_entry_id := gen_random_uuid();
        END IF;

        -- Distribute revenue to contributors based on their proportional transfers (matches pie chart)
        -- Only include transfers, excluding watchers
        FOR v_contributor_record IN 
            SELECT 
                t.user_id,
                SUM(t.amount) as total_contributions
            FROM transfers t
            JOIN users u ON t.user_id = u.id
            WHERE t.trilovation_id = p_trilovation_id
            AND u.role IN ('ticoon', 'investor', 'both', 'admin')
            GROUP BY t.user_id
            HAVING SUM(t.amount) > 0
        LOOP
            -- Calculate this contributor's percentage
            v_user_contribution := v_contributor_record.total_contributions;
            v_user_percentage := (v_user_contribution / v_total_contributions) * 100;
            v_user_amount := p_amount * (v_user_contribution / v_total_contributions);

            -- Show what would happen in dry-run mode
            IF p_dry_run THEN
                RAISE NOTICE 'DRY RUN: User % - Contribution: %, Percentage: %',
                    v_contributor_record.user_id,
                    v_user_contribution,
                    ROUND(v_user_percentage, 2);
                RAISE NOTICE 'DRY RUN: User % - Amount: %, Current capital: %',
                    v_contributor_record.user_id,
                    v_user_amount,
                    (SELECT capital FROM users WHERE id = v_contributor_record.user_id);
                RAISE NOTICE 'DRY RUN: User % - New capital would be: %',
                    v_contributor_record.user_id,
                    (SELECT capital FROM users WHERE id = v_contributor_record.user_id) + v_user_amount;
            ELSE
                -- Update user's capital
                UPDATE users
                SET capital = capital + v_user_amount
                WHERE id = v_contributor_record.user_id;

                -- Record the distribution
                INSERT INTO revenue_distributions (
                    revenue_entry_id,
                    user_id,
                    amount,
                    share_percentage
                ) VALUES (
                    v_revenue_entry_id,
                    v_contributor_record.user_id,
                    v_user_amount,
                    v_user_percentage
                );
            END IF;
        END LOOP;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to record revenue: %', SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql; 