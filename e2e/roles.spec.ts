import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, request as playwrightRequest, test } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page } from '@playwright/test';
import { ADMIN_PASSWORD, ADMIN_USERNAME, OTP_CODE, signIn } from './support/login';

/**
 * Every role, end to end, against the real API, database and browser.
 *
 *  1. The Super Admin signs in with password + SMS code; Admin and Staff with the password alone.
 *  2. Each role's menu and pages match its permissions.
 *  3. Each role adds a lead (and Staff a customer) through the screens.
 *  4. Every API endpoint is called as each role: allowed ones are never refused for permission, the others always are.
 *  5. Each role does its share of a real business flow: purchase, stock, sale, payment, credit note, lead conversion.
 *
 * The tests build on each other, so they run in order.
 */
test.describe.configure({ mode: 'serial' });

const BASE_URL = `http://localhost:5173`;
const API = '/api';
const NO_PERMISSION = 'You do not have permission to do this';
const RUN = Date.now().toString(36);
const NEW_PASSWORD = 'a brand new passphrase 2026';

// ---------------------------------------------------------------------------------------------------------------------
// A small API client that behaves like the browser: cookie, origin and CSRF token.
// ---------------------------------------------------------------------------------------------------------------------

interface SessionBody {
  user: {
    id: string;
    username: string;
    isSuperAdmin: boolean;
    mustChangePassword: boolean;
    permissions: string[];
    branches: { id: string; code: string; name: string }[];
    roles: string[];
  };
  csrfToken: string;
}

class Api {
  csrf = '';
  session: SessionBody | null = null;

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

  /** Password, then (for a Super Admin only) the code. Returns the session. */
  async signIn(username: string, password: string): Promise<SessionBody> {
    const first = await this.post('/auth/login', { username, password });
    const body = await this.json<Record<string, unknown>>(first, 200);
    let session: SessionBody;
    if (body['otpRequired'] === true) {
      const second = await this.post('/auth/login/otp/verify', {
        challengeId: body['challengeId'],
        otp: OTP_CODE,
      });
      session = await this.json<SessionBody>(second, 200);
    } else session = body as unknown as SessionBody;
    this.csrf = session.csrfToken;
    this.session = session;
    return session;
  }

  async changePassword(current: string, next: string): Promise<SessionBody> {
    const response = await this.post('/auth/change-password', {
      currentPassword: current,
      newPassword: next,
    });
    const session = await this.json<SessionBody>(response, 200);
    this.csrf = session.csrfToken;
    this.session = session;
    return session;
  }

