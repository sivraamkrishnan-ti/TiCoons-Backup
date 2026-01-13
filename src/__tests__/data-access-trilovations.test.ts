import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getActiveTrilovations,
  calculateTrilovationRunway,
  getYesterdayEstablishedTrilovations,
  getYesterdayClosedTrilovations,
  getYesterdayRevenueGeneratingTrilovations,
  getYesterdayReactivatedTrilovations,
  getYesterdayCompletedMilestones,
  getYesterdayNewMembers,
  getYesterdayMembersLeft,
  getYesterdayCEOAppointments,
  getYesterdayCEORemovals,
  CEO_REMOVAL_EVENT_TYPES,
} from "@/lib/data-access/trilovations";
import { getYesterdayRangeUTC } from "@/lib/utils";

// Mock the utils module
vi.mock("@/lib/utils", () => ({
  getYesterdayRangeUTC: vi.fn(),
}));

// Mock Supabase client creation
const mockSupabaseClient = {
  from: vi.fn(),
  rpc: vi.fn(),
};

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => mockSupabaseClient),
}));

describe("Data Access - Trilovations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Set up default environment variables
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
    // Mock yesterday range
    vi.mocked(getYesterdayRangeUTC).mockReturnValue({
      start: new Date("2024-01-15T00:00:00.000Z"),
      end: new Date("2024-01-15T23:59:59.999Z"),
    });
  });

  afterEach(() => {
    // Clear module cache to reset singleton
    vi.resetModules();
  });

  describe("CEO_REMOVAL_EVENT_TYPES", () => {
    it("should export correct event types", () => {
      expect(CEO_REMOVAL_EVENT_TYPES).toEqual([
        "REMOVED_BANKRUPTCY",
        "REMOVED_SUCCESSION",
        "REMOVED_MANUAL",
      ]);
    });
  });

  describe("getActiveTrilovations", () => {
    it("should return active trilovations successfully", async () => {
      const mockData = [
        {
          id: "1",
          name: "Test Trilovation",
          description: "Test description",
          current_funds: 1000,
          daily_cost: 50,
          status: "ACTIVE",
        },
      ];

      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ data: mockData, error: null }),
      });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getActiveTrilovations();

      expect(result).toEqual(mockData);
      expect(mockSupabaseClient.from).toHaveBeenCalledWith("trilovations");
      expect(mockSelect).toHaveBeenCalledWith(
        "id, name, description, current_funds, daily_cost, status"
      );
    });

    it("should return empty array when no active trilovations", async () => {
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ data: [], error: null }),
      });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getActiveTrilovations();

      expect(result).toEqual([]);
    });

    it("should throw error when Supabase query fails", async () => {
      const mockError = { message: "Database error", code: "42P01" };
      const mockSelect = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ data: null, error: mockError }),
      });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      await expect(getActiveTrilovations()).rejects.toThrow(
        "Failed to fetch active trilovations: Database error"
      );
    });
  });

  describe("calculateTrilovationRunway", () => {
    it("should calculate runway successfully", async () => {
      const mockRunway = 30;

      mockSupabaseClient.rpc.mockResolvedValue({
        data: mockRunway,
        error: null,
      });

      const result = await calculateTrilovationRunway("trilovation-1");

      expect(result).toBe(mockRunway);
      expect(mockSupabaseClient.rpc).toHaveBeenCalledWith(
        "calculate_runway_weekdays",
        { trilovation_id: "trilovation-1" }
      );
    });

    it("should throw error when RPC fails", async () => {
      const mockError = { message: "RPC error", code: "42P01" };

      mockSupabaseClient.rpc.mockResolvedValue({
        data: null,
        error: mockError,
      });

      await expect(calculateTrilovationRunway("trilovation-1")).rejects.toThrow(
        "Failed to calculate runway for trilovation trilovation-1: RPC error"
      );
    });

    it("should throw error when data is null", async () => {
      mockSupabaseClient.rpc.mockResolvedValue({
        data: null,
        error: null,
      });

      await expect(calculateTrilovationRunway("trilovation-1")).rejects.toThrow(
        "No runway data returned for trilovation trilovation-1"
      );
    });
  });

  describe("getYesterdayEstablishedTrilovations", () => {
    it("should return trilovations established yesterday", async () => {
      const mockData = [
        {
          id: "1",
          name: "New Trilovation",
          status: "ACTIVE",
          current_funds: 1000,
          daily_cost: 50,
          created_at: "2024-01-15T10:00:00Z",
        },
      ];

      const mockOrder = vi.fn().mockResolvedValue({
        data: mockData,
        error: null,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockSelect = vi.fn().mockReturnValue({ gte: mockGte });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayEstablishedTrilovations();

      expect(result).toEqual(mockData);
      expect(mockSupabaseClient.from).toHaveBeenCalledWith("trilovations");
    });

    it("should return empty array when no trilovations established", async () => {
      const mockOrder = vi.fn().mockResolvedValue({
        data: [],
        error: null,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockSelect = vi.fn().mockReturnValue({ gte: mockGte });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayEstablishedTrilovations();

      expect(result).toEqual([]);
    });

    it("should throw error when query fails", async () => {
      const mockError = { message: "Query error", code: "42P01" };
      const mockOrder = vi.fn().mockResolvedValue({
        data: null,
        error: mockError,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockSelect = vi.fn().mockReturnValue({ gte: mockGte });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      await expect(getYesterdayEstablishedTrilovations()).rejects.toThrow(
        "Failed to fetch yesterday's established trilovations: Query error"
      );
    });
  });

  describe("getYesterdayClosedTrilovations", () => {
    it("should return closed trilovations from audit logs", async () => {
      const mockAuditData = [
        {
          record_id: "1",
          old_data: { status: "ACTIVE" },
          new_data: { status: "ABANDONED" },
          changed_at: "2024-01-15T10:00:00Z",
        },
      ];

      const mockTrilovationData = [
        {
          id: "1",
          name: "Closed Trilovation",
          status: "ABANDONED",
          total_revenue: 5000,
          current_funds: 0,
          created_at: "2024-01-01T00:00:00Z",
        },
      ];

      const mockIn2 = vi.fn().mockResolvedValue({
        data: mockTrilovationData,
        error: null,
      });
      const mockIn1 = vi.fn().mockReturnValue({ in: mockIn2 });
      const mockSelect2 = vi.fn().mockReturnValue({
        in: mockIn1,
      });

      const mockLte2 = vi
        .fn()
        .mockResolvedValue({ data: mockAuditData, error: null });
      const mockGte2 = vi.fn().mockReturnValue({ lte: mockLte2 });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte2 });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect1 = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from
        .mockReturnValueOnce({
          select: mockSelect1,
        })
        .mockReturnValueOnce({
          select: mockSelect2,
        });

      const result = await getYesterdayClosedTrilovations();

      expect(result).toEqual(mockTrilovationData);
    });

    it("should return empty array when no closed trilovations", async () => {
      const mockLte = vi.fn().mockResolvedValue({ data: [], error: null });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayClosedTrilovations();

      expect(result).toEqual([]);
    });

    it("should handle errors gracefully", async () => {
      // The function checks `if (!auditError && auditData && auditData.length > 0)`
      // So if auditError exists, it skips the block and returns []
      // To test actual error throwing, we need an exception in the try-catch
      // Let's test when the query itself throws an error
      const mockError = new Error("Database connection failed");
      const mockLte = vi.fn().mockRejectedValue(mockError);
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      // The function will catch the error and throw a new one
      await expect(getYesterdayClosedTrilovations()).rejects.toThrow(
        "Failed to fetch yesterday's closed trilovations: Database connection failed"
      );
    });
  });

  describe("getYesterdayRevenueGeneratingTrilovations", () => {
    it("should return revenue generating trilovations", async () => {
      const mockRevenueEntries = [
        {
          id: "1",
          amount: 1000,
          entry_date: "2024-01-15",
          created_at: "2024-01-15T10:00:00Z",
          trilovation_id: "t1",
          trilovations: {
            id: "t1",
            name: "Revenue Trilovation",
            status: "ACTIVE",
            total_revenue: 5000,
          },
          revenue_distributions: [
            {
              id: "d1",
              amount: 800,
              share_percentage: 80,
              user_id: "u1",
              users: { id: "u1", full_name: "User One" },
            },
          ],
        },
      ];

      const mockOrder = vi.fn().mockResolvedValue({
        data: mockRevenueEntries,
        error: null,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockSelect = vi.fn().mockReturnValue({ gte: mockGte });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayRevenueGeneratingTrilovations();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("t1");
      expect(result[0].name).toBe("Revenue Trilovation");
      expect(result[0].revenue_entries).toHaveLength(1);
    });

    it("should return empty array when no revenue entries", async () => {
      const mockOrder = vi.fn().mockResolvedValue({
        data: [],
        error: null,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockSelect = vi.fn().mockReturnValue({ gte: mockGte });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayRevenueGeneratingTrilovations();

      expect(result).toEqual([]);
    });

    it("should throw error when query fails", async () => {
      const mockError = { message: "Query error", code: "42P01" };
      const mockOrder = vi.fn().mockResolvedValue({
        data: null,
        error: mockError,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockSelect = vi.fn().mockReturnValue({ gte: mockGte });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      await expect(getYesterdayRevenueGeneratingTrilovations()).rejects.toThrow(
        "Failed to fetch yesterday's revenue entries: Query error"
      );
    });
  });

  describe("getYesterdayReactivatedTrilovations", () => {
    it("should return reactivated trilovations", async () => {
      const mockAuditData = [
        {
          record_id: "1",
          old_data: { status: "PAUSED" },
          new_data: { status: "ACTIVE" },
          changed_at: "2024-01-15T10:00:00Z",
        },
      ];

      const mockTrilovationData = [
        {
          id: "1",
          name: "Reactivated Trilovation",
          status: "ACTIVE",
          current_funds: 1000,
          daily_cost: 50,
          created_at: "2024-01-01T00:00:00Z",
        },
      ];

      const mockEq3 = vi.fn().mockResolvedValue({
        data: mockTrilovationData,
        error: null,
      });
      const mockIn = vi.fn().mockReturnValue({ eq: mockEq3 });
      const mockSelect2 = vi.fn().mockReturnValue({ in: mockIn });

      const mockLte = vi
        .fn()
        .mockResolvedValue({ data: mockAuditData, error: null });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect1 = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from
        .mockReturnValueOnce({
          select: mockSelect1,
        })
        .mockReturnValueOnce({
          select: mockSelect2,
        });

      const result = await getYesterdayReactivatedTrilovations();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("1");
      expect(result[0].previous_status).toBe("PAUSED");
    });

    it("should return empty array when no reactivations", async () => {
      const mockLte = vi.fn().mockResolvedValue({ data: [], error: null });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayReactivatedTrilovations();

      expect(result).toEqual([]);
    });
  });

  describe("getYesterdayCompletedMilestones", () => {
    it("should return completed milestones", async () => {
      const mockData = [
        {
          id: "1",
          trilovation_id: "t1",
          trilovations: {
            id: "t1",
            name: "Test Trilovation",
            status: "ACTIVE",
          },
          title: "Test Milestone",
          beneficiary: "Test beneficiary",
          benefit: "Test benefit",
          updated_at: "2024-01-15T10:00:00Z",
          due_date: "2024-01-20",
        },
      ];

      const mockOrder = vi.fn().mockResolvedValue({
        data: mockData,
        error: null,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayCompletedMilestones();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("1");
      expect(result[0].trilovation_name).toBe("Test Trilovation");
    });

    it("should return empty array when no milestones completed", async () => {
      const mockOrder = vi.fn().mockResolvedValue({
        data: [],
        error: null,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayCompletedMilestones();

      expect(result).toEqual([]);
    });
  });

  describe("getYesterdayNewMembers", () => {
    it("should return new members joined yesterday", async () => {
      const mockAuditData = [
        {
          record_id: "1",
          new_data: { ticoon_id: "tc1", trilovation_id: "t1" },
          changed_at: "2024-01-15T10:00:00Z",
        },
      ];

      const mockUsers = [{ id: "tc1", full_name: "Test TiCoon" }];
      const mockTrilovations = [{ id: "t1", name: "Test Trilovation" }];

      const mockIn2 = vi.fn().mockResolvedValue({
        data: mockTrilovations,
        error: null,
      });
      const mockSelect2 = vi.fn().mockReturnValue({ in: mockIn2 });

      const mockIn1 = vi.fn().mockResolvedValue({
        data: mockUsers,
        error: null,
      });
      const mockSelect1 = vi.fn().mockReturnValue({ in: mockIn1 });

      const mockLte = vi
        .fn()
        .mockResolvedValue({ data: mockAuditData, error: null });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect0 = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from
        .mockReturnValueOnce({
          select: mockSelect0,
        })
        .mockReturnValueOnce({
          select: mockSelect1,
        })
        .mockReturnValueOnce({
          select: mockSelect2,
        });

      const result = await getYesterdayNewMembers();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("1");
      expect(result[0].ticoon_name).toBe("Test TiCoon");
    });

    it("should return empty array when no new members", async () => {
      const mockLte = vi.fn().mockResolvedValue({ data: [], error: null });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayNewMembers();

      expect(result).toEqual([]);
    });
  });

  describe("getYesterdayMembersLeft", () => {
    it("should return members who left yesterday", async () => {
      const mockAuditData = [
        {
          record_id: "1",
          old_data: { ticoon_id: "tc1", trilovation_id: "t1" },
          changed_at: "2024-01-15T10:00:00Z",
        },
      ];

      const mockUsers = [{ id: "tc1", full_name: "Test TiCoon" }];
      const mockTrilovations = [{ id: "t1", name: "Test Trilovation" }];

      const mockIn2 = vi.fn().mockResolvedValue({
        data: mockTrilovations,
        error: null,
      });
      const mockSelect2 = vi.fn().mockReturnValue({ in: mockIn2 });

      const mockIn1 = vi.fn().mockResolvedValue({
        data: mockUsers,
        error: null,
      });
      const mockSelect1 = vi.fn().mockReturnValue({ in: mockIn1 });

      const mockLte = vi
        .fn()
        .mockResolvedValue({ data: mockAuditData, error: null });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect0 = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from
        .mockReturnValueOnce({
          select: mockSelect0,
        })
        .mockReturnValueOnce({
          select: mockSelect1,
        })
        .mockReturnValueOnce({
          select: mockSelect2,
        });

      const result = await getYesterdayMembersLeft();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("1");
      expect(result[0].ticoon_name).toBe("Test TiCoon");
    });

    it("should return empty array when no members left", async () => {
      const mockLte = vi.fn().mockResolvedValue({ data: [], error: null });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq2 = vi.fn().mockReturnValue({ gte: mockGte });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayMembersLeft();

      expect(result).toEqual([]);
    });
  });

  describe("getYesterdayCEOAppointments", () => {
    it("should return CEO appointments from yesterday", async () => {
      const mockData = [
        {
          trilovation_id: "t1",
          user_id: "u1",
          created_at: "2024-01-15T10:00:00Z",
          trilovations: { name: "Test Trilovation" },
          users: { full_name: "CEO Name" },
        },
      ];

      const mockLte = vi.fn().mockResolvedValue({
        data: mockData,
        error: null,
      });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq = vi.fn().mockReturnValue({ gte: mockGte });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayCEOAppointments();

      expect(result).toHaveLength(1);
      expect(result[0].trilovation_id).toBe("t1");
      expect(result[0].user_name).toBe("CEO Name");
    });

    it("should return empty array when no CEO appointments", async () => {
      const mockLte = vi.fn().mockResolvedValue({
        data: [],
        error: null,
      });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockEq = vi.fn().mockReturnValue({ gte: mockGte });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayCEOAppointments();

      expect(result).toEqual([]);
    });
  });

  describe("getYesterdayCEORemovals", () => {
    it("should return CEO removals from yesterday", async () => {
      const mockData = [
        {
          trilovation_id: "t1",
          user_id: "u1",
          event_type: "REMOVED_BANKRUPTCY",
          event_reason: "Bankruptcy",
          created_at: "2024-01-15T10:00:00Z",
          trilovations: { name: "Test Trilovation" },
          users: { full_name: "Removed CEO" },
        },
      ];

      const mockLte = vi.fn().mockResolvedValue({
        data: mockData,
        error: null,
      });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockIn = vi.fn().mockReturnValue({ gte: mockGte });
      const mockSelect = vi.fn().mockReturnValue({ in: mockIn });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayCEORemovals();

      expect(result).toHaveLength(1);
      expect(result[0].trilovation_id).toBe("t1");
      expect(result[0].event_type).toBe("REMOVED_BANKRUPTCY");
      expect(result[0].user_name).toBe("Removed CEO");
    });

    it("should return empty array when no CEO removals", async () => {
      const mockOrder = vi.fn().mockResolvedValue({
        data: [],
        error: null,
      });
      const mockLte = vi.fn().mockReturnValue({ order: mockOrder });
      const mockGte = vi.fn().mockReturnValue({ lte: mockLte });
      const mockIn = vi.fn().mockReturnValue({ gte: mockGte });
      const mockSelect = vi.fn().mockReturnValue({ in: mockIn });

      mockSupabaseClient.from.mockReturnValue({
        select: mockSelect,
      });

      const result = await getYesterdayCEORemovals();

      expect(result).toEqual([]);
    });
  });
});
