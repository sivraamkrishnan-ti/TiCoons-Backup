// @ts-expect-error: Deno imports
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
// @ts-expect-error: Deno imports
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

// Initialize Supabase client with service role key for internal operations
// @ts-expect-error: Deno
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
// @ts-expect-error: Deno
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// @ts-expect-error: Deno
const cronSecret = Deno.env.get('CRON_SECRET')!;
console.log('Initializing with URL:', supabaseUrl);

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

interface Trilovation {
  id: string;
  daily_cost: number;
  current_funds: number;
  status: string;
}

serve(async (req: Request) => {
  try {
    // Verify request is from Supabase
    const authHeader = req.headers.get('Authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return new Response('Unauthorized', { status: 401 });
    }

    const today = new Date().toISOString().split('T')[0];
    let processedCount = 0;
    let skippedCount = 0;
    let errorCount = 0;

    console.log('Fetching active trilovations with daily cost...');

    // Get active trilovations with daily cost
    const { data: trilovations, error: fetchError } = await supabase
      .from('trilovations')
      .select('id, daily_cost, current_funds, status')
      .eq('status', 'ACTIVE')
      .gt('daily_cost', 0);

    if (fetchError) {
      console.error('Error fetching trilovations:', fetchError);
      throw fetchError;
    }

    console.log('Found active trilovations:', trilovations?.length || 0);

    for (const trilovation of (trilovations as Trilovation[] || [])) {
      try {
        console.log(`Processing trilovation ${trilovation.id}...`);
        
        // Check if already processed today
        const { data: existing, error: existingError } = await supabase
          .from('cost_records')
          .select('id')
          .eq('trilovation_id', trilovation.id)
          .eq('deduction_date', today)
          .single();

        if (existingError && existingError.code !== 'PGRST116') {
          throw existingError;
        }

        if (existing) {
          console.log(`Trilovation ${trilovation.id} already processed today`);
          skippedCount++;
          continue;
        }

        // Process cost in a transaction
        const { error: txError } = await supabase.rpc('process_trilovation_cost', {
          p_trilovation_id: trilovation.id,
          p_amount: trilovation.daily_cost,
          p_date: today
        });

        if (txError) {
          console.error(`Transaction error for ${trilovation.id}:`, txError);
          throw txError;
        }

        console.log(`Successfully processed trilovation ${trilovation.id}`);
        processedCount++;
      } catch (error) {
        console.error(`Error processing trilovation ${trilovation.id}:`, error);
        errorCount++;
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        processed: processedCount,
        skipped: skippedCount,
        errors: errorCount,
        timestamp: new Date().toISOString()
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 200
      }
    );
  } catch (error) {
    console.error('Fatal error:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
        details: JSON.stringify(error)
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 500
      }
    );
  }
}); 