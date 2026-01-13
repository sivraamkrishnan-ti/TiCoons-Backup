import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fetchInvestments,
  fetchTicoonTrilovation,
  getUserHoldings,
} from "@/lib/supabase-helpers";

// Mock the supabase module
vi.mock("@/lib/supabase", () => {
  const mockFrom = vi.fn();
  const mockRpc = vi.fn();

  return {
    supabase: {
      from: mockFrom,
      rpc: mockRpc,
    },
  };
});

// Import after mocking
import { supabase } from "@/lib/supabase";

describe("Supabase Helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("fetchInvestments", () => {
    it("should fetch investments successfully", async () => {
      const mockData = [
        { id: "1", trilovation_id: "t1", user_id: "u1", amount: 100 },
        { id: "2", trilovation_id: "t1", user_id: "u1", amount: 200 },
      ];

      const mockEq2 = vi
        .fn()
        .mockResolvedValue({ data: mockData, error: null });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue({
        select: mockSelect,
      });

      const result = await fetchInvestments("t1", "u1");

      expect(result.data).toEqual(mockData);
      expect(result.error).toBeNull();
      expect(supabase.from).toHaveBeenCalledWith("investments");
      expect(mockSelect).toHaveBeenCalledWith("*");
      expect(mockEq1).toHaveBeenCalledWith("trilovation_id", "t1");
      expect(mockEq2).toHaveBeenCalledWith("user_id", "u1");
    });

    it("should return empty array when no investments found", async () => {
      const mockEq2 = vi.fn().mockResolvedValue({ data: null, error: null });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue({
        select: mockSelect,
      });

      const result = await fetchInvestments("t1", "u1");

      expect(result.data).toEqual([]);
      expect(result.error).toBeNull();
    });

    it("should handle errors gracefully", async () => {
      const mockError = { message: "Database error", code: "42P01" };
      const mockEq2 = vi
        .fn()
        .mockResolvedValue({ data: null, error: mockError });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue({
        select: mockSelect,
      });

      const result = await fetchInvestments("t1", "u1");

      expect(result.data).toEqual([]);
      expect(result.error).toEqual(mockError);
    });
  });

  describe("fetchTicoonTrilovation", () => {
    it("should fetch ticoon trilovation connection successfully", async () => {
      const mockData = {
        id: "1",
        trilovation_id: "t1",
        ticoon_id: "tc1",
      };

      const mockMaybeSingle = vi.fn().mockResolvedValue({
        data: mockData,
        error: null,
      });
      const mockEq2 = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue({
        select: mockSelect,
      });

      const result = await fetchTicoonTrilovation("t1", "tc1");

      expect(result.data).toEqual(mockData);
      expect(result.error).toBeNull();
      expect(supabase.from).toHaveBeenCalledWith("ticoon_trilovations");
    });

    it("should return null when no connection exists", async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValue({
        data: null,
        error: null,
      });
      const mockEq2 = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue({
        select: mockSelect,
      });

      const result = await fetchTicoonTrilovation("t1", "tc1");

      expect(result.data).toBeNull();
      expect(result.error).toBeNull();
    });

    it("should handle errors gracefully", async () => {
      const mockError = { message: "Database error", code: "42P01" };
      const mockMaybeSingle = vi.fn().mockResolvedValue({
        data: null,
        error: mockError,
      });
      const mockEq2 = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEq1 = vi.fn().mockReturnValue({ eq: mockEq2 });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq1 });

      (supabase.from as ReturnType<typeof vi.fn>).mockReturnValue({
        select: mockSelect,
      });

      const result = await fetchTicoonTrilovation("t1", "tc1");

      expect(result.data).toBeNull();
      expect(result.error).toEqual(mockError);
    });
  });

  describe("getUserHoldings", () => {
    it("should return user holdings successfully", async () => {
      const mockHoldings = 500;

      (supabase.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({
        data: mockHoldings,
        error: null,
      });

      const result = await getUserHoldings("u1", "t1");

      expect(result).toBe(mockHoldings);
      expect(supabase.rpc).toHaveBeenCalledWith("get_user_holdings", {
        p_user_id: "u1",
        p_trilovation_id: "t1",
      });
    });

    it("should return 0 when data is null", async () => {
      (supabase.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({
        data: null,
        error: null,
      });

      const result = await getUserHoldings("u1", "t1");

      expect(result).toBe(0);
    });

    it("should throw error when RPC call fails", async () => {
      const mockError = { message: "RPC error", code: "42P01" };

      (supabase.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({
        data: null,
        error: mockError,
      });

      await expect(getUserHoldings("u1", "t1")).rejects.toEqual(mockError);
    });
  });
});
