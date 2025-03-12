import { test, expect } from "@playwright/test";
import { createTestUser } from "./utils/test-users";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Get the Supabase URL and service role key from the environment
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

// Create a base client for test operations
const baseClient = createClient<Database>(supabaseUrl, supabaseServiceKey);

test.describe("Graph Connections", () => {
  test("ticoon can connect to a trilovation", async ({ page }) => {
    // Create a new ticoon user
    const ticoonUser = await createTestUser(page, "ticoon");
    await expect(
      page.getByText(`Welcome, ${ticoonUser.username}`)
    ).toBeVisible();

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
    await page.waitForTimeout(2000);

    // Find our ticoon node
    const ticoonNodeId = `ticoon-${ticoonUser.id}`;
    const ticoonNode = page.locator(`[data-testid="${ticoonNodeId}"]`);
    await expect(ticoonNode).toBeVisible({ timeout: 15000 });

    // Find any trilovation node (they have IDs starting with trilovation-)
    const trilovationNodes = await page
      .locator('[data-testid^="trilovation-"]')
      .all();
    console.log(
      "Found trilovation nodes:",
      await Promise.all(
        trilovationNodes.map((n) => n.getAttribute("data-testid"))
      )
    );

    if (trilovationNodes.length === 0) {
      throw new Error("No trilovation nodes found in the graph");
    }

    // Get the first trilovation node
    const targetTrilovationNode = trilovationNodes[0];
    const trilovationId =
      await targetTrilovationNode.getAttribute("data-testid");
    if (!trilovationId) {
      throw new Error("Could not get trilovation ID");
    }
    console.log("Target trilovation node:", trilovationId);

    // Click on our ticoon node to start the connection
    await ticoonNode.click();

    // Drag from the ticoon's handle to the trilovation's handle
    // First, find the source handle on the ticoon node
    const sourceHandle = ticoonNode.locator(".react-flow__handle-right");
    await expect(sourceHandle).toBeVisible();

    // Then find the target handle on the trilovation node
    const targetHandle = targetTrilovationNode.locator(
      ".react-flow__handle-left"
    );
    await expect(targetHandle).toBeVisible();

    // Get the positions for the drag operation
    const sourceBoundingBox = await sourceHandle.boundingBox();
    const targetBoundingBox = await targetHandle.boundingBox();

    if (!sourceBoundingBox || !targetBoundingBox) {
      throw new Error("Could not get handle positions");
    }

    // Perform the drag operation
    await page.mouse.move(
      sourceBoundingBox.x + sourceBoundingBox.width / 2,
      sourceBoundingBox.y + sourceBoundingBox.height / 2
    );
    await page.mouse.down();
    await page.mouse.move(
      targetBoundingBox.x + targetBoundingBox.width / 2,
      targetBoundingBox.y + targetBoundingBox.height / 2,
      { steps: 20 } // Break movement into steps to ensure reliable connection detection
    );
    await page.mouse.up();

    // Wait for the connection to be established
    await page.waitForTimeout(1000);

    // Take a screenshot of the final state
    await page.screenshot({
      path: "test-results/connection-created.png",
      fullPage: true,
    });

    // Verify the connection exists by checking for the edge
    const edgeId = `tt-${ticoonUser.id}-${trilovationId.replace("trilovation-", "")}`;
    console.log("Looking for edge with ID:", edgeId);

    const edge = page.locator(`[data-testid="edge-${edgeId}"]`);
    await expect(edge).toBeVisible();

    // Get the computed styles of the edge
    const edgeStyles = await edge.evaluate((el) => {
      const styles = window.getComputedStyle(el);
      return {
        stroke: styles.stroke,
        strokeWidth: styles.strokeWidth,
      };
    });

    // Log the computed styles for debugging
    console.log("Edge computed styles:", edgeStyles);

    // Verify the edge has the correct styling
    expect(edgeStyles.stroke).toBe("rgb(87, 108, 168)"); // #576ca8 in RGB
    expect(parseFloat(edgeStyles.strokeWidth)).toBe(1.5);

    // Wait a bit for the database operation to complete
    await page.waitForTimeout(1000);

    // Verify the edge data in the database using the test client
    const { data: connection, error } = await baseClient
      .from("ticoon_trilovations")
      .select("*")
      .eq("ticoon_id", ticoonUser.id)
      .eq("trilovation_id", trilovationId.replace("trilovation-", ""))
      .single();

    if (error) {
      throw error;
    }

    expect(connection).toBeTruthy();
  });
});
