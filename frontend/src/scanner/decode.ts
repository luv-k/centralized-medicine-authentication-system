// The only file that knows which QR library is used. To swap libraries, change this file.
import jsQR from 'jsqr';

/** Look for a QR code in raw RGBA pixels. Returns its text, or null. */
export function decodeRgba(data: Uint8ClampedArray, width: number, height: number, thorough = false): string | null {
  const code = jsQR(data, width, height, { inversionAttempts: thorough ? 'attemptBoth' : 'dontInvert' });
  return code ? code.data : null;
}

interface Drawable {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function loadImage(file: File): Promise<Drawable> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // fall back to an <img> element below
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Find a QR code in a photo. Returns its text, null if none, or throws if the file is not a readable image. */
export async function decodeImageFile(file: File): Promise<string | null> {
  const image = await loadImage(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('canvas unavailable');

    // Large phone photos are scaled down; a second, smaller pass helps with blurry shots.
    for (const maxSide of [1600, 800]) {
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const w = Math.max(1, Math.round(image.width * scale));
      const h = Math.max(1, Math.round(image.height * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(image.source, 0, 0, w, h);
      const text = decodeRgba(ctx.getImageData(0, 0, w, h).data, w, h, true);
      if (text !== null) return text;
    }
    return null;
  } finally {
    image.close();
  }
}