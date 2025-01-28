import { test, expect } from '@playwright/test';

test.describe('Authentication', () => {
  test('can sign up a new user', async ({ page }) => {
    // Navigate to the home page
    await page.goto('/');

    // Click the "Sign up" link
    await page.getByText('Don\'t have an account? Sign up').click();

    // Generate a unique email
    const uniqueEmail = `test${Date.now()}@example.com`;
    const password = 'TestPassword123!';

    // Fill in the signup form
    await page.getByLabel('Email address').fill(uniqueEmail);
    await page.getByLabel('Create a Password').fill(password);

    // Submit the form and wait for navigation to complete
    await Promise.all([
      page.waitForURL('**/', { waitUntil: 'networkidle' }),
      page.getByRole('button', { name: 'Sign up' }).click()
    ]);

    // Verify we're logged in by checking the header elements
    const username = uniqueEmail.split('@')[0]; // Extract username part from email
    await expect(page.getByText(`Welcome, ${username}`)).toBeVisible();
  });
}); 