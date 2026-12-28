import {
  ExpenseCategoryListResponseSchema,
  ExpenseCategorySchema,
  ExpenseListResponseSchema,
  ExpenseSchema,
  ExpenseSummarySchema,
  RecurringExpenseListResponseSchema,
  RecurringExpenseSchema,
} from '@erp/contracts';
import type {
  CreateExpenseCategoryRequest,
  CreateExpenseRequest,
  CreateRecurringExpenseRequest,
  Expense,
  ExpenseCategory,
  ExpenseCategoryListResponse,
  ExpenseListQuery,
  ExpenseListResponse,
  ExpenseSummary,
  PayExpenseRequest,
  RecurringExpense,
  RecurringExpenseListResponse,
  SkipExpenseRequest,
  UpdateExpenseCategoryRequest,
  UpdateRecurringExpenseRequest,
} from '@erp/contracts';
import { api } from '@/lib/api';

export function getExpenseSummary(): Promise<ExpenseSummary> {
  return api.get('/expenses/summary', ExpenseSummarySchema);
}

export function listExpenseCategories(activeOnly = false): Promise<ExpenseCategoryListResponse> {
  return api.get(
    activeOnly ? '/expenses/categories?activeOnly=true' : '/expenses/categories',
    ExpenseCategoryListResponseSchema,
  );
}

export function createExpenseCategory(
  values: CreateExpenseCategoryRequest,
): Promise<ExpenseCategory> {
  return api.post('/expenses/categories', values, ExpenseCategorySchema);
}

export function updateExpenseCategory(
  id: string,
  values: UpdateExpenseCategoryRequest,
): Promise<ExpenseCategory> {
  return api.patch(`/expenses/categories/${id}`, values, ExpenseCategorySchema);
}

export function listRecurringExpenses(): Promise<RecurringExpenseListResponse> {
  return api.get('/expenses/recurring', RecurringExpenseListResponseSchema);
}

export function createRecurringExpense(
  values: CreateRecurringExpenseRequest,
): Promise<RecurringExpense> {
  return api.post('/expenses/recurring', values, RecurringExpenseSchema);
}

export function updateRecurringExpense(
  id: string,
  values: UpdateRecurringExpenseRequest,
): Promise<RecurringExpense> {
  return api.patch(`/expenses/recurring/${id}`, values, RecurringExpenseSchema);
}

export function listExpenses(query: ExpenseListQuery = {}): Promise<ExpenseListResponse> {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));
  if (query.search) params.set('search', query.search);
  if (query.status) params.set('status', query.status);
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.kind && query.kind !== 'all') params.set('kind', query.kind);
  const qs = params.toString();
  return api.get(qs ? `/expenses?${qs}` : '/expenses', ExpenseListResponseSchema);
}

export function createExpense(values: CreateExpenseRequest): Promise<Expense> {
  return api.post('/expenses', values, ExpenseSchema);
}

export function payExpense(id: string, values: PayExpenseRequest): Promise<Expense> {
  return api.post(`/expenses/${id}/pay`, values, ExpenseSchema);
}

export function skipExpense(id: string, values: SkipExpenseRequest): Promise<Expense> {
  return api.post(`/expenses/${id}/skip`, values, ExpenseSchema);
}
