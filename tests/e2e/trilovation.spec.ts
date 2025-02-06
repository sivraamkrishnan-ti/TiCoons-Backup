import { test, expect } from "@playwright/test";
import { loginAsTicoon } from "./utils";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

test.describe("Trilovation Management", () => {
  
  test("requires name to create trilovation", async ({ page }) => {
    await loginAsTicoon(page);

    // Click the add button
    await page.getByTestId("floating-action-button").click();

    // Verify the submit button is disabled without a name
    await expect(page.getByTestId("trilovation-submit-button")).toBeDisabled();
    await expect(page.getByText("Create New Trilovation")).toBeVisible();
  });

  test("can cancel trilovation creation", async ({ page }) => {
    await loginAsTicoon(page);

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
      has: page.locator('h3', { hasText: "Test Trilovation" })
    });
    await expect(trilovationNode).not.toBeVisible();
  });
}); 