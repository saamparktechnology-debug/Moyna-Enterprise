import { useState } from 'react';
import { CreateExpenseRequestSchema, todayInIndia } from '@erp/contracts';
import type { Expense, ExpenseCategory } from '@erp/contracts';
import { FormDialog } from '@/components/form-dialog';
import { FormField, Input } from '@/components/form-field';
import { Select } from '@/components/select-field';
import { ProblemAlert } from '../payments/payments-shared';
import { describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { usePaymentModes } from '../purchasing/use-purchasing';
import { useExpenseMutations } from './use-expenses';

export function CreateExpenseDialog({
  categories,
  onClose,
  onDone,
}: {
  categories: ExpenseCategory[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { createExpense } = useExpenseMutations();
  const modes = usePaymentModes().data ?? [];
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [vendorName, setVendorName] = useState('');
  const [dueDate, setDueDate] = useState(todayInIndia());
  const [amount, setAmount] = useState('');
  const [markPaid, setMarkPaid] = useState(true);
  const [paymentModeCode, setPaymentModeCode] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<Problem | null>(null);

  const submit = async () => {
    setProblem(null);
    setErrors({});
    const parsed = CreateExpenseRequestSchema.safeParse({
      categoryId,
      title: title.trim(),
      vendorName: vendorName.trim() || null,
      dueDate,
      amount: amount.trim(),
      markPaid,
      paidOn: markPaid ? dueDate : undefined,
      paymentModeCode: paymentModeCode || null,
      reference: reference.trim() || null,
      notes: notes.trim() || null,
    });
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? ''), i.message])),
      );
      return;
    }
    try {
      await createExpense.mutateAsync(parsed.data);
      onDone('Expense recorded');
    } catch (error) {
      const described = describeError(error);
      setProblem(described);
      setErrors(described.fields);
    }
  };

  return (
    <FormDialog
      open
      size="md"
      title="Add expense"
      description="Record a one-time operating expense or an upcoming bill."
      onClose={onClose}
      onSubmit={submit}
      saving={createExpense.isPending}
      dirty={title !== '' || amount !== ''}
      submitLabel="Save expense"
      error={problem ? <ProblemAlert problem={problem} /> : undefined}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Title" error={errors['title']}>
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
        <FormField label="Vendor / Payee">
          {(props) => (
            <Input {...props} value={vendorName} onChange={(e) => setVendorName(e.target.value)} />
          )}
        </FormField>
        <FormField label="Amount (₹)" error={errors['amount']}>
          {(props) => (
            <Input
              {...props}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          )}
        </FormField>
        <FormField label="Date / Due date" error={errors['dueDate']}>
          {(props) => (
            <Input
              {...props}
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          )}
        </FormField>
        <FormField label="Payment mode">
          {(props) => (
            <Select
              {...props}
              value={paymentModeCode}
              onChange={(e) => setPaymentModeCode(e.target.value)}
            >
              <option value="">Not specified</option>
              {modes.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={markPaid}
            onChange={(e) => setMarkPaid(e.target.checked)}
          />
          Already paid
        </label>
        {markPaid ? (
          <FormField label="Reference (UTR / Bill / Cheque No)">
            {(props) => (
              <Input {...props} value={reference} onChange={(e) => setReference(e.target.value)} />
            )}
          </FormField>
        ) : null}
        <div className={markPaid ? '' : 'sm:col-span-2'}>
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

export function PayExpenseDialog({
  expense,
  onClose,
  onDone,
}: {
  expense: Expense;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { payExpense } = useExpenseMutations();
  const modes = usePaymentModes().data ?? [];
  const [paidAmount, setPaidAmount] = useState(expense.amount);
  const [paidOn, setPaidOn] = useState(todayInIndia());
  const [paymentModeCode, setPaymentModeCode] = useState(expense.paymentModeCode ?? '');
  const [reference, setReference] = useState(expense.reference ?? '');
  const [notes, setNotes] = useState(expense.notes ?? '');
  const [problem, setProblem] = useState<Problem | null>(null);

  const submit = async () => {
    setProblem(null);
    try {
      await payExpense.mutateAsync({
        id: expense.id,
        values: {
          paidAmount: paidAmount.trim(),
          paidOn,
          paymentModeCode: paymentModeCode || null,
          reference: reference.trim() || null,
          notes: notes.trim() || null,
          rowVersion: expense.rowVersion,
        },
      });
      onDone(`Marked "${expense.title}" as paid`);
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  return (
    <FormDialog
      open
      size="md"
      title={`Pay: ${expense.title}`}
      description={`Due on ${expense.dueDate}${expense.recurringExpenseId ? ' · Paying will automatically advance the recurring schedule to the next cycle.' : ''}`}
      onClose={onClose}
      onSubmit={submit}
      saving={payExpense.isPending}
      dirty
      submitLabel="Confirm payment"
      error={problem ? <ProblemAlert problem={problem} /> : undefined}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Amount paid (₹)">
          {(props) => (
            <Input
              {...props}
              inputMode="decimal"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
            />
          )}
        </FormField>
        <FormField label="Paid on">
          {(props) => (
            <Input
              {...props}
              type="date"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          )}
        </FormField>
        <FormField label="Payment mode">
          {(props) => (
            <Select
              {...props}
              value={paymentModeCode}
              onChange={(e) => setPaymentModeCode(e.target.value)}
            >
              <option value="">Choose mode</option>
              {modes.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField label="Reference (UTR / Bill No)">
          {(props) => (
            <Input {...props} value={reference} onChange={(e) => setReference(e.target.value)} />
          )}
        </FormField>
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
