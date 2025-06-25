import type { BusinessMetricResult } from "./types";
import { getYesterdayMembersLeft } from "@/lib/data-access/trilovations";
import { formatTimeUTC } from "@/lib/utils";

// Define types for this business metric
export interface MemberLeft {
  id: string;
  ticoon_id: string;
  ticoon_name: string;
  trilovation_id: string;
  trilovation_name: string;
  left_at: string;
}

/**
 * Extract members who left trilovations yesterday
 *
 * This metric identifies TiCoons who left trilovations yesterday,
 * providing visibility into team changes and potential issues.
 */
export async function getMembersLeft(): Promise<BusinessMetricResult> {
  try {
    // Get members who left yesterday
    const membersLeft = await getYesterdayMembersLeft();

    if (membersLeft.length === 0) {
      return {
        metric: "Members Left",
        summary: "👥 No members left any trilovations yesterday",
      };
    }

    // Group by trilovation for better reporting
    const trilovationMap = new Map<string, MemberLeft[]>();

    membersLeft.forEach((member) => {
      const trilovationId = member.trilovation_id;
      if (!trilovationMap.has(trilovationId)) {
        trilovationMap.set(trilovationId, []);
      }
      trilovationMap.get(trilovationId)!.push(member);
    });

    // Build summary for members who left
    const summaryParts: string[] = [];

    trilovationMap.forEach((members) => {
      // Guard against empty arrays (defensive programming)
      if (members.length === 0) {
        return;
      }

      const trilovation = members[0]; // All members have same trilovation info
      const memberCount = members.length;

      const memberList = members
        .map((m) => {
          const leftTime = formatTimeUTC(m.left_at);
          return `• ${m.ticoon_name} left at ${leftTime}`;
        })
        .join("\n");

      summaryParts.push(
        `🏢 ${trilovation.trilovation_name} lost ${memberCount} member${
          memberCount > 1 ? "s" : ""
        }:\n${memberList}`
      );
    });

    // Count unique ticoon_ids (people), not total entries
    const uniqueTicoonIds = new Set(membersLeft.map((m) => m.ticoon_id));
    const totalUniqueMembers = uniqueTicoonIds.size;
    const totalTrilovations = trilovationMap.size;
    const summary = `👋 ${totalUniqueMembers} member${
      totalUniqueMembers > 1 ? "s" : ""
    } left ${totalTrilovations} trilovation${
      totalTrilovations > 1 ? "s" : ""
    } yesterday:\n\n${summaryParts.join("\n\n")}`;

    return {
      metric: "Members Left",
      summary,
    };
  } catch (error) {
    console.error("Error assessing yesterday's member departures:", error);
    return {
      metric: "Members Left",
      summary:
        "❌ Error: Unable to assess yesterday's member departures. Please check system logs.",
    };
  }
}
