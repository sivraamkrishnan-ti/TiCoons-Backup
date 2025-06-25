import { describe, it, expect, vi, beforeEach } from "vitest";
import { getMembersLeft } from "@/lib/business-metrics/members-left";
import { getYesterdayMembersLeft } from "@/lib/data-access/trilovations";

// Clean type for members who left
type MemberLeft = {
  id: string;
  ticoon_id: string;
  ticoon_name: string;
  trilovation_id: string;
  trilovation_name: string;
  left_at: string;
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayMembersLeft: vi.fn(),
}));

// Type the mocked functions
const mockGetYesterdayMembersLeft = vi.mocked(getYesterdayMembersLeft);

describe("Members Left Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  it("should return success message when no members left", async () => {
    // Mock empty members array
    mockGetYesterdayMembersLeft.mockResolvedValue([]);

    const result = await getMembersLeft();

    expect(result.metric).toBe("Members Left");
    expect(result.summary).toContain(
      "👥 No members left any trilovations yesterday"
    );
    expect(result).not.toHaveProperty("details");
  });

  it("should identify single member leaving a trilovation", async () => {
    // Mock single member leaving
    const membersLeft: MemberLeft[] = [
      {
        id: "member-1",
        ticoon_id: "user-1",
        ticoon_name: "John Doe",
        trilovation_id: "trilovation-1",
        trilovation_name: "Tech Startup",
        left_at: "2024-01-15T14:30:00Z",
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.metric).toBe("Members Left");
    expect(result.summary).toContain(
      "👋 1 member left 1 trilovation yesterday"
    );
    expect(result.summary).toContain("🏢 Tech Startup lost 1 member");
    expect(result.summary).toContain("John Doe left at");
    expect(result.summary).toContain("UTC");
  });

  it("should identify multiple members leaving same trilovation", async () => {
    // Mock multiple members leaving same trilovation
    const membersLeft: MemberLeft[] = [
      {
        id: "member-1",
        ticoon_id: "user-1",
        ticoon_name: "John Doe",
        trilovation_id: "trilovation-1",
        trilovation_name: "Failing Startup",
        left_at: "2024-01-15T09:00:00Z",
      },
      {
        id: "member-2",
        ticoon_id: "user-2",
        ticoon_name: "Jane Smith",
        trilovation_id: "trilovation-1",
        trilovation_name: "Failing Startup",
        left_at: "2024-01-15T16:45:00Z",
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.metric).toBe("Members Left");
    expect(result.summary).toContain(
      "👋 2 members left 1 trilovation yesterday"
    );
    expect(result.summary).toContain("🏢 Failing Startup lost 2 members");
    expect(result.summary).toContain("John Doe left at");
    expect(result.summary).toContain("Jane Smith left at");
  });

  it("should identify members leaving different trilovations", async () => {
    // Mock members leaving different trilovations
    const membersLeft: MemberLeft[] = [
      {
        id: "member-1",
        ticoon_id: "user-1",
        ticoon_name: "Alice Johnson",
        trilovation_id: "trilovation-1",
        trilovation_name: "Company Alpha",
        left_at: "2024-01-15T10:00:00Z",
      },
      {
        id: "member-2",
        ticoon_id: "user-2",
        ticoon_name: "Bob Wilson",
        trilovation_id: "trilovation-2",
        trilovation_name: "Company Beta",
        left_at: "2024-01-15T15:30:00Z",
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.metric).toBe("Members Left");
    expect(result.summary).toContain(
      "👋 2 members left 2 trilovations yesterday"
    );
    expect(result.summary).toContain("🏢 Company Alpha lost 1 member");
    expect(result.summary).toContain("🏢 Company Beta lost 1 member");
    expect(result.summary).toContain("Alice Johnson left at");
    expect(result.summary).toContain("Bob Wilson left at");
  });

  it("should handle database query errors gracefully", async () => {
    // Mock database error
    mockGetYesterdayMembersLeft.mockRejectedValue(
      new Error("Database connection failed")
    );

    const result = await getMembersLeft();

    expect(result.metric).toBe("Members Left");
    expect(result.summary).toContain(
      "❌ Error: Unable to assess yesterday's member departures"
    );
  });

  it("should return correct data structure", async () => {
    // Mock any valid response
    mockGetYesterdayMembersLeft.mockResolvedValue([]);

    const result = await getMembersLeft();

    // Check structure - should only have metric and summary
    expect(result).toHaveProperty("metric");
    expect(result).toHaveProperty("summary");
    expect(Object.keys(result)).toHaveLength(2);

    // Check types
    expect(typeof result.metric).toBe("string");
    expect(typeof result.summary).toBe("string");
  });

  it("should format departure times correctly", async () => {
    // Mock members with different departure times
    const membersLeft: MemberLeft[] = [
      {
        id: "morning-1",
        ticoon_id: "user-1",
        ticoon_name: "Early Leaver",
        trilovation_id: "trilovation-1",
        trilovation_name: "Morning Company",
        left_at: "2024-01-15T06:30:00Z",
      },
      {
        id: "evening-1",
        ticoon_id: "user-2",
        ticoon_name: "Late Leaver",
        trilovation_id: "trilovation-2",
        trilovation_name: "Evening Company",
        left_at: "2024-01-15T22:15:00Z",
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.summary).toContain("Early Leaver left at");
    expect(result.summary).toContain("Late Leaver left at");
    // Should contain UTC timezone indicators
    expect(result.summary).toContain("UTC");
  });

  it("should handle members with special characters in names", async () => {
    // Mock members with special characters and unicode
    const membersLeft: MemberLeft[] = [
      {
        id: "special-1",
        ticoon_id: "user-1",
        ticoon_name: "José María O'Connor-Smith™",
        trilovation_id: "trilovation-1",
        trilovation_name: "Global Tech™ Solutions & Co.",
        left_at: "2024-01-15T12:00:00Z",
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.summary).toContain("José María O'Connor-Smith™");
    expect(result.summary).toContain("Global Tech™ Solutions & Co.");
  });

  it("should handle large number of departing members", async () => {
    // Mock many departing members
    const membersLeft: MemberLeft[] = [
      ...Array(8)
        .fill(null)
        .map((_, i) => ({
          id: `member-${i}`,
          ticoon_id: `user-${i}`,
          ticoon_name: `Member ${i + 1}`,
          trilovation_id: `trilovation-${i % 2}`, // 2 different trilovations
          trilovation_name: `Company ${(i % 2) + 1}`,
          left_at: `2024-01-15T${String((8 + i) % 24).padStart(2, "0")}:00:00Z`,
        })),
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.summary).toContain(
      "👋 8 members left 2 trilovations yesterday"
    );
    expect(result.summary).toContain("Member 1");
    expect(result.summary).toContain("Member 8");
    expect(result.summary).toContain("Company 1");
    expect(result.summary).toContain("Company 2");
  });

  it("should handle members leaving at midnight boundaries", async () => {
    // Mock members leaving at start and end of day
    const membersLeft: MemberLeft[] = [
      {
        id: "midnight-start",
        ticoon_id: "user-1",
        ticoon_name: "Early Leaver",
        trilovation_id: "trilovation-1",
        trilovation_name: "Always On Corp",
        left_at: "2024-01-15T00:00:01Z", // Just after midnight
      },
      {
        id: "midnight-end",
        ticoon_id: "user-2",
        ticoon_name: "Late Leaver",
        trilovation_id: "trilovation-2",
        trilovation_name: "Last Minute Corp",
        left_at: "2024-01-15T23:59:59Z", // Just before midnight
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.summary).toContain("Early Leaver");
    expect(result.summary).toContain("Late Leaver");
    expect(result.summary).toContain("Always On Corp");
    expect(result.summary).toContain("Last Minute Corp");
  });

  it("should handle same member leaving multiple trilovations", async () => {
    // Mock same person leaving different trilovations
    const membersLeft: MemberLeft[] = [
      {
        id: "member-1",
        ticoon_id: "user-1",
        ticoon_name: "Multi-Project Dev",
        trilovation_id: "trilovation-1",
        trilovation_name: "Project A",
        left_at: "2024-01-15T09:00:00Z",
      },
      {
        id: "member-2",
        ticoon_id: "user-1",
        ticoon_name: "Multi-Project Dev",
        trilovation_id: "trilovation-2",
        trilovation_name: "Project B",
        left_at: "2024-01-15T15:00:00Z",
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    // Should count unique people, not entries - same person leaving 2 trilovations = 1 member
    expect(result.summary).toContain(
      "👋 1 member left 2 trilovations yesterday"
    );
    expect(result.summary).toContain("🏢 Project A lost 1 member");
    expect(result.summary).toContain("🏢 Project B lost 1 member");
    // Should show the same person twice in different contexts
    expect((result.summary.match(/Multi-Project Dev/g) || []).length).toBe(2);
  });

  it("should handle mass exodus scenario", async () => {
    // Mock scenario where many people leave the same company
    const membersLeft: MemberLeft[] = [
      {
        id: "exodus-1",
        ticoon_id: "user-1",
        ticoon_name: "Team Lead",
        trilovation_id: "troubled-company",
        trilovation_name: "Troubled Startup",
        left_at: "2024-01-15T09:00:00Z",
      },
      {
        id: "exodus-2",
        ticoon_id: "user-2",
        ticoon_name: "Senior Dev",
        trilovation_id: "troubled-company",
        trilovation_name: "Troubled Startup",
        left_at: "2024-01-15T09:30:00Z",
      },
      {
        id: "exodus-3",
        ticoon_id: "user-3",
        ticoon_name: "Product Manager",
        trilovation_id: "troubled-company",
        trilovation_name: "Troubled Startup",
        left_at: "2024-01-15T10:00:00Z",
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.summary).toContain(
      "👋 3 members left 1 trilovation yesterday"
    );
    expect(result.summary).toContain("🏢 Troubled Startup lost 3 members");
    expect(result.summary).toContain("Team Lead left at");
    expect(result.summary).toContain("Senior Dev left at");
    expect(result.summary).toContain("Product Manager left at");
  });

  it("should handle mixed departure patterns", async () => {
    // Mock mix of single and multiple departures
    const membersLeft: MemberLeft[] = [
      {
        id: "single-1",
        ticoon_id: "user-1",
        ticoon_name: "Solo Leaver",
        trilovation_id: "stable-company",
        trilovation_name: "Stable Corp",
        left_at: "2024-01-15T10:00:00Z",
      },
      {
        id: "group-1",
        ticoon_id: "user-2",
        ticoon_name: "Group Member 1",
        trilovation_id: "unstable-company",
        trilovation_name: "Unstable Corp",
        left_at: "2024-01-15T14:00:00Z",
      },
      {
        id: "group-2",
        ticoon_id: "user-3",
        ticoon_name: "Group Member 2",
        trilovation_id: "unstable-company",
        trilovation_name: "Unstable Corp",
        left_at: "2024-01-15T14:30:00Z",
      },
    ];

    mockGetYesterdayMembersLeft.mockResolvedValue(membersLeft);

    const result = await getMembersLeft();

    expect(result.summary).toContain(
      "👋 3 members left 2 trilovations yesterday"
    );
    expect(result.summary).toContain("🏢 Stable Corp lost 1 member");
    expect(result.summary).toContain("🏢 Unstable Corp lost 2 members");
    expect(result.summary).toContain("Solo Leaver");
    expect(result.summary).toContain("Group Member 1");
    expect(result.summary).toContain("Group Member 2");
  });
});
