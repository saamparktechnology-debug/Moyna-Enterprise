//apps/api/test/integration/trade-ins.int.test.ts
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DueListResponseSchema, InvoiceSchema, TradeInSchema } from '@erp/contracts';
import type { TradeIn } from '@erp/contracts';
import { beforeAll, describe, expect, it } from 'vitest';
import { addUser, createAuthWorld, loggedIn, SUPER_PASSWORD } from '../support/auth-world.js';
import type { AuthWorld, TestClient } from '../support/auth-world.js';
import { createTestApp } from '../support/create-test-app.js';
import { createOwnerPrisma } from '../support/fixtures.js';
import { testEnv } from '../support/test-env.js';

const EXCHANGE_LIMIT = '30000';

describe('vehicles taken in part payment that we did not sell', () => {
  let app: NestExpressApplication;
  let w: AuthWorld;
  let superAdmin: TestClient;
  let adminA: TestClient;
  let adminA2: TestClient;
  let adminB: TestClient;
  let staffA: TestClient;
  let categoryId = '';
  const owner = createOwnerPrisma();
  let counter = 0;
  const unique = (prefix: string): string =>
    `${prefix}${Date.now().toString(36)}${(counter += 1)}`.toUpperCase();

  const model = async (serialized = true) =>
    owner.item.create({
      data: {
        itemCode: unique('TIN-'),
        name: serialized ? 'Trade-in test vehicle' : 'Trade-in test part',
        categoryId,
        unitCode: 'PCS',
        isSerialized: serialized,
      },
    });
  const customer = async () =>
    (
      await owner.customer.create({
        data: {
          name: unique('Buyer '),
          phone: `9${Date.now().toString().slice(-8)}${counter % 10}`,
        },
      })
    ).id;
  const stockUnit = async (itemId: string) => {
    const made = await owner.serialUnit.create({
      data: { branchId: w.branchA, itemId, serialNo: unique('SN'), state: 'AVAILABLE' },
    });
    await owner.stockBalance.upsert({
      where: { branchId_itemId_state: { branchId: w.branchA, itemId, state: 'AVAILABLE' } },
      create: { branchId: w.branchA, itemId, state: 'AVAILABLE', quantity: 1 },
      update: { quantity: { increment: 1 } },
    });
    await owner.stockLedger.create({
      data: {
        branchId: w.branchA,
        itemId,
        serialUnitId: made.id,
        state: 'AVAILABLE',
        qtyDelta: 1,
        movementType: 'OPENING_BALANCE',
      },
    });
    return made;
  };
  const sell = async (customerId: string, itemId: string, serialUnitId: string, price: string) => {
    const created = await staffA.post('/invoices', {
      customerId,
      type: 'NON_GST',
      lines: [{ itemId, qty: 1, unitPrice: price, discountAmount: '0.00', serialUnitId }],
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const draft = InvoiceSchema.parse(created.body);
    const issued = await staffA.post(`/invoices/${draft.id}/issue`, {
      rowVersion: draft.rowVersion,
    });
    expect(issued.status, JSON.stringify(issued.body)).toBe(200);
    return InvoiceSchema.parse(issued.body);
  };
  /** A customer about to buy a vehicle for `price`. */
  const scene = async (price = '100000.00') => {
    const customerId = await customer();
    const item = await model();
    const unit = await stockUnit(item.id);
    return { customerId, item, invoice: await sell(customerId, item.id, unit.id, price) };
  };
  type Scene = Awaited<ReturnType<typeof scene>>;

  const body = (s: Scene, over: Record<string, unknown> = {}) => ({
    invoiceId: s.invoice.id,
    vehicleDescription: 'Hero Electric Optima, 2023',
    sourceName: 'Rao Auto Sales',
    sourceInvoiceNo: 'RAO/2023/118',
    serialNo: unique('OUT'),
    valuationAmount: '20000.00',
    disposition: 'SCRAP',
    reason: 'Customer part-pays with a vehicle bought elsewhere',
    ...over,
  });
  const asked = async (
    s: Scene,
    over: Record<string, unknown> = {},
    client: TestClient = staffA,
  ): Promise<TradeIn> => {
    const response = await client.post('/trade-ins', body(s, over));
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return TradeInSchema.parse(response.body);
  };
  const approve = (client: TestClient, t: TradeIn) =>
    client.post(`/trade-ins/${t.id}/approve`, { rowVersion: t.rowVersion });
  const approved = async (client: TestClient, t: TradeIn): Promise<TradeIn> => {
    const response = await approve(client, t);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return TradeInSchema.parse(response.body);
  };
  const stateChange = async (itemId: string, serialUnitId: string) => {
    const made = await adminA.post('/stock/adjustments', {
      itemId,
      kind: 'STATE_CHANGE',
      state: 'RETURNED',
      toState: 'AVAILABLE',
      serialUnitId,
      reason: 'Checked over and ready for sale',
    });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const done = await superAdmin.post(`/stock/adjustments/${made.body.id}/approve`, {
      rowVersion: made.body.rowVersion,
    });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
  };
  const balance = async (itemId: string, state: string) =>
    (
      await owner.stockBalance.findUnique({
        where: {
          branchId_itemId_state: { branchId: w.branchA, itemId, state: state as 'AVAILABLE' },
        },
      })
    )?.quantity ?? 0;
  const drift = (itemId: string) =>
    owner.$queryRaw<
      { branch_id: string }[]
    >`SELECT branch_id FROM stock_balance_drift() WHERE item_id = ${itemId}::uuid`;
  const dueOf = async (invoiceId: string, customerId: string) =>
    DueListResponseSchema.parse(
      (await adminA.get(`/dues?scope=all&customerId=${customerId}`)).body,
    ).items.find((d) => d.invoiceId === invoiceId);

  beforeAll(async () => {
    w = await createAuthWorld(owner);
    categoryId = (await owner.itemCategory.findFirstOrThrow({ where: { name: 'Vehicles' } })).id;
    app = await createTestApp({
      env: { ...testEnv(), EXCHANGE_ADMIN_APPROVAL_LIMIT: EXCHANGE_LIMIT },
    });
    superAdmin = await loggedIn(app, 'superadmin', SUPER_PASSWORD);
    adminA = await loggedIn(app, 'admin_a');
    adminB = await loggedIn(app, 'admin_b');
    staffA = await loggedIn(app, 'staff_a');
    await addUser(owner, { username: 'tin_admin2', role: 'ADMIN', branchIds: [w.branchA] });
    adminA2 = await loggedIn(app, 'tin_admin2');
    return async () => {
      await app.close();
      await owner.$disconnect();
    };
  });

  describe('asking', () => {
    it('records the vehicle, where it came from and its value, and waits for approval', async () => {
      const s = await scene();
      const t = await asked(s, { disposition: 'SCRAP' });
      expect(t.status).toBe('PENDING');
      expect(t.tradeInNo).toMatch(/TIN\/\d+\/\d+$/);
      expect(t.sourceName).toBe('Rao Auto Sales');
      expect(t.valuationAmount).toBe('20000.00');
      expect(t.serialUnit).toBeNull();
      expect(t.tradeInPayment).toBeNull();
      expect(await owner.payment.count({ where: { reference: t.tradeInNo } })).toBe(0);
      const audit = await owner.auditLog.count({
        where: { action: 'TRADE_IN_REQUESTED', entityId: t.id },
      });
      expect(audit).toBe(1);
    });

    it('refuses a value above the invoice, a draft invoice and a branch that is not yours', async () => {
      const s = await scene('50000.00');
      const tooMuch = await staffA.post('/trade-ins', body(s, { valuationAmount: '50000.01' }));
      expect(tooMuch.status).toBe(400);
      const item = await model();
      const unit = await stockUnit(item.id);
      const draft = await staffA.post('/invoices', {
        customerId: s.customerId,
        type: 'NON_GST',
        lines: [
          {
            itemId: item.id,
            qty: 1,
            unitPrice: '1000.00',
            discountAmount: '0.00',
            serialUnitId: unit.id,
          },
        ],
      });
      const onDraft = await staffA.post('/trade-ins', body(s, { invoiceId: draft.body.id }));
      expect(onDraft.status).toBeGreaterThanOrEqual(400);
      const elsewhere = await adminB.post('/trade-ins', body(s));
      expect([403, 404]).toContain(elsewhere.status);
    });

    it('refuses a vehicle we already hold, and one already being traded in', async () => {
      const s = await scene();
      const held = await stockUnit((await model()).id);
      const dup = await staffA.post('/trade-ins', body(s, { serialNo: held.serialNo }));
      expect(dup.status).toBe(400);
      const first = await asked(s);
      const twice = await staffA.post('/trade-ins', body(s, { serialNo: first.serialNo }));
      expect(twice.status).toBe(400);
      expect(JSON.stringify(twice.body)).toContain(first.tradeInNo);
    });

    it('needs a serialized model to keep for resale and loose parts to dismantle into', async () => {
      const s = await scene();
      const plain = await model(false);
      const serialized = await model(true);
      const badResale = await staffA.post(
        '/trade-ins',
        body(s, { disposition: 'RESALE', vehicleItemId: plain.id }),
      );
      expect(badResale.status).toBe(400);
      const badParts = await staffA.post(
        '/trade-ins',
        body(s, { disposition: 'PARTS', parts: [{ itemId: serialized.id, qty: 1 }] }),
      );
      expect(badParts.status).toBe(400);
      const noModel = await staffA.post('/trade-ins', body(s, { disposition: 'RESALE' }));
      expect(noModel.status).toBe(400);
      const noParts = await staffA.post('/trade-ins', body(s, { disposition: 'PARTS' }));
      expect(noParts.status).toBe(400);
    });
  });

  describe('keeping it for resale', () => {
    it('credits the invoice, brings the unit in as returned, and the unit can then be sold', async () => {
      const s = await scene('100000.00');
      const vehicleItem = await model();
      const t = await asked(s, { disposition: 'RESALE', vehicleItemId: vehicleItem.id });
      const done = await approved(adminA, t);
      expect(done.status).toBe('APPROVED');
      expect(done.serialUnit?.state).toBe('RETURNED');
      expect(done.serialUnit?.serialNo).toBe(t.serialNo.toUpperCase());
      expect(done.tradeInPayment?.appliedToInvoice).toBe('20000.00');
      expect(await balance(vehicleItem.id, 'RETURNED')).toBe(1);
      expect(await balance(vehicleItem.id, 'AVAILABLE')).toBe(0);
      expect((await dueOf(s.invoice.id, s.customerId))?.outstanding).toBe('80000.00');
      expect(await drift(vehicleItem.id)).toHaveLength(0);
      const ledger = await owner.stockLedger.findMany({
        where: { serialUnitId: done.serialUnit!.id },
      });
      expect(ledger.map((l) => l.movementType)).toContain('EXCHANGE_IN');
      expect(ledger.every((l) => l.sourceDocId === t.id)).toBe(true);

      await stateChange(vehicleItem.id, done.serialUnit!.id);
      expect(await balance(vehicleItem.id, 'AVAILABLE')).toBe(1);
      const next = await customer();
      const resold = await sell(next, vehicleItem.id, done.serialUnit!.id, '45000.00');
      expect(resold.status).toBe('ISSUED');
      const after = await owner.serialUnit.findUniqueOrThrow({
        where: { id: done.serialUnit!.id },
      });
      expect(after.state).toBe('SOLD');
      expect(await drift(vehicleItem.id)).toHaveLength(0);
    });
  });

  describe('dismantling into parts', () => {
    it('adds each part to available stock and credits the invoice', async () => {
      const s = await scene('100000.00');
      const motor = await model(false);
      const wheel = await model(false);
      const t = await asked(s, {
        disposition: 'PARTS',
        valuationAmount: '12000.00',
        parts: [
          { itemId: motor.id, qty: 1 },
          { itemId: wheel.id, qty: 2 },
        ],
      });
      expect(t.parts).toHaveLength(2);
      expect(await balance(motor.id, 'AVAILABLE')).toBe(0);
      const done = await approved(adminA, t);
      expect(done.serialUnit).toBeNull();
      expect(await balance(motor.id, 'AVAILABLE')).toBe(1);
      expect(await balance(wheel.id, 'AVAILABLE')).toBe(2);
      expect(await drift(motor.id)).toHaveLength(0);
      expect(await drift(wheel.id)).toHaveLength(0);
      expect((await dueOf(s.invoice.id, s.customerId))?.outstanding).toBe('88000.00');
      const ledger = await owner.stockLedger.findMany({ where: { sourceDocId: t.id } });
      expect(ledger).toHaveLength(2);
      expect(ledger.every((l) => l.sourceDocType === 'TRADE_IN')).toBe(true);
    });
  });

  describe('scrapping', () => {
    it('credits the invoice and puts nothing in stock', async () => {
      const s = await scene('100000.00');
      const t = await asked(s, { disposition: 'SCRAP', valuationAmount: '5000.00' });
      const before = await owner.stockLedger.count();
      const done = await approved(adminA, t);
      expect(done.serialUnit).toBeNull();
      expect(await owner.stockLedger.count()).toBe(before);
      expect((await dueOf(s.invoice.id, s.customerId))?.outstanding).toBe('95000.00');
      expect(await owner.serialUnit.count({ where: { serialNo: t.serialNo.toUpperCase() } })).toBe(
        0,
      );
    });

    it('applies only what the invoice still owes when part of it is already paid', async () => {
      const s = await scene('30000.00');
      const paid = await adminA.post('/payments', {
        customerId: s.customerId,
        branchId: w.branchA,
        mode: 'CASH',
        amount: '25000.00',
        paidOn: new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10),
        idempotencyKey: unique('pay-'),
        allocations: [{ invoiceId: s.invoice.id, amount: '25000.00' }],
      });
      expect(paid.status, JSON.stringify(paid.body)).toBe(201);
      const t = await asked(s, { valuationAmount: '30000.00' });
      const done = await approved(adminA, t);
      expect(done.tradeInPayment?.amount).toBe('30000.00');
      expect(done.tradeInPayment?.appliedToInvoice).toBe('5000.00');
      expect((await dueOf(s.invoice.id, s.customerId))?.outstanding ?? '0.00').toBe('0.00');
    });
  });

  describe('approval and the Super Admin limit', () => {
    it('lets an Admin approve at the limit, refuses above it, and lets a Super Admin approve it', async () => {
      const at = await asked(await scene(), { valuationAmount: EXCHANGE_LIMIT });
      expect((await approve(adminA, at)).status).toBe(200);

      const s = await scene();
      const big = await asked(s, { valuationAmount: '30000.01' });
      for (const admin of [adminA, adminA2]) {
        const refused = await approve(admin, big);
        expect(refused.status).toBe(403);
        expect(refused.body.message).toContain('Super Admin');
        expect(refused.body.message).toContain('30000.01');
      }
      expect(await owner.payment.count({ where: { reference: big.tradeInNo } })).toBe(0);
      expect(TradeInSchema.parse((await adminA.get(`/trade-ins/${big.id}`)).body).status).toBe(
        'PENDING',
      );
      const ok = await approve(superAdmin, big);
      expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    });

    it('uses its own limit from Settings when one is saved, and otherwise the exchange limit', async () => {
      const saved = await superAdmin
        .put('/settings/approvals.tradein_admin_limit')
        .send({ value: '10000' });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      const t = await asked(await scene(), { valuationAmount: '15000.00' });
      expect((await approve(adminA, t)).status).toBe(403);
      const raised = await superAdmin
        .put('/settings/approvals.tradein_admin_limit')
        .send({ value: '50000', rowVersion: saved.body.rowVersion });
      expect(raised.status, JSON.stringify(raised.body)).toBe(200);
      expect((await approve(adminA, t)).status).toBe(200);
    });

    it('stops the person who asked from approving their own, except a Super Admin', async () => {
      const own = await asked(await scene(), {}, adminA);
      const refused = await approve(adminA, own);
      expect(refused.status).toBe(403);
      expect((await approve(adminA2, own)).status).toBe(200);
      const mine = await asked(await scene(), {}, superAdmin);
      expect((await approve(superAdmin, mine)).status).toBe(200);
    });

    it('refuses a stale version and a second approval, without paying twice', async () => {
      const t = await asked(await scene());
      const stale = await adminA.post(`/trade-ins/${t.id}/approve`, {
        rowVersion: t.rowVersion + 5,
      });
      expect(stale.status).toBe(409);
      await approved(adminA, t);
      const again = await adminA.post(`/trade-ins/${t.id}/approve`, {
        rowVersion: t.rowVersion + 1,
      });
      expect([400, 409, 422]).toContain(again.status);
      expect(await owner.payment.count({ where: { reference: t.tradeInNo } })).toBe(1);
    });

    it('does not let staff approve', async () => {
      const t = await asked(await scene());
      expect((await approve(staffA, t)).status).toBe(403);
    });
  });

  describe('rejecting and withdrawing', () => {
    it('rejects with a note and changes no stock or money', async () => {
      const s = await scene();
      const item = await model();
      const t = await asked(s, { disposition: 'RESALE', vehicleItemId: item.id });
      const response = await adminA.post(`/trade-ins/${t.id}/reject`, {
        rowVersion: t.rowVersion,
        note: 'Papers are not clear',
      });
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      expect(TradeInSchema.parse(response.body).status).toBe('REJECTED');
      expect(await balance(item.id, 'RETURNED')).toBe(0);
      expect(await owner.payment.count({ where: { reference: t.tradeInNo } })).toBe(0);
      // the vehicle number is free to be tried again
      expect((await staffA.post('/trade-ins', body(s, { serialNo: t.serialNo }))).status).toBe(201);
    });

    it('lets only the person who asked withdraw it', async () => {
      const t = await asked(await scene());
      const other = await adminA.post(`/trade-ins/${t.id}/cancel`, { rowVersion: t.rowVersion });
      expect(other.status).toBe(403);
      const mine = await staffA.post(`/trade-ins/${t.id}/cancel`, { rowVersion: t.rowVersion });
      expect(mine.status, JSON.stringify(mine.body)).toBe(200);
      expect(TradeInSchema.parse(mine.body).status).toBe('CANCELLED');
    });
  });

  describe('listing', () => {
    it('finds a trade-in by its number, serial or where it came from, and filters by disposition', async () => {
      const t = await asked(await scene(), { sourceName: 'Zenith Wheels Pvt' });
      const bySource = await adminA.get('/trade-ins?search=Zenith%20Wheels');
      expect(bySource.status).toBe(200);
      expect(bySource.body.items.map((i: { id: string }) => i.id)).toContain(t.id);
      const byNo = await adminA.get(`/trade-ins?search=${t.tradeInNo}`);
      expect(byNo.body.items).toHaveLength(1);
      const resale = await adminA.get('/trade-ins?disposition=RESALE&search=Zenith');
      expect(resale.body.items).toHaveLength(0);
      expect((await adminB.get(`/trade-ins/${t.id}`)).status).toBe(404);
    });
  });

  it('cannot be edited or deleted behind the application', async () => {
    const t = await asked(await scene());
    await expect(
      owner.$executeRawUnsafe(
        `UPDATE outside_trade_ins SET valuation_amount = 1 WHERE id = '${t.id}'`,
      ),
    ).rejects.toThrow();
  });
});
