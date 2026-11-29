import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { endSession, startSession } from '../../admin/session';
import { t } from '../../strings';
import Dashboard from './Dashboard';

const days = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'];
const stats = {
  totals: { manufacturers: 1, batches: 2, products: 105, scanned_products: 3, scans: 9 },
  scans_last_24h: 4,
  daily: days.map((date, i) => ({ date, genuine: i === 6 ? 3 : 0, expired: 0, suspicious: i === 6 ? 1 : 0, unknown: 0 })),
  recent_suspicious: [
    { scanned_at: '2026-11-29T13:22:43+05:30', serial: 'bf47b77a-0000-4000-8000-000000000001', batch_no: '1', scan_count: 3 },
  ],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
  sessionStorage.clear();
  startSession('test-key');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  sessionStorage.clear();
  endSession('signed_out');
});

it('shows the totals, the 7-day chart and the recent suspicious scans', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(stats))));
  render(<Dashboard />);

  expect(await screen.findByText(t.admin.dashboard.totals.products)).toBeInTheDocument();
  expect(screen.getByText('105')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /Scans per day for the last 7 days, 4 in total/ })).toBeInTheDocument();
  // the table (desktop) and the list (phone) both show the serial
  expect(screen.getAllByText('bf47b77a-0000-4000-8000-000000000001')).toHaveLength(2);
});

it('shows a clear message when the server is unavailable', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json({ detail: 'down' }, 503))));
  render(<Dashboard />);

  expect(await screen.findByText(t.errors.unavailable)).toBeInTheDocument();
});