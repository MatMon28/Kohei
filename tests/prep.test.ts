import { describe, expect, it } from 'vitest';
import { normalizeDock } from '../src/context/appStorage';
import { BUILTIN_PREP_CATEGORIES, ensureBuiltinPrepCategories } from '../src/data/prepCategories';
import type { PlannedSession, PrepLog } from '../src/types';
import { computeSessionCalculatedMinutes } from '../src/utils/planning';
import { computePrepDurationMinutes, formatPrepSet } from '../src/utils/prep';
import { prepStats, previousRange, resolveRange } from '../src/utils/stats';

describe('prep duration & formatting', () => {
  it('computes TABATA duration from rounds, items, work, rest, and restBetweenRounds', () => {
    const mins = computePrepDurationMinutes({
      mode: 'TABATA',
      items: [
        { id: '1', name: 'Hollow' },
        { id: '2', name: 'Arch' },
        { id: '3', name: 'V-up' },
      ],
      tabata: { workSeconds: 40, restSeconds: 20, rounds: 4, restBetweenRoundsSeconds: 60 },
    });
    // 4 * 3 * 60 = 720s + 3 * 60 = 180s -> 900s = 15 min
    expect(mins).toBe(15);
  });

  it('computes TIMED and CIRCUIT durations accurately', () => {
    expect(computePrepDurationMinutes({
      mode: 'TIMED',
      items: [
        { id: '1', name: 'Jog', durationSeconds: 300 },
        { id: '2', name: 'Handstands', durationSeconds: 240, restSeconds: 60 },
      ],
    })).toBe(10);

    expect(computePrepDurationMinutes({
      mode: 'CIRCUIT',
      circuit: { rounds: 3, restBetweenRoundsSeconds: 60 },
      items: [
        { id: '1', name: 'Pull-ups', reps: 10, durationSeconds: 40 },
        { id: '2', name: 'Push-ups', reps: 15, durationSeconds: 40 },
      ],
    })).toBe(6);
  });

  it('uses explicit durationMinutes for DURATION_FOCUS', () => {
    expect(computePrepDurationMinutes({
      mode: 'DURATION_FOCUS',
      items: [],
      durationMinutes: 25,
    })).toBe(25);
  });

  it('formats PrepSet with reps only, hold only, or both together', () => {
    expect(formatPrepSet({ reps: 10 })).toBe('10');
    expect(formatPrepSet({ holdSeconds: 30 })).toBe('30s');
    expect(formatPrepSet({ reps: 8, holdSeconds: 15, weightKg: 5, restSeconds: 60 })).toBe('8 · 15s +5kg (60s)');
    expect(formatPrepSet({ reps: 10, weightKg: -10 })).toBe('10 -10kg');
  });

  it('computes session calculated minutes from apparatus + prep blocks', () => {
    const session: PlannedSession = {
      id: 's1',
      name: 'Training',
      durationMinutes: 120,
      blocks: [
        { id: 'b1', kind: 'APPARATUS', apparatus: 'FX', minutes: 35, routines: [], skills: [] },
        { id: 'b2', kind: 'PREP', categoryId: 'conditioning', title: 'Core', mode: 'TABATA', durationMinutes: 15, items: [] },
        { id: 'b3', kind: 'PREP', categoryId: 'warmup', title: 'Warm-up', mode: 'TIMED', durationMinutes: 20, items: [] },
      ],
    };
    expect(computeSessionCalculatedMinutes(session)).toBe(70);
  });

  it('seeds all 7 built-in prep categories and normalizes legacy CONDITIONING dock button', () => {
    const cats = ensureBuiltinPrepCategories([]);
    expect(cats).toHaveLength(BUILTIN_PREP_CATEGORIES.length);
    expect(cats.map((c) => c.id)).toContain('injury_prevention');

    const dock = normalizeDock(['FX', 'CONDITIONING', 'DAILY_LOG'], 'MAG');
    expect(dock).toEqual(['FX', 'PREP:conditioning', 'DAILY_LOG']);
  });

  it('aggregates physical prep logs by range, delta, duration, and category', () => {
    const cats = ensureBuiltinPrepCategories([]);
    const range = resolveRange('week', { from: '2026-11-27', to: '2026-12-03' }, '2026-12-03');
    const prev = previousRange(range);
    const logs: PrepLog[] = [
      {
        id: 'p1', date: '2026-12-01', loggedAt: '2026-12-01T10:00:00Z',
        categoryId: 'conditioning', title: 'Core', mode: 'TABATA', items: [], durationMinutes: 20,
      },
      {
        id: 'p2', date: '2026-12-03', loggedAt: '2026-12-03T10:00:00Z',
        categoryId: 'conditioning', title: 'Legs', mode: 'CIRCUIT', items: [], durationMinutes: 35,
      },
      {
        id: 'p0', date: '2026-11-24', loggedAt: '2026-11-24T10:00:00Z',
        categoryId: 'warmup', title: 'Warm-up', mode: 'TIMED', items: [], durationMinutes: 15,
      },
    ];

    const stats = prepStats(logs, cats, range, prev);
    expect(stats.totalSessions).toBe(2);
    expect(stats.prevSessions).toBe(1);
    expect(stats.deltaSessions).toBe(1);
    expect(stats.totalMinutes).toBe(55);
    expect([...stats.dates]).toEqual(['2026-12-03', '2026-12-01']);
    const cond = stats.byCategory.find((c) => c.category.id === 'conditioning');
    expect(cond?.count).toBe(2);
    expect(cond?.minutes).toBe(55);
  });
});
