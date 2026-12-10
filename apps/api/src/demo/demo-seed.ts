import { DEMO_ACCOUNTS } from '@erp/contracts';
import type { DemoRole } from '@erp/contracts';
import argon2 from 'argon2';
import type { PrismaService } from '../common/prisma/prisma.service.js';

/** The password of the three demo accounts. They exist only in a demo edition. */
export const DEMO_PASSWORD = 'Demo@Pass#2026';
const MARKER_ITEM = 'DEMO-TOTO-01';

type Json = Record<string, unknown>;

export interface DemoSeedSummary {
  skipped: boolean;
  steps: { name: string; ok: boolean; detail?: string }[];
}

/** A small HTTP client for the API's own address. It carries the session cookie and the CSRF token. */
class Api {
  private cookie = '';
  private csrf = '';
  constructor(
    private readonly base: string,
    private readonly origin: string,
  ) {}

  async login(role: DemoRole): Promise<void> {
    const response = await fetch(`${this.base}/auth/demo-login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: this.origin },
      body: JSON.stringify({ role }),
    });
    if (!response.ok) throw new Error(`demo login failed: ${response.status}`);
    const setCookie = response.headers.getSetCookie();
    this.cookie = setCookie.map((value) => value.split(';')[0]).join('; ');
    this.csrf = ((await response.json()) as { csrfToken: string }).csrfToken;
  }

  async call<T = Json>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${this.base}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: this.origin,
        cookie: this.cookie,
        'x-csrf-token': this.csrf,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok)
      throw new Error(`${method} ${path} -> ${response.status} ${text.slice(0, 400)}`);
    return (text ? JSON.parse(text) : {}) as T;
  }

  post<T = Json>(path: string, body?: unknown): Promise<T> {
    return this.call<T>('POST', path, body ?? {});
  }
  get<T = Json>(path: string): Promise<T> {
    return this.call<T>('GET', path);
  }
}

function rows(data: unknown): Json[] {
  const value = data as { items?: Json[]; data?: Json[] };
  return value.items ?? value.data ?? [];
}

/** A GSTIN with a correct check character, for the demo head office. */
function gstinFor(stateCode: string, pan: string): string {
  const body = `${stateCode}${pan}1Z`;
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  [...body].forEach((char, index) => {
    const product = chars.indexOf(char) * (index % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  });
  return `${body}${chars[(36 - (sum % 36)) % 36] ?? '0'}`;
}

const today = new Date();
function day(offset: number): string {
  const date = new Date(today.getTime() + offset * 86_400_000);
  return date.toISOString().slice(0, 10);
}
function at(offsetDays: number, hour = 11): string {
  const date = new Date(today.getTime() + offsetDays * 86_400_000);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
}

async function ensureUsers(prisma: PrismaService, branchIds: string[]): Promise<void> {
  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  const plan: { role: DemoRole; branches: string[]; fullName: string }[] = [
    { role: 'SUPER_ADMIN', branches: branchIds, fullName: 'Demo Super Admin' },
    { role: 'ADMIN', branches: branchIds, fullName: 'Demo Admin' },
    { role: 'STAFF', branches: branchIds.slice(0, 1), fullName: 'Demo Staff' },
  ];
  for (const entry of plan) {
    const username = DEMO_ACCOUNTS[entry.role].username;
    const role = await prisma.role.findFirstOrThrow({ where: { tier: entry.role } });
    const existing = await prisma.user.findFirst({
      where: { username: { equals: username, mode: 'insensitive' } },
    });
    const user =
      existing ??
      (await prisma.user.create({
        data: {
          username,
          email: `${username.replace('.', '-')}@demo.example`,
          fullName: entry.fullName,
          passwordHash,
          mustChangePassword: false,
          passwordChangedAt: new Date(),
        },
      }));
    if (existing) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          mustChangePassword: false,
          status: 'ACTIVE',
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
    }
    await prisma.userRole.createMany({
      data: [{ userId: user.id, roleId: role.id }],
      skipDuplicates: true,
    });
    await prisma.userBranch.createMany({
      data: entry.branches.map((branchId) => ({ userId: user.id, branchId })),
      skipDuplicates: true,
    });
  }
}

/**
 * Creates the three demo accounts and, once, a full set of demo data. The data goes in through the API's own
 * endpoints, so stock, money, numbering and approvals are exactly what real use would produce.
 */
export async function seedDemo(
  prisma: PrismaService,
  options: { baseUrl: string; origin: string; usersOnly?: boolean; log: (message: string) => void },
): Promise<DemoSeedSummary> {
  const summary: DemoSeedSummary = { skipped: false, steps: [] };
  const step = async (name: string, run: () => Promise<unknown>): Promise<void> => {
    try {
      await run();
      summary.steps.push({ name, ok: true });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      summary.steps.push({ name, ok: false, detail });
      options.log(`demo seed step "${name}" failed: ${detail}`);
    }
  };

  const hq = await prisma.branch.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!hq)
    throw new Error('Run the base seed first (pnpm db:seed): there is no head-office branch');
  await ensureUsers(prisma, [hq.id]);
  if (options.usersOnly) {
    summary.skipped = true;
    return summary;
  }

  if (await prisma.item.findFirst({ where: { itemCode: MARKER_ITEM } })) {
    summary.skipped = true;
    return summary;
  }

  const api = new Api(options.baseUrl, options.origin);
  await api.login('SUPER_ADMIN');

  await step('head office GSTIN', async () => {
    const branch = rows(await api.get('/branches')).find((b) => b.id === hq.id);
    if (branch && !branch.gstin)
      await api.call('PATCH', `/branches/${hq.id}`, {
        gstin: gstinFor(hq.stateCode ?? '19', 'AABCB1234F'),
        rowVersion: branch.rowVersion,
      });
  });

  // ---- Second branch (the demo admin works across both) -------------------------------------------------------
  let branch2Id = '';
  await step('second branch', async () => {
    const existing = rows(await api.get('/branches')).find((b) => b.code === 'BBSR');
    const made: Json =
      existing ??
      (await api.post('/branches', {
        code: 'BBSR',
        name: 'Bhubaneswar Showroom',
        stateCode: '21',
        gstin: null,
      }));
    branch2Id = String(made.id);
    for (const username of [DEMO_ACCOUNTS.ADMIN.username]) {
      const user = await prisma.user.findFirst({ where: { username } });
      if (user)
        await prisma.userBranch.createMany({
          data: [{ userId: user.id, branchId: branch2Id }],
          skipDuplicates: true,
        });
    }
    const superUser = await prisma.user.findFirst({
      where: { username: DEMO_ACCOUNTS.SUPER_ADMIN.username },
    });
    if (superUser)
      await prisma.userBranch.createMany({
        data: [{ userId: superUser.id, branchId: branch2Id }],
        skipDuplicates: true,
      });
  });
  const hqId = hq.id;

  // ---- Items ----------------------------------------------------------------------------------------------------
  const categories = new Map(
    (await prisma.itemCategory.findMany()).map((c) => [c.name, c.id] as const),
  );
  const cat = (name: string): string => {
    const id = categories.get(name);
    if (!id) throw new Error(`category ${name} missing`);
    return id;
  };
  const items = new Map<string, string>();
  const itemPlan: Json[] = [
    {
      itemCode: MARKER_ITEM,
      name: 'TOTO E-Rickshaw Passenger (Standard)',
      categoryId: cat('TOTO Vehicles'),
      unitCode: 'PCS',
      hsnCode: '8703',
      taxRate: '5',
      reorderLevel: 2,
      isSerialized: true,
      actualPurchasePrice: '118000',
      displayPurchasePrice: '125000',
    },
    {
      itemCode: 'DEMO-TOTO-02',
      name: 'TOTO E-Rickshaw Loader (Cargo)',
      categoryId: cat('TOTO Vehicles'),
      unitCode: 'PCS',
      hsnCode: '8703',
      taxRate: '5',
      reorderLevel: 1,
      isSerialized: true,
      actualPurchasePrice: '132000',
      displayPurchasePrice: '138000',
    },
    {
      itemCode: 'DEMO-BAT-01',
      name: 'Lead-acid Battery 12V 150Ah',
      categoryId: cat('Lead-acid batteries'),
      unitCode: 'PCS',
      hsnCode: '8507',
      taxRate: '18',
      reorderLevel: 4,
      isSerialized: true,
      actualPurchasePrice: '9800',
      displayPurchasePrice: '10200',
    },
    {
      itemCode: 'DEMO-BAT-02',
      name: 'Lithium-ion Battery 60V 100Ah',
      categoryId: cat('Lithium-ion batteries'),
      unitCode: 'PCS',
      hsnCode: '8507',
      taxRate: '18',
      reorderLevel: 2,
      isSerialized: true,
      actualPurchasePrice: '42000',
      displayPurchasePrice: '45000',
    },
    {
      itemCode: 'DEMO-MOT-01',
      name: 'BLDC Hub Motor 1000W',
      categoryId: cat('Motors and Controllers'),
      unitCode: 'PCS',
      hsnCode: '8501',
      taxRate: '18',
      reorderLevel: 3,
      isSerialized: false,
      actualPurchasePrice: '6500',
      displayPurchasePrice: '7000',
    },
    {
      itemCode: 'DEMO-CTL-01',
      name: 'Motor Controller 48V/60V',
      categoryId: cat('Motors and Controllers'),
      unitCode: 'PCS',
      hsnCode: '8501',
      taxRate: '18',
      reorderLevel: 3,
      isSerialized: false,
      actualPurchasePrice: '2200',
      displayPurchasePrice: '2400',
    },
    {
      itemCode: 'DEMO-CHG-01',
      name: 'Battery Charger 60V 10A',
      categoryId: cat('Chargers'),
      unitCode: 'PCS',
      hsnCode: '8504',
      taxRate: '18',
      reorderLevel: 5,
      isSerialized: false,
      actualPurchasePrice: '1800',
      displayPurchasePrice: '1950',
    },
    {
      itemCode: 'DEMO-TYR-01',
      name: 'Tyre 4.00-8 with Tube',
      categoryId: cat('Tyres and tubes'),
      unitCode: 'PCS',
      hsnCode: '4011',
      taxRate: '18',
      reorderLevel: 10,
      isSerialized: false,
      actualPurchasePrice: '1450',
      displayPurchasePrice: '1550',
    },
    {
      itemCode: 'DEMO-BRK-01',
      name: 'Brake Shoe Set',
      categoryId: cat('Brakes and suspension'),
      unitCode: 'SET',
      hsnCode: '8708',
      taxRate: '18',
      reorderLevel: 10,
      isSerialized: false,
      actualPurchasePrice: '320',
      displayPurchasePrice: '350',
    },
    {
      itemCode: 'DEMO-WIR-01',
      name: 'Wiring Harness Complete',
      categoryId: cat('Electrical and wiring'),
      unitCode: 'SET',
      hsnCode: '8708',
      taxRate: '18',
      reorderLevel: 4,
      isSerialized: false,
      actualPurchasePrice: '950',
      displayPurchasePrice: '1000',
    },
    {
      itemCode: 'DEMO-ACC-01',
      name: 'LED Headlight',
      categoryId: cat('Accessories'),
      unitCode: 'PCS',
      hsnCode: '8512',
      taxRate: '18',
      reorderLevel: 6,
      isSerialized: false,
      actualPurchasePrice: '420',
      displayPurchasePrice: '450',
    },
  ];
  await step('items', async () => {
    for (const body of itemPlan) {
      const made = await api.post('/items', { ...body, generateBarcode: true });
      items.set(String(body.itemCode), String(made.id));
    }
  });

  // ---- Suppliers, purchase order, receiving -------------------------------------------------------------------
  let supplierId = '';
  await step('suppliers', async () => {
    supplierId = String(
      (
        await api.post('/suppliers', {
          name: 'Eastern EV Components Pvt Ltd',
          phone: '9437000001',
          stateCode: '21',
          gstin: null,
        })
      ).id,
    );
    await api.post('/suppliers', {
      name: 'Sai Battery House',
      phone: '9437000002',
      stateCode: '21',
      gstin: null,
    });
  });

  const serialsFor = new Map<string, string[]>();
  const serialList = (prefix: string, count: number): string[] =>
    Array.from({ length: count }, (_, index) => `${prefix}${String(index + 1).padStart(4, '0')}`);
  serialsFor.set(MARKER_ITEM, serialList('TOTO-STD-', 6));
  serialsFor.set('DEMO-TOTO-02', serialList('TOTO-LDR-', 3));
  serialsFor.set('DEMO-BAT-01', serialList('LAB-150-', 6));
  serialsFor.set('DEMO-BAT-02', serialList('LIB-100-', 3));

  await step('purchase order and goods receipt', async () => {
    const costs: Record<string, string> = Object.fromEntries(
      itemPlan.map((p) => [String(p.itemCode), String(p.actualPurchasePrice)]),
    );
    const qtys: Record<string, number> = {
      [MARKER_ITEM]: 6,
      'DEMO-TOTO-02': 3,
      'DEMO-BAT-01': 6,
      'DEMO-BAT-02': 3,
      'DEMO-MOT-01': 8,
      'DEMO-CTL-01': 8,
      'DEMO-CHG-01': 12,
      'DEMO-TYR-01': 30,
      'DEMO-BRK-01': 40,
      'DEMO-WIR-01': 12,
      'DEMO-ACC-01': 25,
    };
    const po = await api.post('/purchase-orders', {
      branchId: hqId,
      supplierId,
      orderDate: day(-20),
      lines: Object.entries(qtys).map(([code, qtyOrdered]) => ({
        itemId: items.get(code),
        qtyOrdered,
        unitCost: costs[code],
      })),
    });
    const approved =
      po.status === 'DRAFT' || po.status === 'PENDING_APPROVAL'
        ? await api.post(`/purchase-orders/${String(po.id)}/approve`, { rowVersion: po.rowVersion })
        : po;
    const poId = String(approved.id);
    const detail = (await api.get(`/purchase-orders/${poId}`)) as Json;
    const poLines = detail.lines as Json[];
    await api.post(`/purchase-orders/${poId}/receive`, {
      deliveryNoteNo: 'DN-DEMO-0001',
      note: 'Demo opening stock',
      wrongItems: [],
      lines: poLines.map((line) => {
        const code = String(line.itemCode);
        const serials = serialsFor.get(code);
        return serials
          ? {
              poLineId: line.id,
              serials: serials.map((serialNo) => ({
                serialNo,
                damaged: false,
                ...(code.startsWith('DEMO-BAT')
                  ? { manufacturedOn: day(-60), expiryOn: day(600), warrantyMonths: 12 }
                  : {}),
              })),
              damaged: 0,
            }
          : { poLineId: line.id, received: Number(line.qtyOrdered), damaged: 0 };
      }),
    });
  });

  // ---- Customers and leads ------------------------------------------------------------------------------------
  const customers: string[] = [];
  await step('customers', async () => {
    const people: Json[] = [
      {
        name: 'Ramesh Behera',
        phone: '9437100001',
        address: 'Station Road, Siliguri',
        stateCode: '19',
      },
      {
        name: 'Sunita Mohanty',
        phone: '9437100002',
        address: 'Unit 4, Kolkata',
        stateCode: '19',
        email: 'sunita@example.com',
      },
      {
        name: 'Jagannath Auto Traders',
        phone: '9437100003',
        address: 'Market Complex, Puri',
        stateCode: '21',
      },
      { name: 'Prakash Das', phone: '9437100004', address: 'Balasore', stateCode: '21' },
      { name: 'Kalpana Sahoo', phone: '9437100005', address: 'Berhampur', stateCode: '21' },
    ];
    for (const person of people) customers.push(String((await api.post('/customers', person)).id));
  });

  await step('leads and follow-ups', async () => {
    const leadPlan: Json[] = [
      {
        name: 'Bijay Nayak',
        phone: '9437200001',
        source: 'WALK_IN',
        interest: 'E-rickshaw passenger, 2 units',
        age: 38,
      },
      {
        name: 'Manoj Patra',
        phone: '9437200002',
        source: 'PHONE',
        interest: 'Lithium battery replacement',
        age: 45,
      },
      {
        name: 'Smita Rout',
        phone: '9437200003',
        source: 'REFERRAL',
        interest: 'Cargo loader for vegetable market',
        age: 33,
      },
      {
        name: 'Dillip Jena',
        phone: '9437200004',
        source: 'SOCIAL_MEDIA',
        interest: 'Spare parts for fleet of 5',
        age: 52,
      },
    ];
    const staff = await prisma.user.findFirst({
      where: { username: DEMO_ACCOUNTS.STAFF.username },
    });
    let n = 0;
    for (const lead of leadPlan) {
      const made = await api.post('/leads', {
        ...lead,
        branchId: hqId,
        assignedTo: staff?.id ?? null,
        note: 'Created by the demo data',
      });
      await api.post(`/leads/${String(made.id)}/followups`, {
        dueAt: at(n + 1),
        note: 'Call back with the price',
      });
      n += 1;
    }
  });

  // ---- Quotation -------------------------------------------------------------------------------------------------
  await step('quotation', async () => {
    const units = rows(
      await api.get(
        `/stock/serial-units?itemId=${items.get('DEMO-TOTO-02')}&branchId=${hqId}&state=AVAILABLE`,
      ),
    );
    void units;
    await api.post('/quotations', {
      branchId: hqId,
      customerId: customers[2],
      type: 'GST',
      validUntil: day(15),
      lines: [{ itemId: items.get('DEMO-TOTO-02'), qty: 1, unitPrice: '165000.00' }],
    });
  });

  // ---- Invoices and payments -----------------------------------------------------------------------------------
  const availableUnit = async (code: string): Promise<string> => {
    const list = rows(
      await api.get(
        `/stock/serial-units?itemId=${items.get(code)}&branchId=${hqId}&state=AVAILABLE`,
      ),
    );
    const first = list[0];
    if (!first) throw new Error(`no available unit of ${code}`);
    return String(first.id);
  };
  const invoice = async (
    customerId: string,
    type: 'GST' | 'NON_GST',
    lines: Json[],
    dueOffset: number | null,
  ): Promise<Json> => {
    const draft = await api.post('/invoices', {
      branchId: hqId,
      customerId,
      type,
      lines,
      dueDate: dueOffset === null ? null : day(dueOffset),
    });
    return api.post(`/invoices/${String(draft.id)}/issue`, { rowVersion: draft.rowVersion });
  };
  const pay = (
    customerId: string,
    amount: string,
    mode: string,
    key: string,
    invoiceId?: string,
  ): Promise<Json> =>
    api.post('/payments', {
      branchId: hqId,
      customerId,
      mode,
      amount,
      paidOn: day(-2),
      idempotencyKey: `demo-${key}`,
      ...(invoiceId ? { allocations: [{ invoiceId, amount }] } : { allocateAutomatically: true }),
    });

  let invoiceForTradeIn = '';
  await step('invoices and payments', async () => {
    // 1. A GST vehicle sale, paid in full.
    const a = await invoice(
      customers[0]!,
      'GST',
      [
        {
          itemId: items.get(MARKER_ITEM),
          qty: 1,
          unitPrice: '145000.00',
          serialUnitId: await availableUnit(MARKER_ITEM),
        },
      ],
      null,
    );
    invoiceForTradeIn = String(a.id);
    await pay(
      customers[0]!,
      String(a.total ?? a.grandTotal ?? '152250.00'),
      'UPI',
      'inv-a',
      String(a.id),
    );
    // 2. A parts sale without GST, paid in cash.
    const b = await invoice(
      customers[1]!,
      'NON_GST',
      [
        { itemId: items.get('DEMO-TYR-01'), qty: 2, unitPrice: '1800.00' },
        { itemId: items.get('DEMO-BRK-01'), qty: 2, unitPrice: '420.00' },
      ],
      null,
    );
    await pay(customers[1]!, '4440.00', 'CASH', 'inv-b', String(b.id));
    // 3. A battery sale with only part paid, so it shows under dues.
    const c = await invoice(
      customers[2]!,
      'GST',
      [
        {
          itemId: items.get('DEMO-BAT-01'),
          qty: 1,
          unitPrice: '12500.00',
          serialUnitId: await availableUnit('DEMO-BAT-01'),
        },
      ],
      7,
    );
    await pay(customers[2]!, '5000.00', 'BANK_TRANSFER', 'inv-c', String(c.id));
    // 4. An unpaid parts invoice that is overdue.
    await invoice(
      customers[3]!,
      'NON_GST',
      [
        { itemId: items.get('DEMO-CHG-01'), qty: 1, unitPrice: '2400.00' },
        { itemId: items.get('DEMO-ACC-01'), qty: 2, unitPrice: '600.00' },
      ],
      15,
    );
    // 5. A draft left open for the user to finish.
    await api.post('/invoices', {
      branchId: hqId,
      customerId: customers[4],
      type: 'GST',
      lines: [{ itemId: items.get('DEMO-MOT-01'), qty: 1, unitPrice: '8500.00' }],
      dueDate: null,
    });
  });

  // ---- Stock: a pending adjustment and a pending transfer ------------------------------------------------------
  await step('stock adjustment (pending)', async () => {
    await api.post('/stock/adjustments', {
      branchId: hqId,
      itemId: items.get('DEMO-WIR-01'),
      kind: 'OUT',
      state: 'AVAILABLE',
      qty: 1,
      reason: 'One harness found rat-chewed in the godown',
    });
  });
  await step('transfer (pending)', async () => {
    if (!branch2Id) throw new Error('second branch missing');
    await api.post('/transfers', {
      fromBranchId: hqId,
      toBranchId: branch2Id,
      note: 'Stock for the showroom',
      lines: [
        { itemId: items.get('DEMO-TYR-01'), qty: 6 },
        { itemId: items.get('DEMO-ACC-01'), qty: 5 },
      ],
    });
  });

  // ---- Outside trade-in waiting for approval ------------------------------------------------------------------
  await step('outside trade-in (pending)', async () => {
    if (!invoiceForTradeIn) throw new Error('no invoice to attach it to');
    await api.post('/trade-ins', {
      invoiceId: invoiceForTradeIn,
      vehicleDescription: 'Old e-rickshaw bought from another dealer',
      sourceName: 'Maa Tarini Motors',
      sourceInvoiceNo: 'MTM/2023/0415',
      serialNo: 'OLD-ERK-0001',
      valuationAmount: '30000.00',
      disposition: 'SCRAP',
      parts: [],
      reason: 'Customer upgrading; old unit taken as scrap',
    });
  });

  // ---- Brokers and staff records -----------------------------------------------------------------------------
  await step('broker', async () => {
    await api.post('/brokers', {
      name: 'Gopal Broker',
      phone: '9437300001',
      address: 'Vehicle market, Cuttack',
    });
  });
  await step('staff records', async () => {
    const plan: [string, string, string, string][] = [
      [DEMO_ACCOUNTS.STAFF.username, 'DEMO-E01', 'SALES', 'Showroom executive'],
      [DEMO_ACCOUNTS.ADMIN.username, 'DEMO-E02', 'ADMIN', 'Branch manager'],
    ];
    for (const [username, employeeCode, department, designation] of plan) {
      const user = await prisma.user.findFirst({ where: { username } });
      if (!user) continue;
      await api.post('/staff', {
        userId: user.id,
        branchId: hqId,
        employeeCode,
        department,
        designation,
        joinDate: day(-200),
        salaryType: 'FIXED',
        monthlySalary: '18000.00',
      });
    }
  });

  return summary;
}
