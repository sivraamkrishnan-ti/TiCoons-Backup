import { createClient } from "@supabase/supabase-js";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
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

describe("Process Daily Costs", () => {
  let trilovationId: string;
  let ticoon1Id: string;
  let ticoon2Id: string;

  beforeAll(async () => {
    try {
      // Create test TiCoons
      const { data: ticoon1, error: error1 } = await supabase
        .from("users")
        .insert({
          email: "test_ticoon1@test.com",
          role: "ticoon",
          capital: 1000,
          full_name: "Test TiCoon 1",
        })
        .select()
        .single();

      if (error1) {
        console.error("Failed to create test ticoon 1:", error1);
        throw error1;
      }
      if (!ticoon1)
        throw new Error("No data returned when creating test ticoon 1");

      const { data: ticoon2, error: error2 } = await supabase
        .from("users")
        .insert({
          email: "test_ticoon2@test.com",
          role: "ticoon",
          capital: 1000,
          full_name: "Test TiCoon 2",
        })
        .select()
        .single();

      if (error2) {
        console.error("Failed to create test ticoon 2:", error2);
        throw error2;
      }
      if (!ticoon2)
        throw new Error("No data returned when creating test ticoon 2");

      ticoon1Id = ticoon1.id;
      ticoon2Id = ticoon2.id;

      // Create test Trilovation with CEO using the database function
      // This handles the circular dependency between trilovations and ticoon_trilovations
      const { data: createResult, error: error3 } = await supabase.rpc(
        "create_trilovation_with_ceo",
        {
          p_name: "Test Trilovation",
          p_description: "Test trilovation for daily costs processing",
          p_status: "ACTIVE",
          p_ceo_user_id: ticoon1Id,
          p_daily_cost: 100,
          p_current_funds: 250,
        }
      );

      if (error3) {
        console.error("Failed to create test trilovation:", error3);
        // Clean up created users before throwing
        await supabase
          .from("users")
          .delete()
          .in("id", [ticoon1Id, ticoon2Id])
          .then(
            () =>
              console.log("Cleaned up users after trilovation creation failed"),
            (cleanupError) =>
              console.error("Failed to clean up users:", cleanupError)
          );
        throw error3;
      }
      if (!createResult) {
        await supabase
          .from("users")
          .delete()
          .in("id", [ticoon1Id, ticoon2Id])
          .then(
            () =>
              console.log(
                "Cleaned up users after no trilovation data returned"
              ),
            (cleanupError) =>
              console.error("Failed to clean up users:", cleanupError)
          );
        throw new Error("No data returned when creating test trilovation");
      }

      trilovationId = createResult;

      // Associate second TiCoon (first one is already associated as CEO)
      const { error: error4 } = await supabase
        .from("ticoon_trilovations")
        .insert({
          ticoon_id: ticoon2Id,
          trilovation_id: trilovationId,
        });

      if (error4) {
        console.error("Failed to create ticoon associations:", error4);
        // Clean up created resources in reverse order
        await supabase
          .from("trilovations")
          .delete()
          .eq("id", trilovationId)
          .then(
            () =>
              console.log("Cleaned up trilovation after association failed"),
            (cleanupError) =>
              console.error("Failed to clean up trilovation:", cleanupError)
          );
        await supabase
          .from("users")
          .delete()
          .in("id", [ticoon1Id, ticoon2Id])
          .then(
            () => console.log("Cleaned up users after association failed"),
            (cleanupError) =>
              console.error("Failed to clean up users:", cleanupError)
          );
        throw error4;
      }
    } catch (error) {
      console.error("Setup failed. Error details:", {
        error,
        message: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        details: error instanceof Object ? JSON.stringify(error) : undefined,
      });
      throw error;
    }
  });

  afterAll(async () => {
    try {
      // Cleanup test data - order matters for foreign key constraints
      // Note: With CEO relationships, trilovations now references ticoon_trilovations
      const cleanupSteps = [
        {
          name: "transfers_by_trilovation",
          action: () =>
            supabase
              .from("transfers")
              .delete()
              .eq("trilovation_id", trilovationId),
        },
        {
          name: "transfers_by_users",
          action: () =>
            supabase
              .from("transfers")
              .delete()
              .in("user_id", [ticoon1Id, ticoon2Id]),
        },
        {
          name: "cost_records",
          action: () =>
            supabase
              .from("cost_records")
              .delete()
              .eq("trilovation_id", trilovationId),
        },
        {
          name: "change_trilovation_status_to_allow_ceo_removal",
          action: () =>
            supabase
              .from("trilovations")
              .update({ status: "PAUSED" })
              .eq("id", trilovationId),
        },
        {
          name: "clear_ceo_references",
          action: () =>
            supabase
              .from("trilovations")
              .update({ ceo_id: null })
              .eq("id", trilovationId),
        },
        {
          name: "ticoon_trilovations_by_trilovation",
          action: () =>
            supabase
              .from("ticoon_trilovations")
              .delete()
              .eq("trilovation_id", trilovationId),
        },
        {
          name: "ticoon_trilovations_by_users",
          action: () =>
            supabase
              .from("ticoon_trilovations")
              .delete()
              .in("ticoon_id", [ticoon1Id, ticoon2Id]),
        },
        {
          name: "trilovations",
          action: () =>
            supabase.from("trilovations").delete().eq("id", trilovationId),
        },
        {
          name: "users",
          action: () =>
            supabase
              .from("users")
              .delete()
              .in("email", [
                "test_ticoon1@test.com",
                "test_ticoon2@test.com",
                "test_ticoon3_equal_dist@test.com",
              ]),
        },
      ];

      const failures: string[] = [];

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
          const message = `Failed to clean up ${step.name}: ${error instanceof Error ? error.message : "Unknown error"}`;
          console.error(message);
          failures.push(message);
        }
      }

      if (failures.length > 0) {
        throw new Error(`Test cleanup failed:\n${failures.join("\n")}`);
      }
    } catch (error) {
      console.error("Cleanup failed. Error details:", {
        error,
        message: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
        details: error instanceof Object ? JSON.stringify(error) : undefined,
      });
      // Make the test fail with a descriptive error
      throw new Error(
        "Test cleanup failed - database may contain orphaned test data. See error details above."
      );
    }
  });

  it("should process normal cost when funds are sufficient", async () => {
    const testDate = "2024-03-22"; // Friday

    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 100,
      p_date: testDate,
    });

    expect(error).toBeNull();

    // Check trilovation funds
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("current_funds")
      .eq("id", trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(150);

    // Check cost record
    const { data: costRecords } = await supabase
      .from("cost_records")
      .select()
      .eq("trilovation_id", trilovationId)
      .eq("deduction_date", testDate);

    expect(costRecords).toHaveLength(1);
    expect(costRecords![0].amount).toBe(100);
  });

  it("should skip processing on weekends", async () => {
    const weekendDate = "2024-03-23"; // Saturday

    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 100,
      p_date: weekendDate,
    });

    expect(error).toBeNull();

    // Check trilovation funds remained unchanged
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("current_funds")
      .eq("id", trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(150);

    // Check no cost record was created
    const { data: costRecords } = await supabase
      .from("cost_records")
      .select()
      .eq("trilovation_id", trilovationId)
      .eq("deduction_date", weekendDate);

    expect(costRecords).toHaveLength(0);
  });

  it("should handle insufficient funds by distributing shortfall to TiCoons equally", async () => {
    const testDate = "2024-03-25"; // Monday

    // Get initial CEO for bankruptcy CEO removal verification
    const { data: initialCeoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });
    const initialCeoId = initialCeoInfo?.[0]?.user_id;

    // Get CEO history count before bankruptcy
    const { data: historyBefore } = await supabase
      .from("ceo_history")
      .select("*")
      .eq("trilovation_id", trilovationId);
    const historyCountBefore = historyBefore?.length || 0;

    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 200,
      p_date: testDate,
    });

    expect(error).toBeNull();

    // Check trilovation funds are zero
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("current_funds")
      .eq("id", trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(0);

    // Check TiCoons capital deduction
    const { data: ticoons } = await supabase
      .from("users")
      .select("id, capital")
      .in("id", [ticoon1Id, ticoon2Id]);

    const ticoon1 = ticoons!.find((t) => t.id === ticoon1Id);
    const ticoon2 = ticoons!.find((t) => t.id === ticoon2Id);

    // Shortfall was 50, split equally
    expect(ticoon1?.capital).toBe(975); // 1000 - (50 * 0.5)
    expect(ticoon2?.capital).toBe(975); // 1000 - (50 * 0.5)

    // Check cost records - should have two records:
    // 1. The initial funds usage (150)
    // 2. The shortfall amount (50)
    const { data: costRecords } = await supabase
      .from("cost_records")
      .select()
      .eq("trilovation_id", trilovationId)
      .eq("deduction_date", testDate);

    expect(costRecords).toHaveLength(2);

    // Sort by amount to check both records
    const sortedRecords = costRecords!.sort((a, b) => b.amount - a.amount);
    expect(sortedRecords[0].amount).toBe(150); // Regular cost from funds
    expect(sortedRecords[1].amount).toBe(50); // Shortfall amount

    // NEW: Verify CEO replacement occurred due to bankruptcy
    const { data: finalCeoInfo } = await supabase.rpc("get_trilovation_ceo", {
      p_trilovation_id: trilovationId,
    });
    const finalCeoId = finalCeoInfo?.[0]?.user_id;

    // CEO should have changed (bankruptcy triggers CEO removal)
    expect(finalCeoId).not.toBe(initialCeoId);
    expect(finalCeoId).toBeDefined();

    // Verify CEO history was updated with bankruptcy removal event
    const { data: historyAfter } = await supabase
      .from("ceo_history")
      .select("*")
      .eq("trilovation_id", trilovationId)
      .order("created_at", { ascending: false });

    expect(historyAfter?.length || 0).toBeGreaterThan(historyCountBefore);

    // Check for bankruptcy removal event
    const bankruptcyRemoval = historyAfter?.find(
      (h) => h.event_type === "REMOVED_BANKRUPTCY"
    );
    expect(bankruptcyRemoval).toBeDefined();
    expect(bankruptcyRemoval?.user_id).toBe(initialCeoId);
    expect(bankruptcyRemoval?.event_reason).toContain("bankrupt");
  });

  it("should reject negative cost amounts", async () => {
    const testDate = "2024-03-26";

    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: -100,
      p_date: testDate,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("Amount must not be negative");
  });

  it("should handle zero cost amount", async () => {
    const testDate = "2024-03-26";
    const initialFunds = 1000;

    // Reset trilovation funds
    await supabase
      .from("trilovations")
      .update({ current_funds: initialFunds })
      .eq("id", trilovationId);

    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 0,
      p_date: testDate,
    });

    expect(error).toBeNull();

    // Verify funds remained unchanged
    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("current_funds")
      .eq("id", trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(initialFunds);
  });

  it("should handle non-existent trilovation ID", async () => {
    const testDate = "2024-03-26";
    const nonExistentId = "00000000-0000-0000-0000-000000000000";

    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: nonExistentId,
      p_amount: 100,
      p_date: testDate,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain("trilovation not found");
  });

  it("should handle trilovation with no associated TiCoons", async () => {
    const testDate = "2024-03-26";

    // Create a new trilovation without any TiCoon associations using non-ACTIVE status
    // (ACTIVE trilovations require CEOs, but we want to test the "no TiCoons" scenario)
    const { data: orphanedTrilovation } = await supabase
      .from("trilovations")
      .insert({
        name: "Orphaned Trilovation",
        daily_cost: 100,
        current_funds: 50,
        status: "PAUSED", // Use PAUSED status to avoid CEO requirement
      })
      .select()
      .single();

    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: orphanedTrilovation!.id,
      p_amount: 100,
      p_date: testDate,
    });

    expect(error).not.toBeNull();
    expect(error?.message).toContain(
      "No associated TiCoons found for trilovation"
    );

    // Cleanup
    await supabase
      .from("trilovations")
      .delete()
      .eq("id", orphanedTrilovation!.id);
  });

  it("should maintain state consistency over multiple days", async () => {
    // Reset state for this multi-day test - clean all possible transfers
    await supabase
      .from("transfers")
      .delete()
      .eq("trilovation_id", trilovationId);

    // Make sure to reset users' capital
    await supabase
      .from("users")
      .update({ capital: 1000 })
      .in("id", [ticoon1Id, ticoon2Id]);

    await supabase
      .from("cost_records")
      .delete()
      .eq("trilovation_id", trilovationId);

    await supabase
      .from("trilovations")
      .update({ current_funds: 250 })
      .eq("id", trilovationId);

    const dates = ["2024-03-26", "2024-03-27", "2024-03-28"];
    const dailyCost = 100;

    for (const date of dates) {
      const { error } = await supabase.rpc("process_trilovation_cost", {
        p_trilovation_id: trilovationId,
        p_amount: dailyCost,
        p_date: date,
      });

      expect(error).toBeNull();
    }

    // After 3 days of 100 cost each, starting from 250:
    // Day 1: 250 - 100 = 150 (from funds)
    // Day 2: 150 - 100 = 50 (from funds)
    // Day 3: 50 - 100 = shortfall of 50 (distributed to TiCoons)

    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("current_funds")
      .eq("id", trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(0);

    // Verify cost records
    const { data: costRecords } = await supabase
      .from("cost_records")
      .select()
      .eq("trilovation_id", trilovationId)
      .in("deduction_date", dates)
      .order("deduction_date");

    expect(costRecords).toHaveLength(4); // 3 regular deductions + 1 shortfall record

    // First two days should use funds
    expect(costRecords![0].amount).toBe(100); // Day 1: 100 from funds
    expect(costRecords![1].amount).toBe(100); // Day 2: 100 from funds

    // Third day should have two records:
    // - One for the remaining 50 from funds
    // - One for the 50 shortfall split between TiCoons
    expect(costRecords![2].amount).toBe(50); // Day 3: 50 from funds
    expect(costRecords![3].amount).toBe(50); // Day 3: 50 shortfall

    // Verify TiCoons' final capital
    const { data: ticoons } = await supabase
      .from("users")
      .select("id, capital")
      .in("id", [ticoon1Id, ticoon2Id]);

    const ticoon1 = ticoons!.find((t) => t.id === ticoon1Id);
    const ticoon2 = ticoons!.find((t) => t.id === ticoon2Id);

    // Each TiCoon should have contributed 25 (half of the 50 shortfall)
    expect(ticoon1?.capital).toBe(975); // 1000 - 25
    expect(ticoon2?.capital).toBe(975); // 1000 - 25

    // Verify transfer records
    const { data: transfers } = await supabase
      .from("transfers")
      .select()
      .eq("trilovation_id", trilovationId);

    expect(transfers).toHaveLength(2); // One transfer per TiCoon for the shortfall

    // Match transfers directly to TiCoons by ID, don't rely on sorting order
    const ticoon1Transfer = transfers!.find((t) => t.user_id === ticoon1Id);
    const ticoon2Transfer = transfers!.find((t) => t.user_id === ticoon2Id);

    // Verify first TiCoon's transfer
    expect(ticoon1Transfer).not.toBeUndefined();
    expect(ticoon1Transfer!.amount).toBe(25);

    // Verify second TiCoon's transfer
    expect(ticoon2Transfer).not.toBeUndefined();
    expect(ticoon2Transfer!.amount).toBe(25);
  });

  it("should handle exact boundary condition", async () => {
    // Reset state for this test
    await supabase
      .from("cost_records")
      .delete()
      .eq("trilovation_id", trilovationId);
    await supabase
      .from("trilovations")
      .update({ current_funds: 100 })
      .eq("id", trilovationId);
    await supabase
      .from("users")
      .update({ capital: 1000 })
      .in("id", [ticoon1Id, ticoon2Id]);

    const testDate = "2024-03-29";

    const { error } = await supabase.rpc("process_trilovation_cost", {
      p_trilovation_id: trilovationId,
      p_amount: 100,
      p_date: testDate,
    });

    expect(error).toBeNull();

    const { data: trilovation } = await supabase
      .from("trilovations")
      .select("current_funds")
      .eq("id", trilovationId)
      .single();

    expect(trilovation?.current_funds).toBe(0);

    // Verify single cost record
    const { data: costRecords } = await supabase
      .from("cost_records")
      .select()
      .eq("trilovation_id", trilovationId)
      .eq("deduction_date", testDate);

    expect(costRecords).toHaveLength(1);
    expect(costRecords![0].amount).toBe(100);
  });

  it("should handle equal distribution of costs", async () => {
    // Create a separate trilovation and ticoons for this test
    const { data: equalDistributionTrilovation, error: trilovationError } =
      await supabase
        .from("trilovations")
        .insert({
          name: "Equal Distribution Test Trilovation",
          daily_cost: 100,
          current_funds: 50,
          status: "PAUSED", // Use PAUSED status to avoid CEO requirement
        })
        .select()
        .single();

    if (trilovationError) throw trilovationError;
    if (!equalDistributionTrilovation)
      throw new Error("Failed to create test trilovation");

    const { data: testTicoon3, error: ticoonError } = await supabase
      .from("users")
      .insert({
        email: "test_ticoon3_equal_dist@test.com",
        role: "ticoon",
        capital: 1000,
        full_name: "Test TiCoon 3",
      })
      .select()
      .single();

    if (ticoonError) {
      // Clean up the trilovation if ticoon creation fails
      await supabase
        .from("trilovations")
        .delete()
        .eq("id", equalDistributionTrilovation.id);
      throw ticoonError;
    }
    if (!testTicoon3) {
      await supabase
        .from("trilovations")
        .delete()
        .eq("id", equalDistributionTrilovation.id);
      throw new Error("Failed to create test ticoon");
    }

    try {
      // Set up equal distribution structure
      const { error: relationshipError } = await supabase
        .from("ticoon_trilovations")
        .insert([
          {
            ticoon_id: testTicoon3.id,
            trilovation_id: equalDistributionTrilovation.id,
          },
          {
            ticoon_id: ticoon1Id,
            trilovation_id: equalDistributionTrilovation.id,
          },
        ]);

      if (relationshipError) throw relationshipError;

      const testDate = "2024-03-29"; // Friday

      // Verify initial state
      const { data: initialState } = await supabase
        .from("trilovations")
        .select("current_funds")
        .eq("id", equalDistributionTrilovation.id)
        .single();
      expect(initialState?.current_funds).toBe(50);

      const { error } = await supabase.rpc("process_trilovation_cost", {
        p_trilovation_id: equalDistributionTrilovation.id,
        p_amount: 100,
        p_date: testDate,
      });

      expect(error).toBeNull();

      // Verify cost records were created
      const { data: costRecords } = await supabase
        .from("cost_records")
        .select()
        .eq("trilovation_id", equalDistributionTrilovation.id)
        .eq("deduction_date", testDate);

      console.log("Cost records:", costRecords);

      // Verify final trilovation state
      const { data: finalState } = await supabase
        .from("trilovations")
        .select("current_funds")
        .eq("id", equalDistributionTrilovation.id)
        .single();

      console.log("Final trilovation funds:", finalState?.current_funds);

      // Check capitals
      const { data: ticoons } = await supabase
        .from("users")
        .select("id, capital")
        .in("id", [testTicoon3.id, ticoon1Id]);

      const ticoon3 = ticoons!.find((t) => t.id === testTicoon3.id);
      const ticoon1 = ticoons!.find((t) => t.id === ticoon1Id);

      console.log("TiCoon3 capital:", ticoon3?.capital);
      console.log("TiCoon1 capital:", ticoon1?.capital);

      // Shortfall was 50, split equally between two TiCoons
      expect(ticoon3?.capital).toBe(975); // 1000 - (50/2)
      expect(ticoon1?.capital).toBe(975); // 1000 - (50/2)
    } finally {
      // Cleanup - ensure this runs even if test fails
      await supabase
        .from("transfers")
        .delete()
        .eq("trilovation_id", equalDistributionTrilovation.id);
      await supabase
        .from("transfers")
        .delete()
        .in("user_id", [testTicoon3.id, ticoon1Id]);
      await supabase
        .from("cost_records")
        .delete()
        .eq("trilovation_id", equalDistributionTrilovation.id);
      await supabase
        .from("ticoon_trilovations")
        .delete()
        .eq("trilovation_id", equalDistributionTrilovation.id);
      await supabase
        .from("trilovations")
        .delete()
        .eq("id", equalDistributionTrilovation.id);
      await supabase.from("users").delete().eq("id", testTicoon3.id);
    }
  });

  it("should handle trilovation with zero initial funds", async () => {
    // Create a separate trilovation for this test
    const { data: zeroFundsTrilovation, error: trilovationError } =
      await supabase
        .from("trilovations")
        .insert({
          name: "Zero Initial Funds Trilovation",
          daily_cost: 100,
          current_funds: 0,
          status: "PAUSED", // Use PAUSED status to avoid CEO requirement
        })
        .select()
        .single();

    if (trilovationError) throw trilovationError;
    if (!zeroFundsTrilovation)
      throw new Error("Failed to create test trilovation");

    try {
      // Reset TiCoons' capital to initial state
      await supabase
        .from("users")
        .update({ capital: 1000 })
        .in("id", [ticoon1Id, ticoon2Id]);

      // Set up equal distribution structure
      const { error: relationshipError } = await supabase
        .from("ticoon_trilovations")
        .insert([
          {
            ticoon_id: ticoon1Id,
            trilovation_id: zeroFundsTrilovation.id,
          },
          {
            ticoon_id: ticoon2Id,
            trilovation_id: zeroFundsTrilovation.id,
          },
        ]);

      if (relationshipError) throw relationshipError;

      const testDate = "2024-03-29";
      const dailyCost = 100;

      // Process the daily cost
      const { error } = await supabase.rpc("process_trilovation_cost", {
        p_trilovation_id: zeroFundsTrilovation.id,
        p_amount: dailyCost,
        p_date: testDate,
      });

      expect(error).toBeNull();

      // Verify trilovation funds remained at zero
      const { data: trilovation } = await supabase
        .from("trilovations")
        .select("current_funds")
        .eq("id", zeroFundsTrilovation.id)
        .single();

      expect(trilovation?.current_funds).toBe(0);

      // Verify TiCoons' capital was reduced equally
      const { data: ticoons } = await supabase
        .from("users")
        .select("id, capital")
        .in("id", [ticoon1Id, ticoon2Id]);

      const ticoon1 = ticoons!.find((t) => t.id === ticoon1Id);
      const ticoon2 = ticoons!.find((t) => t.id === ticoon2Id);

      // Full cost of 100 should be split equally
      expect(ticoon1?.capital).toBe(950); // 1000 - (100 * 0.5)
      expect(ticoon2?.capital).toBe(950); // 1000 - (100 * 0.5)

      // Verify cost record was created
      const { data: costRecords } = await supabase
        .from("cost_records")
        .select()
        .eq("trilovation_id", zeroFundsTrilovation.id)
        .eq("deduction_date", testDate);

      expect(costRecords).toHaveLength(1);
      expect(costRecords![0].amount).toBe(dailyCost);

      // Verify transfer records were created
      const { data: transfers } = await supabase
        .from("transfers")
        .select()
        .eq("trilovation_id", zeroFundsTrilovation.id);

      expect(transfers).toHaveLength(2); // One transfer per TiCoon

      // Match transfers directly to TiCoons by ID
      const ticoon1Transfer = transfers!.find((t) => t.user_id === ticoon1Id);
      const ticoon2Transfer = transfers!.find((t) => t.user_id === ticoon2Id);

      // Verify first TiCoon's transfer
      expect(ticoon1Transfer).not.toBeUndefined();
      expect(ticoon1Transfer!.amount).toBe(50);

      // Verify second TiCoon's transfer
      expect(ticoon2Transfer).not.toBeUndefined();
      expect(ticoon2Transfer!.amount).toBe(50);
    } finally {
      // Clean up the test data
      await supabase
        .from("transfers")
        .delete()
        .eq("trilovation_id", zeroFundsTrilovation.id);
      await supabase
        .from("cost_records")
        .delete()
        .eq("trilovation_id", zeroFundsTrilovation.id);
      await supabase
        .from("ticoon_trilovations")
        .delete()
        .eq("trilovation_id", zeroFundsTrilovation.id);
      await supabase
        .from("trilovations")
        .delete()
        .eq("id", zeroFundsTrilovation.id);
    }
  });
});
