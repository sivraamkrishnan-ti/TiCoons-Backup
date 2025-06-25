import type { BusinessMetricResult } from "./types";
import { getYesterdayNewMembers } from "@/lib/data-access/trilovations";
import { formatTimeUTC } from "@/lib/utils";

// Define types for this business metric
export interface NewMemberJoined {
  id: string;
  ticoon_id: string;
  ticoon_name: string;
  trilovation_id: string;
  trilovation_name: string;
  joined_at: string;
}

/**
 * Extract new members who joined trilovations yesterday
 *
 * This metric identifies TiCoons who joined trilovations yesterday,
 * providing visibility into team growth and collaboration patterns.
 */
export async function getNewMembersJoined(): Promise<BusinessMetricResult> {
  try {
    // Get new members who joined yesterday
    const newMembers = await getYesterdayNewMembers();

    if (newMembers.length === 0) {
      return {
        metric: "New Members Joined",
        summary: "👥 No new members joined any trilovations yesterday",
      };
    }

    // Group by trilovation for better reporting
    const trilovationMap = new Map<string, NewMemberJoined[]>();

    newMembers.forEach((member) => {
      const trilovationId = member.trilovation_id;
      if (!trilovationMap.has(trilovationId)) {
        trilovationMap.set(trilovationId, []);
      }
      trilovationMap.get(trilovationId)!.push(member);
    });

    // Build summary for new members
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
          const joinedTime = formatTimeUTC(m.joined_at);
          return `• ${m.ticoon_name} joined at ${joinedTime}`;
        })
        .join("\n");

      summaryParts.push(
        `🏢 ${trilovation.trilovation_name} gained ${memberCount} new member${
          memberCount > 1 ? "s" : ""
        }:\n${memberList}`
      );
    });

    // Count unique ticoon_ids (people), not total entries
    const uniqueTicoonIds = new Set(newMembers.map((m) => m.ticoon_id));
    const totalUniqueMembers = uniqueTicoonIds.size;
    const totalTrilovations = trilovationMap.size;
    const summary = `👥 ${totalUniqueMembers} new member${
      totalUniqueMembers > 1 ? "s" : ""
    } joined ${totalTrilovations} trilovation${
      totalTrilovations > 1 ? "s" : ""
    } yesterday:\n\n${summaryParts.join("\n\n")}`;

    return {
      metric: "New Members Joined",
      summary,
    };
  } catch (error) {
    console.error("Error assessing yesterday's new members:", error);
    return {
      metric: "New Members Joined",
      summary:
        "❌ Error: Unable to assess yesterday's new members. Please check system logs.",
    };
  }
}
