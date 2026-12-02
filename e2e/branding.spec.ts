import { expect, test } from '@playwright/test';
import { ADMIN_PASSWORD, ADMIN_USERNAME, signIn } from './support/login';

/** An 8x8 PNG, small but a real picture the browser can decode. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAEUlEQVR4nGNgiDrxHy8eGQoA2LOIQRo0k5MAAAAASUVORK5CYII=',
  'base64',
);

test('the company name and logo set in Settings replace the default in the sidebar', async ({
  page,
}) => {
  await signIn(page, ADMIN_USERNAME, ADMIN_PASSWORD);
  const sidebar = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(sidebar).toBeVisible();

  await page.goto('/settings');
  const name = page.getByLabel('Company name');
  const company = `Sharma Motors ${Date.now().toString(36)}`;
  await name.fill(company);
  await name.locator('..').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible();

  await page.getByLabel('Choose a logo image').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  });
  await expect(page.getByText('Logo saved')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Current company logo' })).toBeVisible();

  // The sidebar shows them straight away, and still does after a reload.
  await expect(page.getByRole('img', { name: `${company} logo` })).toBeVisible();
  await expect(page.getByText(company, { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('img', { name: `${company} logo` })).toBeVisible();

  // Putting things back leaves the default.
  await page.getByRole('button', { name: 'Remove logo' }).click();
  await expect(page.getByText('Logo removed')).toBeVisible();
  await expect(page.getByRole('img', { name: /logo/i })).toHaveCount(0);
});
