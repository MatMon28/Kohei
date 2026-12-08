import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import type { PrepLog, TrainingDayMeta } from '../src/types';
import type { UAttempt } from '../src/utils/attempts';
import { rangeDays, shiftDay } from '../src/utils/dates';
import {
  bucketPrepCompletion,
  bucketRates,
  buildTimeBuckets,
  prepBucketSeries,
  shiftedRange,
  trainingTimeBars,
  wellnessBucketed,
} from '../src/utils/stats';

function makeAttempt(date: string, nailed: boolean, id = `${date}-${Math.random()}`): UAttempt {
  return {
    kind: 'routine',
    id,
    date,
    loggedAt: `${date}T10:00:00.000Z`,
    apparatus: 'FX',
    targetId: 'r1',
    routineType: 'FULL',
    nailed,
    scorable: true,
  };
}

function makePrepLog(date: string, id: string, pctSets?: Array<'DONE' | 'FAILED'>): PrepLog {
  if (!pctSets) {
    return {
      id,
      date,
      loggedAt: `${date}T11:00:00.000Z`,
      categoryId: 'cat-flex',
      title: 'Mobility',
      mode: 'SIMPLE',
      items: [{ id: 'i1', name: 'Splits', durationSeconds: 60 }],
    };
  }
  return {
    id,
    date,
    loggedAt: `${date}T11:00:00.000Z`,
    categoryId: 'cat-str',
    title: 'Strength',
    mode: 'SETS_REPS',
    items: [
      {
        id: 'i1',
        name: 'Pull-ups',
        sets: pctSets.map((status) => ({
          reps: 10,
          status,
          achievedReps: status === 'DONE' ? 10 : 0,
        })),
      },
    ],
  };
}

describe('buildTimeBuckets', () => {
  it('returns empty daily buckets for empty days', () => {
    expect(buildTimeBuckets([])).toEqual({ granularity: 'daily', buckets: [] });
  });

  it('uses daily granularity for 7 days and up to 31 days', () => {
    const days7 = rangeDays('2026-10-01', '2026-10-07');
    const res7 = buildTimeBuckets(days7);
    expect(res7.granularity).toBe('daily');
    expect(res7.buckets).toHaveLength(7);
    expect(res7.buckets[0]).toEqual({
      key: '2026-10-01',
      from: '2026-10-01',
      to: '2026-10-01',
      days: ['2026-10-01'],
    });

    const days31 = rangeDays('2026-10-01', '2026-10-31');
    expect(buildTimeBuckets(days31).granularity).toBe('daily');
  });

  it('uses weekly granularity for 45 days (and 32..120 boundary)', () => {
    const start = '2026-09-01';
    const days32 = rangeDays(start, shiftDay(start, 31));
    expect(buildTimeBuckets(days32).granularity).toBe('weekly');

    const days45 = rangeDays(start, shiftDay(start, 44));
    const res45 = buildTimeBuckets(days45);
    expect(res45.granularity).toBe('weekly');
    expect(res45.buckets).toHaveLength(7);
    expect(res45.buckets[0].days).toHaveLength(7);
    expect(res45.buckets[0].from).toBe('2026-09-01');
    expect(res45.buckets[0].to).toBe('2026-09-07');
    expect(res45.buckets[6].days).toHaveLength(3);
    expect(res45.buckets[6].to).toBe(days45[44]);

    const days120 = rangeDays(start, shiftDay(start, 119));
    expect(buildTimeBuckets(days120).granularity).toBe('weekly');
  });

  it('uses monthly granularity for 150 days (and > 120 boundary)', () => {
    const start = '2026-01-10';
    const days121 = rangeDays(start, shiftDay(start, 120));
    expect(buildTimeBuckets(days121).granularity).toBe('monthly');

    const days150 = rangeDays(start, shiftDay(start, 149));
    const res150 = buildTimeBuckets(days150);
    expect(res150.granularity).toBe('monthly');
    expect(res150.buckets.map((b) => b.key)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
    ]);
    expect(res150.buckets[0].from).toBe('2026-01-10');
    expect(res150.buckets[0].to).toBe('2026-01-31');
    expect(res150.buckets[0].days).toHaveLength(22);
    expect(res150.buckets[5].to).toBe(days150[149]);
  });
});

