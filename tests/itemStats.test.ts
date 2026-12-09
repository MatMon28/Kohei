import { describe, expect, it } from 'vitest';
import type { PrepLog } from '../src/types';
import type { UAttempt } from '../src/utils/attempts';
import { computeAttemptQuickStats, computePrepPlanQuickStats, filterItemAttempts } from '../src/utils/itemStats';
import { buildTimeBuckets, previousRange, resolveRange } from '../src/utils/stats';

function makeAttempt(overrides: Partial<UAttempt> & { date: string; nailed: boolean }): UAttempt {
  return {
    kind: 'routine',
    id: `${overrides.date}-${Math.random()}`,
    loggedAt: `${overrides.date}T10:00:00.000Z`,
    apparatus: 'FX',
    targetId: 'r1',
    routineType: 'FULL',
    scorable: true,
    ...overrides,
  };
}

function makePrepLog(overrides: Partial<PrepLog> & { date: string }): PrepLog {
  return {
    id: `pl-${overrides.date}-${Math.random()}`,
    loggedAt: `${overrides.date}T11:00:00.000Z`,
    categoryId: 'cat-str',
    planId: 'plan-1',
    title: 'Strength',
    mode: 'SETS_REPS',
    items: [],
    ...overrides,
  };
}

describe('filterItemAttempts', () => {
  const range = resolveRange('week', { from: '', to: '' }, '2026-10-14'); // 2026-10-08 .. 2026-10-14

  it('filters routines by date range, length, and environment', () => {
    const attempts: UAttempt[] = [
      makeAttempt({ date: '2026-10-07', nailed: true, routineType: 'FULL', environmentTag: 'COMP_SURFACE' }), // out of range
      makeAttempt({ date: '2026-10-10', nailed: true, routineType: 'FULL', environmentTag: 'COMP_SURFACE' }),
      makeAttempt({ date: '2026-10-11', nailed: false, routineType: 'HALF', environmentTag: 'COMP_SURFACE' }),
      makeAttempt({ date: '2026-10-12', nailed: true, routineType: 'FULL', environmentTag: 'SOFT_MAT' }),
      makeAttempt({ date: '2026-10-13', nailed: true, routineType: 'LONG' }),
    ];

    expect(filterItemAttempts(attempts, range)).toHaveLength(4);
    expect(filterItemAttempts(attempts, range, { lengths: ['FULL'] })).toHaveLength(2);
    expect(filterItemAttempts(attempts, range, { environments: ['COMP_SURFACE'] })).toHaveLength(2);
    expect(filterItemAttempts(attempts, range, { lengths: ['FULL'], environments: ['COMP_SURFACE'] })).toHaveLength(1);
  });

  it('filters vaults and skills by environment without dropping them on length filter', () => {
    const vaultAttempts: UAttempt[] = [
      makeAttempt({ kind: 'vault', apparatus: 'VT', date: '2026-10-10', nailed: true, routineType: undefined, environmentTag: 'COMP_SURFACE' }),
      makeAttempt({ kind: 'vault', apparatus: 'VT', date: '2026-10-11', nailed: false, routineType: undefined, environmentTag: 'FOAM_PIT' }),
    ];
    const skillAttempts: UAttempt[] = [
      makeAttempt({ kind: 'skill', apparatus: 'HB', date: '2026-10-10', nailed: true, routineType: undefined, environmentTag: 'FOAM_PIT', scorable: false }),
      makeAttempt({ kind: 'skill', apparatus: 'HB', date: '2026-10-11', nailed: true, routineType: undefined, environmentTag: 'SPOTTED', scorable: false }),
    ];

    expect(filterItemAttempts(vaultAttempts, range, { lengths: ['FULL'], environments: ['COMP_SURFACE'] })).toHaveLength(1);
    expect(filterItemAttempts(skillAttempts, range, { environments: ['FOAM_PIT', 'SPOTTED'] })).toHaveLength(2);
    expect(filterItemAttempts(skillAttempts, range, { environments: ['SPOTTED'] })).toHaveLength(1);
  });
});

