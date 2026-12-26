import { describe, expect, it } from 'vitest';
import { formatPlanDayCardDate } from '../src/utils/dates';
import { computeTileGridSpans } from '../src/utils/tileGrid';

describe('formatPlanDayCardDate', () => {
  it('returns day-of-month and capitalized localized weekday without month name in EN and IT', () => {
    const enMon = formatPlanDayCardDate('2026-05-04', 'en');
    expect(enMon).toEqual({ dayNumber: '4', weekdayName: 'Monday' });
    expect(enMon.weekdayName).not.toMatch(/May|2026/i);

    const itWed = formatPlanDayCardDate('2026-05-06', 'it');
    expect(itWed).toEqual({ dayNumber: '6', weekdayName: 'Mercoledì' });
    expect(itWed.weekdayName).not.toMatch(/Mag|2026/i);

    const enSun = formatPlanDayCardDate('2026-05-24', 'en');
    expect(enSun).toEqual({ dayNumber: '24', weekdayName: 'Sunday' });
  });
});

describe('computeTileGridSpans', () => {
  it('pairs even counts of collapsed tiles cleanly (2 per row)', () => {
    const keys = ['training:FX', 'training:PH', 'training:SR', 'training:VT', 'training:PB', 'training:HB', 'training:prep:conditioning', 'training:daily'];
    expect(computeTileGridSpans(keys, new Set())).toEqual({
      'training:FX': 1,
      'training:PH': 1,
      'training:SR': 1,
      'training:VT': 1,
      'training:PB': 1,
      'training:HB': 1,
      'training:prep:conditioning': 1,
      'training:daily': 1,
    });
  });

  it('auto-spans the lone trailing tile full width for odd counts (e.g. 7 tiles with Daily Log last)', () => {
    const keys = ['training:FX', 'training:PH', 'training:SR', 'training:VT', 'training:PB', 'training:HB', 'training:daily'];
    expect(computeTileGridSpans(keys, new Set())).toEqual({
      'training:FX': 1,
      'training:PH': 1,
      'training:SR': 1,
      'training:VT': 1,
      'training:PB': 1,
      'training:HB': 1,
      'training:daily': 2,
    });
  });

  it('handles 3 tiles (Coach Training / Coach Music): 2 paired + 1 lone, and dynamically re-pairs when the first expands', () => {
    const keys = ['coach-tr:rotations', 'coach-tr:attendance', 'coach-tr:notes'];

    // All collapsed: Rotations + Attendance pair, Notes spans full width
    expect(computeTileGridSpans(keys, new Set())).toEqual({
      'coach-tr:rotations': 1,
      'coach-tr:attendance': 1,
      'coach-tr:notes': 2,
    });

    // Expanding Rotations pairs Attendance + Notes below it
    expect(computeTileGridSpans(keys, new Set(['coach-tr:rotations']))).toEqual({
      'coach-tr:rotations': 2,
      'coach-tr:attendance': 1,
      'coach-tr:notes': 1,
    });

    // Expanding Attendance makes Rotations lone above and Notes lone below
    expect(computeTileGridSpans(keys, new Set(['coach-tr:attendance']))).toEqual({
      'coach-tr:rotations': 2,
      'coach-tr:attendance': 2,
      'coach-tr:notes': 2,
    });

    // Expanding Notes keeps Rotations + Attendance paired above it
    expect(computeTileGridSpans(keys, new Set(['coach-tr:notes']))).toEqual({
      'coach-tr:rotations': 1,
      'coach-tr:attendance': 1,
      'coach-tr:notes': 2,
    });
  });

  it('auto-spans a collapsed tile immediately before an expanded tile when it lands on col 0', () => {
    const keys = ['a', 'b', 'c', 'd'];
    expect(computeTileGridSpans(keys, new Set(['b']))).toEqual({
      a: 2,
      b: 2,
      c: 1,
      d: 1,
    });
  });

  it('handles multiple expanded tiles and re-pairs remaining collapsed tiles uniformly (including Daily Log)', () => {
    const keys = ['training:FX', 'training:PH', 'training:SR', 'training:VT', 'training:PB', 'training:HB', 'training:daily'];

    // Expanding SR (index 2) leaves FX+PH paired, SR full, VT+PB paired, HB+daily paired
    expect(computeTileGridSpans(keys, new Set(['training:SR']))).toEqual({
      'training:FX': 1,
      'training:PH': 1,
      'training:SR': 2,
      'training:VT': 1,
      'training:PB': 1,
      'training:HB': 1,
      'training:daily': 1,
    });

    // Expanding FX and VT leaves PH alone (span 2), SR alone (span 2), PB+HB paired, daily alone (span 2)
    expect(computeTileGridSpans(keys, new Set(['training:FX', 'training:VT']))).toEqual({
      'training:FX': 2,
      'training:PH': 1,
      'training:SR': 1,
      'training:VT': 2,
      'training:PB': 1,
      'training:HB': 1,
      'training:daily': 2,
    });

    // Expanding PH and PB makes FX lone, SR+VT paired, PB expanded, HB+daily paired
    expect(computeTileGridSpans(keys, new Set(['training:PH', 'training:PB']))).toEqual({
      'training:FX': 2,
      'training:PH': 2,
      'training:SR': 1,
      'training:VT': 1,
      'training:PB': 2,
      'training:HB': 1,
      'training:daily': 1,
    });
  });

  it('handles single tile, empty list, and function predicate', () => {
    expect(computeTileGridSpans([], new Set())).toEqual({});
    expect(computeTileGridSpans(['only'], new Set())).toEqual({ only: 2 });
    expect(computeTileGridSpans(['only'], new Set(['only']))).toEqual({ only: 2 });
    expect(computeTileGridSpans(['a', 'b', 'c'], (k) => k === 'a')).toEqual({ a: 2, b: 1, c: 1 });
  });
});
