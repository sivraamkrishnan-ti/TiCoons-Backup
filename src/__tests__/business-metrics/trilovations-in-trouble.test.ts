import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Database } from "@/lib/database.types";

// Clean type for active trilovations
type ActiveTrilovation = {
  id: string;
  name: string;
  current_funds: number;
  daily_cost: number;
  status: Database["public"]["Enums"]["trilovation_status"];
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getActiveTrilovations: vi.fn(),
  calculateTrilovationRunway: vi.fn(),
}));

import { getTrilovationsInTrouble } from "@/lib/business-metrics/trilovations-in-trouble";
import {
  getActiveTrilovations,
  calculateTrilovationRunway,
} from "@/lib/data-access/trilovations";

// Type the mocked functions
const mockGetActiveTrilovations = vi.mocked(getActiveTrilovations);
const mockCalculateTrilovationRunway = vi.mocked(calculateTrilovationRunway);

describe("Trilovations in Trouble Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  it("should return success message when no trilovations exist", async () => {
    // Mock empty trilovations array
    mockGetActiveTrilovations.mockResolvedValue([]);

    const result = await getTrilovationsInTrouble();

    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain("🟢 No active Trilovations found");
    expect(result).not.toHaveProperty("details");
  });

  it("should return success message when no trilovations are in trouble", async () => {
    // Mock healthy trilovations
    const healthyTrilovations: ActiveTrilovation[] = [
      {
        id: "healthy-1",
        name: "Healthy Trilovation",
        current_funds: 5000,
        daily_cost: 10,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(healthyTrilovations);
    mockCalculateTrilovationRunway.mockResolvedValue(100); // 100 weekdays of runway

    const result = await getTrilovationsInTrouble();

    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain(
      "🟢 All active Trilovations have sufficient runway"
    );
    expect(result).not.toHaveProperty("details");
  });

  it("should identify single troubled trilovation", async () => {
    // Mock troubled trilovation
    const troubledTrilovations: ActiveTrilovation[] = [
      {
        id: "troubled-1",
        name: "Troubled Trilovation",
        current_funds: 100,
        daily_cost: 1000,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(troubledTrilovations);
    mockCalculateTrilovationRunway.mockResolvedValue(0.5); // 0.5 weekdays of runway (< 1 day)

    const result = await getTrilovationsInTrouble();

    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain(
      "🔴 URGENT: 1 Trilovation in critical trouble"
    );
    expect(result.summary).toContain("Troubled Trilovation");
    expect(result.summary).toContain("0.5 days of runway");
  });

  it("should identify multiple troubled trilovations", async () => {
    // Mock multiple troubled trilovations
    const troubledTrilovations: ActiveTrilovation[] = [
      {
        id: "troubled-1",
        name: "Troubled One",
        current_funds: 100,
        daily_cost: 1000,
        status: "ACTIVE",
      },
      {
        id: "troubled-2",
        name: "Troubled Two",
        current_funds: 50,
        daily_cost: 500,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(troubledTrilovations);
    mockCalculateTrilovationRunway.mockResolvedValue(0.2); // Both have 0.2 weekdays of runway

    const result = await getTrilovationsInTrouble();

    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain(
      "🔴 URGENT: 2 Trilovations in critical trouble"
    );
    expect(result.summary).toContain("Troubled One");
    expect(result.summary).toContain("Troubled Two");
  });

  it("should handle database query errors gracefully", async () => {
    // Mock database error
    mockGetActiveTrilovations.mockRejectedValue(
      new Error("Database connection failed")
    );

    const result = await getTrilovationsInTrouble();

    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain(
      "❌ Error: Unable to assess Trilovation runway status"
    );
  });

  it("should handle runway calculation errors gracefully", async () => {
    // Mock successful query but runway calculation error
    const trilovations: ActiveTrilovation[] = [
      {
        id: "test-1",
        name: "Test Trilovation",
        current_funds: 1000,
        daily_cost: 100,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(trilovations);
    mockCalculateTrilovationRunway.mockRejectedValue(
      new Error("RPC function failed")
    );

    const result = await getTrilovationsInTrouble();

    // Should still return a result, filtering out the problematic trilovation
    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain(
      "🟢 All active Trilovations have sufficient runway"
    );
  });

  it("should handle mixed scenarios (some healthy, some troubled)", async () => {
    // Mock mixed trilovations
    const mixedTrilovations: ActiveTrilovation[] = [
      {
        id: "healthy-1",
        name: "Healthy Trilovation",
        current_funds: 5000,
        daily_cost: 10,
        status: "ACTIVE",
      },
      {
        id: "troubled-1",
        name: "Troubled Trilovation",
        current_funds: 100,
        daily_cost: 1000,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(mixedTrilovations);

    // Mock different runway results for different calls
    mockCalculateTrilovationRunway
      .mockResolvedValueOnce(100) // Healthy: 100 weekdays
      .mockResolvedValueOnce(0.1); // Troubled: 0.1 weekdays

    const result = await getTrilovationsInTrouble();

    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain(
      "🔴 URGENT: 1 Trilovation in critical trouble"
    );
    expect(result.summary).toContain("Troubled Trilovation");
    expect(result.summary).not.toContain("Healthy Trilovation");
  });

  it("should handle partial runway calculation failures", async () => {
    // Mock trilovations where one fails runway calculation
    const trilovations: ActiveTrilovation[] = [
      {
        id: "healthy-1",
        name: "Healthy Trilovation",
        current_funds: 5000,
        daily_cost: 10,
        status: "ACTIVE",
      },
      {
        id: "error-1",
        name: "Error Trilovation",
        current_funds: 100,
        daily_cost: 100,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(trilovations);

    // Mock one success, one failure
    mockCalculateTrilovationRunway
      .mockResolvedValueOnce(100) // Healthy succeeds
      .mockRejectedValueOnce(new Error("Calculation failed")); // Error fails

    const result = await getTrilovationsInTrouble();

    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain(
      "🟢 All active Trilovations have sufficient runway"
    );
  });

  it("should return correct data structure", async () => {
    // Mock any valid response
    mockGetActiveTrilovations.mockResolvedValue([]);

    const result = await getTrilovationsInTrouble();

    // Check structure - should only have metric and summary
    expect(result).toHaveProperty("metric");
    expect(result).toHaveProperty("summary");
    expect(Object.keys(result)).toHaveLength(2);

    // Check types
    expect(typeof result.metric).toBe("string");
    expect(typeof result.summary).toBe("string");
  });

  it("should identify trilovations with exactly 1 day runway as not in trouble", async () => {
    // Mock trilovations with exactly 1 day runway
    const exactlyOneDayTrilovations: ActiveTrilovation[] = [
      {
        id: "exact-1",
        name: "On The Edge",
        current_funds: 100,
        daily_cost: 100,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(exactlyOneDayTrilovations);
    mockCalculateTrilovationRunway.mockResolvedValue(1.0); // Exactly 1 day

    const result = await getTrilovationsInTrouble();

    expect(result.metric).toBe("Trilovations in Trouble");
    expect(result.summary).toContain(
      "🟢 All active Trilovations have sufficient runway"
    );
  });

  it("should handle trilovations with zero runway", async () => {
    // Mock trilovations with zero runway
    const zeroRunwayTrilovations: ActiveTrilovation[] = [
      {
        id: "zero-1",
        name: "Out of Funds",
        current_funds: 0,
        daily_cost: 100,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(zeroRunwayTrilovations);
    mockCalculateTrilovationRunway.mockResolvedValue(0);

    const result = await getTrilovationsInTrouble();

    expect(result.summary).toContain("🔴 URGENT");
    expect(result.summary).toContain("Out of Funds: 0.0 days of runway");
  });

  it("should handle mixed scenario with some healthy and some troubled", async () => {
    // Mock mixed trilovations
    const mixedTrilovations: ActiveTrilovation[] = [
      {
        id: "healthy-1",
        name: "Healthy Corp",
        current_funds: 10000,
        daily_cost: 100,
        status: "ACTIVE",
      },
      {
        id: "troubled-1",
        name: "Struggling Inc",
        current_funds: 50,
        daily_cost: 100,
        status: "ACTIVE",
      },
      {
        id: "healthy-2",
        name: "Stable Co",
        current_funds: 5000,
        daily_cost: 50,
        status: "ACTIVE",
      },
      {
        id: "troubled-2",
        name: "Critical LLC",
        current_funds: 10,
        daily_cost: 200,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(mixedTrilovations);
    mockCalculateTrilovationRunway
      .mockResolvedValueOnce(100) // Healthy Corp
      .mockResolvedValueOnce(0.5) // Struggling Inc
      .mockResolvedValueOnce(100) // Stable Co
      .mockResolvedValueOnce(0.05); // Critical LLC

    const result = await getTrilovationsInTrouble();

    expect(result.summary).toContain(
      "🔴 URGENT: 2 Trilovations in critical trouble"
    );
    expect(result.summary).toContain("Struggling Inc: 0.5 days");
    expect(result.summary).toContain("Critical LLC: 0.1 days"); // Rounded from 0.05
    expect(result.summary).not.toContain("Healthy Corp");
    expect(result.summary).not.toContain("Stable Co");
  });

  it("should handle trilovations with negative runway gracefully", async () => {
    // Mock trilovation with negative funds (overspent)
    const negativeRunwayTrilovations: ActiveTrilovation[] = [
      {
        id: "negative-1",
        name: "Overspent Tech",
        current_funds: -500,
        daily_cost: 100,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(negativeRunwayTrilovations);
    mockCalculateTrilovationRunway.mockResolvedValue(-5); // Negative runway

    const result = await getTrilovationsInTrouble();

    expect(result.summary).toContain("🔴 URGENT");
    expect(result.summary).toContain("Overspent Tech: -5.0 days of runway");
  });

  it("should handle runway calculation failures for some trilovations", async () => {
    // Mock multiple trilovations where some calculations fail
    const multipleTrilovations: ActiveTrilovation[] = [
      {
        id: "success-1",
        name: "Calculable Corp",
        current_funds: 100,
        daily_cost: 200,
        status: "ACTIVE",
      },
      {
        id: "fail-1",
        name: "Error Corp",
        current_funds: 1000,
        daily_cost: 100,
        status: "ACTIVE",
      },
      {
        id: "success-2",
        name: "Another Calculable",
        current_funds: 50,
        daily_cost: 100,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(multipleTrilovations);
    mockCalculateTrilovationRunway
      .mockResolvedValueOnce(0.5) // Calculable Corp
      .mockRejectedValueOnce(new Error("Calculation failed")) // Error Corp fails
      .mockResolvedValueOnce(0.5); // Another Calculable

    const result = await getTrilovationsInTrouble();

    // Should handle the error gracefully and still show the successful calculations
    expect(result.summary).toContain(
      "🔴 URGENT: 2 Trilovations in critical trouble"
    );
    expect(result.summary).toContain("Calculable Corp");
    expect(result.summary).toContain("Another Calculable");
    expect(result.summary).not.toContain("Error Corp"); // Failed calculation excluded
  });

  it("should format very small runway values correctly", async () => {
    // Mock trilovation with very small runway
    const tinyRunwayTrilovations: ActiveTrilovation[] = [
      {
        id: "tiny-1",
        name: "Hours Left Inc",
        current_funds: 1,
        daily_cost: 100,
        status: "ACTIVE",
      },
    ];

    mockGetActiveTrilovations.mockResolvedValue(tinyRunwayTrilovations);
    mockCalculateTrilovationRunway.mockResolvedValue(0.01); // 0.01 days

    const result = await getTrilovationsInTrouble();

    expect(result.summary).toContain("Hours Left Inc: 0.0 days of runway"); // Should round to 1 decimal
  });
});