describe('computeAttemptQuickStats', () => {
  const range = resolveRange('week', { from: '', to: '' }, '2026-10-14'); // Oct 8..14
  const compRange = previousRange(range); // Oct 1..7
  const buckets = buildTimeBuckets(range.days).buckets;
  const compBuckets = buildTimeBuckets(compRange.days).buckets;

  it('computes hit %, avg rating, stuck %, deltas, environment breakdown, and switchable series', () => {
    const attempts: UAttempt[] = [
      // Previous period (Oct 1..7): 1/2 = 50% hit, avg rating 3.0, stuck 0/2 = 0%
      makeAttempt({ date: '2026-10-02', nailed: true, execution: 4, landing: 'SMALL_STEP', environmentTag: 'COMP_SURFACE' }),
      makeAttempt({ date: '2026-10-04', nailed: false, execution: 2, landing: 'FALL', environmentTag: 'SOFT_MAT' }),
      // Current period (Oct 8..14): 3/4 = 75% hit, avg rating (5+4+3)/3 = 4.0, stuck 2/3 = 67%
      makeAttempt({ date: '2026-10-09', nailed: true, execution: 5, landing: 'STUCK', environmentTag: 'COMP_SURFACE' }),
      makeAttempt({ date: '2026-10-09', nailed: true, execution: 4, landing: 'STUCK', environmentTag: 'COMP_SURFACE' }),
      makeAttempt({ date: '2026-10-12', nailed: true, execution: 3, landing: 'SMALL_STEP', environmentTag: 'SOFT_MAT' }),
      makeAttempt({ date: '2026-10-14', nailed: false, environmentTag: 'SOFT_MAT' }),
    ];

    const stats = computeAttemptQuickStats(attempts, range, compRange, buckets, compBuckets);
    expect(stats.nailed).toBe(3);
    expect(stats.total).toBe(4);
    expect(stats.pct).toBe(75);
    expect(stats.avgRating).toBe(4);
    expect(stats.ratingCount).toBe(3);
    expect(stats.stuckCount).toBe(2);
    expect(stats.landedCount).toBe(3);
    expect(stats.stuckPct).toBe(67);

    expect(stats.deltas).toEqual({
      pct: 25,
      avgRating: 1,
      stuckPct: 67,
    });

    expect(stats.byEnvironment).toEqual([
      { env: 'COMP_SURFACE', nailed: 2, total: 2, pct: 100 },
      { env: 'SOFT_MAT', nailed: 1, total: 2, pct: 50 },
    ]);

    // Bucket indices in Oct 8..14: 0=8, 1=9, 2=10, 3=11, 4=12, 5=13, 6=14
    expect(stats.chartSeriesByMetric.hit.values).toEqual([null, 100, null, null, 100, null, 0]);
    expect(stats.chartSeriesByMetric.hit.compareValues).toEqual([null, 100, null, 0, null, null, null]);
    expect(stats.chartSeriesByMetric.rating?.values).toEqual([null, 4.5, null, null, 3, null, null]);
    expect(stats.chartSeriesByMetric.rating?.compareValues).toEqual([null, 4, null, 2, null, null, null]);
    expect(stats.chartSeriesByMetric.stuck?.values).toEqual([null, 100, null, null, 0, null, null]);
    expect(stats.chartSeriesByMetric.stuck?.compareValues).toEqual([null, 0, null, 0, null, null, null]);
  });

  it('omits rating and stuck series for non-scorable or unrated items and handles empty ranges cleanly', () => {
    const olderOnly: UAttempt[] = [
      makeAttempt({ kind: 'skill', scorable: false, date: '2026-10-03', nailed: true }),
    ];

    const emptyInRange = computeAttemptQuickStats(olderOnly, range, compRange, buckets, compBuckets);
    expect(emptyInRange.total).toBe(0);
    expect(emptyInRange.pct).toBeNull();
    expect(emptyInRange.avgRating).toBeNull();
    expect(emptyInRange.stuckPct).toBeNull();
    expect(emptyInRange.deltas).toEqual({ pct: null, avgRating: null, stuckPct: null });
    expect(emptyInRange.chartSeriesByMetric.rating).toBeNull();
    expect(emptyInRange.chartSeriesByMetric.stuck).toBeNull();

    const zeroEver = computeAttemptQuickStats([], range, null, buckets, null);
    expect(zeroEver.total).toBe(0);
    expect(zeroEver.pct).toBeNull();
    expect(zeroEver.byEnvironment).toEqual([]);
    expect(zeroEver.chartSeriesByMetric.hit.values.every((v) => v === null)).toBe(true);
    expect(zeroEver.chartSeriesByMetric.hit.compareValues).toBeNull();
  });
});

