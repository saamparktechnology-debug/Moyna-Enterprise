import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateExpenseCategoryRequest,
  CreateExpenseRequest,
  CreateRecurringExpenseRequest,
  ExpenseListQuery,
  PayExpenseRequest,
  SkipExpenseRequest,
  UpdateExpenseCategoryRequest,
  UpdateRecurringExpenseRequest,
} from '@erp/contracts';
import {
  createExpense,
  createExpenseCategory,
  createRecurringExpense,
  getExpenseSummary,
  listExpenseCategories,
  listExpenses,
  listRecurringExpenses,
  payExpense,
  skipExpense,
  updateExpenseCategory,
  updateRecurringExpense,
} from './expenses-api';

export const expenseKeys = {
  all: ['expenses'] as const,
  summary: ['expenses', 'summary'] as const,
  categories: (activeOnly: boolean) => ['expenses', 'categories', activeOnly ? 'active' : 'all'] as const,
  recurring: ['expenses', 'recurring'] as const,
  list: (query: ExpenseListQuery) => ['expenses', 'list', query] as const,
};

export function useExpenseSummary() {
  return useQuery({
    queryKey: expenseKeys.summary,
    queryFn: getExpenseSummary,
  });
}

export function useExpenseCategories(activeOnly = false) {
  return useQuery({
    queryKey: expenseKeys.categories(activeOnly),
    queryFn: () => listExpenseCategories(activeOnly),
  });
}

export function useRecurringExpenses() {
  return useQuery({
    queryKey: expenseKeys.recurring,
    queryFn: listRecurringExpenses,
  });
}

export function useExpenses(query: ExpenseListQuery) {
  return useQuery({
    queryKey: expenseKeys.list(query),
    queryFn: () => listExpenses(query),
    placeholderData: keepPreviousData,
  });
}

export function useExpenseMutations() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: expenseKeys.all });
  return {
    createCategory: useMutation({
      mutationFn: (values: CreateExpenseCategoryRequest) => createExpenseCategory(values),
      onSuccess: refresh,
    }),
    updateCategory: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateExpenseCategoryRequest }) =>
        updateExpenseCategory(id, values),
      onSuccess: refresh,
    }),
    createRecurring: useMutation({
      mutationFn: (values: CreateRecurringExpenseRequest) => createRecurringExpense(values),
      onSuccess: refresh,
    }),
    updateRecurring: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateRecurringExpenseRequest }) =>
        updateRecurringExpense(id, values),
      onSuccess: refresh,
    }),
    createExpense: useMutation({
      mutationFn: (values: CreateExpenseRequest) => createExpense(values),
      onSuccess: refresh,
    }),
    payExpense: useMutation({
      mutationFn: ({ id, values }: { id: string; values: PayExpenseRequest }) =>
        payExpense(id, values),
      onSuccess: refresh,
    }),
    skipExpense: useMutation({
      mutationFn: ({ id, values }: { id: string; values: SkipExpenseRequest }) =>
        skipExpense(id, values),
      onSuccess: refresh,
    }),
  };
}
