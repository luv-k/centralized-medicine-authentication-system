import { useSyncExternalStore } from 'react';
import { getSessionState, subscribeSession } from './session';
import type { SessionState } from './session';

/** Re-renders when the admin signs in, signs out, or the server rejects the key. */
export function useAdminSession(): SessionState {
  return useSyncExternalStore(subscribeSession, getSessionState, getSessionState);
}