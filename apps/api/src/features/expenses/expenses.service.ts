import { Inject, Injectable } from '@nestjs/common';
import {
  CreateExpenseCategoryRequestSchema,
  CreateExpenseRequestSchema,
  CreateRecurringExpenseRequestSchema,
  ExpenseListQuerySchema,
  PayExpenseRequestSchema,
  SkipExpenseRequestSchema,
  UpdateExpenseCategoryRequestSchema,
  UpdateRecurringExpenseRequestSchema,
  todayInIndia,
} from '@erp/contracts';
import type {
  Expense,
  ExpenseCategory,
  ExpenseCategoryListResponse,
  ExpenseFrequency,
  ExpenseListResponse,
  ExpenseStatus,
  ExpenseSummary,
  RecurringExpense,
  RecurringExpenseListResponse,
} from '@erp/contracts';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service.js';
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import type { TxClient } from '../../common/prisma/scoped-prisma.service.js';
import { TransactionService } from '../../common/prisma/transaction.service.js';
import type { AuthContext } from '../auth/auth.types.js';
import { computeNextDueDate, monthlyEquivalent } from './expense-schedule.js';

const EXPENSE_INCLUDE = {
  branch: { select: { code: true } },
  category: { select: { name: true } },
  paymentMode: { select: { name: true } },
  payer: { select: { fullName: true } },
} satisfies Prisma.ExpenseInclude;

const RECURRING_INCLUDE = {
  branch: { select: { code: true } },
  category: { select: { name: true } },
  paymentMode: { select: { name: true } },
} satisfies Prisma.RecurringExpenseInclude;

type ExpenseRow = Prisma.ExpenseGetPayload<{ include: typeof EXPENSE_INCLUDE }>;
type RecurringRow = Prisma.RecurringExpenseGetPayload<{ include: typeof RECURRING_INCLUDE }>;

const day = (value: Date | null): string | null =>
  value ? value.toISOString().slice(0, 10) : null;
const parseDay = (value: string): Date => new Date(`${value}T00:00:00.000Z`);
const money = (value: { toFixed: (places: number) => string }): string => value.toFixed(2);

function toCategoryDto(row: {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  rowVersion: number;
}): ExpenseCategory {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: row.isActive,
    rowVersion: row.rowVersion,
  };
}

function toRecurringDto(row: RecurringRow): RecurringExpense {
  return {
    id: row.id,
    branchId: row.branchId,
    branchCode: row.branch.code,
    categoryId: row.categoryId,
    categoryName: row.category.name,
    title: row.title,
    vendorName: row.vendorName,
    amount: money(row.amount),
    isVariableAmount: row.isVariableAmount,
    paymentModeCode: row.paymentModeCode,
    paymentModeName: row.paymentMode?.name ?? null,
    frequency: row.frequency as ExpenseFrequency,
    intervalDays: row.intervalDays,
    dayOfMonth: row.dayOfMonth,
    startDate: row.startDate.toISOString().slice(0, 10),
    endDate: day(row.endDate),
    nextDueDate: row.nextDueDate.toISOString().slice(0, 10),
    lastPaidOn: day(row.lastPaidOn),
    remindDaysBefore: row.remindDaysBefore,
    repeatOverdueDaily: row.repeatOverdueDaily,
    autoCreateDue: row.autoCreateDue,
    isActive: row.isActive,
    pausedUntil: day(row.pausedUntil),
    notes: row.notes,
    rowVersion: row.rowVersion,
  };
}

function toExpenseDto(row: ExpenseRow): Expense {
  return {
    id: row.id,
    branchId: row.branchId,
    branchCode: row.branch.code,
    categoryId: row.categoryId,
    categoryName: row.category.name,
    recurringExpenseId: row.recurringExpenseId,
    title: row.title,
    vendorName: row.vendorName,
    dueDate: row.dueDate.toISOString().slice(0, 10),
    amount: money(row.amount),
    status: row.status as ExpenseStatus,
    paidOn: day(row.paidOn),
    paidAmount: row.paidAmount ? money(row.paidAmount) : null,
    paymentModeCode: row.paymentModeCode,
    paymentModeName: row.paymentMode?.name ?? null,
    reference: row.reference,
    paidByName: row.payer?.fullName ?? null,
    skipReason: row.skipReason,
    isRecurringGenerated: row.isRecurringGenerated,
    notes: row.notes,
    rowVersion: row.rowVersion,
    createdAt: row.createdAt.toISOString(),
  };
}

