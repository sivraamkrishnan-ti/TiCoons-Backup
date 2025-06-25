import type { BusinessMetricResult } from "./types";
import { getYesterdayCompletedMilestones } from "@/lib/data-access/trilovations";
import { formatTimeUTC, formatDateUTC } from "@/lib/utils";

// Define types for this business metric
export interface MilestoneAchievement {
  id: string;
  title: string;
  beneficiary: string;
  benefit: string;
  due_date: string;
  completed_at: string;
  trilovation_id: string;
  trilovation_name: string;
  trilovation_status: string;
}

/**
 * Extract milestones that were completed yesterday by active trilovations
 *
 * This metric identifies milestones that were marked as completed yesterday,
 * showing which active trilovations achieved which milestones and who benefited.
 * Only includes milestones from trilovations with ACTIVE status.
 */
export async function getMilestoneAchievements(): Promise<BusinessMetricResult> {
  try {
    // Get milestones completed yesterday (only from active trilovations)
    const completedMilestones = await getYesterdayCompletedMilestones();

    if (completedMilestones.length === 0) {
      return {
        metric: "Milestone Achievements",
        summary:
          "🎯 No milestones were completed by active trilovations yesterday",
      };
    }

    // Group by trilovation for better reporting
    const trilovationMap = new Map<string, MilestoneAchievement[]>();

    completedMilestones.forEach((milestone) => {
      const trilovationId = milestone.trilovation_id;
      if (!trilovationMap.has(trilovationId)) {
        trilovationMap.set(trilovationId, []);
      }
      trilovationMap.get(trilovationId)!.push(milestone);
    });

    // Build summary for completed milestones
    const summaryParts: string[] = [];

    trilovationMap.forEach((milestones) => {
      // Guard against empty arrays (defensive programming)
      if (milestones.length === 0) {
        return;
      }

      const trilovation = milestones[0]; // All milestones have same trilovation info
      const milestoneCount = milestones.length;

      const milestoneList = milestones
        .map((m) => {
          const completedTime = formatTimeUTC(m.completed_at);
          const dueDate = formatDateUTC(m.due_date);
          const isOverdue = new Date(m.completed_at) > new Date(m.due_date);

          return `• ${m.title}: ${m.beneficiary} benefits from ${m.benefit} (Due: ${dueDate}${isOverdue ? " ⚠️ Overdue" : ""}, Completed: ${completedTime})`;
        })
        .join("\n");

      summaryParts.push(
        `🟢 ${trilovation.trilovation_name} achieved ${milestoneCount} milestone${
          milestoneCount > 1 ? "s" : ""
        }:\n${milestoneList}`
      );
    });

    const totalMilestones = completedMilestones.length;
    const totalTrilovations = trilovationMap.size;
    const summary = `🎯 ${totalMilestones} milestone${
      totalMilestones > 1 ? "s" : ""
    } completed by ${totalTrilovations} active trilovation${
      totalTrilovations > 1 ? "s" : ""
    } yesterday:\n\n${summaryParts.join("\n\n")}`;

    return {
      metric: "Milestone Achievements",
      summary,
    };
  } catch (error) {
    console.error("Error assessing yesterday's milestone achievements:", error);
    return {
      metric: "Milestone Achievements",
      summary:
        "❌ Error: Unable to assess yesterday's milestone achievements. Please check system logs.",
    };
  }
}
