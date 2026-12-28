import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { VehicleSale } from '@erp/contracts';
import { jsonResponse, makeSession, routeFetch, signedIn } from '@/test/fetch-mock';
import { renderApp } from '@/test/render-app';

const SAMPLE_VEHICLE: VehicleSale = {
  id: 'v-1',
  branchId: 'b-1',
  branchCode: 'HQ',
  invoiceId: 'inv-1',
  invoiceNo: 'HQ/GI/26-27/00042',
  issuedOn: '2026-12-20',
  customerId: 'c-1',
  customerName: 'Subhajit Maity',
  customerPhone: '9832000011',
  customerAddress: 'Moyna, WB',
  itemId: 'it-1',
  itemCode: 'TOTO-X1',
  modelName: 'Moyna TOTO X1',
  serialUnitId: 'su-1',
  serialNo: 'SN-1001',
  chassisNo: 'CH-WB-998811',
  motorNo: 'MT-445566',
  invoiceTotal: '158000.00',
  paidAmount: '100000.00',
  dueAmount: '58000.00',
  insuranceRequired: true,
  insuranceStatus: 'PENDING',
  insuranceProvider: null,
  insurancePolicyNo: null,
  insuranceAmount: '4500.00',
  insuranceDoneOn: null,
  registrationRequired: true,
  registrationStatus: 'PENDING',
  registrationNo: null,
  registrationAmount: '6000.00',
  registrationAppliedOn: null,
  registrationDoneOn: null,
  rtoOffice: null,
  financeType: 'FINANCE',
  financierName: 'Bajaj Finance',
  loanAccountNo: 'LN-889900',
  financeAmount: '100000.00',
  downPaymentAmount: '58000.00',
  emiAmount: '5200.00',
  emiTenureMonths: 24,
  financeDisbursed: false,
  financeDisbursedOn: null,
  deliveryStatus: 'PENDING',
  deliveredOn: null,
  deliveredByName: null,
  deliveryDuesOverride: false,
  deliveryOverrideReason: null,
  deliveryOverrideByName: null,
  notes: null,
  rowVersion: 1,
  createdAt: '2026-12-20T10:00:00.000Z',
};

describe('Vehicles tracking page', () => {
  it('shows insurance guard and blocks non-Super-Admin delivery when dues remain', async () => {
    routeFetch({
      ...signedIn(
        makeSession({
          permissions: ['invoices.view', 'invoices.create'],
          isSuperAdmin: false,
        }),
      ),
      'GET /api/vehicles?*': () =>
        jsonResponse({
          items: [SAMPLE_VEHICLE],
          page: 1,
          pageSize: 15,
          total: 1,
          totalPages: 1,
        }),
      'GET /api/vehicles/v-1': () => jsonResponse(SAMPLE_VEHICLE),
    });

    renderApp('/vehicles');
    expect(await screen.findByText(/Subhajit Maity/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Manage' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(
        /Insurance must be marked Done before applying for or completing RTO registration/,
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Pending dealership due: ₹58000.00/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Mark vehicle delivered' })).toBeDisabled();
  });

  it('allows Super Admin to override pending dues with a reason on delivery', async () => {
    const state = routeFetch({
      ...signedIn(
        makeSession({
          permissions: ['invoices.view', 'invoices.create'],
          isSuperAdmin: true,
        }),
      ),
      'GET /api/vehicles?*': () =>
        jsonResponse({
          items: [SAMPLE_VEHICLE],
          page: 1,
          pageSize: 15,
          total: 1,
          totalPages: 1,
        }),
      'GET /api/vehicles/v-1': () => jsonResponse(SAMPLE_VEHICLE),
      'POST /api/vehicles/v-1/deliver': () =>
        jsonResponse({
          ...SAMPLE_VEHICLE,
          deliveryStatus: 'DELIVERED',
          deliveredOn: '2026-12-28',
          deliveryDuesOverride: true,
          deliveryOverrideReason: 'Owner approved short credit',
          rowVersion: 2,
        }),
    });

    renderApp('/vehicles');
    await userEvent.click(await screen.findByRole('button', { name: 'Manage' }));
    const dialog = await screen.findByRole('dialog');

    const overrideCheckbox = await within(dialog).findByLabelText(/Super Admin override/i);
    await userEvent.click(overrideCheckbox);
    await userEvent.type(
      within(dialog).getByLabelText('Override reason'),
      'Owner approved short credit',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark vehicle delivered' }));

    expect(state.calls.some((c) => c.key === 'POST /api/vehicles/v-1/deliver')).toBe(true);
  });
});
