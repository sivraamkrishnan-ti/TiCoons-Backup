import { supabase } from "./supabase";

/**
 * Safely fetch investments for a specific trilovation and user.
 * Returns an array of investments (empty if none found) and any error.
 */
export async function fetchInvestments(trilovationId: string, userId: string) {
  const { data, error } = await supabase
    .from("investments")
    .select("*")
    .eq("trilovation_id", trilovationId)
    .eq("user_id", userId);

  // Return empty array if no data, this is a valid case
  return {
    data: data || [],
    error,
  };
}

/**
 * Safely fetch ticoon trilovation connection.
 * Returns null if no connection exists, which is a valid case.
 */
export async function fetchTicoonTrilovation(
  trilovationId: string,
  ticoonId: string
) {
  const { data, error } = await supabase
    .from("ticoon_trilovations")
    .select("*")
    .eq("trilovation_id", trilovationId)
    .eq("ticoon_id", ticoonId)
    .maybeSingle();

  return {
    data,
    error,
  };
}

/**
 * Get user holdings for a specific trilovation.
 * Returns the total amount of active investments.
 */
export async function getUserHoldings(
  userId: string,
  trilovationId: string
): Promise<number> {
  const { data, error } = await supabase.rpc("get_user_holdings", {
    p_user_id: userId,
    p_trilovation_id: trilovationId,
  });

  if (error) {
    console.error("Error fetching user holdings:", error);
    throw error;
  }

  return data || 0;
}
