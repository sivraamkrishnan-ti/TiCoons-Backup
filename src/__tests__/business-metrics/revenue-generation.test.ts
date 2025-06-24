import { describe, it, expect, vi, beforeEach } from "vitest";
import { getRevenueGeneration } from "@/lib/business-metrics/revenue-generation";
import * as trilovationsModule from "@/lib/data-access/trilovations";

// Mock the data access function
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayRevenueGeneratingTrilovations: vi.fn(),
}));

const mockGetYesterdayRevenueGeneratingTrilovations = vi.mocked(
  trilovationsModule.getYesterdayRevenueGeneratingTrilovations
);

describe("Revenue Generation Business Metric", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock console.error to avoid noise in test output
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  describe("getRevenueGeneration", () => {
    it("should return zero value when no trilovations generated revenue", async () => {
      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue([]);

      const result = await getRevenueGeneration();

      expect(result).toEqual({
        metric: "Revenue Generation",
        summary:
          "No trilovations generated revenue yesterday. Consider reviewing sales strategies and market engagement.",
      });
    });

    it("should handle single trilovation with single revenue entry and equal distributions", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "TechCorp",
          status: "ACTIVE" as const,
          total_revenue: 5000,
          revenue_entries: [
            {
              amount: 1000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "John Doe",
                  amount: 500,
                  share_percentage: 50,
                },
                {
                  user_id: "user-2",
                  user_name: "Jane Smith",
                  amount: 500,
                  share_percentage: 50,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.metric).toBe("Revenue Generation");
      expect(result.summary).toBe(
        "TechCorp generated $1,000 in revenue\n" +
          "• John Doe made $500 (50%)\n" +
          "• Jane Smith made $500 (50%)\n" +
          "\n\nTotal: 1 trilovation generated $1,000 in revenue yesterday."
      );
    });

    it("should handle single trilovation with multiple revenue entries", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "TechCorp",
          status: "ACTIVE" as const,
          total_revenue: 8000,
          revenue_entries: [
            {
              amount: 1500,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "John Doe",
                  amount: 750,
                  share_percentage: 50,
                },
                {
                  user_id: "user-2",
                  user_name: "Jane Smith",
                  amount: 750,
                  share_percentage: 50,
                },
              ],
            },
            {
              amount: 2500,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T15:30:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "John Doe",
                  amount: 1250,
                  share_percentage: 50,
                },
                {
                  user_id: "user-2",
                  user_name: "Jane Smith",
                  amount: 1250,
                  share_percentage: 50,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.metric).toBe("Revenue Generation");
      expect(result.summary).toBe(
        "TechCorp generated $4,000 in revenue\n" +
          "• John Doe made $2,000 (50%)\n" +
          "• Jane Smith made $2,000 (50%)\n" +
          "\n\nTotal: 1 trilovation generated $4,000 in revenue yesterday."
      );
    });

    it("should handle multiple trilovations with different distribution patterns", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "TechCorp",
          status: "ACTIVE" as const,
          total_revenue: 5000,
          revenue_entries: [
            {
              amount: 1000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "John Doe",
                  amount: 1000,
                  share_percentage: 100,
                },
              ],
            },
          ],
        },
        {
          id: "trilo-2",
          name: "DataFlow",
          status: "ACTIVE" as const,
          total_revenue: 12000,
          revenue_entries: [
            {
              amount: 3000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T14:00:00Z",
              distributions: [
                {
                  user_id: "user-2",
                  user_name: "Jane Smith",
                  amount: 1000,
                  share_percentage: 33.33,
                },
                {
                  user_id: "user-3",
                  user_name: "Bob Johnson",
                  amount: 1000,
                  share_percentage: 33.33,
                },
                {
                  user_id: "user-4",
                  user_name: "Alice Brown",
                  amount: 1000,
                  share_percentage: 33.34,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.metric).toBe("Revenue Generation");
      // Should be sorted by revenue (DataFlow first)
      expect(result.summary).toBe(
        "DataFlow generated $3,000 in revenue\n" +
          "• Jane Smith made $1,000 (33.33%)\n" +
          "• Bob Johnson made $1,000 (33.33%)\n" +
          "• Alice Brown made $1,000 (33.34%)\n" +
          "\n\n" +
          "TechCorp generated $1,000 in revenue\n" +
          "• John Doe made $1,000 (100%)\n" +
          "\n\nTotal: 2 trilovations generated $4,000 in revenue yesterday."
      );
    });

    it("should handle unequal share distributions", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "StartupX",
          status: "ACTIVE" as const,
          total_revenue: 10000,
          revenue_entries: [
            {
              amount: 5000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "CEO Founder",
                  amount: 3000,
                  share_percentage: 60,
                },
                {
                  user_id: "user-2",
                  user_name: "CTO Founder",
                  amount: 1500,
                  share_percentage: 30,
                },
                {
                  user_id: "user-3",
                  user_name: "Early Employee",
                  amount: 500,
                  share_percentage: 10,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toBe(
        "StartupX generated $5,000 in revenue\n" +
          "• CEO Founder made $3,000 (60%)\n" +
          "• CTO Founder made $1,500 (30%)\n" +
          "• Early Employee made $500 (10%)\n" +
          "\n\nTotal: 1 trilovation generated $5,000 in revenue yesterday."
      );
    });

    it("should handle large team distributions", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "BigTeamCorp",
          status: "ACTIVE" as const,
          total_revenue: 50000,
          revenue_entries: [
            {
              amount: 10000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: Array.from({ length: 10 }, (_, i) => ({
                user_id: `user-${i}`,
                user_name: `Team Member ${i + 1}`,
                amount: 1000,
                share_percentage: 10,
              })),
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toContain(
        "BigTeamCorp generated $10,000 in revenue"
      );
      expect(result.summary).toContain("• Team Member 1 made $1,000 (10%)");
      expect(result.summary).toContain("• Team Member 10 made $1,000 (10%)");
      expect(result.summary.match(/• Team Member/g)?.length).toBe(10);
    });

    it("should handle edge case with zero revenue but distributions present", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "ZeroRevenue",
          status: "ACTIVE" as const,
          total_revenue: 1000,
          revenue_entries: [
            {
              amount: 0,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "John Doe",
                  amount: 0,
                  share_percentage: 50,
                },
                {
                  user_id: "user-2",
                  user_name: "Jane Smith",
                  amount: 0,
                  share_percentage: 50,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toBe(
        "ZeroRevenue generated $0 in revenue\n" +
          "• John Doe made $0 (50%)\n" +
          "• Jane Smith made $0 (50%)\n" +
          "\n\nTotal: 1 trilovation generated $0 in revenue yesterday."
      );
    });

    it("should handle large revenue numbers with proper formatting", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "BigRevenue",
          status: "ACTIVE" as const,
          total_revenue: 1000000,
          revenue_entries: [
            {
              amount: 250000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Major Shareholder",
                  amount: 200000,
                  share_percentage: 80,
                },
                {
                  user_id: "user-2",
                  user_name: "Minor Shareholder",
                  amount: 50000,
                  share_percentage: 20,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toBe(
        "BigRevenue generated $250,000 in revenue\n" +
          "• Major Shareholder made $200,000 (80%)\n" +
          "• Minor Shareholder made $50,000 (20%)\n" +
          "\n\nTotal: 1 trilovation generated $250,000 in revenue yesterday."
      );
    });

    it("should handle data access errors gracefully", async () => {
      const mockError = new Error("Database connection failed");
      mockGetYesterdayRevenueGeneratingTrilovations.mockRejectedValue(
        mockError
      );

      const result = await getRevenueGeneration();

      expect(result).toEqual({
        metric: "Revenue Generation",
        summary:
          "Unable to assess yesterday's revenue generation due to a system error. Please check the data pipeline.",
      });

      expect(console.error).toHaveBeenCalledWith(
        "Error assessing yesterday's revenue generation:",
        mockError
      );
    });

    it("should handle unknown errors gracefully", async () => {
      mockGetYesterdayRevenueGeneratingTrilovations.mockRejectedValue(
        "Unknown error"
      );

      const result = await getRevenueGeneration();

      expect(result.summary).toBe(
        "Unable to assess yesterday's revenue generation due to a system error. Please check the data pipeline."
      );
    });

    it("should handle mixed revenue status trilovations", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "ActiveCorp",
          status: "ACTIVE" as const,
          total_revenue: 5000,
          revenue_entries: [
            {
              amount: 1000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Active Member",
                  amount: 1000,
                  share_percentage: 100,
                },
              ],
            },
          ],
        },
        {
          id: "trilo-2",
          name: "PausedCorp",
          status: "PAUSED" as const,
          total_revenue: 3000,
          revenue_entries: [
            {
              amount: 500,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T11:00:00Z",
              distributions: [
                {
                  user_id: "user-2",
                  user_name: "Paused Member",
                  amount: 500,
                  share_percentage: 100,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toContain(
        "ActiveCorp generated $1,000 in revenue"
      );
      expect(result.summary).toContain("PausedCorp generated $500 in revenue");
    });

    it("should correctly aggregate distributions across multiple revenue entries", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "MultiRevenue",
          status: "ACTIVE" as const,
          total_revenue: 15000,
          revenue_entries: [
            {
              amount: 1000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T09:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Alice",
                  amount: 500,
                  share_percentage: 50,
                },
                {
                  user_id: "user-2",
                  user_name: "Bob",
                  amount: 500,
                  share_percentage: 50,
                },
              ],
            },
            {
              amount: 2000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T12:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Alice",
                  amount: 1000,
                  share_percentage: 50,
                },
                {
                  user_id: "user-2",
                  user_name: "Bob",
                  amount: 1000,
                  share_percentage: 50,
                },
              ],
            },
            {
              amount: 2000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T17:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Alice",
                  amount: 1000,
                  share_percentage: 50,
                },
                {
                  user_id: "user-2",
                  user_name: "Bob",
                  amount: 1000,
                  share_percentage: 50,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toBe(
        "MultiRevenue generated $5,000 in revenue\n" +
          "• Alice made $2,500 (50%)\n" +
          "• Bob made $2,500 (50%)\n" +
          "\n\nTotal: 1 trilovation generated $5,000 in revenue yesterday."
      );
    });

    it("should handle revenue with no distributions (100% company retained)", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "SelfFunded Corp",
          status: "ACTIVE" as const,
          total_revenue: 10000,
          revenue_entries: [
            {
              amount: 5000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [], // No distributions, company keeps all
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toBe(
        "SelfFunded Corp generated $5,000 in revenue\n\n" +
          "Total: 1 trilovation generated $5,000 in revenue yesterday."
      );
      // Should not contain any distribution bullet points
      expect(result.summary).not.toContain("•");
    });

    it("should handle very small fractional revenue amounts", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "MicroRevenue",
          status: "ACTIVE" as const,
          total_revenue: 100.55,
          revenue_entries: [
            {
              amount: 0.99,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Penny Collector",
                  amount: 0.5,
                  share_percentage: 50.51,
                },
                {
                  user_id: "user-2",
                  user_name: "Cent Hunter",
                  amount: 0.49,
                  share_percentage: 49.49,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      // Revenue is not rounded, it shows exact amount
      expect(result.summary).toContain(
        "MicroRevenue generated $0.99 in revenue"
      );
      expect(result.summary).toContain("Penny Collector made $0.5 (50.51%)");
      expect(result.summary).toContain("Cent Hunter made $0.49 (49.49%)");
    });

    it("should handle multiple revenue entries with changing share percentages", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "DynamicShares",
          status: "ACTIVE" as const,
          total_revenue: 20000,
          revenue_entries: [
            {
              amount: 1000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T09:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Flexible Founder",
                  amount: 700,
                  share_percentage: 70,
                },
                {
                  user_id: "user-2",
                  user_name: "Variable Partner",
                  amount: 300,
                  share_percentage: 30,
                },
              ],
            },
            {
              amount: 2000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T15:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Flexible Founder",
                  amount: 1000,
                  share_percentage: 50, // Changed share!
                },
                {
                  user_id: "user-2",
                  user_name: "Variable Partner",
                  amount: 1000,
                  share_percentage: 50, // Changed share!
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      // The aggregation should show total amounts, with the first non-zero share percentage
      expect(result.summary).toBe(
        "DynamicShares generated $3,000 in revenue\n" +
          "• Flexible Founder made $1,700 (70%)\n" + // Uses first share percentage
          "• Variable Partner made $1,300 (30%)\n" + // Uses first share percentage
          "\n\nTotal: 1 trilovation generated $3,000 in revenue yesterday."
      );
    });

    it("should handle extremely large number of small revenue entries", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: "MicroTransactions Inc",
          status: "ACTIVE" as const,
          total_revenue: 100000,
          revenue_entries: Array(100)
            .fill(null)
            .map((_, i) => ({
              amount: 10, // 100 entries of $10 each
              entry_date: "2024-01-15",
              created_at: `2024-01-15T${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}:00Z`,
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "Transaction Master",
                  amount: 10,
                  share_percentage: 100,
                },
              ],
            })),
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toBe(
        "MicroTransactions Inc generated $1,000 in revenue\n" +
          "• Transaction Master made $1,000 (100%)\n" +
          "\n\nTotal: 1 trilovation generated $1,000 in revenue yesterday."
      );
    });

    it("should handle trilovations with special characters in names", async () => {
      const mockData = [
        {
          id: "trilo-1",
          name: 'Tech & Co. "Innovation" Lab',
          status: "ACTIVE" as const,
          total_revenue: 5000,
          revenue_entries: [
            {
              amount: 1000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [
                {
                  user_id: "user-1",
                  user_name: "O'Brien & Associates",
                  amount: 600,
                  share_percentage: 60,
                },
                {
                  user_id: "user-2",
                  user_name: 'Smith\'s "Elite" Team',
                  amount: 400,
                  share_percentage: 40,
                },
              ],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      expect(result.summary).toContain('Tech & Co. "Innovation" Lab');
      expect(result.summary).toContain("O'Brien & Associates");
      expect(result.summary).toContain('Smith\'s "Elite" Team');
    });

    it("should correctly sort multiple trilovations by revenue amount", async () => {
      const mockData = [
        {
          id: "small",
          name: "SmallRevenue",
          status: "ACTIVE" as const,
          total_revenue: 1000,
          revenue_entries: [
            {
              amount: 100,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [],
            },
          ],
        },
        {
          id: "large",
          name: "LargeRevenue",
          status: "ACTIVE" as const,
          total_revenue: 100000,
          revenue_entries: [
            {
              amount: 10000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [],
            },
          ],
        },
        {
          id: "medium",
          name: "MediumRevenue",
          status: "ACTIVE" as const,
          total_revenue: 10000,
          revenue_entries: [
            {
              amount: 1000,
              entry_date: "2024-01-15",
              created_at: "2024-01-15T10:00:00Z",
              distributions: [],
            },
          ],
        },
      ];

      mockGetYesterdayRevenueGeneratingTrilovations.mockResolvedValue(mockData);

      const result = await getRevenueGeneration();

      // Should be sorted from highest to lowest revenue
      const lines = result.summary.split("\n");
      expect(lines[0]).toContain("LargeRevenue generated $10,000");
      expect(lines[2]).toContain("MediumRevenue generated $1,000");
      expect(lines[4]).toContain("SmallRevenue generated $100");
    });
  });
});
