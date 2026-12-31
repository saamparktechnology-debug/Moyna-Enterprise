import { Inject, Injectable } from '@nestjs/common';
import {
  ApproveTradeInRequestSchema,
  CancelTradeInRequestSchema,
  RecordTradeInPayoutRequestSchema,
  RecordPaymentRequestSchema,
  RejectTradeInRequestSchema,
  RequestTradeInRequestSchema,
  TRADE_IN_SORT_FIELDS,
  TradeInListQuerySchema,
  todayInIndia,
} from '@erp/contracts';
import type { ErrorDetail, TradeIn, TradeInListResponse } from '@erp/contracts';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service.js';
import { DocumentNumberService } from '../../common/document-number/document-number.service.js';
import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  InvalidStateError,
  NotFoundError,
  ValidationFailedError,
} from '../../common/errors/domain-errors.js';
import { OutboxService } from '../../common/outbox/outbox.service.js';
import {
  buildPage,
  escapeLike,
  toOrderBy,
  toSkipTake,
} from '../../common/pagination/pagination.js';
import type { TxClient } from '../../common/prisma/scoped-prisma.service.js';
import { TransactionService } from '../../common/prisma/transaction.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { balancesSql } from '../payments/balances.js';
import type { BalanceRow } from '../payments/balances.js';
import { PaymentsService } from '../payments/payments.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { StockPostingService } from '../stock/stock-posting.service.js';
import {
  TRADE_IN_INCLUDE,
  toTradeInDto,
  toTradeInSummary,
  tradeInUserIds,
} from './trade-ins.mapper.js';
import type { TradeInRow } from './trade-ins.mapper.js';

const { Decimal } = Prisma;
const STALE = 'This trade-in was changed by someone else. Reload it and try again';

/**
 * A vehicle the customer bought from another company, given in part payment for a vehicle on one of our invoices. We have no
 * invoice of ours for it, so it cannot be an exchange: it is recorded here with where it came from and what it is worth. Once
 * approved its value is credited to the invoice and the vehicle goes into stock for resale, is dismantled into parts that are
 * added to stock, or is scrapped.
 */
@Injectable()
export class TradeInsService {
  constructor(
    @Inject(TransactionService) private readonly transactions: TransactionService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxService) private readonly outbox: OutboxService,
    @Inject(DocumentNumberService) private readonly documents: DocumentNumberService,
    @Inject(StockPostingService) private readonly posting: StockPostingService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  // ---------- reading ----------

  async list(rawQuery: unknown): Promise<TradeInListResponse> {
    const query = TradeInListQuerySchema.parse(rawQuery);
    const filters: Prisma.OutsideTradeInWhereInput[] = [];
    if (query.status !== 'all') filters.push({ status: query.status });
    if (query.disposition !== 'all') filters.push({ disposition: query.disposition });
    if (query.kind !== 'all') filters.push({ kind: query.kind });
    if (query.branchId) filters.push({ branchId: query.branchId });
    if (query.customerId) filters.push({ invoice: { customerId: query.customerId } });
    const search = query.search?.trim();
    if (search) {
      const like = { contains: escapeLike(search), mode: 'insensitive' as const };
      filters.push({
        OR: [
          { tradeInNo: like },
          { serialNo: like },
          { vehicleDescription: like },
          { sourceName: like },
          { sellerName: like },
          { sellerPhone: like },
          { invoice: { customer: { name: like } } },
        ],
      });
    }
    const where: Prisma.OutsideTradeInWhereInput = { AND: filters };
    const orderBy = toOrderBy(TRADE_IN_SORT_FIELDS, query, { field: 'createdAt', order: 'desc' });
    return this.transactions.run(async (tx) => {
      const [rows, total] = await Promise.all([
        tx.outsideTradeIn.findMany({
          where,
          orderBy,
          include: TRADE_IN_INCLUDE,
          ...toSkipTake(query),
        }),
        tx.outsideTradeIn.count({ where }),
      ]);
      return buildPage(rows.map(toTradeInSummary), total, query);
    });
  }

  async get(id: string): Promise<TradeIn> {
    return this.transactions.run((tx) => this.present(tx, id));
  }

  // ---------- asking ----------

