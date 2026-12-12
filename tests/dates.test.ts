import { describe, expect, it } from 'vitest';
import { formatDateTime, formatMinutes, isDateInRange, normalizeDateRange } from '../src/utils/dates';

describe('dates utilities', () => {
  it('formats minutes with min label and rounds before computing hours', () => {
    expect(formatMinutes(0)).toBe('0 min');
    expect(formatMinutes(-5)).toBe('0 min');
    expect(formatMinutes(30)).toBe('30 min');
    expect(formatMinutes(59.6)).toBe('1h');
    expect(formatMinutes(90)).toBe('1h 30 min');
    expect(formatMinutes(120)).toBe('2h');
    expect(formatMinutes(125, 'minuti')).toBe('2h 05 minuti');
  });

  it('normalizes date ranges and checks inclusion', () => {
    expect(normalizeDateRange(undefined)).toBeUndefined();
    expect(normalizeDateRange({ from: '', to: '  ' })).toBeUndefined();
    expect(normalizeDateRange({ from: '2026-10-10', to: '2026-10-01' })).toEqual({
      from: '2026-10-01',
      to: '2026-10-10',
    });

    const range = { from: '2026-10-01', to: '2026-10-10' };
    expect(isDateInRange('2026-10-01', range)).toBe(true);
    expect(isDateInRange('2026-10-05', range)).toBe(true);
    expect(isDateInRange('2026-10-10', range)).toBe(true);
    expect(isDateInRange('2026-09-30', range)).toBe(false);
    expect(isDateInRange('2026-10-11', range)).toBe(false);
    expect(isDateInRange('2026-10-05', undefined)).toBe(true);
  });

  it('formats valid ISO date-times and returns null for invalid inputs', () => {
    expect(formatDateTime('', 'en')).toBeNull();
    expect(formatDateTime('not-a-date', 'it')).toBeNull();
    const formatted = formatDateTime('2026-12-03T10:30:00.000Z', 'en');
    expect(typeof formatted).toBe('string');
    expect(formatted!.length).toBeGreaterThan(0);
  });
});
