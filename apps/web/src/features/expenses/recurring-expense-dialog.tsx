import { useState } from 'react';
import {
  CreateRecurringExpenseRequestSchema,
  EXPENSE_FREQUENCIES,
  todayInIndia,
} from '@erp/contracts';
import type { ExpenseCategory, ExpenseFrequency, RecurringExpense } from '@erp/contracts';
import { FormDialog } from '@/components/form-dialog';
import { FormField, Input } from '@/components/form-field';
import { Select } from '@/components/select-field';
import { ProblemAlert } from '../payments/payments-shared';
import { describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { usePaymentModes } from '../purchasing/use-purchasing';
import { useExpenseMutations } from './use-expenses';

const FREQ_LABEL: Record<ExpenseFrequency, string> = {
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly (3 months)',
  HALF_YEARLY: 'Half-yearly (6 months)',
  YEARLY: 'Yearly',
  CUSTOM_DAYS: 'Custom interval (days)',
};

export function RecurringExpenseDialog({
  schedule,
  categories,
  onClose,
  onDone,
}: {
  schedule: RecurringExpense | null;
  categories: ExpenseCategory[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { createRecurring, updateRecurring } = useExpenseMutations();
  const modesQuery = usePaymentModes();
  const modes = modesQuery.data ?? [];

  const [title, setTitle] = useState(schedule?.title ?? '');
  const [categoryId, setCategoryId] = useState(schedule?.categoryId ?? categories[0]?.id ?? '');
  const [vendorName, setVendorName] = useState(schedule?.vendorName ?? '');
  const [amount, setAmount] = useState(schedule?.amount ?? '0.00');
  const [isVariableAmount, setIsVariableAmount] = useState(schedule?.isVariableAmount ?? false);
  const [paymentModeCode, setPaymentModeCode] = useState(schedule?.paymentModeCode ?? '');
  const [frequency, setFrequency] = useState<ExpenseFrequency>(schedule?.frequency ?? 'MONTHLY');
  const [intervalDays, setIntervalDays] = useState(
    schedule?.intervalDays ? String(schedule.intervalDays) : '30',
  );
  const [startDate, setStartDate] = useState(schedule?.startDate ?? todayInIndia());
  const [nextDueDate, setNextDueDate] = useState(schedule?.nextDueDate ?? todayInIndia());
  const [endDate, setEndDate] = useState(schedule?.endDate ?? '');
  const [remindDaysBefore, setRemindDaysBefore] = useState(
    String(schedule?.remindDaysBefore ?? 5),
  );
  const [repeatOverdueDaily, setRepeatOverdueDaily] = useState(
    schedule?.repeatOverdueDaily ?? true,
  );
  const [notes, setNotes] = useState(schedule?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<Problem | null>(null);
  const saving = createRecurring.isPending || updateRecurring.isPending;

  const submit = async () => {
    setProblem(null);
    setErrors({});
    try {
      if (schedule) {
        await updateRecurring.mutateAsync({
          id: schedule.id,
          values: {
            categoryId,
            title: title.trim(),
            vendorName: vendorName.trim() || null,
            amount: amount.trim() || '0.00',
            isVariableAmount,
            paymentModeCode: paymentModeCode || null,
            frequency,
            intervalDays: frequency === 'CUSTOM_DAYS' ? Number(intervalDays) : null,
            nextDueDate,
            endDate: endDate || null,
            remindDaysBefore: Number(remindDaysBefore),
            repeatOverdueDaily,
            notes: notes.trim() || null,
            rowVersion: schedule.rowVersion,
          },
        });
        onDone('Recurring schedule updated');
      } else {
        const parsed = CreateRecurringExpenseRequestSchema.safeParse({
          categoryId,
          title: title.trim(),
          vendorName: vendorName.trim() || null,
          amount: amount.trim() || '0.00',
          isVariableAmount,
          paymentModeCode: paymentModeCode || null,
          frequency,
          intervalDays: frequency === 'CUSTOM_DAYS' ? Number(intervalDays) : null,
          startDate,
          endDate: endDate || null,
          remindDaysBefore: Number(remindDaysBefore),
          repeatOverdueDaily,
          notes: notes.trim() || null,
        });
        if (!parsed.success) {
          setErrors(
            Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? ''), i.message])),
          );
          return;
        }
        await createRecurring.mutateAsync(parsed.data);
        onDone('Recurring schedule created');
      }
    } catch (error) {
      const described = describeError(error);
      setProblem(described);
      setErrors(described.fields);
    }
  };

  return (
    <FormDialog
      open
      size="lg"
      title={schedule ? 'Edit recurring schedule' : 'New recurring schedule'}
      description="Automatic bell alerts fire before each due date and escalate daily if overdue."
      onClose={onClose}
      onSubmit={submit}
      saving={saving}
      dirty={title !== (schedule?.title ?? '') || amount !== (schedule?.amount ?? '0.00')}
      submitLabel={schedule ? 'Save changes' : 'Create schedule'}
      error={problem ? <ProblemAlert problem={problem} /> : undefined}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Expense title" error={errors['title']} hint="e.g. Showroom Rent">
          {(props) => (
            <Input {...props} value={title} onChange={(e) => setTitle(e.target.value)} />
          )}
        </FormField>
        <FormField label="Category" error={errors['categoryId']}>
          {(props) => (
            <Select
              {...props}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Choose category</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField label="Vendor / Payee" error={errors['vendorName']}>
          {(props) => (
            <Input
              {...props}
              placeholder="e.g. WBSEDCL, Landlord"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
            />
          )}
        </FormField>
        <FormField label="Expected amount (₹)" error={errors['amount']}>
          {(props) => (
            <Input
              {...props}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          )}
        </FormField>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={isVariableAmount}
            onChange={(e) => setIsVariableAmount(e.target.checked)}
          />
          Variable bill amount (e.g. electricity — exact amount entered when paying)
        </label>
        <FormField label="Frequency" error={errors['frequency']}>
          {(props) => (
            <Select
              {...props}
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as ExpenseFrequency)}
            >
              {EXPENSE_FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {FREQ_LABEL[f]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {frequency === 'CUSTOM_DAYS' ? (
          <FormField label="Repeat every (days)" error={errors['intervalDays']}>
            {(props) => (
              <Input
                {...props}
                type="number"
                min={1}
                max={3650}
                value={intervalDays}
                onChange={(e) => setIntervalDays(e.target.value)}
              />
            )}
          </FormField>
        ) : (
          <FormField label="Default payment mode">
            {(props) => (
              <Select
                {...props}
                value={paymentModeCode}
                onChange={(e) => setPaymentModeCode(e.target.value)}
              >
                <option value="">Not set</option>
                {modes.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        )}
        {schedule ? (
          <FormField label="Next due date" error={errors['nextDueDate']}>
            {(props) => (
              <Input
                {...props}
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
              />
            )}
          </FormField>
        ) : (
          <FormField label="First due date" error={errors['startDate']}>
            {(props) => (
              <Input
                {...props}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            )}
          </FormField>
        )}
        <FormField label="End date (optional)" error={errors['endDate']}>
          {(props) => (
            <Input
              {...props}
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          )}
        </FormField>
        <FormField
          label="Alert lead time (days before due)"
          error={errors['remindDaysBefore']}
        >
          {(props) => (
            <Input
              {...props}
              type="number"
              min={0}
              max={90}
              value={remindDaysBefore}
              onChange={(e) => setRemindDaysBefore(e.target.value)}
            />
          )}
        </FormField>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input
            type="checkbox"
            checked={repeatOverdueDaily}
            onChange={(e) => setRepeatOverdueDaily(e.target.checked)}
          />
          Repeat overdue alert daily until paid
        </label>
        <div className="sm:col-span-2">
          <FormField label="Notes (optional)">
            {(props) => (
              <Input {...props} value={notes} onChange={(e) => setNotes(e.target.value)} />
            )}
          </FormField>
        </div>
      </div>
    </FormDialog>
  );
}
