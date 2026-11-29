import type { ApiError } from '../api/client';

/** What a page that loads data from the server is currently showing. */
export type Load<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'error'; error: ApiError };