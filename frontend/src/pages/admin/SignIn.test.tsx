import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { endSession } from '../../admin/session';
import { t } from '../../strings';
import SignIn from './SignIn';

const STORAGE = 'medauth.adminKey';
const statsBody = {
  totals: { manufacturers: 0, batches: 0, products: 0, scanned_products: 0, scans: 0 },
  scans_last_24h: 0,
  daily: [],
  recent_suspicious: [],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderSignIn() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<SignIn />} />
        <Route path="/admin/dashboard" element={<p>dashboard reached</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
  sessionStorage.clear();
  endSession('signed_out');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  sessionStorage.clear();
  endSession('signed_out');
});

it('asks for a key before calling the server', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  renderSignIn();

  await user.click(screen.getByRole('button', { name: t.admin.signIn.submit }));

  expect(screen.getByText(t.admin.signIn.empty)).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('shows a clear message for a wrong key and stores nothing', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json({ detail: 'Invalid or missing API key.' }, 401))));
  const user = userEvent.setup();
  renderSignIn();

  await user.type(screen.getByLabelText(t.admin.signIn.keyLabel), 'wrong-key');
  await user.click(screen.getByRole('button', { name: t.admin.signIn.submit }));

  expect(await screen.findByText(t.errors.unauthorized)).toBeInTheDocument();
  expect(sessionStorage.getItem(STORAGE)).toBeNull();
  expect(screen.queryByText('dashboard reached')).not.toBeInTheDocument();
});

it('signs in with the right key and goes to the dashboard', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(statsBody))));
  const user = userEvent.setup();
  renderSignIn();

  await user.type(screen.getByLabelText(t.admin.signIn.keyLabel), 'good-key');
  await user.click(screen.getByRole('button', { name: t.admin.signIn.submit }));

  expect(await screen.findByText('dashboard reached')).toBeInTheDocument();
  expect(sessionStorage.getItem(STORAGE)).toBe('good-key');
});

it('explains when the session ended because the key was rejected', () => {
  endSession('expired');
  renderSignIn();
  expect(screen.getByText(t.admin.signIn.expired)).toBeInTheDocument();
});