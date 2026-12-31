//apps/web/src/features/trade-ins/trade-ins.test.tsx
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { TradeIn, TradeInSummary } from '@erp/contracts';
import { jsonResponse, routeFetch } from '@/test/fetch-mock';
import type { RouteHandler } from '@/test/fetch-mock';
import { renderApp } from '@/test/render-app';
import { ISSUED, MANAGER, billingHandlers, pageOf } from '../billing/test-data';

const TRADE_ID = '2b6f6a8e-5a56-4a1c-9b1e-0f1d2c3b4a59';
const REQUESTER = [...MANAGER, 'exchanges.request'];
const APPROVER = [...MANAGER, 'exchanges.request', 'exchanges.approve'];
const VIEWER = ['invoices.view'];
const delivery = ISSUED({ id: '6b6f6a8e-5a56-4a1c-9b1e-0f1d2c3b4a59' });

const trade = (over: Partial<TradeIn> = {}): TradeIn => ({
  id: TRADE_ID,
  tradeInNo: 'HQTIN/2627/00001',
  status: 'PENDING',
  branchId: delivery.branchId,
  branchCode: 'HQ',
  kind: 'PART_PAYMENT',
  customerId: delivery.customerId,
  customerName: delivery.customerName,
  invoiceId: delivery.id,
  invoiceNo: delivery.invoiceNo,
  vehicleDescription: 'Hero Electric Optima, 2023',
  sourceName: 'Rao Auto Sales',
  sourceInvoiceNo: 'RAO/118',
  serialNo: 'OUT-0001',
  chassisNo: null,
  vehicleItemId: null,
  vehicleItemName: null,
  valuationAmount: '20000.00',
  disposition: 'SCRAP',
  reason: 'Part payment',
  decisionNote: null,
  decidedAt: null,
  decidedByName: null,
  createdByName: 'Asha Rao',
  createdAt: '2026-10-10T05:00:00.000Z',
  rowVersion: 2,
  parts: [],
  serialUnit: null,
  tradeInPayment: null,
  ...over,
});
const summaryOf = (t: TradeIn): TradeInSummary => ({
  id: t.id,
  tradeInNo: t.tradeInNo,
  status: t.status,
  branchId: t.branchId,
  branchCode: t.branchCode,
  kind: t.kind,
  customerId: t.customerId,
  customerName: t.customerName,
  invoiceId: t.invoiceId,
  invoiceNo: t.invoiceNo,
  vehicleDescription: t.vehicleDescription,
  sourceName: t.sourceName,
  serialNo: t.serialNo,
  valuationAmount: t.valuationAmount,
  disposition: t.disposition,
  createdAt: t.createdAt,
});

const handlers = (
  permissions: string[] = APPROVER,
  current: TradeIn = trade(),
  extra: Record<string, RouteHandler> = {},
): Record<string, RouteHandler> => ({
  ...billingHandlers(permissions, [delivery]),
  'GET /api/trade-ins?*': () => jsonResponse(pageOf([summaryOf(current)])),
  [`GET /api/trade-ins/${current.id}`]: () => jsonResponse(current),
  ...extra,
});
const open = (h: Record<string, RouteHandler> = handlers()) => {
  const state = routeFetch(h);
  const view = renderApp('/trade-ins');
  return { ...state, ...view };
};
const sent = (calls: { key: string; body: unknown }[], key: string) =>
  calls.filter((c) => c.key === key);
const openTrade = async () => {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Open trade-in HQTIN/2627/00001' }),
  );
  return screen.findByRole('dialog');
};

