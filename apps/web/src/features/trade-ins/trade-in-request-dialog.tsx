//apps/web/src/features/trade-ins/trade-in-request-dialog.tsx
import { useState } from 'react';
import {
  RequestTradeInRequestSchema,
  TRADE_IN_DISPOSITIONS,
  TRADE_IN_MAX_PARTS,
} from '@erp/contracts';
import type { Item } from '@erp/contracts';
import { FormDialog } from '@/components/form-dialog';
import { FormField, Input } from '@/components/form-field';
import { Select } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useInvoices } from '../billing/use-billing';
import { ProblemAlert } from '../payments/payments-shared';
import { ItemPicker, describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { DISPOSITION_TEXT } from './trade-ins-shared';
import { useTradeInMutations } from './use-trade-ins';

interface PartDraft {
  key: number;
  item: Item | null;
  qty: string;
}

interface Props {
  onClose: () => void;
  onRequested: (message: string) => void;
}

/** Asks to take in a vehicle the customer bought elsewhere, as part payment on one of our issued invoices. */
export function TradeInRequestDialog({ onClose, onRequested }: Props) {
  const { request } = useTradeInMutations();
  const [kind, setKind] = useState<'PART_PAYMENT' | 'CASH_PURCHASE'>('PART_PAYMENT');
  const [sellerName, setSellerName] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [payoutModeCode, setPayoutModeCode] = useState('');
  const [invoiceText, setInvoiceText] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceInvoiceNo, setSourceInvoiceNo] = useState('');
  const [serialNo, setSerialNo] = useState('');
  const [chassisNo, setChassisNo] = useState('');
  const [valuation, setValuation] = useState('');
  const [disposition, setDisposition] = useState<'RESALE' | 'PARTS' | 'SCRAP'>('RESALE');
  const [model, setModel] = useState<Item | null>(null);
  const [parts, setParts] = useState<PartDraft[]>([{ key: 1, item: null, qty: '1' }]);
  const [nextKey, setNextKey] = useState(2);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<Problem | null>(null);

  const typed = useDebouncedValue(invoiceText.trim(), 300);
  const invoices = useInvoices({
    page: 1,
    pageSize: 10,
    search: typed,
    status: 'ISSUED',
    type: '',
  });

  const submit = async () => {
    setProblem(null);
    const values = {
      kind,
      ...(kind === 'PART_PAYMENT' && invoiceId ? { invoiceId } : {}),
      ...(kind === 'CASH_PURCHASE' && sellerName.trim() ? { sellerName: sellerName.trim() } : {}),
      ...(kind === 'CASH_PURCHASE' && sellerPhone.trim() ? { sellerPhone: sellerPhone.trim() } : {}),
      ...(kind === 'CASH_PURCHASE' && payoutModeCode ? { payoutModeCode } : {}),
      vehicleDescription: vehicle.trim(),
      sourceName: sourceName.trim(),
      ...(sourceInvoiceNo.trim() ? { sourceInvoiceNo: sourceInvoiceNo.trim() } : {}),
      serialNo: serialNo.trim(),
      ...(chassisNo.trim() ? { chassisNo: chassisNo.trim() } : {}),
      valuationAmount: valuation.trim(),
      disposition,
      ...(disposition === 'RESALE' && model ? { vehicleItemId: model.id } : {}),
      parts:
        disposition === 'PARTS'
          ? parts.flatMap((part) =>
              part.item ? [{ itemId: part.item.id, qty: Number(part.qty) }] : [],
            )
          : [],
      reason: reason.trim(),
    };
    const parsed = RequestTradeInRequestSchema.safeParse(values);
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path.join('.') || 'form';
        if (!found[field]) found[field] = issue.message;
      }
      setErrors(found);
      return;
    }
    setErrors({});
    try {
      const made = await request.mutateAsync(values);
      onRequested(`Trade-in ${made.tradeInNo} is waiting for approval`);
    } catch (error) {
      const described = describeError(error);
      setProblem(described);
      setErrors(described.fields);
    }
  };

  const setPart = (key: number, change: Partial<PartDraft>) =>
    setParts((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)));

  return (
    <FormDialog
      open
      size="lg"
      title="New vehicle trade-in"
      description="Take in an old vehicle or product either as part payment on an invoice, or as a standalone cash purchase."
      onClose={onClose}
      onSubmit={submit}
      saving={request.isPending}
      savingLabel="Asking…"
      submitLabel="Ask for approval"
      error={problem ? <ProblemAlert problem={problem} /> : undefined}
    >
      <FormField label="Purchase type">
        {(props) => (
          <Select
            {...props}
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as 'PART_PAYMENT' | 'CASH_PURCHASE');
              setErrors({});
            }}
          >
            <option value="PART_PAYMENT">Part payment (credit against a new invoice)</option>
            <option value="CASH_PURCHASE">Cash purchase (buy old product outright — no new sale)</option>
          </Select>
        )}
      </FormField>

      {kind === 'CASH_PURCHASE' ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Seller name" error={errors['sellerName']}>
            {(props) => (
              <Input
                {...props}
                value={sellerName}
                onChange={(event) => setSellerName(event.target.value)}
                placeholder="Walk-in seller name"
              />
            )}
          </FormField>
          <FormField label="Seller phone (optional)" error={errors['sellerPhone']}>
            {(props) => (
              <Input
                {...props}
                value={sellerPhone}
                onChange={(event) => setSellerPhone(event.target.value)}
                placeholder="10-digit mobile"
              />
            )}
          </FormField>
          <FormField label="Preferred payout mode (optional)" error={errors['payoutModeCode']}>
            {(props) => (
              <Select
                {...props}
                value={payoutModeCode}
                onChange={(event) => setPayoutModeCode(event.target.value)}
              >
                <option value="">Choose later</option>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="CHEQUE">Cheque</option>
              </Select>
            )}
          </FormField>
        </div>
      ) : (
      <FormField
        label="Invoice to credit"
        error={errors['invoiceId']}
        hint="The issued invoice the value is set against. Type its number or the customer's name"
      >
        {(props) => (
          <>
            <Input
              {...props}
              autoComplete="off"
              value={invoiceText}
              onChange={(event) => setInvoiceText(event.target.value)}
            />
            {typed.length >= 2 && invoices.data ? (
              invoices.data.items.length > 0 ? (
                <Select
                  aria-label="Matching invoices"
                  value={invoiceId}
                  onChange={(event) => setInvoiceId(event.target.value)}
                >
                  <option value="">Choose an invoice</option>
                  {invoices.data.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.invoiceNo} · {item.customerName} · {item.total}
                    </option>
                  ))}
                </Select>
              ) : (
                <p className="text-sm text-muted-foreground">No issued invoice matches.</p>
              )
            ) : null}
          </>
        )}
      </FormField>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Vehicle" error={errors['vehicleDescription']} hint="Make, model and year">
          {(props) => (
            <Input
              {...props}
              value={vehicle}
              onChange={(event) => setVehicle(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Bought from" error={errors['sourceName']} hint="The company or dealer">
          {(props) => (
            <Input
              {...props}
              value={sourceName}
              onChange={(event) => setSourceName(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Their invoice number" error={errors['sourceInvoiceNo']}>
          {(props) => (
            <Input
              {...props}
              value={sourceInvoiceNo}
              onChange={(event) => setSourceInvoiceNo(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Serial number" error={errors['serialNo']}>
          {(props) => (
            <Input
              {...props}
              value={serialNo}
              onChange={(event) => setSerialNo(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Chassis number" error={errors['chassisNo']}>
          {(props) => (
            <Input
              {...props}
              value={chassisNo}
              onChange={(event) => setChassisNo(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="What it is worth" error={errors['valuationAmount']}>
          {(props) => (
            <Input
              {...props}
              inputMode="decimal"
              value={valuation}
              onChange={(event) => setValuation(event.target.value)}
            />
          )}
        </FormField>
      </div>

      <FormField label="What becomes of the vehicle" error={errors['disposition']}>
        {(props) => (
          <Select
            {...props}
            value={disposition}
            onChange={(event) => setDisposition(event.target.value as typeof disposition)}
          >
            {TRADE_IN_DISPOSITIONS.map((value) => (
              <option key={value} value={value}>
                {DISPOSITION_TEXT[value]}
              </option>
            ))}
          </Select>
        )}
      </FormField>

      {disposition === 'RESALE' ? (
        <ItemPicker
          label="Vehicle model in stock"
          value={model}
          onChange={setModel}
          error={errors['vehicleItemId']}
        />
      ) : null}

      {disposition === 'PARTS' ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Parts it is dismantled into. Each is added to available stock when approved.
          </p>
          {errors['parts'] ? (
            <p role="alert" className="text-sm text-destructive">
              {errors['parts']}
            </p>
          ) : null}
          {parts.map((part, index) => (
            <fieldset key={part.key} className="rounded-md border p-3">
              <legend className="px-1 text-sm font-medium">Part {index + 1}</legend>
              <div className="flex justify-between gap-x-5">
                <ItemPicker
                  label={`Part ${index + 1}`}
                  value={part.item}
                  onChange={(item) => setPart(part.key, { item })}
                  error={errors[`parts.${index}.itemId`]}
                />
                <FormField
                  label={`Quantity of part ${index + 1}`}
                  error={errors[`parts.${index}.qty`]}
                >
                  {(props) => (
                    <Input
                      {...props}
                      inputMode="numeric"
                      value={part.qty}
                      onChange={(event) => setPart(part.key, { qty: event.target.value })}
                    />
                  )}
                </FormField>
              </div>
              {parts.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setParts((rows) => rows.filter((row) => row.key !== part.key))}
                >
                  Remove part {index + 1}
                </Button>
              ) : null}
            </fieldset>
          ))}
          {parts.length < TRADE_IN_MAX_PARTS ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setParts((rows) => [...rows, { key: nextKey, item: null, qty: '1' }]);
                setNextKey((key) => key + 1);
              }}
            >
              Add a part
            </Button>
          ) : null}
        </div>
      ) : null}

      <FormField label="Reason" error={errors['reason']}>
        {(props) => (
          <Input {...props} value={reason} onChange={(event) => setReason(event.target.value)} />
        )}
      </FormField>
    </FormDialog>
  );
}
