import type { BusinessMetricResult } from "./types";
import { getYesterdayClosedTrilovations } from "@/lib/data-access/trilovations";

// Define types for this business metric
export interface TrilovationShuttingDown {
  id: string;
  name: string;
  status: string;
  created_at: string | null;
  total_revenue: number;
  current_funds: number;
}

/**
 * Extract trilovations that officially closed yesterday (status: ABANDONED or SOLD)
 *
 * This metric identifies trilovations that changed status to ABANDONED or SOLD
 * yesterday, which represents official closure of the project.
 */
export async function getTrilovationsShuttingDown(): Promise<BusinessMetricResult> {
  try {
    // Get trilovations closed yesterday
    const closedTrilovations = await getYesterdayClosedTrilovations();

    if (closedTrilovations.length === 0) {
      return {
        metric: "Trilovations Shutting Down",
        summary: "🟢 No Trilovations were officially closed yesterday",
      };
    }

    // Separate by closure type
    const abandonedTrilovations = closedTrilovations.filter(
      (t) => t.status === "ABANDONED"
    );
    const soldTrilovations = closedTrilovations.filter(
      (t) => t.status === "SOLD"
    );

    // Build summary for closed trilovations
    const summaryParts: string[] = [];

    if (abandonedTrilovations.length > 0) {
      const abandonedList = abandonedTrilovations
        .map(
          (t) =>
            `• ${t.name}: Abandoned (Final Revenue: $${t.total_revenue.toLocaleString("en-US")}, Remaining Funds: $${t.current_funds.toLocaleString("en-US")})`
        )
        .join("\n");

      summaryParts.push(
        `🔴 ${abandonedTrilovations.length} Trilovation${
          abandonedTrilovations.length > 1 ? "s" : ""
        } ABANDONED yesterday:\n${abandonedList}`
      );
    }

    if (soldTrilovations.length > 0) {
      const soldList = soldTrilovations
        .map(
          (t) =>
            `• ${t.name}: Successfully sold (Final Revenue: $${t.total_revenue.toLocaleString("en-US")}, Exit Funds: $${t.current_funds.toLocaleString("en-US")})`
        )
        .join("\n");

      summaryParts.push(
        `🟡 ${soldTrilovations.length} Trilovation${
          soldTrilovations.length > 1 ? "s" : ""
        } SOLD yesterday:\n${soldList}`
      );
    }

    const totalClosed = closedTrilovations.length;
    const summary = `📊 ${totalClosed} Trilovation${
      totalClosed > 1 ? "s" : ""
    } officially closed yesterday:\n\n${summaryParts.join("\n\n")}`;

    return {
      metric: "Trilovations Shutting Down",
      summary,
    };
  } catch (error) {
    console.error("Error assessing yesterday's Trilovation closures:", error);
    return {
      metric: "Trilovations Shutting Down",
      summary:
        "❌ Error: Unable to assess yesterday's Trilovation closures. Please check system logs.",
    };
  }
}