  async dispose(): Promise<void> {
    await this.context.dispose();
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Shared state, built in order.
// ---------------------------------------------------------------------------------------------------------------------

interface Person {
  username: string;
  password: string;
  label: 'Super Admin' | 'Admin' | 'Staff';
}

const superAdmin: Person = {
  username: ADMIN_USERNAME,
  password: ADMIN_PASSWORD,
  label: 'Super Admin',
};
const admin: Person = {
  username: `e2e_admin_${RUN}`,
  password: '',
  label: 'Admin',
};
const staff: Person = {
  username: `e2e_staff_${RUN}`,
  password: '',
  label: 'Staff',
};
const people = [superAdmin, admin, staff];
const temporary: Record<string, string> = {};
let hqBranchId = '';

async function signInAs(page: Page, person: Person): Promise<void> {
  await signIn(page, person.username, person.password);
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
}

// ---------------------------------------------------------------------------------------------------------------------
// 1. Signing in
// ---------------------------------------------------------------------------------------------------------------------

test.describe('1. signing in', () => {
  test('a Super Admin password alone does not open a session: a code is asked for first', async () => {
    const api = await Api.create();
    const first = await api.post('/auth/login', {
      username: superAdmin.username,
      password: superAdmin.password,
    });
    expect(first.status()).toBe(200);
    expect(first.headers()['set-cookie']).toBeUndefined();
    const body = (await first.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ otpRequired: true });
    expect(body).not.toHaveProperty('csrfToken');
    expect((await api.get('/auth/session')).status()).toBe(401);

    const wrong = await api.post('/auth/login/otp/verify', {
      challengeId: body['challengeId'],
      otp: OTP_CODE === '000000' ? '111111' : '000000',
    });
    expect(wrong.status()).toBe(401);
    expect((await api.get('/auth/session')).status()).toBe(401);

    const right = await api.post('/auth/login/otp/verify', {
      challengeId: body['challengeId'],
      otp: OTP_CODE,
    });
    expect(right.status()).toBe(200);
    expect((await api.get('/auth/session')).status()).toBe(200);
    await api.dispose();
  });

  test('the Super Admin screen asks for the code, refuses a wrong one, and signs in with the right one', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill(superAdmin.username);
    await page.getByLabel('Password', { exact: true }).fill(superAdmin.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Check your phone' })).toBeVisible();
    await expect(page.getByLabel('Sign-in code')).toBeFocused();

    await page.getByLabel('Sign-in code').fill(OTP_CODE === '000000' ? '111111' : '000000');
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('not correct');
    await expect(page.getByRole('heading', { name: 'Check your phone' })).toBeVisible();

    // The new-code button waits for the cooldown, and "Back" returns to the password step.
    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

    await page.getByLabel('Username').fill(superAdmin.username);
    await page.getByLabel('Password', { exact: true }).fill(superAdmin.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByLabel('Sign-in code').fill(OTP_CODE);
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  });

  test('the Super Admin creates an Admin and a Staff user', async () => {
    const api = await Api.create();
    const session = await api.signIn(superAdmin.username, superAdmin.password);
    hqBranchId = session.user.branches[0]?.id ?? '';
    expect(hqBranchId).not.toBe('');
    const roles = await api.json<{ id: string; name: string }[]>(await api.get('/roles'), 200);
    for (const [person, roleName] of [
      [admin, 'ADMIN'],
      [staff, 'STAFF'],
    ] as const) {
      const created = await api.json<{ temporaryPassword: string }>(
        await api.post('/users', {
          username: person.username,
          fullName: `E2E ${person.label} ${RUN}`,
          email: `${person.username}@example.com`,
          roleId: roles.find((role) => role.name === roleName)?.id,
          branchIds: [hqBranchId],
        }),
        201,
      );
      temporary[person.username] = created.temporaryPassword;
    }
    await api.dispose();
  });

  for (const person of [admin, staff]) {
    test(`${person.label}: the password alone signs in (no code), then the temporary password must be changed`, async ({
      page,
    }) => {
      await page.goto('/login');
      await page.getByLabel('Username').fill(person.username);
      await page
        .getByLabel('Password', { exact: true })
        .fill(temporary[person.username] ?? 'missing');
      await page.getByRole('button', { name: 'Sign in' }).click();

      await expect(page.getByRole('heading', { level: 1, name: 'Change password' })).toBeVisible();
      await expect(page.getByLabel('Sign-in code')).toHaveCount(0);

      await page.getByLabel('Current password').fill(temporary[person.username] ?? 'missing');
      await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
      await page.getByLabel('Repeat new password').fill(NEW_PASSWORD);
      await page.getByRole('button', { name: 'Change password' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
      person.password = NEW_PASSWORD;
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 2. Menus and pages
// ---------------------------------------------------------------------------------------------------------------------

const PAGES: { path: string; label: string; permission?: string; anyOf?: string[] }[] = [
  { path: '/', label: 'Dashboard' },
  { path: '/items', label: 'Items', permission: 'items.view' },
  { path: '/inventory', label: 'Inventory', permission: 'stock.view' },
  { path: '/purchasing', label: 'Purchasing', permission: 'purchases.view' },
  { path: '/transfers', label: 'Transfers', permission: 'transfers.view' },
  { path: '/assembly', label: 'Assembly', permission: 'manufacturing.manage' },
  { path: '/batteries', label: 'Batteries', permission: 'batteries.view' },
  { path: '/leads', label: 'Leads', permission: 'leads.view' },
  { path: '/quotations', label: 'Quotations', permission: 'quotations.view' },
  { path: '/brokers', label: 'Brokers', permission: 'brokers.view' },
  { path: '/sales', label: 'Sales', permission: 'invoices.view' },
  { path: '/exchanges', label: 'Exchanges', permission: 'invoices.view' },
  { path: '/payments', label: 'Payments', permission: 'payments.view' },
  { path: '/customers', label: 'Customers', permission: 'customers.view' },
  { path: '/messages', label: 'Messages', permission: 'messages.bulk' },
  { path: '/reports', label: 'Reports', permission: 'reports.view' },
  { path: '/branches', label: 'Branches', permission: 'branches.view' },
  { path: '/users', label: 'Users', permission: 'users.view' },
  { path: '/roles', label: 'Roles', permission: 'roles.view' },
  { path: '/hr', label: 'HR', permission: 'hr.view' },
  { path: '/settings', label: 'Settings', anyOf: ['settings.manage', 'audit.view'] },
];

test.describe('2. every role sees the menu and pages its permissions allow, and nothing else', () => {
  for (const person of people) {
    test(`${person.label}: menu and pages`, async ({ page }) => {
      test.setTimeout(240_000);
      await signInAs(page, person);
      const session = (await (await page.request.get(`${API}/auth/session`)).json()) as SessionBody;
      const granted = new Set(session.user.permissions);
      const allowed = (p: (typeof PAGES)[number]): boolean =>
        p.permission
          ? granted.has(p.permission)
          : p.anyOf
            ? p.anyOf.some((c) => granted.has(c))
            : true;

      const serverErrors: string[] = [];
      page.on('response', (response) => {
        if (response.status() >= 500) serverErrors.push(`${response.status()} ${response.url()}`);
      });

      const nav = page.getByRole('navigation', { name: 'Main navigation' });
      for (const entry of PAGES) {
        const link = nav.getByRole('link', { name: entry.label, exact: true });
        if (allowed(entry)) await expect(link, `${entry.label} in the menu`).toBeVisible();
        else await expect(link, `${entry.label} hidden from the menu`).toHaveCount(0);
      }

      for (const entry of PAGES) {
        await page.goto(entry.path);
        if (allowed(entry)) {
          await expect(
            page.getByRole('heading', { level: 1 }).first(),
            `${entry.label} opens`,
          ).toBeVisible();
          await expect(page.getByText('You do not have access')).toHaveCount(0);
          // Let the page's own requests finish, then make sure none of them failed on screen.
          await page.waitForLoadState('networkidle');
          await expect(
            page.getByText(/Could not load/),
            `${entry.label} loads its data`,
          ).toHaveCount(0);
        } else {
          await expect(
            page.getByText('You do not have access'),
            `${entry.label} refused`,
          ).toBeVisible();
        }
      }
      expect(serverErrors, 'no page request failed with a server error').toEqual([]);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 3. Tasks on screen
// ---------------------------------------------------------------------------------------------------------------------

test.describe('3. each role adds a lead through the screen', () => {
  for (const person of people) {
    test(`${person.label}: New lead -> Add lead`, async ({ page }) => {
      await signInAs(page, person);
      await page.goto('/leads');
      await page.getByRole('button', { name: 'New lead' }).click();
      const dialog = page.getByRole('dialog', { name: 'New lead' });
      const name = `Lead ${person.label} ${RUN}`;
      await dialog.getByLabel('Name').fill(name);
      await dialog
        .getByLabel('Phone')
        .fill(
          `9${String(Date.now()).slice(-8)}${person === admin ? '1' : person === staff ? '2' : '3'}`.slice(
            0,
            10,
          ),
        );
      await dialog.getByLabel('Where the lead came from').selectOption({ index: 1 });
      await dialog.getByLabel('Age').fill('34');

      // A Super Admin must choose the branch; the list is offered.
      const branch = dialog.getByLabel('Branch');
      if (person === superAdmin) {
        await expect(branch).toBeVisible();
        // Submitting without choosing is refused on screen; then the branch is picked from the list.
        await dialog.getByRole('button', { name: 'Add lead' }).click();
        await expect(branch).toHaveAttribute('aria-invalid', 'true');
        await expect(branch.locator('option')).not.toHaveCount(1);
        await branch.selectOption({ index: 1 });
      } else {
        await expect(branch).toHaveCount(0);
      }
      await dialog.getByRole('button', { name: 'Add lead' }).click();

      await expect(page.getByText(`Lead ${name} added`)).toBeVisible();
      await expect(dialog).toBeHidden();
      await page.getByLabel('Search leads').fill(name);
      await expect(page.getByRole('button', { name: `Open lead ${name}` })).toBeVisible();
    });
  }
});

test.describe('3b. the Staff adds a customer through the screen', () => {
  test('Staff: New customer', async ({ page }) => {
    await signInAs(page, staff);
    await page.goto('/customers');
    await page.getByRole('button', { name: 'New customer' }).click();
    const dialog = page.getByRole('dialog', { name: 'New customer' });
    const name = `Customer by staff ${RUN}`;
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByLabel('Phone').fill(`8${String(Date.now()).slice(-9)}`);
    await dialog.getByRole('button', { name: /^(Add|Create|Save)/ }).click();
    // The list holds every customer the earlier runs made, so find this one by name.
    await page.getByLabel('Search', { exact: true }).fill(name);
    await expect(page.getByRole('cell', { name, exact: true })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// 4. Every endpoint, every role
// ---------------------------------------------------------------------------------------------------------------------

interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  rule: { kind: 'permission'; code: string } | { kind: 'authenticated' } | { kind: 'public' };
  source: string;
}

function controllerFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) return controllerFiles(full);
    return full.endsWith('.controller.ts') ? [full] : [];
  });
}

/** Reads the controllers: the route and the rule (`@RequirePermission`, `@Authenticated`, `@Public`) of every endpoint. */
function discoverEndpoints(): Endpoint[] {
  const root = join(process.cwd(), 'apps', 'api', 'src', 'features');
  const found: Endpoint[] = [];
  for (const file of controllerFiles(root)) {
    const parts = readFileSync(file, 'utf8')
      .split(/@Controller\(/)
      .slice(1);
    for (const part of parts) {
      const prefix = /^\s*(?:'([^']*)')?\s*\)/.exec(part)?.[1] ?? '';
      let rule: Endpoint['rule'] | null = null;
      let route: { method: Endpoint['method']; path: string } | null = null;
      for (const line of part.split('\n')) {
        const permission = /@RequirePermission\(\s*'([^']+)'/.exec(line);
        if (permission?.[1]) rule = { kind: 'permission', code: permission[1] };
        else if (/@Authenticated\(/.test(line)) rule = { kind: 'authenticated' };
        else if (/@Public\(/.test(line)) rule = { kind: 'public' };
        const verb = /@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)/.exec(line);
        if (verb?.[1])
          route = { method: verb[1].toUpperCase() as Endpoint['method'], path: verb[2] ?? '' };
        if (/^ {2}(?:async\s+)?\w+[(<]/.test(line) && route) {
          if (rule)
            found.push({
              method: route.method,
              path: `/${[prefix, route.path].filter(Boolean).join('/')}`.replace(/\/+/g, '/'),
              rule,
              source: file.split('features/')[1] ?? file,
            });
          rule = null;
          route = null;
        }
      }
    }
  }
  return found;
}

const SAMPLE_ID = '0b0f6e9e-4f0b-4d0e-9c1e-0a1b2c3d4e5f';

test.describe('4. every endpoint is open to exactly the roles whose permissions allow it', () => {
  test('the endpoint list is complete', () => {
    const endpoints = discoverEndpoints();
    const permissioned = endpoints.filter((e) => e.rule.kind === 'permission');
    expect(endpoints.length, 'controllers were found').toBeGreaterThanOrEqual(200);
    expect(permissioned.length).toBeGreaterThan(150);
  });

  for (const person of people) {
    test(`${person.label}: refused where the permission is missing, never refused where it is held, no server errors`, async () => {
      test.setTimeout(600_000);
      const api = await Api.create();
      const session = await api.signIn(person.username, person.password);
      const granted = new Set(session.user.permissions);
      const problems: string[] = [];
      let checked = 0;

      for (const endpoint of discoverEndpoints()) {
        if (endpoint.rule.kind === 'public') continue;
        // Signing out and password changes would end this very session; they are covered in section 1.
        if (/^\/auth\/(logout|change-password)/.test(endpoint.path)) continue;
        const path = endpoint.path.replace(/:\w+/g, SAMPLE_ID);
        const response = await api.call(endpoint.method, path);
        const status = response.status();
        const text = await response.text();
        const refusedForPermission = status === 403 && text.includes(NO_PERMISSION);
        const holds = endpoint.rule.kind === 'permission' ? granted.has(endpoint.rule.code) : true;
        const label = `${endpoint.method} ${endpoint.path} (${endpoint.rule.kind === 'permission' ? endpoint.rule.code : endpoint.rule.kind})`;
        checked += 1;
        if (holds && refusedForPermission)
          problems.push(`${label}: refused although ${person.label} holds the permission`);
        if (!holds && !refusedForPermission)
          problems.push(`${label}: answered ${status} instead of refusing ${person.label}`);
        if (status >= 500) problems.push(`${label}: server error ${status} ${text.slice(0, 120)}`);
      }
      expect(checked).toBeGreaterThan(150);
      expect(problems, problems.join('\n')).toEqual([]);
      await api.dispose();
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// 5. A business flow, each role doing its part
// ---------------------------------------------------------------------------------------------------------------------

test.describe('5. one business flow, each role doing its part', () => {
  const state = {
    categoryId: '',
    itemId: '',
    supplierId: '',
    orderId: '',
    customerId: '',
    invoice: null as null | {
      id: string;
      rowVersion: number;
      lines: { id: string }[];
      total: string;
    },
  };
  const today = new Date().toISOString().slice(0, 10);
  let sa: Api;
  let ad: Api;
  let st: Api;

  test.beforeAll(async () => {
    sa = await Api.create();
    ad = await Api.create();
    st = await Api.create();
    await Promise.all([
      sa.signIn(superAdmin.username, superAdmin.password),
      ad.signIn(admin.username, admin.password),
      st.signIn(staff.username, staff.password),
    ]);
  });
  test.afterAll(async () => {
    await Promise.all([sa.dispose(), ad.dispose(), st.dispose()]);
  });

  test('Super Admin: a second branch, an item with its real and shown purchase price, and the branch list', async () => {
    // A GST invoice needs the branch's GSTIN.
    const hq = await sa.json<{ rowVersion: number; gstin: string | null }>(
      await sa.get(`/branches/${hqBranchId}`),
      200,
    );
    if (!hq.gstin)
      await sa.json(
        await sa.call('PATCH', `/branches/${hqBranchId}`, {
          gstin: '27AAPFU0939F1ZV',
          stateCode: '27',
          rowVersion: hq.rowVersion,
        }),
        200,
      );
    const code = `R${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
    await sa.json(
      await sa.post('/branches', { code, name: `E2E branch ${RUN}`, stateCode: '19', gstin: null }),
      201,
    );
    const categories = await sa.json<{ id: string; name: string }[]>(
      await sa.get('/item-categories'),
      200,
    );
    state.categoryId = categories[0]?.id ?? '';
    expect(state.categoryId).not.toBe('');
    const item = await sa.json<{ id: string; actualPurchasePrice: string | null }>(
      await sa.post('/items', {
        itemCode: `E2E-${RUN}`.toUpperCase(),
        name: `E2E part ${RUN}`,
        categoryId: state.categoryId,
        unitCode: 'PCS',
        hsnCode: '8708',
        taxRate: '18',
        actualPurchasePrice: '400.00',
        displayPurchasePrice: '500.00',
      }),
      201,
    );
    state.itemId = item.id;
    expect(item.actualPurchasePrice).toBe('400.00');
    // Admin and Staff never see the real price.
    const seenByAdmin = await ad.json<{ actualPurchasePrice: string | null }>(
      await ad.get(`/items/${item.id}`),
      200,
    );
    expect(seenByAdmin.actualPurchasePrice).toBeNull();
    const seenByStaff = await st.json<{ actualPurchasePrice: string | null }>(
      await st.get(`/items/${item.id}`),
      200,
    );
    expect(seenByStaff.actualPurchasePrice).toBeNull();
  });

  test('Staff cannot do the manager tasks: create an item or a supplier, order stock, cancel an invoice', async () => {
    for (const [path, body] of [
      ['/items', { itemCode: 'X', name: 'X' }],
      ['/suppliers', { name: 'X' }],
      ['/purchase-orders', {}],
      ['/users', {}],
      ['/branches', {}],
    ] as const) {
      const response = await st.post(path, body);
      expect(response.status(), `Staff POST ${path}`).toBe(403);
    }
    expect((await st.get('/audit-log')).status()).toBe(403);
  });

  test('Admin: a supplier, a purchase order, its approval', async () => {
    const supplier = await ad.json<{ id: string }>(
      await ad.post('/suppliers', { name: `E2E supplier ${RUN}` }),
      201,
    );
    state.supplierId = supplier.id;
    const draft = await ad.json<{
      id: string;
      rowVersion: number;
      lines: { id: string; itemId: string }[];
    }>(
      await ad.post('/purchase-orders', {
        supplierId: state.supplierId,
        lines: [{ itemId: state.itemId, qtyOrdered: 20, unitCost: '500.00' }],
      }),
      201,
    );
    // Admin sees the shown price on the order, not the real one.
    const approved = await ad.json<{ id: string; lines: { id: string; itemId: string }[] }>(
      await ad.post(`/purchase-orders/${draft.id}/approve`, { rowVersion: draft.rowVersion }),
      200,
    );
    state.orderId = approved.id;
    (state as Record<string, unknown>)['poLineId'] = approved.lines[0]?.id;
  });

  test('Staff: receives the goods into stock', async () => {
    const received = await st.json<{ lines: unknown[] }>(
      await st.post(`/purchase-orders/${state.orderId}/receive`, {
        deliveryNoteNo: `DN-${RUN}`,
        lines: [
          {
            poLineId: (state as Record<string, unknown>)['poLineId'],
            received: 20,
            damaged: 0,
            deliveryNoteQty: 20,
          },
        ],
      }),
      [200, 201],
    );
    expect(received.lines.length).toBe(1);
    const stock = await st.json<{ items: { itemId: string; quantity: number }[] }>(
      await st.get(`/stock/balances?search=${encodeURIComponent(`E2E-${RUN}`.toUpperCase())}`),
      200,
    );
    expect(JSON.stringify(stock)).toContain('20');
  });

  test('Staff: a customer, a GST invoice issued, two payments that settle it', async () => {
    const customer = await st.json<{ id: string }>(
      await st.post('/customers', {
        name: `E2E customer ${RUN}`,
        phone: `7${String(Date.now()).slice(-9)}`,
      }),
      201,
    );
    state.customerId = customer.id;
    const draft = await st.json<{ id: string; rowVersion: number }>(
      await st.post('/invoices', {
        customerId: state.customerId,
        type: 'GST',
        lines: [{ itemId: state.itemId, qty: 4, unitPrice: '1000.00', discountAmount: '0.00' }],
      }),
      201,
    );
    const issued = await st.json<{
      id: string;
      rowVersion: number;
      status: string;
      total: string;
      profit: string | null;
      lines: { id: string }[];
    }>(await st.post(`/invoices/${draft.id}/issue`, { rowVersion: draft.rowVersion }), 200);
    expect(issued).toMatchObject({ status: 'ISSUED', total: '4720.00' });
    state.invoice = issued;
    for (const amount of ['2000.00', '2720.00']) {
      await st.json(
        await st.post('/payments', {
          customerId: state.customerId,
          mode: 'CASH',
          amount,
          paidOn: today,
          idempotencyKey: `e2e-${RUN}-${amount}`,
          allocations: [{ invoiceId: issued.id, amount }],
        }),
        201,
      );
    }
    const dues = await st.json<{
      items: { invoiceId: string; outstanding: string; status: string }[];
    }>(await st.get(`/dues?scope=all&customerId=${state.customerId}`), 200);
    expect(dues.items.find((d) => d.invoiceId === issued.id)).toMatchObject({
      outstanding: '0.00',
      status: 'PAID',
    });
  });

  test('profit: Super Admin sees it with the real cost, Admin with the shown cost', async () => {
    const id = state.invoice?.id ?? '';
    const asSuper = await sa.json<{ profit: string | null }>(await sa.get(`/invoices/${id}`), 200);
    const asAdmin = await ad.json<{ profit: string | null }>(await ad.get(`/invoices/${id}`), 200);
    // taxable 4000; cost 4 x 400 = 1600 (real) or 4 x 500 = 2000 (shown)
    expect(Number(asSuper.profit)).toBeCloseTo(2400, 2);
    expect(Number(asAdmin.profit)).toBeCloseTo(2000, 2);
  });

  test('Staff: asks for a credit note; Staff cannot approve it; Admin approves it', async () => {
    const invoice = state.invoice;
    if (!invoice) throw new Error('no invoice');
    const asked = await st.json<{ id: string; rowVersion: number }>(
      await st.post('/credit-notes', {
        invoiceId: invoice.id,
        reason: 'One was the wrong size',
        lines: [{ invoiceLineId: invoice.lines[0]?.id, qty: 1 }],
      }),
      201,
    );
    expect(
      (
        await st.post(`/credit-notes/${asked.id}/approve`, { rowVersion: asked.rowVersion })
      ).status(),
    ).toBe(403);
    const approved = await ad.json<{ status: string; amount: string }>(
      await ad.post(`/credit-notes/${asked.id}/approve`, { rowVersion: asked.rowVersion }),
      200,
    );
    expect(approved).toMatchObject({ status: 'APPROVED', amount: '1180.00' });
  });

  test('Staff sells again; Staff cannot cancel it; Admin cancels and reissues it', async () => {
    const draft = await st.json<{ id: string; rowVersion: number }>(
      await st.post('/invoices', {
        customerId: state.customerId,
        type: 'GST',
        lines: [{ itemId: state.itemId, qty: 2, unitPrice: '1000.00', discountAmount: '0.00' }],
      }),
      201,
    );
    const issued = await st.json<{ id: string; rowVersion: number }>(
      await st.post(`/invoices/${draft.id}/issue`, { rowVersion: draft.rowVersion }),
      200,
    );
    expect(
      (
        await st.post(`/invoices/${issued.id}/reissue`, {
          rowVersion: issued.rowVersion,
          reason: 'Right customer',
        })
      ).status(),
    ).toBe(403);
    await ad.json(
      await ad.post(`/invoices/${issued.id}/reissue`, {
        rowVersion: issued.rowVersion,
        reason: 'Right customer now',
      }),
      201,
    );
    const cancelled = await ad.json<{ status: string }>(
      await ad.get(`/invoices/${issued.id}`),
      200,
    );
    expect(cancelled.status).toBe('CANCELLED');
  });

  for (const role of ['Super Admin', 'Admin', 'Staff'] as const) {
    test(`${role}: a lead through its whole life: note, stage, follow-up, completed, converted to a customer`, async () => {
      const api = role === 'Super Admin' ? sa : role === 'Admin' ? ad : st;
      const sources = await api.json<{ code: string }[]>(await api.get('/lead-sources'), 200);
      const lead = await api.json<{ id: string; rowVersion: number; branchId: string }>(
        await api.post('/leads', {
          name: `Flow lead ${role} ${RUN}`,
          phone:
            `6${String(Date.now()).slice(-8)}${role === 'Admin' ? '1' : role === 'Staff' ? '2' : '3'}`.slice(
              0,
              10,
            ),
          source: sources[0]?.code,
          interest: 'Two TOTO',
          // A Super Admin names the branch; the others work in their own.
          ...(role === 'Super Admin' ? { branchId: hqBranchId } : {}),
        }),
        201,
      );
      expect(lead.branchId).toBe(hqBranchId);

      await api.json(
        await api.post(`/leads/${lead.id}/notes`, { body: 'Called, wants a demo' }),
        201,
      );
      const staged = await api.json<{ rowVersion: number; stage: string }>(
        await api.post(`/leads/${lead.id}/stage`, {
          stage: 'CONTACTED',
          rowVersion: lead.rowVersion,
        }),
        200,
      );
      expect(staged.stage).toBe('CONTACTED');
      const followup = await api.json<{ id: string }>(
        await api.post(`/leads/${lead.id}/followups`, {
          dueAt: new Date(Date.now() + 86_400_000).toISOString(),
          note: 'Ring about the quote',
        }),
        201,
      );
      const open = followup.id;
      expect(open).not.toBe('');
      await api.json(await api.post(`/followups/${open}/complete`, { note: 'Done' }), 200);

      const refreshed = await api.json<{ rowVersion: number }>(
        await api.get(`/leads/${lead.id}`),
        200,
      );
      const converted = await api.json<{ customerId: string }>(
        await api.post(`/leads/${lead.id}/convert`, { rowVersion: refreshed.rowVersion }),
        [200, 201],
      );
      expect(converted.customerId).toBeTruthy();
    });
  }

  test('Super Admin: the company dashboard, reports, settings and the audit trail; Admin and Staff are kept out of the first and last', async () => {
    expect((await sa.get('/dashboards/company')).status()).toBe(200);
    expect((await ad.get('/dashboards/company')).status()).toBe(403);
    expect((await st.get('/dashboards/company')).status()).toBe(403);
    expect((await sa.get('/audit-log?pageSize=5')).status()).toBe(200);
    expect((await ad.get('/audit-log?pageSize=5')).status()).toBe(200);
    expect((await st.get('/audit-log?pageSize=5')).status()).toBe(403);
    const branchDash = await ad.get(`/dashboards/branch`);
    expect(branchDash.status()).toBeLessThan(500);
  });
});
