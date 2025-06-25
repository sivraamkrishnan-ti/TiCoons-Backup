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

// Type definitions for function return values
interface CeoCandidate {
  user_id: string;
  full_name: string;
  email: string;
  relationship_id: string;
  is_current_ceo: boolean;
}

/**
 * Test Data Factory for Helper Functions Tests
 * Manages test data creation and cleanup with unique identifiers
 */
class HelperFunctionsTestFactory {
  private testRunId: string;
  private createdResources: {
    users: string[];
    trilovations: string[];
  };

  constructor() {
    this.testRunId = `helper_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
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

describe("CEO Constraint System - Helper Functions", () => {
  let testFactory: HelperFunctionsTestFactory;

  beforeEach(() => {
    testFactory = new HelperFunctionsTestFactory();
  });

  afterEach(async () => {
    await testFactory.cleanup();
  });

  it("TC-033: get_trilovation_ceo should return current CEO information", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TestTrilovation",
      ceoUser.id
    );

    // Act
    const { data: ceoInfo, error } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    // Assert
    expect(error).toBeNull();
    expect(ceoInfo).not.toBeNull();
    expect(ceoInfo).toHaveLength(1);

    const ceo = ceoInfo![0];
    expect(ceo.user_id).toBe(ceoUser.id);
    expect(ceo.full_name).toBe("Test CEOUser");
    expect(ceo.email).toBe(`${testFactory["testRunId"]}_CEOUser@test.com`);

    // Verify relationship information is included
    expect(ceo.relationship_id).toBeDefined();
    expect(ceo.appointed_at).toBeDefined();
  });

  it("TC-034: get_trilovation_ceo should return empty array for trilovation without CEO", async () => {
    // Arrange - Create PAUSED trilovation without CEO
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "PausedTrilovation",
      ceoUser.id,
      "PAUSED"
    );

    // Clear CEO
    await supabase
      .from("trilovations")
      .update({ ceo_id: null })
      .eq("id", trilovationId);

    // Act
    const { data: ceoInfo, error } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    // Assert
    expect(error).toBeNull();
    expect(ceoInfo).toEqual([]);
  });

  it("TC-035: get_ceo_candidates should return all eligible TiCoon members", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const member1 = await testFactory.createTestUser("Member1", "ticoon");
    const member2 = await testFactory.createTestUser("Member2", "both");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TestTrilovation",
      ceoUser.id
    );

    // Add members
    await testFactory.addTicoonToTrilovation(trilovationId, member1.id);
    await testFactory.addTicoonToTrilovation(trilovationId, member2.id);

    // Act
    const { data: candidates, error } = await supabase.rpc(
      "get_ceo_candidates",
      {
        p_trilovation_id: trilovationId,
      }
    );

    // Assert
    expect(error).toBeNull();
    expect(candidates).not.toBeNull();
    expect(candidates).toHaveLength(3);

    // Sort candidates by name for consistent testing
    const sortedCandidates = (candidates as CeoCandidate[]).sort((a, b) =>
      a.full_name.localeCompare(b.full_name)
    );

    // Verify all TiCoon members are included
    expect(sortedCandidates[0].full_name).toBe("Test CEOUser");
    expect(sortedCandidates[0].is_current_ceo).toBe(true);

    expect(sortedCandidates[1].full_name).toBe("Test Member1");
    expect(sortedCandidates[1].is_current_ceo).toBe(false);

    expect(sortedCandidates[2].full_name).toBe("Test Member2");
    expect(sortedCandidates[2].is_current_ceo).toBe(false);

    // Verify all candidates have required fields
    sortedCandidates.forEach((candidate) => {
      expect(candidate.user_id).toBeDefined();
      expect(candidate.relationship_id).toBeDefined();
      expect(candidate.full_name).toBeDefined();
      expect(candidate.email).toBeDefined();
      expect(typeof candidate.is_current_ceo).toBe("boolean");
    });
  });

  it("TC-036: get_ceo_candidates should return empty array for trilovation with no members", async () => {
    // Arrange - Create trilovation and then remove all members
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "EmptyTrilovation",
      ceoUser.id,
      "PAUSED" // Must be non-ACTIVE to allow clearing CEO
    );

    // Clear CEO first
    await supabase
      .from("trilovations")
      .update({ ceo_id: null })
      .eq("id", trilovationId);

    // Remove all members
    await supabase
      .from("ticoon_trilovations")
      .delete()
      .eq("trilovation_id", trilovationId);

    // Act
    const { data: candidates, error } = await supabase.rpc(
      "get_ceo_candidates",
      {
        p_trilovation_id: trilovationId,
      }
    );

    // Assert
    expect(error).toBeNull();
    expect(candidates).toEqual([]);
  });

  it("TC-037: transfer_ceo_role should successfully transfer CEO to another member", async () => {
    // Arrange
    const currentCeo = await testFactory.createTestUser("CurrentCEO", "ticoon");
    const newCeo = await testFactory.createTestUser("NewCEO", "ticoon");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TransferTest",
      currentCeo.id
    );

    await testFactory.addTicoonToTrilovation(trilovationId, newCeo.id);

    // Verify initial state
    const { data: initialCeo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });
    expect(initialCeo![0].user_id).toBe(currentCeo.id);

    // Act - Use correct parameter name
    const { error } = await supabase.rpc("transfer_ceo_role", {
      p_trilovation_id: trilovationId,
      p_new_ceo_ticoon_id: newCeo.id,
    });

    // Assert
    expect(error).toBeNull();

    // Verify the transfer took effect
    const { data: updatedCeo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });
    expect(updatedCeo![0].user_id).toBe(newCeo.id);
    expect(updatedCeo![0].full_name).toBe("Test NewCEO");

    // Verify both users are still members
    const { data: allMembers } = await supabase
      .from("ticoon_trilovations")
      .select("ticoon_id")
      .eq("trilovation_id", trilovationId);

    expect(allMembers).toHaveLength(2);
    const memberIds = allMembers!.map((m) => m.ticoon_id).sort();
    expect(memberIds).toEqual([currentCeo.id, newCeo.id].sort());
  });

  it("TC-038: transfer_ceo_role should fail when new CEO is not a member", async () => {
    // Arrange
    const currentCeo = await testFactory.createTestUser("CurrentCEO", "ticoon");
    const nonMember = await testFactory.createTestUser("NonMember", "ticoon");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "FailTransferTest",
      currentCeo.id
    );

    // Verify initial state
    const { data: initialCeo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });
    expect(initialCeo![0].user_id).toBe(currentCeo.id);

    // Act - Try to transfer CEO to non-member
    const { error } = await supabase.rpc("transfer_ceo_role", {
      p_trilovation_id: trilovationId,
      p_new_ceo_ticoon_id: nonMember.id,
    });

    // Assert - Should fail
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(
      /not a member|Invalid CEO appointment|not found/
    );

    // Verify original CEO is still in place
    const { data: unchangedCeo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });
    expect(unchangedCeo![0].user_id).toBe(currentCeo.id);
  });
});
