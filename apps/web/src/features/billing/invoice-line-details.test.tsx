//apps/web/src/features/billing/invoice-line-details.test.tsx
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Invoice } from '@erp/contracts';
import { jsonResponse, routeFetch } from '@/test/fetch-mock';
import type { RouteHandler } from '@/test/fetch-mock';
import { renderApp } from '@/test/render-app';
import { MANAGER, billingHandlers, makeInvoice } from './test-data';

const RATES = [
  { rate: '0.00', label: '0%' },
  { rate: '5.00', label: '5%' },
  { rate: '18.00', label: '18%' },
];

const open = (invoice: Invoice, extra: Record<string, RouteHandler> = {}) => {
  const state = routeFetch({
    ...billingHandlers(MANAGER, [invoice]),
    'GET /api/reference/gst-rates': () => jsonResponse(RATES),
    'PATCH /api/invoices/inv-1': () => jsonResponse(invoice),
    ...extra,
  });
  renderApp('/sales');
  return state;
};
const editDraft = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Open draft for Ravi Kumar' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  return screen.findByRole('dialog', { name: 'Edit draft invoice' });
};
const sentLine = (calls: { key: string; body: unknown }[]) =>
  (
    calls.find((call) => call.key === 'PATCH /api/invoices/inv-1')?.body as {
      lines: Record<string, unknown>[];
    }
  ).lines[0] ?? {};

describe('the details printed under an invoice item', () => {
  it('start from what the line had and are sent as the biller typed them', async () => {
    const base = makeInvoice({ type: 'GST' });
    const withDetails = {
      ...base,
      lines: base.lines.map((line) => ({ ...line, details: 'Color- ASE BLUE | 1' })),
    };
    const state = open(withDetails);
    const dialog = await editDraft();
    const line = within(within(dialog).getByRole('group', { name: 'Line 1' }));
    const box = line.getByLabelText('Details for line 1');
    expect(box).toHaveValue('Color- ASE BLUE | 1');
    await userEvent.clear(box);
    await userEvent.type(box, 'Motor - 1800W | 1');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Draft saved');
    expect(sentLine(state.calls)).toMatchObject({ details: 'Motor - 1800W | 1' });
  });

  it('are left out of the request when empty', async () => {
    const state = open(makeInvoice({ type: 'GST' }));
    const dialog = await editDraft();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Draft saved');
    expect(sentLine(state.calls)).not.toHaveProperty('details');
  });
});