describe('the trade-in list', () => {
  it('shows each trade-in with its vehicle, where it came from, its worth and its status', async () => {
    open();
    const row = within(await screen.findByRole('table', { name: 'Trade-ins' })).getAllByRole(
      'row',
    )[1] as HTMLElement;
    expect(row).toHaveTextContent('HQTIN/2627/00001');
    expect(row).toHaveTextContent('Scrap');
    expect(row).toHaveTextContent('Hero Electric Optima, 2023');
    expect(row).toHaveTextContent('OUT-0001 · from Rao Auto Sales');
    expect(row).toHaveTextContent('20000.00');
    expect(row).toHaveTextContent('Waiting for approval');
  });

  it('asks the server for the search, status and outcome the user chose', async () => {
    const { calls } = open();
    await screen.findByRole('table', { name: 'Trade-ins' });
    await userEvent.type(screen.getByLabelText('Search trade-ins'), 'Rao');
    await userEvent.selectOptions(screen.getByLabelText('Trade-in status'), 'APPROVED');
    await userEvent.selectOptions(screen.getByLabelText('What becomes of it'), 'PARTS');
    await waitFor(() => {
      const last = calls.filter((c) => c.key.startsWith('GET /api/trade-ins?')).at(-1)?.key ?? '';
      expect(last).toContain('search=Rao');
      expect(last).toContain('status=APPROVED');
      expect(last).toContain('disposition=PARTS');
    });
  });

  it('hides New trade-in from someone who may not ask for one', async () => {
    open(handlers(VIEWER));
    await screen.findByRole('table', { name: 'Trade-ins' });
    expect(screen.queryByRole('button', { name: 'New trade-in' })).not.toBeInTheDocument();
  });
});

describe('asking for a trade-in', () => {
  const start = async (h = handlers(REQUESTER)) => {
    const state = open(h);
    await userEvent.click(await screen.findByRole('button', { name: 'New trade-in' }));
    return { ...state, dialog: await screen.findByRole('dialog') };
  };

  it('names what is missing and sends nothing', async () => {
    const { dialog, calls } = await start();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ask for approval' }));
    expect((await within(dialog).findAllByText(/./)).length).toBeGreaterThan(0);
    expect(
      within(dialog).getAllByText(/Choose|Enter|Say|Give|Use|required/i).length,
    ).toBeGreaterThan(0);
    expect(sent(calls, 'POST /api/trade-ins')).toHaveLength(0);
  });

  it('asks for the vehicle model when it is kept for resale, and for parts when it is dismantled', async () => {
    const { dialog } = await start();
    expect(within(dialog).getByLabelText('Vehicle model in stock')).toBeInTheDocument();
    await userEvent.selectOptions(
      within(dialog).getByLabelText('What becomes of the vehicle'),
      'PARTS',
    );
    expect(within(dialog).queryByLabelText('Vehicle model in stock')).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Part 1')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add a part' }));
    expect(within(dialog).getByLabelText('Part 2')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove part 2' }));
    expect(within(dialog).queryByLabelText('Part 2')).not.toBeInTheDocument();
    await userEvent.selectOptions(
      within(dialog).getByLabelText('What becomes of the vehicle'),
      'SCRAP',
    );
    expect(within(dialog).queryByLabelText('Part 1')).not.toBeInTheDocument();
  });

  it('sends a scrapped trade-in with where it came from and what it is worth', async () => {
    const { dialog, calls } = await start(
      handlers(REQUESTER, trade(), {
        'POST /api/trade-ins': () => jsonResponse(trade(), 201),
      }),
    );
    await userEvent.type(within(dialog).getByLabelText('Invoice to credit'), 'HQ');
    await userEvent.selectOptions(
      await within(dialog).findByLabelText('Matching invoices'),
      delivery.id,
    );
    await userEvent.type(within(dialog).getByLabelText('Vehicle'), 'Hero Electric Optima, 2023');
    await userEvent.type(within(dialog).getByLabelText('Bought from'), 'Rao Auto Sales');
    await userEvent.type(within(dialog).getByLabelText('Serial number'), 'OUT-0001');
    await userEvent.type(within(dialog).getByLabelText('What it is worth'), ' 20000 ');
    await userEvent.selectOptions(
      within(dialog).getByLabelText('What becomes of the vehicle'),
      'SCRAP',
    );
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Part payment');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ask for approval' }));
    expect(
      await screen.findByText('Trade-in HQTIN/2627/00001 is waiting for approval'),
    ).toBeInTheDocument();
    const body = sent(calls, 'POST /api/trade-ins')[0]?.body as Record<string, unknown>;
    expect(body).toMatchObject({
      invoiceId: delivery.id,
      vehicleDescription: 'Hero Electric Optima, 2023',
      sourceName: 'Rao Auto Sales',
      serialNo: 'OUT-0001',
      disposition: 'SCRAP',
      parts: [],
      reason: 'Part payment',
    });
    expect(String(body['valuationAmount'])).toMatch(/^20000(\.00)?$/);
  });
});

