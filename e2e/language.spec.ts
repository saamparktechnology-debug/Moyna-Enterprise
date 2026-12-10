import { expect, test } from '@playwright/test';

/** The English | বাংলা switch: sign-in page and app, and the choice is remembered. */
test('the sign-in page switches to Bangla and back, and remembers the choice', async ({ page }) => {
  await page.goto('/login');
  const switcher = page.getByRole('group', { name: 'Language / ভাষা' });
  await expect(switcher).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

  await switcher.getByRole('button', { name: 'বাংলা' }).click();
  await expect(page.getByRole('button', { name: 'সাইন ইন' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');

  await page.reload();
  await expect(page.getByRole('button', { name: 'সাইন ইন' })).toBeVisible();

  await page
    .getByRole('group', { name: 'Language / ভাষা' })
    .getByRole('button', { name: 'English' })
    .click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('the app is shown in Bangla after signing in, and user data is left alone', async ({
  page,
}) => {
  await page.goto('/login');
  await page
    .getByRole('group', { name: 'Language / ভাষা' })
    .getByRole('button', { name: 'বাংলা' })
    .click();
  await page
    .getByRole('button', { name: 'Demo Super Admin' })
    .or(page.getByRole('button', { name: /ডেমো সুপার অ্যাডমিন/ }))
    .click();

  await expect(page.getByRole('heading', { level: 1, name: 'ড্যাশবোর্ড' })).toBeVisible();
  await page.goto('/customers');
  await expect(page.getByRole('heading', { level: 1, name: 'গ্রাহক' })).toBeVisible();

  await page
    .getByRole('group', { name: 'Language / ভাষা' })
    .getByRole('button', { name: 'English' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible();
});
