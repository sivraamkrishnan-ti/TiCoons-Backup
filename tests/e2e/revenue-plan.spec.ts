import { test, expect } from "@playwright/test";
import { loginAsTicoon, loginAsInvestor } from "./utils";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { PostgrestError } from "@supabase/postgrest-js";

// Configure this test file to run with reduced parallelism
test.describe.configure({ mode: "serial" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

const baseClient = createClient<Database>(supabaseUrl, supabaseServiceKey);

test.describe("Revenue Plan", () => {
  let testUser: Awaited<ReturnType<typeof loginAsTicoon>>;
  let trilovation: Database["public"]["Tables"]["trilovations"]["Row"];

  test.beforeEach(async ({ page }) => {
    // Create a test user
    testUser = await loginAsTicoon(page);

    // Create a test trilovation with CEO using the proper function
    const { data: trilovationId, error: trilovationError } =
      await baseClient.rpc("create_trilovation_with_ceo", {
        p_name: "Test Trilovation",
        p_description: "Test Description",
        p_status: "ACTIVE",
        p_ceo_user_id: testUser.id,
        p_daily_cost: 100,
        p_current_funds: 0,
      });

    if (trilovationError || !trilovationId) {
      throw new Error("Failed to create trilovation");
    }

    // Fetch the created trilovation to get the full record
    const { data: trilovationData, error: fetchError } = await baseClient
      .from("trilovations")
      .select("*")
      .eq("id", trilovationId)
      .single();

    if (fetchError || !trilovationData) {
      throw new Error("Failed to fetch created trilovation");
    }

    trilovation = trilovationData;
  });

  test.afterEach(async () => {
    // Clean up in reverse order of creation
    // Only clean up if trilovation was successfully created
    if (trilovation?.id) {
      // First remove any investments that might reference this trilovation
      await baseClient
        .from("investments")
        .delete()
        .eq("trilovation_id", trilovation.id);

      await baseClient
        .from("ticoon_trilovations")
        .delete()
        .eq("trilovation_id", trilovation.id);

      await baseClient.from("trilovations").delete().eq("id", trilovation.id);
    }
  });

  test("TiCoon can view and edit revenue plan", async ({ page }) => {
    // Navigate to the home page
    await page.goto("/");

    // Wait for welcome message and graph to load
    await expect(page.getByText(`Welcome, ${testUser.username}`)).toBeVisible();
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Find our specific trilovation node and click its Revenue Plan button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Revenue Plan button
    await trilovationNode.getByText("Revenue Plan").click();

    // Initially there should be no revenue plan
    await expect(page.getByText("No revenue plan defined yet.")).toBeVisible();

    // Click edit button
    await page.getByTestId("revenue-plan-edit-button").click();

    // Enter a revenue plan
    const testPlan =
      "Our revenue plan includes:\n1. Direct sales\n2. Subscription model\n3. Partner revenue share";
    await page.getByTestId("revenue-plan-input").fill(testPlan);

    // Save the plan
    await page.getByTestId("revenue-plan-save-button").click();

    // Verify success message - using a more specific selector to avoid ambiguity
    await expect(
      page.locator("div.text-sm.opacity-90", {
        hasText: "Revenue plan updated successfully",
      })
    ).toBeVisible();

    // Close and reopen to verify persistence
    // Wait for the dialog to fully close (it has a 200ms animation)
    await expect(page.locator('[role="dialog"]')).toBeHidden();

    await trilovationNode.getByText("Revenue Plan").click();

    // Verify the plan is still there
    await expect(page.getByText(testPlan)).toBeVisible();
  });

  test("Investor cannot edit revenue plan", async ({ page }) => {
    // First, log out the current user
    await page.getByRole("button", { name: "Logout" }).click();

    // Wait for redirect to login page
    await page.waitForURL("**/login");

    // Create an investor user
    const investor = await loginAsInvestor(page);

    // Create an investment for this investor
    const { data: investment, error: investmentError } = await baseClient
      .from("investments")
      .insert({
        investor_id: investor.id,
        trilovation_id: trilovation.id,
        amount: 1000,
      } satisfies Database["public"]["Tables"]["investments"]["Insert"])
      .select()
      .single();

    if (investmentError) {
      const errorDetails = {
        message: investmentError.message,
        details:
          investmentError instanceof PostgrestError
            ? investmentError.details
            : "unknown",
        code:
          investmentError instanceof PostgrestError
            ? investmentError.code
            : "unknown",
        hint:
          investmentError instanceof PostgrestError
            ? investmentError.hint
            : "unknown",
      };
      throw new Error(
        `Failed to create investment:\n${JSON.stringify(errorDetails, null, 2)}`
      );
    }

    if (!investment) {
      throw new Error("Investment was created but no data was returned");
    }

    // Navigate to the home page
    await page.goto("/");

    // Wait for welcome message and graph to load
    await expect(page.getByText(`Welcome, ${investor.username}`)).toBeVisible();
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Find our specific trilovation node and click its Revenue Plan button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Revenue Plan button
    await trilovationNode.getByText("Revenue Plan").click();

    // Edit button should be disabled and show a lock icon
    const editButton = page.getByTestId("revenue-plan-edit-button");
    await expect(editButton).toBeDisabled();
    await expect(editButton.locator("svg")).toBeVisible();
  });
});
