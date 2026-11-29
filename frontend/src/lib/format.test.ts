import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatDayShort, formatNumber } from './format';

describe('format', () => {
  it('formats a plain date without shifting the day', () => {
    expect(formatDate('2027-11-06')).toBe('6 Nov 2027');
    expect(formatDate('2026-01-01')).toBe('1 Jan 2026');
  });

  it('formats a short day label for charts', () => {
    expect(formatDayShort('2026-11-23')).toBe('23 Nov');
  });

  it('groups numbers the Indian way', () => {
    expect(formatNumber(950)).toBe('950');
    expect(formatNumber(12345)).toBe('12,345');
    expect(formatNumber(1234567)).toBe('12,34,567');
  });

  it('returns unreadable values unchanged', () => {
    expect(formatDate('soon')).toBe('soon');
    expect(formatDayShort('soon')).toBe('soon');
    expect(formatDateTime('soon')).toBe('soon');
  });
});