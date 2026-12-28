import { Inject, Injectable } from '@nestjs/common';
import {
  DeliverVehicleRequestSchema,
  UpdateVehicleFinanceRequestSchema,
  UpdateVehicleInsuranceRequestSchema,
  UpdateVehicleRegistrationRequestSchema,
  VehicleSaleListQuerySchema,
  todayInIndia,
} from '@erp/contracts';
import type {
  VehicleDeliveryStatus,
  VehicleFinanceType,
  VehicleInsuranceStatus,
  VehicleRegistrationStatus,
  VehicleSale,
  VehicleSaleListResponse,
} from '@erp/contracts';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service.js';
import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import { TransactionService } from '../../common/prisma/transaction.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { loadCompanyProfile } from '../settings/company-profile.js';
import { buildVehicleRegistrationPdf } from './vehicle-registration-pdf.js';

const VEHICLE_INCLUDE = {
  branch: { select: { code: true, name: true } },
  invoice: {
    select: {
      invoiceNo: true,
      issuedOn: true,
      total: true,
      status: true,
      paymentAllocations: {
        where: { payment: { reversal: null } },
        select: { amount: true },
      },
      creditNotes: {
        where: { status: 'APPROVED' },
        select: { amount: true },
      },
    },
  },
  customer: {
    select: { name: true, phone: true, address: true },
  },
  item: {
    select: { itemCode: true, name: true },
  },
  serialUnit: {
    select: { serialNo: true, chassisNo: true },
  },
  deliverer: { select: { fullName: true } },
  overrideUser: { select: { fullName: true } },
} satisfies Prisma.VehicleSaleInclude;

type VehicleSaleRow = Prisma.VehicleSaleGetPayload<{ include: typeof VEHICLE_INCLUDE }>;

const day = (value: Date | null): string | null =>
  value ? value.toISOString().slice(0, 10) : null;
const parseDay = (value: string | null | undefined): Date | null =>
  value ? new Date(`${value}T00:00:00.000Z`) : null;
const money = (value: { toFixed: (places: number) => string }): string => value.toFixed(2);

function computeDealershipDues(row: VehicleSaleRow): {
  invoiceTotal: number;
  paidAmount: number;
  dueAmount: number;
} {
  const invoiceTotal = Number(row.invoice.total);
  const paidAmount = row.invoice.paymentAllocations.reduce(
    (sum, alloc) => sum + Number(alloc.amount),
    0,
  );
  const credited = row.invoice.creditNotes.reduce((sum, cn) => sum + Number(cn.amount), 0);
  const dueAmount = Math.max(0, Number((invoiceTotal - paidAmount - credited).toFixed(2)));
  return { invoiceTotal, paidAmount, dueAmount };
}

