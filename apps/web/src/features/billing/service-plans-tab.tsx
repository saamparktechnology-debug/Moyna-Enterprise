//apps/web/src/features/billing/service-plans-tab.tsx
import { useState } from 'react';
import { CreateServicePlanRequestSchema, UpdateServicePlanRequestSchema } from '@erp/contracts';
import type { ServicePlan } from '@erp/contracts';
import { Alert } from '@/components/alert';
import { Can } from '@/components/can';
import { DataTableToolbar } from '@/components/data-table/data-table-toolbar';
import { SimpleTable } from '@/components/data-table/simple-table';
import { FormDialog } from '@/components/form-dialog';
import { FormField, Input } from '@/components/form-field';
import { LoadingState } from '@/components/loading-state';
import { StatusBadge } from '@/components/status-badge';
import { toast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-provider';
import { ProblemAlert } from '../payments/payments-shared';
import { describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { useServicePlanMutations, useServicePlans } from './use-billing';

function ServicePlanDialog({
  plan,
  onClose,
  onDone,
}: {
  plan: ServicePlan | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { create, update } = useServicePlanMutations();
  const [name, setName] = useState(plan?.name ?? '');
  const [serviceCount, setServiceCount] = useState(String(plan?.serviceCount ?? 3));
  const [validityMonths, setValidityMonths] = useState(String(plan?.validityMonths ?? 6));
  const [intervalDays, setIntervalDays] = useState(
    plan?.intervalDays != null ? String(plan.intervalDays) : '',
  );
  const [description, setDescription] = useState(plan?.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<Problem | null>(null);
  const saving = create.isPending || update.isPending;

  const submit = async () => {
    setProblem(null);
    setErrors({});
    const parsedInterval = intervalDays.trim() === '' ? null : Number(intervalDays);
    const payload = {
      name: name.trim(),
      serviceCount: Number(serviceCount),
      validityMonths: Number(validityMonths),
      intervalDays: parsedInterval,
      description: description.trim() === '' ? null : description.trim(),
    };
    const checked = plan
      ? UpdateServicePlanRequestSchema.safeParse({ ...payload, rowVersion: plan.rowVersion })
      : CreateServicePlanRequestSchema.safeParse(payload);
    if (!checked.success) {
      setErrors(
        Object.fromEntries(checked.error.issues.map((i) => [String(i.path[0] ?? ''), i.message])),
      );
      return;
    }
    try {
      if (plan) {
        await update.mutateAsync({
          id: plan.id,
          values: { ...payload, rowVersion: plan.rowVersion },
        });
        onDone('Servicing plan updated');
      } else {
        await create.mutateAsync(payload);
        onDone('Servicing plan added');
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
      size="md"
      title={plan ? 'Edit servicing plan' : 'New servicing plan'}
      description="Define a free servicing package that can be attached while billing an invoice."
      onClose={onClose}
      onSubmit={submit}
      saving={saving}
      dirty={name.trim() !== (plan?.name ?? '') || description.trim() !== (plan?.description ?? '')}
      submitLabel={plan ? 'Save changes' : 'Add plan'}
      error={problem ? <ProblemAlert problem={problem} /> : undefined}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FormField label="Plan name" error={errors['name']} hint="e.g. TOTO 3 Free Services">
            {(props) => (
              <Input
                {...props}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </FormField>
        </div>
        <FormField label="Free services" error={errors['serviceCount']} hint="Number of visits (1–24)">
          {(props) => (
            <Input
              {...props}
              type="number"
              min={1}
              max={24}
              value={serviceCount}
              onChange={(event) => setServiceCount(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Validity (months)" error={errors['validityMonths']} hint="Total duration (1–60)">
          {(props) => (
            <Input
              {...props}
              type="number"
              min={1}
              max={60}
              value={validityMonths}
              onChange={(event) => setValidityMonths(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          label="Interval (days)"
          error={errors['intervalDays']}
          hint="Optional. Leave blank to space evenly across validity"
        >
          {(props) => (
            <Input
              {...props}
              type="number"
              min={1}
              max={365}
              value={intervalDays}
              onChange={(event) => setIntervalDays(event.target.value)}
            />
          )}
        </FormField>
        <div className="sm:col-span-2">
          <FormField
            label="Included work / terms"
            error={errors['description']}
            hint="Optional. Printed on the invoice"
          >
            {(props) => (
              <Input
                {...props}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            )}
          </FormField>
        </div>
      </div>
    </FormDialog>
  );
}

/** Master list of free servicing plans that can be selected while creating an invoice. */
export function ServicePlansTab() {
  const { can } = useAuth();
  const query = useServicePlans(false);
  const { update } = useServicePlanMutations();
  const [editing, setEditing] = useState<{ open: true; plan: ServicePlan | null } | null>(null);
  const canManage = can('items.manage');

  const toggleActive = async (plan: ServicePlan) => {
    try {
      await update.mutateAsync({
        id: plan.id,
        values: { isActive: !plan.isActive, rowVersion: plan.rowVersion },
      });
      toast.success(plan.isActive ? `${plan.name} deactivated` : `${plan.name} activated`);
    } catch (error) {
      toast.error(describeError(error).message);
    }
  };

  return (
    <>
      <DataTableToolbar
        onRefresh={query.refetch}
        refreshing={query.isFetching}
        actions={
          <Can permission="items.manage">
            <Button onClick={() => setEditing({ open: true, plan: null })}>
              New servicing plan
            </Button>
          </Can>
        }
      />
      {query.isPending ? (
        <LoadingState label="Loading servicing plans…" rows={3} />
      ) : query.isError ? (
        <Alert tone="error">Could not load the servicing master.</Alert>
      ) : !query.data || query.data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No free servicing plans yet. Add one here to select it while creating invoices.
        </p>
      ) : (
        <SimpleTable
          label="Servicing master"
          rows={query.data.items}
          getRowKey={(row) => row.id}
          columns={[
            {
              header: 'Plan',
              cell: (row) => (
                <>
                  <span className="font-medium">{row.name}</span>
                  {row.description ? (
                    <span className="block text-xs text-muted-foreground">{row.description}</span>
                  ) : null}
                </>
              ),
            },
            {
              header: 'Free services',
              align: 'right',
              cell: (row) => row.serviceCount,
            },
            {
              header: 'Validity',
              cell: (row) => `${row.validityMonths} ${row.validityMonths === 1 ? 'month' : 'months'}`,
            },
            {
              header: 'Interval',
              cell: (row) => (row.intervalDays ? `Every ${row.intervalDays} days` : 'Evenly spaced'),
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
                    header: 'Actions',
                    cell: (row: ServicePlan) => (
                      <span className="flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setEditing({ open: true, plan: row })}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={update.isPending}
                          onClick={() => void toggleActive(row)}
                        >
                          {row.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </span>
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}
      {editing ? (
        <ServicePlanDialog
          plan={editing.plan}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            toast.success(message);
            setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}
