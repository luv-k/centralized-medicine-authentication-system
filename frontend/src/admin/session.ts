// The admin key lives only in this browser tab (sessionStorage) and in memory.
// It is never logged, never put in a URL, and only ever sent in the X-API-Key header.
const STORAGE_KEY = 'medauth.adminKey';

export interface SessionState {
  signedIn: boolean;
  /** true when the session ended because the server rejected the key (not a normal sign out) */
  expired: boolean;
}

function readStored(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

let adminKey: string | null = readStored();
let state: SessionState = { signedIn: adminKey !== null, expired: false };
const listeners = new Set<() => void>();

function publish(next: SessionState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

export function getSessionState(): SessionState {
  return state;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAdminKey(): string | null {
  return adminKey;
}

export function startSession(key: string): void {
  adminKey = key;
  try {
    sessionStorage.setItem(STORAGE_KEY, key);
  } catch {
    // storage blocked (private mode): the key stays in memory for this page only
  }
  publish({ signedIn: true, expired: false });
}

export function endSession(reason: 'signed_out' | 'expired'): void {
  adminKey = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to clear
  }
  publish({ signedIn: false, expired: reason === 'expired' });
}