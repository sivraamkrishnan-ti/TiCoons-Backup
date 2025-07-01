import { describe, it, expect, vi, beforeEach } from "vitest";
import { getCEORemovals } from "@/lib/business-metrics/ceo-removals";
import { getYesterdayCEORemovals } from "@/lib/data-access/trilovations";

// Clean type for CEO removals
type CEORemoval = {
  trilovation_id: string;
  trilovation_name: string;
  user_id: string;
  user_name: string;
  event_type: string;
  event_reason: string;
  removed_at: string;
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayCEORemovals: vi.fn(),
}));

// Type the mocked functions
const mockGetYesterdayCEORemovals = vi.mocked(getYesterdayCEORemovals);

describe("CEO Removals Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  describe("Basic Functionality", () => {
    it("should return success message when no CEO removals", async () => {
      // Mock empty removals array
      mockGetYesterdayCEORemovals.mockResolvedValue([]);

      const result = await getCEORemovals();

      expect(result.metric).toBe("CEO Removals");
      expect(result.summary).toContain("👑 No CEOs were removed yesterday.");
      expect(result).not.toHaveProperty("details");
    });

    it("should identify single CEO removal", async () => {
      // Mock single CEO removal
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Tech Startup",
          user_id: "user-1",
          user_name: "John Doe",
          event_type: "REMOVED_MANUAL",
          event_reason: "Manual CEO transfer",
          removed_at: "2024-01-15T14:30:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.metric).toBe("CEO Removals");
      expect(result.summary).toContain("🚪 1 CEO removal(s) yesterday:");
      expect(result.summary).toContain(
        "• John Doe from Tech Startup - 🔄 Manually transferred: Manual CEO transfer"
      );
    });

    it("should identify multiple CEO removals with different types", async () => {
      // Mock multiple CEO removals with different event types
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Bankrupt Corp",
          user_id: "user-1",
          user_name: "Failed CEO",
          event_type: "REMOVED_BANKRUPTCY",
          event_reason: "Trilovation went bankrupt with shortfall of $5000",
          removed_at: "2024-01-15T09:00:00Z",
        },
        {
          trilovation_id: "trilovation-2",
          trilovation_name: "Succession Corp",
          user_id: "user-2",
          user_name: "Departed CEO",
          event_type: "REMOVED_SUCCESSION",
          event_reason: "User role changed from ticoon to investor",
          removed_at: "2024-01-15T16:45:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.metric).toBe("CEO Removals");
      expect(result.summary).toContain("🚪 2 CEO removal(s) yesterday:");
      expect(result.summary).toContain(
        "• Failed CEO from Bankrupt Corp - 🔥 Fired due to bankruptcy: Trilovation went bankrupt with shortfall of $5000"
      );
      expect(result.summary).toContain(
        "• Departed CEO from Succession Corp - 📤 Removed due to succession: User role changed from ticoon to investor"
      );
    });
  });

  describe("Event Type Formatting", () => {
    it("should format bankruptcy removal correctly", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Failed Startup",
          user_id: "user-1",
          user_name: "Bankrupt CEO",
          event_type: "REMOVED_BANKRUPTCY",
          event_reason: "Trilovation went bankrupt with shortfall of $10000",
          removed_at: "2024-01-15T12:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("🔥 Fired due to bankruptcy");
      expect(result.summary).toContain("shortfall of $10000");
    });

    it("should format succession removal correctly", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Changing Corp",
          user_id: "user-1",
          user_name: "Transitioning CEO",
          event_type: "REMOVED_SUCCESSION",
          event_reason: "TiCoon-Trilovation relationship removed",
          removed_at: "2024-01-15T15:30:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("📤 Removed due to succession");
      expect(result.summary).toContain(
        "TiCoon-Trilovation relationship removed"
      );
    });

    it("should format manual removal correctly", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Strategic Corp",
          user_id: "user-1",
          user_name: "Replaced CEO",
          event_type: "REMOVED_MANUAL",
          event_reason: "Manual CEO transfer",
          removed_at: "2024-01-15T11:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("🔄 Manually transferred");
      expect(result.summary).toContain("Manual CEO transfer");
    });

    it("should handle unknown event types gracefully", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Unknown Corp",
          user_id: "user-1",
          user_name: "Mystery CEO",
          event_type: "UNKNOWN_TYPE",
          event_reason: "Unknown reason",
          removed_at: "2024-01-15T13:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("❌ Removed");
      expect(result.summary).toContain("Unknown reason");
    });
  });

  describe("Business Scenarios", () => {
    it("should handle multiple bankruptcies in one day", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Failing Corp A",
          user_id: "user-1",
          user_name: "CEO Alpha",
          event_type: "REMOVED_BANKRUPTCY",
          event_reason: "Trilovation went bankrupt with shortfall of $3000",
          removed_at: "2024-01-15T09:00:00Z",
        },
        {
          trilovation_id: "trilovation-2",
          trilovation_name: "Failing Corp B",
          user_id: "user-2",
          user_name: "CEO Beta",
          event_type: "REMOVED_BANKRUPTCY",
          event_reason: "Trilovation went bankrupt with shortfall of $7500",
          removed_at: "2024-01-15T14:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("🚪 2 CEO removal(s) yesterday:");
      expect(result.summary).toContain("CEO Alpha");
      expect(result.summary).toContain("CEO Beta");
      expect(result.summary).toContain("$3000");
      expect(result.summary).toContain("$7500");
    });

    it("should handle rapid CEO changes (same trilovation)", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-unstable",
          trilovation_name: "Volatile Corp",
          user_id: "user-1",
          user_name: "First CEO",
          event_type: "REMOVED_MANUAL",
          event_reason: "Performance issues",
          removed_at: "2024-01-15T10:00:00Z",
        },
        {
          trilovation_id: "trilovation-unstable",
          trilovation_name: "Volatile Corp",
          user_id: "user-2",
          user_name: "Second CEO",
          event_type: "REMOVED_MANUAL",
          event_reason: "Strategic disagreement",
          removed_at: "2024-01-15T16:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("First CEO from Volatile Corp");
      expect(result.summary).toContain("Second CEO from Volatile Corp");
      expect(result.summary).toContain("Performance issues");
      expect(result.summary).toContain("Strategic disagreement");
    });

    it("should handle user role changes triggering succession", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Role Change Corp",
          user_id: "user-1",
          user_name: "Changing User",
          event_type: "REMOVED_SUCCESSION",
          event_reason: "User role changed from ticoon to investor",
          removed_at: "2024-01-15T12:30:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("📤 Removed due to succession");
      expect(result.summary).toContain("role changed from ticoon to investor");
    });

    it("should handle user account deletion", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Deletion Corp",
          user_id: "user-1",
          user_name: "Deleted User",
          event_type: "REMOVED_SUCCESSION",
          event_reason: "User account deleted",
          removed_at: "2024-01-15T17:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("User account deleted");
    });
  });

  describe("Edge Cases", () => {
    it("should handle removals with missing reasons", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "No Reason Corp",
          user_id: "user-1",
          user_name: "Mysterious CEO",
          event_type: "REMOVED_MANUAL",
          event_reason: "",
          removed_at: "2024-01-15T12:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("Mysterious CEO");
      // Should handle empty reason gracefully
    });

    it("should handle removals with special characters in names", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Global Tech™ Solutions & Co.",
          user_id: "user-1",
          user_name: "José María O'Connor-Smith™",
          event_type: "REMOVED_BANKRUPTCY",
          event_reason: "Bankruptcy with €50,000 shortfall",
          removed_at: "2024-01-15T12:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("José María O'Connor-Smith™");
      expect(result.summary).toContain("Global Tech™ Solutions & Co.");
      expect(result.summary).toContain("€50,000");
    });

    it("should handle removals at midnight boundaries", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Early Corp",
          user_id: "user-1",
          user_name: "Early Removal",
          event_type: "REMOVED_MANUAL",
          event_reason: "Midnight decision",
          removed_at: "2024-01-15T00:00:01Z",
        },
        {
          trilovation_id: "trilovation-2",
          trilovation_name: "Late Corp",
          user_id: "user-2",
          user_name: "Late Removal",
          event_type: "REMOVED_SUCCESSION",
          event_reason: "Last minute change",
          removed_at: "2024-01-15T23:59:59Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("Early Removal");
      expect(result.summary).toContain("Late Removal");
      expect(result.summary).toContain("Midnight decision");
      expect(result.summary).toContain("Last minute change");
    });

    it("should handle large number of CEO removals", async () => {
      const removals: CEORemoval[] = [
        ...Array(8)
          .fill(null)
          .map((_, i) => ({
            trilovation_id: `trilovation-${i}`,
            trilovation_name: `Company ${i + 1}`,
            user_id: `user-${i}`,
            user_name: `CEO ${i + 1}`,
            event_type:
              i % 3 === 0
                ? "REMOVED_BANKRUPTCY"
                : i % 3 === 1
                  ? "REMOVED_SUCCESSION"
                  : "REMOVED_MANUAL",
            event_reason: `Reason for removal ${i + 1}`,
            removed_at: `2024-01-15T${String((8 + i) % 24).padStart(2, "0")}:00:00Z`,
          })),
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("🚪 8 CEO removal(s) yesterday:");
      expect(result.summary).toContain("CEO 1");
      expect(result.summary).toContain("CEO 8");
      expect(result.summary).toContain("Company 1");
      expect(result.summary).toContain("Company 8");
    });
  });

  describe("Data Validation", () => {
    it("should return correct data structure", async () => {
      mockGetYesterdayCEORemovals.mockResolvedValue([]);

      const result = await getCEORemovals();

      expect(result).toHaveProperty("metric");
      expect(result).toHaveProperty("summary");
      expect(Object.keys(result)).toHaveLength(2);

      expect(typeof result.metric).toBe("string");
      expect(typeof result.summary).toBe("string");
    });

    it("should handle removals with minimal content", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "t1",
          trilovation_name: "X",
          user_id: "u1",
          user_name: "A",
          event_type: "REMOVED_MANUAL",
          event_reason: "Short",
          removed_at: "2024-01-15T12:00:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain(
        "• A from X - 🔄 Manually transferred: Short"
      );
    });

    it("should handle removals with very long content", async () => {
      const longReason =
        "This is an extremely long reason for CEO removal that includes detailed explanations about performance issues, strategic disagreements, board decisions, and various other factors that led to this decision being made after extensive deliberation and consultation with stakeholders.";

      const removals: CEORemoval[] = [
        {
          trilovation_id: "trilovation-long",
          trilovation_name:
            "Very Long Company Name With Multiple Words And Descriptors Inc.",
          user_id: "user-long",
          user_name: "Dr. Alexander Maximilian Richardson-Worthington III",
          event_type: "REMOVED_MANUAL",
          event_reason: longReason,
          removed_at: "2024-01-15T13:45:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain(
        "Dr. Alexander Maximilian Richardson-Worthington III"
      );
      expect(result.summary).toContain("Very Long Company Name");
      expect(result.summary).toContain("extremely long reason");
    });
  });

  describe("Error Handling", () => {
    it("should handle database query errors gracefully", async () => {
      mockGetYesterdayCEORemovals.mockRejectedValue(
        new Error("Database connection failed")
      );

      const result = await getCEORemovals();

      expect(result.metric).toBe("CEO Removals");
      expect(result.summary).toContain(
        "❌ Error: Unable to assess CEO removals. Please check system logs."
      );
    });

    it("should handle network timeout errors", async () => {
      mockGetYesterdayCEORemovals.mockRejectedValue(
        new Error("Request timeout")
      );

      const result = await getCEORemovals();

      expect(result.metric).toBe("CEO Removals");
      expect(result.summary).toContain(
        "❌ Error: Unable to assess CEO removals"
      );
    });

    it("should handle unexpected data format errors", async () => {
      mockGetYesterdayCEORemovals.mockRejectedValue("Unexpected error");

      const result = await getCEORemovals();

      expect(result.metric).toBe("CEO Removals");
      expect(result.summary).toContain(
        "❌ Error: Unable to assess CEO removals"
      );
    });

    it("should handle null/undefined responses", async () => {
      // @ts-expect-error Testing edge case with null response
      mockGetYesterdayCEORemovals.mockResolvedValue(null);

      const result = await getCEORemovals();
      expect(result.metric).toBe("CEO Removals");
      // Should not crash
    });
  });

  describe("Mixed Scenarios", () => {
    it("should handle realistic mixed removal scenarios", async () => {
      const removals: CEORemoval[] = [
        {
          trilovation_id: "startup-fail",
          trilovation_name: "Failed Startup",
          user_id: "founder-1",
          user_name: "Startup Founder",
          event_type: "REMOVED_BANKRUPTCY",
          event_reason: "Trilovation went bankrupt with shortfall of $15000",
          removed_at: "2024-01-15T09:15:00Z",
        },
        {
          trilovation_id: "corp-transition",
          trilovation_name: "Transitioning Corp",
          user_id: "executive-1",
          user_name: "Departing Executive",
          event_type: "REMOVED_SUCCESSION",
          event_reason: "TiCoon-Trilovation relationship removed",
          removed_at: "2024-01-15T14:20:00Z",
        },
        {
          trilovation_id: "strategic-change",
          trilovation_name: "Strategic Co",
          user_id: "leader-1",
          user_name: "Strategic Leader",
          event_type: "REMOVED_MANUAL",
          event_reason: "Manual CEO transfer for new direction",
          removed_at: "2024-01-15T16:45:00Z",
        },
      ];

      mockGetYesterdayCEORemovals.mockResolvedValue(removals);

      const result = await getCEORemovals();

      expect(result.summary).toContain("🚪 3 CEO removal(s) yesterday:");
      expect(result.summary).toContain("🔥 Fired due to bankruptcy");
      expect(result.summary).toContain("📤 Removed due to succession");
      expect(result.summary).toContain("🔄 Manually transferred");
      expect(result.summary).toContain("$15000");
      expect(result.summary).toContain("new direction");
    });
  });
});
