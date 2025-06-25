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

// Test data factory for database function tests
class DbFunctionTestFactory {
  private testRunId: string;
  private createdResources: {
    users: string[];
    trilovations: string[];
  };

  constructor() {
    this.testRunId = `dbfunc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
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

describe("CEO Database Functions", () => {
  let testFactory: DbFunctionTestFactory;

  beforeEach(() => {
    testFactory = new DbFunctionTestFactory();
  });

  afterEach(async () => {
    await testFactory.cleanup();
  });

  it("should test transfer_ceo_role function", async () => {
    // Arrange
    const originalCeo = await testFactory.createTestUser("OriginalCEO");
    const newCeo = await testFactory.createTestUser("NewCEO");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TransferTest",
      originalCeo.id
    );

    // Add new CEO as member
    await testFactory.addTicoonToTrilovation(trilovationId, newCeo.id);

    // Get CEO history count before transfer
    const { data: historyBefore } = await supabase
      .from("ceo_history")
      .select("*")
      .eq("trilovation_id", trilovationId);
    const historyCountBefore = historyBefore?.length || 0;

    // Act - This should now work!
    const { error } = await supabase.rpc("transfer_ceo_role", {
      p_trilovation_id: trilovationId,
      p_new_ceo_ticoon_id: newCeo.id,
    });

    // Assert
    expect(error).toBeNull();

    // Verify the transfer worked
    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(ceoInfo).toHaveLength(1);
    expect(ceoInfo![0].user_id).toBe(newCeo.id);
    expect(ceoInfo![0].full_name).toBe("Test NewCEO");

    // NEW: Verify CEO history was properly logged for manual transfer
    const { data: historyAfter } = await supabase
      .from("ceo_history")
      .select("*")
      .eq("trilovation_id", trilovationId)
      .order("created_at", { ascending: false });

    expect(historyAfter?.length || 0).toBeGreaterThan(historyCountBefore);

    // Check for manual removal event
    const removalEvent = historyAfter?.find(
      (h) => h.event_type === "REMOVED_MANUAL"
    );
    expect(removalEvent).toBeDefined();
    expect(removalEvent?.user_id).toBe(originalCeo.id);
    expect(removalEvent?.event_reason).toContain("Manual CEO transfer");

    // Check for manual appointment event
    const appointmentEvent = historyAfter?.find(
      (h) => h.event_type === "APPOINTED" && h.user_id === newCeo.id
    );
    expect(appointmentEvent).toBeDefined();
    expect(appointmentEvent?.event_reason).toContain("Manual CEO transfer");
  });

  it("should test safe_user_role_change function", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEOUser");
    const memberUser = await testFactory.createTestUser("MemberUser");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "RoleChangeTest",
      ceoUser.id
    );

    // Add member to allow succession
    await testFactory.addTicoonToTrilovation(trilovationId, memberUser.id);

    // Act - This should now work!
    const { error } = await supabase.rpc("safe_user_role_change", {
      p_user_id: ceoUser.id,
      p_new_role: "investor",
      p_force: true,
    });

    // Assert
    expect(error).toBeNull();

    // Verify the role change worked
    const { data: updatedUser } = await supabase
      .from("users")
      .select("role")
      .eq("id", ceoUser.id)
      .single();

    expect(updatedUser!.role).toBe("investor");

    // Verify CEO succession occurred (memberUser should now be CEO)
    const { data: newCeoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(newCeoInfo).toHaveLength(1);
    expect(newCeoInfo![0].user_id).toBe(memberUser.id);
    expect(newCeoInfo![0].full_name).toBe("Test MemberUser");
  });
});
