import { useEffect, useState } from 'react';
import {
  VEHICLE_FINANCE_TYPES,
  VEHICLE_INSURANCE_STATUSES,
  VEHICLE_REGISTRATION_STATUSES,
} from '@erp/contracts';
import type {
  VehicleFinanceType,
  VehicleInsuranceStatus,
  VehicleRegistrationStatus,
  VehicleSale,
} from '@erp/contracts';
import { Alert } from '@/components/alert';
import { FormField, Input } from '@/components/form-field';
import { Select } from '@/components/select-field';
import { StatusBadge } from '@/components/status-badge';
import { toast } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/features/auth/auth-provider';
import { describeError } from '../purchasing/purchasing-shared';
import type { Problem } from '../purchasing/purchasing-shared';
import { downloadRegistrationPdf } from './vehicles-api';
import { useVehicle, useVehicleMutations } from './use-vehicles';

interface VehicleDetailDialogProps {
  vehicleId: string;
  onClose: () => void;
}

const INS_LABEL: Record<VehicleInsuranceStatus, string> = {
  PENDING: 'Pending',
  DONE: 'Done',
  NOT_APPLICABLE: 'Not applicable',
};

const REG_LABEL: Record<VehicleRegistrationStatus, string> = {
  PENDING: 'Pending',
  APPLIED: 'Applied',
  DONE: 'Done',
  NOT_APPLICABLE: 'Not applicable',
};