describe('computePrepPlanQuickStats', () => {
  const range = resolveRange('week', { from: '', to: '' }, '2026-10-14'); // Oct 8..14
  const compRange = previousRange(range); // Oct 1..7
  const buckets = buildTimeBuckets(range.days).buckets;
  const compBuckets = buildTimeBuckets(compRange.days).buckets;

  it('aggregates SETS_REPS completion, sessions, duration, deltas, series, and per-exercise weights & achieved amounts', () => {
    const logs: PrepLog[] = [
      // Previous week: 1 session, 50% completion
      makePrepLog({
        date: '2026-10-03',
        durationMinutes: 20,
        items: [
          {
            id: 'ex1',
            name: 'Weighted Pull-ups',
            sets: [
              { reps: 8, weightKg: 5, status: 'DONE', achievedReps: 8 },
              { reps: 8, weightKg: 5, status: 'FAILED', achievedReps: 0 },
            ],
          },
        ],
      }),
      // Current week session 1 (Oct 9): 100% completion, +10kg override, 10 reps, 45s hold
      makePrepLog({
        date: '2026-10-09',
        durationMinutes: 30,
        items: [
          {
            id: 'ex1',
            name: 'Weighted Pull-ups',
            sets: [
              { reps: 8, weightKg: 5, actualWeightKg: 10, status: 'DONE', achievedReps: 10 },
              { reps: 8, weightKg: 5, status: 'DONE', achievedReps: 8 },
            ],
          },
          {
            id: 'ex2',
            name: 'L-Sit Hold',
            sets: [
              { holdSeconds: 30, status: 'DONE', achievedHoldSeconds: 45 },
              { holdSeconds: 30, status: 'SKIPPED', achievedHoldSeconds: 0 },
            ],
          },
        ],
      }),
      // Current week session 2 (Oct 12): 50% completion on ex1 (+5kg, 6 reps), 100% on ex2 (35s)
      makePrepLog({
        date: '2026-10-12',
        durationMinutes: 20,
        items: [
          {
            id: 'ex1',
            name: 'Weighted Pull-ups',
            sets: [
              { reps: 8, weightKg: 5, status: 'DONE', achievedReps: 8 },
              { reps: 8, weightKg: -5, status: 'FAILED', achievedReps: 4 },
            ],
          },
          {
            id: 'ex2',
            name: 'L-Sit Hold',
            sets: [
              { holdSeconds: 30, status: 'DONE', achievedHoldSeconds: 35 },
            ],
          },
        ],
      }),
    ];

    const stats = computePrepPlanQuickStats(logs, range, compRange, buckets, compBuckets);
    expect(stats.sessionsCount).toBe(2);
    expect(stats.totalMinutes).toBe(50);
    expect(stats.avgMinutes).toBe(25);
    expect(stats.hasTrackedSets).toBe(true);
    // Session 1: 3/4 sets = 75%; Session 2: (1 + 4/8 + 1) / 3 = 2.5/3 = 83%; avg(75, 83) = 79%
    expect(stats.avgCompletionPct).toBe(79);
    expect(stats.deltas).toEqual({
      sessions: 1,
      completionPct: 29, // 79 - 50
    });

    expect(stats.chartSeriesByMetric.completion?.values).toEqual([null, 75, null, null, 83, null, null]);
    expect(stats.chartSeriesByMetric.completion?.compareValues).toEqual([null, null, 50, null, null, null, null]);
    expect(stats.chartSeriesByMetric.sessions.values).toEqual([0, 1, 0, 0, 1, 0, 0]);
    expect(stats.chartSeriesByMetric.sessions.compareValues).toEqual([0, 0, 1, 0, 0, 0, 0]);

    expect(stats.byExercise).toHaveLength(2);
    expect(stats.byExercise[0]).toEqual({
      key: 'weighted pull-ups',
      name: 'Weighted Pull-ups',
      completionPct: 88, // (1 + 1 + 1 + 0.5) / 4 = 87.5 -> 88
      maxWeightKg: 10,
      latestWeightKg: -5,
      bestAchieved: 10,
      latestAchieved: 4,
      achievedUnit: 'reps',
    });
    expect(stats.byExercise[1]).toEqual({
      key: 'l-sit hold',
      name: 'L-Sit Hold',
      completionPct: 67, // (1 + 0 + 1) / 3 = 66.67 -> 67
      maxWeightKg: null,
      latestWeightKg: null,
      bestAchieved: 45,
      latestAchieved: 35,
      achievedUnit: 's',
    });
  });

  it('handles non-SETS_REPS plans and empty ranges without tracked sets', () => {
    const simpleLogs: PrepLog[] = [
      makePrepLog({
        date: '2026-10-10',
        mode: 'TABATA',
        durationMinutes: 15,
        items: [{ id: 'i1', name: 'Burpees' }],
      }),
      makePrepLog({
        date: '2026-10-12',
        mode: 'TABATA',
        durationMinutes: 25,
        items: [{ id: 'i1', name: 'Burpees' }],
      }),
    ];

    const stats = computePrepPlanQuickStats(simpleLogs, range, compRange, buckets, compBuckets);
    expect(stats.hasTrackedSets).toBe(false);
    expect(stats.avgCompletionPct).toBeNull();
    expect(stats.sessionsCount).toBe(2);
    expect(stats.totalMinutes).toBe(40);
    expect(stats.avgMinutes).toBe(20);
    expect(stats.deltas).toEqual({ sessions: 2, completionPct: null });
    expect(stats.chartSeriesByMetric.completion).toBeNull();
    expect(stats.chartSeriesByMetric.sessions.values).toEqual([0, 0, 1, 0, 1, 0, 0]);
    expect(stats.byExercise).toEqual([]);

    const emptyRangeStats = computePrepPlanQuickStats(simpleLogs, compRange, null, compBuckets, null);
    expect(emptyRangeStats.sessionsCount).toBe(0);
    expect(emptyRangeStats.totalMinutes).toBe(0);
    expect(emptyRangeStats.avgMinutes).toBe(0);
    expect(emptyRangeStats.deltas).toEqual({ sessions: null, completionPct: null });
  });
});
