import type { AppState, Apparatus, PrepCategory, PrepLog, RoutineType, TrainingDayMeta } from '../types';
import { computePrepCompletionPct } from './prep';
import type { UAttempt } from './attempts';
import { rangeDays, shiftDay } from './dates';

export type Timeframe = 'week' | 'month' | 'custom';

export interface StatsFilters {
  /** Empty = every length. */
  lengths: RoutineType[];
  /** Empty = every skill. */
  skillIds: string[];
  context: 'ALL' | 'INDIVIDUAL' | 'TEAM';
}

export interface StatsRange { from: string; to: string; days: string[] }

/** Week = the last 7 days, Month = the last 30 days (both include today), Custom = the chosen dates. */
export function resolveRange(timeframe: Timeframe, custom: { from: string; to: string }, today: string): StatsRange {
  if (timeframe === 'custom') {
    const from = custom.from <= custom.to ? custom.from : custom.to;
    const to = custom.from <= custom.to ? custom.to : custom.from;
    return { from, to, days: rangeDays(from, to) };
  }
  const from = shiftDay(today, timeframe === 'week' ? -6 : -29);
  return { from, to: today, days: rangeDays(from, today) };
}

/** The period of the same length immediately before `range` (comparison overlay). */
export function previousRange(range: StatsRange): StatsRange {
  const to = shiftDay(range.from, -1);
  const from = shiftDay(to, -(range.days.length - 1));
  return { from, to, days: rangeDays(from, to) };
}

/** A range of `lengthDays` starting at `startDate`. */
export function shiftedRange(startDate: string, lengthDays: number): StatsRange {
  const to = shiftDay(startDate, Math.max(1, lengthDays) - 1);
  return { from: startDate, to, days: rangeDays(startDate, to) };
}

export type BucketGranularity = 'daily' | 'weekly' | 'monthly';

export interface TimeBucket {
  key: string;
  from: string;
  to: string;
  days: string[];
}

/**
 * Adaptive time bucketing:
 * - <= 31 days -> daily
 * - 32..120 days -> weekly (chunks of 7 consecutive days)
 * - > 120 days -> monthly (`YYYY-MM`)
 */
export function buildTimeBuckets(days: string[]): { granularity: BucketGranularity; buckets: TimeBucket[] } {
  if (days.length === 0) return { granularity: 'daily', buckets: [] };
  if (days.length <= 31) {
    return {
      granularity: 'daily',
      buckets: days.map((day) => ({ key: day, from: day, to: day, days: [day] })),
    };
  }
  if (days.length <= 120) {
    const buckets: TimeBucket[] = [];
    for (let i = 0; i < days.length; i += 7) {
      const chunk = days.slice(i, i + 7);
      buckets.push({ key: chunk[0], from: chunk[0], to: chunk[chunk.length - 1], days: chunk });
    }
    return { granularity: 'weekly', buckets };
  }
  const byMonth = new Map<string, string[]>();
  for (const day of days) {
    const month = day.slice(0, 7);
    let list = byMonth.get(month);
    if (!list) {
      list = [];
      byMonth.set(month, list);
    }
    list.push(day);
  }
  const buckets: TimeBucket[] = [];
  for (const [month, monthDays] of byMonth.entries()) {
    buckets.push({
      key: month,
      from: monthDays[0],
      to: monthDays[monthDays.length - 1],
      days: monthDays,
    });
  }
  return { granularity: 'monthly', buckets };
}

const inRange = (day: string, range: StatsRange): boolean => day >= range.from && day <= range.to;

export interface Rate { nailed: number; total: number; pct: number | null }

export function rate(list: UAttempt[]): Rate {
  const nailed = list.reduce((sum, a) => sum + (a.nailed ? 1 : 0), 0);
  return { nailed, total: list.length, pct: list.length ? Math.round((nailed / list.length) * 100) : null };
}

function groupByDate<T extends { date: string }>(items: readonly T[]): Map<string, T[]> {
  const byDay = new Map<string, T[]>();
  for (const item of items) {
    let bucket = byDay.get(item.date);
    if (!bucket) {
      bucket = [];
      byDay.set(item.date, bucket);
    }
    bucket.push(item);
  }
  return byDay;
}

