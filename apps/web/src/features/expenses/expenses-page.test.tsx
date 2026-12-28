import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { jsonResponse, makeSession, routeFetch, signedIn } from '@/test/fetch-mock';
import { renderApp } from '@/test/render-app';

describe('Expenses page', () => {
  it('renders KPI cards and opens Categories modal from Recurring schedules tab', async () => {
    routeFetch({
      ...signedIn(makeSession({ permissions: ['payments.view', 'payments.create'] })),
      'GET /api/expenses/summary': () =>
        jsonResponse({
          dueNext7DaysAmount: '15000.00',
          dueNext7DaysCount: 1,
          overdueAmount: '5000.00',
          overdueCount: 1,
          paidThisMonthAmount: '25000.00',
          paidThisMonthCount: 2,
          monthlyRecurringCommitment: '45000.00',
          activeRecurringCount: 3,
        }),
      'GET /api/expenses/categories?*': () =>
        jsonResponse({
          items: [
            {
              id: 'cat-1',
              name: 'Rent',
              description: 'Showroom rent',
              isActive: true,
              rowVersion: 1,
            },
          ],
        }),
      'GET /api/expenses/categories': () =>
        jsonResponse({
          items: [
            {
              id: 'cat-1',
              name: 'Rent',
              description: 'Showroom rent',
              isActive: true,
              rowVersion: 1,
            },
          ],
        }),
      'GET /api/expenses?*': () =>
        jsonResponse({
          items: [
            {
              id: 'exp-1',
              branchId: 'b-1',
              branchCode: 'HQ',
              categoryId: 'cat-1',
              categoryName: 'Rent',
              recurringExpenseId: 'rec-1',
              title: 'Showroom Rent',
              vendorName: 'Landlord',
              dueDate: '2026-12-25',
              amount: '5000.00',
              status: 'OVERDUE',
              paidOn: null,
              paidAmount: null,
              paymentModeCode: null,
              paymentModeName: null,
              reference: null,
              paidByName: null,
              skipReason: null,
              isRecurringGenerated: true,
              notes: null,
              rowVersion: 1,
              createdAt: '2026-12-20T00:00:00.000Z',
            },
          ],
          page: 1,
          pageSize: 15,
          total: 1,
          totalPages: 1,
        }),
      'GET /api/expenses/recurring': () =>
        jsonResponse({
          items: [
            {
              id: 'rec-1',
              branchId: 'b-1',
              branchCode: 'HQ',
              categoryId: 'cat-1',
              categoryName: 'Rent',
              title: 'Showroom Rent',
              vendorName: 'Landlord',
              amount: '5000.00',
              isVariableAmount: false,
              paymentModeCode: null,
              paymentModeName: null,
              frequency: 'MONTHLY',
              intervalDays: null,
              dayOfMonth: 25,
              startDate: '2026-12-25',
              endDate: null,
              nextDueDate: '2026-12-25',
              lastPaidOn: null,
              remindDaysBefore: 5,
              repeatOverdueDaily: true,
              autoCreateDue: true,
              isActive: true,
              pausedUntil: null,
              notes: null,
              rowVersion: 1,
            },
          ],
        }),
    });

    renderApp('/expenses');
    expect((await screen.findAllByText('₹5000.00')).length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText('Showroom Rent')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Recurring schedules' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Categories' }));
    expect(await screen.findByRole('dialog', { name: 'Expense categories' })).toBeInTheDocument();
  });
});
