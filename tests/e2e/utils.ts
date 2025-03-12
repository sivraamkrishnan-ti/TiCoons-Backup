import { Page } from "@playwright/test";
import { createTestUser, roles } from "./utils/test-users";

export async function loginAsTicoon(page: Page) {
  return createTestUser(page, roles.ticoon);
}

export async function loginAsInvestor(page: Page) {
  return createTestUser(page, roles.investor);
}
