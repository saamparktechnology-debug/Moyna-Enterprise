import { z } from 'zod';
import { DateOnlySchema } from './battery-dates.js';
import { paginatedSchema, PaginationQuerySchema } from './pagination.js';

export const EXPENSE_FREQUENCIES = [
  'WEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'HALF_YEARLY',
  'YEARLY',
  'CUSTOM_DAYS',
] as const;
export const ExpenseFrequencySchema = z.enum(EXPENSE_FREQUENCIES);
export type ExpenseFrequency = z.infer<typeof ExpenseFrequencySchema>;

export const EXPENSE_STATUSES = ['UPCOMING', 'DUE', 'OVERDUE', 'PAID', 'SKIPPED'] as const;
export const ExpenseStatusSchema = z.enum(EXPENSE_STATUSES);
export type ExpenseStatus = z.infer<typeof ExpenseStatusSchema>;

const ExpenseAmountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Enter an amount such as 1500 or 1500.50');

export const ExpenseCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  isActive: z.boolean(),
  rowVersion: z.number().int(),
});
export type ExpenseCategory = z.infer<typeof ExpenseCategorySchema>;

export const ExpenseCategoryListResponseSchema = z.object({
  items: z.array(ExpenseCategorySchema),
});
export type ExpenseCategoryListResponse = z.infer<typeof ExpenseCategoryListResponseSchema>;

export const CreateExpenseCategoryRequestSchema = z.object({
  name: z.string().trim().min(2, 'Enter a category name').max(100, 'Use at most 100 characters'),
  description: z.string().trim().max(240).nullable().optional(),
});
export type CreateExpenseCategoryRequest = z.input<typeof CreateExpenseCategoryRequestSchema>;

export const UpdateExpenseCategoryRequestSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(240).nullable().optional(),
  isActive: z.boolean().optional(),
  rowVersion: z.number().int().min(1),
});
export type UpdateExpenseCategoryRequest = z.input<typeof UpdateExpenseCategoryRequestSchema>;

export const RecurringExpenseSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  branchCode: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  title: z.string(),
  vendorName: z.string().nullable(),
  amount: z.string(),
  isVariableAmount: z.boolean(),
  paymentModeCode: z.string().nullable(),
  paymentModeName: z.string().nullable(),
  frequency: ExpenseFrequencySchema,
  intervalDays: z.number().int().nullable(),
  dayOfMonth: z.number().int().nullable(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  nextDueDate: z.string(),
  lastPaidOn: z.string().nullable(),
  remindDaysBefore: z.number().int(),
  repeatOverdueDaily: z.boolean(),
  autoCreateDue: z.boolean(),
  isActive: z.boolean(),
  pausedUntil: z.string().nullable(),
  notes: z.string().nullable(),
  rowVersion: z.number().int(),
});
export type RecurringExpense = z.infer<typeof RecurringExpenseSchema>;

export const RecurringExpenseListResponseSchema = z.object({
  items: z.array(RecurringExpenseSchema),
});
export type RecurringExpenseListResponse = z.infer<typeof RecurringExpenseListResponseSchema>;

export const CreateRecurringExpenseRequestSchema = z
  .object({
    branchId: z.uuid().optional(),
    categoryId: z.uuid('Choose a category'),
    title: z.string().trim().min(2, 'Enter a title').max(160),
    vendorName: z.string().trim().max(120).nullable().optional(),
    amount: ExpenseAmountSchema.default('0.00'),
    isVariableAmount: z.boolean().default(false),
    paymentModeCode: z.string().trim().max(40).nullable().optional(),
    frequency: ExpenseFrequencySchema.default('MONTHLY'),
    intervalDays: z.number().int().min(1).max(3650).nullable().optional(),
    dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
    startDate: DateOnlySchema,
    endDate: DateOnlySchema.nullable().optional(),
    remindDaysBefore: z.number().int().min(0).max(90).default(5),
    repeatOverdueDaily: z.boolean().default(true),
    autoCreateDue: z.boolean().default(true),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.frequency === 'CUSTOM_DAYS' && (!val.intervalDays || val.intervalDays < 1)) {
      ctx.addIssue({
        code: 'custom',
        path: ['intervalDays'],
        message: 'Enter how many days between payments',
      });
    }
  });
