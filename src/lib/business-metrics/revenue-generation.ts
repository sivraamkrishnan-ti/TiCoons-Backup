import { getYesterdayRevenueGeneratingTrilovations } from "@/lib/data-access/trilovations";
import type { BusinessMetricResult } from "./types";

/**
 * Revenue Generation Business Metric
 * =================================
 * Tracks trilovations that generated revenue yesterday.
 * This is a key indicator of business success and growth.
 *
 * Data Source: revenue_entries table filtered by entry_date = yesterday
 *
 * Key Insights:
 * - Which trilovations are actively generating income
 * - Revenue amounts and frequency
 * - Success patterns across different trilovations
 */

export async function getRevenueGeneration(): Promise<BusinessMetricResult> {
  try {
    const revenueGeneratingTrilovations =
      await getYesterdayRevenueGeneratingTrilovations();

    if (revenueGeneratingTrilovations.length === 0) {
      return {
        metric: "Revenue Generation",
        summary:
          "No trilovations generated revenue yesterday. Consider reviewing sales strategies and market engagement.",
      };
    }

    // Calculate total revenue generated yesterday
    const totalRevenue = revenueGeneratingTrilovations.reduce(
      (sum, trilovation) => {
        const yesterdayRevenue = trilovation.revenue_entries.reduce(
          (entrySum, entry) => {
            return entrySum + entry.amount;
          },
          0
        );
        return sum + yesterdayRevenue;
      },
      0
    );

    // Create detailed breakdown with distribution info
    const trilovationDetails = revenueGeneratingTrilovations.map(
      (trilovation) => {
        const yesterdayRevenue = trilovation.revenue_entries.reduce(
          (sum, entry) => {
            return sum + entry.amount;
          },
          0
        );

        // Aggregate distributions by user
        const userDistributions = new Map<
          string,
          { name: string; totalAmount: number; sharePercentage: number }
        >();

        trilovation.revenue_entries.forEach((entry) => {
          entry.distributions.forEach((dist) => {
            const existing = userDistributions.get(dist.user_id);
            if (existing) {
              existing.totalAmount += dist.amount;
            } else {
              userDistributions.set(dist.user_id, {
                name: dist.user_name,
                totalAmount: dist.amount,
                sharePercentage: dist.share_percentage,
              });
            }
          });
        });

        return {
          id: trilovation.id,
          name: trilovation.name,
          status: trilovation.status,
          yesterdayRevenue,
          totalRevenue: trilovation.total_revenue,
          revenueEntries: trilovation.revenue_entries.length,
          distributions: Array.from(userDistributions.values()).map((user) => ({
            name: user.name,
            amount: user.totalAmount,
            sharePercentage: user.sharePercentage,
          })),
        };
      }
    );

    // Sort by yesterday's revenue (highest first)
    trilovationDetails.sort((a, b) => b.yesterdayRevenue - a.yesterdayRevenue);

    // Create formatted summary with distribution details
    let summary = "";

    trilovationDetails.forEach((trilovation, index) => {
      if (index > 0) summary += "\n\n";

      summary += `${trilovation.name} generated $${trilovation.yesterdayRevenue.toLocaleString("en-US")} in revenue`;

      if (trilovation.distributions.length > 0) {
        summary += "\n";
        trilovation.distributions.forEach((dist) => {
          summary += `• ${dist.name} made $${dist.amount.toLocaleString("en-US")} (${dist.sharePercentage}%)\n`;
        });
      }
    });

    // Add overall summary at the end
    summary += `\n\nTotal: ${revenueGeneratingTrilovations.length} trilovation${revenueGeneratingTrilovations.length === 1 ? "" : "s"} generated $${totalRevenue.toLocaleString("en-US")} in revenue yesterday.`;

    return {
      metric: "Revenue Generation",
      summary,
    };
  } catch (error) {
    console.error("Error assessing yesterday's revenue generation:", error);

    return {
      metric: "Revenue Generation",
      summary:
        "Unable to assess yesterday's revenue generation due to a system error. Please check the data pipeline.",
    };
  }
}
