import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endSession, getAdminKey, getSessionState, startSession } from '../admin/session';
import { createBatch, downloadBatchQr, fetchStats, listBatches, signIn } from './admin';
import { ApiError } from './client';

const KEY = 'secret-admin-key';
const STORAGE = 'medauth.adminKey';

const statsBody = {
  totals: { manufacturers: 1, batches: 2, products: 105, scanned_products: 3, scans: 9 },
  scans_last_24h: 4,
  daily: [],
  recent_suspicious: [],
};

interface Call {
  url: string;
  init: RequestInit;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function mockFetch(impl: (call: Call) => Response) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(impl({ url, init }));
    }),
  );
  return calls;
}

const header = (call: Call, name: string) => (call.init.headers as Record<string, string>)[name];

async function failure(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error('expected the call to fail');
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

describe('admin api', () => {
  it('sends the stored key in X-API-Key and never in the URL', async () => {
    startSession(KEY);
    const calls = mockFetch(() => json(statsBody));
    const stats = await fetchStats();

    expect(stats.totals.products).toBe(105);
    expect(calls[0].url).toBe('http://api.test/api/v1/stats');
    expect(header(calls[0], 'X-API-Key')).toBe(KEY);
    expect(calls[0].url).not.toContain(KEY);
  });

  it('ends the session as expired when the server rejects the stored key', async () => {
    startSession(KEY);
    mockFetch(() => json({ detail: 'Invalid or missing API key.' }, 401));

    expect((await failure(fetchStats())).kind).toBe('unauthorized');
    expect(getSessionState()).toEqual({ signedIn: false, expired: true });
    expect(getAdminKey()).toBeNull();
    expect(sessionStorage.getItem(STORAGE)).toBeNull();
  });

  it('rejects an answer that does not have the documented shape instead of crashing the page', async () => {
    startSession(KEY);
    mockFetch(() => json({ totals: { packs: 1 }, scans_by_day: [] }));
    expect((await failure(fetchStats())).kind).toBe('server');
    mockFetch(() => json({ rows: [] }));
    expect((await failure(listBatches(20, 0))).kind).toBe('server');
    expect(getSessionState().signedIn).toBe(true); // a bad shape is not a bad key
  });

  it('does not call the server when no key is stored', async () => {
    const calls = mockFetch(() => json(statsBody));
    expect((await failure(fetchStats())).kind).toBe('unauthorized');
    expect(calls).toHaveLength(0);
  });

  it('sign-in with a wrong key fails and stores nothing', async () => {
    mockFetch(() => json({ detail: 'Invalid or missing API key.' }, 401));

    expect((await failure(signIn('wrong-key'))).kind).toBe('unauthorized');
    expect(getSessionState()).toEqual({ signedIn: false, expired: false });
    expect(getAdminKey()).toBeNull();
    expect(sessionStorage.getItem(STORAGE)).toBeNull();
  });

  it('sign-in with the right key stores the trimmed key for this tab only', async () => {
    const calls = mockFetch(() => json(statsBody));
    await signIn(`  ${KEY}  `);

    expect(header(calls[0], 'X-API-Key')).toBe(KEY);
    expect(getAdminKey()).toBe(KEY);
    expect(sessionStorage.getItem(STORAGE)).toBe(KEY);
    expect(getSessionState()).toEqual({ signedIn: true, expired: false });
  });

  it('lists batches with limit and offset', async () => {
    startSession(KEY);
    const calls = mockFetch(() => json({ total: 45, limit: 20, offset: 40, items: [] }));
    const page = await listBatches(20, 40);

    expect(calls[0].url).toBe('http://api.test/api/v1/batches?limit=20&offset=40');
    expect(page).toEqual({ total: 45, limit: 20, offset: 40, items: [] });
  });

  it('creates a batch and reads the file name and counts from the headers', async () => {
    startSession(KEY);
    const calls = mockFetch(
      () =>
        new Response('zipdata', {
          status: 201,
          headers: {
            'Content-Type': 'application/zip',
            'Content-Disposition': 'attachment; filename="batch-7-NEW.zip"',
            'X-Batch-Id': '7',
            'X-Product-Count': '3',
          },
        }),
    );
    const input = {
      manufacturer_name: 'Acme',
      manufacturer_license_no: 'L-1',
      batch_no: 'NEW',
      manufactured_on: '2026-11-01',
      expires_on: '2028-11-01',
      quantity: 3,
    };
    const file = await createBatch(input);

    expect(calls[0].url).toBe('http://api.test/api/v1/batches');
    expect(calls[0].init.method).toBe('POST');
    expect(header(calls[0], 'X-API-Key')).toBe(KEY);
    expect(JSON.parse(calls[0].init.body as string)).toEqual(input);
    expect(file).toMatchObject({ filename: 'batch-7-NEW.zip', batchId: 7, productCount: 3 });
    expect(file.blob.size).toBe(7);
  });

  it('reports a duplicate batch number as a conflict with the server text', async () => {
    startSession(KEY);
    mockFetch(() => json({ detail: "Batch '2' already exists for this manufacturer." }, 409));
    const err = await failure(
      createBatch({
        manufacturer_name: 'A',
        manufacturer_license_no: 'L',
        batch_no: '2',
        manufactured_on: '2026-11-01',
        expires_on: '2028-11-01',
        quantity: 1,
      }),
    );
    expect(err.kind).toBe('conflict');
    expect(err.detail).toContain('already exists');
  });

  it('reports server validation problems per field', async () => {
    startSession(KEY);
    mockFetch(() =>
      json({ detail: [{ loc: ['body', 'quantity'], msg: 'Input should be less than or equal to 5000', type: 'x' }] }, 422),
    );
    const err = await failure(
      createBatch({
        manufacturer_name: 'A',
        manufacturer_license_no: 'L',
        batch_no: '2',
        manufactured_on: '2026-11-01',
        expires_on: '2028-11-01',
        quantity: 9999,
      }),
    );
    expect(err.kind).toBe('validation');
    expect(err.fieldErrors).toEqual({ quantity: 'Input should be less than or equal to 5000' });
  });

  it('downloads a batch again and falls back to a safe file name', async () => {
    startSession(KEY);
    const calls = mockFetch(() => new Response('zipdata', { status: 200, headers: { 'Content-Type': 'application/zip' } }));
    const file = await downloadBatchQr(5);

    expect(calls[0].url).toBe('http://api.test/api/v1/batches/5/qrcodes');
    expect(calls[0].init.method ?? 'GET').toBe('GET');
    expect(file).toMatchObject({ filename: 'batch-5.zip', batchId: null, productCount: null });
  });
});