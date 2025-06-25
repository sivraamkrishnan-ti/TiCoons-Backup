import { createClient } from "@supabase/supabase-js";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import dotenv from "dotenv";

// Load test environment variables
dotenv.config({ path: ".env.test" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

// Initialize test client with service role key
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Test data factory for bankruptcy CEO removal tests
class BankruptcyCeoTestFactory {
  private testRunId: string;
  private createdResources: {
    users: string[];
    trilovations: string[];
  };

  constructor() {
    this.testRunId = `bankruptcy_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    this.createdResources = {
      users: [],
      trilovations: [],
    };
  }

  async createTestUser(
    name: string,
    role: "ticoon" | "investor" | "both" | "watcher" = "ticoon",
    capital: number = 1000
  ) {
    const { data: user, error } = await supabase
      .from("users")
      .insert({
        email: `${this.testRunId}_${name}@test.com`,
        role: role,
        capital: capital,
        full_name: `Test ${name}`,
      })
      .select()
      .single();

    if (error) throw error;
    if (!user) throw new Error(`Failed to create test user: ${name}`);

    this.createdResources.users.push(user.id);
    return user;
  }

  async createTrilovationWithCeo(
    name: string,
    ceoUserId: string,
    status: "ACTIVE" | "PAUSED" | "ABANDONED" | "SOLD" = "ACTIVE",
    dailyCost: number = 100,
    currentFunds: number = 250
  ) {
    const { data: trilovationId, error } = await supabase.rpc(
      "create_trilovation_with_ceo",
      {
        p_name: `${this.testRunId}_${name}`,
        p_description: `Test trilovation: ${name}`,
        p_status: status,
        p_ceo_user_id: ceoUserId,
        p_daily_cost: dailyCost,
        p_current_funds: currentFunds,
      }
    );

    if (error) throw error;
    if (!trilovationId)
      throw new Error(`Failed to create trilovation: ${name}`);

    this.createdResources.trilovations.push(trilovationId);
    return trilovationId;
  }

  async addTicoonToTrilovation(trilovationId: string, ticoonId: string) {
    const { data: relationship, error } = await supabase
      .from("ticoon_trilovations")
      .insert({
        trilovation_id: trilovationId,
        ticoon_id: ticoonId,
      })
      .select()
      .single();

    if (error) throw error;
    if (!relationship) throw new Error("Failed to create ticoon relationship");

    return relationship;
  }

  async getCurrentCeo(trilovationId: string) {
    const { data: ceoInfo, error } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    if (error) throw error;
    return ceoInfo && ceoInfo.length > 0 ? ceoInfo[0] : null;
  }

  async getCeoHistory(trilovationId: string) {
    const { data: history, error } = await supabase
      .from("ceo_history")
      .select("*")
      .eq("trilovation_id", trilovationId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return history || [];
  }

  async cleanup() {
    const failures: string[] = [];

    const cleanupSteps = [
      {
        name: "transfers",
        action: () =>
          supabase
            .from("transfers")
            .delete()
            .in("trilovation_id", this.createdResources.trilovations),
      },
      {
        name: "cost_records",
        action: () =>
          supabase
            .from("cost_records")
            .delete()
            .in("trilovation_id", this.createdResources.trilovations),
      },
      {
        name: "ceo_history",
        action: () =>
          supabase
            .from("ceo_history")
            .delete()
            .in("trilovation_id", this.createdResources.trilovations),
      },
      {
        name: "change_trilovation_status_to_paused",
        action: () =>
          supabase
            .from("trilovations")
            .update({ status: "PAUSED" })
            .in("id", this.createdResources.trilovations),
      },
      {
        name: "clear_ceo_references",
        action: () =>
          supabase
            .from("trilovations")
            .update({ ceo_id: null })
            .in("id", this.createdResources.trilovations),
      },
      {
        name: "ticoon_trilovations",
        action: () =>
          supabase
            .from("ticoon_trilovations")
            .delete()
            .in("trilovation_id", this.createdResources.trilovations),
      },
      {
        name: "trilovations",
        action: () =>
          supabase
            .from("trilovations")
            .delete()
            .in("id", this.createdResources.trilovations),
      },
      {
        name: "users",
        action: () =>
          supabase.from("users").delete().like("email", `${this.testRunId}%`),
      },
    ];

    for (const step of cleanupSteps) {
      try {
        const { error } = await step.action();
        if (error) {
          const message = `Error cleaning up ${step.name}: ${error.message}`;
          console.error(message);
          failures.push(message);
        }
      } catch (error) {
        const message = `Failed to clean up ${step.name}: ${
          error instanceof Error ? error.message : "Unknown error"
        }`;
        console.error(message);
        failures.push(message);
      }
    }

    if (failures.length > 0) {
      throw new Error(
        `Test cleanup failed:\n${failures.join("\n")}\nTest ID: ${this.testRunId}`
      );
    }
  }
}

describe("Bankruptcy CEO Removal System", () => {
  let testFactory: BankruptcyCeoTestFactory;

  beforeEach(() => {
    testFactory = new BankruptcyCeoTestFactory();
  });

  afterEach(async () => {
    await testFactory.cleanup();
  });

  it("should automatically remove CEO and appoint successor when trilovation goes bankrupt", async () => {
    // Arrange
    const initialCeo = await testFactory.createTestUser(
      "BankruptCEO",
      "ticoon",
      1000
    );
    const successor = await testFactory.createTestUser(
      "SuccessorCEO",
      "ticoon",
      1000
    );

    // Create trilovation with low funds and high daily cost to trigger bankruptcy
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "BankruptTrilovation",
      initialCeo.id,
      "ACTIVE",
      600, // High daily cost
      100 // Low funds - will cause shortfall of 500
    );

    // Add successor to trilovation
    await testFactory.addTicoonToTrilovation(trilovationId, successor.id);

    // Verify initial CEO
    const initialCeoInfo = await testFactory.getCurrentCeo(trilovationId);
    expect(initialCeoInfo?.user_id).toBe(initialCeo.id);
    expect(initialCeoInfo?.full_name).toBe("Test BankruptCEO");

    // Get CEO history count before bankruptcy
    const historyBefore = await testFactory.getCeoHistory(trilovationId);
    const historyCountBefore = historyBefore.length;

    // Act - Trigger bankruptcy by processing cost that exceeds funds
    const testDate = "2024-03-25"; // Monday (not weekend)
    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 600, // More than current funds (100)
      p_date: testDate,
    });

    // Assert
    expect(error).toBeNull();

    // Verify CEO changed
    const newCeoInfo = await testFactory.getCurrentCeo(trilovationId);
    expect(newCeoInfo?.user_id).toBe(successor.id);
    expect(newCeoInfo?.full_name).toBe("Test SuccessorCEO");

    // Verify CEO history was updated
    const historyAfter = await testFactory.getCeoHistory(trilovationId);
    expect(historyAfter.length).toBe(historyCountBefore + 2); // +1 removal, +1 appointment

    // Check that both removal and appointment events were logged
    const removalEvent = historyAfter.find(
      (h) => h.event_type === "REMOVED_BANKRUPTCY"
    );
    const appointmentEvent = historyAfter.find(
      (h) => h.event_type === "APPOINTED" && h.user_id === successor.id
    );

    expect(removalEvent).toBeDefined();
    expect(removalEvent?.user_id).toBe(initialCeo.id);
    expect(removalEvent?.event_reason).toContain("bankrupt");
    expect(removalEvent?.event_reason).toContain("$500");

    expect(appointmentEvent).toBeDefined();
    expect(appointmentEvent?.user_id).toBe(successor.id);
    expect(appointmentEvent?.event_reason).toContain("succession");

    // Verify TiCoons paid for shortfall equally
    const { data: finalTicoons } = await supabase
      .from("users")
      .select("id, capital")
      .in("id", [initialCeo.id, successor.id]);

    const finalInitialCeo = finalTicoons!.find((t) => t.id === initialCeo.id);
    const finalSuccessor = finalTicoons!.find((t) => t.id === successor.id);

    // Shortfall of 500 split equally between 2 TiCoons = 250 each
    expect(finalInitialCeo?.capital).toBe(750); // 1000 - 250
    expect(finalSuccessor?.capital).toBe(750); // 1000 - 250
  });

  it("should reassign same TiCoon as CEO when they are the only member during bankruptcy", async () => {
    // Arrange
    const onlyCeo = await testFactory.createTestUser("OnlyCEO", "ticoon", 1000);

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "SingleTicoonTrilovation",
      onlyCeo.id,
      "ACTIVE",
      600, // High daily cost
      100 // Low funds
    );

    // Get history count before
    const historyBefore = await testFactory.getCeoHistory(trilovationId);
    const historyCountBefore = historyBefore.length;

    // Act - Trigger bankruptcy with only one TiCoon
    const testDate = "2024-03-25";
    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 600,
      p_date: testDate,
    });

    // Assert - Should succeed and reassign same person
    expect(error).toBeNull();

    // Verify CEO is still the same person
    const ceoInfo = await testFactory.getCurrentCeo(trilovationId);
    expect(ceoInfo?.user_id).toBe(onlyCeo.id);
    expect(ceoInfo?.full_name).toBe("Test OnlyCEO");

    // Verify history shows both REMOVAL and APPOINTMENT
    const historyAfter = await testFactory.getCeoHistory(trilovationId);
    expect(historyAfter.length).toBe(historyCountBefore + 2); // +1 removal, +1 appointment

    const removalEvent = historyAfter.find(
      (h) => h.event_type === "REMOVED_BANKRUPTCY"
    );
    expect(removalEvent).toBeDefined();
    expect(removalEvent?.user_id).toBe(onlyCeo.id);
    expect(removalEvent?.event_reason).toContain("bankrupt");

    const appointmentEvent = historyAfter.find(
      (h) =>
        h.event_type === "APPOINTED" &&
        h.user_id === onlyCeo.id &&
        h.event_reason?.includes("succession")
    );
    expect(appointmentEvent).toBeDefined();
    expect(appointmentEvent?.event_reason).toContain("succession");

    // Verify TiCoon still paid the shortfall
    const { data: finalUser } = await supabase
      .from("users")
      .select("capital")
      .eq("id", onlyCeo.id)
      .single();

    expect(finalUser?.capital).toBe(500); // 1000 - 500 (full shortfall)
  });

  it("should not trigger CEO removal for PAUSED trilovations during bankruptcy", async () => {
    // Arrange
    const ceo = await testFactory.createTestUser("PausedCEO", "ticoon", 1000);
    const member = await testFactory.createTestUser(
      "PausedMember",
      "ticoon",
      1000
    );

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "PausedTrilovation",
      ceo.id,
      "PAUSED", // Not ACTIVE
      600,
      100
    );

    await testFactory.addTicoonToTrilovation(trilovationId, member.id);

    // Get history count before
    const historyBefore = await testFactory.getCeoHistory(trilovationId);
    const historyCountBefore = historyBefore.length;

    // Act - Process cost that would cause bankruptcy
    const testDate = "2024-03-25";
    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 600,
      p_date: testDate,
    });

    // Assert
    expect(error).toBeNull();

    // Verify CEO remains unchanged (no automatic removal for PAUSED)
    const ceoInfo = await testFactory.getCurrentCeo(trilovationId);
    expect(ceoInfo?.user_id).toBe(ceo.id);

    // Verify no new CEO history events were created
    const historyAfter = await testFactory.getCeoHistory(trilovationId);
    expect(historyAfter.length).toBe(historyCountBefore);

    // Verify TiCoons still paid for shortfall
    const { data: finalTicoons } = await supabase
      .from("users")
      .select("id, capital")
      .in("id", [ceo.id, member.id]);

    const finalCeo = finalTicoons!.find((t) => t.id === ceo.id);
    const finalMember = finalTicoons!.find((t) => t.id === member.id);

    expect(finalCeo?.capital).toBe(750); // 1000 - 250
    expect(finalMember?.capital).toBe(750); // 1000 - 250
  });

  it("should handle multiple bankruptcy scenarios with proper CEO succession order", async () => {
    // Arrange - Create multiple TiCoons in specific alphabetical order
    const ceoAlpha = await testFactory.createTestUser("Alpha", "ticoon", 1000);
    const memberBravo = await testFactory.createTestUser(
      "Bravo",
      "ticoon",
      1000
    );
    const memberCharlie = await testFactory.createTestUser(
      "Charlie",
      "ticoon",
      1000
    );

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "MultiSuccessionTrilovation",
      ceoAlpha.id,
      "ACTIVE",
      400,
      50
    );

    await testFactory.addTicoonToTrilovation(trilovationId, memberBravo.id);
    await testFactory.addTicoonToTrilovation(trilovationId, memberCharlie.id);

    // Act 1 - First bankruptcy (Alpha should be removed, Bravo becomes CEO)
    const testDate1 = "2024-03-25";
    const { error: error1 } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 400,
      p_date: testDate1,
    });

    expect(error1).toBeNull();

    // Verify Bravo is now CEO (first alphabetically after Alpha)
    let currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.user_id).toBe(memberBravo.id);
    expect(currentCeo?.full_name).toBe("Test Bravo");

    // Reset funds for second bankruptcy test
    await supabase
      .from("trilovations")
      .update({ current_funds: 50 })
      .eq("id", trilovationId);

    // Act 2 - Second bankruptcy (Bravo should be removed, Charlie becomes CEO)
    const testDate2 = "2024-03-26";
    const { error: error2 } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 400,
      p_date: testDate2,
    });

    expect(error2).toBeNull();

    // Verify Charlie is now CEO (next alphabetically after Bravo)
    currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.user_id).toBe(memberCharlie.id);
    expect(currentCeo?.full_name).toBe("Test Charlie");

    // Verify comprehensive CEO history
    const finalHistory = await testFactory.getCeoHistory(trilovationId);

    // Should have: Initial appointment (Alpha), First removal (Alpha),
    // First appointment (Bravo), Second removal (Bravo), Second appointment (Charlie)
    expect(finalHistory.length).toBeGreaterThanOrEqual(5);

    const bankruptcyRemovals = finalHistory.filter(
      (h) => h.event_type === "REMOVED_BANKRUPTCY"
    );
    expect(bankruptcyRemovals).toHaveLength(2);

    const appointments = finalHistory.filter(
      (h) => h.event_type === "APPOINTED"
    );
    expect(appointments.length).toBeGreaterThanOrEqual(3); // Initial + 2 successions
  });

  it("should log detailed CEO history with proper event reasons", async () => {
    // Arrange
    const initialCeo = await testFactory.createTestUser(
      "DetailCEO",
      "ticoon",
      1000
    );
    const successor = await testFactory.createTestUser(
      "DetailSuccessor",
      "ticoon",
      1000
    );

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "DetailTrilovation",
      initialCeo.id,
      "ACTIVE",
      350,
      100
    );

    await testFactory.addTicoonToTrilovation(trilovationId, successor.id);

    // Act
    const testDate = "2024-03-25";
    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 350,
      p_date: testDate,
    });

    expect(error).toBeNull();

    // Assert - Verify detailed history logging
    const history = await testFactory.getCeoHistory(trilovationId);

    const removalEvent = history.find(
      (h) => h.event_type === "REMOVED_BANKRUPTCY"
    );
    expect(removalEvent).toBeDefined();
    expect(removalEvent?.event_reason).toContain("bankrupt");
    expect(removalEvent?.event_reason).toContain("$250"); // Shortfall amount
    expect(removalEvent?.user_id).toBe(initialCeo.id);

    const appointmentEvent = history.find(
      (h) => h.event_type === "APPOINTED" && h.user_id === successor.id
    );
    expect(appointmentEvent).toBeDefined();
    expect(appointmentEvent?.event_reason).toContain("succession");
    expect(appointmentEvent?.event_reason).toContain("removed_bankruptcy");
  });

  it("should wrap around to first TiCoon when removed CEO is last alphabetically", async () => {
    // Arrange - Create TiCoons where CEO is alphabetically last
    const memberAlpha = await testFactory.createTestUser(
      "Alpha",
      "ticoon",
      1000
    );
    const memberBravo = await testFactory.createTestUser(
      "Bravo",
      "ticoon",
      1000
    );
    const ceoZulu = await testFactory.createTestUser("Zulu", "ticoon", 1000);

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "WrapAroundTrilovation",
      ceoZulu.id, // CEO is last alphabetically
      "ACTIVE",
      400,
      50
    );

    await testFactory.addTicoonToTrilovation(trilovationId, memberAlpha.id);
    await testFactory.addTicoonToTrilovation(trilovationId, memberBravo.id);

    // Act - Trigger bankruptcy (Zulu should be removed, Alpha should become CEO)
    const testDate = "2024-03-25";
    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 400,
      p_date: testDate,
    });

    expect(error).toBeNull();

    // Verify Alpha is now CEO (wrap-around to first alphabetically)
    const currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.user_id).toBe(memberAlpha.id);
    expect(currentCeo?.full_name).toBe("Test Alpha");

    // Verify CEO history
    const history = await testFactory.getCeoHistory(trilovationId);

    const removalEvent = history.find(
      (h) => h.event_type === "REMOVED_BANKRUPTCY" && h.user_id === ceoZulu.id
    );
    expect(removalEvent).toBeDefined();
    expect(removalEvent?.event_reason).toContain("bankrupt");

    const appointmentEvent = history.find(
      (h) => h.event_type === "APPOINTED" && h.user_id === memberAlpha.id
    );
    expect(appointmentEvent).toBeDefined();
    expect(appointmentEvent?.event_reason).toContain("succession");
  });
});
