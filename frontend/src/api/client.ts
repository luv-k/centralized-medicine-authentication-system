// The ONLY file that talks to the backend.
// Rules: no secrets here, nothing is logged, and error messages never
// contain the scanned code or the admin key.
import { t } from '../strings';
import type { VerifyResponse } from './types';

export type ApiErrorKind =
  | 'config'
  | 'network'
  | 'timeout'
  | 'validation'
  | 'rate_limited'
  | 'unavailable'
  | 'unauthorized'
  | 'not_found'
  | 'conflict'
  | 'server';

interface ApiErrorExtra {
  status?: number;
  retryAfter?: number; // seconds, from the Retry-After header (429)
  fieldErrors?: Record<string, string>; // 422: field name -> message ("_form" = whole form)
  detail?: string; // text sent by the server (render as text only)
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly retryAfter?: number;
  readonly fieldErrors?: Record<string, string>;
  readonly detail?: string;

  constructor(kind: ApiErrorKind, message: string, extra: ApiErrorExtra = {}) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = extra.status;
    this.retryAfter = extra.retryAfter;
    this.fieldErrors = extra.fieldErrors;
    this.detail = extra.detail;
  }
}

const DEFAULT_TIMEOUT_MS = 15_000;

function getBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
  if (!/^https?:\/\//i.test(raw)) {
    throw new ApiError('config', t.errors.config);
  }
  return raw.replace(/\/+$/, '');
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const n = Number.parseInt(header, 10);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function readValidation(body: unknown): Pick<ApiErrorExtra, 'fieldErrors' | 'detail'> {
  if (typeof body !== 'object' || body === null || !('detail' in body)) return {};
  const detail = (body as { detail: unknown }).detail;
  if (typeof detail === 'string') return { detail };
  if (!Array.isArray(detail)) return {};

  const fieldErrors: Record<string, string> = {};
  for (const item of detail) {
    if (typeof item !== 'object' || item === null) continue;
    const { loc, msg } = item as { loc?: unknown; msg?: unknown };
    if (!Array.isArray(loc) || typeof msg !== 'string') continue;
    const last = String(loc[loc.length - 1] ?? 'body');
    const key = last === 'body' ? '_form' : last;
    fieldErrors[key] ??= msg;
  }
  return { fieldErrors };
}

async function errorFromResponse(res: Response): Promise<ApiError> {
  const body: unknown = await res.json().catch(() => null);
  const status = res.status;
  const serverDetail =
    typeof body === 'object' && body !== null && typeof (body as { detail?: unknown }).detail === 'string'
      ? (body as { detail: string }).detail
      : undefined;

  switch (status) {
    case 401:
      return new ApiError('unauthorized', t.errors.unauthorized, { status });
    case 404:
      return new ApiError('not_found', t.errors.notFound, { status });
    case 409:
      return new ApiError('conflict', t.errors.conflict, { status, detail: serverDetail });
    case 422:
      return new ApiError('validation', t.errors.validation, { status, ...readValidation(body) });
    case 429: {
      const retryAfter = parseRetryAfter(res.headers.get('Retry-After'));
      return new ApiError('rate_limited', t.errors.rateLimited(retryAfter), { status, retryAfter });
    }
    case 503:
      return new ApiError('unavailable', t.errors.unavailable, { status, detail: serverDetail });
    default:
      return new ApiError('server', t.errors.server, { status });
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  parse?: 'json' | 'blob' | 'none';
}

export interface ApiResult<T> {
  data: T;
  headers: Headers;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<ApiResult<T>> {
  const url = `${getBaseUrl()}${path}`;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const hasBody = opts.body !== undefined;
    let res: Response;
    try {
      res = await fetch(url, {
        method: opts.method ?? 'GET',
        headers: { ...(hasBody ? { 'Content-Type': 'application/json' } : {}), ...opts.headers },
        body: hasBody ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
      });
    } catch {
      throw timedOut
        ? new ApiError('timeout', t.errors.timeout)
        : new ApiError('network', t.errors.network);
    }

    if (!res.ok) throw await errorFromResponse(res);

    const mode = opts.parse ?? 'json';
    try {
      const data = mode === 'json' ? await res.json() : mode === 'blob' ? await res.blob() : undefined;
      return { data: data as T, headers: res.headers };
    } catch (e) {
      if (timedOut) throw new ApiError('timeout', t.errors.timeout);
      if (e instanceof SyntaxError) throw new ApiError('server', t.errors.server, { status: res.status });
      throw new ApiError('network', t.errors.network);
    }
  } finally {
    clearTimeout(timer);
  }
}

/** Ask the server about one scanned code. `hash` must already be validated. */
export async function verifyCode(hash: string, opts: { timeoutMs?: number } = {}): Promise<VerifyResponse> {
  const { data } = await request<VerifyResponse>('/api/v1/verify', {
    method: 'POST',
    body: { hash_key: hash },
    timeoutMs: opts.timeoutMs,
  });
  return data;
}

/** Liveness check; resolves if the server is reachable (also proves CORS works). */
export async function checkHealth(): Promise<void> {
  await request<unknown>('/health', { parse: 'none' });
}
