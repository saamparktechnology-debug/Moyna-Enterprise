//apps/web/src/features/trade-ins/trade-ins-page.tsx
import { useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { EXCHANGE_STATUSES, TRADE_IN_DISPOSITIONS } from '@erp/contracts';
import type { TradeInSummary } from '@erp/contracts';
import { Can } from '@/components/can';
import { DataTable, RowActions, actionsHeader } from '@/components/data-table/data-table';
import { DataTableToolbar } from '@/components/data-table/data-table-toolbar';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { Select } from '@/components/select-field';
import { StatusBadge } from '@/components/status-badge';
import { toast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { isFiltered, useListParams, useSearchBox } from '@/lib/use-list-params';
import { TradeInDetailDialog } from './trade-in-detail-dialog';
import { TradeInRequestDialog } from './trade-in-request-dialog';
import { DISPOSITION_TEXT, STATUS_TEXT } from './trade-ins-shared';
import { useTradeIns } from './use-trade-ins';

const DEFAULTS = { pageSize: 10, filters: { status: '', disposition: '' } };

type Dialogs = { kind: 'request' } | { kind: 'detail'; id: string } | null;

export function TradeInsPage() {
  const [params, set] = useListParams(DEFAULTS);
  const [searchText, setSearchText, clearSearchText] = useSearchBox(params, set);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const status = params.filters['status'] ?? '';
  const disposition = params.filters['disposition'] ?? '';
  const query = useTradeIns({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search,
    status,
    disposition,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder,
  });
  const filtered = isFiltered(params, DEFAULTS);
  const done = (message: string) => {
    toast.success(message);
    setDialog(null);
  };
  const clearFilters = () => {
    clearSearchText();
    set.clear();
  };

  const columns: ColumnDef<TradeInSummary, unknown>[] = [
    {
      id: 'tradeInNo',
      header: 'Trade-in',
      meta: { sortKey: 'tradeInNo', alwaysVisible: true, className: 'font-medium break-id' },
      cell: ({ row }) => (
        <>
          {row.original.tradeInNo}
          <span className="block text-xs font-normal text-muted-foreground">
            {DISPOSITION_TEXT[row.original.disposition]}
          </span>
        </>
      ),
    },
    {
      accessorKey: 'customerName',
      header: 'Customer / Seller',
      meta: { wrap: true },
      cell: ({ row }) => (
        <div>
          <span>{row.original.customerName}</span>
          {row.original.kind === 'CASH_PURCHASE' ? (
            <span className="ml-1.5 inline-block rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium">
              {row.original.paidOutAt ? 'Cash paid' : 'Cash purchase'}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: 'vehicle',
      header: 'Vehicle',
      meta: { wrap: true },
      cell: ({ row }) => (
        <>
          {row.original.vehicleDescription}
          <span className="block text-xs text-muted-foreground">
            {row.original.serialNo} · from {row.original.sourceName}
          </span>
        </>
      ),
    },
    {
      id: 'valuationAmount',
      header: 'Worth',
      meta: { sortKey: 'valuationAmount', align: 'right', className: 'tabular' },
      cell: ({ row }) => row.original.valuationAmount,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <StatusBadge status={row.original.status} label={STATUS_TEXT[row.original.status]} />
      ),
    },
    {
      id: 'actions',
      header: actionsHeader,
      enableHiding: false,
      cell: ({ row }) => (
        <RowActions>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Open trade-in ${row.original.tradeInNo}`}
            onClick={() => setDialog({ kind: 'detail', id: row.original.id })}
          >
            Open
          </Button>
        </RowActions>
      ),
    },
  ];

  const chips = [
    ...(status !== ''
      ? [
          {
            label: `Status: ${STATUS_TEXT[status] ?? status}`,
            onRemove: () => set.setFilter('status', ''),
          },
        ]
      : []),
    ...(disposition !== ''
      ? [
          {
            label: `Outcome: ${DISPOSITION_TEXT[disposition] ?? disposition}`,
            onRemove: () => set.setFilter('disposition', ''),
          },
        ]
      : []),
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Trade-ins"
        description="Old vehicles or products bought outright for cash or taken in part payment against an invoice."
        actions={
          <Can permission="exchanges.request">
            <Button onClick={() => setDialog({ kind: 'request' })}>New trade-in</Button>
          </Can>
        }
      />

      <DataTableToolbar
        search={searchText}
        onSearchChange={setSearchText}
        searchLabel="Search trade-ins"
        searchPlaceholder="Number, customer, serial or seller"
        chips={chips}
        onClearFilters={clearFilters}
        onRefresh={query.refetch}
        refreshing={query.isFetching}
      >
        <label className="space-y-1 text-sm font-medium">
          <span>Trade-in status</span>
          <Select
            className="w-full sm:w-44"
            value={status}
            onChange={(event) => set.setFilter('status', event.target.value)}
          >
            <option value="">All</option>
            {EXCHANGE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_TEXT[value]}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>What becomes of it</span>
          <Select
            className="w-full sm:w-48"
            value={disposition}
            onChange={(event) => set.setFilter('disposition', event.target.value)}
          >
            <option value="">All</option>
            {TRADE_IN_DISPOSITIONS.map((value) => (
              <option key={value} value={value}>
                {DISPOSITION_TEXT[value]}
              </option>
            ))}
          </Select>
        </label>
      </DataTableToolbar>

      <DataTable
        label="Trade-ins"
        noun="trade-ins"
        columns={columns}
        query={query}
        getRowId={(row) => row.id}
        filtered={filtered}
        emptyText="No trade-in has been asked for yet."
        emptyAction={
          filtered ? (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        onPageChange={set.setPage}
        onPageSizeChange={set.setPageSize}
        sort={{ sortBy: params.sortBy, sortOrder: params.sortOrder }}
        onSortChange={set.setSort}
        columnVisibility
      />

      {dialog?.kind === 'request' ? (
        <TradeInRequestDialog onClose={() => setDialog(null)} onRequested={done} />
      ) : null}
      {dialog?.kind === 'detail' ? (
        <TradeInDetailDialog
          key={dialog.id}
          tradeInId={dialog.id}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      ) : null}
    </PageContainer>
  );
}