  async request(auth: AuthContext, body: unknown): Promise<TradeIn> {
    const input = RequestTradeInRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const isCash = input.kind === 'CASH_PURCHASE';
      let branchId: string;
      let invoiceId: string | null = null;
      let customerId: string | null = null;
      const problems: ErrorDetail[] = [];
      const value = new Decimal(input.valuationAmount);

      if (isCash) {
        const chosen = auth.branchIds[0];
        if (!chosen) {
          throw new BusinessRuleError('Assign at least one branch before recording a cash purchase');
        }
        branchId = chosen;
      } else {
        if (!input.invoiceId) {
          throw new ValidationFailedError('Choose the invoice to credit', [
            { field: 'invoiceId', message: 'Choose the invoice to credit' },
          ]);
        }
        const locked = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM invoices WHERE id = ${input.invoiceId}::uuid FOR UPDATE`;
        if (locked.length === 0) throw new NotFoundError('Invoice', input.invoiceId);
        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId } });
        if (invoice.status !== 'ISSUED')
          throw new BusinessRuleError('Only an issued invoice can take a vehicle in part payment', [
            { field: 'invoiceId', message: `This invoice is ${invoice.status.toLowerCase()}` },
          ]);
        if (value.gt(invoice.total))
          problems.push({
            field: 'valuationAmount',
            message: `The value is more than the invoice (${invoice.total.toFixed(2)})`,
          });
        branchId = invoice.branchId;
        invoiceId = invoice.id;
        customerId = invoice.customerId;
      }

      await this.checkVehicle(tx, input, problems);
      await this.checkItems(tx, input, problems);
      if (problems.length > 0)
        throw new ValidationFailedError('This trade-in cannot be made', problems);

      const tradeInNo = await this.documents.next(tx, {
        branchId,
        docType: 'TRADE_IN',
      });
      const created = await tx.outsideTradeIn.create({
        data: {
          branchId,
          tradeInNo,
          kind: input.kind,
          status: 'PENDING',
          invoiceId,
          sellerName: input.sellerName ?? null,
          sellerPhone: input.sellerPhone ?? null,
          payoutModeCode: input.payoutModeCode ?? null,
          vehicleDescription: input.vehicleDescription,
          sourceName: input.sourceName,
          sourceInvoiceNo: input.sourceInvoiceNo ?? null,
          serialNo: input.serialNo,
          chassisNo: input.chassisNo ?? null,
          vehicleItemId: input.vehicleItemId ?? null,
          valuationAmount: value,
          disposition: input.disposition,
          reason: input.reason,
          createdBy: auth.userId,
          updatedBy: auth.userId,
        },
      });
      for (const part of input.parts) {
        await tx.outsideTradeInPart.create({
          data: {
            branchId,
            tradeInId: created.id,
            itemId: part.itemId,
            qty: part.qty,
            createdBy: auth.userId,
            updatedBy: auth.userId,
          },
        });
      }
      await this.audit.record(tx, {
        action: 'TRADE_IN_REQUESTED',
        entityType: 'OutsideTradeIn',
        entityId: created.id,
        branchId,
        newValue: {
          tradeInNo,
          kind: input.kind,
          invoiceId,
          sellerName: input.sellerName ?? null,
          vehicle: input.vehicleDescription,
          serialNo: input.serialNo,
          boughtFrom: input.sourceName,
          valuation: value.toFixed(2),
          disposition: input.disposition,
          parts: input.parts.length,
          reason: input.reason,
        },
      });
      await this.outbox.enqueue(tx, {
        eventType: 'trade_in.requested',
        branchId,
        payload: {
          tradeInId: created.id,
          tradeInNo,
          customerId,
          requestedBy: auth.userId,
        },
      });
      return this.present(tx, created.id);
    });
  }

  /** The person who asked withdraws a request that is still waiting. */
  async cancel(auth: AuthContext, id: string, body: unknown): Promise<TradeIn> {
    const input = CancelTradeInRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await this.lock(tx, id, input.rowVersion);
      if (current.status !== 'PENDING')
        throw new InvalidStateError('The trade-in', current.status, 'CANCELLED');
      if (current.createdBy !== auth.userId)
        throw new ForbiddenError(
          'Only the person who asked for a trade-in can withdraw it. A manager can reject it instead',
        );
      await tx.outsideTradeIn.update({
        where: { id },
        data: { status: 'CANCELLED', updatedBy: auth.userId },
      });
      await this.audit.record(tx, {
        action: 'TRADE_IN_CANCELLED',
        entityType: 'OutsideTradeIn',
        entityId: id,
        branchId: current.branchId,
        oldValue: { status: 'PENDING' },
        newValue: { status: 'CANCELLED', tradeInNo: current.tradeInNo },
      });
      return this.present(tx, id);
    });
  }

  // ---------- deciding ----------

  async reject(auth: AuthContext, id: string, body: unknown): Promise<TradeIn> {
    const input = RejectTradeInRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await this.lock(tx, id, input.rowVersion);
      if (current.status !== 'PENDING')
        throw new InvalidStateError('The trade-in', current.status, 'REJECTED');
      await tx.outsideTradeIn.update({
        where: { id },
        data: {
          status: 'REJECTED',
          decidedBy: auth.userId,
          decidedAt: new Date(),
          decisionNote: input.note,
          updatedBy: auth.userId,
        },
      });
      await this.audit.record(tx, {
        action: 'TRADE_IN_REJECTED',
        entityType: 'OutsideTradeIn',
        entityId: id,
        branchId: current.branchId,
        oldValue: { status: 'PENDING' },
        newValue: { status: 'REJECTED', tradeInNo: current.tradeInNo, note: input.note },
      });
      await this.outbox.enqueue(tx, {
        eventType: 'trade_in.rejected',
        branchId: current.branchId,
        payload: { tradeInId: id, tradeInNo: current.tradeInNo, rejectedBy: auth.userId },
      });
      return this.present(tx, id);
    });
  }

  /**
   * Approves a trade-in, and in one transaction: the vehicle goes where it was asked to go (into stock as a returned unit, into
   * parts added to stock, or nowhere when scrapped), and its value is paid in as a trade-in credit applied to the invoice.
   * Nothing is half done. Above the approval limit only a Super Admin may approve.
   */
  async approve(auth: AuthContext, id: string, body: unknown): Promise<TradeIn> {
    const input = ApproveTradeInRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const peek = await tx.outsideTradeIn.findUnique({
        where: { id },
        include: { invoice: { select: { customerId: true } } },
      });
      if (!peek) throw new NotFoundError('Trade-in', id);
      // Customer first, then the trade-in: the order every path that takes money for this customer uses.
      if (peek.invoice) {
        await tx.$queryRaw`SELECT id FROM customers WHERE id = ${peek.invoice.customerId}::uuid FOR UPDATE`;
      }
      const current = await this.lock(tx, id, input.rowVersion);
      if (current.status !== 'PENDING')
        throw new InvalidStateError('The trade-in', current.status, 'APPROVED');
      if (current.createdBy === auth.userId && !auth.isSuperAdmin)
        throw new ForbiddenError(
          'You cannot approve a trade-in you asked for. Ask another approver to approve it',
        );
      const limit = (await this.settings.tradeInLimit(tx)) ?? undefined;
      if (
        limit !== undefined &&
        !auth.isSuperAdmin &&
        current.valuationAmount.gt(new Decimal(limit))
      )
        throw new ForbiddenError(
          `A trade-in valued above ${limit} needs a Super Admin to approve it. This one is valued at ${current.valuationAmount.toFixed(2)}`,
        );

      let paymentId: string | null = null;
      let receiptNo: string | null = null;
      let appliedStr = '0.00';

      if (current.kind === 'PART_PAYMENT') {
        if (!current.invoiceId || !peek.invoice)
          throw new BusinessRuleError('Missing linked invoice for part-payment trade-in');
        const invoice = await tx.invoice.findUniqueOrThrow({
          where: { id: current.invoiceId },
          select: { status: true },
        });
        if (invoice.status !== 'ISSUED')
          throw new BusinessRuleError('The invoice of this trade-in is no longer issued', [
            { field: 'invoiceId', message: 'The invoice must still be issued' },
          ]);
        const serialUnitId = await this.takeIntoStock(tx, current);
        const balance = await tx.$queryRaw<BalanceRow[]>(
          balancesSql(Prisma.sql`i.id = ${current.invoiceId}::uuid`),
        );
        const outstanding = new Decimal(balance[0]?.outstanding ?? '0');
        const applied = Decimal.min(current.valuationAmount, outstanding);
        appliedStr = applied.toFixed(2);
        const request = RecordPaymentRequestSchema.parse({
          customerId: peek.invoice.customerId,
          branchId: current.branchId,
          mode: 'EXCHANGE',
          amount: current.valuationAmount.toFixed(2),
          paidOn: todayInIndia(),
          reference: current.tradeInNo,
          note: `Vehicle ${current.serialNo} taken in from ${current.sourceName}`,
          idempotencyKey: `trade-in-${id}`,
          allocations: applied.gt(0)
            ? [{ invoiceId: current.invoiceId, amount: appliedStr }]
            : [],
        });
        const payment = await this.payments.recordInTx(tx, auth, request, current.branchId, null, {
          allowReservedMode: true,
        });
        paymentId = payment.id;
        receiptNo = payment.receiptNo;
        await tx.outsideTradeIn.update({
          where: { id },
          data: {
            status: 'APPROVED',
            decidedBy: auth.userId,
            decidedAt: new Date(),
            decisionNote: input.note ?? null,
            tradeInPaymentId: paymentId,
            serialUnitId,
            updatedBy: auth.userId,
          },
        });
      } else {
        const serialUnitId = await this.takeIntoStock(tx, current);
        await tx.outsideTradeIn.update({
          where: { id },
          data: {
            status: 'APPROVED',
            decidedBy: auth.userId,
            decidedAt: new Date(),
            decisionNote: input.note ?? null,
            serialUnitId,
            updatedBy: auth.userId,
          },
        });
      }

      await this.audit.record(tx, {
        action: 'TRADE_IN_APPROVED',
        entityType: 'OutsideTradeIn',
        entityId: id,
        branchId: current.branchId,
        oldValue: { status: 'PENDING' },
        newValue: {
          status: 'APPROVED',
          kind: current.kind,
          tradeInNo: current.tradeInNo,
          disposition: current.disposition,
          valuation: current.valuationAmount.toFixed(2),
          tradeInReceipt: receiptNo,
          appliedToInvoice: appliedStr,
        },
      });
      await this.outbox.enqueue(tx, {
        eventType: 'trade_in.approved',
        branchId: current.branchId,
        payload: {
          tradeInId: id,
          tradeInNo: current.tradeInNo,
          customerId: peek.invoice?.customerId ?? null,
          approvedBy: auth.userId,
        },
      });
      return this.present(tx, id);
    });
  }

  /** Marks an approved cash-purchase old product as paid out to the seller. */
  async recordPayout(auth: AuthContext, id: string, body: unknown): Promise<TradeIn> {
    const input = RecordTradeInPayoutRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await this.lock(tx, id, input.rowVersion);
      if (current.kind !== 'CASH_PURCHASE')
        throw new BusinessRuleError('Payouts apply only to standalone cash-purchase trade-ins');
      if (current.status !== 'APPROVED')
        throw new BusinessRuleError('Approve the purchase before recording the payout');
      if (current.paidOutAt)
        throw new BusinessRuleError('This cash purchase has already been paid out');
      await tx.outsideTradeIn.update({
        where: { id },
        data: {
          payoutModeCode: input.paymentModeCode,
          payoutReference: input.reference ?? null,
          paidOutAt: new Date(),
          paidOutBy: auth.userId,
          updatedBy: auth.userId,
        },
      });
      await this.audit.record(tx, {
        action: 'TRADE_IN_PAID_OUT',
        entityType: 'OutsideTradeIn',
        entityId: id,
        branchId: current.branchId,
        newValue: {
          tradeInNo: current.tradeInNo,
          amount: current.valuationAmount.toFixed(2),
          paymentModeCode: input.paymentModeCode,
          reference: input.reference ?? null,
        },
      });
      return this.present(tx, id);
    });
  }

  // ---------- stock ----------

  /**
   * For resale the vehicle comes in as a returned unit (to be looked over and made available by a stock adjustment). A
   * dismantled one adds its parts to available stock. A scrapped one never enters our stock, so there is nothing to post.
   * Returns the new serial unit for resale.
   */
  private async takeIntoStock(
    tx: TxClient,
    trade: TradeInRow | Prisma.OutsideTradeInGetPayload<object>,
  ): Promise<string | null> {
    const base = {
      branchId: trade.branchId,
      sourceDocId: trade.id,
      sourceDocType: 'TRADE_IN' as const,
      movementType: 'EXCHANGE_IN' as const,
    };
    if (trade.disposition === 'RESALE') {
      if (!trade.vehicleItemId) throw new BusinessRuleError('Choose the vehicle model to keep it');
      const unitId = await this.posting.createSerialUnit(tx, {
        branchId: trade.branchId,
        itemId: trade.vehicleItemId,
        serialNo: trade.serialNo,
        chassisNo: trade.chassisNo ?? undefined,
        state: 'RETURNED',
      });
      await this.posting.post(tx, {
        ...base,
        itemId: trade.vehicleItemId,
        state: 'RETURNED',
        qtyDelta: 1,
        serialUnitId: unitId,
      });
      return unitId;
    }
    if (trade.disposition === 'PARTS') {
      const parts = await tx.outsideTradeInPart.findMany({
        where: { tradeInId: trade.id },
        orderBy: { itemId: 'asc' },
      });
      for (const part of parts)
        await this.posting.post(tx, {
          ...base,
          itemId: part.itemId,
          state: 'AVAILABLE',
          qtyDelta: part.qty,
        });
    }
    return null;
  }

  // ---------- checks ----------

  private async checkVehicle(
    tx: TxClient,
    input: { serialNo: string; chassisNo?: string | undefined },
    problems: ErrorDetail[],
  ): Promise<void> {
    const known = await tx.serialUnit.findFirst({
      where: {
        OR: [
          { serialNo: { equals: input.serialNo, mode: 'insensitive' } },
          ...(input.chassisNo
            ? [{ chassisNo: { equals: input.chassisNo, mode: 'insensitive' as const } }]
            : []),
        ],
      },
      select: { serialNo: true },
    });
    if (known)
      problems.push({
        field: 'serialNo',
        message: `We already have a vehicle with this number (${known.serialNo}). If we sold it, take it back as an exchange`,
      });
    const open = await tx.outsideTradeIn.findFirst({
      where: {
        status: { in: ['PENDING', 'APPROVED'] },
        serialNo: { equals: input.serialNo, mode: 'insensitive' },
      },
      select: { tradeInNo: true },
    });
    if (open)
      problems.push({
        field: 'serialNo',
        message: `This vehicle is already in trade-in ${open.tradeInNo}`,
      });
  }

  private async checkItems(
    tx: TxClient,
    input: {
      disposition: string;
      vehicleItemId?: string | undefined;
      parts: { itemId: string }[];
    },
    problems: ErrorDetail[],
  ): Promise<void> {
    if (input.disposition === 'RESALE' && input.vehicleItemId) {
      const item = await tx.item.findUnique({
        where: { id: input.vehicleItemId },
        select: { isSerialized: true, isActive: true },
      });
      if (!item || !item.isActive)
        problems.push({ field: 'vehicleItemId', message: 'This vehicle model is not available' });
      else if (!item.isSerialized)
        problems.push({
          field: 'vehicleItemId',
          message: 'A vehicle kept for resale must be a model tracked by serial number',
        });
    }
    if (input.disposition === 'PARTS') {
      const items = await tx.item.findMany({
        where: { id: { in: input.parts.map((p) => p.itemId) } },
        select: { id: true, itemCode: true, isSerialized: true, isActive: true },
      });
      input.parts.forEach((part, index) => {
        const item = items.find((i) => i.id === part.itemId);
        if (!item || !item.isActive)
          problems.push({ field: `parts.${index}.itemId`, message: 'This part is not available' });
        else if (item.isSerialized)
          problems.push({
            field: `parts.${index}.itemId`,
            message: `${item.itemCode} is tracked by serial number, so it cannot be added as a loose part`,
          });
      });
    }
  }

  // ---------- helpers ----------

  private async lock(tx: TxClient, id: string, rowVersion: number) {
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM outside_trade_ins WHERE id = ${id}::uuid FOR UPDATE`;
    if (rows.length === 0) throw new NotFoundError('Trade-in', id);
    const row = await tx.outsideTradeIn.findUniqueOrThrow({ where: { id } });
    if (row.rowVersion !== rowVersion) throw new ConflictError(STALE);
    return row;
  }

  private async present(tx: TxClient, id: string): Promise<TradeIn> {
    const row = await tx.outsideTradeIn.findUnique({ where: { id }, include: TRADE_IN_INCLUDE });
    if (!row) throw new NotFoundError('Trade-in', id);
    const users = await tx.user.findMany({
      where: { id: { in: tradeInUserIds(row) } },
      select: { id: true, fullName: true },
    });
    return toTradeInDto(row, new Map(users.map((u) => [u.id, u.fullName])));
  }
}
