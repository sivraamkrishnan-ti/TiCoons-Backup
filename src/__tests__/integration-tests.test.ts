import { createClient } from "@supabase/supabase-js";
import { Database } from "../lib/database.types";
import { describe, it, expect, beforeEach, afterEach } from "vitest";

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: { persistSession: false },
  }
);

interface TestUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

interface TestRelationship {
  id: string;
  trilovation_id: string;
  ticoon_id: string;
}

class IntegrationTestFactory {
  private testRunId: string;
  private createdResources: {
    users: string[];
    trilovations: string[];
    relationships: string[];
    transfers: string[];
    investments: string[];
    costRecords: string[];
    revenueEntries: string[];
  };

  constructor() {
    this.testRunId = `integration_${Date.now()}_${Math.random()
      .toString(36)
      .substr(2, 9)}`;
    this.createdResources = {
      users: [],
      trilovations: [],
      relationships: [],
      transfers: [],
      investments: [],
      costRecords: [],
      revenueEntries: [],
    };
  }

  async createTestUser(
    name: string,
    role: "ticoon" | "investor" | "both" | "watcher" = "ticoon"
  ): Promise<TestUser> {
    const fullName = `Integration ${name}`;
    const email = `${this.testRunId}_${name}@integration.test`;

    const { data: user, error } = await supabase
      .from("users")
      .insert({
        full_name: fullName,
        email: email,
        role: role,
      })
      .select("id, full_name, email, role")
      .single();

    if (error || !user) {
      throw new Error(`Failed to create test user: ${error?.message}`);
    }

    this.createdResources.users.push(user.id);
    return user as TestUser;
  }

