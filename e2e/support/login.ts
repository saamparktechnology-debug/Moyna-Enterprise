import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export const ADMIN_USERNAME = process.env['SEED_SUPER_ADMIN_USERNAME'] ?? 'superadmin';
export const ADMIN_PASSWORD =
  process.env['SEED_SUPER_ADMIN_PASSWORD'] ?? 'e2e-super-admin-passphrase';

/** The fixed one-time code the e2e API server is started with (see playwright.config.ts). */
export const OTP_CODE = process.env['OTP_FIXED_CODE'] ?? '246810';

/**
 * Signs in. A Super Admin is asked for the SMS code after the password, so the code is entered when that screen
 * appears; everybody else is signed in by the password alone. A wrong password stays on the page with its message.
 */
export async function signIn(
  page: Page,
  username = ADMIN_USERNAME,
  password = ADMIN_PASSWORD,
): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  const codeBox = page.getByLabel('Sign-in code');
  const inside = page.getByRole('navigation', { name: 'Main navigation' });
  const refused = page.getByRole('alert');
  await codeBox.or(inside).or(refused).first().waitFor();
  if (await codeBox.isVisible()) {
    await codeBox.fill(OTP_CODE);
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
  }
}

export async function signInAndWaitForDashboard(page: Page): Promise<void> {
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
}
