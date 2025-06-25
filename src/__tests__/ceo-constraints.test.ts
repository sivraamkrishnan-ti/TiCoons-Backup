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

// Test data factory for CEO constraint tests
class CeoTestDataFactory {
  private testRunId: string;
  private createdResources: {
    users: string[];
    trilovations: string[];
    relationships: string[];
  };

  constructor() {
    this.testRunId = `test_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    this.createdResources = {
      users: [],
      trilovations: [],
      relationships: [],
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

    this.createdResources.relationships.push(relationship.id);
    return relationship;
  }

  async cleanup() {
    const failures: string[] = [];

    // Step 1: Clean up financial records first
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
        name: "revenue_distributions",
        action: () =>
          supabase
            .from("revenue_distributions")
            .delete()
            .in("user_id", this.createdResources.users),
      },
      {
        name: "investments",
        action: () =>
          supabase
            .from("investments")
            .delete()
            .in("trilovation_id", this.createdResources.trilovations),
      },
    ];

    // Step 2: Handle CEO constraints - change status and clear CEO references
    if (this.createdResources.trilovations.length > 0) {
      cleanupSteps.push(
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
        }
      );
    }

    // Step 3: Clean up relationships and core entities
    cleanupSteps.push(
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
      }
    );

    // Execute cleanup steps
    for (const step of cleanupSteps) {
      try {
        const { error } = await step.action();
        if (error) {
          const message = `Error cleaning up ${step.name}: ${error.message}`;
          console.error(message);
          failures.push(message);
        } else {
          console.log(`Successfully cleaned up ${step.name}`);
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

describe("CEO Constraints System", () => {
  let testFactory: CeoTestDataFactory;

  beforeEach(() => {
    testFactory = new CeoTestDataFactory();
  });

  afterEach(async () => {
    await testFactory.cleanup();
  });

  // SIMPLE TEST: Basic CEO appointment verification
  it("should correctly assign CEO when creating ACTIVE Trilovation", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEO1");

    // Act
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TestTrilovation",
      ceoUser.id
    );

    // Assert - Verify trilovation was created
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("id, name, status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(trilovation).not.toBeNull();
    expect(trilovation!.status).toBe("ACTIVE");
    expect(trilovation!.ceo_id).not.toBeNull();

    // Verify CEO is correctly appointed
    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(ceoInfo).toHaveLength(1);
    expect(ceoInfo![0].user_id).toBe(ceoUser.id);
    expect(ceoInfo![0].full_name).toBe("Test CEO1");
  });

  // COMPLEX TEST: CEO constraint validation and relationships
  it("should validate CEO constraints and relationships", async () => {
    // Arrange - Create trilovation with CEO and additional members
    const originalCeo = await testFactory.createTestUser("OriginalCEO");
    const member1 = await testFactory.createTestUser("Member1");
    const member2 = await testFactory.createTestUser("Member2");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "ConstraintTest",
      originalCeo.id
    );

    // Add additional members
    const relationship1 = await testFactory.addTicoonToTrilovation(
      trilovationId,
      member1.id
    );
    await testFactory.addTicoonToTrilovation(trilovationId, member2.id);

    // Verify initial state - original CEO is appointed
    const { data: initialCeoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(initialCeoInfo).toHaveLength(1);
    expect(initialCeoInfo![0].user_id).toBe(originalCeo.id);

    // Test 1: Verify CEO constraint - cannot set CEO to null for ACTIVE trilovation
    const { error: nullCeoError } = await supabase
      .from("trilovations")
      .update({ ceo_id: null })
      .eq("id", trilovationId);

    expect(nullCeoError).not.toBeNull();
    expect(nullCeoError!.message).toContain("violates check constraint");

    // Test 2: Can set CEO to null for non-ACTIVE trilovation
    await supabase
      .from("trilovations")
      .update({ status: "PAUSED" })
      .eq("id", trilovationId);

    const { error: pausedNullCeoError } = await supabase
      .from("trilovations")
      .update({ ceo_id: null })
      .eq("id", trilovationId);

    expect(pausedNullCeoError).toBeNull();

    // Test 3: Manual CEO assignment to valid member
    const { error: assignCeoError } = await supabase
      .from("trilovations")
      .update({
        ceo_id: relationship1.id,
        status: "ACTIVE",
      })
      .eq("id", trilovationId);

    expect(assignCeoError).toBeNull();

    // Verify the CEO change took effect
    const { data: newCeoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(newCeoInfo).toHaveLength(1);
    expect(newCeoInfo![0].user_id).toBe(member1.id);
    expect(newCeoInfo![0].full_name).toBe("Test Member1");

    // Test 4: Test CEO candidates function
    const { data: candidates } = await supabase.rpc("get_ceo_candidates", {
      p_trilovation_id: trilovationId,
    });

    expect(candidates).toHaveLength(3);
    const candidateNames = candidates!
      .map((c: { full_name: string }) => c.full_name)
      .sort();
    expect(candidateNames).toEqual([
      "Test Member1",
      "Test Member2",
      "Test OriginalCEO",
    ]);

    // Verify current CEO is marked correctly
    const currentCeoCandidate = candidates!.find(
      (c: { is_current_ceo: boolean }) => c.is_current_ceo
    );
    expect(currentCeoCandidate!.user_id).toBe(member1.id);

    // Test 5: Verify all members are still associated
    const { data: allMembers } = await supabase
      .from("ticoon_trilovations")
      .select("ticoon_id")
      .eq("trilovation_id", trilovationId);

    expect(allMembers).toHaveLength(3);
    const memberIds = allMembers!.map((r) => r.ticoon_id).sort();
    expect(memberIds).toEqual([originalCeo.id, member1.id, member2.id].sort());

    // Test 6: Cannot assign invalid CEO (relationship from different trilovation)
    const otherUser = await testFactory.createTestUser("OtherUser");
    const otherTrilovationId = await testFactory.createTrilovationWithCeo(
      "OtherTrilovation",
      otherUser.id
    );

    const { data: otherRelationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("trilovation_id", otherTrilovationId)
      .eq("ticoon_id", otherUser.id)
      .single();

    const { error: invalidCeoError } = await supabase
      .from("trilovations")
      .update({ ceo_id: otherRelationship!.id })
      .eq("id", trilovationId);

    expect(invalidCeoError).not.toBeNull();
    expect(invalidCeoError!.message).toContain(
      "not a member of this Trilovation"
    );
  });
});
