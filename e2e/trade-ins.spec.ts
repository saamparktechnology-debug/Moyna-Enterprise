import { expect, request as playwrightRequest, test } from '@playwright/test';
import type { APIRequestContext, APIResponse, Locator, Page } from '@playwright/test';
import {
  ADMIN_PASSWORD,
  ADMIN_USERNAME,
  OTP_CODE,
  signInAndWaitForDashboard,
} from './support/login';

/**
 * A vehicle the customer bought elsewhere, taken in part payment: the screens, and what each ending leaves behind.
 *
 *  - resale:   approved in the browser, the unit comes in as returned, is made available, then sold on a new invoice
 *  - parts:    approved in the browser, the parts are added to stock
 *  - scrap:    approved, nothing goes into stock
 *  - the limit: set from the Super Admin's Settings screen; an Admin is refused above it, the Super Admin approves
 *
 * The tests build on each other, so they run in order.
 */
test.describe.configure({ mode: 'serial' });

const BASE_URL = 'http://localhost:5173';
const API = '/api';
const RUN = Date.now().toString(36);
const LIMIT_LABEL = 'Outside trade-in approval limit (rupees)';

interface Session {
  user: { id: string; branches: { id: string }[]; mustChangePassword: boolean };
  csrfToken: string;
}

class Api {
  csrf = '';
  session: Session | null = null;
  private constructor(readonly context: APIRequestContext) {}
  static async create(): Promise<Api> {
    return new Api(await playwrightRequest.newContext({ baseURL: BASE_URL }));
  }
  async call(method: string, path: string, data?: unknown): Promise<APIResponse> {
    const write = method !== 'GET';
    return this.context.fetch(`${API}${path}`, {
      method,
      headers: write ? { Origin: BASE_URL, 'X-CSRF-Token': this.csrf } : {},
      ...(write ? { data: data ?? {} } : {}),
    });
  }
  get = (path: string) => this.call('GET', path);
  post = (path: string, data?: unknown) => this.call('POST', path, data);
  async json<T>(response: APIResponse, expected: number | number[] = [200, 201]): Promise<T> {
    const wanted = Array.isArray(expected) ? expected : [expected];
    const text = await response.text();
    expect(wanted, `${response.url()} answered ${response.status()}: ${text}`).toContain(
      response.status(),
    );
    return JSON.parse(text) as T;
  }
  async signIn(username: string, password: string): Promise<Session> {
    const body = await this.json<Record<string, unknown>>(
      await this.post('/auth/login', { username, password }),
      200,
    );
    let session: Session;
    if (body['otpRequired'] === true)
      session = await this.json<Session>(
        await this.post('/auth/login/otp/verify', {
          challengeId: body['challengeId'],
          otp: OTP_CODE,
        }),
        200,
      );
    else session = body as unknown as Session;
    this.csrf = session.csrfToken;
    this.session = session;
    return session;
  }
}

interface TradeIn {
  id: string;
  tradeInNo: string;
  status: string;
  rowVersion: number;
  serialNo: string;
  serialUnit: { id: string; state: string } | null;
}
interface Balance {
  itemId: string;
  available: number;
  returned: number;
}

let sa: Api;
let ad: Api;
const adminUser = `e2etin${RUN}`.slice(0, 20).toLowerCase();
const adminPassword = 'a brand new passphrase 2026';
const world = {
  branchId: '',
  customerId: '',
  vehicleItemId: '',
  vehicleCode: `E2EV-${RUN}`.toUpperCase(),
  partItemId: '',
  partCode: `E2EP-${RUN}`.toUpperCase(),
  invoiceId: '',
  invoiceNo: '',
  serialResale: '',
  resale: null as TradeIn | null,
};

const stockBalance = async (code: string, itemId: string, state: string): Promise<number> => {
  const list = await sa.json<{ items: Balance[] }>(
    await sa.get(`/stock/balances?search=${encodeURIComponent(code)}&pageSize=100`),
    200,
  );
  const row = list.items.find((entry) => entry.itemId === itemId);
  return (state === 'RETURNED' ? row?.returned : row?.available) ?? 0;
};

