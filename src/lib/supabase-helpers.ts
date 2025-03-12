import { supabase } from "./supabase";

/**
 * Safely fetch investments for a specific trilovation and investor.
 * Returns an array of investments (empty if none found) and any error.
 */
export async function fetchInvestments(
  trilovationId: string,
  investorId: string
) {
  const { data, error } = await supabase
    .from("investments")
    .select("*")
    .eq("trilovation_id", trilovationId)
    .eq("investor_id", investorId);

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
