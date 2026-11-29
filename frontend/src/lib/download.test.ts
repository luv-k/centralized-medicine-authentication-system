import { afterEach, describe, expect, it, vi } from 'vitest';
import { filenameFromDisposition, saveBlob } from './download';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('filenameFromDisposition', () => {
  it('reads a quoted and an unquoted file name', () => {
    expect(filenameFromDisposition('attachment; filename="batch-2-NEW-1.zip"', 'x.zip')).toBe('batch-2-NEW-1.zip');
    expect(filenameFromDisposition('attachment; filename=batch-3.zip', 'x.zip')).toBe('batch-3.zip');
  });

  it('reads the encoded filename* form', () => {
    expect(filenameFromDisposition("attachment; filename*=UTF-8''batch-4%20a.zip", 'x.zip')).toBe('batch-4_a.zip');
  });

  it('removes folders and odd characters', () => {
    expect(filenameFromDisposition('attachment; filename="../../etc/passwd"', 'x.zip')).toBe('passwd.zip');
    expect(filenameFromDisposition('attachment; filename="a b<c>.zip"', 'x.zip')).toBe('a_b_c_.zip');
  });

  it('always ends in .zip', () => {
    expect(filenameFromDisposition('attachment; filename="batch-5"', 'x.zip')).toBe('batch-5.zip');
  });

  it('falls back when the header is missing or unusable', () => {
    expect(filenameFromDisposition(null, 'fallback.zip')).toBe('fallback.zip');
    expect(filenameFromDisposition('attachment', 'fallback.zip')).toBe('fallback.zip');
    expect(filenameFromDisposition('attachment; filename=".."', 'fallback.zip')).toBe('fallback.zip');
  });
});

describe('saveBlob', () => {
  it('clicks a temporary download link with the file name, then releases the URL', () => {
    vi.useFakeTimers();
    const create = vi.fn(() => 'blob:fake-url');
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const clicked: Array<{ download: string; href: string }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ download: this.download, href: this.href });
    });

    saveBlob(new Blob(['zip']), 'batch-9.zip');

    expect(create).toHaveBeenCalledTimes(1);
    expect(clicked).toEqual([{ download: 'batch-9.zip', href: 'blob:fake-url' }]);
    expect(document.querySelector('a[download]')).toBeNull(); // link was removed again
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(revoke).toHaveBeenCalledWith('blob:fake-url');
  });
});