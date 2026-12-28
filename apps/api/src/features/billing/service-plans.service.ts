import { Inject, Injectable } from '@nestjs/common';
import {
  CompleteFreeServiceRequestSchema,
  CreateServicePlanRequestSchema,
  UpdateServicePlanRequestSchema,
  todayInIndia,
} from '@erp/contracts';
import type {
  InvoiceFreeService,
  ServicePlan,
  ServicePlanListResponse,
} from '@erp/contracts';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service.js';
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import { TransactionService } from '../../common/prisma/transaction.service.js';
import type { AuthContext } from '../auth/auth.types.js';

function toPlanDto(row: {
  id: string;
  name: string;
  serviceCount: number;
  validityMonths: number;
  intervalDays: number | null;
  description: string | null;
  isActive: boolean;
  rowVersion: number;
}): ServicePlan {
  return {
    id: row.id,
    name: row.name,
    serviceCount: row.serviceCount,
    validityMonths: row.validityMonths,
    intervalDays: row.intervalDays,
    description: row.description,
    isActive: row.isActive,
    rowVersion: row.rowVersion,
  };
}

@Injectable()
export class ServicePlansService {
  constructor(
    @Inject(TransactionService) private readonly transactions: TransactionService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(activeOnly = false): Promise<ServicePlanListResponse> {
    return this.transactions.run(async (tx) => {
      const rows = await tx.servicePlan.findMany({
        where: activeOnly ? { isActive: true } : undefined,
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      });
      return { items: rows.map(toPlanDto) };
    });
  }

  async create(auth: AuthContext, body: unknown): Promise<ServicePlan> {
    const input = CreateServicePlanRequestSchema.parse(body);
    try {
      return await this.transactions.run(async (tx) => {
        const created = await tx.servicePlan.create({
          data: {
            name: input.name,
            serviceCount: input.serviceCount,
            validityMonths: input.validityMonths,
            intervalDays: input.intervalDays ?? null,
            description: input.description ? input.description : null,
            isActive: true,
            createdBy: auth.userId,
            updatedBy: auth.userId,
          },
        });
        await this.audit.record(tx, {
          action: 'SERVICE_PLAN_CREATED',
          entityType: 'ServicePlan',
          entityId: created.id,
          newValue: toPlanDto(created),
        });
        return toPlanDto(created);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('A service plan with this name already exists', [
          { field: 'name', message: 'Choose a different plan name' },
        ]);
      }
      throw error;
    }
  }

  async update(auth: AuthContext, id: string, body: unknown): Promise<ServicePlan> {
    const input = UpdateServicePlanRequestSchema.parse(body);
    try {
      return await this.transactions.run(async (tx) => {
        const current = await tx.servicePlan.findUnique({ where: { id } });
        if (!current) throw new NotFoundError('Service plan', id);
        if (current.rowVersion !== input.rowVersion) {
          throw new ConflictError('This service plan was changed by someone else. Reload and try again');
        }
        const updated = await tx.servicePlan.update({
          where: { id },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.serviceCount !== undefined ? { serviceCount: input.serviceCount } : {}),
            ...(input.validityMonths !== undefined ? { validityMonths: input.validityMonths } : {}),
            ...(input.intervalDays !== undefined ? { intervalDays: input.intervalDays } : {}),
            ...(input.description !== undefined
              ? { description: input.description ? input.description : null }
              : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            updatedBy: auth.userId,
          },
        });
        await this.audit.record(tx, {
          action: 'SERVICE_PLAN_UPDATED',
          entityType: 'ServicePlan',
          entityId: id,
          oldValue: toPlanDto(current),
          newValue: toPlanDto(updated),
        });
        return toPlanDto(updated);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('A service plan with this name already exists', [
          { field: 'name', message: 'Choose a different plan name' },
        ]);
      }
      throw error;
    }
  }

  async completeFreeService(
    auth: AuthContext,
    invoiceId: string,
    serviceId: string,
    body: unknown,
  ): Promise<InvoiceFreeService> {
    const input = CompleteFreeServiceRequestSchema.parse(body);
    const completedOn = input.completedOn ?? todayInIndia();
    return this.transactions.run(async (tx) => {
      const current = await tx.invoiceFreeService.findFirst({
        where: { id: serviceId, invoiceId },
        include: { completer: { select: { fullName: true } } },
      });
      if (!current) throw new NotFoundError('Free service', serviceId);
      if (current.rowVersion !== input.rowVersion) {
        throw new ConflictError('This free service was changed by someone else. Reload and try again');
      }
      if (current.status !== 'PENDING') {
        throw new BusinessRuleError('Only a pending free service can be marked completed', [
          { field: 'status', message: `This service is already ${current.status.toLowerCase()}` },
        ]);
      }
      const updated = await tx.invoiceFreeService.update({
        where: { id: serviceId },
        data: {
          status: 'COMPLETED',
          completedOn: new Date(`${completedOn}T00:00:00.000Z`),
          completedBy: auth.userId,
          notes: input.notes ? input.notes : null,
          updatedBy: auth.userId,
        },
        include: { completer: { select: { fullName: true } } },
      });
      await this.audit.record(tx, {
        action: 'INVOICE_FREE_SERVICE_COMPLETED',
        entityType: 'InvoiceFreeService',
        entityId: serviceId,
        branchId: current.branchId,
        oldValue: { status: current.status },
        newValue: { status: 'COMPLETED', completedOn, notes: updated.notes },
      });
      return {
        id: updated.id,
        serviceNo: updated.serviceNo,
        planName: updated.planName,
        dueDate: updated.dueDate ? updated.dueDate.toISOString().slice(0, 10) : null,
        status: updated.status as InvoiceFreeService['status'],
        completedOn: updated.completedOn ? updated.completedOn.toISOString().slice(0, 10) : null,
        completedByName: updated.completer?.fullName ?? null,
        notes: updated.notes,
        rowVersion: updated.rowVersion,
      };
    });
  }
}