function statusForDueDate(dueDate: string, today: string): ExpenseStatus {
  if (dueDate < today) return 'OVERDUE';
  if (dueDate === today) return 'DUE';
  return 'UPCOMING';
}

@Injectable()
export class ExpensesService {
  constructor(
    @Inject(TransactionService) private readonly transactions: TransactionService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  private pickBranchId(auth: AuthContext, requested?: string): string {
    if (requested) {
      if (!auth.isSuperAdmin && !auth.branchIds.includes(requested)) {
        throw new BusinessRuleError('You do not have access to this branch');
      }
      return requested;
    }
    const first = auth.branchIds[0] ?? auth.branches[0]?.id;
    if (!first) throw new BusinessRuleError('Choose a branch first');
    return first;
  }

  // --- Categories ---
  async listCategories(activeOnly = false): Promise<ExpenseCategoryListResponse> {
    return this.transactions.run(async (tx) => {
      const rows = await tx.expenseCategory.findMany({
        where: activeOnly ? { isActive: true } : undefined,
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      });
      return { items: rows.map(toCategoryDto) };
    });
  }

  async createCategory(auth: AuthContext, body: unknown): Promise<ExpenseCategory> {
    const input = CreateExpenseCategoryRequestSchema.parse(body);
    try {
      return await this.transactions.run(async (tx) => {
        const created = await tx.expenseCategory.create({
          data: {
            name: input.name,
            description: input.description || null,
            createdBy: auth.userId,
            updatedBy: auth.userId,
          },
        });
        await this.audit.record(tx, {
          action: 'EXPENSE_CATEGORY_CREATED',
          entityType: 'ExpenseCategory',
          entityId: created.id,
          newValue: toCategoryDto(created),
        });
        return toCategoryDto(created);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('An expense category with this name already exists', [
          { field: 'name', message: 'Choose a different name' },
        ]);
      }
      throw error;
    }
  }

  async updateCategory(auth: AuthContext, id: string, body: unknown): Promise<ExpenseCategory> {
    const input = UpdateExpenseCategoryRequestSchema.parse(body);
    try {
      return await this.transactions.run(async (tx) => {
        const current = await tx.expenseCategory.findUnique({ where: { id } });
        if (!current) throw new NotFoundError('Expense category', id);
        if (current.rowVersion !== input.rowVersion) {
          throw new ConflictError('This category was changed by someone else. Reload and try again');
        }
        const updated = await tx.expenseCategory.update({
          where: { id },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description || null } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            updatedBy: auth.userId,
          },
        });
        await this.audit.record(tx, {
          action: 'EXPENSE_CATEGORY_UPDATED',
          entityType: 'ExpenseCategory',
          entityId: id,
          oldValue: toCategoryDto(current),
          newValue: toCategoryDto(updated),
        });
        return toCategoryDto(updated);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('An expense category with this name already exists', [
          { field: 'name', message: 'Choose a different name' },
        ]);
      }
      throw error;
    }
  }

  // --- Recurring schedules ---
  async listRecurring(): Promise<RecurringExpenseListResponse> {
    return this.transactions.run(async (tx) => {
      const rows = await tx.recurringExpense.findMany({
        include: RECURRING_INCLUDE,
        orderBy: [{ isActive: 'desc' }, { nextDueDate: 'asc' }, { title: 'asc' }],
      });
      return { items: rows.map(toRecurringDto) };
    });
  }

  async createRecurring(auth: AuthContext, body: unknown): Promise<RecurringExpense> {
    const input = CreateRecurringExpenseRequestSchema.parse(body);
    const branchId = this.pickBranchId(auth, input.branchId);
    const startDateDay = Number(input.startDate.slice(8, 10));
    const dayOfMonth =
      input.dayOfMonth ??
      (input.frequency === 'WEEKLY' || input.frequency === 'CUSTOM_DAYS' ? null : startDateDay);
    const today = todayInIndia();

    return this.transactions.run(async (tx) => {
      const created = await tx.recurringExpense.create({
        data: {
          branchId,
          categoryId: input.categoryId,
          title: input.title,
          vendorName: input.vendorName || null,
          amount: new Prisma.Decimal(input.amount),
          isVariableAmount: input.isVariableAmount,
          paymentModeCode: input.paymentModeCode || null,
          frequency: input.frequency,
          intervalDays: input.frequency === 'CUSTOM_DAYS' ? (input.intervalDays ?? 30) : null,
          dayOfMonth,
          startDate: parseDay(input.startDate),
          endDate: input.endDate ? parseDay(input.endDate) : null,
          nextDueDate: parseDay(input.startDate),
          remindDaysBefore: input.remindDaysBefore,
          repeatOverdueDaily: input.repeatOverdueDaily,
          autoCreateDue: input.autoCreateDue,
          notes: input.notes || null,
          createdBy: auth.userId,
          updatedBy: auth.userId,
        },
        include: RECURRING_INCLUDE,
      });

      // Immediately materialise the first occurrence if within the reminder window
      if (input.autoCreateDue) {
        const remindDate = new Date(
          parseDay(today).getTime() + input.remindDaysBefore * 86_400_000,
        )
          .toISOString()
          .slice(0, 10);
        if (input.startDate <= remindDate) {
          await tx.expense.create({
            data: {
              branchId,
              categoryId: input.categoryId,
              recurringExpenseId: created.id,
              title: input.title,
              vendorName: input.vendorName || null,
              dueDate: parseDay(input.startDate),
              amount: new Prisma.Decimal(input.amount),
              status: statusForDueDate(input.startDate, today),
              paymentModeCode: input.paymentModeCode || null,
              isRecurringGenerated: true,
              notes: input.notes || null,
              createdBy: auth.userId,
              updatedBy: auth.userId,
            },
          });
        }
      }

      await this.audit.record(tx, {
        action: 'RECURRING_EXPENSE_CREATED',
        entityType: 'RecurringExpense',
        entityId: created.id,
        branchId,
        newValue: toRecurringDto(created),
      });
      return toRecurringDto(created);
    });
  }

  async updateRecurring(auth: AuthContext, id: string, body: unknown): Promise<RecurringExpense> {
    const input = UpdateRecurringExpenseRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await tx.recurringExpense.findUnique({
        where: { id },
        include: RECURRING_INCLUDE,
      });
      if (!current) throw new NotFoundError('Recurring expense', id);
      if (current.rowVersion !== input.rowVersion) {
        throw new ConflictError('This schedule was changed by someone else. Reload and try again');
      }
      const updated = await tx.recurringExpense.update({
        where: { id },
        data: {
          ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.vendorName !== undefined ? { vendorName: input.vendorName || null } : {}),
          ...(input.amount !== undefined ? { amount: new Prisma.Decimal(input.amount) } : {}),
          ...(input.isVariableAmount !== undefined
            ? { isVariableAmount: input.isVariableAmount }
            : {}),
          ...(input.paymentModeCode !== undefined
            ? { paymentModeCode: input.paymentModeCode || null }
            : {}),
          ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
          ...(input.intervalDays !== undefined ? { intervalDays: input.intervalDays } : {}),
          ...(input.dayOfMonth !== undefined ? { dayOfMonth: input.dayOfMonth } : {}),
          ...(input.endDate !== undefined
            ? { endDate: input.endDate ? parseDay(input.endDate) : null }
            : {}),
          ...(input.nextDueDate !== undefined ? { nextDueDate: parseDay(input.nextDueDate) } : {}),
          ...(input.remindDaysBefore !== undefined
            ? { remindDaysBefore: input.remindDaysBefore }
            : {}),
          ...(input.repeatOverdueDaily !== undefined
            ? { repeatOverdueDaily: input.repeatOverdueDaily }
            : {}),
          ...(input.autoCreateDue !== undefined ? { autoCreateDue: input.autoCreateDue } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.pausedUntil !== undefined
            ? { pausedUntil: input.pausedUntil ? parseDay(input.pausedUntil) : null }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
          updatedBy: auth.userId,
        },
        include: RECURRING_INCLUDE,
      });
      await this.audit.record(tx, {
        action: 'RECURRING_EXPENSE_UPDATED',
        entityType: 'RecurringExpense',
        entityId: id,
        branchId: current.branchId,
        oldValue: toRecurringDto(current),
        newValue: toRecurringDto(updated),
      });
      return toRecurringDto(updated);
    });
  }

  // --- Expenses ledger ---
  async summary(): Promise<ExpenseSummary> {
    const today = todayInIndia();
    const todayDate = parseDay(today);
    const in7Days = new Date(todayDate.getTime() + 7 * 86_400_000);
    const monthStart = parseDay(`${today.slice(0, 7)}-01`);

    return this.transactions.run(async (tx) => {
      const [unpaid, paidThisMonth, activeRecurring] = await Promise.all([
        tx.expense.findMany({
          where: { status: { in: ['UPCOMING', 'DUE', 'OVERDUE'] } },
          select: { dueDate: true, amount: true },
        }),
        tx.expense.findMany({
          where: { status: 'PAID', paidOn: { gte: monthStart } },
          select: { paidAmount: true, amount: true },
        }),
        tx.recurringExpense.findMany({
          where: { isActive: true },
          select: { amount: true, frequency: true, intervalDays: true },
        }),
      ]);

      let dueNext7DaysAmount = 0;
      let dueNext7DaysCount = 0;
      let overdueAmount = 0;
      let overdueCount = 0;
      for (const row of unpaid) {
        const amt = Number(row.amount);
        if (row.dueDate < todayDate) {
          overdueAmount += amt;
          overdueCount += 1;
        } else if (row.dueDate <= in7Days) {
          dueNext7DaysAmount += amt;
          dueNext7DaysCount += 1;
        }
      }

      const paidThisMonthAmount = paidThisMonth.reduce(
        (sum, row) => sum + Number(row.paidAmount ?? row.amount),
        0,
      );
      const monthlyRecurringCommitment = activeRecurring.reduce(
        (sum, row) =>
          sum +
          monthlyEquivalent(
            Number(row.amount),
            row.frequency as ExpenseFrequency,
            row.intervalDays,
          ),
        0,
      );

      return {
        dueNext7DaysAmount: dueNext7DaysAmount.toFixed(2),
        dueNext7DaysCount,
        overdueAmount: overdueAmount.toFixed(2),
        overdueCount,
        paidThisMonthAmount: paidThisMonthAmount.toFixed(2),
        paidThisMonthCount: paidThisMonth.length,
        monthlyRecurringCommitment: monthlyRecurringCommitment.toFixed(2),
        activeRecurringCount: activeRecurring.length,
      };
    });
  }

  async list(rawQuery: Record<string, unknown>): Promise<ExpenseListResponse> {
    const query = ExpenseListQuerySchema.parse(rawQuery);
    const filters: Prisma.ExpenseWhereInput[] = [];
    if (query.status) filters.push({ status: query.status });
    if (query.categoryId) filters.push({ categoryId: query.categoryId });
    if (query.kind === 'one_time') filters.push({ recurringExpenseId: null });
    if (query.kind === 'recurring') filters.push({ recurringExpenseId: { not: null } });
    if (query.search) {
      const term = query.search;
      filters.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { vendorName: { contains: term, mode: 'insensitive' } },
          { reference: { contains: term, mode: 'insensitive' } },
          { category: { name: { contains: term, mode: 'insensitive' } } },
        ],
      });
    }
    const where: Prisma.ExpenseWhereInput = filters.length > 0 ? { AND: filters } : {};
    return this.transactions.run(async (tx) => {
      const [total, rows] = await Promise.all([
        tx.expense.count({ where }),
        tx.expense.findMany({
          where,
          include: EXPENSE_INCLUDE,
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      return {
        items: rows.map(toExpenseDto),
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
      };
    });
  }

  async create(auth: AuthContext, body: unknown): Promise<Expense> {
    const input = CreateExpenseRequestSchema.parse(body);
    const branchId = this.pickBranchId(auth, input.branchId);
    const today = todayInIndia();
    const paidOn = input.markPaid ? (input.paidOn ?? today) : null;

    return this.transactions.run(async (tx) => {
      const created = await tx.expense.create({
        data: {
          branchId,
          categoryId: input.categoryId,
          title: input.title,
          vendorName: input.vendorName || null,
          dueDate: parseDay(input.dueDate),
          amount: new Prisma.Decimal(input.amount),
          status: input.markPaid ? 'PAID' : statusForDueDate(input.dueDate, today),
          paidOn: paidOn ? parseDay(paidOn) : null,
          paidAmount: input.markPaid ? new Prisma.Decimal(input.amount) : null,
          paymentModeCode: input.paymentModeCode || null,
          reference: input.reference || null,
          paidBy: input.markPaid ? auth.userId : null,
          notes: input.notes || null,
          createdBy: auth.userId,
          updatedBy: auth.userId,
        },
        include: EXPENSE_INCLUDE,
      });
      await this.audit.record(tx, {
        action: 'EXPENSE_CREATED',
        entityType: 'Expense',
        entityId: created.id,
        branchId,
        newValue: toExpenseDto(created),
      });
      return toExpenseDto(created);
    });
  }

  private async advanceRecurringSchedule(
    tx: TxClient,
    recurringId: string,
    occurrenceDueDate: string,
    paidOn: string | null,
    userId: string,
  ): Promise<void> {
    const schedule = await tx.recurringExpense.findUnique({ where: { id: recurringId } });
    if (!schedule) return;
    const currentNext = schedule.nextDueDate.toISOString().slice(0, 10);
    if (currentNext > occurrenceDueDate) return;
    const nextDue = computeNextDueDate(
      occurrenceDueDate,
      schedule.frequency as ExpenseFrequency,
      schedule.intervalDays,
      schedule.dayOfMonth,
    );
    const endIso = day(schedule.endDate);
    const stillActive = !endIso || nextDue <= endIso;
    await tx.recurringExpense.update({
      where: { id: recurringId },
      data: {
        nextDueDate: parseDay(nextDue),
        ...(paidOn ? { lastPaidOn: parseDay(paidOn) } : {}),
        ...(stillActive ? {} : { isActive: false }),
        updatedBy: userId,
      },
    });
  }

  async pay(auth: AuthContext, id: string, body: unknown): Promise<Expense> {
    const input = PayExpenseRequestSchema.parse(body);
    const paidOn = input.paidOn ?? todayInIndia();
    return this.transactions.run(async (tx) => {
      const current = await tx.expense.findUnique({ where: { id }, include: EXPENSE_INCLUDE });
      if (!current) throw new NotFoundError('Expense', id);
      if (current.rowVersion !== input.rowVersion) {
        throw new ConflictError('This expense was changed by someone else. Reload and try again');
      }
      if (current.status === 'PAID') {
        throw new BusinessRuleError('This expense is already marked as paid');
      }
      const updated = await tx.expense.update({
        where: { id },
        data: {
          status: 'PAID',
          paidOn: parseDay(paidOn),
          paidAmount: new Prisma.Decimal(input.paidAmount),
          ...(input.paymentModeCode !== undefined
            ? { paymentModeCode: input.paymentModeCode || null }
            : {}),
          ...(input.reference !== undefined ? { reference: input.reference || null } : {}),
          ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
          paidBy: auth.userId,
          updatedBy: auth.userId,
        },
        include: EXPENSE_INCLUDE,
      });
      if (current.recurringExpenseId) {
        await this.advanceRecurringSchedule(
          tx,
          current.recurringExpenseId,
          current.dueDate.toISOString().slice(0, 10),
          paidOn,
          auth.userId,
        );
      }
      await this.audit.record(tx, {
        action: 'EXPENSE_PAID',
        entityType: 'Expense',
        entityId: id,
        branchId: current.branchId,
        oldValue: { status: current.status },
        newValue: { status: 'PAID', paidOn, paidAmount: input.paidAmount },
      });
      return toExpenseDto(updated);
    });
  }

  async skip(auth: AuthContext, id: string, body: unknown): Promise<Expense> {
    const input = SkipExpenseRequestSchema.parse(body);
    return this.transactions.run(async (tx) => {
      const current = await tx.expense.findUnique({ where: { id }, include: EXPENSE_INCLUDE });
      if (!current) throw new NotFoundError('Expense', id);
      if (current.rowVersion !== input.rowVersion) {
        throw new ConflictError('This expense was changed by someone else. Reload and try again');
      }
      if (current.status === 'PAID') {
        throw new BusinessRuleError('A paid expense cannot be skipped');
      }
      const updated = await tx.expense.update({
        where: { id },
        data: {
          status: 'SKIPPED',
          skipReason: input.reason,
          updatedBy: auth.userId,
        },
        include: EXPENSE_INCLUDE,
      });
      if (current.recurringExpenseId) {
        await this.advanceRecurringSchedule(
          tx,
          current.recurringExpenseId,
          current.dueDate.toISOString().slice(0, 10),
          null,
          auth.userId,
        );
      }
      await this.audit.record(tx, {
        action: 'EXPENSE_SKIPPED',
        entityType: 'Expense',
        entityId: id,
        branchId: current.branchId,
        oldValue: { status: current.status },
        newValue: { status: 'SKIPPED', skipReason: input.reason },
      });
      return toExpenseDto(updated);
    });
  }
}
