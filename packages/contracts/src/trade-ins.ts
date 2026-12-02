import { z } from 'zod';
import { EXCHANGE_STATUSES, ExchangeStatusSchema } from './exchanges.js';
import { paginatedSchema, PaginationQuerySchema } from './pagination.js';
import { PositiveMoneySchema } from './payments.js';

/**
 * An outside trade-in: the customer gives a vehicle we did not sell (it was bought from another company, so no invoice of ours
 * has it) as part payment for a vehicle on one of our issued invoices. Its value is credited against that invoice. The vehicle
 * is then put into stock for resale, dismantled into parts that are added to stock, or scrapped.
 */
export const TRADE_IN_DISPOSITIONS = ['RESALE', 'PARTS', 'SCRAP'] as const;
export const TradeInDispositionSchema = z.enum(TRADE_IN_DISPOSITIONS);
export type TradeInDispositionName = z.infer<typeof TradeInDispositionSchema>;

export const TRADE_IN_DISPOSITION_LABELS: Readonly<Record<TradeInDispositionName, string>> = {
  RESALE: 'Keep for resale',
  PARTS: 'Dismantle into parts',
  SCRAP: 'Scrap',
};

export const TRADE_IN_MAX_PARTS = 50;

const Text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

export const TradeInPartInputSchema = z.object({
  itemId: z.uuid('Choose the part'),
  qty: z.number().int().min(1, 'Enter at least 1').max(10_000),
});
export type TradeInPartInput = z.input<typeof TradeInPartInputSchema>;

export const RequestTradeInRequestSchema = z
  .object({
    /** The issued invoice of the vehicle the customer is buying. */
    invoiceId: z.uuid('Choose the invoice'),
    vehicleDescription: Text('The vehicle', 2, 120),
    /** The company or person it was bought from. */
    sourceName: Text('Where it was bought', 2, 120),
    /** The other company's invoice number, when the customer has it. */
    sourceInvoiceNo: z.preprocess(
      (v) => (v === '' ? undefined : v),
      Text('The other invoice number', 1, 60).optional(),
    ),
    serialNo: Text('The serial number', 2, 60),
    chassisNo: z.preprocess(
      (v) => (v === '' ? undefined : v),
      Text('The chassis number', 2, 60).optional(),
    ),
    /** The vehicle model it is stocked as. Needed to keep it for resale. */
    vehicleItemId: z.uuid('Choose the vehicle model').optional(),
    valuationAmount: PositiveMoneySchema,
    disposition: TradeInDispositionSchema,
    /** The parts it gives, when it is dismantled. */
    parts: z.array(TradeInPartInputSchema).max(TRADE_IN_MAX_PARTS).default([]),
    reason: Text('The reason', 3, 300),
  })
  .superRefine((value, context) => {
    if (value.disposition === 'RESALE' && !value.vehicleItemId)
      context.addIssue({
        code: 'custom',
        path: ['vehicleItemId'],
        message: 'Choose the vehicle model to keep it for resale',
      });
    if (value.disposition === 'PARTS' && value.parts.length === 0)
      context.addIssue({
        code: 'custom',
        path: ['parts'],
        message: 'Add the parts it gives',
      });
    if (value.disposition !== 'PARTS' && value.parts.length > 0)
      context.addIssue({
        code: 'custom',
        path: ['parts'],
        message: 'Parts are only for a vehicle that is dismantled',
      });
    const seen = new Set<string>();
    value.parts.forEach((part, index) => {
      if (seen.has(part.itemId))
        context.addIssue({
          code: 'custom',
          path: ['parts', index, 'itemId'],
          message: 'This part is listed twice. Add the quantities together',
        });
      seen.add(part.itemId);
    });
  });
export type RequestTradeInRequest = z.input<typeof RequestTradeInRequestSchema>;

export const ApproveTradeInRequestSchema = z.object({
  rowVersion: z.number().int().min(1),
  note: z.string().trim().min(1).max(300).optional(),
});
export type ApproveTradeInRequest = z.input<typeof ApproveTradeInRequestSchema>;

export const RejectTradeInRequestSchema = z.object({
  rowVersion: z.number().int().min(1),
  note: Text('The note', 3, 300),
});
export type RejectTradeInRequest = z.input<typeof RejectTradeInRequestSchema>;

export const CancelTradeInRequestSchema = z.object({ rowVersion: z.number().int().min(1) });
export type CancelTradeInRequest = z.input<typeof CancelTradeInRequestSchema>;

export const TradeInSummarySchema = z.object({
  id: z.string(),
  tradeInNo: z.string(),
  status: ExchangeStatusSchema,
  branchId: z.string(),
  branchCode: z.string(),
  customerId: z.string(),
  customerName: z.string(),
  invoiceId: z.string(),
  invoiceNo: z.string().nullable(),
  vehicleDescription: z.string(),
  sourceName: z.string(),
  serialNo: z.string(),
  valuationAmount: z.string(),
  disposition: TradeInDispositionSchema,
  createdAt: z.string(),
});
export type TradeInSummary = z.infer<typeof TradeInSummarySchema>;

export const TradeInSchema = TradeInSummarySchema.extend({
  sourceInvoiceNo: z.string().nullable(),
  chassisNo: z.string().nullable(),
  vehicleItemId: z.string().nullable(),
  vehicleItemName: z.string().nullable(),
  reason: z.string(),
  decisionNote: z.string().nullable(),
  decidedAt: z.string().nullable(),
  decidedByName: z.string().nullable(),
  createdByName: z.string().nullable(),
  rowVersion: z.number().int(),
  parts: z.array(
    z.object({ itemId: z.string(), itemCode: z.string(), itemName: z.string(), qty: z.number() }),
  ),
  /** The vehicle in stock, once approved for resale. */
  serialUnit: z.object({ id: z.string(), serialNo: z.string(), state: z.string() }).nullable(),
  /** The payment that applied the value to the invoice, once approved. */
  tradeInPayment: z
    .object({
      id: z.string(),
      receiptNo: z.string(),
      amount: z.string(),
      appliedToInvoice: z.string(),
    })
    .nullable(),
});
export type TradeIn = z.infer<typeof TradeInSchema>;

export const TRADE_IN_SORT_FIELDS = ['createdAt', 'valuationAmount', 'tradeInNo'] as const;
export const TradeInListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(['all', ...EXCHANGE_STATUSES]).default('all'),
  disposition: z.enum(['all', ...TRADE_IN_DISPOSITIONS]).default('all'),
  branchId: z.uuid().optional(),
  customerId: z.uuid().optional(),
});
export type TradeInListQuery = z.input<typeof TradeInListQuerySchema>;
export const TradeInListResponseSchema = paginatedSchema(TradeInSummarySchema);
export type TradeInListResponse = z.infer<typeof TradeInListResponseSchema>;
