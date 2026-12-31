//apps/api/src/features/purchasing/discrepancies.service.ts
import { DISCREPANCY_SORT_FIELDS } from '@erp/contracts';
import { Inject, Injectable } from '@nestjs/common';
import {
  ALLOWED_POST_RECEIPT_RESOLUTIONS,
  ALLOWED_RESOLUTIONS,
  ALLOWED_TRANSFER_RESOLUTIONS,
  DiscrepancyListQuerySchema,
  ResolveDiscrepancyRequestSchema,
} from '@erp/contracts';
import type {
  Discrepancy,
  DiscrepancyListResponse,
  DiscrepancyResolutionName,
  ReceivedSerial,
} from '@erp/contracts';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service.js';
import {
  BusinessRuleError,
  ConflictError,
  InvalidStateError,
  NotFoundError,
  ValidationFailedError,
} from '../../common/errors/domain-errors.js';
import { OutboxService } from '../../common/outbox/outbox.service.js';
import { buildPage, toOrderBy, toSkipTake } from '../../common/pagination/pagination.js';
import type { TxClient } from '../../common/prisma/scoped-prisma.service.js';
import { TransactionService } from '../../common/prisma/transaction.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { StockPostingService } from '../stock/stock-posting.service.js';
import { PurchaseReturnsService } from './purchase-returns.service.js';
import { refreshPoStatus } from './purchasing-queries.js';

const INCLUDE = {
  branch: true,
  actualItem: true,
  receiptLine: {
    include: {
      item: true,
      poLine: true,
      receipt: { include: { po: { include: { supplier: true } } } },
    },
  },
  transferLine: { include: { item: true, transfer: true } },
} satisfies Prisma.DiscrepancyInclude;
type Row = Prisma.DiscrepancyGetPayload<{ include: typeof INCLUDE }>;

const asDate = (value: string | undefined): Date | null =>
  value ? new Date(`${value}T00:00:00.000Z`) : null;

const allowedFor = (row: Pick<Row, 'transferLine' | 'isPostReceipt' | 'type'>) => {
  if (row.transferLine) return ALLOWED_TRANSFER_RESOLUTIONS[row.type];
  if (row.isPostReceipt) return ALLOWED_POST_RECEIPT_RESOLUTIONS[row.type];
  return ALLOWED_RESOLUTIONS[row.type];
};

const toDto = (row: Row): Discrepancy => {
  const item = row.receiptLine?.item ?? row.transferLine?.item ?? null;
  return {
    id: row.id,
    branchId: row.branchId,
    branchCode: row.branch.code,
    type: row.type,
    qty: row.qty,
    status: row.status,
    resolution: row.resolution,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    itemId: item?.id ?? null,
    itemCode: item?.itemCode ?? null,
    itemName: item?.name ?? null,
    documentNo: row.receiptLine?.receipt.grnNo ?? row.transferLine?.transfer.transferNo ?? null,
    supplierName: row.receiptLine?.receipt.po?.supplier.name ?? null,
    allowedResolutions: row.status === 'OPEN' ? [...allowedFor(row)] : [],
    isPostReceipt: row.isPostReceipt,
    isSerialized: item?.isSerialized ?? false,
    note: row.note,
    replacementNote: row.replacementNote,
    actualItemId: row.actualItem?.id ?? null,
    actualItemCode: row.actualItem?.itemCode ?? null,
    actualItemName: row.actualItem?.name ?? null,
    rowVersion: row.rowVersion,
    createdAt: row.createdAt.toISOString(),
  };
};

/**
 * The workflow that settles anything that arrived wrong: goods received from suppliers,
 * post-receipt discrepancies discovered after quick/blind unloads, and transfer discrepancies.
 */
@Injectable()
export class DiscrepanciesService {
  constructor(
    @Inject(TransactionService) private readonly transactions: TransactionService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(OutboxService) private readonly outbox: OutboxService,
    @Inject(StockPostingService) private readonly posting: StockPostingService,
    @Inject(PurchaseReturnsService) private readonly returns: PurchaseReturnsService,
  ) {}