/** Nailed % per time bucket (null if no attempts in that bucket). */
export function bucketRates(list: UAttempt[], buckets: TimeBucket[]): Array<number | null> {
  const byDay = groupByDate(list);
  return buckets.map((bucket) => {
    let nailed = 0;
    let total = 0;
    for (const day of bucket.days) {
      for (const a of byDay.get(day) ?? []) {
        total += 1;
        if (a.nailed) nailed += 1;
      }
    }
    return total > 0 ? Math.round((nailed / total) * 100) : null;
  });
}

/** Average Prep completion % per time bucket (null if no tracked logs in that bucket). */
export function bucketPrepCompletion(logs: PrepLog[], buckets: TimeBucket[]): Array<number | null> {
  const byDay = groupByDate(logs);
  return buckets.map((bucket) => {
    let pctSum = 0;
    let tracked = 0;
    for (const day of bucket.days) {
      for (const log of byDay.get(day) ?? []) {
        const pct = computePrepCompletionPct(log.items);
        if (pct !== undefined) {
          pctSum += pct;
          tracked += 1;
        }
      }
    }
    return tracked > 0 ? Math.round(pctSum / tracked) : null;
  });
}

export interface PrepBucketSeries {
  mode: 'completion' | 'sessions';
  values: Array<number | null>;
}

/**
 * Bucketed Prep trend: uses average completion % when any tracked `SETS_REPS` log exists in the buckets,
 * otherwise falls back to session counts per bucket so non-`SETS_REPS` categories still plot meaningfully.
 */
export function prepBucketSeries(logs: PrepLog[], buckets: TimeBucket[]): PrepBucketSeries {
  const completion = bucketPrepCompletion(logs, buckets);
  if (completion.some((v) => v !== null)) {
    return { mode: 'completion', values: completion };
  }
  const byDay = groupByDate(logs);
  const counts = buckets.map((bucket) => bucket.days.reduce((sum, day) => sum + (byDay.get(day)?.length ?? 0), 0));
  if (counts.some((c) => c > 0)) {
    return { mode: 'sessions', values: counts };
  }
  return { mode: 'sessions', values: buckets.map(() => null) };
}

export function splitAttempts(list: UAttempt[], filters: StatsFilters): { routines: UAttempt[]; skills: UAttempt[] } {
  const routines = list.filter((a) => a.kind !== 'skill' && (a.kind !== 'routine' || !filters.lengths.length || filters.lengths.includes(a.routineType ?? 'FULL')));
  const skills = list.filter((a) => a.kind === 'skill' && (!filters.skillIds.length || filters.skillIds.includes(a.targetId)));
  return { routines, skills };
}

export interface TimeStats { total: number; perApparatus: Array<{ apparatus: Apparatus; minutes: number }>; unassigned: number; daysLogged: number }

/** Training duration from the daily logs. A day without a whole-session value counts its per-apparatus minutes. */
export function trainingTime(metas: TrainingDayMeta[], apparatusList: Apparatus[], only: Apparatus | 'ALL'): TimeStats {
  const sums = new Map<Apparatus, number>();
  let total = 0;
  let assigned = 0;
  let daysLogged = 0;
  for (const meta of metas) {
    const entries = Object.entries(meta.apparatusDurations ?? {}) as Array<[Apparatus, number]>;
    const perDay = entries.reduce((sum, [, minutes]) => sum + minutes, 0);
    if (only === 'ALL') {
      const dayTotal = meta.totalDurationMinutes ?? perDay;
      if (!dayTotal) continue;
      total += dayTotal;
      assigned += Math.min(perDay, dayTotal);
    } else {
      const minutes = meta.apparatusDurations?.[only];
      if (!minutes) continue;
      total += minutes;
      assigned += minutes;
    }
    daysLogged += 1;
    for (const [apparatus, minutes] of entries) sums.set(apparatus, (sums.get(apparatus) ?? 0) + minutes);
  }
  const perApparatus = apparatusList.filter((apparatus) => only === 'ALL' || apparatus === only).map((apparatus) => ({ apparatus, minutes: sums.get(apparatus) ?? 0 }));
  return { total, perApparatus, unassigned: Math.max(0, total - assigned), daysLogged };
}

export type TimeDisplayMode = 'total' | 'avgDay' | 'avgWeek';

export interface ApparatusTimeBar {
  apparatus: Apparatus;
  totalMinutes: number;
  displayMinutes: number;
  daysLoggedOnApparatus: number;
}

export interface TrainingTimeChartStats {
  trainingDaysCount: number;
  weeksCount: number;
  bars: ApparatusTimeBar[];
}

