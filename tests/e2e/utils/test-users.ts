import { Page } from "@playwright/test";
import type { Database } from "@/lib/database.types";
import { createClient } from "@supabase/supabase-js";

// Get the Supabase URL and service role key from the environment
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error(
    "Missing Supabase environment variables. For tests, you need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"
  );
}

// Create a base client for test operations with service role permissions
const baseClient = createClient<Database>(supabaseUrl, supabaseServiceKey);

export type UserRole = Database["public"]["Tables"]["users"]["Row"]["role"];

export const roles = {
  ticoon: "ticoon",
  investor: "investor",
  both: "both",
  watcher: "watcher",
  admin: "admin",
} as const satisfies Record<string, UserRole>;

export interface TestUser {
  email: string;
  password: string;
  username: string;
  role: UserRole;
  id: string;
}

export async function createTestUser(
  page: Page,
  role: UserRole = roles.watcher,
  customUsername?: string
): Promise<TestUser> {
  // Generate unique identifiers
  const timestamp = Date.now();
  const username = customUsername || `test${timestamp}`;
  const email = `${username}@example.com`;
  const password = "TestPassword123!";

  // Navigate to signup
  await page.goto("/");
  await page.getByText("Don't have an account? Sign up").click();

  // Fill in the signup form
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Create a Password").fill(password);

  // Submit and wait for completion
  await Promise.all([
    page.waitForURL("**/", { waitUntil: "networkidle" }),
    page.getByRole("button", { name: "Sign up" }).click(),
  ]);

  // Wait for the welcome message to confirm we're logged in
  await page.waitForTimeout(2000); // Add a small delay for the UI to update
  await page.waitForSelector("header", { state: "visible" });
  await page.getByText(`Welcome`).waitFor({ state: "visible", timeout: 15000 });

  // Get the user's ID from their email
  const { data: user, error: userError } = await baseClient
    .from("users")
    .select("id, email")
    .eq("email", email)
    .single();

  if (userError || !user) throw new Error("Could not find user");

  // If role is not watcher (the default), we need to update it
  if (role !== roles.watcher) {
    // Get the session token from the browser's localStorage
    const allStorage = await page.evaluate(() => {
      const items: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) items[key] = localStorage.getItem(key);
      }
      return items;
    });

    const sessionKey = Object.keys(allStorage).find((key) =>
      key.includes("auth-token")
    );
    if (!sessionKey) throw new Error("No session key found in localStorage");

    const sessionData = allStorage[sessionKey];
    if (!sessionData) throw new Error("No session data found");

    const session = JSON.parse(sessionData);

    // Create a new isolated Supabase client instance for this test
    const isolatedClient = createClient<Database>(
      supabaseUrl,
      supabaseServiceKey
    );

    // Set the session on the isolated client
    const {
      data: { session: authSession },
      error: sessionError,
    } = await isolatedClient.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });

    if (sessionError || !authSession) throw new Error("Failed to set session");

    // Update the user's role using the isolated client
    const { data: updateData, error: updateError } = await isolatedClient
      .from("users")
      .update({
        role: role as UserRole,
        full_name: username,
      } satisfies Partial<Database["public"]["Tables"]["users"]["Update"]>)
      .eq("id", user.id)
      .select()
      .single();

    if (updateError) throw updateError;
    if (!updateData) throw new Error("Update succeeded but returned no data");

    // Wait for the role update to take effect
    let retries = 0;
    const maxRetries = 5;
    while (retries < maxRetries) {
      const { data: checkData } = await isolatedClient
        .from("users")
        .select("role")
        .eq("id", user.id)
        .single();

      if (checkData?.role === role) {
        console.log(`Role update confirmed after ${retries + 1} attempts`);
        break;
      }

      console.log(
        `Waiting for role update to take effect (attempt ${retries + 1}/${maxRetries})`
      );
      await page.waitForTimeout(1000);
      retries++;
    }

    // Reload the page to ensure the new role is reflected
    await page.reload();
    await page.waitForSelector("header", { state: "visible" });
  }

  return {
    email,
    password,
    username,
    role,
    id: user.id,
  };
}
