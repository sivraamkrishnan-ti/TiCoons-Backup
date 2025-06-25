import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import type { BusinessMetricResult } from "@/lib/business-metrics/types";

describe("Generate Daily Digest API", () => {
  it.skipIf(process.env.CI === "true")(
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
      expect(data.metrics).toHaveLength(8);

      // Check all eight metrics are present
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
    30000
  ); // 30 second timeout for LLM API calls

  it.skipIf(process.env.CI === "true")(
    "should handle missing webhook URL gracefully",
    async () => {
      const { POST } = await import("../app/api/generate-daily-digest/route");

      // Create a mock request without webhook URL
      const mockRequest = {
        json: async () => ({}),
      } as unknown as NextRequest;

      const response = await POST(mockRequest);
      const data = await response.json();

      expect(data.success).toBe(true);
      expect(data.webhookUrl).toBeNull();
      expect(data.metrics).toBeDefined();
      expect(data.metrics).toHaveLength(8);

      // Check all eight metrics are present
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

      data.metrics.forEach((metric: BusinessMetricResult) => {
        expect(metric).not.toHaveProperty("details");
      });
    },
    30000
  ); // 30 second timeout for LLM API calls
});
