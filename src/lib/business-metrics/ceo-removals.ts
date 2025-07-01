import { getYesterdayCEORemovals } from "@/lib/data-access/trilovations";
import type { BusinessMetricResult } from "./types";

/**
 * Helper function to format event type for display
 */
function formatEventType(eventType: string): string {
  switch (eventType) {
    case "REMOVED_BANKRUPTCY":
      return "🔥 Fired due to bankruptcy";
    case "REMOVED_SUCCESSION":
      return "📤 Removed due to succession";
    case "REMOVED_MANUAL":
      return "🔄 Manually transferred";
    default:
      return "❌ Removed";
  }
}

/**
 * Generates a business metric for CEO removals yesterday.
 */
export async function getCEORemovals(): Promise<BusinessMetricResult> {
  try {
    const removals = await getYesterdayCEORemovals();

    if (removals.length === 0) {
      return {
        metric: "CEO Removals",
        summary: "👑 No CEOs were removed yesterday.",
      };
    }

    const removalList = removals
      .map(
        (r) =>
          `• ${r.user_name} from ${r.trilovation_name} - ${formatEventType(r.event_type)}: ${r.event_reason}`
      )
      .join("\n");

    return {
      metric: "CEO Removals",
      summary: `🚪 ${removals.length} CEO removal(s) yesterday:\n\n${removalList}`,
    };
  } catch (error) {
    console.error("Error generating CEO removals metric:", error);
    return {
      metric: "CEO Removals",
      summary:
        "❌ Error: Unable to assess CEO removals. Please check system logs.",
    };
  }
}
