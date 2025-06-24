import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

const supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Clean types for our data access layer
type ActiveTrilovation = {
  id: string;
  name: string;
  current_funds: number;
  daily_cost: number;
  status: Database["public"]["Enums"]["trilovation_status"];
};

// Data access functions that return clean data and handle errors internally
export async function getActiveTrilovations(): Promise<ActiveTrilovation[]> {
  const { data, error } = await supabase
    .from("trilovations")
    .select("id, name, current_funds, daily_cost, status")
    .eq("status", "ACTIVE");

  if (error) {
    throw new Error(`Failed to fetch active trilovations: ${error.message}`);
  }

  return data || [];
}

export async function calculateTrilovationRunway(
  trilovationId: string
): Promise<number> {
  const { data, error } = await supabase.rpc("calculate_runway_weekdays", {
    trilovation_id: trilovationId,
  });

  if (error) {
    throw new Error(
      `Failed to calculate runway for trilovation ${trilovationId}: ${error.message}`
    );
  }

  if (data === null) {
    throw new Error(`No runway data returned for trilovation ${trilovationId}`);
  }

  return data;
}
