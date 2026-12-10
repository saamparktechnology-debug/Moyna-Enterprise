import { expect, test } from '@playwright/test';

/** The demo edition: no sign-in code for anybody, and one button per demo role. */
const ROLES = [
  { button: 'Demo Super Admin', username: 'demo.superadmin' },
  { button: 'Demo Admin', username: 'demo.admin' },
  { button: 'Demo Staff', username: 'demo.staff' },
];

for (const role of ROLES) {
  test(`${role.button} opens the dashboard in one click`, async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: role.button }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();

    const session = await page.request.get('/api/auth/session');
    const body = (await session.json()) as { user: { username: string } };
    expect(body.user.username).toBe(role.username);
  });
}

test('the Super Admin signs in with username and password alone', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Username').fill('demo.superadmin');
  await page.getByLabel('Password', { exact: true }).fill('Demo@Pass#2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(page.getByLabel('Sign-in code')).toHaveCount(0);
});