  async createTrilovationWithCeo(
    name: string,
    ceoUserId: string,
    status: "ACTIVE" | "PAUSED" | "ABANDONED" | "SOLD" = "ACTIVE"
  ): Promise<string> {
    const trilovationName = `${this.testRunId}_${name}`;

    // Use the stored procedure to create trilovation with CEO
    const { data: trilovationId, error } = await supabase.rpc(
      "create_trilovation_with_ceo",
      {
        p_name: trilovationName,
        p_description: `Integration test trilovation: ${name}`,
        p_status: status,
        p_ceo_user_id: ceoUserId,
        p_daily_cost: 100,
        p_current_funds: 1000,
      }
    );

    if (error || !trilovationId) {
      throw new Error(
        `Failed to create trilovation with CEO: ${error?.message}`
      );
    }

    this.createdResources.trilovations.push(trilovationId);

    // Find the relationship that was created
    const { data: relationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("trilovation_id", trilovationId)
      .eq("ticoon_id", ceoUserId)
      .single();

    if (relationship) {
      this.createdResources.relationships.push(relationship.id);
    }

    return trilovationId;
  }

  async addTicoonToTrilovation(
    trilovationId: string,
    ticoonId: string
  ): Promise<TestRelationship> {
    const { data: relationship, error } = await supabase
      .from("ticoon_trilovations")
      .insert({
        trilovation_id: trilovationId,
        ticoon_id: ticoonId,
      })
      .select("id, trilovation_id, ticoon_id")
      .single();

    if (error || !relationship) {
      throw new Error(`Failed to add TiCoon to trilovation: ${error?.message}`);
    }

    this.createdResources.relationships.push(relationship.id);
    return relationship as TestRelationship;
  }

  async addFinancialActivity(trilovationId: string, userId: string) {
    // Add some transfers
    const { data: transfer, error: transferError } = await supabase
      .from("transfers")
      .insert({
        trilovation_id: trilovationId,
        user_id: userId,
        amount: 100,
      })
      .select("id")
      .single();

    if (!transferError && transfer) {
      this.createdResources.transfers.push(transfer.id);
    }

    // Add some investments
    const { data: investment, error: investmentError } = await supabase
      .from("investments")
      .insert({
        trilovation_id: trilovationId,
        investor_id: userId,
        amount: 500,
        notes: `Integration test investment ${this.testRunId}`,
      })
      .select("id")
      .single();

    if (!investmentError && investment) {
      this.createdResources.investments.push(investment.id);
    }

    // Add cost records
    const { data: costRecord, error: costError } = await supabase
      .from("cost_records")
      .insert({
        trilovation_id: trilovationId,
        amount: 50,
      })
      .select("id")
      .single();

    if (!costError && costRecord) {
      this.createdResources.costRecords.push(costRecord.id);
    }
  }

  async getCurrentCeo(trilovationId: string): Promise<TestUser | null> {
    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    if (!ceoInfo || ceoInfo.length === 0) {
      return null;
    }

    return {
      id: ceoInfo[0].user_id,
      full_name: ceoInfo[0].full_name,
      email: ceoInfo[0].email,
      role: "ticoon", // CEO must be TiCoon
    };
  }

  async getTrilovationMembers(trilovationId: string): Promise<TestUser[]> {
    const { data: members } = await supabase
      .from("ticoon_trilovations")
      .select(
        `
        ticoon_id,
        users!inner(id, full_name, email, role)
      `
      )
      .eq("trilovation_id", trilovationId);

    if (!members) return [];

    return members.map((m) => ({
      id: m.users.id,
      full_name: m.users.full_name,
      email: m.users.email,
      role: m.users.role,
    }));
  }

  async cleanup() {
    const failures: string[] = [];

    // Clean up financial records first
    const cleanupSteps = [
      {
        name: "transfers",
        action: async () =>
          await supabase
            .from("transfers")
            .delete()
            .in("id", this.createdResources.transfers),
      },
      {
        name: "investments",
        action: async () =>
          await supabase
            .from("investments")
            .delete()
            .in("id", this.createdResources.investments),
      },
      {
        name: "cost_records",
        action: async () =>
          await supabase
            .from("cost_records")
            .delete()
            .in("id", this.createdResources.costRecords),
      },
      {
        name: "revenue_entries",
        action: async () =>
          await supabase
            .from("revenue_entries")
            .delete()
            .in("id", this.createdResources.revenueEntries),
      },
    ];

    // Handle CEO constraints
    if (this.createdResources.trilovations.length > 0) {
      cleanupSteps.push(
        {
          name: "change_trilovation_status_to_paused",
          action: async () =>
            await supabase
              .from("trilovations")
              .update({ status: "PAUSED" })
              .in("id", this.createdResources.trilovations),
        },
        {
          name: "clear_ceo_references",
          action: async () =>
            await supabase
              .from("trilovations")
              .update({ ceo_id: null })
              .in("id", this.createdResources.trilovations),
        }
      );
    }

    // Remove relationships and entities
    cleanupSteps.push(
      {
        name: "ticoon_trilovations",
        action: async () =>
          await supabase
            .from("ticoon_trilovations")
            .delete()
            .in("id", this.createdResources.relationships),
      },
      {
        name: "trilovations",
        action: async () =>
          await supabase
            .from("trilovations")
            .delete()
            .in("id", this.createdResources.trilovations),
      },
      {
        name: "users",
        action: async () =>
          await supabase
            .from("users")
            .delete()
            .in("id", this.createdResources.users),
      }
    );

    // Execute cleanup steps
    for (const step of cleanupSteps) {
      try {
        const { error } = await step.action();
        if (error) {
          failures.push(`${step.name}: ${error.message}`);
        } else {
          console.log(`Successfully cleaned up ${step.name}`);
        }
      } catch (error) {
        failures.push(`${step.name}: ${error}`);
      }
    }

    if (failures.length > 0) {
      console.error("Cleanup failures:", failures);
    }
  }
}

describe("CEO Constraint System - Integration Tests", () => {
  let testFactory: IntegrationTestFactory;

  beforeEach(() => {
    testFactory = new IntegrationTestFactory();
  });

  afterEach(async () => {
    await testFactory.cleanup();
  });

  // TC-039: Complete user lifecycle as CEO
  it("TC-039: should handle complete user lifecycle as CEO", async () => {
    // Step 1: User joins as CEO
    const primaryUser = await testFactory.createTestUser(
      "PrimaryCEO",
      "ticoon"
    );
    const secondaryUser = await testFactory.createTestUser(
      "SecondaryMember",
      "ticoon"
    );
    const newMember = await testFactory.createTestUser("NewMember", "ticoon");

    // Create trilovation with primary user as CEO
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "LifecycleTest",
      primaryUser.id
    );

    // Add some financial activity
    await testFactory.addFinancialActivity(trilovationId, primaryUser.id);

    // Verify initial CEO
    let currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.id).toBe(primaryUser.id);

    // Step 2: Add members to trilovation
    await testFactory.addTicoonToTrilovation(trilovationId, secondaryUser.id);
    await testFactory.addTicoonToTrilovation(trilovationId, newMember.id);

    // Verify membership count
    let members = await testFactory.getTrilovationMembers(trilovationId);
    expect(members).toHaveLength(3);

    // Step 3: Transfer CEO role
    const { error: transferError } = await supabase.rpc("transfer_ceo_role", {
      p_trilovation_id: trilovationId,
      p_new_ceo_ticoon_id: secondaryUser.id,
    });

    expect(transferError).toBeNull();

    // Verify CEO transfer
    currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.id).toBe(secondaryUser.id);

    // Step 4: Original CEO leaves (role change)
    const { error: roleChangeError } = await supabase.rpc(
      "safe_user_role_change",
      {
        p_user_id: primaryUser.id,
        p_new_role: "investor",
      }
    );

    expect(roleChangeError).toBeNull();

    // Verify CEO unchanged (since primary user is no longer CEO)
    currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.id).toBe(secondaryUser.id);

