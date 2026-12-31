//apps/web/src/features/purchasing/receipts-tab.tsx
import { useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  POST_RECEIPT_DISCREPANCY_TYPES,
  ReportPostReceiptDiscrepancyRequestSchema,
} from '@erp/contracts';
import type { GoodsReceipt, GoodsReceiptListResponse, Item } from '@erp/contracts';
import { DataTable, RowActions, actionsHeader } from '@/components/data-table/data-table';
import { SimpleTable } from '@/components/data-table/simple-table';
import { ErrorState } from '@/components/error-state';
import { FormDialog } from '@/components/form-dialog';
import { FormField, Input } from '@/components/form-field';
import { LoadingState } from '@/components/loading-state';
import { Select } from '@/components/select-field';
import { StatusBadge } from '@/components/status-badge';
import { toast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/features/auth/auth-provider';
import { useSerialUnits } from '@/features/inventory/use-inventory';
import { useListParams } from '@/lib/use-list-params';
import { ItemPicker, describeError, label } from './purchasing-shared';
import type { Problem } from './purchasing-shared';
import { usePurchasingMutations, useReceipt, useReceipts } from './use-purchasing';

type GoodsReceiptSummary = GoodsReceiptListResponse['items'][number];
type ReceiptLine = GoodsReceipt['lines'][number];
type PostReceiptType = (typeof POST_RECEIPT_DISCREPANCY_TYPES)[number];

const DEFAULTS = { pageSize: 10 };

const POST_RECEIPT_LABELS: Record<PostReceiptType, string> = {
  SHORT: 'Shortage (missing from truck)',
  WRONG_ITEM: 'Wrong item arrived',
  DAMAGED: 'Damaged (found after unload)',
};

export function ReceiptsTab() {
  const { user } = useAuth();
  const [params, set] = useListParams(DEFAULTS, 'receipts');
  const [openId, setOpenId] = useState<string | null>(null);
  const query = useReceipts({
    page: params.page,
    pageSize: params.pageSize,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder,
  });
  const showBranch = (user?.branches.length ?? 0) > 1 || (user?.isSuperAdmin ?? false);

  const columns: ColumnDef<GoodsReceiptSummary, unknown>[] = [
    {
      accessorKey: 'grnNo',
      header: 'Receipt',
      meta: { sortKey: 'grnNo', alwaysVisible: true, className: 'font-medium break-id' },
    },
    { id: 'order', header: 'Order', cell: ({ row }) => row.original.poNo ?? '—' },
    {
      id: 'supplier',
      header: 'Supplier',
      meta: { wrap: true },
      cell: ({ row }) => row.original.supplierName ?? '—',
    },
    ...(showBranch ? [{ accessorKey: 'branchCode', header: 'Branch' } as const] : []),
    {
      id: 'received',
      header: 'Received',
      meta: { sortKey: 'receivedAt' },
      cell: ({ row }) => row.original.receivedAt.slice(0, 10),
    },
    { accessorKey: 'receivedByName', header: 'By' },
    { accessorKey: 'lineCount', header: 'Lines', meta: { align: 'right' } },
    {
      accessorKey: 'openDiscrepancies',
      header: 'Waiting for a decision',
      meta: { align: 'right' },
    },
    {
      id: 'verification',
      header: 'Count check',
      cell: ({ row }) => {
        if (row.original.verifiedAt) return <StatusBadge status="APPROVED" label="Verified" />;
        if (row.original.needsVerification)
          return <StatusBadge status="PENDING" label="Needs count" />;
        return <span className="text-muted-foreground">—</span>;
      },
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
            aria-label={`Open ${row.original.grnNo}`}
            onClick={() => setOpenId(row.original.id)}
          >
            Open
          </Button>
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <DataTable
        label="Goods receipts"
        noun="goods receipts"
        columns={columns}
        query={query}
        getRowId={(row) => row.id}
        filtered={false}
        emptyText="No goods have been received yet."
        onPageChange={set.setPage}
        onPageSizeChange={set.setPageSize}
        sort={{ sortBy: params.sortBy, sortOrder: params.sortOrder }}
        onSortChange={set.setSort}
        columnVisibility
      />
      {openId ? <ReceiptDialog id={openId} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

function ReceiptDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = useAuth();
  const query = useReceipt(id);
  const { verifyReceipt } = usePurchasingMutations();
  const [reportingLine, setReportingLine] = useState<ReceiptLine | null>(null);
  const receipt: GoodsReceipt | undefined = query.data;
  const canManage = can('purchases.receive');

  const markVerified = async () => {
    if (!receipt) return;
    try {
      await verifyReceipt.mutateAsync(receipt.id);
      toast.success(`${receipt.grnNo} marked as count verified.`);
    } catch (failure) {
      toast.error(describeError(failure).message);
    }
  };

  return (
    <>
      <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
        <DialogContent size="lg">
          <DialogTitle>{receipt ? `Goods receipt ${receipt.grnNo}` : 'Goods receipt'}</DialogTitle>
          <DialogDescription>
            {receipt
              ? `${receipt.poNo ?? 'No order'} · ${receipt.supplierName ?? ''} · ${receipt.branchCode} · received by ${receipt.receivedByName}`
              : 'Loading the receipt'}
          </DialogDescription>
          <div className="mt-4 space-y-3">
            {query.isPending ? <LoadingState label="Loading the receipt…" rows={3} /> : null}
            {query.isError ? (
              <ErrorState onRetry={query.refetch}>Could not load the receipt.</ErrorState>
            ) : null}
            {receipt ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5 text-sm">
                    {receipt.deliveryNoteNo ? <p>Delivery note {receipt.deliveryNoteNo}</p> : null}
                    {receipt.note ? <p>{receipt.note}</p> : null}
                    {receipt.verifiedAt ? (
                      <p className="text-xs text-muted-foreground">
                        Count verified on {receipt.verifiedAt.slice(0, 10)}
                        {receipt.verifiedByName ? ` by ${receipt.verifiedByName}` : ''}
                      </p>
                    ) : receipt.needsVerification ? (
                      <div className="pt-1">
                        <StatusBadge
                          status="PENDING"
                          label="Quick unload — physical count not verified yet"
                        />
                      </div>
                    ) : null}
                  </div>
                  {canManage && receipt.needsVerification && !receipt.verifiedAt ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={verifyReceipt.isPending}
                      onClick={markVerified}
                    >
                      {verifyReceipt.isPending ? 'Verifying…' : 'Mark count verified'}
                    </Button>
                  ) : null}
                </div>
                <SimpleTable
                  label="Receipt lines"
                  rows={receipt.lines}
                  getRowKey={(line) => line.id}
                  columns={[
                    {
                      header: 'Item',
                      cell: (line) => (
                        <>
                          {line.itemCode} · {line.itemName}
                        </>
                      ),
                    },
                    { header: 'Arrived', align: 'right', cell: (line) => line.qtyReceived },
                    { header: 'Accepted', align: 'right', cell: (line) => line.qtyAccepted },
                    {
                      header: 'Problems',
                      cell: (line) =>
                        line.discrepancies.length === 0
                          ? '—'
                          : line.discrepancies
                              .map(
                                (item) =>
                                  `${label(item.type)} ${item.qty} (${item.status === 'OPEN' ? 'waiting' : 'settled'})`,
                              )
                              .join(', '),
                    },
                    ...(canManage
                      ? [
                          {
                            header: '',
                            align: 'right' as const,
                            cell: (line: ReceiptLine) =>
                              line.qtyAccepted > 0 ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Report shortage or wrong item for ${line.itemCode}`}
                                  onClick={() => setReportingLine(line)}
                                >
                                  Report issue
                                </Button>
                              ) : null,
                          },
                        ]
                      : []),
                  ]}
                />
              </>
            ) : null}
          </div>
          <div className="mt-6 flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {receipt && reportingLine ? (
        <ReportPostReceiptDialog
          receipt={receipt}
          line={reportingLine}
          onClose={() => setReportingLine(null)}
          onDone={(message) => {
            toast.success(message);
            setReportingLine(null);
          }}
        />
      ) : null}
    </>
  );
}

interface ReportPostReceiptDialogProps {
  receipt: GoodsReceipt;
  line: ReceiptLine;
  onClose: () => void;
  onDone: (message: string) => void;
}

function ReportPostReceiptDialog({
  receipt,
  line,
  onClose,
  onDone,
}: ReportPostReceiptDialogProps) {
  const { reportDiscrepancy } = usePurchasingMutations();
  const [type, setType] = useState<PostReceiptType>('SHORT');
  const [qty, setQty] = useState('1');
  const [selectedSerials, setSelectedSerials] = useState<string[]>([]);
  const [actualItem, setActualItem] = useState<Item | null>(null);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<Problem | null>(null);

  const serialUnits = useSerialUnits({
    page: 1,
    pageSize: 50,
    search: '',
    state: 'AVAILABLE',
    itemId: line.isSerialized ? line.itemId : undefined,
    branchId: line.isSerialized ? receipt.branchId : undefined,
  });

  const toggleSerial = (unitId: string) => {
    setSelectedSerials((prev) =>
      prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId],
    );
  };

  const submit = async () => {
    setProblem(null);
    setErrors({});
    const numericQty = line.isSerialized ? selectedSerials.length : Number(qty);
    const parsed = ReportPostReceiptDiscrepancyRequestSchema.safeParse({
      receiptLineId: line.id,
      type,
      qty: numericQty,
      ...(line.isSerialized ? { serialUnitIds: selectedSerials } : {}),
      ...(type === 'WRONG_ITEM' && actualItem ? { actualItemId: actualItem.id } : {}),
      note,
    });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'general');
        found[key] ??= issue.message;
      }
      setErrors(found);
      return;
    }
    try {
      await reportDiscrepancy.mutateAsync({ id: receipt.id, values: parsed.data });
      onDone(
        `${label(type)} (${numericQty} × ${line.itemCode}) reported. Track replacement or credit in the Discrepancies tab.`,
      );
    } catch (failure) {
      setProblem(describeError(failure));
    }
  };

  return (
    <FormDialog
      open
      title={`Report post-receipt issue — ${line.itemCode}`}
      description={`${receipt.grnNo} · ${line.itemName} (${line.qtyAccepted} accepted). Available stock will be adjusted immediately so ghost or wrong units cannot be sold.`}
      onClose={onClose}
      onSubmit={submit}
      saving={reportDiscrepancy.isPending}
      savingLabel="Reporting…"
      dirty={note !== '' || selectedSerials.length > 0 || actualItem !== null}
      submitLabel="Report issue"
      error={
        problem ? (
          <>
            <p>{problem.message}</p>
            {problem.reasons.length > 0 ? (
              <ul className="mt-1 list-disc pl-5">
                {problem.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : undefined
      }
    >
      <FormField label="What was found?">
        {(props) => (
          <Select
            {...props}
            value={type}
            onChange={(event) => setType(event.target.value as PostReceiptType)}
          >
            {POST_RECEIPT_DISCREPANCY_TYPES.map((option) => (
              <option key={option} value={option}>
                {POST_RECEIPT_LABELS[option]}
              </option>
            ))}
          </Select>
        )}
      </FormField>

      {line.isSerialized ? (
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">
            Select affected serial unit(s) ({selectedSerials.length} selected)
          </legend>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border p-2">
            {serialUnits.isPending ? (
              <p className="text-xs text-muted-foreground">Loading available serial units…</p>
            ) : (serialUnits.data?.items ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No available serial units found for this item at {receipt.branchCode}.
              </p>
            ) : (
              (serialUnits.data?.items ?? []).map((unit) => (
                <label key={unit.id} className="flex items-center gap-2 font-mono text-xs">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={selectedSerials.includes(unit.id)}
                    onChange={() => toggleSerial(unit.id)}
                  />
                  <span>{unit.serialNo}</span>
                </label>
              ))
            )}
          </div>
          {errors.qty || errors.serialUnitIds ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.serialUnitIds ?? errors.qty}
            </p>
          ) : null}
        </fieldset>
      ) : (
        <FormField
          label="Affected quantity"
          hint={`Up to ${line.qtyAccepted} accepted on this receipt`}
          error={errors.qty}
        >
          {(props) => (
            <Input
              {...props}
              type="number"
              min={1}
              max={line.qtyAccepted}
              value={qty}
              onChange={(event) => setQty(event.target.value)}
            />
          )}
        </FormField>
      )}

      {type === 'WRONG_ITEM' ? (
        <ItemPicker
          label="Wrong item that actually arrived (optional)"
          value={actualItem}
          onChange={setActualItem}
        />
      ) : null}

      <FormField
        label="Details / Note"
        hint="Describe what was missing or wrong (e.g. 2 cartons short after unpacking)"
        error={errors.note}
      >
        {(props) => (
          <Input
            {...props}
            autoComplete="off"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </FormField>
    </FormDialog>
  );
}
