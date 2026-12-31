import { Prisma } from '@prisma/client';
import type { TradeIn, TradeInDispositionName, TradeInKind, TradeInSummary } from '@erp/contracts';

export const TRADE_IN_INCLUDE = {
  branch: { select: { code: true } },
  invoice: { select: { invoiceNo: true, customerId: true, customer: { select: { name: true } } } },
  vehicleItem: { select: { name: true } },
  parts: {
    select: { itemId: true, qty: true, item: { select: { itemCode: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  },
  serialUnit: { select: { id: true, serialNo: true, state: true } },
  tradeInPayment: {
    select: {
      id: true,
      receiptNo: true,
      amount: true,
      paymentAllocations: { select: { invoiceId: true, amount: true } },
    },
  },
} satisfies Prisma.OutsideTradeInInclude;

export type TradeInRow = Prisma.OutsideTradeInGetPayload<{ include: typeof TRADE_IN_INCLUDE }>;

export function toTradeInSummary(row: TradeInRow): TradeInSummary {
  return {
    id: row.id,
    tradeInNo: row.tradeInNo,
    status: row.status,
    branchId: row.branchId,
    branchCode: row.branch.code,
    kind: (row.kind === 'CASH_PURCHASE' ? 'CASH_PURCHASE' : 'PART_PAYMENT') as TradeInKind,
    customerId: row.invoice?.customerId ?? null,
    customerName: row.invoice?.customer.name ?? row.sellerName ?? row.sourceName,
    sellerName: row.sellerName ?? null,
    sellerPhone: row.sellerPhone ?? null,
    invoiceId: row.invoiceId ?? null,
    invoiceNo: row.invoice?.invoiceNo ?? null,
    paidOutAt: row.paidOutAt?.toISOString() ?? null,
    payoutModeCode: row.payoutModeCode ?? null,
    payoutReference: row.payoutReference ?? null,
    vehicleDescription: row.vehicleDescription,
    sourceName: row.sourceName,
    serialNo: row.serialNo,
    valuationAmount: row.valuationAmount.toFixed(2),
    disposition: row.disposition as TradeInDispositionName,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toTradeInDto(row: TradeInRow, names: ReadonlyMap<string, string>): TradeIn {
  const payment = row.tradeInPayment;
  return {
    ...toTradeInSummary(row),
    sourceInvoiceNo: row.sourceInvoiceNo,
    chassisNo: row.chassisNo,
    vehicleItemId: row.vehicleItemId,
    vehicleItemName: row.vehicleItem?.name ?? null,
    reason: row.reason,
    decisionNote: row.decisionNote,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decidedByName: row.decidedBy ? (names.get(row.decidedBy) ?? null) : null,
    createdByName: row.createdBy ? (names.get(row.createdBy) ?? null) : null,
    rowVersion: row.rowVersion,
    parts: row.parts.map((part) => ({
      itemId: part.itemId,
      itemCode: part.item.itemCode,
      itemName: part.item.name,
      qty: part.qty,
    })),
    serialUnit: row.serialUnit
      ? { id: row.serialUnit.id, serialNo: row.serialUnit.serialNo, state: row.serialUnit.state }
      : null,
    tradeInPayment: payment
      ? {
          id: payment.id,
          receiptNo: payment.receiptNo,
          amount: payment.amount.toFixed(2),
          appliedToInvoice: payment.paymentAllocations
            .filter((a) => a.invoiceId === row.invoiceId)
            .reduce((sum, a) => sum.plus(a.amount), new Prisma.Decimal(0))
            .toFixed(2),
        }
      : null,
  };
}

export function tradeInUserIds(row: TradeInRow): string[] {
  return [row.createdBy, row.decidedBy].flatMap((id) => (id ? [id] : []));
}
