import { test, expect } from "@playwright/test";
import { createTestUser } from "./utils/test-users";

test.describe("Authentication", () => {
  test("can sign up a new user", async ({ page }) => {
    const testUser = await createTestUser(page);

    // Verify we're logged in by checking the header elements
    await expect(page.getByText(`Welcome, ${testUser.username}`)).toBeVisible();
  });

  test("can sign up a new ticoon user", async ({ page }) => {
    const testUser = await createTestUser(page, "ticoon");

    // Verify we're logged in by checking the header elements
    await expect(page.getByText(`Welcome, ${testUser.username}`)).toBeVisible();

    // Wait for ReactFlow to be ready
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Wait for loading state to be complete
    await page.waitForSelector('[data-testid="react-flow"]', {
      state: "visible",
    });

    // Log the current state for debugging
    console.log("Test user created:", testUser);

    // Wait longer for initial data load and graph initialization
    await page.waitForTimeout(5000);

    // Look for the node with correct ID
    const ticoonNodeId = `ticoon-${testUser.id}`;
    console.log("Looking for Ticoon node with ID:", ticoonNodeId);

    // Get all nodes for debugging
    const allNodes = await page.locator('[data-testid^="ticoon-"]').all();
    console.log(
      "Found nodes:",
      await Promise.all(allNodes.map((n) => n.getAttribute("data-testid")))
    );

    // Look for the specific node
    const ticoonNode = page.locator(`[data-testid="${ticoonNodeId}"]`);

    // Wait longer for the node to be visible since graph initialization might take time
    await expect(ticoonNode).toBeVisible({ timeout: 15000 });

    // Take a screenshot for debugging
    await page.screenshot({
      path: "test-results/graph-state.png",
      fullPage: true,
    });

    // Verify the node has the correct Ticoon styling
    await expect(ticoonNode).toHaveClass(/bg-\[hsl\(227,49%,97%\)\]/);
    await expect(ticoonNode).toHaveClass(/border-\[#1b264f\]\/10/);

    // Verify the node label shows the user's name
    await expect(ticoonNode.getByText(testUser.username)).toBeVisible();
  });

  test("can sign up a new investor user", async ({ page }) => {
    const testUser = await createTestUser(page, "investor");

    // Verify we're logged in by checking the header elements
    await expect(page.getByText(`Welcome, ${testUser.username}`)).toBeVisible();

    // Wait for ReactFlow to be ready
    const reactFlow = page.locator('[data-testid="react-flow"]');
    await expect(reactFlow).toBeVisible();

    // Wait for the viewport to be visible
    const reactFlowViewport = page.locator(".react-flow__viewport");
    await expect(reactFlowViewport).toBeVisible();

    // Wait for loading state to be complete
    await page.waitForSelector('[data-testid="react-flow"]', {
      state: "visible",
    });

    // Log the current state for debugging
    console.log("Test user created:", testUser);

    // Wait longer for initial data load and graph initialization
    await page.waitForTimeout(5000);

    // Look for the node with correct ID
    const investorNodeId = `investor-${testUser.id}`;
    console.log("Looking for Investor node with ID:", investorNodeId);

    // Get all nodes for debugging
    const allNodes = await page.locator('[data-testid^="investor-"]').all();
    console.log(
      "Found investor nodes:",
      await Promise.all(allNodes.map((n) => n.getAttribute("data-testid")))
    );

    // Look for the specific node
    const investorNode = page.locator(`[data-testid="${investorNodeId}"]`);

    // Wait longer for the node to be visible since graph initialization might take time
    await expect(investorNode).toBeVisible({ timeout: 15000 });

    // Take a screenshot for debugging
    await page.screenshot({
      path: "test-results/investor-graph-state.png",
      fullPage: true,
    });

    // Verify the node has the correct Investor styling
    await expect(investorNode).toHaveClass(/bg-\[hsl\(224,32%,97%\)\]/);
    await expect(investorNode).toHaveClass(/border-\[#576ca8\]\/10/);

    // Verify the node label shows the user's name with the investor emoji
    await expect(
      investorNode.getByText(`💰 ${testUser.username}`)
    ).toBeVisible();
  });
});
