import { useCallback, useRef, useState } from 'react';
import { ApiError, verifyCode } from '../api/client';
import type { VerifyResponse } from '../api/types';
import { t } from '../strings';

export type VerifyState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'result'; data: VerifyResponse }
  | { kind: 'error'; error: ApiError };

/**
 * Runs one verification at a time. Every call to the server counts as a scan
 * on the backend, so a call is ignored while another one is still running.
 */
export function useVerifier() {
  const [state, setState] = useState<VerifyState>({ kind: 'idle' });
  const inFlight = useRef(false);
  const lastHash = useRef<string | null>(null);

  const verify = useCallback(async (hash: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    lastHash.current = hash;
    setState({ kind: 'loading' });
    try {
      setState({ kind: 'result', data: await verifyCode(hash) });
    } catch (e) {
      setState({ kind: 'error', error: e instanceof ApiError ? e : new ApiError('server', t.errors.unexpected) });
    } finally {
      inFlight.current = false;
    }
  }, []);

  const retry = useCallback(() => {
    if (lastHash.current) void verify(lastHash.current);
  }, [verify]);

  const reset = useCallback(() => {
    lastHash.current = null;
    setState({ kind: 'idle' });
  }, []);

  return { state, verify, retry, reset };
}