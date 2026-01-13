import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import type { BusinessMetricResult } from "@/lib/business-metrics/types";

describe("Generate Daily Digest API", () => {
  // Skip test if AWS credentials are not available (local dev)
  // This test requires AWS Bedrock credentials which are only available in CI via GitHub secrets
  const hasAWSCredentials =
    process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY;

  it.skipIf(!hasAWSCredentials)(
    "should generate digest when called via API endpoint",
    async () => {
      // Import the actual API function
      const { POST } = await import("../app/api/generate-daily-digest/route");

      // Create a mock request
      const mockRequest = {
        json: async () => ({ webhookUrl: "https://test.webhook.com" }),
      } as unknown as NextRequest;

      const response = await POST(mockRequest);
      const data = await response.json();

      expect(data.success).toBe(true);
      expect(data.digest).toBeDefined();
      expect(data.metrics).toBeDefined();
      expect(data.metrics).toHaveLength(11);

      // Check all ten metrics are present (CEO metrics disabled until DB migrations are applied)
      const metricNames = data.metrics.map(
        (m: BusinessMetricResult) => m.metric
      );
      expect(metricNames).toContain("Trilovations in Trouble");
      expect(metricNames).toContain("Trilovations Shutting Down");
      expect(metricNames).toContain("New Trilovations Established");
      expect(metricNames).toContain("Trilovations Reactivated");
      expect(metricNames).toContain("Revenue Generation");
      expect(metricNames).toContain("Milestone Achievements");
      expect(metricNames).toContain("New Members Joined");
      expect(metricNames).toContain("Members Left");
      expect(metricNames).toContain("New CEO Appointments");
      expect(metricNames).toContain("CEO Removals");
      expect(metricNames).toContain("CEO History Events");

      // Verify structure of each metric
      data.metrics.forEach((metric: BusinessMetricResult) => {
        expect(metric.summary).toBeDefined();
        expect(metric).not.toHaveProperty("details");
      });

      // Check that revenue generation metric contains distribution details
      const revenueMetric = data.metrics.find(
        (m: BusinessMetricResult) => m.metric === "Revenue Generation"
      );
      if (
        revenueMetric &&
        revenueMetric.summary !==
          "No trilovations generated revenue yesterday. Consider reviewing sales strategies and market engagement."
      ) {
        expect(revenueMetric.summary).toMatch(/generated \$[\d,]+ in revenue/);
        // Could contain bullet points with user distributions
        expect(revenueMetric.summary).toMatch(
          /Total: \d+ trilovations? generated \$[\d,]+ in revenue yesterday\./
        );
      }

      expect(data.webhookUrl).toBe("https://test.webhook.com");
      expect(data.generatedAt).toBeDefined();
    },
    60000
  ); // 60 second timeout for LLM API calls
});
