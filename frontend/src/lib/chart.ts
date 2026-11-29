/** A tidy top value for a chart axis: always a multiple of 4, so 4 even gridline steps. */
export function niceAxisMax(maxValue: number): number {
  const target = Math.max(maxValue, 0) / 4;
  if (target <= 1) return 4;
  const pow = 10 ** Math.floor(Math.log10(target));
  for (const m of [1, 2, 2.5, 5, 10]) {
    const step = m * pow;
    if (Number.isInteger(step) && step >= target) return step * 4;
  }
  return 40 * pow;
}

/** Bar segments for one stacked bar, bottom first. Zero-height segments are left out. */
export function stackSegments<K extends string>(
  values: Record<K, number>,
  order: readonly K[],
  axisMax: number,
  plotHeight: number,
  baseY: number,
): Array<{ key: K; y: number; height: number }> {
  let y = baseY;
  const segments: Array<{ key: K; y: number; height: number }> = [];
  for (const key of order) {
    const height = axisMax > 0 ? (values[key] / axisMax) * plotHeight : 0;
    if (height <= 0) continue;
    y -= height;
    segments.push({ key, y, height });
  }
  return segments;
}