describe('shiftedRange', () => {
  it('preserves exact day length and handles 1-day minimum', () => {
    const r14 = shiftedRange('2026-05-10', 14);
    expect(r14.from).toBe('2026-05-10');
    expect(r14.to).toBe('2026-05-23');
    expect(r14.days).toHaveLength(14);

    const r1 = shiftedRange('2026-05-10', 1);
    expect(r1).toEqual({ from: '2026-05-10', to: '2026-05-10', days: ['2026-05-10'] });

    const r0 = shiftedRange('2026-05-10', 0);
    expect(r0.days).toHaveLength(1);
  });
});

describe('bucketRates & prep bucket series', () => {
  it('computes nailed % per bucket, returns null for empty buckets, and aggregates multi-day buckets', () => {
    const days = rangeDays('2026-08-01', shiftDay('2026-08-01', 34)); // 35 days -> 5 weekly buckets
    const { buckets } = buildTimeBuckets(days);
    const attempts = [
      makeAttempt('2026-08-01', true),
      makeAttempt('2026-08-03', false),
      makeAttempt('2026-08-05', true), // bucket 0: 2/3 = 67%
      // bucket 1 empty -> null
      makeAttempt('2026-08-15', true),
      makeAttempt('2026-08-16', true), // bucket 2: 2/2 = 100%
    ];
    expect(bucketRates(attempts, buckets)).toEqual([67, null, 100, null, null]);
  });

  it('computes bucketPrepCompletion and prepBucketSeries for completion vs sessions fallback', () => {
    const days = rangeDays('2026-10-01', '2026-10-03');
    const { buckets } = buildTimeBuckets(days);

    const trackedLogs: PrepLog[] = [
      makePrepLog('2026-10-01', 'p1', ['DONE', 'DONE']), // 100%
      makePrepLog('2026-10-01', 'p2', ['DONE', 'FAILED']), // 50% -> avg 75%
      makePrepLog('2026-10-03', 'p3', ['FAILED', 'FAILED']), // 0%
    ];
    expect(bucketPrepCompletion(trackedLogs, buckets)).toEqual([75, null, 0]);
    expect(prepBucketSeries(trackedLogs, buckets)).toEqual({
      mode: 'completion',
      values: [75, null, 0],
    });

    const untrackedLogs: PrepLog[] = [
      makePrepLog('2026-10-01', 's1'),
      makePrepLog('2026-10-01', 's2'),
      makePrepLog('2026-10-03', 's3'),
    ];
    expect(prepBucketSeries(untrackedLogs, buckets)).toEqual({
      mode: 'sessions',
      values: [2, 0, 1],
    });

    expect(prepBucketSeries([], buckets)).toEqual({
      mode: 'sessions',
      values: [null, null, null],
    });
  });
});

describe('wellnessBucketed', () => {
  it('computes exact period averages across logged days and builds soreness matrix sorted by count', () => {
    const start = '2026-09-01';
    const days = rangeDays(start, shiftDay(start, 34)); // 35 days -> 5 weekly buckets
    const range = { from: start, to: days[days.length - 1], days };
    const { buckets } = buildTimeBuckets(days);

    const state = emptyState();
    state.dayMeta = [
      // Week 1: 2 logged days
      { date: '2026-09-01', energyBefore: 4, satisfaction: 5, soreness: 2, sorenessAreas: ['WRISTS', 'SHOULDERS'] },
      { date: '2026-09-03', energyBefore: 2, satisfaction: 3, soreness: 4, sorenessAreas: ['WRISTS', 'Custom calf'] },
      // Week 2: no logs
      // Week 3: 1 logged day
      { date: '2026-09-16', energyBefore: 5, satisfaction: 4, soreness: 5, sorenessAreas: ['SHOULDERS', 'WRISTS', 'ANKLES'] },
      // Week 4: 1 logged day with sorenessAreas but no soreness rating
      { date: '2026-09-23', sorenessAreas: ['WRISTS'] },
    ];

    const result = wellnessBucketed(state, range, buckets);

    // Exact arithmetic averages across all logged days in range.days:
    // energy: (4 + 2 + 5) / 3 = 3.666 -> 3.7
    // satisfaction: (5 + 3 + 4) / 3 = 4
    // soreness: (2 + 4 + 5) / 3 = 3.666 -> 3.7
    expect(result.averages).toEqual({ energy: 3.7, satisfaction: 4, soreness: 3.7 });
    expect(result.energy).toEqual([3, null, 5, null, null]);
    expect(result.satisfaction).toEqual([4, null, 4, null, null]);
    expect(result.soreness).toEqual([3, null, 5, null, null]);

    // Frequency order: WRISTS (4), SHOULDERS (2), ANKLES (1), Custom calf (1) (tie broken alphabetically)
    expect(result.sorenessRows.map((r) => ({ area: r.area, count: r.count }))).toEqual([
      { area: 'WRISTS', count: 4 },
      { area: 'SHOULDERS', count: 2 },
      { area: 'ANKLES', count: 1 },
      { area: 'Custom calf', count: 1 },
    ]);

    expect(result.sorenessRows[0]).toEqual({
      area: 'WRISTS',
      count: 4,
      cells: [4, 0, 5, 1, 0],
      coAreas: [['SHOULDERS', 'Custom calf'], [], ['SHOULDERS', 'ANKLES'], [], []],
    });
    expect(result.sorenessRows[1]).toEqual({
      area: 'SHOULDERS',
      count: 2,
      cells: [2, 0, 5, 0, 0],
      coAreas: [['WRISTS'], [], ['WRISTS', 'ANKLES'], [], []],
    });
  });
});

