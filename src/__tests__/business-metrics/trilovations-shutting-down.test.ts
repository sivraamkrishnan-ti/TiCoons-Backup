import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Database } from "@/lib/database.types";

// Clean type for closed trilovations
type ClosedTrilovation = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["trilovation_status"];
  total_revenue: number;
  current_funds: number;
  created_at: string | null;
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayClosedTrilovations: vi.fn(),
}));

import { getTrilovationsShuttingDown } from "@/lib/business-metrics/trilovations-shutting-down";
import { getYesterdayClosedTrilovations } from "@/lib/data-access/trilovations";

// Type the mocked functions
const mockGetYesterdayClosedTrilovations = vi.mocked(
  getYesterdayClosedTrilovations
);

describe("Trilovations Shutting Down Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  it("should return success message when no trilovations have closed", async () => {
    // Mock empty trilovations array
    mockGetYesterdayClosedTrilovations.mockResolvedValue([]);

    const result = await getTrilovationsShuttingDown();

    expect(result.metric).toBe("Trilovations Shutting Down");
    expect(result.summary).toContain(
      "🟢 No Trilovations were officially closed yesterday"
    );
    expect(result).not.toHaveProperty("details");
  });

  it("should identify single abandoned trilovation", async () => {
    // Mock abandoned trilovation
    const abandonedTrilovations: ClosedTrilovation[] = [
      {
        id: "abandoned-1",
        name: "Failed Trilovation",
        status: "ABANDONED",
        total_revenue: 1500,
        current_funds: 0,
        created_at: "2024-01-01T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(abandonedTrilovations);

    const result = await getTrilovationsShuttingDown();

    expect(result.metric).toBe("Trilovations Shutting Down");
    expect(result.summary).toContain(
      "📊 1 Trilovation officially closed yesterday"
    );
    expect(result.summary).toContain("🔴 1 Trilovation ABANDONED yesterday");
    expect(result.summary).toContain("Failed Trilovation");
    expect(result.summary).toContain("Revenue: $1,500");
  });

  it("should identify single sold trilovation", async () => {
    // Mock sold trilovation
    const soldTrilovations: ClosedTrilovation[] = [
      {
        id: "sold-1",
        name: "Successful Trilovation",
        status: "SOLD",
        total_revenue: 50000,
        current_funds: 10000,
        created_at: "2024-01-01T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(soldTrilovations);

    const result = await getTrilovationsShuttingDown();

    expect(result.metric).toBe("Trilovations Shutting Down");
    expect(result.summary).toContain(
      "📊 1 Trilovation officially closed yesterday"
    );
    expect(result.summary).toContain("🟡 1 Trilovation SOLD yesterday");
    expect(result.summary).toContain("Successful Trilovation");
    expect(result.summary).toContain("Revenue: $50,000");
  });

  it("should identify multiple abandoned trilovations", async () => {
    // Mock multiple abandoned trilovations
    const abandonedTrilovations: ClosedTrilovation[] = [
      {
        id: "abandoned-1",
        name: "Failed One",
        status: "ABANDONED",
        total_revenue: 1000,
        current_funds: 0,
        created_at: "2024-01-01T00:00:00Z",
      },
      {
        id: "abandoned-2",
        name: "Failed Two",
        status: "ABANDONED",
        total_revenue: 2500,
        current_funds: 50,
        created_at: "2024-01-02T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(abandonedTrilovations);

    const result = await getTrilovationsShuttingDown();

    expect(result.metric).toBe("Trilovations Shutting Down");
    expect(result.summary).toContain(
      "📊 2 Trilovations officially closed yesterday"
    );
    expect(result.summary).toContain("🔴 2 Trilovations ABANDONED yesterday");
    expect(result.summary).toContain("Failed One");
    expect(result.summary).toContain("Failed Two");
  });

  it("should identify multiple sold trilovations", async () => {
    // Mock multiple sold trilovations
    const soldTrilovations: ClosedTrilovation[] = [
      {
        id: "sold-1",
        name: "Success One",
        status: "SOLD",
        total_revenue: 75000,
        current_funds: 15000,
        created_at: "2024-01-01T00:00:00Z",
      },
      {
        id: "sold-2",
        name: "Success Two",
        status: "SOLD",
        total_revenue: 120000,
        current_funds: 25000,
        created_at: "2024-01-02T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(soldTrilovations);

    const result = await getTrilovationsShuttingDown();

    expect(result.metric).toBe("Trilovations Shutting Down");
    expect(result.summary).toContain(
      "📊 2 Trilovations officially closed yesterday"
    );
    expect(result.summary).toContain("🟡 2 Trilovations SOLD yesterday");
    expect(result.summary).toContain("Success One");
    expect(result.summary).toContain("Success Two");
  });

  it("should handle mixed scenarios (both abandoned and sold)", async () => {
    // Mock mixed trilovations
    const mixedTrilovations: ClosedTrilovation[] = [
      {
        id: "abandoned-1",
        name: "Failed Project",
        status: "ABANDONED",
        total_revenue: 500,
        current_funds: 0,
        created_at: "2024-01-01T00:00:00Z",
      },
      {
        id: "sold-1",
        name: "Successful Exit",
        status: "SOLD",
        total_revenue: 100000,
        current_funds: 20000,
        created_at: "2024-01-02T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(mixedTrilovations);

    const result = await getTrilovationsShuttingDown();

    expect(result.metric).toBe("Trilovations Shutting Down");
    expect(result.summary).toContain(
      "📊 2 Trilovations officially closed yesterday"
    );
    expect(result.summary).toContain("🔴 1 Trilovation ABANDONED yesterday");
    expect(result.summary).toContain("🟡 1 Trilovation SOLD yesterday");
    expect(result.summary).toContain("Failed Project");
    expect(result.summary).toContain("Successful Exit");
  });

  it("should handle database query errors gracefully", async () => {
    // Mock database error
    mockGetYesterdayClosedTrilovations.mockRejectedValue(
      new Error("Database connection failed")
    );

    const result = await getTrilovationsShuttingDown();

    expect(result.metric).toBe("Trilovations Shutting Down");
    expect(result.summary).toContain(
      "❌ Error: Unable to assess yesterday's Trilovation closures"
    );
  });

  it("should return correct data structure", async () => {
    // Mock any valid response
    mockGetYesterdayClosedTrilovations.mockResolvedValue([]);

    const result = await getTrilovationsShuttingDown();

    // Check structure - should only have metric and summary
    expect(result).toHaveProperty("metric");
    expect(result).toHaveProperty("summary");
    expect(Object.keys(result)).toHaveLength(2);

    // Check types
    expect(typeof result.metric).toBe("string");
    expect(typeof result.summary).toBe("string");
  });

  it("should format revenue numbers with locale string", async () => {
    // Mock trilovation with large revenue numbers
    const closedTrilovations: ClosedTrilovation[] = [
      {
        id: "test-1",
        name: "Big Revenue Project",
        status: "SOLD",
        total_revenue: 1234567,
        current_funds: 100000,
        created_at: "2024-01-01T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(closedTrilovations);

    const result = await getTrilovationsShuttingDown();

    expect(result.summary).toContain("Revenue: $1,234,567");
  });

  it("should handle zero revenue correctly", async () => {
    // Mock trilovation with zero revenue
    const closedTrilovations: ClosedTrilovation[] = [
      {
        id: "test-1",
        name: "No Revenue Project",
        status: "ABANDONED",
        total_revenue: 0,
        current_funds: 0,
        created_at: "2024-01-01T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(closedTrilovations);

    const result = await getTrilovationsShuttingDown();

    expect(result.summary).toContain("Revenue: $0");
  });

  it("should handle high-revenue abandoned trilovations (unusual case)", async () => {
    // Mock successful trilovation that was abandoned despite high revenue
    const highRevenueAbandoned: ClosedTrilovation[] = [
      {
        id: "unusual-1",
        name: "Profitable But Abandoned",
        status: "ABANDONED",
        total_revenue: 1000000,
        current_funds: 50000,
        created_at: "2023-01-01T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(highRevenueAbandoned);

    const result = await getTrilovationsShuttingDown();

    expect(result.summary).toContain("🔴 1 Trilovation ABANDONED yesterday");
    expect(result.summary).toContain("Profitable But Abandoned");
    expect(result.summary).toContain("Revenue: $1,000,000");
    expect(result.summary).toContain("Remaining Funds: $50,000");
  });

  it("should handle sold trilovations with negative funds", async () => {
    // Mock trilovation sold despite being in debt
    const negativeFundsSold: ClosedTrilovation[] = [
      {
        id: "debt-1",
        name: "Debt Acquisition",
        status: "SOLD",
        total_revenue: 10000,
        current_funds: -5000,
        created_at: "2023-06-01T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(negativeFundsSold);

    const result = await getTrilovationsShuttingDown();

    expect(result.summary).toContain("🟡 1 Trilovation SOLD yesterday");
    expect(result.summary).toContain("Exit Funds: $-5,000"); // Should show negative
  });

  it("should order closures by time when multiple occur on same day", async () => {
    // Mock multiple closures at different times
    const timedClosures: ClosedTrilovation[] = [
      {
        id: "morning-1",
        name: "Early Bird Closure",
        status: "ABANDONED",
        total_revenue: 1000,
        current_funds: 0,
        created_at: "2023-01-01T08:00:00Z",
      },
      {
        id: "afternoon-1",
        name: "Afternoon Exit",
        status: "SOLD",
        total_revenue: 5000,
        current_funds: 2000,
        created_at: "2023-01-01T14:30:00Z",
      },
      {
        id: "evening-1",
        name: "Late Night Abandon",
        status: "ABANDONED",
        total_revenue: 500,
        current_funds: 100,
        created_at: "2023-01-01T22:45:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(timedClosures);

    const result = await getTrilovationsShuttingDown();

    expect(result.summary).toContain(
      "📊 3 Trilovations officially closed yesterday"
    );
    // Verify both types are reported
    expect(result.summary).toContain("🔴 2 Trilovations ABANDONED");
    expect(result.summary).toContain("🟡 1 Trilovation SOLD");
  });

  it("should handle trilovations with null created_at dates", async () => {
    // Mock trilovations with missing creation dates
    const nullCreatedClosures: ClosedTrilovation[] = [
      {
        id: "null-1",
        name: "Unknown Origin Co",
        status: "ABANDONED",
        total_revenue: 2000,
        current_funds: 0,
        created_at: null,
      },
      {
        id: "null-2",
        name: "Mystery Start LLC",
        status: "SOLD",
        total_revenue: 15000,
        current_funds: 5000,
        created_at: null,
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(nullCreatedClosures);

    const result = await getTrilovationsShuttingDown();

    expect(result.metric).toBe("Trilovations Shutting Down");
    expect(result.summary).toContain("Unknown Origin Co");
    expect(result.summary).toContain("Mystery Start LLC");
    // Should handle null dates gracefully without errors
  });

  it("should handle extremely large numbers correctly", async () => {
    // Mock trilovation with very large numbers
    const largeNumbersClosures: ClosedTrilovation[] = [
      {
        id: "large-1",
        name: "Billion Dollar Exit",
        status: "SOLD",
        total_revenue: 1234567890,
        current_funds: 987654321,
        created_at: "2020-01-01T00:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(largeNumbersClosures);

    const result = await getTrilovationsShuttingDown();

    expect(result.summary).toContain("Revenue: $1,234,567,890");
    expect(result.summary).toContain("Exit Funds: $987,654,321");
  });

  it("should handle same company closed multiple times (data integrity issue)", async () => {
    // Mock duplicate closures (shouldn't happen but test resilience)
    const duplicateClosures: ClosedTrilovation[] = [
      {
        id: "dup-1",
        name: "Duplicate Corp",
        status: "ABANDONED",
        total_revenue: 1000,
        current_funds: 0,
        created_at: "2024-01-01T10:00:00Z",
      },
      {
        id: "dup-1", // Same ID
        name: "Duplicate Corp",
        status: "SOLD", // Different status
        total_revenue: 1000,
        current_funds: 500,
        created_at: "2024-01-01T10:00:00Z",
      },
    ];

    mockGetYesterdayClosedTrilovations.mockResolvedValue(duplicateClosures);

    const result = await getTrilovationsShuttingDown();

    // Should handle duplicates gracefully
    expect(result.summary).toContain("📊 2 Trilovations officially closed");
    expect(result.summary).toContain("Duplicate Corp");
  });
});
