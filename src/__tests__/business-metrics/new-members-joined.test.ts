import { describe, it, expect, vi, beforeEach } from "vitest";
import { getNewMembersJoined } from "@/lib/business-metrics/new-members-joined";
import { getYesterdayNewMembers } from "@/lib/data-access/trilovations";

// Clean type for new members
type NewMember = {
  id: string;
  ticoon_id: string;
  ticoon_name: string;
  trilovation_id: string;
  trilovation_name: string;
  joined_at: string;
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayNewMembers: vi.fn(),
}));

// Type the mocked functions
const mockGetYesterdayNewMembers = vi.mocked(getYesterdayNewMembers);

describe("New Members Joined Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  it("should return success message when no new members joined", async () => {
    // Mock empty members array
    mockGetYesterdayNewMembers.mockResolvedValue([]);

    const result = await getNewMembersJoined();

    expect(result.metric).toBe("New Members Joined");
    expect(result.summary).toContain(
      "👥 No new members joined any trilovations yesterday"
    );
    expect(result).not.toHaveProperty("details");
  });

  it("should identify single member joining a trilovation", async () => {
    // Mock single new member
    const newMembers: NewMember[] = [
      {
        id: "member-1",
        ticoon_id: "user-1",
        ticoon_name: "John Doe",
        trilovation_id: "trilovation-1",
        trilovation_name: "Tech Startup",
        joined_at: "2024-01-15T14:30:00Z",
      },
    ];

    mockGetYesterdayNewMembers.mockResolvedValue(newMembers);

    const result = await getNewMembersJoined();

    expect(result.metric).toBe("New Members Joined");
    expect(result.summary).toContain(
      "👥 1 new member joined 1 trilovation yesterday"
    );
    expect(result.summary).toContain("🏢 Tech Startup gained 1 new member");
    expect(result.summary).toContain("John Doe joined at");
    expect(result.summary).toContain("UTC");
  });

  it("should identify multiple members joining same trilovation", async () => {
    // Mock multiple members joining same trilovation
    const newMembers: NewMember[] = [
      {
        id: "member-1",
        ticoon_id: "user-1",
        ticoon_name: "John Doe",
        trilovation_id: "trilovation-1",
        trilovation_name: "SaaS Platform",
        joined_at: "2024-01-15T09:00:00Z",
      },
      {
        id: "member-2",
        ticoon_id: "user-2",
        ticoon_name: "Jane Smith",
        trilovation_id: "trilovation-1",
        trilovation_name: "SaaS Platform",
        joined_at: "2024-01-15T16:45:00Z",
      },
    ];

    mockGetYesterdayNewMembers.mockResolvedValue(newMembers);

    const result = await getNewMembersJoined();

    expect(result.metric).toBe("New Members Joined");
    expect(result.summary).toContain(
      "👥 2 new members joined 1 trilovation yesterday"
    );
    expect(result.summary).toContain("🏢 SaaS Platform gained 2 new members");
    expect(result.summary).toContain("John Doe joined at");
    expect(result.summary).toContain("Jane Smith joined at");
  });

  it("should identify members joining different trilovations", async () => {
    // Mock members joining different trilovations
    const newMembers: NewMember[] = [
      {
        id: "member-1",
        ticoon_id: "user-1",
        ticoon_name: "Alice Johnson",
        trilovation_id: "trilovation-1",
        trilovation_name: "Startup Alpha",
        joined_at: "2024-01-15T10:00:00Z",
      },
      {
        id: "member-2",
        ticoon_id: "user-2",
        ticoon_name: "Bob Wilson",
        trilovation_id: "trilovation-2",
        trilovation_name: "Startup Beta",
        joined_at: "2024-01-15T15:30:00Z",
      },
    ];

    mockGetYesterdayNewMembers.mockResolvedValue(newMembers);

    const result = await getNewMembersJoined();

    expect(result.metric).toBe("New Members Joined");
    expect(result.summary).toContain(
      "👥 2 new members joined 2 trilovations yesterday"
    );
    expect(result.summary).toContain("🏢 Startup Alpha gained 1 new member");
    expect(result.summary).toContain("🏢 Startup Beta gained 1 new member");
    expect(result.summary).toContain("Alice Johnson joined at");
    expect(result.summary).toContain("Bob Wilson joined at");
  });

  it("should handle database query errors gracefully", async () => {
    // Mock database error
    mockGetYesterdayNewMembers.mockRejectedValue(
      new Error("Database connection failed")
    );

    const result = await getNewMembersJoined();

    expect(result.metric).toBe("New Members Joined");
    expect(result.summary).toContain(
      "❌ Error: Unable to assess yesterday's new members"
    );
  });

  it("should return correct data structure", async () => {
    // Mock any valid response
    mockGetYesterdayNewMembers.mockResolvedValue([]);

    const result = await getNewMembersJoined();

    // Check structure - should only have metric and summary
    expect(result).toHaveProperty("metric");
    expect(result).toHaveProperty("summary");
    expect(Object.keys(result)).toHaveLength(2);

    // Check types
    expect(typeof result.metric).toBe("string");
    expect(typeof result.summary).toBe("string");
  });

  it("should format join times correctly", async () => {
    // Mock members with different join times
    const newMembers: NewMember[] = [
      {
        id: "morning-1",
        ticoon_id: "user-1",
        ticoon_name: "Early Bird",
        trilovation_id: "trilovation-1",
        trilovation_name: "Morning Company",
        joined_at: "2024-01-15T06:30:00Z",
      },
      {
        id: "evening-1",
        ticoon_id: "user-2",
        ticoon_name: "Night Owl",
        trilovation_id: "trilovation-2",
        trilovation_name: "Evening Company",
        joined_at: "2024-01-15T22:15:00Z",
      },
    ];

    mockGetYesterdayNewMembers.mockResolvedValue(newMembers);

    const result = await getNewMembersJoined();

    expect(result.summary).toContain("Early Bird joined at");
    expect(result.summary).toContain("Night Owl joined at");
    // Should contain UTC timezone indicators
    expect(result.summary).toContain("UTC");
  });

  it("should handle members with special characters in names", async () => {
    // Mock members with special characters and unicode
    const newMembers: NewMember[] = [
      {
        id: "special-1",
        ticoon_id: "user-1",
        ticoon_name: "José María O'Connor-Smith™",
        trilovation_id: "trilovation-1",
        trilovation_name: "Global Tech™ Solutions & Co.",
        joined_at: "2024-01-15T12:00:00Z",
      },
    ];

    mockGetYesterdayNewMembers.mockResolvedValue(newMembers);

    const result = await getNewMembersJoined();

    expect(result.summary).toContain("José María O'Connor-Smith™");
    expect(result.summary).toContain("Global Tech™ Solutions & Co.");
  });

  it("should handle large number of new members", async () => {
    // Mock many new members
    const newMembers: NewMember[] = [
      ...Array(10)
        .fill(null)
        .map((_, i) => ({
          id: `member-${i}`,
          ticoon_id: `user-${i}`,
          ticoon_name: `Member ${i + 1}`,
          trilovation_id: `trilovation-${i % 3}`, // 3 different trilovations
          trilovation_name: `Company ${(i % 3) + 1}`,
          joined_at: `2024-01-15T${String((8 + i) % 24).padStart(2, "0")}:00:00Z`,
        })),
    ];

    mockGetYesterdayNewMembers.mockResolvedValue(newMembers);

    const result = await getNewMembersJoined();

    expect(result.summary).toContain(
      "👥 10 new members joined 3 trilovations yesterday"
    );
    expect(result.summary).toContain("Member 1");
    expect(result.summary).toContain("Member 10");
    expect(result.summary).toContain("Company 1");
    expect(result.summary).toContain("Company 3");
  });

  it("should handle members joining at midnight boundaries", async () => {
    // Mock members joining at start and end of day
    const newMembers: NewMember[] = [
      {
        id: "midnight-start",
        ticoon_id: "user-1",
        ticoon_name: "Early Joiner",
        trilovation_id: "trilovation-1",
        trilovation_name: "Always On Corp",
        joined_at: "2024-01-15T00:00:01Z", // Just after midnight
      },
      {
        id: "midnight-end",
        ticoon_id: "user-2",
        ticoon_name: "Late Joiner",
        trilovation_id: "trilovation-2",
        trilovation_name: "Last Minute Corp",
        joined_at: "2024-01-15T23:59:59Z", // Just before midnight
      },
    ];

    mockGetYesterdayNewMembers.mockResolvedValue(newMembers);

    const result = await getNewMembersJoined();

    expect(result.summary).toContain("Early Joiner");
    expect(result.summary).toContain("Late Joiner");
    expect(result.summary).toContain("Always On Corp");
    expect(result.summary).toContain("Last Minute Corp");
  });

  it("should handle same member joining multiple trilovations", async () => {
    // Mock same person joining different trilovations
    const newMembers: NewMember[] = [
      {
        id: "member-1",
        ticoon_id: "user-1",
        ticoon_name: "Multi-Project Dev",
        trilovation_id: "trilovation-1",
        trilovation_name: "Project A",
        joined_at: "2024-01-15T09:00:00Z",
      },
      {
        id: "member-2",
        ticoon_id: "user-1",
        ticoon_name: "Multi-Project Dev",
        trilovation_id: "trilovation-2",
        trilovation_name: "Project B",
        joined_at: "2024-01-15T15:00:00Z",
      },
    ];

    mockGetYesterdayNewMembers.mockResolvedValue(newMembers);

    const result = await getNewMembersJoined();

    // Should count unique people, not entries - same person joining 2 trilovations = 1 member
    expect(result.summary).toContain(
      "👥 1 new member joined 2 trilovations yesterday"
    );
    expect(result.summary).toContain("🏢 Project A gained 1 new member");
    expect(result.summary).toContain("🏢 Project B gained 1 new member");
    // Should show the same person twice in different contexts
    expect((result.summary.match(/Multi-Project Dev/g) || []).length).toBe(2);
  });
});
