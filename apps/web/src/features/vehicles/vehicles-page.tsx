import { useState } from 'react';
import {
  VEHICLE_DELIVERY_STATUSES,
  VEHICLE_FINANCE_TYPES,
  VEHICLE_INSURANCE_STATUSES,
  VEHICLE_REGISTRATION_STATUSES,
} from '@erp/contracts';
import type {
  VehicleDeliveryStatus,
  VehicleFinanceType,
  VehicleInsuranceStatus,
  VehicleRegistrationStatus,
} from '@erp/contracts';
import { Alert } from '@/components/alert';
import { DataTableToolbar } from '@/components/data-table/data-table-toolbar';
import { SimpleTable } from '@/components/data-table/simple-table';
import { LoadingState } from '@/components/loading-state';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { Select } from '@/components/select-field';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useVehicles } from './use-vehicles';
import { VehicleDetailDialog } from './vehicle-detail-dialog';

export function VehiclesPage() {
  const [search, setSearch] = useState('');
  const [deliveryStatus, setDeliveryStatus] = useState('');
  const [insuranceStatus, setInsuranceStatus] = useState('');
  const [registrationStatus, setRegistrationStatus] = useState('');
  const [financeType, setFinanceType] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const debouncedSearch = useDebouncedValue(search.trim(), 250);
  const query = useVehicles({
    page,
    pageSize: 15,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(deliveryStatus ? { deliveryStatus: deliveryStatus as VehicleDeliveryStatus } : {}),
    ...(insuranceStatus ? { insuranceStatus: insuranceStatus as VehicleInsuranceStatus } : {}),
    ...(registrationStatus
      ? { registrationStatus: registrationStatus as VehicleRegistrationStatus }
      : {}),
    ...(financeType ? { financeType: financeType as VehicleFinanceType } : {}),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Vehicles"
        description="Track vehicle insurance, RTO registration, external finance/EMI, and delivery."
      />

      <DataTableToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchLabel="Search"
        searchPlaceholder="Customer, invoice, chassis, reg no"
        onRefresh={query.refetch}
        refreshing={query.isFetching}
      >
        <label className="space-y-1 text-sm font-medium">
          <span>Delivery</span>
          <Select
            className="w-full sm:w-36"
            value={deliveryStatus}
            onChange={(e) => {
              setDeliveryStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {VEHICLE_DELIVERY_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st === 'DELIVERED' ? 'Delivered' : 'Pending'}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Insurance</span>
          <Select
            className="w-full sm:w-36"
            value={insuranceStatus}
            onChange={(e) => {
              setInsuranceStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {VEHICLE_INSURANCE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st === 'NOT_APPLICABLE' ? 'N/A' : st === 'DONE' ? 'Done' : 'Pending'}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>RTO</span>
          <Select
            className="w-full sm:w-36"
            value={registrationStatus}
            onChange={(e) => {
              setRegistrationStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {VEHICLE_REGISTRATION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st === 'NOT_APPLICABLE'
                  ? 'N/A'
                  : st === 'APPLIED'
                    ? 'Applied'
                    : st === 'DONE'
                      ? 'Done'
                      : 'Pending'}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Mode</span>
          <Select
            className="w-full sm:w-36"
            value={financeType}
            onChange={(e) => {
              setFinanceType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {VEHICLE_FINANCE_TYPES.map((ft) => (
              <option key={ft} value={ft}>
                {ft === 'FINANCE' ? 'Finance' : 'Cash'}
              </option>
            ))}
          </Select>
        </label>
      </DataTableToolbar>

      {query.isPending ? (
        <LoadingState label="Loading vehicles…" rows={4} />
      ) : query.isError ? (
        <Alert tone="error">Could not load vehicles.</Alert>
      ) : !query.data || query.data.items.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          No vehicle sales found. Issue an invoice containing a vehicle item (or with vehicle billing
          details enabled) to track it here.
        </p>
      ) : (
        <>
          <SimpleTable
            label="Vehicle sales"
            rows={query.data.items}
            getRowKey={(row) => row.id}
            className="mt-3"
            columns={[
              {
                header: 'Invoice / Customer',
                cell: (row) => (
                  <>
                    <span className="font-medium">{row.invoiceNo ?? 'Draft'}</span>
                    <span className="block text-xs text-muted-foreground">
                      {row.customerName}
                      {row.customerPhone ? ` · ${row.customerPhone}` : ''}
                    </span>
                  </>
                ),
              },
              {
                header: 'Vehicle / IDs',
                cell: (row) => (
                  <>
                    <span className="font-medium">{row.modelName ?? 'Vehicle'}</span>
                    <span className="block text-xs text-muted-foreground">
                      {row.chassisNo ? `CH: ${row.chassisNo}` : 'No chassis'}
                      {row.registrationNo ? ` · Reg: ${row.registrationNo}` : ''}
                    </span>
                  </>
                ),
              },
              {
                header: 'Insurance',
                cell: (row) => (
                  <StatusBadge
                    status={row.insuranceStatus === 'DONE' ? 'ACTIVE' : 'PENDING'}
                    label={row.insuranceStatus.replace('_', ' ')}
                  />
                ),
              },
              {
                header: 'RTO Reg.',
                cell: (row) => (
                  <StatusBadge
                    status={row.registrationStatus === 'DONE' ? 'ACTIVE' : 'PENDING'}
                    label={row.registrationStatus.replace('_', ' ')}
                  />
                ),
              },
              {
                header: 'Finance / EMI',
                cell: (row) =>
                  row.financeType === 'FINANCE' ? (
                    <span className="text-xs">
                      {row.financierName ?? 'External Finance'}
                      {Number(row.emiAmount) > 0 ? ` · ₹${row.emiAmount}/mo` : ''}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Cash</span>
                  ),
              },
              {
                header: 'Dealership Due',
                align: 'right',
                cell: (row) => (
                  <span
                    className={`tabular font-medium ${
                      Number(row.dueAmount) > 0
                        ? 'text-destructive'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    ₹{row.dueAmount}
                  </span>
                ),
              },
              {
                header: 'Delivery',
                cell: (row) => (
                  <StatusBadge
                    status={row.deliveryStatus === 'DELIVERED' ? 'ACTIVE' : 'PENDING'}
                    label={row.deliveryStatus === 'DELIVERED' ? 'Delivered' : 'Pending'}
                  />
                ),
              },
              {
                header: 'Action',
                align: 'right',
                cell: (row) => (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedId(row.id)}
                  >
                    Manage
                  </Button>
                ),
              },
            ]}
          />
          {query.data.totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Page {query.data.page} of {query.data.totalPages} ({query.data.total} vehicles)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={page >= query.data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {selectedId ? (
        <VehicleDetailDialog vehicleId={selectedId} onClose={() => setSelectedId(null)} />
      ) : null}
    </PageContainer>
  );
}