const openTradeIns = async (page: Page) => {
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Trade-ins' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Trade-ins' })).toBeVisible();
};

const chooseItem = async (scope: Locator, label: string, code: string) => {
  await scope.getByLabel(label, { exact: true }).fill(code);
  const select = scope.getByLabel(`Matching items for ${label}`);
  await expect(select).toBeVisible();
  const value = await select.locator('option', { hasText: code }).first().getAttribute('value');
  await select.selectOption(value ?? '');
};

const askInBrowser = async (
  page: Page,
  d: { serial: string; worth: string; outcome: string; vehicle: string },
  extra: (dialog: Locator) => Promise<void>,
) => {
  await page.getByRole('button', { name: 'New trade-in' }).click();
  const dialog = page.getByRole('dialog', { name: 'New vehicle trade-in' });
  await dialog.getByLabel('Invoice to credit').fill(world.invoiceNo);
  await dialog.getByLabel('Matching invoices').selectOption({ index: 1 });
  await dialog.getByLabel('Vehicle', { exact: true }).fill(d.vehicle);
  await dialog.getByLabel('Bought from').fill('Rao Auto Sales');
  await dialog.getByLabel('Their invoice number').fill('RAO/2023/118');
  await dialog.getByLabel('Serial number').fill(d.serial);
  await dialog.getByLabel('What it is worth').fill(d.worth);
  await dialog.getByLabel('What becomes of the vehicle').selectOption(d.outcome);
  await extra(dialog);
  await dialog.getByLabel('Reason').fill('Customer part-pays with a vehicle bought elsewhere');
  await dialog.getByRole('button', { name: 'Ask for approval' }).click();
  await expect(page.getByText(/Trade-in .* is waiting for approval/)).toBeVisible();
};

const decideInBrowser = async (page: Page, serial: string, action: 'Approve' | 'Reject') => {
  await page.getByLabel('Search trade-ins').fill(serial);
  await page
    .getByRole('row', { name: new RegExp(serial) })
    .getByRole('button', { name: /^Open trade-in / })
    .click();
  const dialog = page.getByRole('dialog');
  if (action === 'Reject') await dialog.getByLabel('Note').fill('Papers are not clear');
  await dialog.getByRole('button', { name: action, exact: true }).click();
  return dialog;
};

