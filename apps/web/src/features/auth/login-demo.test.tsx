import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { jsonResponse, makeSession, routeFetch, signedOut } from '@/test/fetch-mock';
import { renderApp } from '@/test/render-app';

describe('demo sign-in buttons', () => {
  it('shows no demo buttons unless the server is a demo edition', async () => {
    routeFetch({ ...signedOut(), 'GET /api/auth/demo': () => jsonResponse({ enabled: false }) });
    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Demo Super Admin' })).not.toBeInTheDocument();
  });

  it('offers one button per role and signs in with the one chosen', async () => {
    const { calls } = routeFetch({
      ...signedOut(),
      'GET /api/auth/demo': () => jsonResponse({ enabled: true }),
      'POST /api/auth/demo-login': () =>
        jsonResponse(makeSession({ fullName: 'Demo Staff', username: 'demo.staff' })),
    });
    renderApp('/login');

    expect(await screen.findByRole('button', { name: 'Demo Super Admin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Demo Admin' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Demo Staff' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(calls.find((call) => call.key === 'POST /api/auth/demo-login')?.body).toEqual({
      role: 'STAFF',
    });
  });
});
