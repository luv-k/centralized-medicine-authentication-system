import { describe, expect, it } from 'vitest';
import { niceAxisMax, stackSegments } from './chart';

describe('chart helpers', () => {
  it.each([
    [0, 4],
    [4, 4],
    [5, 8],
    [100, 100],
    [101, 200],
    [1234, 2000],
  ])('niceAxisMax(%i) is %i', (input, expected) => {
    expect(niceAxisMax(input)).toBe(expected);
    expect(expected % 4).toBe(0);
  });

  it('stacks segments from the bottom and skips zeros', () => {
    const segments = stackSegments({ a: 1, b: 0, c: 3 }, ['a', 'b', 'c'], 4, 100, 100);
    expect(segments).toEqual([
      { key: 'a', y: 75, height: 25 },
      { key: 'c', y: 0, height: 75 },
    ]);
  });
});