test.describe('vehicles taken in part payment', () => {
  test.beforeAll(async () => {
    sa = await Api.create();
    const session = await sa.signIn(ADMIN_USERNAME, ADMIN_PASSWORD);
    world.branchId = session.user.branches[0]?.id ?? '';
    const categories = await sa.json<{ id: string }[]>(await sa.get('/item-categories'), 200);
    const categoryId = categories[0]?.id ?? '';
    const vehicle = await sa.json<{ id: string }>(
      await sa.post('/items', {
        itemCode: world.vehicleCode,
        name: `E2E vehicle ${RUN}`,
        categoryId,
        unitCode: 'PCS',
        isSerialized: true,
      }),
      201,
    );
    world.vehicleItemId = vehicle.id;
    const part = await sa.json<{ id: string }>(
      await sa.post('/items', {
        itemCode: world.partCode,
        name: `E2E part ${RUN}`,
        categoryId,
        unitCode: 'PCS',
      }),
      201,
    );
    world.partItemId = part.id;
    // Stock to sell: a part we sell by the piece.
    const sellable = await sa.json<{ id: string }>(
      await sa.post('/items', {
        itemCode: `E2ES-${RUN}`.toUpperCase(),
        name: `E2E sellable ${RUN}`,
        categoryId,
        unitCode: 'PCS',
      }),
      201,
    );
    const adjustment = await sa.json<{ id: string; rowVersion: number }>(
      await sa.post('/stock/adjustments', {
        itemId: sellable.id,
        branchId: world.branchId,
        kind: 'IN',
        state: 'AVAILABLE',
        qty: 20,
        reason: 'E2E opening stock',
      }),
      201,
    );
    await sa.json(
      await sa.post(`/stock/adjustments/${adjustment.id}/approve`, {
        rowVersion: adjustment.rowVersion,
      }),
      200,
    );
    const customer = await sa.json<{ id: string }>(
      await sa.post('/customers', {
        name: `E2E trade-in customer ${RUN}`,
        phone: `8${String(Date.now()).slice(-9)}`,
      }),
      201,
    );
    world.customerId = customer.id;
    const draft = await sa.json<{ id: string; rowVersion: number }>(
      await sa.post('/invoices', {
        branchId: world.branchId,
        customerId: world.customerId,
        type: 'NON_GST',
        lines: [{ itemId: sellable.id, qty: 10, unitPrice: '10000.00', discountAmount: '0.00' }],
      }),
      201,
    );
    const issued = await sa.json<{ id: string; invoiceNo: string }>(
      await sa.post(`/invoices/${draft.id}/issue`, { rowVersion: draft.rowVersion }),
      200,
    );
    world.invoiceId = issued.id;
    world.invoiceNo = issued.invoiceNo;

    // An Admin, to prove the limit.
    const roles = await sa.json<{ id: string; name: string }[]>(await sa.get('/roles'), 200);
    const created = await sa.json<{ temporaryPassword: string }>(
      await sa.post('/users', {
        username: adminUser,
        fullName: `E2E trade-in admin ${RUN}`,
        email: `${adminUser}@example.com`,
        roleId: roles.find((role) => role.name === 'ADMIN')?.id,
        branchIds: [world.branchId],
      }),
      201,
    );
    ad = await Api.create();
    const first = await ad.signIn(adminUser, created.temporaryPassword);
    expect(first.user.mustChangePassword).toBe(true);
    const changed = await ad.json<Session>(
      await ad.post('/auth/change-password', {
        currentPassword: created.temporaryPassword,
        newPassword: adminPassword,
      }),
      200,
    );
    ad.csrf = changed.csrfToken;
  });

  test('the Trade-ins page opens from the menu with its list, filters and button', async ({
    page,
  }) => {
    await signInAndWaitForDashboard(page);
    await openTradeIns(page);
    await expect(page.getByLabel('Search trade-ins')).toBeVisible();
    await expect(page.getByLabel('Trade-in status')).toBeVisible();
    await expect(page.getByLabel('What becomes of it')).toBeVisible();
    await expect(page.getByRole('button', { name: 'New trade-in' })).toBeVisible();
  });

  test('the Super Admin asks for a trade-in kept for resale, and sees what is missing first', async ({
    page,
  }) => {
    await signInAndWaitForDashboard(page);
    await openTradeIns(page);
    await page.getByRole('button', { name: 'New trade-in' }).click();
    const dialog = page.getByRole('dialog', { name: 'New vehicle trade-in' });
    await dialog.getByRole('button', { name: 'Ask for approval' }).click();
    await expect(
      dialog
        .getByRole('alert')
        .or(dialog.getByText(/Choose|Enter|required/i))
        .first(),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    world.serialResale = `E2EOUT-R-${RUN}`.toUpperCase();
    await askInBrowser(
      page,
      {
        serial: world.serialResale,
        worth: '20000',
        outcome: 'RESALE',
        vehicle: 'Hero Electric Optima 2023',
      },
      async (form) => {
        await chooseItem(form, 'Vehicle model in stock', world.vehicleCode);
      },
    );
    const list = await sa.json<{ items: TradeIn[] }>(
      await sa.get(`/trade-ins?search=${world.serialResale}`),
      200,
    );
    expect(list.items).toHaveLength(1);
    expect(list.items[0]?.status).toBe('PENDING');
  });

  test('approving it credits the invoice and brings the unit in as returned', async ({ page }) => {
    await signInAndWaitForDashboard(page);
    await openTradeIns(page);
    await decideInBrowser(page, world.serialResale, 'Approve');
    await expect(page.getByText(/Trade-in .* approved/)).toBeVisible();
    const list = await sa.json<{ items: { id: string }[] }>(
      await sa.get(`/trade-ins?search=${world.serialResale}`),
      200,
    );
    const done = await sa.json<TradeIn & { tradeInPayment: { appliedToInvoice: string } }>(
      await sa.get(`/trade-ins/${list.items[0]?.id}`),
      200,
    );
    expect(done.status).toBe('APPROVED');
    expect(done.serialUnit?.state).toBe('RETURNED');
    expect(done.tradeInPayment.appliedToInvoice).toBe('20000.00');
    world.resale = done;
    expect(await stockBalance(world.vehicleCode, world.vehicleItemId, 'RETURNED')).toBe(1);
    const dues = await sa.json<{ items: { invoiceId: string; outstanding: string }[] }>(
      await sa.get(`/dues?scope=all&customerId=${world.customerId}`),
      200,
    );
    expect(dues.items.find((d) => d.invoiceId === world.invoiceId)?.outstanding).toBe('80000.00');
  });

  test('the unit is checked over, made available, and sold on a new invoice', async () => {
    const unitId = world.resale?.serialUnit?.id ?? '';
    const made = await sa.json<{ id: string; rowVersion: number }>(
      await sa.post('/stock/adjustments', {
        itemId: world.vehicleItemId,
        branchId: world.branchId,
        kind: 'STATE_CHANGE',
        state: 'RETURNED',
        toState: 'AVAILABLE',
        serialUnitId: unitId,
        reason: 'Checked over and ready for sale',
      }),
      201,
    );
    await sa.json(
      await sa.post(`/stock/adjustments/${made.id}/approve`, { rowVersion: made.rowVersion }),
      200,
    );
    expect(await stockBalance(world.vehicleCode, world.vehicleItemId, 'AVAILABLE')).toBe(1);
    const buyer = await sa.json<{ id: string }>(
      await sa.post('/customers', {
        name: `E2E second buyer ${RUN}`,
        phone: `7${String(Date.now()).slice(-9)}`,
      }),
      201,
    );
    const draft = await sa.json<{ id: string; rowVersion: number }>(
      await sa.post('/invoices', {
        branchId: world.branchId,
        customerId: buyer.id,
        type: 'NON_GST',
        lines: [
          {
            itemId: world.vehicleItemId,
            qty: 1,
            unitPrice: '45000.00',
            discountAmount: '0.00',
            serialUnitId: unitId,
          },
        ],
      }),
      201,
    );
    const issued = await sa.json<{ status: string }>(
      await sa.post(`/invoices/${draft.id}/issue`, { rowVersion: draft.rowVersion }),
      200,
    );
    expect(issued.status).toBe('ISSUED');
    expect(await stockBalance(world.vehicleCode, world.vehicleItemId, 'AVAILABLE')).toBe(0);
  });

  test('a vehicle dismantled into parts adds those parts to stock when approved', async ({
    page,
  }) => {
    await signInAndWaitForDashboard(page);
    await openTradeIns(page);
    const serial = `E2EOUT-P-${RUN}`.toUpperCase();
    await askInBrowser(
      page,
      { serial, worth: '12000', outcome: 'PARTS', vehicle: 'Bajaj Chetak 2022' },
      async (form) => {
        await chooseItem(form, 'Part 1', world.partCode);
        await form.getByLabel('Quantity of part 1').fill('3');
      },
    );
    expect(await stockBalance(world.partCode, world.partItemId, 'AVAILABLE')).toBe(0);
    const dialog = await decideInBrowser(page, serial, 'Approve');
    await expect(page.getByText(/Trade-in .* approved/)).toBeVisible();
    void dialog;
    expect(await stockBalance(world.partCode, world.partItemId, 'AVAILABLE')).toBe(3);
    const dues = await sa.json<{ items: { invoiceId: string; outstanding: string }[] }>(
      await sa.get(`/dues?scope=all&customerId=${world.customerId}`),
      200,
    );
    expect(dues.items.find((d) => d.invoiceId === world.invoiceId)?.outstanding).toBe('68000.00');
  });

  test('a scrapped vehicle credits the invoice and adds nothing to stock', async ({ page }) => {
    await signInAndWaitForDashboard(page);
    await openTradeIns(page);
    const serial = `E2EOUT-S-${RUN}`.toUpperCase();
    const before = await stockBalance(world.partCode, world.partItemId, 'AVAILABLE');
    await askInBrowser(
      page,
      { serial, worth: '5000', outcome: 'SCRAP', vehicle: 'Old scooter' },
      async () => undefined,
    );
    await decideInBrowser(page, serial, 'Approve');
    await expect(page.getByText(/Trade-in .* approved/)).toBeVisible();
    expect(await stockBalance(world.partCode, world.partItemId, 'AVAILABLE')).toBe(before);
    const dues = await sa.json<{ items: { invoiceId: string; outstanding: string }[] }>(
      await sa.get(`/dues?scope=all&customerId=${world.customerId}`),
      200,
    );
    expect(dues.items.find((d) => d.invoiceId === world.invoiceId)?.outstanding).toBe('63000.00');
  });

  test('a rejected trade-in changes nothing and frees the vehicle number', async ({ page }) => {
    await signInAndWaitForDashboard(page);
    await openTradeIns(page);
    const serial = `E2EOUT-X-${RUN}`.toUpperCase();
    await askInBrowser(
      page,
      { serial, worth: '3000', outcome: 'SCRAP', vehicle: 'Damaged scooter' },
      async () => undefined,
    );
    await decideInBrowser(page, serial, 'Reject');
    await expect(page.getByText(/Trade-in .* rejected/)).toBeVisible();
    const dues = await sa.json<{ items: { invoiceId: string; outstanding: string }[] }>(
      await sa.get(`/dues?scope=all&customerId=${world.customerId}`),
      200,
    );
    expect(dues.items.find((d) => d.invoiceId === world.invoiceId)?.outstanding).toBe('63000.00');
  });

  test('the Super Admin sets the trade-in approval limit on the Settings screen', async ({
    page,
  }) => {
    await signInAndWaitForDashboard(page);
    await page.goto('/settings');
    await expect(page.getByLabel(LIMIT_LABEL)).toBeVisible();
    const reset = page.getByLabel(LIMIT_LABEL).locator('..').getByRole('button', {
      name: 'Use the default',
    });
    if (await reset.isVisible()) {
      await reset.click();
      await expect(page.getByText('Back to the default')).toBeVisible();
    }
    await page.getByLabel(LIMIT_LABEL).fill('10000');
    await page.getByLabel(LIMIT_LABEL).locator('..').getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved').first()).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(LIMIT_LABEL)).toHaveValue('10000');
  });

  test('an Admin is refused above the limit; the Super Admin approves it, and the Admin may approve one under it', async ({
    page,
  }) => {
    const mk = async (serial: string, worth: string): Promise<TradeIn> =>
      sa.json<TradeIn>(
        await sa.post('/trade-ins', {
          invoiceId: world.invoiceId,
          vehicleDescription: 'Limit test scooter',
          sourceName: 'Rao Auto Sales',
          serialNo: serial,
          valuationAmount: worth,
          disposition: 'SCRAP',
          reason: 'Limit test',
        }),
        201,
      );
    const big = await mk(`E2EOUT-B-${RUN}`.toUpperCase(), '15000.00');
    const small = await mk(`E2EOUT-M-${RUN}`.toUpperCase(), '9000.00');

    const refused = await ad.post(`/trade-ins/${big.id}/approve`, { rowVersion: big.rowVersion });
    expect(refused.status()).toBe(403);
    expect(await refused.text()).toContain('Super Admin');
    const allowed = await ad.post(`/trade-ins/${small.id}/approve`, {
      rowVersion: small.rowVersion,
    });
    expect(allowed.status(), await allowed.text()).toBe(200);

    await signInAndWaitForDashboard(page);
    await openTradeIns(page);
    await decideInBrowser(page, big.serialNo, 'Approve');
    await expect(page.getByText(/Trade-in .* approved/)).toBeVisible();
    const after = await sa.json<{ status: string }>(await sa.get(`/trade-ins/${big.id}`), 200);
    expect(after.status).toBe('APPROVED');
  });

  test('the limit can be put back to the default from Settings', async ({ page }) => {
    await signInAndWaitForDashboard(page);
    await page.goto('/settings');
    await page
      .getByLabel(LIMIT_LABEL)
      .locator('..')
      .getByRole('button', { name: 'Use the default' })
      .click();
    await expect(page.getByText('Back to the default')).toBeVisible();
  });
});
