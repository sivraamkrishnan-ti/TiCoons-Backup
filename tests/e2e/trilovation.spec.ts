import { test, expect } from "@playwright/test";
import { loginAsTicoon } from "./utils";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

const baseClient = createClient<Database>(supabaseUrl, supabaseServiceKey);

test.describe("Trilovation Management", () => {
  let testUser: Awaited<ReturnType<typeof loginAsTicoon>>;

  test.beforeEach(async ({ page }) => {
    // Create a test user
    testUser = await loginAsTicoon(page);

    // Clean up any existing test trilovations to ensure clean state
    await baseClient
      .from("trilovations")
      .delete()
      .ilike("name", "%Test Trilovation%");
  });

  test.afterEach(async () => {
    // Clean up any trilovations created during the test
    await baseClient
      .from("trilovations")
      .delete()
      .ilike("name", "%Test Trilovation%");
  });

  test("requires name to create trilovation", async ({ page }) => {
    // Click the add button
    await page.getByTestId("floating-action-button").click();

    // Verify the submit button is disabled without a name
    await expect(page.getByTestId("trilovation-submit-button")).toBeDisabled();
    await expect(page.getByText("Create New Trilovation")).toBeVisible();
  });

  test("can cancel trilovation creation", async ({ page }) => {
    // Click the add button
    await page.getByTestId("floating-action-button").click();

    // Fill in some data
    await page.getByTestId("trilovation-name-input").fill("Test Trilovation");

    // Click cancel
    await page.getByTestId("trilovation-cancel-button").click();

    // Verify the modal is closed
    await expect(page.getByText("Create New Trilovation")).not.toBeVisible();

    // Verify no trilovation was created
    const trilovationNode = page.locator('[data-testid^="trilovation-"]', {
      has: page.locator("h3", { hasText: "Test Trilovation" }),
    });
    await expect(trilovationNode).not.toBeVisible();
  });
});
