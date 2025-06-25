import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Database } from "@/lib/database.types";
import { getTrilovationsReactivated } from "@/lib/business-metrics/trilovations-reactivated";
import { getYesterdayReactivatedTrilovations } from "@/lib/data-access/trilovations";

// Clean type for reactivated trilovations
type ReactivatedTrilovation = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["trilovation_status"];
  previous_status: Database["public"]["Enums"]["trilovation_status"];
  current_funds: number;
  daily_cost: number;
  created_at: string | null;
  reactivated_at: string;
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayReactivatedTrilovations: vi.fn(),
}));

// Type the mocked functions
const mockGetYesterdayReactivatedTrilovations = vi.mocked(
  getYesterdayReactivatedTrilovations
);

describe("Trilovations Reactivated Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  it("should return success message when no trilovations were reactivated", async () => {
    // Mock empty trilovations array
    mockGetYesterdayReactivatedTrilovations.mockResolvedValue([]);

    const result = await getTrilovationsReactivated();

    expect(result.metric).toBe("Trilovations Reactivated");
    expect(result.summary).toContain(
      "🟢 No Trilovations were reactivated yesterday"
    );
    expect(result).not.toHaveProperty("details");
  });

  it("should identify single trilovation reactivated from PAUSED", async () => {
    // Mock reactivated trilovation from paused
    const reactivatedTrilovations: ReactivatedTrilovation[] = [
      {
        id: "reactivated-1",
        name: "Paused Project",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 3000,
        daily_cost: 100,
        created_at: "2024-01-01T00:00:00Z",
        reactivated_at: "2024-01-15T14:30:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      reactivatedTrilovations
    );

    const result = await getTrilovationsReactivated();

    expect(result.metric).toBe("Trilovations Reactivated");
    expect(result.summary).toContain("🔄 1 Trilovation reactivated yesterday");
    expect(result.summary).toContain("⏸️→▶️ 1 Trilovation resumed from PAUSED");
    expect(result.summary).toContain("Paused Project");
    expect(result.summary).toContain("Funds: $3,000");
    expect(result.summary).toContain("Daily cost: $100/day");
  });

  it("should identify single trilovation reactivated from ABANDONED", async () => {
    // Mock reactivated trilovation from abandoned
    const reactivatedTrilovations: ReactivatedTrilovation[] = [
      {
        id: "reactivated-1",
        name: "Revival Project",
        status: "ACTIVE",
        previous_status: "ABANDONED",
        current_funds: 5000,
        daily_cost: 150,
        created_at: "2023-12-01T00:00:00Z",
        reactivated_at: "2024-01-15T10:00:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      reactivatedTrilovations
    );

    const result = await getTrilovationsReactivated();

    expect(result.metric).toBe("Trilovations Reactivated");
    expect(result.summary).toContain(
      "🚫→▶️ 1 Trilovation revived from ABANDONED"
    );
    expect(result.summary).toContain("Revival Project");
    expect(result.summary).toContain("Revived after abandonment");
  });

  it("should identify single trilovation reactivated from SOLD", async () => {
    // Mock reactivated trilovation from sold
    const reactivatedTrilovations: ReactivatedTrilovation[] = [
      {
        id: "reactivated-1",
        name: "Resold Project",
        status: "ACTIVE",
        previous_status: "SOLD",
        current_funds: 10000,
        daily_cost: 200,
        created_at: "2023-11-01T00:00:00Z",
        reactivated_at: "2024-01-15T16:45:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      reactivatedTrilovations
    );

    const result = await getTrilovationsReactivated();

    expect(result.metric).toBe("Trilovations Reactivated");
    expect(result.summary).toContain(
      "💰→▶️ 1 Trilovation reactivated from SOLD"
    );
    expect(result.summary).toContain("Resold Project");
    expect(result.summary).toContain("Reactivated after sale");
  });

  it("should identify single trilovation reactivated from INBACKLOG", async () => {
    // Mock reactivated trilovation from backlog
    const reactivatedTrilovations: ReactivatedTrilovation[] = [
      {
        id: "reactivated-1",
        name: "Backlog Project",
        status: "ACTIVE",
        previous_status: "INBACKLOG",
        current_funds: 2000,
        daily_cost: 50,
        created_at: "2024-01-10T00:00:00Z",
        reactivated_at: "2024-01-15T09:15:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      reactivatedTrilovations
    );

    const result = await getTrilovationsReactivated();

    expect(result.metric).toBe("Trilovations Reactivated");
    expect(result.summary).toContain(
      "📋→▶️ 1 Trilovation activated from BACKLOG"
    );
    expect(result.summary).toContain("Backlog Project");
    expect(result.summary).toContain("Moved from backlog to active");
  });

  it("should handle multiple reactivations from different statuses", async () => {
    // Mock mixed reactivated trilovations
    const reactivatedTrilovations: ReactivatedTrilovation[] = [
      {
        id: "paused-1",
        name: "Paused One",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 3000,
        daily_cost: 100,
        created_at: "2024-01-01T00:00:00Z",
        reactivated_at: "2024-01-15T08:00:00Z",
      },
      {
        id: "abandoned-1",
        name: "Abandoned One",
        status: "ACTIVE",
        previous_status: "ABANDONED",
        current_funds: 4000,
        daily_cost: 120,
        created_at: "2023-12-01T00:00:00Z",
        reactivated_at: "2024-01-15T10:30:00Z",
      },
      {
        id: "paused-2",
        name: "Paused Two",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 2500,
        daily_cost: 80,
        created_at: "2024-01-05T00:00:00Z",
        reactivated_at: "2024-01-15T13:45:00Z",
      },
      {
        id: "backlog-1",
        name: "Backlog One",
        status: "ACTIVE",
        previous_status: "INBACKLOG",
        current_funds: 1500,
        daily_cost: 40,
        created_at: "2024-01-12T00:00:00Z",
        reactivated_at: "2024-01-15T15:20:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      reactivatedTrilovations
    );

    const result = await getTrilovationsReactivated();

    expect(result.metric).toBe("Trilovations Reactivated");
    expect(result.summary).toContain("🔄 4 Trilovations reactivated yesterday");
    expect(result.summary).toContain(
      "⏸️→▶️ 2 Trilovations resumed from PAUSED"
    );
    expect(result.summary).toContain(
      "🚫→▶️ 1 Trilovation revived from ABANDONED"
    );
    expect(result.summary).toContain(
      "📋→▶️ 1 Trilovation activated from BACKLOG"
    );
    expect(result.summary).toContain("Paused One");
    expect(result.summary).toContain("Paused Two");
    expect(result.summary).toContain("Abandoned One");
    expect(result.summary).toContain("Backlog One");
  });

  it("should handle database query errors gracefully", async () => {
    // Mock database error
    mockGetYesterdayReactivatedTrilovations.mockRejectedValue(
      new Error("Database connection failed")
    );

    const result = await getTrilovationsReactivated();

    expect(result.metric).toBe("Trilovations Reactivated");
    expect(result.summary).toContain(
      "❌ Error: Unable to assess yesterday's Trilovation reactivations"
    );
  });

  it("should return correct data structure", async () => {
    // Mock any valid response
    mockGetYesterdayReactivatedTrilovations.mockResolvedValue([]);

    const result = await getTrilovationsReactivated();

    // Check structure - should only have metric and summary
    expect(result).toHaveProperty("metric");
    expect(result).toHaveProperty("summary");
    expect(Object.keys(result)).toHaveLength(2);

    // Check types
    expect(typeof result.metric).toBe("string");
    expect(typeof result.summary).toBe("string");
  });

  it("should format fund amounts with locale string", async () => {
    // Mock trilovation with large fund amounts
    const reactivatedTrilovations: ReactivatedTrilovation[] = [
      {
        id: "test-1",
        name: "Big Budget Reactivation",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 1234567,
        daily_cost: 500,
        created_at: "2024-01-01T00:00:00Z",
        reactivated_at: "2024-01-15T10:00:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      reactivatedTrilovations
    );

    const result = await getTrilovationsReactivated();

    expect(result.summary).toContain("Funds: $1,234,567");
  });

  it("should format time correctly for reactivation times", async () => {
    // Mock trilovations with different reactivation times
    const reactivatedTrilovations: ReactivatedTrilovation[] = [
      {
        id: "morning-1",
        name: "Morning Reactivation",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 1000,
        daily_cost: 50,
        created_at: "2024-01-01T00:00:00Z",
        reactivated_at: "2024-01-15T09:15:30Z",
      },
      {
        id: "evening-1",
        name: "Evening Reactivation",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 2000,
        daily_cost: 75,
        created_at: "2024-01-01T00:00:00Z",
        reactivated_at: "2024-01-15T21:45:15Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      reactivatedTrilovations
    );

    const result = await getTrilovationsReactivated();

    expect(result.summary).toContain("Morning Reactivation");
    expect(result.summary).toContain("Evening Reactivation");
    // Should contain formatted times (exact format may vary by locale)
    expect(result.summary).toMatch(/Reactivated: \d{1,2}:\d{2}/);
  });

  it("should handle trilovations reactivated with zero funds", async () => {
    // Mock reactivation with no funding (seeking immediate investment)
    const zeroFundsReactivations: ReactivatedTrilovation[] = [
      {
        id: "zero-1",
        name: "Desperate Revival",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 0,
        daily_cost: 100,
        created_at: "2023-12-01T00:00:00Z",
        reactivated_at: "2024-01-15T12:00:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      zeroFundsReactivations
    );

    const result = await getTrilovationsReactivated();

    expect(result.summary).toContain("Desperate Revival");
    expect(result.summary).toContain("Funds: $0");
    expect(result.summary).toContain("Daily cost: $100/day");
  });

  it("should handle trilovations reactivated with very low runway", async () => {
    // Mock reactivations that will run out of funds quickly
    const lowRunwayReactivations: ReactivatedTrilovation[] = [
      {
        id: "low-1",
        name: "Critical Restart",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 50,
        daily_cost: 100, // Only 0.5 days runway
        created_at: "2023-11-01T00:00:00Z",
        reactivated_at: "2024-01-15T08:00:00Z",
      },
      {
        id: "low-2",
        name: "Risky Revival",
        status: "ACTIVE",
        previous_status: "ABANDONED",
        current_funds: 200,
        daily_cost: 500, // Only 0.4 days runway
        created_at: "2023-10-01T00:00:00Z",
        reactivated_at: "2024-01-15T14:30:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      lowRunwayReactivations
    );

    const result = await getTrilovationsReactivated();

    expect(result.summary).toContain("Critical Restart");
    expect(result.summary).toContain("Risky Revival");
    // Should show the critical funding situation
  });

  it("should handle unusual status transitions (SOLD to ACTIVE)", async () => {
    // Mock rare transition where sold company is reactivated
    const unusualTransitions: ReactivatedTrilovation[] = [
      {
        id: "unusual-1",
        name: "Buyback Project",
        status: "ACTIVE",
        previous_status: "SOLD",
        current_funds: 15000,
        daily_cost: 300,
        created_at: "2023-06-01T00:00:00Z",
        reactivated_at: "2024-01-15T11:00:00Z",
      },
      {
        id: "unusual-2",
        name: "Reverse Acquisition",
        status: "ACTIVE",
        previous_status: "SOLD",
        current_funds: 25000,
        daily_cost: 500,
        created_at: "2023-05-01T00:00:00Z",
        reactivated_at: "2024-01-15T16:00:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      unusualTransitions
    );

    const result = await getTrilovationsReactivated();

    expect(result.summary).toContain(
      "💰→▶️ 2 Trilovations reactivated from SOLD"
    );
    expect(result.summary).toContain("Buyback Project");
    expect(result.summary).toContain("Reverse Acquisition");
    expect(result.summary).toContain("Reactivated after sale");
  });

  it("should handle large batch reactivations", async () => {
    // Mock many reactivations in one day
    const batchReactivations: ReactivatedTrilovation[] = [
      ...Array(10)
        .fill(null)
        .map((_, i) => ({
          id: `paused-${i}`,
          name: `Resumed Project ${i}`,
          status: "ACTIVE" as const,
          previous_status: "PAUSED" as const,
          current_funds: 1000 * (i + 1),
          daily_cost: 50 * (i + 1),
          created_at: "2023-12-01T00:00:00Z",
          reactivated_at: `2024-01-15T${String((8 + i) % 24).padStart(2, "0")}:00:00Z`,
        })),
      ...Array(5)
        .fill(null)
        .map((_, i) => ({
          id: `backlog-${i}`,
          name: `Promoted Project ${i}`,
          status: "ACTIVE" as const,
          previous_status: "INBACKLOG" as const,
          current_funds: 500 * (i + 1),
          daily_cost: 25 * (i + 1),
          created_at: "2024-01-01T00:00:00Z",
          reactivated_at: `2024-01-15T${14 + i}:00:00Z`,
        })),
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      batchReactivations
    );

    const result = await getTrilovationsReactivated();

    expect(result.summary).toContain(
      "🔄 15 Trilovations reactivated yesterday"
    );
    expect(result.summary).toContain(
      "⏸️→▶️ 10 Trilovations resumed from PAUSED"
    );
    expect(result.summary).toContain(
      "📋→▶️ 5 Trilovations activated from BACKLOG"
    );
  });

  it("should handle reactivations with null created_at", async () => {
    // Mock reactivations with missing creation dates
    const nullCreatedReactivations: ReactivatedTrilovation[] = [
      {
        id: "null-1",
        name: "Mystery Origin Reactivation",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 3000,
        daily_cost: 100,
        created_at: null,
        reactivated_at: "2024-01-15T10:00:00Z",
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      nullCreatedReactivations
    );

    const result = await getTrilovationsReactivated();

    expect(result.summary).toContain("Mystery Origin Reactivation");
    // Should handle null created_at gracefully
  });

  it("should handle reactivations at midnight boundaries", async () => {
    // Mock reactivations at day boundaries
    const midnightReactivations: ReactivatedTrilovation[] = [
      {
        id: "midnight-1",
        name: "Early Bird Reactivation",
        status: "ACTIVE",
        previous_status: "PAUSED",
        current_funds: 5000,
        daily_cost: 200,
        created_at: "2023-12-01T00:00:00Z",
        reactivated_at: "2024-01-15T00:00:01Z", // Just after midnight
      },
      {
        id: "midnight-2",
        name: "Late Night Reactivation",
        status: "ACTIVE",
        previous_status: "INBACKLOG",
        current_funds: 4000,
        daily_cost: 150,
        created_at: "2024-01-01T00:00:00Z",
        reactivated_at: "2024-01-15T23:59:59Z", // Just before midnight
      },
    ];

    mockGetYesterdayReactivatedTrilovations.mockResolvedValue(
      midnightReactivations
    );

    const result = await getTrilovationsReactivated();

    expect(result.summary).toContain("Early Bird Reactivation");
    expect(result.summary).toContain("Late Night Reactivation");
  });
});
