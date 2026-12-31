//apps/web/src/features/trade-ins/trade-in-detail-dialog.tsx
import { useState } from 'react';
import { FormField, Input } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/features/auth/auth-provider';
import { formatWhen } from '../leads/leads-shared';
import { ProblemAlert } from '../payments/payments-shared';
import { describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { DISPOSITION_TEXT, STATUS_TEXT } from './trade-ins-shared';
import { useTradeIn, useTradeInMutations } from './use-trade-ins';

interface Props {
  tradeInId: string;
  onClose: () => void;
  onDone: (message: string) => void;
}

/** One trade-in: the vehicle, where it came from, its value, and for those who may, approving or rejecting it. */
export function TradeInDetailDialog({ tradeInId, onClose, onDone }: Props) {
  const { can } = useAuth();
  const query = useTradeIn(tradeInId);
  const trade = query.data;
  const { approve, reject, cancel, payout } = useTradeInMutations();
  const [payoutMode, setPayoutMode] = useState('CASH');
  const [payoutRef, setPayoutRef] = useState('');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const busy = approve.isPending || reject.isPending || cancel.isPending || payout.isPending;

  const run = async (action: () => Promise<void>) => {
    setProblem(null);
    try {
      await action();
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogTitle>{trade ? `Trade-in ${trade.tradeInNo}` : 'Trade-in'}</DialogTitle>
        <DialogDescription>
          {trade ? `${STATUS_TEXT[trade.status]} · ${trade.customerName}` : 'Loading the trade-in'}
        </DialogDescription>
        {query.isPending ? (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            Loading the trade-in…
          </p>
        ) : query.isError || !trade ? (
          <div role="alert" className="mt-4 flex items-center gap-3 text-destructive">
            <p>Could not load the trade-in.</p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            {problem ? (
              <div className="mt-3">
                <ProblemAlert problem={problem} />
              </div>
            ) : null}
            <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <dt className="text-muted-foreground">Vehicle</dt>
              <dd>{trade.vehicleDescription}</dd>
              <dt className="text-muted-foreground">Serial number</dt>
              <dd>{trade.serialNo}</dd>
              <dt className="text-muted-foreground">Chassis number</dt>
              <dd>{trade.chassisNo ?? '—'}</dd>
              <dt className="text-muted-foreground">Bought from</dt>
              <dd>
                {trade.sourceName}
                {trade.sourceInvoiceNo ? ` (${trade.sourceInvoiceNo})` : ''}
              </dd>
              <dt className="text-muted-foreground">Credited to invoice</dt>
              <dd>
                {trade.kind === 'CASH_PURCHASE'
                  ? `Cash purchase (no new sale)${trade.sellerPhone ? ` · ${trade.sellerPhone}` : ''}`
                  : (trade.invoiceNo ?? '—')}
              </dd>
              <dt className="text-muted-foreground">Worth</dt>
              <dd>{trade.valuationAmount}</dd>
              <dt className="text-muted-foreground">What becomes of it</dt>
              <dd>{DISPOSITION_TEXT[trade.disposition]}</dd>
              <dt className="text-muted-foreground">Reason</dt>
              <dd>{trade.reason}</dd>
              <dt className="text-muted-foreground">Asked by</dt>
              <dd>{trade.createdByName ?? 'Unknown'}</dd>
            </dl>
            {trade.disposition === 'RESALE' && trade.vehicleItemName ? (
              <p className="mt-3 text-sm">Kept as: {trade.vehicleItemName}</p>
            ) : null}
            {trade.parts.length > 0 ? (
              <section aria-label="Parts" className="mt-3 rounded-md border p-3 text-sm">
                <h3 className="font-semibold">Parts added to stock</h3>
                <ul>
                  {trade.parts.map((part) => (
                    <li key={part.itemId}>
                      {part.itemCode} · {part.itemName} × {part.qty}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {trade.serialUnit ? (
              <p className="mt-3 text-sm">
                In stock as {trade.serialUnit.serialNo}, now{' '}
                {trade.serialUnit.state.toLowerCase().replace('_', ' ')}.
              </p>
            ) : null}
            {trade.kind === 'CASH_PURCHASE' && trade.status === 'APPROVED' ? (
              <div className="rounded-md border p-3 text-sm">
                {trade.paidOutAt ? (
                  <p>
                    Paid out via <strong>{trade.payoutModeCode ?? '—'}</strong>
                    {trade.payoutReference ? ` (Ref: ${trade.payoutReference})` : ''}.
                  </p>
                ) : can('exchanges.approve') ? (
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="space-y-1 text-xs font-medium">
                      <span>Payout mode</span>
                      <select
                        className="block h-9 rounded-md border bg-background px-2 text-sm"
                        value={payoutMode}
                        onChange={(e) => setPayoutMode(e.target.value)}
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="BANK_TRANSFER">Bank transfer</option>
                        <option value="CHEQUE">Cheque</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-xs font-medium">
                      <span>Reference (optional)</span>
                      <Input
                        value={payoutRef}
                        onChange={(e) => setPayoutRef(e.target.value)}
                        placeholder="UTR / receipt"
                      />
                    </label>
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await payout.mutateAsync({
                            id: trade.id,
                            values: {
                              paymentModeCode: payoutMode,
                              ...(payoutRef.trim() ? { reference: payoutRef.trim() } : {}),
                              rowVersion: trade.rowVersion,
                            },
                          });
                          onDone(`Payout recorded for ${trade.tradeInNo}`);
                        })
                      }
                    >
                      {payout.isPending ? 'Saving…' : 'Record payout'}
                    </Button>
                  </div>
                ) : (
                  <p className="text-muted-foreground">Awaiting cash payout.</p>
                )}
              </div>
            ) : null}
            {trade.tradeInPayment ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Receipt {trade.tradeInPayment.receiptNo}: {trade.tradeInPayment.amount} paid in, of
                which {trade.tradeInPayment.appliedToInvoice} went against the invoice.
              </p>
            ) : null}
            {trade.decidedAt ? (
              <p className="mt-3 text-sm text-muted-foreground">
                {STATUS_TEXT[trade.status]} by {trade.decidedByName ?? 'someone'} on{' '}
                {formatWhen(trade.decidedAt)}
                {trade.decisionNote ? ` · ${trade.decisionNote}` : ''}
              </p>
            ) : null}

            {trade.status === 'PENDING' && can('exchanges.approve') ? (
              <div className="mt-4 max-w-md">
                <FormField
                  label="Note"
                  error={noteError ?? undefined}
                  hint="Optional when approving. Needed to reject"
                >
                  {(props) => (
                    <Input
                      {...props}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  )}
                </FormField>
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
                Close
              </Button>
              {trade.status === 'PENDING' && can('exchanges.request') ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await cancel.mutateAsync({
                        id: trade.id,
                        values: { rowVersion: trade.rowVersion },
                      });
                      onDone(`Trade-in ${trade.tradeInNo} withdrawn`);
                    })
                  }
                >
                  Withdraw request
                </Button>
              ) : null}
              {trade.status === 'PENDING' && can('exchanges.approve') ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      if (note.trim().length < 3) {
                        setNoteError('Give a reason of at least 3 characters');
                        return;
                      }
                      setNoteError(null);
                      void run(async () => {
                        await reject.mutateAsync({
                          id: trade.id,
                          values: { rowVersion: trade.rowVersion, note: note.trim() },
                        });
                        onDone(`Trade-in ${trade.tradeInNo} rejected`);
                      });
                    }}
                  >
                    {reject.isPending ? 'Rejecting…' : 'Reject'}
                  </Button>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await approve.mutateAsync({
                          id: trade.id,
                          values: {
                            rowVersion: trade.rowVersion,
                            ...(note.trim() ? { note: note.trim() } : {}),
                          },
                        });
                        onDone(`Trade-in ${trade.tradeInNo} approved`);
                      })
                    }
                  >
                    {approve.isPending ? 'Approving…' : 'Approve'}
                  </Button>
                </>
              ) : null}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
