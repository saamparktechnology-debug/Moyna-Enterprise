import { describe, expect, it } from 'vitest';
import { DOCUMENT_PREFIXES, DOCUMENT_TYPES } from './documents.js';
import { SETTING_KEYS } from './settings.js';
import { RejectTradeInRequestSchema, RequestTradeInRequestSchema } from './trade-ins.js';

const ID = '2b6f6a8e-5a56-4a1c-9b1e-0f1d2c3b4a59';
const base = {
  invoiceId: ID,
  vehicleDescription: 'Hero Electric Optima, 2023',
  sourceName: 'Rao Auto Sales',
  serialNo: 'OUT-0001',
  valuationAmount: '20000.00',
  reason: 'Part payment',
};
const parse = (over: Record<string, unknown>) =>
  RequestTradeInRequestSchema.safeParse({ ...base, ...over });

describe('a vehicle taken in part payment', () => {
  it('can be scrapped with no further details', () => {
    expect(parse({ disposition: 'SCRAP' }).success).toBe(true);
  });

  it('needs the vehicle model to be kept for resale, and nothing else', () => {
    expect(parse({ disposition: 'RESALE' }).success).toBe(false);
    expect(parse({ disposition: 'RESALE', vehicleItemId: ID }).success).toBe(true);
    expect(
      parse({ disposition: 'RESALE', vehicleItemId: ID, parts: [{ itemId: ID, qty: 1 }] }).success,
    ).toBe(false);
  });

  it('needs at least one part to be dismantled, and no part twice', () => {
    expect(parse({ disposition: 'PARTS' }).success).toBe(false);
    expect(parse({ disposition: 'PARTS', parts: [{ itemId: ID, qty: 2 }] }).success).toBe(true);
    expect(
      parse({
        disposition: 'PARTS',
        parts: [
          { itemId: ID, qty: 1 },
          { itemId: ID, qty: 1 },
        ],
      }).success,
    ).toBe(false);
  });

  it('refuses a value that is zero, negative or not money', () => {
    for (const valuationAmount of ['0', '-5', 'lots', '10.123'])
      expect(parse({ disposition: 'SCRAP', valuationAmount }).success).toBe(false);
  });

  it('needs a note of a few characters to reject', () => {
    expect(RejectTradeInRequestSchema.safeParse({ rowVersion: 1, note: 'no' }).success).toBe(false);
    expect(RejectTradeInRequestSchema.safeParse({ rowVersion: 1, note: 'Unclear' }).success).toBe(
      true,
    );
  });

  it('has its own document number series and approval limit setting', () => {
    expect(DOCUMENT_TYPES).toContain('TRADE_IN');
    expect(DOCUMENT_PREFIXES.TRADE_IN).toBe('TIN');
    expect(SETTING_KEYS).toContain('approvals.tradein_admin_limit');
  });
});
