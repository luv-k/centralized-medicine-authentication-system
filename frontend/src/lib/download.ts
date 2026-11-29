/** Make a file name safe: no folders, no odd characters, always ends in .zip. */
function sanitize(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  let clean = base.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '').slice(0, 120);
  if (!clean) return '';
  if (!/\.zip$/i.test(clean)) clean += '.zip';
  return clean;
}

/** Read the file name from a Content-Disposition header, or use the fallback. */
export function filenameFromDisposition(header: string | null, fallback: string): string {
  if (header) {
    const star = /filename\*\s*=\s*utf-8''([^;]+)/i.exec(header);
    const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
    let raw = star?.[1] ?? plain?.[1];
    if (raw) {
      if (star) {
        try {
          raw = decodeURIComponent(raw);
        } catch {
          // keep the undecoded text
        }
      }
      const clean = sanitize(raw.trim());
      if (clean) return clean;
    }
  }
  return fallback;
}

/** Hand a file to the browser's download. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}