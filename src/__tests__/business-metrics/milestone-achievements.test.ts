import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Database } from "@/lib/database.types";

import { getMilestoneAchievements } from "@/lib/business-metrics/milestone-achievements";
import { getYesterdayCompletedMilestones } from "@/lib/data-access/trilovations";

// Clean type for completed milestones
type CompletedMilestone = {
  id: string;
  title: string;
  beneficiary: string;
  benefit: string;
  due_date: string;
  completed_at: string;
  trilovation_id: string;
  trilovation_name: string;
  trilovation_status: Database["public"]["Enums"]["trilovation_status"];
};

// Mock the data access layer
vi.mock("@/lib/data-access/trilovations", () => ({
  getYesterdayCompletedMilestones: vi.fn(),
}));

// Type the mocked functions
const mockGetYesterdayCompletedMilestones = vi.mocked(
  getYesterdayCompletedMilestones
);

describe("Milestone Achievements Business Metric", () => {
  beforeEach(() => {
    // Reset all mocks before each test
    vi.clearAllMocks();
  });

  it("should return success message when no milestones were completed", async () => {
    // Mock empty milestones array
    mockGetYesterdayCompletedMilestones.mockResolvedValue([]);

    const result = await getMilestoneAchievements();

    expect(result.metric).toBe("Milestone Achievements");
    expect(result.summary).toContain(
      "🎯 No milestones were completed by active trilovations yesterday"
    );
    expect(result).not.toHaveProperty("details");
  });

  it("should identify single milestone completed by active trilovation", async () => {
    // Mock single completed milestone
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "milestone-1",
        title: "Launch MVP",
        beneficiary: "Early adopters",
        benefit: "Access to core features",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T14:30:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Tech Startup",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.metric).toBe("Milestone Achievements");
    expect(result.summary).toContain(
      "🎯 1 milestone completed by 1 active trilovation yesterday"
    );
    expect(result.summary).toContain("🟢 Tech Startup achieved 1 milestone");
    expect(result.summary).toContain("Launch MVP");
    expect(result.summary).toContain(
      "Early adopters benefits from Access to core features"
    );
    expect(result.summary).toContain("Completed: 02:30 PM");
  });

  it("should identify multiple milestones completed by same trilovation", async () => {
    // Mock multiple completed milestones from same trilovation
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "milestone-1",
        title: "User Authentication",
        beneficiary: "Users",
        benefit: "Secure login system",
        due_date: "2024-01-10T00:00:00Z",
        completed_at: "2024-01-15T09:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "SaaS Platform",
        trilovation_status: "ACTIVE",
      },
      {
        id: "milestone-2",
        title: "Payment Integration",
        beneficiary: "Customers",
        benefit: "Subscription billing",
        due_date: "2024-01-12T00:00:00Z",
        completed_at: "2024-01-15T16:45:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "SaaS Platform",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.metric).toBe("Milestone Achievements");
    expect(result.summary).toContain(
      "🎯 2 milestones completed by 1 active trilovation yesterday"
    );
    expect(result.summary).toContain("🟢 SaaS Platform achieved 2 milestones");
    expect(result.summary).toContain("User Authentication");
    expect(result.summary).toContain("Payment Integration");
  });

  it("should identify milestones completed by different trilovations", async () => {
    // Mock milestones from different trilovations (all active)
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "milestone-1",
        title: "Market Research",
        beneficiary: "Founders",
        benefit: "Market insights",
        due_date: "2024-01-14T00:00:00Z",
        completed_at: "2024-01-15T10:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Startup Alpha",
        trilovation_status: "ACTIVE",
      },
      {
        id: "milestone-2",
        title: "Beta Testing",
        beneficiary: "Beta users",
        benefit: "Product validation",
        due_date: "2024-01-13T00:00:00Z",
        completed_at: "2024-01-15T15:30:00Z",
        trilovation_id: "trilovation-2",
        trilovation_name: "Startup Beta",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.metric).toBe("Milestone Achievements");
    expect(result.summary).toContain(
      "🎯 2 milestones completed by 2 active trilovations yesterday"
    );
    expect(result.summary).toContain("🟢 Startup Alpha achieved 1 milestone");
    expect(result.summary).toContain("🟢 Startup Beta achieved 1 milestone");
    expect(result.summary).toContain("Market Research");
    expect(result.summary).toContain("Beta Testing");
  });

  it("should handle overdue milestones", async () => {
    // Mock overdue milestone
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "milestone-1",
        title: "Delayed Feature",
        beneficiary: "Customers",
        benefit: "Enhanced functionality",
        due_date: "2024-01-10T00:00:00Z", // Due 5 days ago
        completed_at: "2024-01-15T12:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Late Project",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("Delayed Feature");
    expect(result.summary).toContain("⚠️ Overdue");
  });

  it("should handle database query errors gracefully", async () => {
    // Mock database error
    mockGetYesterdayCompletedMilestones.mockRejectedValue(
      new Error("Database connection failed")
    );

    const result = await getMilestoneAchievements();

    expect(result.metric).toBe("Milestone Achievements");
    expect(result.summary).toContain(
      "❌ Error: Unable to assess yesterday's milestone achievements"
    );
  });

  it("should return correct data structure", async () => {
    // Mock any valid response
    mockGetYesterdayCompletedMilestones.mockResolvedValue([]);

    const result = await getMilestoneAchievements();

    // Check structure - should only have metric and summary
    expect(result).toHaveProperty("metric");
    expect(result).toHaveProperty("summary");
    expect(Object.keys(result)).toHaveLength(2);

    // Check types
    expect(typeof result.metric).toBe("string");
    expect(typeof result.summary).toBe("string");
  });

  it("should format completion times correctly", async () => {
    // Mock milestones with different completion times
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "morning-1",
        title: "Morning Milestone",
        beneficiary: "Early birds",
        benefit: "Early access",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T06:30:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Early Company",
        trilovation_status: "ACTIVE",
      },
      {
        id: "evening-1",
        title: "Evening Milestone",
        beneficiary: "Night owls",
        benefit: "Late features",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T22:15:00Z",
        trilovation_id: "trilovation-2",
        trilovation_name: "Late Company",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("Morning Milestone");
    expect(result.summary).toContain("Evening Milestone");
    // Should contain formatted times (exact format may vary by locale)
    expect(result.summary).toMatch(/Completed: \d{1,2}:\d{2}/);
  });

  it("should handle milestones with long benefit descriptions", async () => {
    // Mock milestone with detailed benefit description
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "detailed-1",
        title: "Complex Integration",
        beneficiary: "Enterprise customers",
        benefit:
          "Seamless integration with existing enterprise systems including ERP, CRM, and HR platforms with advanced security protocols and compliance features",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T11:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Enterprise SaaS",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("Complex Integration");
    expect(result.summary).toContain("Enterprise customers benefits from");
    expect(result.summary).toContain(
      "Seamless integration with existing enterprise systems"
    );
  });

  it("should handle milestones completed exactly on due date", async () => {
    // Mock milestone completed exactly on due date
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "ontime-1",
        title: "On-Time Delivery",
        beneficiary: "Stakeholders",
        benefit: "Project milestone",
        due_date: "2024-01-15T23:59:59Z",
        completed_at: "2024-01-15T23:58:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Punctual Company",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("On-Time Delivery");
    // Should not contain overdue warning
    expect(result.summary).not.toContain("⚠️ Overdue");
  });

  it("should handle large number of milestone achievements", async () => {
    // Mock many milestone achievements
    const completedMilestones: CompletedMilestone[] = [
      ...Array(5)
        .fill(null)
        .map((_, i) => ({
          id: `milestone-${i}`,
          title: `Achievement ${i + 1}`,
          beneficiary: `Beneficiary ${i + 1}`,
          benefit: `Benefit ${i + 1}`,
          due_date: "2024-01-15T00:00:00Z",
          completed_at: `2024-01-15T${String((8 + i) % 24).padStart(2, "0")}:00:00Z`,
          trilovation_id: `trilovation-${i}`,
          trilovation_name: `Company ${i + 1}`,
          trilovation_status: "ACTIVE" as const,
        })),
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain(
      "🎯 5 milestones completed by 5 active trilovations yesterday"
    );
    expect(result.summary).toContain("Achievement 1");
    expect(result.summary).toContain("Achievement 5");
    expect(result.summary).toContain("Company 1");
    expect(result.summary).toContain("Company 5");
  });

  it("should handle milestones completed at midnight boundaries", async () => {
    // Mock milestones completed at the very start and end of yesterday
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "midnight-start",
        title: "Early Bird Milestone",
        beneficiary: "Night shift team",
        benefit: "24/7 operations",
        due_date: "2024-01-14T00:00:00Z",
        completed_at: "2024-01-15T00:00:01Z", // Just after midnight
        trilovation_id: "trilovation-1",
        trilovation_name: "Always On Corp",
        trilovation_status: "ACTIVE",
      },
      {
        id: "midnight-end",
        title: "Last Minute Milestone",
        beneficiary: "Deadline chasers",
        benefit: "Last-minute delivery",
        due_date: "2024-01-15T23:59:00Z",
        completed_at: "2024-01-15T23:59:59Z", // Just before midnight
        trilovation_id: "trilovation-2",
        trilovation_name: "Deadline Corp",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("Early Bird Milestone");
    expect(result.summary).toContain("Last Minute Milestone");
    expect(result.summary).toContain("Always On Corp");
    expect(result.summary).toContain("Deadline Corp");
  });

  it("should handle milestones with special characters and emojis", async () => {
    // Mock milestones with special characters, unicode, and emojis
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "special-chars",
        title: "🚀 Launch Phase α-β Testing & QA ™",
        beneficiary: "Users & Stakeholders (100%)",
        benefit: "Enhanced UX/UI with €1M+ value & 99.9% uptime",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T12:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Global Tech™ Solutions",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("🚀 Launch Phase α-β Testing & QA ™");
    expect(result.summary).toContain("Users & Stakeholders (100%)");
    expect(result.summary).toContain(
      "Enhanced UX/UI with €1M+ value & 99.9% uptime"
    );
    expect(result.summary).toContain("Global Tech™ Solutions");
  });

  it("should handle milestones with very long titles and descriptions", async () => {
    // Mock milestone with extremely long content
    const longTitle =
      "Implementation of Advanced Machine Learning Pipeline with Real-time Data Processing and Multi-tenant Architecture Support";
    const longBeneficiary =
      "Enterprise customers, data scientists, ML engineers, DevOps teams, and all stakeholders involved in the data processing workflow";
    const longBenefit =
      "Complete end-to-end machine learning pipeline that processes terabytes of data in real-time, supports multiple tenants with isolated environments, provides advanced analytics dashboards, automated model deployment, comprehensive monitoring, alerting systems, and seamless integration with existing enterprise infrastructure while maintaining 99.99% uptime and GDPR compliance";

    const completedMilestones: CompletedMilestone[] = [
      {
        id: "long-content",
        title: longTitle,
        beneficiary: longBeneficiary,
        benefit: longBenefit,
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T15:30:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "AI Solutions Inc",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain(longTitle);
    expect(result.summary).toContain("Enterprise customers, data scientists");
    expect(result.summary).toContain("Complete end-to-end machine learning");
  });

  it("should handle milestones with minimal content", async () => {
    // Mock milestone with very short content
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "minimal",
        title: "Go",
        beneficiary: "All",
        benefit: "Live",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T10:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "MVP",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("Go");
    expect(result.summary).toContain("All benefits from Live");
    expect(result.summary).toContain("MVP");
  });

  it("should handle mixed overdue and on-time milestones", async () => {
    // Mock mix of overdue, on-time, and early completions
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "early",
        title: "Early Completion",
        beneficiary: "Proactive team",
        benefit: "Ahead of schedule",
        due_date: "2024-01-20T00:00:00Z", // Due in future
        completed_at: "2024-01-15T08:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Fast Track Inc",
        trilovation_status: "ACTIVE",
      },
      {
        id: "ontime",
        title: "Perfect Timing",
        beneficiary: "Schedulers",
        benefit: "On-time delivery",
        due_date: "2024-01-15T12:00:00Z",
        completed_at: "2024-01-15T11:59:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Fast Track Inc",
        trilovation_status: "ACTIVE",
      },
      {
        id: "late",
        title: "Better Late Than Never",
        beneficiary: "Patient customers",
        benefit: "Quality over speed",
        due_date: "2024-01-10T00:00:00Z", // Overdue by 5 days
        completed_at: "2024-01-15T16:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Fast Track Inc",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("Early Completion");
    expect(result.summary).toContain("Perfect Timing");
    expect(result.summary).toContain("Better Late Than Never");
    expect(result.summary).toContain("⚠️ Overdue");
    expect(result.summary).not.toMatch(/Early Completion.*⚠️ Overdue/);
    expect(result.summary).not.toMatch(/Perfect Timing.*⚠️ Overdue/);
    expect(result.summary).toMatch(/Better Late Than Never.*⚠️ Overdue/);
  });

  it("should handle milestones from trilovations with similar names", async () => {
    // Mock trilovations with confusingly similar names
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "milestone-1",
        title: "Feature A",
        beneficiary: "Users",
        benefit: "Enhanced experience",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T10:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "TechCorp",
        trilovation_status: "ACTIVE",
      },
      {
        id: "milestone-2",
        title: "Feature B",
        beneficiary: "Users",
        benefit: "Better performance",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T14:00:00Z",
        trilovation_id: "trilovation-2",
        trilovation_name: "TechCorp Inc",
        trilovation_status: "ACTIVE",
      },
      {
        id: "milestone-3",
        title: "Feature C",
        beneficiary: "Users",
        benefit: "More functionality",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T18:00:00Z",
        trilovation_id: "trilovation-3",
        trilovation_name: "TechCorp Ltd",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("TechCorp");
    expect(result.summary).toContain("TechCorp Inc");
    expect(result.summary).toContain("TechCorp Ltd");
    expect(result.summary).toContain("Feature A");
    expect(result.summary).toContain("Feature B");
    expect(result.summary).toContain("Feature C");
  });

  it("should handle milestones completed in different timezones", async () => {
    // Mock milestones completed at various times (simulating different timezones)
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "timezone-1",
        title: "Global Rollout Phase 1",
        beneficiary: "Asia Pacific users",
        benefit: "Regional availability",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T02:30:00Z", // Early morning UTC
        trilovation_id: "trilovation-1",
        trilovation_name: "Global Solutions",
        trilovation_status: "ACTIVE",
      },
      {
        id: "timezone-2",
        title: "Global Rollout Phase 2",
        beneficiary: "European users",
        benefit: "Regional availability",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T14:45:00Z", // Afternoon UTC
        trilovation_id: "trilovation-1",
        trilovation_name: "Global Solutions",
        trilovation_status: "ACTIVE",
      },
      {
        id: "timezone-3",
        title: "Global Rollout Phase 3",
        beneficiary: "American users",
        benefit: "Regional availability",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T21:15:00Z", // Evening UTC
        trilovation_id: "trilovation-1",
        trilovation_name: "Global Solutions",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("Global Rollout Phase 1");
    expect(result.summary).toContain("Global Rollout Phase 2");
    expect(result.summary).toContain("Global Rollout Phase 3");
    expect(result.summary).toContain("Asia Pacific users");
    expect(result.summary).toContain("European users");
    expect(result.summary).toContain("American users");
  });

  it("should handle performance with large dataset", async () => {
    // Mock a large number of milestones to test performance
    const completedMilestones: CompletedMilestone[] = Array(50)
      .fill(null)
      .map((_, i) => ({
        id: `perf-milestone-${i}`,
        title: `Performance Test Milestone ${i + 1}`,
        beneficiary: `Team ${Math.floor(i / 5) + 1}`,
        benefit: `Benefit for milestone ${i + 1}`,
        due_date: "2024-01-15T00:00:00Z",
        completed_at: `2024-01-15T${String(Math.floor(i / 3) % 24).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}:00Z`,
        trilovation_id: `trilovation-${Math.floor(i / 10)}`,
        trilovation_name: `Performance Company ${Math.floor(i / 10) + 1}`,
        trilovation_status: "ACTIVE" as const,
      }));

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain(
      "🎯 50 milestones completed by 5 active trilovations yesterday"
    );
    expect(result.summary).toContain("Performance Test Milestone 1");
    expect(result.summary).toContain("Performance Test Milestone 50");
    expect(result.summary).toContain("Performance Company 1");
    expect(result.summary).toContain("Performance Company 5");
  });

  it("should handle milestones with duplicate titles across different trilovations", async () => {
    // Mock milestones with same titles but different trilovations
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "duplicate-1",
        title: "Launch MVP",
        beneficiary: "Startup A customers",
        benefit: "Product availability",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T09:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Startup A",
        trilovation_status: "ACTIVE",
      },
      {
        id: "duplicate-2",
        title: "Launch MVP",
        beneficiary: "Startup B customers",
        benefit: "Product availability",
        due_date: "2024-01-15T00:00:00Z",
        completed_at: "2024-01-15T15:00:00Z",
        trilovation_id: "trilovation-2",
        trilovation_name: "Startup B",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain(
      "🎯 2 milestones completed by 2 active trilovations yesterday"
    );
    expect(result.summary).toContain("🟢 Startup A achieved 1 milestone");
    expect(result.summary).toContain("🟢 Startup B achieved 1 milestone");
    expect(result.summary).toContain("Startup A customers");
    expect(result.summary).toContain("Startup B customers");
    // Should have two instances of "Launch MVP"
    expect((result.summary.match(/Launch MVP/g) || []).length).toBe(2);
  });

  it("should handle milestones with numerical and date formatting edge cases", async () => {
    // Mock milestones with various date formats and edge cases
    const completedMilestones: CompletedMilestone[] = [
      {
        id: "date-edge-1",
        title: "Leap Year Feature",
        beneficiary: "Calendar users",
        benefit: "Accurate date handling",
        due_date: "2024-02-29T00:00:00Z", // Leap year date
        completed_at: "2024-01-15T12:00:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Calendar Corp",
        trilovation_status: "ACTIVE",
      },
      {
        id: "date-edge-2",
        title: "New Year Rollover",
        beneficiary: "Global users",
        benefit: "Seamless year transition",
        due_date: "2024-01-01T00:00:00Z", // New Year's Day
        completed_at: "2024-01-15T23:59:00Z",
        trilovation_id: "trilovation-1",
        trilovation_name: "Calendar Corp",
        trilovation_status: "ACTIVE",
      },
    ];

    mockGetYesterdayCompletedMilestones.mockResolvedValue(completedMilestones);

    const result = await getMilestoneAchievements();

    expect(result.summary).toContain("Leap Year Feature");
    expect(result.summary).toContain("New Year Rollover");
    expect(result.summary).toContain("2/29/2024"); // Leap year date formatting
    expect(result.summary).toContain("1/1/2024"); // New Year date formatting
  });
});
