// Admin calls. The key comes from the admin session and goes only into the X-API-Key header.
import { endSession, getAdminKey, startSession } from '../admin/session';
import { t } from '../strings';
import { ApiError, request } from './client';
import type { ApiResult, RequestOptions } from './client';
import { filenameFromDisposition } from '../lib/download';
import type { BatchCreateInput, BatchListResponse, StatsResponse } from './types';

/** Creating or rebuilding a big batch is slow (about 35 s for 5000 packs), so be patient. */
const ZIP_TIMEOUT_MS = 180_000;

export function asApiError(e: unknown): ApiError {
  return e instanceof ApiError ? e : new ApiError('server', t.errors.unexpected);
}

/**
 * Run an admin request. With no keyOverride the stored key is used, and a 401 ends the
 * session so the guard sends the admin back to sign in.
 */
async function authed<T>(path: string, opts: RequestOptions = {}, keyOverride?: string): Promise<ApiResult<T>> {
  const key = keyOverride ?? getAdminKey();
  if (!key) throw new ApiError('unauthorized', t.errors.unauthorized);
  try {
    return await request<T>(path, { ...opts, headers: { ...opts.headers, 'X-API-Key': key } });
  } catch (e) {
    if (e instanceof ApiError && e.kind === 'unauthorized' && keyOverride === undefined) endSession('expired');
    throw e;
  }
}

function looksLikeStats(value: unknown): value is StatsResponse {
  if (typeof value !== 'object' || value === null) return false;
  const s = value as Partial<StatsResponse>;
  return (
    typeof s.totals === 'object' &&
    s.totals !== null &&
    typeof s.scans_last_24h === 'number' &&
    Array.isArray(s.daily) &&
    Array.isArray(s.recent_suspicious)
  );
}

function looksLikeBatchList(value: unknown): value is BatchListResponse {
  if (typeof value !== 'object' || value === null) return false;
  const b = value as Partial<BatchListResponse>;
  return Array.isArray(b.items) && typeof b.total === 'number';
}

export async function fetchStats(keyOverride?: string): Promise<StatsResponse> {
  const { data } = await authed<unknown>('/api/v1/stats', {}, keyOverride);
  // A server that answers in a different shape would otherwise crash the page.
  if (!looksLikeStats(data)) throw new ApiError('server', t.errors.server);
  return data;
}

/** Check the typed key with a cheap call, and keep it only if the server accepts it. */
export async function signIn(key: string): Promise<void> {
  const trimmed = key.trim();
  await fetchStats(trimmed);
  startSession(trimmed);
}

export async function listBatches(limit: number, offset: number): Promise<BatchListResponse> {
  const query = `limit=${Math.trunc(limit)}&offset=${Math.trunc(offset)}`;
  const { data } = await authed<unknown>(`/api/v1/batches?${query}`);
  if (!looksLikeBatchList(data)) throw new ApiError('server', t.errors.server);
  return data;
}

export interface QrZip {
  blob: Blob;
  filename: string;
  batchId: number | null;
  productCount: number | null;
}

function intHeader(value: string | null): number | null {
  return value !== null && /^\d+$/.test(value) ? Number(value) : null;
}

function toQrZip(result: ApiResult<Blob>, fallbackName: string): QrZip {
  return {
    blob: result.data,
    filename: filenameFromDisposition(result.headers.get('Content-Disposition'), fallbackName),
    batchId: intHeader(result.headers.get('X-Batch-Id')),
    productCount: intHeader(result.headers.get('X-Product-Count')),
  };
}

export async function createBatch(input: BatchCreateInput): Promise<QrZip> {
  const result = await authed<Blob>('/api/v1/batches', {
    method: 'POST',
    body: input,
    parse: 'blob',
    timeoutMs: ZIP_TIMEOUT_MS,
  });
  return toQrZip(result, 'qr-codes.zip');
}

export async function downloadBatchQr(batchId: number): Promise<QrZip> {
  const id = Math.trunc(batchId);
  const result = await authed<Blob>(`/api/v1/batches/${id}/qrcodes`, { parse: 'blob', timeoutMs: ZIP_TIMEOUT_MS });
  return toQrZip(result, `batch-${id}.zip`);
}