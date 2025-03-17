import { test, expect } from "@playwright/test";
import { loginAsTicoon, loginAsInvestor } from "./utils";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { PostgrestError } from "@supabase/postgrest-js";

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

    // Create a test trilovation
    const { data, error: trilovationError } = await baseClient
      .from("trilovations")
      .insert({
        name: "Test Trilovation",
        description: "Test Description",
        daily_cost: 100,
      } satisfies Partial<
        Database["public"]["Tables"]["trilovations"]["Insert"]
      >)
      .select()
      .single();

    if (trilovationError || !data) {
      throw new Error("Failed to create trilovation");
    }
    trilovation = data;

    // Create ticoon-trilovation relationship
    const { error: relationError } = await baseClient
      .from("ticoon_trilovations")
      .insert({
        ticoon_id: testUser.id,
        trilovation_id: trilovation.id,
      } satisfies Database["public"]["Tables"]["ticoon_trilovations"]["Insert"])
      .select();

    if (relationError) {
      throw new Error("Failed to create ticoon-trilovation relationship");
    }
  });

  test.afterEach(async () => {
    // Clean up in reverse order of creation
    await baseClient
      .from("ticoon_trilovations")
      .delete()
      .eq("trilovation_id", trilovation.id);

    await baseClient.from("trilovations").delete().eq("id", trilovation.id);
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
    await page.keyboard.press("Escape");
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
