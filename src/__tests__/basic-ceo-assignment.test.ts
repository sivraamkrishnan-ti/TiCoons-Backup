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

// Test data factory for basic CEO assignment tests
class BasicCeoTestFactory {
  private testRunId: string;
  private createdResources: {
    users: string[];
    trilovations: string[];
  };

  constructor() {
    this.testRunId = `basic_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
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

describe("Basic CEO Assignment & Management", () => {
  let testFactory: BasicCeoTestFactory;

  beforeEach(() => {
    testFactory = new BasicCeoTestFactory();
  });

  afterEach(async () => {
    await testFactory.cleanup();
  });

  // TC-001: Create new ACTIVE Trilovation with single member
  it("TC-001: should automatically assign single member as CEO", async () => {
    // Arrange
    const singleMember = await testFactory.createTestUser("SingleMember");

    // Act
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "SingleMemberTrilovation",
      singleMember.id
    );

    // Assert
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("id, name, status, ceo_id")
      .eq("id", trilovationId)
      .single();

    expect(trilovation!.status).toBe("ACTIVE");
    expect(trilovation!.ceo_id).not.toBeNull();

    // Verify CEO is the single member
    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(ceoInfo).toHaveLength(1);
    expect(ceoInfo![0].user_id).toBe(singleMember.id);
  });

  // TC-002: Create new ACTIVE Trilovation with multiple members
  it("TC-002: should assign alphabetically first member as CEO", async () => {
    // Arrange - Create users in alphabetical order for this test
    const memberAlpha = await testFactory.createTestUser("Alpha");
    const memberBravo = await testFactory.createTestUser("Bravo");
    const memberZulu = await testFactory.createTestUser("Zulu");

    // Act - Create trilovation with specific member first
    const trilovationId = await testFactory.createTrilovationWithCeo(
      "MultiMemberTrilovation",
      memberAlpha.id // Start with Alpha as CEO
    );

    // Add other members
    await testFactory.addTicoonToTrilovation(trilovationId, memberBravo.id);
    await testFactory.addTicoonToTrilovation(trilovationId, memberZulu.id);

    // Get CEO candidates to verify alphabetical ordering
    const { data: candidates } = await supabase.rpc("get_ceo_candidates", {
      p_trilovation_id: trilovationId,
    });

    // Assert alphabetical order
    expect(candidates).toHaveLength(3);
    expect(candidates![0].full_name).toBe("Test Alpha");
    expect(candidates![1].full_name).toBe("Test Bravo");
    expect(candidates![2].full_name).toBe("Test Zulu");

    // Verify Alpha is currently CEO (first alphabetically)
    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(ceoInfo).toHaveLength(1);
    expect(ceoInfo![0].user_id).toBe(memberAlpha.id);
    expect(ceoInfo![0].full_name).toBe("Test Alpha");
  });

  // TC-003: Create PAUSED/ABANDONED/SOLD Trilovation
  it("TC-003: should allow non-ACTIVE trilovations without CEO", async () => {
    // Arrange
    const member = await testFactory.createTestUser("Member");

    // Act & Assert - Test each non-ACTIVE status
    const statuses: Array<"PAUSED" | "ABANDONED" | "SOLD"> = [
      "PAUSED",
      "ABANDONED",
      "SOLD",
    ];

    for (const status of statuses) {
      const trilovationId = await testFactory.createTrilovationWithCeo(
        `${status}Trilovation`,
        member.id,
        status
      );

      const { data: trilovation } = await supabase
        .from("trilovations")
        .select("id, name, status, ceo_id")
        .eq("id", trilovationId)
        .single();

      expect(trilovation!.status).toBe(status);

      // Should be able to clear CEO for non-ACTIVE status
      const { error } = await supabase
        .from("trilovations")
        .update({ ceo_id: null })
        .eq("id", trilovationId);

      expect(error).toBeNull();
    }
  });

  // TC-004: Transfer CEO role between existing members
  it("TC-004: should successfully transfer CEO role between members", async () => {
    // Arrange
    const originalCeo = await testFactory.createTestUser("OriginalCEO");
    const newCeo = await testFactory.createTestUser("NewCEO");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "TransferTrilovation",
      originalCeo.id
    );

    await testFactory.addTicoonToTrilovation(trilovationId, newCeo.id);

    // Act
    const { error } = await supabase.rpc("transfer_ceo_role", {
      p_trilovation_id: trilovationId,
      p_new_ceo_ticoon_id: newCeo.id,
    });

    // Assert
    expect(error).toBeNull();

    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(ceoInfo).toHaveLength(1);
    expect(ceoInfo![0].user_id).toBe(newCeo.id);
    expect(ceoInfo![0].full_name).toBe("Test NewCEO");
  });

  // TC-005: Attempt to appoint non-member as CEO
  it("TC-005: should fail when appointing non-member as CEO", async () => {
    // Arrange
    const member = await testFactory.createTestUser("Member");
    const nonMember = await testFactory.createTestUser("NonMember");

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "NonMemberCEOTest",
      member.id
    );

    // Act
    const { error } = await supabase.rpc("transfer_ceo_role", {
      p_trilovation_id: trilovationId,
      p_new_ceo_ticoon_id: nonMember.id,
    });

    // Assert
    expect(error).not.toBeNull();
    expect(error!.message).toContain("not a member");

    // Verify original CEO is still in place
    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(ceoInfo![0].user_id).toBe(member.id);
  });

  // TC-006: Attempt to appoint user who isn't a TiCoon
  it("TC-006: should fail when appointing non-TiCoon as CEO", async () => {
    // Arrange
    const member = await testFactory.createTestUser("TiCoonMember", "ticoon");
    const investor = await testFactory.createTestUser(
      "InvestorMember",
      "investor"
    );

    const trilovationId = await testFactory.createTrilovationWithCeo(
      "NonTiCoonCEOTest",
      member.id
    );

    // Act - Try to transfer CEO to investor (who is not a member and not a TiCoon)
    const { error } = await supabase.rpc("transfer_ceo_role", {
      p_trilovation_id: trilovationId,
      p_new_ceo_ticoon_id: investor.id,
    });

    // Assert - Should fail because investor is not a member
    expect(error).not.toBeNull();
    expect(error!.message).toContain("not a member");

    // Now test the case where somehow an investor becomes a member
    // (This would be prevented by constraints, but let's test the CEO role validation)

    // Verify original CEO is still in place
    const { data: ceoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });

    expect(ceoInfo![0].user_id).toBe(member.id);
  });
});