function toVehicleDto(row: VehicleSaleRow): VehicleSale {
  const { invoiceTotal, paidAmount, dueAmount } = computeDealershipDues(row);
  return {
    id: row.id,
    branchId: row.branchId,
    branchCode: row.branch.code,
    invoiceId: row.invoiceId,
    invoiceNo: row.invoice.invoiceNo,
    issuedOn: day(row.invoice.issuedOn),
    customerId: row.customerId,
    customerName: row.customer.name,
    customerPhone: row.customer.phone,
    customerAddress: row.customer.address,
    itemId: row.itemId,
    itemCode: row.item?.itemCode ?? null,
    modelName: row.modelName ?? row.item?.name ?? null,
    serialUnitId: row.serialUnitId,
    serialNo: row.serialUnit?.serialNo ?? null,
    chassisNo: row.chassisNo ?? row.serialUnit?.chassisNo ?? row.serialUnit?.serialNo ?? null,
    motorNo: row.motorNo,

    invoiceTotal: invoiceTotal.toFixed(2),
    paidAmount: paidAmount.toFixed(2),
    dueAmount: dueAmount.toFixed(2),

    insuranceRequired: row.insuranceRequired,
    insuranceStatus: row.insuranceStatus as VehicleInsuranceStatus,
    insuranceProvider: row.insuranceProvider,
    insurancePolicyNo: row.insurancePolicyNo,
    insuranceAmount: money(row.insuranceAmount),
    insuranceDoneOn: day(row.insuranceDoneOn),

    registrationRequired: row.registrationRequired,
    registrationStatus: row.registrationStatus as VehicleRegistrationStatus,
    registrationNo: row.registrationNo,
    registrationAmount: money(row.registrationAmount),
    registrationAppliedOn: day(row.registrationAppliedOn),
    registrationDoneOn: day(row.registrationDoneOn),
    rtoOffice: row.rtoOffice,

    financeType: row.financeType as VehicleFinanceType,
    financierName: row.financierName,
    loanAccountNo: row.loanAccountNo,
    financeAmount: money(row.financeAmount),
    downPaymentAmount: money(row.downPaymentAmount),
    emiAmount: money(row.emiAmount),
    emiTenureMonths: row.emiTenureMonths,
    financeDisbursed: row.financeDisbursed,
    financeDisbursedOn: day(row.financeDisbursedOn),

    deliveryStatus: row.deliveryStatus as VehicleDeliveryStatus,
    deliveredOn: day(row.deliveredOn),
    deliveredByName: row.deliverer?.fullName ?? null,
    deliveryDuesOverride: row.deliveryDuesOverride,
    deliveryOverrideReason: row.deliveryOverrideReason,
    deliveryOverrideByName: row.overrideUser?.fullName ?? null,

    notes: row.notes,
    rowVersion: row.rowVersion,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class VehiclesService {
  constructor(
    @Inject(TransactionService) private readonly transactions: TransactionService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(rawQuery: Record<string, unknown>): Promise<VehicleSaleListResponse> {
    const query = VehicleSaleListQuerySchema.parse(rawQuery);
    const filters: Prisma.VehicleSaleWhereInput[] = [{ invoice: { status: { not: 'CANCELLED' } } }];
    if (query.deliveryStatus) filters.push({ deliveryStatus: query.deliveryStatus });
    if (query.insuranceStatus) filters.push({ insuranceStatus: query.insuranceStatus });
    if (query.registrationStatus) filters.push({ registrationStatus: query.registrationStatus });
    if (query.financeType) filters.push({ financeType: query.financeType });
    if (query.search) {
      const term = query.search;
      filters.push({
        OR: [
          { invoice: { invoiceNo: { contains: term, mode: 'insensitive' } } },
          { customer: { name: { contains: term, mode: 'insensitive' } } },
          { customer: { phone: { contains: term, mode: 'insensitive' } } },
          { chassisNo: { contains: term, mode: 'insensitive' } },
          { motorNo: { contains: term, mode: 'insensitive' } },
          { registrationNo: { contains: term, mode: 'insensitive' } },
          { modelName: { contains: term, mode: 'insensitive' } },
        ],
      });
    }
    const where: Prisma.VehicleSaleWhereInput = { AND: filters };
    return this.transactions.run(async (tx) => {
      const [total, rows] = await Promise.all([
        tx.vehicleSale.count({ where }),
        tx.vehicleSale.findMany({
          where,
          include: VEHICLE_INCLUDE,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return {
        items: rows.map(toVehicleDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
      };
    });
  }

  async get(id: string): Promise<VehicleSale> {
    return this.transactions.run(async (tx) => {
      const row = await tx.vehicleSale.findUnique({ where: { id }, include: VEHICLE_INCLUDE });
      if (!row) throw new NotFoundError('Vehicle sale', id);
      return toVehicleDto(row);
    });
  }

  async updateInsurance(auth: AuthContext, id: string, body: unknown): Promise<VehicleSale> {
    const input = UpdateVehicleInsuranceRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await tx.vehicleSale.findUnique({ where: { id }, include: VEHICLE_INCLUDE });
      if (!current) throw new NotFoundError('Vehicle sale', id);
      if (current.rowVersion !== input.rowVersion) {
        throw new ConflictError('This vehicle record was changed by someone else. Reload and try again');
      }
      const nextRequired =
        input.insuranceRequired !== undefined
          ? input.insuranceRequired
          : input.insuranceStatus !== 'NOT_APPLICABLE';
      const updated = await tx.vehicleSale.update({
        where: { id },
        data: {
          insuranceRequired: nextRequired,
          insuranceStatus: input.insuranceStatus,
          ...(input.insuranceProvider !== undefined
            ? { insuranceProvider: input.insuranceProvider || null }
            : {}),
          ...(input.insurancePolicyNo !== undefined
            ? { insurancePolicyNo: input.insurancePolicyNo || null }
            : {}),
          ...(input.insuranceAmount !== undefined
            ? { insuranceAmount: new Prisma.Decimal(input.insuranceAmount) }
            : {}),
          ...(input.insuranceDoneOn !== undefined
            ? { insuranceDoneOn: parseDay(input.insuranceDoneOn) }
            : input.insuranceStatus === 'DONE' && !current.insuranceDoneOn
              ? { insuranceDoneOn: parseDay(todayInIndia()) }
              : {}),
          ...(input.chassisNo !== undefined ? { chassisNo: input.chassisNo || null } : {}),
          ...(input.motorNo !== undefined ? { motorNo: input.motorNo || null } : {}),
          updatedBy: auth.userId,
        },
        include: VEHICLE_INCLUDE,
      });
      await this.audit.record(tx, {
        action: 'VEHICLE_INSURANCE_UPDATED',
        entityType: 'VehicleSale',
        entityId: id,
        branchId: current.branchId,
        oldValue: { insuranceStatus: current.insuranceStatus, policyNo: current.insurancePolicyNo },
        newValue: { insuranceStatus: updated.insuranceStatus, policyNo: updated.insurancePolicyNo },
      });
      return toVehicleDto(updated);
    });
  }

  async updateRegistration(auth: AuthContext, id: string, body: unknown): Promise<VehicleSale> {
    const input = UpdateVehicleRegistrationRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await tx.vehicleSale.findUnique({ where: { id }, include: VEHICLE_INCLUDE });
      if (!current) throw new NotFoundError('Vehicle sale', id);
      if (current.rowVersion !== input.rowVersion) {
        throw new ConflictError('This vehicle record was changed by someone else. Reload and try again');
      }
      // Sequence guard: Insurance must be completed before Registration can be applied or completed
      if (
        current.insuranceRequired &&
        current.insuranceStatus !== 'DONE' &&
        (input.registrationStatus === 'APPLIED' || input.registrationStatus === 'DONE')
      ) {
        throw new BusinessRuleError(
          'Complete vehicle insurance before applying for or completing RTO registration',
          [
            {
              field: 'registrationStatus',
              message: 'Insurance must be marked Done before Registration can proceed',
            },
          ],
        );
      }
      const nextRequired =
        input.registrationRequired !== undefined
          ? input.registrationRequired
          : input.registrationStatus !== 'NOT_APPLICABLE';
      const updated = await tx.vehicleSale.update({
        where: { id },
        data: {
          registrationRequired: nextRequired,
          registrationStatus: input.registrationStatus,
          ...(input.registrationNo !== undefined
            ? { registrationNo: input.registrationNo || null }
            : {}),
          ...(input.registrationAmount !== undefined
            ? { registrationAmount: new Prisma.Decimal(input.registrationAmount) }
            : {}),
          ...(input.registrationAppliedOn !== undefined
            ? { registrationAppliedOn: parseDay(input.registrationAppliedOn) }
            : input.registrationStatus === 'APPLIED' && !current.registrationAppliedOn
              ? { registrationAppliedOn: parseDay(todayInIndia()) }
              : {}),
          ...(input.registrationDoneOn !== undefined
            ? { registrationDoneOn: parseDay(input.registrationDoneOn) }
            : input.registrationStatus === 'DONE' && !current.registrationDoneOn
              ? { registrationDoneOn: parseDay(todayInIndia()) }
              : {}),
          ...(input.rtoOffice !== undefined ? { rtoOffice: input.rtoOffice || null } : {}),
          updatedBy: auth.userId,
        },
        include: VEHICLE_INCLUDE,
      });
      await this.audit.record(tx, {
        action: 'VEHICLE_REGISTRATION_UPDATED',
        entityType: 'VehicleSale',
        entityId: id,
        branchId: current.branchId,
        oldValue: {
          registrationStatus: current.registrationStatus,
          registrationNo: current.registrationNo,
        },
        newValue: {
          registrationStatus: updated.registrationStatus,
          registrationNo: updated.registrationNo,
        },
      });
      return toVehicleDto(updated);
    });
  }

  async updateFinance(auth: AuthContext, id: string, body: unknown): Promise<VehicleSale> {
    const input = UpdateVehicleFinanceRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await tx.vehicleSale.findUnique({ where: { id }, include: VEHICLE_INCLUDE });
      if (!current) throw new NotFoundError('Vehicle sale', id);
      if (current.rowVersion !== input.rowVersion) {
        throw new ConflictError('This vehicle record was changed by someone else. Reload and try again');
      }
      const updated = await tx.vehicleSale.update({
        where: { id },
        data: {
          financeType: input.financeType,
          ...(input.financierName !== undefined
            ? { financierName: input.financierName || null }
            : {}),
          ...(input.loanAccountNo !== undefined
            ? { loanAccountNo: input.loanAccountNo || null }
            : {}),
          ...(input.financeAmount !== undefined
            ? { financeAmount: new Prisma.Decimal(input.financeAmount) }
            : {}),
          ...(input.downPaymentAmount !== undefined
            ? { downPaymentAmount: new Prisma.Decimal(input.downPaymentAmount) }
            : {}),
          ...(input.emiAmount !== undefined
            ? { emiAmount: new Prisma.Decimal(input.emiAmount) }
            : {}),
          ...(input.emiTenureMonths !== undefined
            ? { emiTenureMonths: input.emiTenureMonths }
            : {}),
          ...(input.financeDisbursed !== undefined
            ? { financeDisbursed: input.financeDisbursed }
            : {}),
          ...(input.financeDisbursedOn !== undefined
            ? { financeDisbursedOn: parseDay(input.financeDisbursedOn) }
            : {}),
          updatedBy: auth.userId,
        },
        include: VEHICLE_INCLUDE,
      });
      await this.audit.record(tx, {
        action: 'VEHICLE_FINANCE_UPDATED',
        entityType: 'VehicleSale',
        entityId: id,
        branchId: current.branchId,
        oldValue: { financeType: current.financeType, financierName: current.financierName },
        newValue: { financeType: updated.financeType, financierName: updated.financierName },
      });
      return toVehicleDto(updated);
    });
  }

  async deliver(auth: AuthContext, id: string, body: unknown): Promise<VehicleSale> {
    const input = DeliverVehicleRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await tx.vehicleSale.findUnique({ where: { id }, include: VEHICLE_INCLUDE });
      if (!current) throw new NotFoundError('Vehicle sale', id);
      if (current.rowVersion !== input.rowVersion) {
        throw new ConflictError('This vehicle record was changed by someone else. Reload and try again');
      }
      if (current.deliveryStatus === 'DELIVERED') {
        throw new BusinessRuleError('This vehicle is already marked as delivered');
      }
      const { dueAmount } = computeDealershipDues(current);
      let usedOverride = false;
      let overrideReason: string | null = null;
      if (dueAmount > 0) {
        if (!input.overrideDues) {
          throw new BusinessRuleError(
            `This invoice still has Rs. ${dueAmount.toFixed(2)} dealership due. Collect payment or ask a Super Admin to override delivery.`,
            [
              {
                field: 'overrideDues',
                message: `Pending dealership due: Rs. ${dueAmount.toFixed(2)}`,
              },
            ],
          );
        }
        if (!auth.isSuperAdmin) {
          throw new ForbiddenError('Only a Super Admin can override pending dues for vehicle delivery');
        }
        const reason = input.overrideReason?.trim() ?? '';
        if (reason.length < 5) {
          throw new BusinessRuleError('Give an override reason of at least 5 characters', [
            { field: 'overrideReason', message: 'Enter at least 5 characters' },
          ]);
        }
        usedOverride = true;
        overrideReason = reason;
      }
      const deliveredOn = input.deliveredOn ?? todayInIndia();
      const updated = await tx.vehicleSale.update({
        where: { id },
        data: {
          deliveryStatus: 'DELIVERED',
          deliveredOn: parseDay(deliveredOn),
          deliveredBy: auth.userId,
          deliveryDuesOverride: usedOverride,
          deliveryOverrideReason: overrideReason,
          deliveryOverrideBy: usedOverride ? auth.userId : null,
          ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
          updatedBy: auth.userId,
        },
        include: VEHICLE_INCLUDE,
      });
      await this.audit.record(tx, {
        action: usedOverride ? 'VEHICLE_DELIVERED_WITH_DUES_OVERRIDE' : 'VEHICLE_DELIVERED',
        entityType: 'VehicleSale',
        entityId: id,
        branchId: current.branchId,
        oldValue: { deliveryStatus: current.deliveryStatus, dueAmount: dueAmount.toFixed(2) },
        newValue: {
          deliveryStatus: 'DELIVERED',
          deliveredOn,
          deliveryDuesOverride: usedOverride,
          deliveryOverrideReason: overrideReason,
        },
      });
      return toVehicleDto(updated);
    });
  }

  async registrationPdf(id: string): Promise<{ pdf: Buffer; filename: string }> {
    return this.transactions.run(async (tx) => {
      const row = await tx.vehicleSale.findUnique({ where: { id }, include: VEHICLE_INCLUDE });
      if (!row) throw new NotFoundError('Vehicle sale', id);
      const company = await loadCompanyProfile(tx, row.branch.name);
      const dto = toVehicleDto(row);
      const pdf = buildVehicleRegistrationPdf(dto, company);
      const safeRef = (dto.registrationNo ?? dto.invoiceNo ?? dto.id).replace(/[^A-Za-z0-9_-]/g, '-');
      return { pdf, filename: `vehicle-registration-${safeRef}.pdf` };
    });
  }
}
