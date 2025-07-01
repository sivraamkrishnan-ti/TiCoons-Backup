import { getYesterdayCEOAppointments } from "@/lib/data-access/trilovations";
import type { BusinessMetricResult } from "./types";

/**
 * Generates a business metric for new CEO appointments yesterday.
 */
export async function getNewCEOAppointments(): Promise<BusinessMetricResult> {
  try {
    const newAppointments = await getYesterdayCEOAppointments();

    if (newAppointments.length === 0) {
      return {
        metric: "New CEO Appointments",
        summary: "👑 No new CEO appointments were made yesterday.",
      };
    }

    const appointmentList = newAppointments
      .map(
        (a) => `• ${a.user_name} was appointed as CEO of ${a.trilovation_name}`
      )
      .join("\n");

    return {
      metric: "New CEO Appointments",
      summary: `👑 ${newAppointments.length} new CEO appointment(s) yesterday:\n\n${appointmentList}`,
    };
  } catch (error) {
    console.error("Error generating new CEO appointments metric:", error);
    return {
      metric: "New CEO Appointments",
      summary:
        "❌ Error: Unable to assess new CEO appointments. Please check system logs.",
    };
  }
}
