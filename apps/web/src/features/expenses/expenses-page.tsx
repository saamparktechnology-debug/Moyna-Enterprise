import { useState } from 'react';
import { EXPENSE_STATUSES } from '@erp/contracts';
import type { Expense, ExpenseStatus, RecurringExpense } from '@erp/contracts';
import { Alert } from '@/components/alert';
import { Can } from '@/components/can';
import { DataTableToolbar } from '@/components/data-table/data-table-toolbar';
import { SimpleTable } from '@/components/data-table/simple-table';
import { LoadingState } from '@/components/loading-state';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { SectionPanel, SectionTabs } from '@/components/section-tabs';
import { Select } from '@/components/select-field';
import { StatusBadge } from '@/components/status-badge';
import { toast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-provider';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { describeError } from '../purchasing/purchasing-shared';
import { ExpenseCategoriesDialog } from './expense-categories-dialog';
import { CreateExpenseDialog, PayExpenseDialog } from './expense-dialogs';
import { RecurringExpenseDialog } from './recurring-expense-dialog';
import {
  useExpenseCategories,
  useExpenseMutations,
  useExpenses,
  useExpenseSummary,
  useRecurringExpenses,
} from './use-expenses';

const STATUS_BADGE: Record<ExpenseStatus, string> = {
  OVERDUE: 'OVERDUE',
  DUE: 'PENDING',
  UPCOMING: 'PENDING',
  PAID: 'ACTIVE',
  SKIPPED: 'INACTIVE',
};

const SECTIONS = [
  { id: 'expenses', label: 'Expenses' },
  { id: 'recurring', label: 'Recurring schedules' },
] as const;

export function ExpensesPage() {
  const { can } = useAuth();
  const canManage = can('payments.create');
  const [section, setSection] = useState<'expenses' | 'recurring'>('expenses');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [kind, setKind] = useState<'all' | 'one_time' | 'recurring'>('all');
  const [page, setPage] = useState(1);

  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<Expense | null>(null);
  const [scheduleDialog, setScheduleDialog] = useState<{
    open: true;
    schedule: RecurringExpense | null;
  } | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const debouncedSearch = useDebouncedValue(search.trim(), 250);
  const summaryQuery = useExpenseSummary();
  const categoriesQuery = useExpenseCategories(true);
  const categories = categoriesQuery.data?.items ?? [];

  const expensesQuery = useExpenses({
    page,
    pageSize: 15,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(status ? { status: status as ExpenseStatus } : {}),
    ...(categoryId ? { categoryId } : {}),
    kind,
  });
  const recurringQuery = useRecurringExpenses();
  const { updateRecurring } = useExpenseMutations();

  const toggleSchedule = async (row: RecurringExpense) => {
    try {
      await updateRecurring.mutateAsync({
        id: row.id,
        values: { isActive: !row.isActive, rowVersion: row.rowVersion },
      });
      toast.success(row.isActive ? `${row.title} paused` : `${row.title} resumed`);
    } catch (err) {
      toast.error(describeError(err).message);
    }
  };

  const summary = summaryQuery.data;

  return (
    <PageContainer>
      <PageHeader
        title="Expenses"
        description="Track one-time expenses, recurring bills, and automated payment due alerts."
        actions={
          <Can permission="payments.create">
            <Button onClick={() => setAddExpenseOpen(true)}>Add expense</Button>
          </Can>
        }
      />

      {summary ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border bg-card p-3">
            <p className="text-xs text-muted-foreground">Overdue</p>
            <p className="tabular mt-1 text-xl font-semibold text-destructive">
              ₹{summary.overdueAmount}
            </p>
            <p className="text-xs text-muted-foreground">
              {summary.overdueCount} unpaid {summary.overdueCount === 1 ? 'bill' : 'bills'}
            </p>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <p className="text-xs text-muted-foreground">Due in next 7 days</p>
            <p className="tabular mt-1 text-xl font-semibold">₹{summary.dueNext7DaysAmount}</p>
            <p className="text-xs text-muted-foreground">
              {summary.dueNext7DaysCount} upcoming
            </p>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <p className="text-xs text-muted-foreground">Paid this month</p>
            <p className="tabular mt-1 text-xl font-semibold text-emerald-700 dark:text-emerald-400">
              ₹{summary.paidThisMonthAmount}
            </p>
            <p className="text-xs text-muted-foreground">
              {summary.paidThisMonthCount} settled
            </p>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <p className="text-xs text-muted-foreground">Monthly recurring commitment</p>
            <p className="tabular mt-1 text-xl font-semibold">
              ₹{summary.monthlyRecurringCommitment}
            </p>
            <p className="text-xs text-muted-foreground">
              {summary.activeRecurringCount} active schedules
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-5">
        <SectionTabs
          label="Expense sections"
          tabs={SECTIONS}
          value={section}
          onChange={setSection}
        />
      </div>

      {section === 'expenses' ? (
        <SectionPanel id="expenses">
          <DataTableToolbar
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            searchLabel="Search"
            searchPlaceholder="Title, vendor, reference, category"
            onRefresh={expensesQuery.refetch}
            refreshing={expensesQuery.isFetching}
          >
            <label className="space-y-1 text-sm font-medium">
              <span>Status</span>
              <Select
                className="w-full sm:w-36"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                {EXPENSE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st.charAt(0) + st.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Category</span>
              <Select
                className="w-full sm:w-40"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Type</span>
              <Select
                className="w-full sm:w-36"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as 'all' | 'one_time' | 'recurring');
                  setPage(1);
                }}
              >
                <option value="all">All</option>
                <option value="recurring">Recurring</option>
                <option value="one_time">One-time</option>
              </Select>
            </label>
          </DataTableToolbar>

          {expensesQuery.isPending ? (
            <LoadingState label="Loading expenses…" rows={4} />
          ) : expensesQuery.isError ? (
            <Alert tone="error">Could not load expenses.</Alert>
          ) : !expensesQuery.data || expensesQuery.data.items.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No expenses found. Add a one-time expense or create a recurring schedule.
            </p>
          ) : (
            <SimpleTable
              label="Expenses"
              rows={expensesQuery.data.items}
              getRowKey={(row) => row.id}
              className="mt-3"
              columns={[
                {
                  header: 'Expense',
                  cell: (row) => (
                    <>
                      <span className="font-medium">{row.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {row.categoryName}
                        {row.vendorName ? ` · ${row.vendorName}` : ''}
                        {row.recurringExpenseId ? ' · Recurring' : ''}
                      </span>
                    </>
                  ),
                },
                { header: 'Due date', cell: (row) => row.dueDate },
                {
                  header: 'Amount',
                  align: 'right',
                  cell: (row) => (
                    <span className="tabular font-medium">
                      ₹{row.paidAmount ?? row.amount}
                    </span>
                  ),
                },
                {
                  header: 'Status',
                  cell: (row) => (
                    <StatusBadge
                      status={STATUS_BADGE[row.status]}
                      label={row.status.charAt(0) + row.status.slice(1).toLowerCase()}
                    />
                  ),
                },
                {
                  header: 'Payment',
                  cell: (row) =>
                    row.status === 'PAID' ? (
                      <span className="text-xs text-muted-foreground">
                        {row.paidOn ?? '—'}
                        {row.paymentModeName ? ` · ${row.paymentModeName}` : ''}
                      </span>
                    ) : (
                      '—'
                    ),
                },
                ...(canManage
                  ? [
                      {
                        header: 'Action',
                        align: 'right' as const,
                        cell: (row: Expense) =>
                          row.status === 'UPCOMING' ||
                          row.status === 'DUE' ||
                          row.status === 'OVERDUE' ? (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => setPayTarget(row)}
                            >
                              Mark paid
                            </Button>
                          ) : (
                            '—'
                          ),
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </SectionPanel>
      ) : (
        <SectionPanel id="recurring">
          <DataTableToolbar
            onRefresh={recurringQuery.refetch}
            refreshing={recurringQuery.isFetching}
            actions={
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setCategoriesOpen(true)}
                >
                  Categories
                </Button>
                <Can permission="payments.create">
                  <Button
                    type="button"
                    onClick={() => setScheduleDialog({ open: true, schedule: null })}
                  >
                    New recurring schedule
                  </Button>
                </Can>
              </div>
            }
          />

          {recurringQuery.isPending ? (
            <LoadingState label="Loading recurring schedules…" rows={3} />
          ) : recurringQuery.isError ? (
            <Alert tone="error">Could not load recurring schedules.</Alert>
          ) : !recurringQuery.data || recurringQuery.data.items.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No recurring schedules yet. Add rent, electricity, loan EMIs, or licenses here to
              receive automatic due alerts.
            </p>
          ) : (
            <SimpleTable
              label="Recurring schedules"
              rows={recurringQuery.data.items}
              getRowKey={(row) => row.id}
              className="mt-3"
              columns={[
                {
                  header: 'Schedule',
                  cell: (row) => (
                    <>
                      <span className="font-medium">{row.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {row.categoryName}
                        {row.vendorName ? ` · ${row.vendorName}` : ''}
                      </span>
                    </>
                  ),
                },
                {
                  header: 'Frequency',
                  cell: (row) =>
                    row.frequency === 'CUSTOM_DAYS'
                      ? `Every ${row.intervalDays ?? 30} days`
                      : row.frequency.replace('_', ' '),
                },
                { header: 'Next due', cell: (row) => row.nextDueDate },
                {
                  header: 'Amount',
                  align: 'right',
                  cell: (row) => (
                    <span className="tabular font-medium">
                      {row.isVariableAmount && Number(row.amount) === 0
                        ? 'Variable'
                        : `₹${row.amount}`}
                    </span>
                  ),
                },
                {
                  header: 'Alert',
                  cell: (row) => `${row.remindDaysBefore}d before`,
                },
                {
                  header: 'Status',
                  cell: (row) => (
                    <StatusBadge
                      status={row.isActive ? 'ACTIVE' : 'INACTIVE'}
                      label={row.isActive ? 'Active' : 'Paused'}
                    />
                  ),
                },
                ...(canManage
                  ? [
                      {
                        header: 'Actions',
                        align: 'right' as const,
                        cell: (row: RecurringExpense) => (
                          <span className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setScheduleDialog({ open: true, schedule: row })}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={updateRecurring.isPending}
                              onClick={() => void toggleSchedule(row)}
                            >
                              {row.isActive ? 'Pause' : 'Resume'}
                            </Button>
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </SectionPanel>
      )}

      {addExpenseOpen ? (
        <CreateExpenseDialog
          categories={categories}
          onClose={() => setAddExpenseOpen(false)}
          onDone={(msg) => {
            toast.success(msg);
            setAddExpenseOpen(false);
          }}
        />
      ) : null}

      {payTarget ? (
        <PayExpenseDialog
          expense={payTarget}
          onClose={() => setPayTarget(null)}
          onDone={(msg) => {
            toast.success(msg);
            setPayTarget(null);
          }}
        />
      ) : null}

      {scheduleDialog ? (
        <RecurringExpenseDialog
          schedule={scheduleDialog.schedule}
          categories={categories}
          onClose={() => setScheduleDialog(null)}
          onDone={(msg) => {
            toast.success(msg);
            setScheduleDialog(null);
          }}
        />
      ) : null}

      {categoriesOpen ? (
        <ExpenseCategoriesDialog
          canManage={canManage}
          onClose={() => setCategoriesOpen(false)}
        />
      ) : null}
    </PageContainer>
  );
}
