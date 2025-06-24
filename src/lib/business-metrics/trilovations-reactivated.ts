import type { BusinessMetricResult } from "./types";
import { getYesterdayReactivatedTrilovations } from "@/lib/data-access/trilovations";

// Define types for this business metric
export interface TrilovationReactivated {
  id: string;
  name: string;
  status: string;
  previous_status: string;
  current_funds: number;
  daily_cost: number;
  created_at: string | null;
  reactivated_at: string;
}

/**
 * Extract trilovations that were reactivated yesterday (status changed to ACTIVE)
 *
 * This metric identifies trilovations that changed status to ACTIVE from any other status
 * (PAUSED, ABANDONED, SOLD, INBACKLOG) yesterday, excluding those created yesterday.
 */
export async function getTrilovationsReactivated(): Promise<BusinessMetricResult> {
  try {
    // Get trilovations reactivated yesterday
    const reactivatedTrilovations = await getYesterdayReactivatedTrilovations();

    if (reactivatedTrilovations.length === 0) {
      return {
        metric: "Trilovations Reactivated",
        summary: "🟢 No Trilovations were reactivated yesterday",
      };
    }

    // Group by previous status for better reporting
    const fromPaused = reactivatedTrilovations.filter(
      (t) => t.previous_status === "PAUSED"
    );
    const fromAbandoned = reactivatedTrilovations.filter(
      (t) => t.previous_status === "ABANDONED"
    );
    const fromSold = reactivatedTrilovations.filter(
      (t) => t.previous_status === "SOLD"
    );
    const fromBacklog = reactivatedTrilovations.filter(
      (t) => t.previous_status === "INBACKLOG"
    );

    // Build summary for reactivated trilovations
    const summaryParts: string[] = [];

    if (fromPaused.length > 0) {
      const pausedList = fromPaused
        .map((t) => {
          const reactivatedTime = new Date(t.reactivated_at).toLocaleTimeString(
            [],
            { hour: "2-digit", minute: "2-digit" }
          );
          return `• ${t.name}: Resumed from pause (Funds: $${t.current_funds.toLocaleString()}, Daily cost: $${t.daily_cost}/day, Reactivated: ${reactivatedTime})`;
        })
        .join("\n");

      summaryParts.push(
        `⏸️→▶️ ${fromPaused.length} Trilovation${
          fromPaused.length > 1 ? "s" : ""
        } resumed from PAUSED:\n${pausedList}`
      );
    }

    if (fromAbandoned.length > 0) {
      const abandonedList = fromAbandoned
        .map((t) => {
          const reactivatedTime = new Date(t.reactivated_at).toLocaleTimeString(
            [],
            { hour: "2-digit", minute: "2-digit" }
          );
          return `• ${t.name}: Revived after abandonment (Funds: $${t.current_funds.toLocaleString()}, Daily cost: $${t.daily_cost}/day, Reactivated: ${reactivatedTime})`;
        })
        .join("\n");

      summaryParts.push(
        `🚫→▶️ ${fromAbandoned.length} Trilovation${
          fromAbandoned.length > 1 ? "s" : ""
        } revived from ABANDONED:\n${abandonedList}`
      );
    }

    if (fromSold.length > 0) {
      const soldList = fromSold
        .map((t) => {
          const reactivatedTime = new Date(t.reactivated_at).toLocaleTimeString(
            [],
            { hour: "2-digit", minute: "2-digit" }
          );
          return `• ${t.name}: Reactivated after sale (Funds: $${t.current_funds.toLocaleString()}, Daily cost: $${t.daily_cost}/day, Reactivated: ${reactivatedTime})`;
        })
        .join("\n");

      summaryParts.push(
        `💰→▶️ ${fromSold.length} Trilovation${
          fromSold.length > 1 ? "s" : ""
        } reactivated from SOLD:\n${soldList}`
      );
    }

    if (fromBacklog.length > 0) {
      const backlogList = fromBacklog
        .map((t) => {
          const reactivatedTime = new Date(t.reactivated_at).toLocaleTimeString(
            [],
            { hour: "2-digit", minute: "2-digit" }
          );
          return `• ${t.name}: Moved from backlog to active (Funds: $${t.current_funds.toLocaleString()}, Daily cost: $${t.daily_cost}/day, Reactivated: ${reactivatedTime})`;
        })
        .join("\n");

      summaryParts.push(
        `📋→▶️ ${fromBacklog.length} Trilovation${
          fromBacklog.length > 1 ? "s" : ""
        } activated from BACKLOG:\n${backlogList}`
      );
    }

    const totalReactivated = reactivatedTrilovations.length;
    const summary = `🔄 ${totalReactivated} Trilovation${
      totalReactivated > 1 ? "s" : ""
    } reactivated yesterday:\n\n${summaryParts.join("\n\n")}`;

    return {
      metric: "Trilovations Reactivated",
      summary,
    };
  } catch (error) {
    console.error(
      "Error assessing yesterday's Trilovation reactivations:",
      error
    );
    return {
      metric: "Trilovations Reactivated",
      summary:
        "❌ Error: Unable to assess yesterday's Trilovation reactivations. Please check system logs.",
    };
  }
}