/**
 * Per-apparatus training time breakdown supporting Total, Avg across training days only,
 * and Avg per week across the full selected range.
 */
export function trainingTimeBars(
  metas: TrainingDayMeta[],
  apparatusList: Apparatus[],
  rangeDaysCount: number,
  mode: TimeDisplayMode,
): TrainingTimeChartStats {
  let trainingDaysCount = 0;
  for (const meta of metas) {
    const hasApparatusTime = Object.values(meta.apparatusDurations ?? {}).some((minutes) => (minutes ?? 0) > 0);
    if ((meta.totalDurationMinutes ?? 0) > 0 || hasApparatusTime) {
      trainingDaysCount += 1;
    }
  }
  const weeksCount = Math.max(1, Math.round((rangeDaysCount / 7) * 10) / 10);
  const bars: ApparatusTimeBar[] = apparatusList.map((apparatus) => {
    let totalMinutes = 0;
    let daysLoggedOnApparatus = 0;
    for (const meta of metas) {
      const minutes = meta.apparatusDurations?.[apparatus] ?? 0;
      if (minutes > 0) {
        totalMinutes += minutes;
        daysLoggedOnApparatus += 1;
      }
    }
    const displayMinutes = mode === 'total'
      ? totalMinutes
      : mode === 'avgDay'
        ? (trainingDaysCount > 0 ? Math.round(totalMinutes / trainingDaysCount) : 0)
        : Math.round(totalMinutes / weeksCount);
    return { apparatus, totalMinutes, displayMinutes, daysLoggedOnApparatus };
  });
  return { trainingDaysCount, weeksCount, bars };
}

export function sorenessAreaLabel(area: string, builtInLabels: Record<string, string>): string {
  return builtInLabels[area] ?? area;
}

export interface WellnessStats {
  energy: Array<number | null>; satisfaction: Array<number | null>; soreness: Array<number | null>;
  averages: { energy: number | null; satisfaction: number | null; soreness: number | null };
  areas: Array<{ area: string; count: number }>;
}

const average = (values: Array<number | null>): number | null => {
  const known = values.filter((value): value is number => value !== null);
  return known.length ? Math.round((known.reduce((sum, value) => sum + value, 0) / known.length) * 10) / 10 : null;
};

export function wellness(state: AppState, range: StatsRange, dayMetaByDate?: ReadonlyMap<string, TrainingDayMeta>): WellnessStats {
  const byDay = dayMetaByDate ?? new Map(state.dayMeta.map((meta) => [meta.date, meta]));
  const series = (pick: (meta: TrainingDayMeta) => number | undefined) => range.days.map((day) => { const meta = byDay.get(day); return meta ? pick(meta) ?? null : null; });
  const energy = series((meta) => meta.energyBefore);
  const satisfaction = series((meta) => meta.satisfaction);
  const soreness = series((meta) => meta.soreness);
  const counts = new Map<string, number>();
  for (const day of range.days) for (const area of byDay.get(day)?.sorenessAreas ?? []) counts.set(area, (counts.get(area) ?? 0) + 1);
  return {
    energy, satisfaction, soreness,
    averages: { energy: average(energy), satisfaction: average(satisfaction), soreness: average(soreness) },
    areas: [...counts.entries()].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count),
  };
}

export interface SorenessMatrixRow {
  area: string;
  count: number;
  /** Max soreness (1..5) in each bucket when this area was logged, or 0 if not logged. */
  cells: number[];
  /** Other areas logged on the same days in each bucket. */
  coAreas: string[][];
}

export interface BucketedWellnessStats {
  averages: { energy: number | null; satisfaction: number | null; soreness: number | null };
  energy: Array<number | null>;
  satisfaction: Array<number | null>;
  soreness: Array<number | null>;
  sorenessRows: SorenessMatrixRow[];
}

/**
 * Bucketed wellness series and area × bucket soreness matrix.
 * `averages` are always exact arithmetic averages over all logged days in `range.days` (1 decimal).
 */
