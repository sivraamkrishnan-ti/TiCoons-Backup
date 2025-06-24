import type { BusinessMetricResult } from "./types";
import {
  getActiveTrilovations,
  calculateTrilovationRunway,
} from "@/lib/data-access/trilovations";

// Define types for this business metric
export interface TrilovationInTrouble {
  id: string;
  name: string;
  currentFunds: number;
  dailyCost: number;
  runway: number;
  status: string;
}

/**
 * Extract trilovations that are in trouble (runway < 1 day)
 *
 * This metric identifies active trilovations that have less than 1 day of runway
 * based on their current funds and daily cost burn rate.
 */
export async function getTrilovationsInTrouble(): Promise<BusinessMetricResult> {
  try {
    // Get all active trilovations - now returns clean data
    const activeTrilovations = await getActiveTrilovations();

    if (activeTrilovations.length === 0) {
      return {
        metric: "Trilovations in Trouble",
        summary: "🟢 No active Trilovations found",
      };
    }

    // Calculate runway for each trilovation in parallel
    const runwayPromises = activeTrilovations.map(async (trilovation) => {
      try {
        const runwayWeekdays = await calculateTrilovationRunway(trilovation.id);
        return {
          ...trilovation,
          runwayDays: runwayWeekdays,
        };
      } catch (error) {
        console.error(
          `Error calculating runway for ${trilovation.name}:`,
          error
        );
        // Return null for failed calculations so we can filter them out
        return null;
      }
    });

    const runwayResults = await Promise.all(runwayPromises);

    // Filter out failed calculations and find troubled trilovations (< 1 day runway)
    const troubledTrilovations = runwayResults
      .filter((result): result is NonNullable<typeof result> => result !== null)
      .filter((trilovation) => trilovation.runwayDays < 1);

    if (troubledTrilovations.length === 0) {
      return {
        metric: "Trilovations in Trouble",
        summary: "🟢 All active Trilovations have sufficient runway (≥1 day)",
      };
    }

    // Build summary for troubled trilovations
    const troubledList = troubledTrilovations
      .map((t) => `• ${t.name}: ${t.runwayDays.toFixed(1)} days of runway`)
      .join("\n");

    return {
      metric: "Trilovations in Trouble",
      summary: `🔴 URGENT: ${troubledTrilovations.length} Trilovation${
        troubledTrilovations.length > 1 ? "s" : ""
      } in critical trouble (< 1 day runway):\n\n${troubledList}`,
    };
  } catch (error) {
    console.error("Error assessing Trilovation runway status:", error);
    return {
      metric: "Trilovations in Trouble",
      summary:
        "❌ Error: Unable to assess Trilovation runway status. Please check system logs.",
    };
  }
}