describe('trainingTimeBars', () => {
  it('divides avgDay only by training days with logged time and avgWeek by weeks in range', () => {
    const metas: TrainingDayMeta[] = [
      // Training day 1 (per-apparatus durations)
      { date: '2026-10-01', totalDurationMinutes: 90, apparatusDurations: { FX: 40, PH: 50 } },
      // Rest / wellness-only day (0 logged time -> must be ignored in trainingDaysCount)
      { date: '2026-10-02', energyBefore: 4, totalDurationMinutes: 0, apparatusDurations: {} },
      // Training day 2 (totalDurationMinutes only)
      { date: '2026-10-03', totalDurationMinutes: 60 },
      // Training day 3 (apparatusDurations only, no totalDurationMinutes)
      { date: '2026-10-04', apparatusDurations: { FX: 20 } },
    ];

    const totalMode = trainingTimeBars(metas, ['FX', 'PH', 'SR'], 14, 'total');
    expect(totalMode.trainingDaysCount).toBe(3);
    expect(totalMode.weeksCount).toBe(2);
    expect(totalMode.bars).toEqual([
      { apparatus: 'FX', totalMinutes: 60, displayMinutes: 60, daysLoggedOnApparatus: 2 },
      { apparatus: 'PH', totalMinutes: 50, displayMinutes: 50, daysLoggedOnApparatus: 1 },
      { apparatus: 'SR', totalMinutes: 0, displayMinutes: 0, daysLoggedOnApparatus: 0 },
    ]);

    const avgDayMode = trainingTimeBars(metas, ['FX', 'PH', 'SR'], 14, 'avgDay');
    expect(avgDayMode.bars).toEqual([
      { apparatus: 'FX', totalMinutes: 60, displayMinutes: 20, daysLoggedOnApparatus: 2 }, // 60 / 3
      { apparatus: 'PH', totalMinutes: 50, displayMinutes: 17, daysLoggedOnApparatus: 1 }, // Math.round(50 / 3)
      { apparatus: 'SR', totalMinutes: 0, displayMinutes: 0, daysLoggedOnApparatus: 0 },
    ]);

    const avgWeekMode = trainingTimeBars(metas, ['FX', 'PH', 'SR'], 14, 'avgWeek');
    expect(avgWeekMode.bars).toEqual([
      { apparatus: 'FX', totalMinutes: 60, displayMinutes: 30, daysLoggedOnApparatus: 2 }, // 60 / 2
      { apparatus: 'PH', totalMinutes: 50, displayMinutes: 25, daysLoggedOnApparatus: 1 }, // 50 / 2
      { apparatus: 'SR', totalMinutes: 0, displayMinutes: 0, daysLoggedOnApparatus: 0 },
    ]);

    const emptyAvgDay = trainingTimeBars([], ['FX'], 3, 'avgDay');
    expect(emptyAvgDay.trainingDaysCount).toBe(0);
    expect(emptyAvgDay.weeksCount).toBe(1);
    expect(emptyAvgDay.bars[0].displayMinutes).toBe(0);
  });
});
