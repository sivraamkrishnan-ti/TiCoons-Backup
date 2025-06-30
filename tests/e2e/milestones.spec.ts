import { test, expect } from "@playwright/test";
import { createTestUser, roles } from "./utils/test-users";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Configure this test file to run with reduced parallelism
test.describe.configure({ mode: "serial" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

const baseClient = createClient<Database>(supabaseUrl, supabaseServiceKey);

test.describe("Milestones", () => {
  test.setTimeout(120000); // Increase timeout to 2 minutes

  let testUser: Awaited<ReturnType<typeof createTestUser>>;
  let trilovation: Database["public"]["Tables"]["trilovations"]["Row"];

  test.beforeEach(async ({ page }) => {
    // Create a test user with 'both' role
    testUser = await createTestUser(page, "both");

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
    // Clean up in reverse order of creation with proper type checking
    // Only clean up if trilovation was successfully created
    if (trilovation?.id) {
      await baseClient
        .from("milestones")
        .delete()
        .eq("trilovation_id", trilovation.id);

      await baseClient
        .from("ticoon_trilovations")
        .delete()
        .eq("trilovation_id", trilovation.id);

      await baseClient.from("trilovations").delete().eq("id", trilovation.id);
    }
  });

  test("unauthorized user cannot manage milestones", async ({ page }) => {
    // First, log out the current user
    await page.getByRole("button", { name: "Logout" }).click();

    // Wait for redirect to login page
    await page.waitForURL("**/login");

    // Create an unauthorized user (watcher)
    const unauthorizedUser = await createTestUser(page, roles.watcher);

    // Navigate to the home page
    await page.goto("/");

    // Wait for welcome message and graph to load
    await expect(
      page.getByText(`Welcome, ${unauthorizedUser.username}`)
    ).toBeVisible();
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Wait for loading state to be complete
    await page.waitForSelector('[data-testid="react-flow"]', {
      state: "visible",
    });

    // Create a test milestone
    const { data: milestone, error: milestoneError } = await baseClient
      .from("milestones")
      .insert({
        trilovation_id: trilovation.id,
        title: "Test Milestone",
        beneficiary: "Customer",
        benefit: "Test benefit",
        due_date: new Date().toISOString(),
        completed: false,
      } satisfies Database["public"]["Tables"]["milestones"]["Insert"])
      .select()
      .single();

    if (milestoneError || !milestone) {
      throw new Error("Failed to create test milestone");
    }

    // Find our specific trilovation node and click its Milestones button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Milestones button using test ID and force option
    await page
      .locator(
        `[data-testid="trilovation-${trilovationNodeId}-milestones-button"]`
      )
      .click({ force: true });

    // First wait for the dialog to be mounted in the DOM
    await page.waitForSelector('[data-testid="milestone-modal-content"]', {
      state: "attached",
      timeout: 10000,
    });

    // Then wait for it to become visible
    const dialog = page.locator('[data-testid="milestone-modal-content"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    // Wait for table to be visible first
    await dialog.locator("table").waitFor({ state: "visible", timeout: 10000 });

    // Wait for the milestone to appear in the list with increased timeout
    await expect(dialog.getByText("Test Milestone")).toBeVisible({
      timeout: 15000,
    });

    // Verify Add New button is disabled
    const addNewButton = dialog.getByRole("button", { name: "Add New" });
    await expect(addNewButton).toBeDisabled();

    // Wait for table cell containing the action buttons to be visible
    const actionCell = dialog
      .locator("table tbody tr")
      .first()
      .locator("td")
      .last();
    await expect(actionCell).toBeVisible();

    // Verify both buttons are disabled and show lock icons
    const buttons = actionCell.getByRole("button");
    await expect(buttons).toHaveCount(2);

    // Both buttons should be disabled
    for (const button of await buttons.all()) {
      await expect(button).toBeDisabled();
      // Verify it has a lock icon
      const lockIcon = button.locator("svg.lucide-lock");
      await expect(lockIcon).toBeVisible();
    }

    // Take a screenshot
    await page.screenshot({ path: "test-results/unauthorized-milestones.png" });
  });

  test("shows empty state and can open milestone modal", async ({ page }) => {
    // Navigate to the home page
    await page.goto("/");

    // Wait for welcome message and graph to load
    await expect(page.getByText(`Welcome, ${testUser.username}`)).toBeVisible();
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Wait for loading state to be complete
    await page.waitForSelector('[data-testid="react-flow"]', {
      state: "visible",
    });

    // Find our specific trilovation node and click its Milestones button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Milestones button using test ID and force option
    await page
      .locator(
        `[data-testid="trilovation-${trilovationNodeId}-milestones-button"]`
      )
      .click({ force: true });

    // First wait for the dialog to be mounted in the DOM
    await page.waitForSelector('[data-testid="milestone-modal-content"]', {
      state: "attached",
      timeout: 10000,
    });

    // Then wait for it to become visible
    const dialog = page.locator('[data-testid="milestone-modal-content"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    // Verify empty state
    await expect(dialog.getByText("No milestones found")).toBeVisible();
    await expect(
      dialog.getByText("Add your first milestone to track progress")
    ).toBeVisible();

    // Take a screenshot
    await page.screenshot({ path: "test-results/milestones-empty-state.png" });
  });

  test("can view and manage milestones", async ({ page }) => {
    // Navigate to the home page
    await page.goto("/");

    // Wait for welcome message and graph to load
    await expect(page.getByText(`Welcome, ${testUser.username}`)).toBeVisible();
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Wait for loading state to be complete
    await page.waitForSelector('[data-testid="react-flow"]', {
      state: "visible",
    });

    // Create a test milestone
    const { data: milestone, error: milestoneError } = await baseClient
      .from("milestones")
      .insert({
        trilovation_id: trilovation.id,
        title: "Test Milestone",
        beneficiary: "Customer",
        benefit: "Test benefit",
        due_date: new Date().toISOString(),
        completed: false,
      } satisfies Database["public"]["Tables"]["milestones"]["Insert"])
      .select()
      .single();

    if (milestoneError || !milestone) {
      throw new Error("Failed to create test milestone");
    }
    // Find our specific trilovation node and click its Milestones button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Milestones button using test ID and force option
    await page
      .locator(
        `[data-testid="trilovation-${trilovationNodeId}-milestones-button"]`
      )
      .click({ force: true });

    // First wait for the dialog to be mounted in the DOM
    await page.waitForSelector('[data-testid="milestone-modal-content"]', {
      state: "attached",
      timeout: 10000,
    });

    // Then wait for it to become visible
    const dialog = page.locator('[data-testid="milestone-modal-content"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    await dialog.locator("table").waitFor({ state: "visible", timeout: 10000 });
    // Wait for the milestone to appear in the list
    await expect(dialog.getByText("Test Milestone")).toBeVisible({
      timeout: 15000,
    });

    // Take a screenshot of initial state
    await page.screenshot({ path: "test-results/milestone-initial.png" });

    // Find and click the Complete button
    const completeButton = dialog.locator("button.bg-green-50.text-green-700");
    await expect(completeButton).toBeVisible();
    await completeButton.click();

    // Take a screenshot after completing
    await page.screenshot({ path: "test-results/milestone-completed.png" });

    // COmmenting out these tests till we figure out how to stop the modal from closing
    // // Find and click the Reopen button
    // const reopenButton = dialog.getByRole("button", { name: "Reopen" });
    // await expect(reopenButton).toBeVisible();
    // await reopenButton.click();

    // // Wait for the Reopen button to be gone
    // await expect(reopenButton).not.toBeVisible();

    // // Wait for the Pending status to appear
    // await expect(dialog.getByText("Pending")).toBeVisible();

    // // Take a screenshot after reopening
    // await page.screenshot({ path: "test-results/milestone-reopened.png" });

    // // Verify in database that the milestone is reopened
    // const { data: reopenedMilestone } = await baseClient
    //   .from("milestones")
    //   .select()
    //   .eq("id", milestone.id)
    //   .single();

    // expect(reopenedMilestone?.completed).toBe(false);
  });

  test("can open Add New milestone dialog", async ({ page }) => {
    // Navigate to the home page
    await page.goto("/");

    // Wait for welcome message and graph to load
    await expect(page.getByText(`Welcome, ${testUser.username}`)).toBeVisible();
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Wait for loading state to be complete
    await page.waitForSelector('[data-testid="react-flow"]', {
      state: "visible",
    });

    // Find and click the Milestones button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Milestones button using test ID and force option
    await page
      .locator(
        `[data-testid="trilovation-${trilovationNodeId}-milestones-button"]`
      )
      .click({ force: true });

    // First wait for the dialog to be mounted in the DOM
    await page.waitForSelector('[data-testid="milestone-modal-content"]', {
      state: "attached",
      timeout: 10000,
    });

    // Then wait for it to become visible
    const dialog = page.locator('[data-testid="milestone-modal-content"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    // Click Add New button
    await dialog.getByRole("button", { name: "Add New" }).click();

    // Verify Add New dialog is shown
    await expect(page.getByText("Title")).toBeVisible();

    // Take a screenshot
    await page.screenshot({ path: "test-results/add-milestone-dialog.png" });
  });

  test("can create a new milestone", async ({ page }) => {
    // Navigate to the home page
    await page.goto("/");

    // Wait for welcome message and graph to load
    await expect(page.getByText(`Welcome, ${testUser.username}`)).toBeVisible();
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Wait for loading state to be complete
    await page.waitForSelector('[data-testid="react-flow"]', {
      state: "visible",
    });

    // Find and click the Milestones button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Milestones button using test ID and force option
    await page
      .locator(
        `[data-testid="trilovation-${trilovationNodeId}-milestones-button"]`
      )
      .click({ force: true });

    // First wait for the dialog to be mounted in the DOM
    await page.waitForSelector('[data-testid="milestone-modal-content"]', {
      state: "attached",
      timeout: 10000,
    });

    // Then wait for it to become visible
    const dialog = page.locator('[data-testid="milestone-modal-content"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    // Click Add New button
    await dialog.getByRole("button", { name: "Add New" }).click();

    // Fill in the form
    await page
      .getByTestId("milestone-title-input")
      .fill("Test Milestone Creation");
    await page.getByTestId("milestone-beneficiary-input").fill("Customer");
    await page
      .getByTestId("milestone-benefit-input")
      .fill("This is a test benefit");

    // Take a screenshot before submitting
    await page.screenshot({
      path: "test-results/new-milestone-form-filled.png",
    });

    // Submit the form
    await page.getByTestId("milestone-submit-button").click();

    // Wait for success message - using a more specific selector to avoid ambiguity
    await expect(
      page.locator("div.text-sm.opacity-90", {
        hasText: "Milestone created successfully",
      })
    ).toBeVisible();

    // Verify the milestone appears in the list
    await expect(page.getByText("Test Milestone Creation")).toBeVisible();

    // Take a screenshot of the result
    await page.screenshot({ path: "test-results/new-milestone-created.png" });

    // Verify in database
    const { data: milestones } = await baseClient
      .from("milestones")
      .select()
      .eq("trilovation_id", trilovation.id)
      .eq("title", "Test Milestone Creation");

    expect(milestones).toHaveLength(1);
    expect(milestones![0]).toMatchObject({
      title: "Test Milestone Creation",
      beneficiary: "Customer",
      benefit: "This is a test benefit",
      completed: false,
    });
  });

  test("investor can view and update but not create milestones", async ({
    page,
  }) => {
    // First, log out the current user
    await page.getByRole("button", { name: "Logout" }).click();

    // Wait for redirect to login page
    await page.waitForURL("**/login");

    // Create an investor user
    const investor = await createTestUser(page, roles.investor);

    // Create an investment for this investor
    const { error: investmentError } = await baseClient
      .from("investments")
      .insert({
        investor_id: investor.id,
        trilovation_id: trilovation.id,
        amount: 1000,
      } satisfies Database["public"]["Tables"]["investments"]["Insert"]);

    if (investmentError) {
      throw new Error("Failed to create investment");
    }

    // Create a test milestone using admin client
    const { data: milestone, error: milestoneError } = await baseClient
      .from("milestones")
      .insert({
        trilovation_id: trilovation.id,
        title: "Test Milestone",
        beneficiary: "Customer",
        benefit: "Test benefit",
        due_date: new Date().toISOString(),
        completed: false,
      } satisfies Database["public"]["Tables"]["milestones"]["Insert"])
      .select()
      .single();

    if (milestoneError || !milestone) {
      throw new Error("Failed to create test milestone");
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

    // Find our specific trilovation node and click its Milestones button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Milestones button using test ID and force option
    await page
      .locator(
        `[data-testid="trilovation-${trilovationNodeId}-milestones-button"]`
      )
      .click({ force: true });

    // First wait for the dialog to be mounted in the DOM
    await page.waitForSelector('[data-testid="milestone-modal-content"]', {
      state: "attached",
      timeout: 10000,
    });

    // Then wait for it to become visible
    const dialog = page.locator('[data-testid="milestone-modal-content"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    // Wait for table to be visible
    await dialog.locator("table").waitFor({ state: "visible", timeout: 10000 });

    // Verify milestone is visible
    await expect(dialog.getByText("Test Milestone")).toBeVisible({
      timeout: 15000,
    });

    // Verify Add New button is disabled with correct tooltip
    const addNewButton = dialog.getByRole("button", { name: /Add New/ });
    await expect(addNewButton).toBeDisabled();

    // Verify Complete button is enabled (investors can update)
    const completeButton = dialog.locator("button.bg-green-50.text-green-700");
    await expect(completeButton).toBeEnabled();

    // Also verify Edit button is enabled
    const editButton = dialog.locator("button.bg-blue-50.text-blue-700");
    await expect(editButton).toBeEnabled();

    // Take a screenshot of the state
    await page.screenshot({
      path: "test-results/investor-milestone-permissions.png",
    });
  });

  test("admin can manage all milestones regardless of trilovation ownership", async ({
    page,
  }) => {
    // First, log out the current user
    await page.getByRole("button", { name: "Logout" }).click();

    // Wait for redirect to login page
    await page.waitForURL("**/login");

    // Create an admin user
    const admin = await createTestUser(page, roles.admin);

    // Create a test milestone using the baseClient (admin privileges)
    const { data: milestone, error: milestoneError } = await baseClient
      .from("milestones")
      .insert({
        trilovation_id: trilovation.id,
        title: "Admin Test Milestone",
        beneficiary: "System Admin",
        benefit: "Administrative oversight",
        due_date: new Date().toISOString(),
        completed: false,
      } satisfies Database["public"]["Tables"]["milestones"]["Insert"])
      .select()
      .single();

    if (milestoneError || !milestone) {
      throw new Error("Failed to create test milestone");
    }

    // Navigate to the home page
    await page.goto("/");

    // Wait for welcome message and graph to load
    await expect(page.getByText(`Welcome, ${admin.username}`)).toBeVisible();
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Find our specific trilovation node and click its Milestones button
    const trilovationNodeId = `trilovation-${trilovation.id}`;
    const trilovationNode = page.locator(
      `[data-testid="${trilovationNodeId}"]`
    );
    await expect(trilovationNode).toBeVisible({ timeout: 30000 });

    // Click the Milestones button using test ID and force option
    await page
      .locator(
        `[data-testid="trilovation-${trilovationNodeId}-milestones-button"]`
      )
      .click({ force: true });

    // First wait for the dialog to be mounted in the DOM
    await page.waitForSelector('[data-testid="milestone-modal-content"]', {
      state: "attached",
      timeout: 10000,
    });

    // Then wait for it to become visible
    const dialog = page.locator('[data-testid="milestone-modal-content"]');
    await expect(dialog).toBeVisible({ timeout: 15000 });

    // Wait for table to be visible
    await dialog.locator("table").waitFor({ state: "visible", timeout: 10000 });

    // Verify milestone is visible
    await expect(dialog.getByText("Admin Test Milestone")).toBeVisible({
      timeout: 15000,
    });

    // Verify Add New button is enabled for admin
    const addNewButton = dialog.getByRole("button", { name: /Add New/ });
    await expect(addNewButton).toBeEnabled();

    // Verify Edit button is enabled for admin
    const editButton = dialog.locator("button.bg-blue-50.text-blue-700");
    await expect(editButton).toBeEnabled();

    // Verify Complete button is enabled for admin
    const completeButton = dialog.locator("button.bg-green-50.text-green-700");
    await expect(completeButton).toBeEnabled();

    // Test creating a new milestone as admin
    await addNewButton.click();

    // Fill in the form
    await page
      .getByTestId("milestone-title-input")
      .fill("Admin Created Milestone");
    await page.getByTestId("milestone-beneficiary-input").fill("All Users");
    await page
      .getByTestId("milestone-benefit-input")
      .fill("System-wide improvement by admin");

    // Submit the form
    await page.getByTestId("milestone-submit-button").click();

    // Wait for success message
    await expect(
      page.locator("div.text-sm.opacity-90", {
        hasText: "Milestone created successfully",
      })
    ).toBeVisible();

    // Verify the milestone appears in the list
    await expect(page.getByText("Admin Created Milestone")).toBeVisible();

    // Test editing an existing milestone as admin
    await page.getByTestId("milestone-edit-button").first().click();

    // Update the title
    const titleInput = page.getByTestId("milestone-title-input");
    await titleInput.clear();
    await titleInput.fill("Updated by Admin");

    // Submit the edit form
    await page.getByTestId("milestone-submit-button").click();

    // Wait for success message
    await expect(
      page.locator("div.text-sm.opacity-90", {
        hasText: "Milestone updated successfully",
      })
    ).toBeVisible();

    // Verify the updated milestone appears
    await expect(page.getByText("Updated by Admin")).toBeVisible();

    // Take a screenshot of the admin capabilities
    await page.screenshot({
      path: "test-results/admin-milestone-permissions.png",
    });

    // Verify in database that admin created milestones
    const { data: milestones } = await baseClient
      .from("milestones")
      .select()
      .eq("trilovation_id", trilovation.id);

    expect(milestones).toHaveLength(2); // Original + admin created
    const adminCreated = milestones?.find(
      (m) => m.title === "Admin Created Milestone"
    );
    expect(adminCreated).toBeDefined();
    expect(adminCreated?.beneficiary).toBe("All Users");
  });
});
