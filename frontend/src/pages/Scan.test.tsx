import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { t } from '../strings';
import Scan from './Scan';

const HASH = 'ab12'.repeat(16);

const genuine = {
  valid: true,
  status: 'genuine',
  message: 'ok',
  product: {
    serial: 'S-1',
    batch_no: 'B7',
    manufactured_on: '2026-01-05',
    expires_on: '2028-01-04',
    colour: 'Red',
    manufacturer_name: 'Acme Pharma',
    manufacturer_license_no: 'LIC-99',
  },
  scan_count: 1,
  first_scanned_at: '2026-11-28T08:15:01Z',
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// jsdom has no camera, so the page shows its "camera not supported" panel
// and the person can switch to typing the code.
async function openCodeEntry() {
  const user = userEvent.setup();
  render(<Scan />);
  await user.click(screen.getByRole('button', { name: t.scan.enterCode }));
  return user;
}

it('verifies a pasted code (trimmed and lower-cased) and shows the result', async () => {
  const bodies: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: RequestInit) => {
      bodies.push(init.body as string);
      return Promise.resolve(json(genuine));
    }),
  );
  const user = await openCodeEntry();

  await user.type(screen.getByLabelText(t.scan.codeLabel), `  ${HASH.toUpperCase()}  `);
  await user.click(screen.getByRole('button', { name: t.scan.verify }));

  expect(await screen.findByRole('heading', { level: 1, name: t.result.genuine.title })).toBeInTheDocument();
  expect(bodies).toHaveLength(1);
  expect(JSON.parse(bodies[0])).toEqual({ hash_key: HASH });
});

it('rejects a malformed code locally without calling the server', async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const user = await openCodeEntry();

  await user.type(screen.getByLabelText(t.scan.codeLabel), 'abc12');
  await user.click(screen.getByRole('button', { name: t.scan.verify }));

  expect(screen.getByText(t.parse.wrongLength(5))).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('shows a countdown when the server says too many attempts', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(json({ detail: 'slow down' }, 429, { 'Retry-After': '2' }))),
  );
  const user = await openCodeEntry();

  await user.type(screen.getByLabelText(t.scan.codeLabel), HASH);
  await user.click(screen.getByRole('button', { name: t.scan.verify }));

  const retry = await screen.findByRole('button', { name: t.scan.retryIn(2) });
  expect(retry).toBeDisabled();
  expect(screen.getByText(t.errors.rateLimited(2))).toBeInTheDocument();
});