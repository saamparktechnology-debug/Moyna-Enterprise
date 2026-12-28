import { useState } from 'react';
import { CreateExpenseCategoryRequestSchema } from '@erp/contracts';
import type { ExpenseCategory } from '@erp/contracts';
import { Alert } from '@/components/alert';
import { SimpleTable } from '@/components/data-table/simple-table';
import { FormField, Input } from '@/components/form-field';
import { StatusBadge } from '@/components/status-badge';
import { toast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { describeError } from '../purchasing/purchasing-shared';
import { useExpenseCategories, useExpenseMutations } from './use-expenses';

export function ExpenseCategoriesDialog({
  canManage,
  onClose,
}: {
  canManage: boolean;
  onClose: () => void;
}) {
  const query = useExpenseCategories(false);
  const { createCategory, updateCategory } = useExpenseMutations();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    setError(null);
    const parsed = CreateExpenseCategoryRequestSchema.safeParse({
      name: name.trim(),
      description: description.trim() || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid category name');
      return;
    }
    try {
      await createCategory.mutateAsync(parsed.data);
      setName('');
      setDescription('');
      toast.success('Expense category added');
    } catch (err) {
      setError(describeError(err).message);
    }
  };

  const toggle = async (cat: ExpenseCategory) => {
    try {
      await updateCategory.mutateAsync({
        id: cat.id,
        values: { isActive: !cat.isActive, rowVersion: cat.rowVersion },
      });
      toast.success(cat.isActive ? `${cat.name} deactivated` : `${cat.name} activated`);
    } catch (err) {
      toast.error(describeError(err).message);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent size="lg" className="max-h-[85vh] overflow-y-auto">
        <DialogTitle>Expense categories</DialogTitle>
        <DialogDescription>
          Organise recurring schedules and one-time expenses (e.g. Rent, Electricity, Loan &amp; EMI).
        </DialogDescription>

        {canManage ? (
          <div className="mt-4 grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <FormField label="Category name" error={error ?? undefined}>
                {(props) => (
                  <Input
                    {...props}
                    placeholder="e.g. Security Guard"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                )}
              </FormField>
            </div>
            <div className="sm:col-span-2">
              <FormField label="Description">
                {(props) => (
                  <Input
                    {...props}
                    placeholder="Optional note"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                )}
              </FormField>
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                className="w-full"
                disabled={createCategory.isPending}
                onClick={() => void add()}
              >
                Add
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mt-4">
          {query.isPending ? (
            <p className="text-sm text-muted-foreground">Loading categories…</p>
          ) : query.isError ? (
            <Alert tone="error">Could not load expense categories.</Alert>
          ) : !query.data || query.data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No categories yet.</p>
          ) : (
            <SimpleTable
              label="Expense categories"
              rows={query.data.items}
              getRowKey={(row) => row.id}
              columns={[
                {
                  header: 'Name',
                  cell: (row) => (
                    <>
                      <span className="font-medium">{row.name}</span>
                      {row.description ? (
                        <span className="block text-xs text-muted-foreground">
                          {row.description}
                        </span>
                      ) : null}
                    </>
                  ),
                },
                {
                  header: 'Status',
                  cell: (row) => (
                    <StatusBadge
                      status={row.isActive ? 'ACTIVE' : 'INACTIVE'}
                      label={row.isActive ? 'Active' : 'Inactive'}
                    />
                  ),
                },
                ...(canManage
                  ? [
                      {
                        header: 'Action',
                        align: 'right' as const,
                        cell: (row: ExpenseCategory) => (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={updateCategory.isPending}
                            onClick={() => void toggle(row)}
                          >
                            {row.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
