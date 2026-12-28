import { Prisma } from '@prisma/client';
import type {
  Invoice,
  InvoiceFreeService,
  InvoiceLine,
  InvoicePaymentSummary,
  InvoiceStatusName,
  InvoiceSummary,
  InvoiceTypeName,
} from '@erp/contracts';
import { isInterState } from './invoice-calc.js';
import { wordsUpper } from './pdf-kit.js';
import { invoiceProfit, lineProfit, unitCostFor } from './profit.js';
import type { ProfitLine, ProfitViewer } from './profit.js';

export const INVOICE_INCLUDE = {
  branch: true,
  customer: true,
  broker: true,
  quotation: { select: { quotationNo: true } },
  replaces: true,
  canceller: true,
  invoiceLines: {
    include: { item: true, serialUnit: true },
    orderBy: [{ lineNo: 'asc' }],
  },
  paymentAllocations: {
    where: { payment: { reversal: null } },
    include: {
      payment: {
        select: {
          id: true,
          receiptNo: true,
          paidOn: true,
          reference: true,
          paymentMode: { select: { name: true } },
        },
      },
    },
    orderBy: [{ payment: { paidOn: 'asc' } }, { createdAt: 'asc' }],
  },
  creditNotes: {
    where: { status: 'APPROVED' },
    select: { amount: true },
  },
  servicePlan: { select: { id: true, name: true } },
  freeServices: {
    include: { completer: { select: { fullName: true } } },
    orderBy: [{ serviceNo: 'asc' }],
  },
} satisfies Prisma.InvoiceInclude;
export type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof INVOICE_INCLUDE }>;

const day = (value: Date | null): string | null =>
  value ? value.toISOString().slice(0, 10) : null;
const money = (value: { toFixed: (places: number) => string }): string => value.toFixed(2);

export function toLineDto(
  line: InvoiceRow['invoiceLines'][number],
  viewer: ProfitViewer,
): InvoiceLine {
  const cost = unitCostFor(line, viewer);
  const profit = lineProfit(line, viewer);
  return {
    id: line.id,
    itemId: line.itemId,
    itemCode: line.item.itemCode,
    itemName: line.item.name,
    unitCode: line.item.unitCode,
    hsnCode: line.hsnCode,
    taxRate: line.taxRate === null ? null : money(line.taxRate),
    qty: line.qty,
    unitPrice: money(line.unitPrice),
    discountAmount: money(line.discountAmount),
    taxableAmount: money(line.taxableAmount),
    cgstAmount: money(line.cgstAmount),
    sgstAmount: money(line.sgstAmount),
    igstAmount: money(line.igstAmount),
    amount: money(line.amount),
    serialUnitId: line.serialUnitId,
    serialNo: line.serialUnit?.serialNo ?? null,
    isSerialized: line.item.isSerialized,
    details: line.details,
    isFreeGift: line.isFreeGift,
    unitCost: cost === null ? null : money(cost),
    profit: profit === null ? null : money(profit),
  };
}

/** Profit counts only for an issued invoice; a draft or a cancelled one has made no sale. */
function profitOf(
  row: { status: string; invoiceLines: readonly ProfitLine[] },
  viewer: ProfitViewer,
): string | null {
  if (row.status !== 'ISSUED') return null;
  const profit = invoiceProfit(row.invoiceLines, viewer);
  return profit === null ? null : money(profit);
}

function commissionOf(row: InvoiceRow): Invoice['commission'] {
  if (
    row.commissionType !== 'NONE' &&
    row.commissionType !== 'FIXED' &&
    row.commissionType !== 'GIFT'
  )
    return null;
  return {
    type: row.commissionType,
    amount: row.commissionAmount?.toFixed(2) ?? null,
    giftName: row.giftName,
    hasPhoto: row.giftPhotoKey !== null,
    photoFileName: row.giftPhotoFileName,
  };
}

function paymentSummaryOf(row: InvoiceRow): InvoicePaymentSummary {
  const paid = row.paymentAllocations.reduce(
    (sum, alloc) => sum.plus(alloc.amount),
    new Prisma.Decimal(0),
  );
  const credited = row.creditNotes.reduce(
    (sum, note) => sum.plus(note.amount),
    new Prisma.Decimal(0),
  );
  const due =
    row.status === 'CANCELLED'
      ? new Prisma.Decimal(0)
      : Prisma.Decimal.max(row.total.minus(credited).minus(paid), 0);
  return {
    paid: money(paid),
    credited: money(credited),
    due: money(due),
    payments: row.paymentAllocations.map((alloc) => ({
      paymentId: alloc.payment.id,
      receiptNo: alloc.payment.receiptNo,
      paidOn: alloc.payment.paidOn.toISOString().slice(0, 10),
      modeName: alloc.payment.paymentMode.name,
      reference: alloc.payment.reference,
      amount: money(alloc.amount),
    })),
  };
}

