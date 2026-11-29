import { t } from '../strings';

export type ParseResult = { ok: true; hash: string } | { ok: false; message: string };

const HASH = /^[0-9a-f]{64}$/;
const LINK_PATH = /\/v\/([0-9a-f]{64})\/?$/;

const fail = (message: string): ParseResult => ({ ok: false, message });

/**
 * Turn whatever was scanned or typed into a 64-character lower-case hash,
 * or explain why it is not one. Accepts the raw hash or a URL ending in /v/<hash>.
 * Messages never contain the input itself.
 */
export function parseCode(input: string): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) return fail(t.parse.empty);

  if (/^https?:\/\//i.test(trimmed)) {
    let pathname: string;
    try {
      pathname = new URL(trimmed).pathname.toLowerCase();
    } catch {
      return fail(t.parse.invalid);
    }
    const match = LINK_PATH.exec(pathname);
    return match ? { ok: true, hash: match[1] } : fail(t.parse.invalid);
  }

  const compact = trimmed.toLowerCase().replace(/\s+/g, '');
  if (HASH.test(compact)) return { ok: true, hash: compact };
  if (/^[0-9a-f]+$/.test(compact)) return fail(t.parse.wrongLength(compact.length));
  return fail(t.parse.invalid);
}