export type CreateRecurringExpenseRequest = z.input<typeof CreateRecurringExpenseRequestSchema>;

export const UpdateRecurringExpenseRequestSchema = z.object({
  categoryId: z.uuid().optional(),
  title: z.string().trim().min(2).max(160).optional(),
  vendorName: z.string().trim().max(120).nullable().optional(),
  amount: ExpenseAmountSchema.optional(),
  isVariableAmount: z.boolean().optional(),
  paymentModeCode: z.string().trim().max(40).nullable().optional(),
  frequency: ExpenseFrequencySchema.optional(),
  intervalDays: z.number().int().min(1).max(3650).nullable().optional(),
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  endDate: DateOnlySchema.nullable().optional(),
  nextDueDate: DateOnlySchema.optional(),
  remindDaysBefore: z.number().int().min(0).max(90).optional(),
  repeatOverdueDaily: z.boolean().optional(),
  autoCreateDue: z.boolean().optional(),
  isActive: z.boolean().optional(),
  pausedUntil: DateOnlySchema.nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  rowVersion: z.number().int().min(1),
});
export type UpdateRecurringExpenseRequest = z.input<typeof UpdateRecurringExpenseRequestSchema>;

export const ExpenseSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  branchCode: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  recurringExpenseId: z.string().nullable(),
  title: z.string(),
  vendorName: z.string().nullable(),
  dueDate: z.string(),
  amount: z.string(),
  status: ExpenseStatusSchema,
  paidOn: z.string().nullable(),
  paidAmount: z.string().nullable(),
  paymentModeCode: z.string().nullable(),
  paymentModeName: z.string().nullable(),
  reference: z.string().nullable(),
  paidByName: z.string().nullable(),
  skipReason: z.string().nullable(),
  isRecurringGenerated: z.boolean(),
  notes: z.string().nullable(),
  rowVersion: z.number().int(),
  createdAt: z.string(),
});
export type Expense = z.infer<typeof ExpenseSchema>;

export const ExpenseListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: ExpenseStatusSchema.optional(),
  categoryId: z.uuid().optional(),
  kind: z.enum(['all', 'one_time', 'recurring']).optional(),
});
export type ExpenseListQuery = z.input<typeof ExpenseListQuerySchema>;

export const ExpenseListResponseSchema = paginatedSchema(ExpenseSchema);
export type ExpenseListResponse = z.infer<typeof ExpenseListResponseSchema>;

export const CreateExpenseRequestSchema = z.object({
  branchId: z.uuid().optional(),
  categoryId: z.uuid('Choose a category'),
  title: z.string().trim().min(2, 'Enter a title').max(160),
  vendorName: z.string().trim().max(120).nullable().optional(),
  dueDate: DateOnlySchema,
  amount: ExpenseAmountSchema,
  markPaid: z.boolean().default(false),
  paidOn: DateOnlySchema.optional(),
  paymentModeCode: z.string().trim().max(40).nullable().optional(),
  reference: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});
export type CreateExpenseRequest = z.input<typeof CreateExpenseRequestSchema>;

export const PayExpenseRequestSchema = z.object({
  paidAmount: ExpenseAmountSchema,
  paidOn: DateOnlySchema.optional(),
  paymentModeCode: z.string().trim().max(40).nullable().optional(),
  reference: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  rowVersion: z.number().int().min(1),
});
export type PayExpenseRequest = z.input<typeof PayExpenseRequestSchema>;

export const SkipExpenseRequestSchema = z.object({
  reason: z.string().trim().min(3, 'Give a brief reason').max(300),
  rowVersion: z.number().int().min(1),
});
export type SkipExpenseRequest = z.input<typeof SkipExpenseRequestSchema>;

export const ExpenseSummarySchema = z.object({
  dueNext7DaysAmount: z.string(),
  dueNext7DaysCount: z.number().int(),
  overdueAmount: z.string(),
  overdueCount: z.number().int(),
  paidThisMonthAmount: z.string(),
  paidThisMonthCount: z.number().int(),
  monthlyRecurringCommitment: z.string(),
  activeRecurringCount: z.number().int(),
});
export type ExpenseSummary = z.infer<typeof ExpenseSummarySchema>;
