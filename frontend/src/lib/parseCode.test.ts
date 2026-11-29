import { describe, expect, it } from 'vitest';
import { parseCode } from './parseCode';
import { t } from '../strings';

const HASH = 'ab12'.repeat(16); // 64 hex characters

describe('parseCode', () => {
  it('accepts a raw 64-character hash', () => {
    expect(parseCode(HASH)).toEqual({ ok: true, hash: HASH });
  });

  it('trims and lower-cases', () => {
    expect(parseCode(`  ${HASH.toUpperCase()}\n`)).toEqual({ ok: true, hash: HASH });
  });

  it('accepts a hash that was pasted with a line break inside', () => {
    const broken = `${HASH.slice(0, 30)}\n${HASH.slice(30)}`;
    expect(parseCode(broken)).toEqual({ ok: true, hash: HASH });
  });

  it('accepts a URL ending in /v/<hash>', () => {
    expect(parseCode(`https://verify.example.com/v/${HASH}`)).toEqual({ ok: true, hash: HASH });
    expect(parseCode(`https://verify.example.com/v/${HASH}/`)).toEqual({ ok: true, hash: HASH });
    expect(parseCode(`HTTPS://Verify.Example.com/v/${HASH.toUpperCase()}?src=qr#top`)).toEqual({
      ok: true,
      hash: HASH,
    });
  });

  it('rejects an empty value', () => {
    expect(parseCode('   ')).toEqual({ ok: false, message: t.parse.empty });
  });

  it('explains a hex code of the wrong length', () => {
    expect(parseCode('abc12')).toEqual({ ok: false, message: t.parse.wrongLength(5) });
    expect(parseCode(HASH + 'a')).toEqual({ ok: false, message: t.parse.wrongLength(65) });
  });

  it('rejects other text', () => {
    expect(parseCode('hello world')).toEqual({ ok: false, message: t.parse.invalid });
  });

  it('rejects URLs that do not end in /v/<hash>', () => {
    expect(parseCode('https://example.com/')).toEqual({ ok: false, message: t.parse.invalid });
    expect(parseCode(`https://example.com/v/${HASH}/extra`)).toEqual({ ok: false, message: t.parse.invalid });
  });

  it('rejects non-http schemes', () => {
    expect(parseCode(`javascript:alert(1)//v/${HASH}`)).toEqual({ ok: false, message: t.parse.invalid });
    expect(parseCode(`ftp://example.com/v/${HASH}`)).toEqual({ ok: false, message: t.parse.invalid });
  });
});