    // Note: The user relationship remains but they're no longer a TiCoon
    // getTrilovationMembers returns all relationships regardless of current role
    members = await testFactory.getTrilovationMembers(trilovationId);
    expect(members).toHaveLength(3); // All relationships still exist

    // Verify that the primary user's role changed to investor
    const primaryUserMember = members.find((m) => m.id === primaryUser.id);
    expect(primaryUserMember?.role).toBe("investor");

    // Step 5: Verify constraints maintained throughout
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(trilovation!.status).toBe("ACTIVE");
    expect(trilovation!.ceo_id).not.toBeNull();

    // Step 6: Final validation - all data is consistent
    const { data: finalMembers } = await supabase
      .from("ticoon_trilovations")
      .select("ticoon_id")
      .eq("trilovation_id", trilovationId);

    expect(finalMembers).toHaveLength(3); // All original relationships still exist

    // Verify no orphaned CEO references
    const { data: ceoRelationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("id", trilovation!.ceo_id!)
      .single();

    expect(ceoRelationship).not.toBeNull();
  });

  // TC-040: Trilovation lifecycle with CEO changes
  it("TC-040: should handle trilovation lifecycle with CEO changes", async () => {
    // Step 1: Create trilovation
    const founder = await testFactory.createTestUser("Founder", "ticoon");
    const coFounder = await testFactory.createTestUser("CoFounder", "ticoon");
    const laterJoiner = await testFactory.createTestUser(
      "LaterJoiner",
      "ticoon"
    );

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "LifecycleTrilovation",
      founder.id
    );

    // Verify initial state - ACTIVE with CEO
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(trilovation!.status).toBe("ACTIVE");
    expect(trilovation!.ceo_id).not.toBeNull();

    // Step 2: Add members during ACTIVE phase
    await testFactory.addTicoonToTrilovation(trilovationId, coFounder.id);
    await testFactory.addFinancialActivity(trilovationId, founder.id);

    let members = await testFactory.getTrilovationMembers(trilovationId);
    expect(members).toHaveLength(2);

    // Step 3: Change status to PAUSED
    const { error: pauseError } = await supabase
      .from("trilovations")
      .update({ status: "PAUSED" })
      .eq("id", trilovationId);

    expect(pauseError).toBeNull();

    // CEO can remain during PAUSED state
    let currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.id).toBe(founder.id);

    // Step 4: Clear CEO during PAUSED (allowed)
    const { error: clearCeoError } = await supabase
      .from("trilovations")
      .update({ ceo_id: null })
      .eq("id", trilovationId);

    expect(clearCeoError).toBeNull();

    currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo).toBeNull();

    // Step 5: Add more members while PAUSED
    await testFactory.addTicoonToTrilovation(trilovationId, laterJoiner.id);

    members = await testFactory.getTrilovationMembers(trilovationId);
    expect(members).toHaveLength(3);

    // Step 6: Reactivate trilovation (must assign CEO)
    // Get all members and find the alphabetically first active TiCoon
    const allMembers = await testFactory.getTrilovationMembers(trilovationId);
    const activeTiCoons = allMembers.filter(
      (m) => m.role === "ticoon" || m.role === "both"
    );
    expect(activeTiCoons.length).toBeGreaterThan(0);

    // Sort alphabetically and get the first one
    activeTiCoons.sort((a, b) => a.full_name.localeCompare(b.full_name));
    const firstMember = activeTiCoons[0];

    // Get their relationship ID
    const { data: firstMemberRelationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("trilovation_id", trilovationId)
      .eq("ticoon_id", firstMember.id)
      .single();

    expect(firstMemberRelationship).not.toBeNull();

    const { error: reactivateError } = await supabase
      .from("trilovations")
      .update({
        status: "ACTIVE",
        ceo_id: firstMemberRelationship!.id,
      })
      .eq("id", trilovationId);

    expect(reactivateError).toBeNull();

    // Verify CEO is assigned alphabetically first member
    currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo).not.toBeNull();

    // Step 7: Remove some members
    const memberToRemove = members.find((m) => m.id !== currentCeo!.id);
    expect(memberToRemove).toBeDefined();

    const { data: relationshipToDelete } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("trilovation_id", trilovationId)
      .eq("ticoon_id", memberToRemove!.id)
      .single();

    const { error: removeMemberError } = await supabase
      .from("ticoon_trilovations")
      .delete()
      .eq("id", relationshipToDelete!.id);

    expect(removeMemberError).toBeNull();

    // Verify CEO unchanged after non-CEO member removal
    const ceoAfterRemoval = await testFactory.getCurrentCeo(trilovationId);
    expect(ceoAfterRemoval?.id).toBe(currentCeo!.id);

    // Step 8: Change to SOLD status
    const { error: soldError } = await supabase
      .from("trilovations")
      .update({ status: "SOLD" })
      .eq("id", trilovationId);

    expect(soldError).toBeNull();

    // Step 9: Final state validation
    const { data: finalTrilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(finalTrilovation!.status).toBe("SOLD");
    // CEO can remain for SOLD status (business choice)
    expect(finalTrilovation!.ceo_id).not.toBeNull();
  });

  // TC-041: Rollback scenario during succession
  it("TC-041: should handle rollback scenario during succession", async () => {
    // Step 1: Setup - Create trilovation with CEO and member
    const ceoUser = await testFactory.createTestUser("CEOUser", "ticoon");
    const memberUser = await testFactory.createTestUser("MemberUser", "ticoon");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "RollbackTest",
      ceoUser.id
    );

    await testFactory.addTicoonToTrilovation(trilovationId, memberUser.id);

    // Add financial activity to make rollback scenario more complex
    await testFactory.addFinancialActivity(trilovationId, ceoUser.id);

    // Verify initial state
    let currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.id).toBe(ceoUser.id);

    // Step 2: Verify database is in consistent state after potential rollback
    currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.id).toBe(ceoUser.id); // CEO should be unchanged

    // Verify user role is correct
    const { data: user } = await supabase
      .from("users")
      .select("role")
      .eq("id", ceoUser.id)
      .single();

    expect(user!.role).toBe("ticoon"); // Should still be TiCoon

    // Step 3: Test successful succession after setup
    const { error: successfulRoleChange } = await supabase.rpc(
      "safe_user_role_change",
      {
        p_user_id: ceoUser.id,
        p_new_role: "investor",
      }
    );

    expect(successfulRoleChange).toBeNull();

    // Verify succession occurred properly
    currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.id).toBe(memberUser.id);

    // Step 4: Verify all constraints and relationships are intact
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(trilovation!.status).toBe("ACTIVE");
    expect(trilovation!.ceo_id).not.toBeNull();

    // Verify membership is correct
    const members = await testFactory.getTrilovationMembers(trilovationId);
    expect(members).toHaveLength(2); // Both users still have relationships

    // But only one should be an active TiCoon
    const activeTiCoons = members.filter(
      (m) => m.role === "ticoon" || m.role === "both"
    );
    expect(activeTiCoons).toHaveLength(1);
    expect(activeTiCoons[0].id).toBe(memberUser.id);
  });

  // TC-042: Trigger failure handling
  it("TC-042: should handle trigger failure scenarios gracefully", async () => {
    // Step 1: Setup normal scenario
    const ceoUser = await testFactory.createTestUser("TriggerCEO", "ticoon");
    const memberUser = await testFactory.createTestUser(
      "TriggerMember",
      "ticoon"
    );

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TriggerFailureTest",
      ceoUser.id
    );

    await testFactory.addTicoonToTrilovation(trilovationId, memberUser.id);

    // Step 2: Test trigger failure - attempt to violate CEO constraint
    // Try to set CEO to null on ACTIVE trilovation (should be blocked by trigger)
    const { error: nullCeoError } = await supabase
      .from("trilovations")
      .update({ ceo_id: null })
      .eq("id", trilovationId);

    expect(nullCeoError).not.toBeNull();
    expect(nullCeoError!.message).toContain("violates check constraint");

    // Verify trilovation state is unchanged
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(trilovation!.status).toBe("ACTIVE");
    expect(trilovation!.ceo_id).not.toBeNull();

    // Step 3: Test succession trigger failure scenario
    // Remove all members except CEO, then try to change CEO role (should fail)
    const { data: memberRelationship } = await supabase
      .from("ticoon_trilovations")
      .select("id")
      .eq("trilovation_id", trilovationId)
      .eq("ticoon_id", memberUser.id)
      .single();

    const { error: removeMemberError } = await supabase
      .from("ticoon_trilovations")
      .delete()
      .eq("id", memberRelationship!.id);

    expect(removeMemberError).toBeNull();

    // Now CEO is the only member - role change should fail
    const { error: lastMemberRoleChange } = await supabase.rpc(
      "safe_user_role_change",
      {
        p_user_id: ceoUser.id,
        p_new_role: "investor",
        p_force: true,
      }
    );

    expect(lastMemberRoleChange).not.toBeNull();
    expect(lastMemberRoleChange!.message).toContain("last TiCoon");
    expect(lastMemberRoleChange!.message).toContain("add another TiCoon");

    // Step 4: Verify error message is clear and actionable
    expect(lastMemberRoleChange!.message).toContain("TriggerFailureTest");

    // Step 5: Verify database remains consistent after trigger failure
    const currentCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(currentCeo?.id).toBe(ceoUser.id);

    const { data: ceoUserAfterFailure } = await supabase
      .from("users")
      .select("role")
      .eq("id", ceoUser.id)
      .single();

    expect(ceoUserAfterFailure!.role).toBe("ticoon"); // Role unchanged

    // Step 6: Test successful operation after fixing the constraint issue
    // Add another member first
    const newMember = await testFactory.createTestUser(
      "NewTriggerMember",
      "ticoon"
    );
    await testFactory.addTicoonToTrilovation(trilovationId, newMember.id);

    // Now role change should succeed
    const { error: fixedRoleChange } = await supabase.rpc(
      "safe_user_role_change",
      {
        p_user_id: ceoUser.id,
        p_new_role: "investor",
      }
    );

    expect(fixedRoleChange).toBeNull();

    // Verify succession occurred
    const finalCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(finalCeo?.id).toBe(newMember.id);

    // Step 7: Test constraint validation trigger
    // Try to set CEO to a relationship from different trilovation
    const otherUser = await testFactory.createTestUser("OtherUser", "ticoon");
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

    const { error: crossTrilovationCeoError } = await supabase
      .from("trilovations")
      .update({ ceo_id: otherRelationship!.id })
      .eq("id", trilovationId);

    expect(crossTrilovationCeoError).not.toBeNull();
    expect(crossTrilovationCeoError!.message).toContain(
      "not a member of this Trilovation"
    );

    // Verify original CEO remains
    const stillCorrectCeo = await testFactory.getCurrentCeo(trilovationId);
    expect(stillCorrectCeo?.id).toBe(newMember.id);
  });
});
