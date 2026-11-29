import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { endSession, startSession } from '../../admin/session';
import { saveBlob } from '../../lib/download';
import { t } from '../../strings';
import Batches from './Batches';

vi.mock('../../lib/download', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/download')>();
  return { ...actual, saveBlob: vi.fn() };
});

const base = {
  id: 2,
  batch_no: '2',
  manufacturer_name: 'XYZ-Inc.',
  manufacturer_license_no: 'PL2046/0060',
  manufactured_on: '2026-11-01',
  expires_on: '2028-11-01',
  colour: 'Titanium-Red',
  created_at: '2026-11-29T13:22:43+05:30',
  product_count: 500,
  scanned_count: 3,
  suspicious_count: 2,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function zipResponse(): Response {
  return new Response('zipdata', {
    status: 200,
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="batch-2-2.zip"' },
  });
}

function stubServer(list: unknown) {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      urls.push(url);
      return Promise.resolve(url.includes('/qrcodes') ? zipResponse() : json(list));
    }),
  );
  return urls;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <Batches />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
  sessionStorage.clear();
  startSession('test-key');
  vi.mocked(saveBlob).mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  sessionStorage.clear();
  endSession('signed_out');
});

it('lists the batches with their counts and highlights suspicious ones', async () => {
  const urls = stubServer({ total: 1, limit: 20, offset: 0, items: [base] });
  renderPage();

  // the table (desktop) and the cards (phone) are both in the page
  expect(await screen.findAllByText('XYZ-Inc.')).toHaveLength(2);
  expect(screen.getAllByText(new RegExp(t.admin.batches.suspiciousSr))).toHaveLength(2);
  expect(screen.getByText(t.admin.batches.showing(1, 1, 1))).toBeInTheDocument();
  expect(urls[0]).toBe('http://api.test/api/v1/batches?limit=20&offset=0');
});

it('downloads the QR codes of a batch again', async () => {
  const urls = stubServer({ total: 1, limit: 20, offset: 0, items: [base] });
  renderPage();

  const buttons = await screen.findAllByRole('button', { name: t.admin.batches.downloadAgain });
  fireEvent.click(buttons[0]);

  await waitFor(() => expect(saveBlob).toHaveBeenCalledTimes(1));
  expect(saveBlob).toHaveBeenCalledWith(expect.anything(), 'batch-2-2.zip');
  expect(urls).toContain('http://api.test/api/v1/batches/2/qrcodes');
});

it('shows an empty state with a link to create the first batch', async () => {
  stubServer({ total: 0, limit: 20, offset: 0, items: [] });
  renderPage();

  expect(await screen.findByText(t.admin.batches.empty)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: t.admin.batches.createFirst })).toBeInTheDocument();
});

it('moves to the next page', async () => {
  const items = Array.from({ length: 20 }, (_, i) => ({ ...base, id: i + 1, batch_no: String(i + 1) }));
  const urls = stubServer({ total: 45, limit: 20, offset: 0, items });
  renderPage();

  await screen.findByText(t.admin.batches.showing(1, 20, 45));
  expect(screen.getByRole('button', { name: t.admin.batches.previous })).toBeDisabled();

  fireEvent.click(screen.getByRole('button', { name: t.admin.batches.next }));

  await waitFor(() => expect(urls.some((u) => u.endsWith('limit=20&offset=20'))).toBe(true));
});