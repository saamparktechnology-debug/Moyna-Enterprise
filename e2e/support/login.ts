import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export const ADMIN_USERNAME = process.env['SEED_SUPER_ADMIN_USERNAME'] ?? 'superadmin';
export const ADMIN_PASSWORD =
  process.env['SEED_SUPER_ADMIN_PASSWORD'] ?? 'e2e-super-admin-passphrase';

/** Kept for the specs that still send a code: the API ignores it in this edition. */
export const OTP_CODE = process.env['OTP_FIXED_CODE'] ?? '246810';

/**
 * Signs in by username and password: nobody is asked for a code in this edition. Returns once the application is
 * showing (the account menu is there on every screen size) or a refusal is on the page.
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
  await page
    .getByRole('button', { name: 'Account menu' })
    .or(page.getByRole('alert'))
    .first()
    .waitFor();
}

export async function signInAndWaitForDashboard(page: Page): Promise<void> {
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
}