  async list(rawQuery: unknown): Promise<DiscrepancyListResponse> {
    const query = DiscrepancyListQuerySchema.parse(rawQuery);
    const where: Prisma.DiscrepancyWhereInput = {
      ...(query.status !== 'all' ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.branchId ? { branchId: query.branchId } : {}),
    };
    return this.transactions.run(async (tx) => {
      const [rows, total] = await Promise.all([
        tx.discrepancy.findMany({
          where,
          include: INCLUDE,
          orderBy: toOrderBy(DISCREPANCY_SORT_FIELDS, query, { field: 'createdAt', order: 'desc' }),
          ...toSkipTake(query),
        }),
        tx.discrepancy.count({ where }),
      ]);
      return buildPage(rows.map(toDto), total, query);
    });
  }

  async get(id: string): Promise<Discrepancy> {
    return this.transactions.run((tx) => this.load(tx, id));
  }

  async resolve(auth: AuthContext, id: string, body: unknown): Promise<Discrepancy> {
    const input = ResolveDiscrepancyRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const locked = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM discrepancies WHERE id = ${id}::uuid FOR UPDATE`;
      if (locked.length === 0) throw new NotFoundError('Discrepancy', id);
      const current = await tx.discrepancy.findUniqueOrThrow({ where: { id }, include: INCLUDE });
      if (current.status !== 'OPEN')
        throw new InvalidStateError('Discrepancy', 'RESOLVED', 'RESOLVED');
      if (current.rowVersion !== input.rowVersion)
        throw new ConflictError(
          'This discrepancy was changed by someone else. Reload it and try again',
        );
      if (!(allowedFor(current) as readonly string[]).includes(input.resolution))
        throw new BusinessRuleError(
          `A ${current.type.toLowerCase().replace('_', ' ')} discrepancy cannot be settled by ${input.resolution.toLowerCase().replace('_', ' ')}`,
          [{ field: 'resolution', message: 'Choose one of the allowed decisions' }],
        );
      const line = current.receiptLine;
      const item = line?.item ?? current.transferLine?.item;
      if (!item) throw new BusinessRuleError('This discrepancy has no goods to settle');

      await this.applyStock(
        tx,
        auth,
        current,
        item,
        line,
        input.resolution,
        input.note,
        input.replacementSerials,
      );
      await tx.discrepancy.update({
        where: { id },
        data: {
          status: 'RESOLVED',
          resolution: input.resolution,
          resolvedAt: new Date(),
          ...(input.resolution === 'REPLACEMENT_RECEIVED'
            ? { replacementNote: input.note?.trim() || null }
            : {}),
          updatedBy: auth.userId,
        },
      });
      if (line?.receipt.poId) await refreshPoStatus(tx, line.receipt.poId);
      await this.audit.record(tx, {
        action: 'DISCREPANCY_RESOLVED',
        entityType: 'Discrepancy',
        entityId: id,
        branchId: current.branchId,
        oldValue: { status: 'OPEN' },
        newValue: {
          status: 'RESOLVED',
          type: current.type,
          qty: current.qty,
          isPostReceipt: current.isPostReceipt,
          resolution: input.resolution,
          note: input.note ?? null,
        },
      });
      await this.outbox.enqueue(tx, {
        eventType: 'purchasing.discrepancy.resolved',
        payload: { discrepancyId: id, resolution: input.resolution },
        branchId: current.branchId,
      });
      return this.load(tx, id);
    });
  }

  /** What each decision does to stock and supplier accounting. */
  private async applyStock(
    tx: TxClient,
    auth: AuthContext,
    discrepancy: Row,
    item: { id: string; itemCode: string; isSerialized: boolean },
    line: Row['receiptLine'],
    resolution: DiscrepancyResolutionName,
    note: string | undefined,
    replacementSerials: ReceivedSerial[] | undefined,
  ): Promise<void> {
    const base = { branchId: discrepancy.branchId, itemId: item.id };

    // 1. Replacement received from supplier (no duplicate supplier billing; original PO already charged once).
    if (resolution === 'REPLACEMENT_RECEIVED') {
      if (discrepancy.type !== 'SHORT') {
        // Clear the quarantined wrong/damaged units handed back to the supplier.
        const qParts = await this.quarantinedParts(tx, discrepancy, item);
        for (const part of qParts) {
          if (part.serialUnitId)
            await this.posting.moveSerialUnit(tx, {
              unitId: part.serialUnitId,
              branchId: base.branchId,
              from: ['QUARANTINE'],
              to: 'RETURNED',
            });
          await this.posting.post(tx, {
            ...base,
            ...(part.serialUnitId ? { serialUnitId: part.serialUnitId } : {}),
            state: 'QUARANTINE',
            qtyDelta: -part.qty,
            movementType: 'PURCHASE_RETURN',
            sourceDocType: 'DISCREPANCY',
            sourceDocId: discrepancy.id,
          });
        }
      }
      // Receive the replacement units directly into AVAILABLE stock.
      if (!item.isSerialized) {
        await this.posting.post(tx, {
          ...base,
          state: 'AVAILABLE',
          qtyDelta: discrepancy.qty,
          movementType: 'PURCHASE_RECEIPT',
          sourceDocType: 'DISCREPANCY',
          sourceDocId: discrepancy.id,
        });
        return;
      }
      if (!replacementSerials || replacementSerials.length !== discrepancy.qty)
        throw new ValidationFailedError('Replacement serial numbers are required', [
          {
            field: 'replacementSerials',
            message: `Enter ${discrepancy.qty} replacement serial number(s) for ${item.itemCode}`,
          },
        ]);
      const seen = new Set<string>();
      for (const serial of replacementSerials) {
        if (seen.has(serial.serialNo))
          throw new ValidationFailedError('Duplicate replacement serial number', [
            { field: 'replacementSerials', message: `${serial.serialNo} appears twice` },
          ]);
        seen.add(serial.serialNo);
        const unitId = await this.posting.createSerialUnit(tx, {
          ...base,
          serialNo: serial.serialNo,
          chassisNo: serial.chassisNo,
          state: 'AVAILABLE',
        });
        await this.posting.post(tx, {
          ...base,
          serialUnitId: unitId,
          state: 'AVAILABLE',
          qtyDelta: 1,
          movementType: 'PURCHASE_RECEIPT',
          sourceDocType: 'DISCREPANCY',
          sourceDocId: discrepancy.id,
        });
        if (serial.manufacturedOn || serial.expiryOn || serial.warrantyMonths !== undefined) {
          await tx.battery.create({
            data: {
              serialUnitId: unitId,
              manufacturedOn: asDate(serial.manufacturedOn),
              expiryOn: asDate(serial.expiryOn),
              warrantyMonths: serial.warrantyMonths ?? null,
              warrantyEnd: null,
            },
          });
        }
      }
      return;
    }

    // 2. SHORT discrepancy settled via RETURN (supplier credit on post-receipt shortage), CLAIM, or WRITE_OFF.
    if (discrepancy.type === 'SHORT') {
      if (resolution === 'RETURN' && discrepancy.isPostReceipt) {
        if (!line?.receipt.po)
          throw new BusinessRuleError(
            'This receipt has no purchase order, so no supplier credit can be raised',
          );
        const unitCost = line.poLine?.unitCost ?? new Prisma.Decimal(0);
        // Ghost stock was already deducted from AVAILABLE when the shortage was reported;
        // creating the PurchaseReturn credits the supplier balance at the PO unit cost.
        await this.returns.createRecord(tx, auth, {
          branchId: base.branchId,
          supplierId: line.receipt.po.supplierId,
          poId: line.receipt.po.id,
          discrepancyId: discrepancy.id,
          reason:
            note?.trim() ||
            discrepancy.note ||
            'Supplier credit for post-receipt shortage',
          lines: [
            {
              poLineId: line.poLineId,
              itemId: item.id,
              serialUnitId: null,
              qty: discrepancy.qty,
              unitCost,
            },
          ],
        });
        return;
      }
      // Goods that never arrived by transfer are still held "in transit" at the receiving branch until written off.
      if (discrepancy.transferLine) await this.writeOffInTransit(tx, discrepancy, item);
      return;
    }

    const parts = await this.quarantinedParts(tx, discrepancy, item);

    if (resolution === 'ACCEPT') {
      for (const part of parts) {
        const unit = part.serialUnitId ? { serialUnitId: part.serialUnitId } : {};
        if (part.serialUnitId)
          await this.posting.moveSerialUnit(tx, {
            unitId: part.serialUnitId,
            branchId: base.branchId,
            from: ['QUARANTINE'],
            to: 'AVAILABLE',
          });
        for (const [state, qtyDelta] of [
          ['QUARANTINE', -part.qty],
          ['AVAILABLE', part.qty],
        ] as const)
          await this.posting.post(tx, {
            ...base,
            ...unit,
            state,
            qtyDelta,
            movementType: 'STATE_CHANGE',
            sourceDocType: 'DISCREPANCY',
            sourceDocId: discrepancy.id,
          });
      }
      return;
    }
    if (resolution === 'RETURN') {
      if (!line)
        throw new BusinessRuleError('Goods that came by transfer cannot be returned to a supplier');
      const po = line.receipt.po;
      if (!po)
        throw new BusinessRuleError(
          'This receipt has no purchase order, so there is no supplier to return to',
        );
      // Post-receipt discrepancies were already charged via qtyAccepted, so returning them credits the PO unit cost.
      const unitCost = discrepancy.isPostReceipt
        ? (line.poLine?.unitCost ?? new Prisma.Decimal(0))
        : new Prisma.Decimal(0);
      const created = await this.returns.createRecord(tx, auth, {
        branchId: base.branchId,
        supplierId: po.supplierId,
        poId: po.id,
        discrepancyId: discrepancy.id,
        reason:
          note?.trim() ||
          discrepancy.note ||
          `Returned after a ${discrepancy.type.toLowerCase().replace('_', ' ')} discrepancy`,
        lines: parts.map((part) => ({
          poLineId: line.poLineId,
          itemId: item.id,
          serialUnitId: part.serialUnitId,
          qty: part.qty,
          unitCost,
        })),
      });
      for (const part of parts)
        await this.returns.takeOut(
          tx,
          base.branchId,
          { itemId: item.id, ...part },
          'QUARANTINE',
          created.id,
          'PURCHASE_RETURN',
        );
      return;
    }
    // WRITE_OFF of damaged or wrong stock: it leaves quarantine for good.
    for (const part of parts) {
      if (part.serialUnitId)
        await this.posting.moveSerialUnit(tx, {
          unitId: part.serialUnitId,
          branchId: base.branchId,
          from: ['QUARANTINE'],
          to: 'SCRAPPED',
        });
      await this.posting.post(tx, {
        ...base,
        state: 'QUARANTINE',
        qtyDelta: -part.qty,
        movementType: 'WRITE_OFF',
        sourceDocType: 'DISCREPANCY',
        sourceDocId: discrepancy.id,
        ...(part.serialUnitId ? { serialUnitId: part.serialUnitId } : {}),
      });
    }
  }

  private async quarantinedParts(
    tx: TxClient,
    discrepancy: Row,
    item: { id: string; isSerialized: boolean },
  ): Promise<{ serialUnitId: string | null; qty: number }[]> {
    if (!item.isSerialized) return [{ serialUnitId: null, qty: discrepancy.qty }];
    const unitIds = (
      await tx.stockLedger.findMany({
        where: {
          sourceDocType: 'DISCREPANCY',
          sourceDocId: discrepancy.id,
          state: 'QUARANTINE',
          qtyDelta: { gt: 0 },
          serialUnitId: { not: null },
        },
        select: { serialUnitId: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
    ).flatMap((row) => (row.serialUnitId ? [row.serialUnitId] : []));
    if (unitIds.length !== discrepancy.qty)
      throw new BusinessRuleError('The serial units of this discrepancy cannot be found');
    return unitIds.map((serialUnitId) => ({ serialUnitId, qty: 1 }));
  }

  private async writeOffInTransit(
    tx: TxClient,
    discrepancy: Row,
    item: { id: string; isSerialized: boolean },
  ): Promise<void> {
    const unitId = item.isSerialized ? (discrepancy.transferLine?.serialUnitId ?? null) : null;
    if (item.isSerialized && !unitId)
      throw new BusinessRuleError('The serial unit of this discrepancy cannot be found');
    if (unitId)
      await this.posting.moveSerialUnit(tx, {
        unitId,
        branchId: discrepancy.branchId,
        from: ['IN_TRANSIT'],
        to: 'SCRAPPED',
      });
    await this.posting.post(tx, {
      branchId: discrepancy.branchId,
      itemId: item.id,
      state: 'IN_TRANSIT',
      qtyDelta: -discrepancy.qty,
      movementType: 'WRITE_OFF',
      sourceDocType: 'DISCREPANCY',
      sourceDocId: discrepancy.id,
      ...(unitId ? { serialUnitId: unitId } : {}),
    });
  }

  private async load(tx: TxClient, id: string): Promise<Discrepancy> {
    const row = await tx.discrepancy.findUnique({ where: { id }, include: INCLUDE });
    if (!row) throw new NotFoundError('Discrepancy', id);
    return toDto(row);
  }
}
