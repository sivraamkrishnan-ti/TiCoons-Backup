import { test, expect } from "@playwright/test";
import { createTestUser, roles } from "./utils/test-users";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

const baseClient = createClient<Database>(supabaseUrl, supabaseServiceKey);

test.describe("Holding Sales", () => {
  let seller: Awaited<ReturnType<typeof createTestUser>>;
  let buyer: Awaited<ReturnType<typeof createTestUser>>;
  let trilovationId: string;

  test.beforeEach(async ({ page }) => {
    // Create test users
    seller = await createTestUser(page, roles.investor, "seller");
    buyer = await createTestUser(page, roles.investor, "buyer");

    // Give seller some capital and create an investment
    await baseClient
      .from("users")
      .update({ capital: 10000 })
      .eq("id", seller.id);

    await baseClient
      .from("users")
      .update({ capital: 10000 })
      .eq("id", buyer.id);

    // Create a test trilovation
    const { data: trilovation, error: trilovationError } = await baseClient
      .from("trilovations")
      .insert({
        name: "Test Trilovation for Holdings",
        description: "Test",
        daily_cost: 100,
        current_funds: 0,
        status: "ACTIVE",
      })
      .select()
      .single();

    if (trilovationError || !trilovation) {
      throw new Error("Failed to create test trilovation");
    }

    trilovationId = trilovation.id;

    // Seller makes an investment
    const { error: investmentError } = await baseClient.rpc("make_investment", {
      p_investor_id: seller.id,
      p_trilovation_id: trilovationId,
      p_amount: 5000,
    });

    if (investmentError) {
      throw new Error("Failed to create test investment");
    }
  });

  test.afterEach(async () => {
    // Clean up
    await baseClient
      .from("holding_sale_requests")
      .delete()
      .eq("seller_id", seller.id)
      .or(`buyer_id.eq.${buyer.id}`);

    await baseClient
      .from("investments")
      .delete()
      .eq("trilovation_id", trilovationId);

    await baseClient.from("trilovations").delete().eq("id", trilovationId);
  });

  test("seller can create a sale request", async ({ page }) => {
    // Login as seller
    await page.goto("/login");
    await page.getByLabel("Email address").fill(seller.email);
    await page.getByLabel("Password").fill(seller.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/", { waitUntil: "networkidle" });

    // Get session token
    const session = await page.evaluate(() => {
      const items: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) items[key] = localStorage.getItem(key);
      }
      return items;
    });

    const sessionKey = Object.keys(session).find((key) =>
      key.includes("auth-token")
    );
    if (!sessionKey) throw new Error("No session key found");

    const sessionData = session[sessionKey];
    if (!sessionData) throw new Error("No session data found");

    const sessionObj = JSON.parse(sessionData);

    // Create sale request via API
    const response = await fetch(`${page.url()}api/holding-sale-requests`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionObj.access_token}`,
      },
      body: JSON.stringify({
        trilovation_id: trilovationId,
        buyer_id: buyer.id,
        amount: 2000,
      }),
    });

    const result = await response.json();

    expect(response.ok).toBe(true);
    expect(result.seller_id).toBe(seller.id);
    expect(result.buyer_id).toBe(buyer.id);
    expect(result.trilovation_id).toBe(trilovationId);
    expect(result.amount).toBe(2000);
    expect(result.status).toBe("PENDING");
  });

  test("buyer can approve a sale request", async ({ page }) => {
    // Create a sale request as seller
    const { data: saleRequest, error: createError } = await baseClient
      .from("holding_sale_requests")
      .insert({
        seller_id: seller.id,
        buyer_id: buyer.id,
        trilovation_id: trilovationId,
        amount: 2000,
        status: "PENDING",
      })
      .select()
      .single();

    if (createError || !saleRequest) {
      throw new Error("Failed to create test sale request");
    }

    // Login as buyer
    await page.goto("/login");
    await page.getByLabel("Email address").fill(buyer.email);
    await page.getByLabel("Password").fill(buyer.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/", { waitUntil: "networkidle" });

    // Get session token
    const session = await page.evaluate(() => {
      const items: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) items[key] = localStorage.getItem(key);
      }
      return items;
    });

    const sessionKey = Object.keys(session).find((key) =>
      key.includes("auth-token")
    );
    if (!sessionKey) throw new Error("No session key found");

    const sessionData = session[sessionKey];
    if (!sessionData) throw new Error("No session data found");

    const sessionObj = JSON.parse(sessionData);

    // Approve the request via API
    const response = await fetch(
      `${page.url()}api/holding-sale-requests/${saleRequest.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionObj.access_token}`,
        },
        body: JSON.stringify({ action: "approve" }),
      }
    );

    const result = await response.json();

    expect(response.ok).toBe(true);
    expect(result.status).toBe("APPROVED");

    // Verify holdings were transferred
    const { data: sellerHoldings } = await baseClient.rpc("get_user_holdings", {
      p_user_id: seller.id,
      p_trilovation_id: trilovationId,
    });

    const { data: buyerHoldings } = await baseClient.rpc("get_user_holdings", {
      p_user_id: buyer.id,
      p_trilovation_id: trilovationId,
    });

    expect(sellerHoldings).toBe(3000); // 5000 - 2000
    expect(buyerHoldings).toBe(2000);

    // Verify capital was transferred
    const { data: sellerUser } = await baseClient
      .from("users")
      .select("capital")
      .eq("id", seller.id)
      .single();

    const { data: buyerUser } = await baseClient
      .from("users")
      .select("capital")
      .eq("id", buyer.id)
      .single();

    expect(sellerUser?.capital).toBe(12000); // 10000 + 2000
    expect(buyerUser?.capital).toBe(8000); // 10000 - 2000
  });

  test("buyer can reject a sale request", async ({ page }) => {
    // Create a sale request
    const { data: saleRequest, error: createError } = await baseClient
      .from("holding_sale_requests")
      .insert({
        seller_id: seller.id,
        buyer_id: buyer.id,
        trilovation_id: trilovationId,
        amount: 2000,
        status: "PENDING",
      })
      .select()
      .single();

    if (createError || !saleRequest) {
      throw new Error("Failed to create test sale request");
    }

    // Login as buyer
    await page.goto("/login");
    await page.getByLabel("Email address").fill(buyer.email);
    await page.getByLabel("Password").fill(buyer.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/", { waitUntil: "networkidle" });

    // Get session token
    const session = await page.evaluate(() => {
      const items: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) items[key] = localStorage.getItem(key);
      }
      return items;
    });

    const sessionKey = Object.keys(session).find((key) =>
      key.includes("auth-token")
    );
    if (!sessionKey) throw new Error("No session key found");

    const sessionData = session[sessionKey];
    if (!sessionData) throw new Error("No session data found");

    const sessionObj = JSON.parse(sessionData);

    // Reject the request
    const response = await fetch(
      `${page.url()}api/holding-sale-requests/${saleRequest.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionObj.access_token}`,
        },
        body: JSON.stringify({ action: "reject" }),
      }
    );

    const result = await response.json();

    expect(response.ok).toBe(true);
    expect(result.status).toBe("REJECTED");

    // Verify holdings were NOT transferred
    const { data: sellerHoldings } = await baseClient.rpc("get_user_holdings", {
      p_user_id: seller.id,
      p_trilovation_id: trilovationId,
    });

    const { data: buyerHoldings } = await baseClient.rpc("get_user_holdings", {
      p_user_id: buyer.id,
      p_trilovation_id: trilovationId,
    });

    expect(sellerHoldings).toBe(5000); // Unchanged
    expect(buyerHoldings).toBe(0); // No holdings
  });

  test("seller cannot sell more holdings than they have", async ({ page }) => {
    // Login as seller
    await page.goto("/login");
    await page.getByLabel("Email address").fill(seller.email);
    await page.getByLabel("Password").fill(seller.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/", { waitUntil: "networkidle" });

    // Get session token
    const session = await page.evaluate(() => {
      const items: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) items[key] = localStorage.getItem(key);
      }
      return items;
    });

    const sessionKey = Object.keys(session).find((key) =>
      key.includes("auth-token")
    );
    if (!sessionKey) throw new Error("No session key found");

    const sessionData = session[sessionKey];
    if (!sessionData) throw new Error("No session data found");

    const sessionObj = JSON.parse(sessionData);

    // Try to create sale request for more than holdings
    const response = await fetch(`${page.url()}api/holding-sale-requests`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionObj.access_token}`,
      },
      body: JSON.stringify({
        trilovation_id: trilovationId,
        buyer_id: buyer.id,
        amount: 10000, // More than the 5000 holdings
      }),
    });

    const result = await response.json();

    expect(response.ok).toBe(false);
    expect(result.error).toContain("Insufficient holdings");
  });

  test("buyer cannot approve if they don't have enough capital", async ({
    page,
  }) => {
    // Set buyer capital to very low
    await baseClient
      .from("users")
      .update({ capital: 100 })
      .eq("id", buyer.id);

    // Create a sale request
    const { data: saleRequest, error: createError } = await baseClient
      .from("holding_sale_requests")
      .insert({
        seller_id: seller.id,
        buyer_id: buyer.id,
        trilovation_id: trilovationId,
        amount: 2000,
        status: "PENDING",
      })
      .select()
      .single();

    if (createError || !saleRequest) {
      throw new Error("Failed to create test sale request");
    }

    // Login as buyer
    await page.goto("/login");
    await page.getByLabel("Email address").fill(buyer.email);
    await page.getByLabel("Password").fill(buyer.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/", { waitUntil: "networkidle" });

    // Get session token
    const session = await page.evaluate(() => {
      const items: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) items[key] = localStorage.getItem(key);
      }
      return items;
    });

    const sessionKey = Object.keys(session).find((key) =>
      key.includes("auth-token")
    );
    if (!sessionKey) throw new Error("No session key found");

    const sessionData = session[sessionKey];
    if (!sessionData) throw new Error("No session data found");

    const sessionObj = JSON.parse(sessionData);

    // Try to approve
    const response = await fetch(
      `${page.url()}api/holding-sale-requests/${saleRequest.id}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionObj.access_token}`,
        },
        body: JSON.stringify({ action: "approve" }),
      }
    );

    const result = await response.json();

    expect(response.ok).toBe(false);
    expect(result.error).toContain("Insufficient buyer capital");
  });
});