function VehicleDetailContent({
  vehicle,
  onClose,
}: {
  vehicle: VehicleSale;
  onClose: () => void;
}) {
  const { can, user } = useAuth();
  const canEdit = can('invoices.create');
  const isSuperAdmin = user?.isSuperAdmin ?? false;
  const { updateInsurance, updateRegistration, updateFinance, deliver } = useVehicleMutations();
  const [problem, setProblem] = useState<Problem | null>(null);

  // Insurance state
  const [insStatus, setInsStatus] = useState<VehicleInsuranceStatus>(vehicle.insuranceStatus);
  const [insProvider, setInsProvider] = useState(vehicle.insuranceProvider ?? '');
  const [insPolicyNo, setInsPolicyNo] = useState(vehicle.insurancePolicyNo ?? '');
  const [insAmount, setInsAmount] = useState(vehicle.insuranceAmount);
  const [insDoneOn, setInsDoneOn] = useState(vehicle.insuranceDoneOn ?? '');
  const [chassisNo, setChassisNo] = useState(vehicle.chassisNo ?? '');
  const [motorNo, setMotorNo] = useState(vehicle.motorNo ?? '');

  // Registration state
  const [regStatus, setRegStatus] = useState<VehicleRegistrationStatus>(vehicle.registrationStatus);
  const [regNo, setRegNo] = useState(vehicle.registrationNo ?? '');
  const [regAmount, setRegAmount] = useState(vehicle.registrationAmount);
  const [regAppliedOn, setRegAppliedOn] = useState(vehicle.registrationAppliedOn ?? '');
  const [regDoneOn, setRegDoneOn] = useState(vehicle.registrationDoneOn ?? '');
  const [rtoOffice, setRtoOffice] = useState(vehicle.rtoOffice ?? '');

  // External Finance state
  const [finType, setFinType] = useState<VehicleFinanceType>(vehicle.financeType);
  const [financier, setFinancier] = useState(vehicle.financierName ?? '');
  const [loanAcc, setLoanAcc] = useState(vehicle.loanAccountNo ?? '');
  const [finAmt, setFinAmt] = useState(vehicle.financeAmount);
  const [downAmt, setDownAmt] = useState(vehicle.downPaymentAmount);
  const [emiAmt, setEmiAmt] = useState(vehicle.emiAmount);
  const [emiTenure, setEmiTenure] = useState(
    vehicle.emiTenureMonths ? String(vehicle.emiTenureMonths) : '',
  );
  const [disbursed, setDisbursed] = useState(vehicle.financeDisbursed);
  const [disbursedOn, setDisbursedOn] = useState(vehicle.financeDisbursedOn ?? '');

  // Delivery state
  const [deliveredOn, setDeliveredOn] = useState(vehicle.deliveredOn ?? '');
  const [overrideDues, setOverrideDues] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState(vehicle.notes ?? '');

  useEffect(() => {
    setInsStatus(vehicle.insuranceStatus);
    setInsProvider(vehicle.insuranceProvider ?? '');
    setInsPolicyNo(vehicle.insurancePolicyNo ?? '');
    setInsAmount(vehicle.insuranceAmount);
    setInsDoneOn(vehicle.insuranceDoneOn ?? '');
    setChassisNo(vehicle.chassisNo ?? '');
    setMotorNo(vehicle.motorNo ?? '');
    setRegStatus(vehicle.registrationStatus);
    setRegNo(vehicle.registrationNo ?? '');
    setRegAmount(vehicle.registrationAmount);
    setRegAppliedOn(vehicle.registrationAppliedOn ?? '');
    setRegDoneOn(vehicle.registrationDoneOn ?? '');
    setRtoOffice(vehicle.rtoOffice ?? '');
    setFinType(vehicle.financeType);
    setFinancier(vehicle.financierName ?? '');
    setLoanAcc(vehicle.loanAccountNo ?? '');
    setFinAmt(vehicle.financeAmount);
    setDownAmt(vehicle.downPaymentAmount);
    setEmiAmt(vehicle.emiAmount);
    setEmiTenure(vehicle.emiTenureMonths ? String(vehicle.emiTenureMonths) : '');
    setDisbursed(vehicle.financeDisbursed);
    setDisbursedOn(vehicle.financeDisbursedOn ?? '');
    setDeliveryNotes(vehicle.notes ?? '');
  }, [vehicle]);

  const busy =
    updateInsurance.isPending ||
    updateRegistration.isPending ||
    updateFinance.isPending ||
    deliver.isPending;

  const insuranceBlocksRegistration =
    vehicle.insuranceRequired && vehicle.insuranceStatus !== 'DONE';
  const hasDue = Number(vehicle.dueAmount) > 0;

  const run = async (action: () => Promise<void>, successMessage?: string) => {
    setProblem(null);
    try {
      await action();
      if (successMessage) toast.success(successMessage);
    } catch (error) {
      setProblem(describeError(error));
    }
  };

  const downloadPdf = () =>
    run(async () => {
      const blob = await downloadRegistrationPdf(vehicle.id);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `vehicle-registration-${(vehicle.registrationNo ?? vehicle.invoiceNo ?? vehicle.id).replace(/[^A-Za-z0-9_-]/g, '-')}.pdf`;
      link.click();
    });

  return (
    <>
      {problem ? (
        <div className="mt-3">
          <Alert tone="error">
            <p>{problem.message}</p>
            {problem.reasons.length > 0 ? (
              <ul className="mt-1 list-disc pl-5">
                {problem.reasons.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </Alert>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 rounded-lg border bg-muted/20 p-3 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-muted-foreground">Customer</p>
          <p className="font-medium">{vehicle.customerName}</p>
          {vehicle.customerPhone ? (
            <p className="text-xs text-muted-foreground">{vehicle.customerPhone}</p>
          ) : null}
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Invoice &amp; Vehicle</p>
          <p className="font-medium">
            {vehicle.invoiceNo ?? 'Draft'} · {vehicle.modelName ?? 'Vehicle'}
          </p>
          <p className="text-xs text-muted-foreground">
            Chassis: {vehicle.chassisNo ?? '—'} · Motor: {vehicle.motorNo ?? '—'}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Dealership Payment Status</p>
          <p className="tabular font-medium">
            Paid: ₹{vehicle.paidAmount} / ₹{vehicle.invoiceTotal}
          </p>
          <p
            className={`tabular text-xs font-medium ${
              hasDue ? 'text-destructive' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            Dealership due: ₹{vehicle.dueAmount}
          </p>
        </div>
      </div>

      {/* 1. Insurance Section */}
      <section aria-label="Insurance details" className="mt-4 rounded-lg border p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">1. Insurance &amp; Vehicle IDs</h3>
          <StatusBadge
            status={vehicle.insuranceStatus === 'DONE' ? 'ACTIVE' : 'PENDING'}
            label={INS_LABEL[vehicle.insuranceStatus]}
          />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <FormField label="Insurance status">
            {(props) => (
              <Select
                {...props}
                disabled={!canEdit || busy}
                value={insStatus}
                onChange={(e) => setInsStatus(e.target.value as VehicleInsuranceStatus)}
              >
                {VEHICLE_INSURANCE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {INS_LABEL[st]}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label="Insurer / Provider">
            {(props) => (
              <Input
                {...props}
                disabled={!canEdit || busy}
                value={insProvider}
                onChange={(e) => setInsProvider(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Policy number">
            {(props) => (
              <Input
                {...props}
                disabled={!canEdit || busy}
                value={insPolicyNo}
                onChange={(e) => setInsPolicyNo(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Insurance amount">
            {(props) => (
              <Input
                {...props}
                disabled={!canEdit || busy}
                inputMode="decimal"
                value={insAmount}
                onChange={(e) => setInsAmount(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Insurance completed on">
            {(props) => (
              <Input
                {...props}
                type="date"
                disabled={!canEdit || busy}
                value={insDoneOn}
                onChange={(e) => setInsDoneOn(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Chassis number">
            {(props) => (
              <Input
                {...props}
                disabled={!canEdit || busy}
                value={chassisNo}
                onChange={(e) => setChassisNo(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Motor number">
            {(props) => (
              <Input
                {...props}
                disabled={!canEdit || busy}
                value={motorNo}
                onChange={(e) => setMotorNo(e.target.value)}
              />
            )}
          </FormField>
        </div>
        {canEdit ? (
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await updateInsurance.mutateAsync({
                    id: vehicle.id,
                    values: {
                      insuranceStatus: insStatus,
                      insuranceProvider: insProvider.trim() || null,
                      insurancePolicyNo: insPolicyNo.trim() || null,
                      insuranceAmount: insAmount.trim() || '0.00',
                      insuranceDoneOn: insDoneOn || null,
                      chassisNo: chassisNo.trim() || null,
                      motorNo: motorNo.trim() || null,
                      rowVersion: vehicle.rowVersion,
                    },
                  });
                }, 'Insurance details saved')
              }
            >
              Save insurance
            </Button>
          </div>
        ) : null}
      </section>

      {/* 2. RTO Registration Section */}
      <section aria-label="RTO registration" className="mt-4 rounded-lg border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">2. RTO Registration</h3>
          <div className="flex items-center gap-2">
            <StatusBadge
              status={vehicle.registrationStatus === 'DONE' ? 'ACTIVE' : 'PENDING'}
              label={REG_LABEL[vehicle.registrationStatus]}
            />
            <Button type="button" size="sm" variant="secondary" onClick={() => void downloadPdf()}>
              Download Registration PDF
            </Button>
          </div>
        </div>
        {insuranceBlocksRegistration ? (
          <div className="mt-2">
            <Alert tone="warning">
              Insurance must be marked Done before applying for or completing RTO registration.
            </Alert>
          </div>
        ) : null}
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <FormField label="Registration status">
            {(props) => (
              <Select
                {...props}
                disabled={!canEdit || busy}
                value={regStatus}
                onChange={(e) => setRegStatus(e.target.value as VehicleRegistrationStatus)}
              >
                {VEHICLE_REGISTRATION_STATUSES.map((st) => (
                  <option
                    key={st}
                    value={st}
                    disabled={
                      insuranceBlocksRegistration && (st === 'APPLIED' || st === 'DONE')
                    }
                  >
                    {REG_LABEL[st]}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label="Registration number">
            {(props) => (
              <Input
                {...props}
                disabled={!canEdit || busy}
                placeholder="e.g. WB-30-E-4421"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="RTO office">
            {(props) => (
              <Input
                {...props}
                disabled={!canEdit || busy}
                placeholder="e.g. Tamluk RTO"
                value={rtoOffice}
                onChange={(e) => setRtoOffice(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Registration fee">
            {(props) => (
              <Input
                {...props}
                disabled={!canEdit || busy}
                inputMode="decimal"
                value={regAmount}
                onChange={(e) => setRegAmount(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Applied on">
            {(props) => (
              <Input
                {...props}
                type="date"
                disabled={!canEdit || busy}
                value={regAppliedOn}
                onChange={(e) => setRegAppliedOn(e.target.value)}
              />
            )}
          </FormField>
          <FormField label="Completed on">
            {(props) => (
              <Input
                {...props}
                type="date"
                disabled={!canEdit || busy}
                value={regDoneOn}
                onChange={(e) => setRegDoneOn(e.target.value)}
              />
            )}
          </FormField>
        </div>
        {canEdit ? (
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await updateRegistration.mutateAsync({
                    id: vehicle.id,
                    values: {
                      registrationStatus: regStatus,
                      registrationNo: regNo.trim() || null,
                      registrationAmount: regAmount.trim() || '0.00',
                      registrationAppliedOn: regAppliedOn || null,
                      registrationDoneOn: regDoneOn || null,
                      rtoOffice: rtoOffice.trim() || null,
                      rowVersion: vehicle.rowVersion,
                    },
                  });
                }, 'Registration details saved')
              }
            >
              Save registration
            </Button>
          </div>
        ) : null}
      </section>

      {/* 3. External Finance / EMI */}
      <section aria-label="External finance" className="mt-4 rounded-lg border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">3. External Finance / EMI</h3>
          <span className="text-xs text-muted-foreground">
            Tracked separately from dealership dues
          </span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <FormField label="Purchase mode">
            {(props) => (
              <Select
                {...props}
                disabled={!canEdit || busy}
                value={finType}
                onChange={(e) => setFinType(e.target.value as VehicleFinanceType)}
              >
                {VEHICLE_FINANCE_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft === 'FINANCE' ? 'External Finance / EMI' : 'Cash / Self-funded'}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {finType === 'FINANCE' ? (
            <>
              <FormField label="Financier name">
                {(props) => (
                  <Input
                    {...props}
                    disabled={!canEdit || busy}
                    value={financier}
                    onChange={(e) => setFinancier(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Loan account no">
                {(props) => (
                  <Input
                    {...props}
                    disabled={!canEdit || busy}
                    value={loanAcc}
                    onChange={(e) => setLoanAcc(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Finance amount">
                {(props) => (
                  <Input
                    {...props}
                    disabled={!canEdit || busy}
                    inputMode="decimal"
                    value={finAmt}
                    onChange={(e) => setFinAmt(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Down payment">
                {(props) => (
                  <Input
                    {...props}
                    disabled={!canEdit || busy}
                    inputMode="decimal"
                    value={downAmt}
                    onChange={(e) => setDownAmt(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Monthly EMI">
                {(props) => (
                  <Input
                    {...props}
                    disabled={!canEdit || busy}
                    inputMode="decimal"
                    value={emiAmt}
                    onChange={(e) => setEmiAmt(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Tenure (months)">
                {(props) => (
                  <Input
                    {...props}
                    type="number"
                    min={1}
                    max={120}
                    disabled={!canEdit || busy}
                    value={emiTenure}
                    onChange={(e) => setEmiTenure(e.target.value)}
                  />
                )}
              </FormField>
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input
                  type="checkbox"
                  disabled={!canEdit || busy}
                  checked={disbursed}
                  onChange={(e) => setDisbursed(e.target.checked)}
                />
                Loan disbursed
              </label>
              <FormField label="Disbursed on">
                {(props) => (
                  <Input
                    {...props}
                    type="date"
                    disabled={!canEdit || busy || !disbursed}
                    value={disbursedOn}
                    onChange={(e) => setDisbursedOn(e.target.value)}
                  />
                )}
              </FormField>
            </>
          ) : null}
        </div>
        {canEdit ? (
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await updateFinance.mutateAsync({
                    id: vehicle.id,
                    values: {
                      financeType: finType,
                      financierName: finType === 'FINANCE' ? financier.trim() || null : null,
                      loanAccountNo: finType === 'FINANCE' ? loanAcc.trim() || null : null,
                      financeAmount: finType === 'FINANCE' ? finAmt.trim() || '0.00' : '0.00',
                      downPaymentAmount: finType === 'FINANCE' ? downAmt.trim() || '0.00' : '0.00',
                      emiAmount: finType === 'FINANCE' ? emiAmt.trim() || '0.00' : '0.00',
                      emiTenureMonths:
                        finType === 'FINANCE' && emiTenure.trim() ? Number(emiTenure) : null,
                      financeDisbursed: finType === 'FINANCE' ? disbursed : false,
                      financeDisbursedOn:
                        finType === 'FINANCE' && disbursed ? disbursedOn || null : null,
                      rowVersion: vehicle.rowVersion,
                    },
                  });
                }, 'Finance details saved')
              }
            >
              Save finance
            </Button>
          </div>
        ) : null}
      </section>

      {/* 4. Vehicle Delivery & Dues Override */}
      <section aria-label="Vehicle delivery" className="mt-4 rounded-lg border p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">4. Vehicle Delivery</h3>
          <StatusBadge
            status={vehicle.deliveryStatus === 'DELIVERED' ? 'ACTIVE' : 'PENDING'}
            label={vehicle.deliveryStatus === 'DELIVERED' ? 'Delivered' : 'Pending delivery'}
          />
        </div>

        {vehicle.deliveryStatus === 'DELIVERED' ? (
          <div className="mt-2 space-y-1 text-sm">
            <p>
              Delivered on <strong>{vehicle.deliveredOn ?? '—'}</strong>
              {vehicle.deliveredByName ? ` by ${vehicle.deliveredByName}` : ''}.
            </p>
            {vehicle.deliveryDuesOverride ? (
              <Alert tone="warning">
                Delivered with Super Admin dues override
                {vehicle.deliveryOverrideByName ? ` (${vehicle.deliveryOverrideByName})` : ''}:{' '}
                {vehicle.deliveryOverrideReason}
              </Alert>
            ) : null}
            {vehicle.notes ? (
              <p className="text-xs text-muted-foreground">Notes: {vehicle.notes}</p>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {hasDue ? (
              <Alert tone="warning">
                <p className="font-medium">
                  Pending dealership due: ₹{vehicle.dueAmount}
                </p>
                <p className="mt-1 text-xs">
                  {isSuperAdmin
                    ? 'Collect the remaining dues first, or use the Super Admin override below with a recorded reason.'
                    : 'Delivery is blocked while dealership dues remain. Collect payment or ask a Super Admin to override delivery.'}
                </p>
              </Alert>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Delivery date">
                {(props) => (
                  <Input
                    {...props}
                    type="date"
                    disabled={!canEdit || busy}
                    value={deliveredOn}
                    onChange={(e) => setDeliveredOn(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Delivery notes">
                {(props) => (
                  <Input
                    {...props}
                    disabled={!canEdit || busy}
                    placeholder="Optional handover notes"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                  />
                )}
              </FormField>
            </div>

            {hasDue && isSuperAdmin ? (
              <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50/50 p-3 dark:border-amber-800 dark:bg-amber-950/20">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={overrideDues}
                    onChange={(e) => setOverrideDues(e.target.checked)}
                  />
                  Super Admin override: deliver with ₹{vehicle.dueAmount} due remaining
                </label>
                {overrideDues ? (
                  <FormField
                    label="Override reason"
                    hint="Recorded permanently in the audit log (minimum 5 characters)"
                  >
                    {(props) => (
                      <Input
                        {...props}
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                      />
                    )}
                  </FormField>
                ) : null}
              </div>
            ) : null}

            {canEdit ? (
              <div className="flex justify-end">
                <Button
                  type="button"
                  disabled={busy || (hasDue && (!isSuperAdmin || !overrideDues))}
                  onClick={() =>
                    void run(async () => {
                      await deliver.mutateAsync({
                        id: vehicle.id,
                        values: {
                          ...(deliveredOn ? { deliveredOn } : {}),
                          overrideDues: hasDue && isSuperAdmin && overrideDues,
                          overrideReason:
                            hasDue && isSuperAdmin && overrideDues
                              ? overrideReason.trim() || null
                              : null,
                          notes: deliveryNotes.trim() || null,
                          rowVersion: vehicle.rowVersion,
                        },
                      });
                    }, 'Vehicle marked as delivered')
                  }
                >
                  {deliver.isPending ? 'Marking delivered…' : 'Mark vehicle delivered'}
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <div className="mt-5 flex justify-end">
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
          Close
        </Button>
      </div>
    </>
  );
}

export function VehicleDetailDialog({ vehicleId, onClose }: VehicleDetailDialogProps) {
  const query = useVehicle(vehicleId);
  const vehicle = query.data;

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent size="xl" className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>
          {vehicle
            ? `${vehicle.modelName ?? 'Vehicle'} · ${vehicle.invoiceNo ?? 'Invoice'}`
            : 'Vehicle details'}
        </DialogTitle>
        <DialogDescription>
          Track insurance, RTO registration, external finance/EMI, and vehicle delivery.
        </DialogDescription>
        {query.isPending ? (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            Loading vehicle record…
          </p>
        ) : query.isError || !vehicle ? (
          <div role="alert" className="mt-4 flex items-center gap-3 text-destructive">
            <p>Could not load the vehicle record.</p>
            <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <VehicleDetailContent vehicle={vehicle} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}
