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

/**
 * Test Data Factory for Status Transition Tests
 * Manages test data creation and cleanup with unique identifiers
 */
class StatusTransitionTestFactory {
  private testRunId: string;
  private createdResources: {
    users: string[];
    trilovations: string[];
  };

  constructor() {
    this.testRunId = Date.now().toString();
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

describe("CEO Constraint System - Status Transitions", () => {
  let testFactory: StatusTransitionTestFactory;

  beforeEach(() => {
    testFactory = new StatusTransitionTestFactory();
  });

  afterEach(async () => {
    await testFactory.cleanup();
  });

  it("TC-017: should allow CEO to be set to NULL when trilovation status changes to PAUSED", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "ActiveTrilovation",
      ceoUser.id,
      "ACTIVE"
    );

    // Verify initial state - ACTIVE trilovation has CEO
    const { data: initialTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(initialTrilovation!.status).toBe("ACTIVE");
    expect(initialTrilovation!.ceo_id).not.toBeNull();

    // Act - Change status to PAUSED
    const { error: statusError } = await supabase
      .from("trilovations")
      .update({ status: "PAUSED" })
      .eq("id", trilovationId);

    expect(statusError).toBeNull();

    // Act - Now try to set CEO to NULL (should be allowed for PAUSED)
    const { error: nullCeoError } = await supabase
      .from("trilovations")
      .update({ ceo_id: null })
      .eq("id", trilovationId);

    // Assert - Should be allowed to set CEO to NULL for PAUSED trilovation
    expect(nullCeoError).toBeNull();

    // Verify the change took effect
    const { data: updatedTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(updatedTrilovation!.status).toBe("PAUSED");
    expect(updatedTrilovation!.ceo_id).toBeNull();
  });

  it("TC-018: should allow CEO to be set to NULL when trilovation status changes to ABANDONED", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "ActiveTrilovation",
      ceoUser.id,
      "ACTIVE"
    );

    // Verify initial state
    const { data: initialTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(initialTrilovation!.status).toBe("ACTIVE");
    expect(initialTrilovation!.ceo_id).not.toBeNull();

    // Act - Change status to ABANDONED and clear CEO in one transaction
    const { error: updateError } = await supabase
      .from("trilovations")
      .update({
        status: "ABANDONED",
        ceo_id: null,
      })
      .eq("id", trilovationId);

    // Assert - Should be allowed to clear CEO when abandoning
    expect(updateError).toBeNull();

    // Verify the change took effect
    const { data: updatedTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(updatedTrilovation!.status).toBe("ABANDONED");
    expect(updatedTrilovation!.ceo_id).toBeNull();
  });

  it("TC-019: should allow CEO to be set to NULL when trilovation status changes to SOLD", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "ActiveTrilovation",
      ceoUser.id,
      "ACTIVE"
    );

    // Verify initial state
    const { data: initialTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(initialTrilovation!.status).toBe("ACTIVE");
    expect(initialTrilovation!.ceo_id).not.toBeNull();

    // Act - Change status to SOLD and clear CEO
    const { error: updateError } = await supabase
      .from("trilovations")
      .update({
        status: "SOLD",
        ceo_id: null,
      })
      .eq("id", trilovationId);

    // Assert - Should be allowed to clear CEO when sold
    expect(updateError).toBeNull();

    // Verify the change took effect
    const { data: updatedTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(updatedTrilovation!.status).toBe("SOLD");
    expect(updatedTrilovation!.ceo_id).toBeNull();
  });

  it("TC-020: should enforce CEO constraint when changing status back to ACTIVE", async () => {
    // Arrange - Create PAUSED trilovation with no CEO
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const memberUser = await testFactory.createTestUser("MemberUser", "ticoon");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "PausedTrilovation",
      ceoUser.id,
      "PAUSED"
    );

    // Add another member
    const memberRelationship = await testFactory.addTicoonToTrilovation(
      trilovationId,
      memberUser.id
    );

    // Clear CEO (allowed for PAUSED)
    const { error: clearCeoError } = await supabase
      .from("trilovations")
      .update({ ceo_id: null })
      .eq("id", trilovationId);

    expect(clearCeoError).toBeNull();

    // Verify CEO is cleared
    const { data: pausedTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(pausedTrilovation!.status).toBe("PAUSED");
    expect(pausedTrilovation!.ceo_id).toBeNull();

    // Act - Try to change status back to ACTIVE without setting CEO (should fail)
    const { error: activeWithoutCeoError } = await supabase
      .from("trilovations")
      .update({ status: "ACTIVE" })
      .eq("id", trilovationId);

    // Assert - Should be blocked due to CEO constraint
    expect(activeWithoutCeoError).not.toBeNull();
    expect(activeWithoutCeoError!.message).toContain(
      "violates check constraint"
    );

    // Act - Set CEO and change status to ACTIVE (should succeed)
    const { error: activeWithCeoError } = await supabase
      .from("trilovations")
      .update({
        status: "ACTIVE",
        ceo_id: memberRelationship.id,
      })
      .eq("id", trilovationId);

    // Assert - Should succeed when CEO is set
    expect(activeWithCeoError).toBeNull();

    // Verify the change took effect
    const { data: activeTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(activeTrilovation!.status).toBe("ACTIVE");
    expect(activeTrilovation!.ceo_id).toBe(memberRelationship.id);

    // Verify the CEO is correctly set
    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(ceoInfo).toHaveLength(1);
    expect(ceoInfo![0].user_id).toBe(memberUser.id);
    expect(ceoInfo![0].full_name).toBe("Test MemberUser");
  });
});
