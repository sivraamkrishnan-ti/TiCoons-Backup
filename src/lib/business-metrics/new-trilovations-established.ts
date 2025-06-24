import type { BusinessMetricResult } from "./types";
import { getYesterdayEstablishedTrilovations } from "@/lib/data-access/trilovations";

// Define types for this business metric
export interface NewTrilovationEstablished {
  id: string;
  name: string;
  status: string;
  current_funds: number;
  daily_cost: number;
  created_at: string | null;
}

/**
 * Extract trilovations that were established yesterday
 *
 * This metric identifies new active trilovations created yesterday that represent
 * either potential competitors or new investment opportunities in the market.
 */
export async function getNewTrilovationsEstablished(): Promise<BusinessMetricResult> {
  try {
    // Get trilovations established yesterday
    const newTrilovations = await getYesterdayEstablishedTrilovations();

    // Filter for only active trilovations
    const activeTrilovations = newTrilovations.filter(
      (t) => t.status === "ACTIVE"
    );

    if (activeTrilovations.length === 0) {
      return {
        metric: "New Trilovations Established",
        summary: "🟢 No new active Trilovations were established yesterday",
      };
    }

    // Build summary for active trilovations
    const activeList = activeTrilovations
      .map((t) => {
        const createdTime = t.created_at
          ? new Date(t.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })
          : "Unknown";
        return `• ${t.name}: $${t.current_funds.toLocaleString()} initial funds, $${t.daily_cost}/day (Created: ${createdTime})`;
      })
      .join("\n");

    const summary = `🚀 ${activeTrilovations.length} ACTIVE Trilovation${
      activeTrilovations.length > 1 ? "s" : ""
    } launched yesterday:\n${activeList}`;

    return {
      metric: "New Trilovations Established",
      summary,
    };
  } catch (error) {
    console.error(
      "Error assessing yesterday's Trilovation establishments:",
      error
    );
    return {
      metric: "New Trilovations Established",
      summary:
        "❌ Error: Unable to assess yesterday's Trilovation establishments. Please check system logs.",
    };
  }
}