describe('deciding a trade-in', () => {
  it('shows the vehicle, the source and who asked, and approves with the version it saw', async () => {
    const { calls } = open(
      handlers(APPROVER, trade(), {
        [`POST /api/trade-ins/${TRADE_ID}/approve`]: () =>
          jsonResponse(trade({ status: 'APPROVED' })),
      }),
    );
    const dialog = await openTrade();
    expect(dialog).toHaveTextContent('Rao Auto Sales (RAO/118)');
    expect(dialog).toHaveTextContent('Asha Rao');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Trade-in HQTIN/2627/00001 approved')).toBeInTheDocument();
    expect(sent(calls, `POST /api/trade-ins/${TRADE_ID}/approve`)[0]?.body).toEqual({
      rowVersion: 2,
    });
  });

  it('shows the Super Admin message when the value is above the limit', async () => {
    open(
      handlers(APPROVER, trade(), {
        [`POST /api/trade-ins/${TRADE_ID}/approve`]: () =>
          jsonResponse(
            {
              code: 'FORBIDDEN',
              message:
                'A trade-in valued above 30000 needs a Super Admin to approve it. This one is valued at 55000.00',
              details: [],
              requestId: 'r',
            },
            403,
          ),
      }),
    );
    const dialog = await openTrade();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(
      await within(dialog).findByText(/needs a Super Admin to approve it/),
    ).toBeInTheDocument();
  });

  it('needs a note to reject, then sends it', async () => {
    const { calls } = open(
      handlers(APPROVER, trade(), {
        [`POST /api/trade-ins/${TRADE_ID}/reject`]: () =>
          jsonResponse(trade({ status: 'REJECTED' })),
      }),
    );
    const dialog = await openTrade();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(
      await within(dialog).findByText('Give a reason of at least 3 characters'),
    ).toBeInTheDocument();
    expect(sent(calls, `POST /api/trade-ins/${TRADE_ID}/reject`)).toHaveLength(0);
    await userEvent.type(within(dialog).getByLabelText('Note'), 'Papers unclear');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(await screen.findByText('Trade-in HQTIN/2627/00001 rejected')).toBeInTheDocument();
    expect(sent(calls, `POST /api/trade-ins/${TRADE_ID}/reject`)[0]?.body).toEqual({
      rowVersion: 2,
      note: 'Papers unclear',
    });
  });

  it('shows what an approved trade-in did: the unit in stock, the parts and the receipt', async () => {
    open(
      handlers(
        APPROVER,
        trade({
          status: 'APPROVED',
          disposition: 'RESALE',
          decidedAt: '2026-10-11T05:00:00.000Z',
          decidedByName: 'Meera Nair',
          serialUnit: { id: 'u1', serialNo: 'OUT-0001', state: 'RETURNED' },
          tradeInPayment: {
            id: 'p1',
            receiptNo: 'HQRC/2627/00009',
            amount: '20000.00',
            appliedToInvoice: '20000.00',
          },
        }),
      ),
    );
    const dialog = await openTrade();
    expect(dialog).toHaveTextContent('In stock as OUT-0001, now returned');
    expect(dialog).toHaveTextContent('Receipt HQRC/2627/00009');
    expect(within(dialog).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('lists the parts of a dismantled vehicle', async () => {
    open(
      handlers(
        VIEWER,
        trade({
          disposition: 'PARTS',
          parts: [{ itemId: 'i1', itemCode: 'MTR-1', itemName: 'Hub motor', qty: 1 }],
        }),
      ),
    );
    const dialog = await openTrade();
    expect(dialog).toHaveTextContent('MTR-1 · Hub motor × 1');
    expect(within(dialog).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });
});
