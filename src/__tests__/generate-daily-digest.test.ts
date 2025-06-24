import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";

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
      expect(data.metrics).toHaveLength(1);
      expect(data.metrics[0].metric).toBe("Trilovations in Trouble");
      expect(data.metrics[0].summary).toBeDefined();
      expect(data.metrics[0]).not.toHaveProperty("details");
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
      expect(data.metrics).toHaveLength(1);
      expect(data.metrics[0]).not.toHaveProperty("details");
    },
    30000
  ); // 30 second timeout for LLM API calls
});
