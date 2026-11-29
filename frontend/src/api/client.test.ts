import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, checkHealth, verifyCode } from './client';

const HASH = 'a'.repeat(64);

const okBody = {
  valid: true,
  status: 'genuine',
  message: 'This medicine is genuine.',
  product: null,
  scan_count: 1,
  first_scanned_at: null,
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function mockFetch(impl: (url: string, init: RequestInit) => Promise<Response>) {
  const fn = vi.fn(impl);
  vi.stubGlobal('fetch', fn);
  return fn;
}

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
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test/');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('api client', () => {
  it('posts the code as JSON, without any admin key', async () => {
    const fn = mockFetch(() => Promise.resolve(json(okBody)));
    const result = await verifyCode(HASH);
    expect(result.status).toBe('genuine');

    const [url, init] = fn.mock.calls[0];
    expect(url).toBe('http://api.test/api/v1/verify');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ hash_key: HASH });
    expect((init.headers as Record<string, string>)['X-API-Key']).toBeUndefined();
  });

  it('maps 429 and reads Retry-After', async () => {
    mockFetch(() => Promise.resolve(json({ detail: 'slow down' }, 429, { 'Retry-After': '17' })));
    const err = await failure(verifyCode(HASH));
    expect(err.kind).toBe('rate_limited');
    expect(err.retryAfter).toBe(17);
    expect(err.message).toContain('17 seconds');
  });

  it('maps 429 without a readable Retry-After', async () => {
    mockFetch(() => Promise.resolve(json({ detail: 'slow down' }, 429)));
    const err = await failure(verifyCode(HASH));
    expect(err.kind).toBe('rate_limited');
    expect(err.retryAfter).toBeUndefined();
    expect(err.message).toContain('a moment');
  });

  it('maps 422 to field errors', async () => {
    mockFetch(() =>
      Promise.resolve(
        json(
          {
            detail: [
              { loc: ['body', 'quantity'], msg: 'too big', type: 'x' },
              { loc: ['body'], msg: 'Value error, bad dates', type: 'y' },
            ],
          },
          422,
        ),
      ),
    );
    const err = await failure(verifyCode(HASH));
    expect(err.kind).toBe('validation');
    expect(err.fieldErrors).toEqual({ quantity: 'too big', _form: 'Value error, bad dates' });
  });

  it('maps 503', async () => {
    mockFetch(() => Promise.resolve(json({ detail: 'down' }, 503)));
    const err = await failure(verifyCode(HASH));
    expect(err.kind).toBe('unavailable');
    expect(err.status).toBe(503);
  });

  it('maps a network failure and never puts the code in the message', async () => {
    mockFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    const err = await failure(verifyCode(HASH));
    expect(err.kind).toBe('network');
    expect(err.message).not.toContain(HASH);
  });

  it('times out', async () => {
    vi.useFakeTimers();
    mockFetch(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const pending = failure(verifyCode(HASH, { timeoutMs: 100 }));
    await vi.advanceTimersByTimeAsync(150);
    expect((await pending).kind).toBe('timeout');
  });

  it('refuses to call the server when the base URL is not configured', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    const fn = mockFetch(() => Promise.resolve(json(okBody)));
    const err = await failure(verifyCode(HASH));
    expect(err.kind).toBe('config');
    expect(fn).not.toHaveBeenCalled();
  });

  it('handles a non-JSON 500 body', async () => {
    mockFetch(() => Promise.resolve(new Response('<html>oops</html>', { status: 500 })));
    const err = await failure(verifyCode(HASH));
    expect(err.kind).toBe('server');
    expect(err.status).toBe(500);
  });

  it('health check resolves when the server answers', async () => {
    mockFetch(() => Promise.resolve(new Response('{"status":"ok"}', { status: 200 })));
    await expect(checkHealth()).resolves.toBeUndefined();
  });
});
