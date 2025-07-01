import { describe, it, expect, vi, beforeEach } from "vitest";
import { getNewCEOAppointments } from "@/lib/business-metrics/new-ceo-appointments";
import { getYesterdayCEOAppointments } from "@/lib/data-access/trilovations";

// Clean type for CEO appointments
type CEOAppointment = {
  trilovation_id: string;
  trilovation_name: string;
  user_id: string;
  user_name: string;
  appointed_at: string;
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayCEOAppointments: vi.fn(),
}));

// Type the mocked functions
const mockGetYesterdayCEOAppointments = vi.mocked(getYesterdayCEOAppointments);

describe("New CEO Appointments Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  describe("Basic Functionality", () => {
    it("should return success message when no new CEO appointments", async () => {
      // Mock empty appointments array
      mockGetYesterdayCEOAppointments.mockResolvedValue([]);

      const result = await getNewCEOAppointments();

      expect(result.metric).toBe("New CEO Appointments");
      expect(result.summary).toContain(
        "👑 No new CEO appointments were made yesterday."
      );
      expect(result).not.toHaveProperty("details");
    });

    it("should identify single CEO appointment", async () => {
      // Mock single CEO appointment
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Tech Startup",
          user_id: "user-1",
          user_name: "John Doe",
          appointed_at: "2024-01-15T14:30:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.metric).toBe("New CEO Appointments");
      expect(result.summary).toContain(
        "👑 1 new CEO appointment(s) yesterday:"
      );
      expect(result.summary).toContain(
        "• John Doe was appointed as CEO of Tech Startup"
      );
    });

    it("should identify multiple CEO appointments", async () => {
      // Mock multiple CEO appointments
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "SaaS Platform",
          user_id: "user-1",
          user_name: "Alice Johnson",
          appointed_at: "2024-01-15T09:00:00Z",
        },
        {
          trilovation_id: "trilovation-2",
          trilovation_name: "E-commerce App",
          user_id: "user-2",
          user_name: "Bob Wilson",
          appointed_at: "2024-01-15T16:45:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.metric).toBe("New CEO Appointments");
      expect(result.summary).toContain(
        "👑 2 new CEO appointment(s) yesterday:"
      );
      expect(result.summary).toContain(
        "• Alice Johnson was appointed as CEO of SaaS Platform"
      );
      expect(result.summary).toContain(
        "• Bob Wilson was appointed as CEO of E-commerce App"
      );
    });
  });

  describe("Edge Cases", () => {
    it("should handle CEO appointments at midnight boundaries", async () => {
      // Mock appointments at start and end of day
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Early Bird Corp",
          user_id: "user-1",
          user_name: "Dawn Manager",
          appointed_at: "2024-01-15T00:00:01Z", // Just after midnight
        },
        {
          trilovation_id: "trilovation-2",
          trilovation_name: "Night Owl Inc",
          user_id: "user-2",
          user_name: "Late Appointer",
          appointed_at: "2024-01-15T23:59:59Z", // Just before midnight
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain("Dawn Manager");
      expect(result.summary).toContain("Late Appointer");
      expect(result.summary).toContain("Early Bird Corp");
      expect(result.summary).toContain("Night Owl Inc");
    });

    it("should handle CEO appointments with special characters in names", async () => {
      // Mock appointments with special characters and unicode
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Global Tech™ Solutions & Co.",
          user_id: "user-1",
          user_name: "José María O'Connor-Smith™",
          appointed_at: "2024-01-15T12:00:00Z",
        },
        {
          trilovation_id: "trilovation-2",
          trilovation_name: "AI研究所 (Research Lab)",
          user_id: "user-2",
          user_name: "山田太郎",
          appointed_at: "2024-01-15T15:30:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain("José María O'Connor-Smith™");
      expect(result.summary).toContain("Global Tech™ Solutions & Co.");
      expect(result.summary).toContain("山田太郎");
      expect(result.summary).toContain("AI研究所 (Research Lab)");
    });

    it("should handle large number of CEO appointments", async () => {
      // Mock many CEO appointments
      const appointments: CEOAppointment[] = [
        ...Array(10)
          .fill(null)
          .map((_, i) => ({
            trilovation_id: `trilovation-${i}`,
            trilovation_name: `Company ${i + 1}`,
            user_id: `user-${i}`,
            user_name: `CEO ${i + 1}`,
            appointed_at: `2024-01-15T${String((8 + i) % 24).padStart(2, "0")}:00:00Z`,
          })),
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain(
        "👑 10 new CEO appointment(s) yesterday:"
      );
      expect(result.summary).toContain("CEO 1");
      expect(result.summary).toContain("CEO 10");
      expect(result.summary).toContain("Company 1");
      expect(result.summary).toContain("Company 10");
    });

    it("should handle same person appointed as CEO of multiple trilovations", async () => {
      // Mock same person becoming CEO of different trilovations
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Project Alpha",
          user_id: "user-1",
          user_name: "Multi-CEO Leader",
          appointed_at: "2024-01-15T09:00:00Z",
        },
        {
          trilovation_id: "trilovation-2",
          trilovation_name: "Project Beta",
          user_id: "user-1",
          user_name: "Multi-CEO Leader",
          appointed_at: "2024-01-15T15:00:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain(
        "👑 2 new CEO appointment(s) yesterday:"
      );
      expect(result.summary).toContain(
        "• Multi-CEO Leader was appointed as CEO of Project Alpha"
      );
      expect(result.summary).toContain(
        "• Multi-CEO Leader was appointed as CEO of Project Beta"
      );
      // Should show the same person twice in different contexts
      expect((result.summary.match(/Multi-CEO Leader/g) || []).length).toBe(2);
    });
  });

  describe("Business Scenarios", () => {
    it("should handle initial CEO appointment for new trilovation", async () => {
      // Mock initial CEO appointment scenario
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-new",
          trilovation_name: "Brand New Startup",
          user_id: "user-founder",
          user_name: "Founder CEO",
          appointed_at: "2024-01-15T10:00:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain("Founder CEO");
      expect(result.summary).toContain("Brand New Startup");
    });

    it("should handle CEO succession appointment", async () => {
      // Mock CEO succession scenario (new CEO after previous one was removed)
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-succession",
          trilovation_name: "Established Company",
          user_id: "user-successor",
          user_name: "Successor Leader",
          appointed_at: "2024-01-15T14:30:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain("Successor Leader");
      expect(result.summary).toContain("Established Company");
    });

    it("should handle rapid CEO changes (multiple appointments same trilovation)", async () => {
      // Mock scenario where same trilovation has multiple CEO changes in one day
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-unstable",
          trilovation_name: "Volatile Corp",
          user_id: "user-interim",
          user_name: "Interim CEO",
          appointed_at: "2024-01-15T09:00:00Z",
        },
        {
          trilovation_id: "trilovation-unstable",
          trilovation_name: "Volatile Corp",
          user_id: "user-permanent",
          user_name: "Permanent CEO",
          appointed_at: "2024-01-15T17:00:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain(
        "👑 2 new CEO appointment(s) yesterday:"
      );
      expect(result.summary).toContain("Interim CEO");
      expect(result.summary).toContain("Permanent CEO");
      expect(result.summary).toContain("Volatile Corp");
      // Should show Volatile Corp twice
      expect((result.summary.match(/Volatile Corp/g) || []).length).toBe(2);
    });

    it("should handle CEO appointments after bankruptcy recovery", async () => {
      // Mock scenario where CEO is appointed after bankruptcy (automatic succession)
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-recovery",
          trilovation_name: "Recovery Inc",
          user_id: "user-recovery",
          user_name: "Recovery Expert",
          appointed_at: "2024-01-15T11:30:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain("Recovery Expert");
      expect(result.summary).toContain("Recovery Inc");
    });
  });

  describe("Data Validation", () => {
    it("should return correct data structure", async () => {
      // Mock any valid response
      mockGetYesterdayCEOAppointments.mockResolvedValue([]);

      const result = await getNewCEOAppointments();

      // Check structure - should only have metric and summary
      expect(result).toHaveProperty("metric");
      expect(result).toHaveProperty("summary");
      expect(Object.keys(result)).toHaveLength(2);

      // Check types
      expect(typeof result.metric).toBe("string");
      expect(typeof result.summary).toBe("string");
    });

    it("should handle appointments with minimal content", async () => {
      // Mock appointment with very short names
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "t1",
          trilovation_name: "X",
          user_id: "u1",
          user_name: "A",
          appointed_at: "2024-01-15T12:00:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain("• A was appointed as CEO of X");
    });

    it("should handle appointments with very long names", async () => {
      // Mock appointment with extremely long names
      const longUserName =
        "Dr. Alexander Maximilian Richardson-Worthington III, PhD, MBA, CTO";
      const longTrilovationName =
        "Advanced Artificial Intelligence and Machine Learning Solutions for Enterprise Digital Transformation Inc.";

      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-long",
          trilovation_name: longTrilovationName,
          user_id: "user-long",
          user_name: longUserName,
          appointed_at: "2024-01-15T13:45:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain(longUserName);
      expect(result.summary).toContain(longTrilovationName);
    });
  });

  describe("Error Handling", () => {
    it("should handle database query errors gracefully", async () => {
      // Mock database error
      mockGetYesterdayCEOAppointments.mockRejectedValue(
        new Error("Database connection failed")
      );

      const result = await getNewCEOAppointments();

      expect(result.metric).toBe("New CEO Appointments");
      expect(result.summary).toContain(
        "❌ Error: Unable to assess new CEO appointments. Please check system logs."
      );
    });

    it("should handle network timeout errors", async () => {
      // Mock network timeout
      mockGetYesterdayCEOAppointments.mockRejectedValue(
        new Error("Request timeout")
      );

      const result = await getNewCEOAppointments();

      expect(result.metric).toBe("New CEO Appointments");
      expect(result.summary).toContain(
        "❌ Error: Unable to assess new CEO appointments"
      );
    });

    it("should handle unexpected data format errors", async () => {
      // Mock unexpected error type
      mockGetYesterdayCEOAppointments.mockRejectedValue("Unexpected error");

      const result = await getNewCEOAppointments();

      expect(result.metric).toBe("New CEO Appointments");
      expect(result.summary).toContain(
        "❌ Error: Unable to assess new CEO appointments"
      );
    });

    it("should handle null/undefined responses", async () => {
      // Mock null response (should be handled by data access layer, but test defensive programming)
      // @ts-expect-error Testing edge case with null response
      mockGetYesterdayCEOAppointments.mockResolvedValue(null);

      // This should not crash - the function should handle gracefully
      const result = await getNewCEOAppointments();
      expect(result.metric).toBe("New CEO Appointments");
      // The exact behavior depends on implementation, but it shouldn't crash
    });
  });

  describe("Time-based Scenarios", () => {
    it("should handle CEO appointments throughout the day", async () => {
      // Mock appointments at different times of day
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Early Corp",
          user_id: "user-1",
          user_name: "Morning CEO",
          appointed_at: "2024-01-15T06:00:00Z",
        },
        {
          trilovation_id: "trilovation-2",
          trilovation_name: "Midday Corp",
          user_id: "user-2",
          user_name: "Noon CEO",
          appointed_at: "2024-01-15T12:00:00Z",
        },
        {
          trilovation_id: "trilovation-3",
          trilovation_name: "Evening Corp",
          user_id: "user-3",
          user_name: "Evening CEO",
          appointed_at: "2024-01-15T18:00:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain("Morning CEO");
      expect(result.summary).toContain("Noon CEO");
      expect(result.summary).toContain("Evening CEO");
    });

    it("should handle appointments with different date formats", async () => {
      // Mock appointments with various timestamp formats
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "trilovation-1",
          trilovation_name: "Format Test Corp",
          user_id: "user-1",
          user_name: "Format CEO",
          appointed_at: "2024-01-15T10:30:45.123Z", // With milliseconds
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain("Format CEO");
      expect(result.summary).toContain("Format Test Corp");
    });
  });

  describe("Integration Scenarios", () => {
    it("should work correctly with empty database", async () => {
      // Mock scenario where database is empty but accessible
      mockGetYesterdayCEOAppointments.mockResolvedValue([]);

      const result = await getNewCEOAppointments();

      expect(result.metric).toBe("New CEO Appointments");
      expect(result.summary).toContain(
        "👑 No new CEO appointments were made yesterday."
      );
    });

    it("should handle mixed appointment scenarios", async () => {
      // Mock realistic mixed scenario
      const appointments: CEOAppointment[] = [
        {
          trilovation_id: "startup-new",
          trilovation_name: "Fresh Startup",
          user_id: "founder-1",
          user_name: "Startup Founder",
          appointed_at: "2024-01-15T09:15:00Z",
        },
        {
          trilovation_id: "corp-succession",
          trilovation_name: "Established Corp",
          user_id: "executive-1",
          user_name: "Senior Executive",
          appointed_at: "2024-01-15T14:20:00Z",
        },
        {
          trilovation_id: "recovery-co",
          trilovation_name: "Turnaround Co",
          user_id: "specialist-1",
          user_name: "Turnaround Specialist",
          appointed_at: "2024-01-15T16:45:00Z",
        },
      ];

      mockGetYesterdayCEOAppointments.mockResolvedValue(appointments);

      const result = await getNewCEOAppointments();

      expect(result.summary).toContain(
        "👑 3 new CEO appointment(s) yesterday:"
      );
      expect(result.summary).toContain("Startup Founder");
      expect(result.summary).toContain("Senior Executive");
      expect(result.summary).toContain("Turnaround Specialist");
      expect(result.summary).toContain("Fresh Startup");
      expect(result.summary).toContain("Established Corp");
      expect(result.summary).toContain("Turnaround Co");
    });
  });
});