export function toInvoiceDto(row: InvoiceRow, viewer: ProfitViewer): Invoice {
  return {
    id: row.id,
    invoiceNo: row.invoiceNo,
    type: row.type as InvoiceTypeName,
    status: row.status as InvoiceStatusName,
    branchId: row.branchId,
    branchCode: row.branch.code,
    customerId: row.customerId,
    customerName: row.customer.name,
    customerGstin: row.customerGstin,
    totalInWords: wordsUpper(row.total.toFixed(2)),
    customerPhone: row.customer.phone,
    customerSecondaryPhone: row.customer.secondaryPhone,
    customerAddress: row.customer.address,
    branchGstin: row.branchGstin,
    brokerId: row.brokerId,
    brokerName: row.broker?.name ?? null,
    commission: commissionOf(row),
    quotationId: row.quotationId,
    quotationNo: row.quotation?.quotationNo ?? null,
    placeOfSupply: row.placeOfSupply,
    interState: row.placeOfSupply ? isInterState(row.branch.stateCode, row.placeOfSupply) : false,
    issuedOn: day(row.issuedOn),
    dueDate: day(row.dueDate),
    subtotal: money(row.subtotal),
    discountTotal: money(row.discountTotal),
    taxableValue: money(row.taxableValue),
    cgstAmount: money(row.cgstAmount),
    sgstAmount: money(row.sgstAmount),
    igstAmount: money(row.igstAmount),
    roundOff: money(row.roundOff),
    total: money(row.total),
    lines: row.invoiceLines.map((line) => toLineDto(line, viewer)),
    profit: profitOf(row, viewer),
    paymentSummary: paymentSummaryOf(row),
    servicePlanId: row.servicePlanId,
    servicePlanName: row.servicePlan?.name ?? row.freeServices[0]?.planName ?? null,
    freeServiceCount: row.freeServiceCount,
    freeServiceNotes: row.freeServiceNotes,
    isVehicleSale: row.isVehicleSale,
    vehicleBilling: row.isVehicleSale
      ? {
          insuranceRequired: row.vehicleInsuranceRequired,
          insuranceAmount: money(row.vehicleInsuranceAmount),
          registrationRequired: row.vehicleRegistrationRequired,
          registrationAmount: money(row.vehicleRegistrationAmount),
          financeType: (row.vehicleFinanceType === 'FINANCE' ? 'FINANCE' : 'CASH') as
            | 'CASH'
            | 'FINANCE',
          financierName: row.vehicleFinancierName,
          financeAmount: money(row.vehicleFinanceAmount),
          downPaymentAmount: money(row.vehicleDownPayment),
          emiAmount: money(row.vehicleEmiAmount),
          emiTenureMonths: row.vehicleEmiTenureMonths,
        }
      : null,
    freeServices: row.freeServices.map((svc) => ({
      id: svc.id,
      serviceNo: svc.serviceNo,
      planName: svc.planName,
      dueDate: day(svc.dueDate),
      status: svc.status as InvoiceFreeService['status'],
      completedOn: day(svc.completedOn),
      completedByName: svc.completer?.fullName ?? null,
      notes: svc.notes,
      rowVersion: svc.rowVersion,
    })),
    replacesInvoiceId: row.replacesInvoiceId,
    replacesInvoiceNo: row.replaces?.invoiceNo ?? null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    cancelledByName: row.canceller?.fullName ?? null,
    cancelReason: row.cancelReason,
    rowVersion: row.rowVersion,
    createdAt: row.createdAt.toISOString(),
  };
}

export type SummaryRow = Prisma.InvoiceGetPayload<{
  include: {
    branch: true;
    customer: true;
    _count: { select: { invoiceLines: true } };
    invoiceLines: {
      select: {
        qty: true;
        taxableAmount: true;
        unitCostActual: true;
        unitCostDisplay: true;
      };
    };
  };
}>;

export function toSummaryDto(row: SummaryRow, viewer: ProfitViewer): InvoiceSummary {
  return {
    id: row.id,
    invoiceNo: row.invoiceNo,
    type: row.type as InvoiceTypeName,
    status: row.status as InvoiceStatusName,
    branchCode: row.branch.code,
    customerName: row.customer.name,
    issuedOn: day(row.issuedOn),
    dueDate: day(row.dueDate),
    total: money(row.total),
    lineCount: row._count.invoiceLines,
    profit: profitOf(row, viewer),
    createdAt: row.createdAt.toISOString(),
  };
}

export function invoiceSnapshot(row: InvoiceRow): Record<string, unknown> {
  return {
    invoiceNo: row.invoiceNo,
    type: row.type,
    status: row.status,
    customerId: row.customerId,
    total: money(row.total),
    lines: row.invoiceLines.length,
  };
}
