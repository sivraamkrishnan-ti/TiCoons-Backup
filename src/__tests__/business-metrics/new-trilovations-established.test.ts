import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Database } from "@/lib/database.types";
import { getNewTrilovationsEstablished } from "@/lib/business-metrics/new-trilovations-established";
import { getYesterdayEstablishedTrilovations } from "@/lib/data-access/trilovations";

// Clean type for new trilovations
type NewTrilovation = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["trilovation_status"];
  current_funds: number;
  daily_cost: number;
  created_at: string | null;
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayEstablishedTrilovations: vi.fn(),
}));

// Type the mocked functions
const mockGetYesterdayEstablishedTrilovations = vi.mocked(
  getYesterdayEstablishedTrilovations
);

describe("New Trilovations Established Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  it("should return success message when no new trilovations exist", async () => {
    // Mock empty trilovations array
    mockGetYesterdayEstablishedTrilovations.mockResolvedValue([]);

    const result = await getNewTrilovationsEstablished();

    expect(result.metric).toBe("New Trilovations Established");
    expect(result.summary).toContain(
      "🟢 No new active Trilovations were established yesterday"
    );
    expect(result).not.toHaveProperty("details");
  });

  it("should return success message when only non-active trilovations exist", async () => {
    // Mock non-active trilovations (should be filtered out)
    const newTrilovations: NewTrilovation[] = [
      {
        id: "backlog-1",
        name: "Backlog Trilovation",
        status: "INBACKLOG",
        current_funds: 0,
        daily_cost: 0,
        created_at: "2024-01-01T14:15:00Z",
      },
      {
        id: "paused-1",
        name: "Paused Trilovation",
        status: "PAUSED",
        current_funds: 1000,
        daily_cost: 50,
        created_at: "2024-01-01T16:45:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(newTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.metric).toBe("New Trilovations Established");
    expect(result.summary).toContain(
      "🟢 No new active Trilovations were established yesterday"
    );
  });

  it("should identify single active trilovation", async () => {
    // Mock active trilovation
    const newTrilovations: NewTrilovation[] = [
      {
        id: "active-1",
        name: "New Active Trilovation",
        status: "ACTIVE",
        current_funds: 5000,
        daily_cost: 100,
        created_at: "2024-01-01T10:30:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(newTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.metric).toBe("New Trilovations Established");
    expect(result.summary).toContain(
      "🚀 1 ACTIVE Trilovation launched yesterday"
    );
    expect(result.summary).toContain("New Active Trilovation");
    expect(result.summary).toContain("$5,000 initial funds");
    expect(result.summary).toContain("$100/day");
  });

  it("should identify multiple active trilovations from mixed statuses", async () => {
    // Mock mixed trilovations - only active ones should be shown
    const newTrilovations: NewTrilovation[] = [
      {
        id: "active-1",
        name: "Active One",
        status: "ACTIVE",
        current_funds: 3000,
        daily_cost: 75,
        created_at: "2024-01-01T09:00:00Z",
      },
      {
        id: "backlog-1",
        name: "Backlog One",
        status: "INBACKLOG",
        current_funds: 0,
        daily_cost: 0,
        created_at: "2024-01-01T12:30:00Z",
      },
      {
        id: "active-2",
        name: "Active Two",
        status: "ACTIVE",
        current_funds: 2000,
        daily_cost: 50,
        created_at: "2024-01-01T11:15:00Z",
      },
      {
        id: "paused-1",
        name: "Paused One",
        status: "PAUSED",
        current_funds: 2000,
        daily_cost: 25,
        created_at: "2024-01-01T15:45:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(newTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.metric).toBe("New Trilovations Established");
    expect(result.summary).toContain(
      "🚀 2 ACTIVE Trilovations launched yesterday"
    );
    expect(result.summary).toContain("Active One");
    expect(result.summary).toContain("Active Two");
    // Should not contain backlog or paused trilovations
    expect(result.summary).not.toContain("Backlog One");
    expect(result.summary).not.toContain("Paused One");
  });

  it("should identify multiple active trilovations", async () => {
    // Mock multiple active trilovations
    const newTrilovations: NewTrilovation[] = [
      {
        id: "active-1",
        name: "Active One",
        status: "ACTIVE",
        current_funds: 10000,
        daily_cost: 200,
        created_at: "2024-01-01T08:30:00Z",
      },
      {
        id: "active-2",
        name: "Active Two",
        status: "ACTIVE",
        current_funds: 7500,
        daily_cost: 150,
        created_at: "2024-01-01T13:15:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(newTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.metric).toBe("New Trilovations Established");
    expect(result.summary).toContain(
      "🚀 2 ACTIVE Trilovations launched yesterday"
    );
    expect(result.summary).toContain("Active One");
    expect(result.summary).toContain("Active Two");
    expect(result.summary).toContain("$10,000 initial funds");
    expect(result.summary).toContain("$7,500 initial funds");
  });

  it("should handle database query errors gracefully", async () => {
    // Mock database error
    mockGetYesterdayEstablishedTrilovations.mockRejectedValue(
      new Error("Database connection failed")
    );

    const result = await getNewTrilovationsEstablished();

    expect(result.metric).toBe("New Trilovations Established");
    expect(result.summary).toContain(
      "❌ Error: Unable to assess yesterday's Trilovation establishments"
    );
  });

  it("should return correct data structure", async () => {
    // Mock any valid response
    mockGetYesterdayEstablishedTrilovations.mockResolvedValue([]);

    const result = await getNewTrilovationsEstablished();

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
    const newTrilovations: NewTrilovation[] = [
      {
        id: "test-1",
        name: "Big Budget Project",
        status: "ACTIVE",
        current_funds: 1234567,
        daily_cost: 500,
        created_at: "2024-01-01T10:00:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(newTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain("$1,234,567 initial funds");
  });

  it("should handle zero funds correctly", async () => {
    // Mock trilovation with zero funds
    const newTrilovations: NewTrilovation[] = [
      {
        id: "test-1",
        name: "No Budget Project",
        status: "ACTIVE",
        current_funds: 0,
        daily_cost: 0,
        created_at: "2024-01-01T10:00:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(newTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain("$0 initial funds");
    expect(result.summary).toContain("$0/day");
  });

  it("should handle null created_at timestamp", async () => {
    // Mock trilovation with null created_at
    const newTrilovations: NewTrilovation[] = [
      {
        id: "test-1",
        name: "Unknown Time Project",
        status: "ACTIVE",
        current_funds: 1000,
        daily_cost: 50,
        created_at: null,
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(newTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain("Unknown Time Project");
    expect(result.summary).toContain("Created: Unknown");
  });

  it("should format time correctly for different timestamps", async () => {
    // Mock trilovations with different times
    const newTrilovations: NewTrilovation[] = [
      {
        id: "morning-1",
        name: "Morning Project",
        status: "ACTIVE",
        current_funds: 1000,
        daily_cost: 50,
        created_at: "2024-01-01T09:15:30Z",
      },
      {
        id: "evening-1",
        name: "Evening Project",
        status: "ACTIVE",
        current_funds: 2000,
        daily_cost: 75,
        created_at: "2024-01-01T21:45:15Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(newTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain("Morning Project");
    expect(result.summary).toContain("Evening Project");
    // Should contain formatted times (exact format may vary by locale)
    expect(result.summary).toMatch(/Created: \d{1,2}:\d{2}/);
  });

  it("should handle trilovations with zero funds and zero daily cost", async () => {
    // Mock trilovation with no funding or costs (bootstrapped/volunteer)
    const zeroFundingTrilovations: NewTrilovation[] = [
      {
        id: "bootstrap-1",
        name: "Volunteer Project",
        status: "ACTIVE",
        current_funds: 0,
        daily_cost: 0,
        created_at: "2024-01-01T12:00:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(
      zeroFundingTrilovations
    );

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain(
      "🚀 1 ACTIVE Trilovation launched yesterday"
    );
    expect(result.summary).toContain("Volunteer Project");
    expect(result.summary).toContain("$0 initial funds");
    expect(result.summary).toContain("$0/day");
  });

  it("should handle trilovations with extremely high initial funding", async () => {
    // Mock mega-funded trilovation
    const megaFundedTrilovations: NewTrilovation[] = [
      {
        id: "mega-1",
        name: "Unicorn Startup",
        status: "ACTIVE",
        current_funds: 100000000, // $100M
        daily_cost: 50000, // $50k/day
        created_at: "2024-01-01T09:00:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(
      megaFundedTrilovations
    );

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain("$100,000,000 initial funds");
    expect(result.summary).toContain("$50000/day"); // No comma in daily cost
  });

  it("should handle multiple trilovations created at the same time", async () => {
    // Mock batch creation (same timestamp)
    const sameTimeTrilovations: NewTrilovation[] = [
      {
        id: "batch-1",
        name: "Batch Project A",
        status: "ACTIVE",
        current_funds: 5000,
        daily_cost: 100,
        created_at: "2024-01-01T15:00:00Z",
      },
      {
        id: "batch-2",
        name: "Batch Project B",
        status: "ACTIVE",
        current_funds: 5000,
        daily_cost: 100,
        created_at: "2024-01-01T15:00:00Z",
      },
      {
        id: "batch-3",
        name: "Batch Project C",
        status: "ACTIVE",
        current_funds: 5000,
        daily_cost: 100,
        created_at: "2024-01-01T15:00:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(
      sameTimeTrilovations
    );

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain(
      "🚀 3 ACTIVE Trilovations launched yesterday"
    );
    expect(result.summary).toContain("Batch Project A");
    expect(result.summary).toContain("Batch Project B");
    expect(result.summary).toContain("Batch Project C");
    // All should show the same creation time
    const timeMatches = result.summary.match(/Created: \d{1,2}:\d{2}/g);
    expect(timeMatches).toHaveLength(3);
    expect(new Set(timeMatches).size).toBe(1); // All times should be identical
  });

  it("should prioritize active trilovations when many exist with different statuses", async () => {
    // Mock large mixed batch
    const manyTrilovations: NewTrilovation[] = [
      ...Array(5)
        .fill(null)
        .map((_, i) => ({
          id: `active-${i}`,
          name: `Active Project ${i}`,
          status: "ACTIVE" as const,
          current_funds: 1000 * (i + 1),
          daily_cost: 50 * (i + 1),
          created_at: `2024-01-01T${String((10 + i) % 24).padStart(2, "0")}:00:00Z`,
        })),
      ...Array(10)
        .fill(null)
        .map((_, i) => ({
          id: `paused-${i}`,
          name: `Paused Project ${i}`,
          status: "PAUSED" as const,
          current_funds: 500,
          daily_cost: 25,
          created_at: `2024-01-01T${String((12 + i) % 24).padStart(2, "0")}:00:00Z`,
        })),
      ...Array(8)
        .fill(null)
        .map((_, i) => ({
          id: `backlog-${i}`,
          name: `Backlog Project ${i}`,
          status: "INBACKLOG" as const,
          current_funds: 0,
          daily_cost: 0,
          created_at: `2024-01-01T${String((14 + i) % 24).padStart(2, "0")}:00:00Z`,
        })),
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(manyTrilovations);

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain(
      "🚀 5 ACTIVE Trilovations launched yesterday"
    );
    // Should only show active ones
    expect(result.summary).toContain("Active Project");
    expect(result.summary).not.toContain("Paused Project");
    expect(result.summary).not.toContain("Backlog Project");
  });

  it("should handle trilovations with very high daily burn rate", async () => {
    // Mock high burn rate trilovation
    const highBurnTrilovations: NewTrilovation[] = [
      {
        id: "burn-1",
        name: "High Burn Startup",
        status: "ACTIVE",
        current_funds: 10000,
        daily_cost: 5000, // Burns through funds in 2 days
        created_at: "2024-01-01T09:30:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(
      highBurnTrilovations
    );

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain("High Burn Startup");
    expect(result.summary).toContain("$10,000 initial funds");
    expect(result.summary).toContain("$5000/day"); // No comma in daily cost
  });

  it("should handle trilovations with special characters in names", async () => {
    // Mock trilovations with special names
    const specialNameTrilovations: NewTrilovation[] = [
      {
        id: "special-1",
        name: "Project & Co.",
        status: "ACTIVE",
        current_funds: 3000,
        daily_cost: 100,
        created_at: "2024-01-01T10:00:00Z",
      },
      {
        id: "special-2",
        name: 'Tech\'s "Innovation" Lab',
        status: "ACTIVE",
        current_funds: 4000,
        daily_cost: 150,
        created_at: "2024-01-01T11:00:00Z",
      },
    ];

    mockGetYesterdayEstablishedTrilovations.mockResolvedValue(
      specialNameTrilovations
    );

    const result = await getNewTrilovationsEstablished();

    expect(result.summary).toContain("Project & Co.");
    expect(result.summary).toContain('Tech\'s "Innovation" Lab');
  });
});
