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
 * Test Data Factory for Constraint Enforcement Tests
 * Manages test data creation and cleanup with unique identifiers
 */
class ConstraintEnforcementTestFactory {
  private testRunId: string;
  private createdResources: {
    users: string[];
    trilovations: string[];
  };

  constructor() {
    this.testRunId = `constraint_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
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

describe("CEO Constraint System - Constraint Enforcement", () => {
  let testFactory: ConstraintEnforcementTestFactory;

  beforeEach(() => {
    testFactory = new ConstraintEnforcementTestFactory();
  });

  afterEach(async () => {
    await testFactory.cleanup();
  });

  it("TC-021: should block setting CEO to relationship from different trilovation", async () => {
    // Arrange - Create two separate trilovations with their own members
    const ceo1 = await testFactory.createTestUser("CEO1", "ticoon");
    const ceo2 = await testFactory.createTestUser("CEO2", "ticoon");

    const trilovation1Id = await testFactory.createTrilovationWithCeo(
      "Trilovation1",
      ceo1.id
    );
    const trilovation2Id = await testFactory.createTrilovationWithCeo(
      "Trilovation2",
      ceo2.id
    );

    // Get CEO2's relationship ID from trilovation2
    const { data: ceo2Relationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("trilovation_id", trilovation2Id)
      .eq("ticoon_id", ceo2.id)
      .single();

    expect(ceo2Relationship).not.toBeNull();

    // Act - Try to set trilovation1's CEO to CEO2's relationship (from trilovation2)
    const { error } = await supabase
      .from("trilovations")
      .update({ ceo_id: ceo2Relationship!.id })
      .eq("id", trilovation1Id);

    // Assert - Should be blocked by constraint
    expect(error).not.toBeNull();
    expect(error!.message).toContain("not a member of this Trilovation");

    // Verify trilovation1's CEO wasn't changed
    const { data: trilovation1 } = await supabase
      .from("trilovations")
      .select("ceo_id")
      .eq("id", trilovation1Id)
      .single();

    const { data: originalCeo } = await supabase
      .from("ticoon_trilovations")
      .select("ticoon_id")
      .eq("id", trilovation1!.ceo_id!)
      .single();

    expect(originalCeo!.ticoon_id).toBe(ceo1.id);
  });

  it("TC-022: should block setting CEO to non-existent relationship ID", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TestTrilovation",
      ceoUser.id
    );

    // Generate a fake UUID that doesn't exist
    const fakeRelationshipId = crypto.randomUUID();

    // Act - Try to set CEO to non-existent relationship
    const { error } = await supabase
      .from("trilovations")
      .update({ ceo_id: fakeRelationshipId })
      .eq("id", trilovationId);

    // Assert - Should be blocked by validation (custom error or foreign key constraint)
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(
      /violates foreign key constraint|does not exist|Invalid CEO appointment/
    );

    // Verify original CEO is still set
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(trilovation!.ceo_id).not.toBe(fakeRelationshipId);
  });

  it("TC-023: should block setting CEO to relationship with non-TiCoon user", async () => {
    // Arrange
    const originalCeoUser = await testFactory.createTestUser(
      "OriginalCEO",
      "ticoon"
    );
    const investorUser = await testFactory.createTestUser(
      "InvestorUser",
      "investor"
    );

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TestTrilovation",
      originalCeoUser.id
    );

    // Try to add investor to trilovation
    const { data: investorRelationship, error: relationshipError } =
      await supabase
        .from("ticoon_trilovations")
        .insert({
          trilovation_id: trilovationId,
          ticoon_id: investorUser.id,
        })
        .select()
        .single();

    // If relationship creation succeeds (no role constraint), test CEO assignment constraint
    if (!relationshipError && investorRelationship) {
      // Try to set investor as CEO
      const { error: ceoError } = await supabase
        .from("trilovations")
        .update({ ceo_id: investorRelationship.id })
        .eq("id", trilovationId);

      // Assert - Should be blocked by CEO role validation
      expect(ceoError).not.toBeNull();
      expect(ceoError!.message).toMatch(
        /Invalid CEO appointment|not eligible|role constraint/
      );

      // Clean up the relationship we created
      await supabase
        .from("ticoon_trilovations")
        .delete()
        .eq("id", investorRelationship.id);
    } else {
      // If relationship creation fails, that's also valid constraint enforcement
      expect(relationshipError).not.toBeNull();
      expect(relationshipError!.message).toContain("violates check constraint");
    }
  });

  it("TC-024: should enforce CEO constraint when creating ACTIVE trilovation", async () => {
    // Act - Try to create ACTIVE trilovation without CEO (manual insert)
    const { data: trilovation, error: trilovationError } = await supabase
      .from("trilovations")
      .insert({
        name: `${testFactory["testRunId"]}_ManualTrilovation`,
        status: "ACTIVE",
        daily_cost: 100,
        current_funds: 250,
        ceo_id: null, // Explicitly setting CEO to null
      })
      .select("id")
      .single();

    // Assert - Should be blocked by check constraint
    expect(trilovationError).not.toBeNull();
    expect(trilovationError!.message).toContain("violates check constraint");

    // Verify trilovation wasn't created
    expect(trilovation).toBeNull();
  });

  it("TC-025: should allow creating non-ACTIVE trilovation without CEO", async () => {
    // Arrange
    const trilovationName = `${testFactory["testRunId"]}_PausedTrilovation`;

    // Act - Create PAUSED trilovation without CEO
    const { data: trilovation, error } = await supabase
      .from("trilovations")
      .insert({
        name: trilovationName,
        status: "PAUSED",
        daily_cost: 100,
        current_funds: 250,
        ceo_id: null,
      })
      .select("id, name, status, ceo_id")
      .single();

    // Assert - Should succeed
    expect(error).toBeNull();
    expect(trilovation).not.toBeNull();
    expect(trilovation!.status).toBe("PAUSED");
    expect(trilovation!.ceo_id).toBeNull();

    // Clean up manually created trilovation
    testFactory["createdResources"].trilovations.push(trilovation!.id);

    // Verify we can also create ABANDONED and SOLD without CEO
    const { data: abandonedTrilovation, error: abandonedError } = await supabase
      .from("trilovations")
      .insert({
        name: `${testFactory["testRunId"]}_AbandonedTrilovation`,
        status: "ABANDONED",
        daily_cost: 100,
        current_funds: 250,
        ceo_id: null,
      })
      .select("id, status, ceo_id")
      .single();

    expect(abandonedError).toBeNull();
    expect(abandonedTrilovation!.status).toBe("ABANDONED");
    expect(abandonedTrilovation!.ceo_id).toBeNull();
    testFactory["createdResources"].trilovations.push(abandonedTrilovation!.id);

    const { data: soldTrilovation, error: soldError } = await supabase
      .from("trilovations")
      .insert({
        name: `${testFactory["testRunId"]}_SoldTrilovation`,
        status: "SOLD",
        daily_cost: 100,
        current_funds: 250,
        ceo_id: null,
      })
      .select("id, status, ceo_id")
      .single();

    expect(soldError).toBeNull();
    expect(soldTrilovation!.status).toBe("SOLD");
    expect(soldTrilovation!.ceo_id).toBeNull();
    testFactory["createdResources"].trilovations.push(soldTrilovation!.id);
  });

  it("TC-026: should handle CEO succession when deleting ticoon_trilovations", async () => {
    // Arrange
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const memberUser = await testFactory.createTestUser("MemberUser", "ticoon");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TestTrilovation",
      ceoUser.id
    );

    const memberRelationship = await testFactory.addTicoonToTrilovation(
      trilovationId,
      memberUser.id
    );

    // Get CEO relationship ID
    const { data: ceoRelationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("trilovation_id", trilovationId)
      .eq("ticoon_id", ceoUser.id)
      .single();

    expect(ceoRelationship).not.toBeNull();

    // Act - Delete CEO relationship (should trigger automatic succession)
    const { error: deleteCeoError } = await supabase
      .from("ticoon_trilovations")
      .delete()
      .eq("id", ceoRelationship!.id);

    // Assert - Should succeed with automatic succession
    expect(deleteCeoError).toBeNull();

    // Verify automatic succession occurred - member should now be CEO
    const { data: newCeo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });
    expect(newCeo![0].user_id).toBe(memberUser.id);

    // Verify original CEO relationship was deleted
    const { data: deletedCeoRelationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("id", ceoRelationship!.id)
      .maybeSingle();

    expect(deletedCeoRelationship).toBeNull();

    // Act - Try to delete the now-CEO member relationship (should be blocked as last TiCoon)
    const { error: deleteMemberError } = await supabase
      .from("ticoon_trilovations")
      .delete()
      .eq("id", memberRelationship.id);

    // Assert - Should be blocked since member is now the CEO and last TiCoon
    expect(deleteMemberError).not.toBeNull();
    expect(deleteMemberError!.message).toContain("last TiCoon");

    // Verify member relationship still exists (deletion was blocked)
    const { data: remainingMemberRelationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("id", memberRelationship.id)
      .single();

    expect(remainingMemberRelationship).not.toBeNull();

    // Verify trilovation still has a CEO (the successor)
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(trilovation!.ceo_id).not.toBeNull();
  });
});