export function wellnessBucketed(
  state: Pick<AppState, 'dayMeta'>,
  range: StatsRange,
  buckets: TimeBucket[] = buildTimeBuckets(range.days).buckets,
  dayMetaByDate?: ReadonlyMap<string, TrainingDayMeta>,
): BucketedWellnessStats {
  const byDay = dayMetaByDate ?? new Map(state.dayMeta.map((meta) => [meta.date, meta]));
  const pickRange = (pick: (meta: TrainingDayMeta) => number | undefined) =>
    range.days.map((day) => {
      const meta = byDay.get(day);
      return meta ? pick(meta) ?? null : null;
    });
  const pickBucketed = (pick: (meta: TrainingDayMeta) => number | undefined) =>
    buckets.map((bucket) => average(bucket.days.map((day) => {
      const meta = byDay.get(day);
      return meta ? pick(meta) ?? null : null;
    })));

  const averages = {
    energy: average(pickRange((m) => m.energyBefore)),
    satisfaction: average(pickRange((m) => m.satisfaction)),
    soreness: average(pickRange((m) => m.soreness)),
  };

  const areaCounts = new Map<string, number>();
  for (const day of range.days) {
    const areas = byDay.get(day)?.sorenessAreas;
    if (!areas?.length) continue;
    for (const area of new Set(areas)) {
      areaCounts.set(area, (areaCounts.get(area) ?? 0) + 1);
    }
  }

  const sortedAreas = [...areaCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const sorenessRows: SorenessMatrixRow[] = sortedAreas.map(([area, count]) => {
    const cells: number[] = [];
    const coAreas: string[][] = [];
    for (const bucket of buckets) {
      let maxSoreness = 0;
      const coSet = new Set<string>();
      for (const day of bucket.days) {
        const meta = byDay.get(day);
        const dayAreas = meta?.sorenessAreas;
        if (!dayAreas || !dayAreas.includes(area)) continue;
        maxSoreness = Math.max(maxSoreness, meta.soreness ?? 1);
        for (const other of dayAreas) {
          if (other !== area) coSet.add(other);
        }
      }
      cells.push(maxSoreness);
      coAreas.push([...coSet]);
    }
    return { area, count, cells, coAreas };
  });

  return {
    averages,
    energy: pickBucketed((m) => m.energyBefore),
    satisfaction: pickBucketed((m) => m.satisfaction),
    soreness: pickBucketed((m) => m.soreness),
    sorenessRows,
  };
}

export interface PrepCategoryStat {
  category: PrepCategory;
  count: number;
  minutes: number;
  logs: PrepLog[];
}

export interface PrepStats {
  totalSessions: number;
  prevSessions: number;
  deltaSessions: number | null;
  totalMinutes: number;
  avgCompletionPct: number | null;
  trackedSessions: number;
  dates: Set<string>;
  byCategory: PrepCategoryStat[];
}

export function prepStats(
  logs: PrepLog[],
  categories: PrepCategory[],
  range: StatsRange,
  prev: StatsRange,
): PrepStats {
  const inRangeLogs = logs
    .filter((l) => inRange(l.date, range))
    .sort((a, b) => (a.loggedAt > b.loggedAt ? -1 : a.loggedAt < b.loggedAt ? 1 : 0));
  const prevLogs = logs.filter((l) => inRange(l.date, prev));
  const totalSessions = inRangeLogs.length;
  const prevSessions = prevLogs.length;
  const deltaSessions = totalSessions > 0 || prevSessions > 0 ? totalSessions - prevSessions : null;
  const totalMinutes = inRangeLogs.reduce((sum, l) => sum + (l.durationMinutes ?? 0), 0);
  let pctSum = 0;
  let trackedSessions = 0;
  for (const log of inRangeLogs) {
    const pct = computePrepCompletionPct(log.items);
    if (pct !== undefined) {
      pctSum += pct;
      trackedSessions += 1;
    }
  }
  const avgCompletionPct = trackedSessions > 0 ? Math.round(pctSum / trackedSessions) : null;
  const dates = new Set(inRangeLogs.map((l) => l.date));

  const grouped = new Map<string, PrepLog[]>();
  for (const log of inRangeLogs) {
    const list = grouped.get(log.categoryId) ?? [];
    list.push(log);
    grouped.set(log.categoryId, list);
  }

  const byCategory: PrepCategoryStat[] = categories.map((category) => {
    const catLogs = grouped.get(category.id) ?? [];
    const minutes = catLogs.reduce((sum, l) => sum + (l.durationMinutes ?? 0), 0);
    return { category, count: catLogs.length, minutes, logs: catLogs };
  });

  return { totalSessions, prevSessions, deltaSessions, totalMinutes, avgCompletionPct, trackedSessions, dates, byCategory };
}
