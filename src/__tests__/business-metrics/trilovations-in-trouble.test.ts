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
});
