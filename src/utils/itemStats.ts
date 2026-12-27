import { ENVIRONMENTS } from '../data/apparatus';
import type { Competition, CompetitionEvent, EnvironmentTag, PrepLog, PrepSet, Routine, RoutineType } from '../types';
import type { AttemptIndex, UAttempt } from './attempts';
import { diffDays, rangeDays, shiftDay } from './dates';
import { computePrepCompletionPct, isPrepSetMarked, isTimeOnlySet, prepSetAchieved, prepSetTarget } from './prep';
import { bucketPrepCompletion, bucketRates, buildTimeBuckets, rate, type BucketGranularity, type StatsRange, type TimeBucket } from './stats';

export interface ItemAttemptFilters {
  lengths?: RoutineType[];
  environments?: EnvironmentTag[];
}

export type AttemptChartMetric = 'hit' | 'rating' | 'stuck';
export type PrepChartMetric = 'completion' | 'sessions';

export interface AttemptEnvBreakdown {
  env: EnvironmentTag;
  nailed: number;
  total: number;
  pct: number;
}

export interface AttemptMetricSeries {
  values: Array<number | null>;
  compareValues: Array<number | null> | null;
}

export interface AttemptQuickStats {
  total: number;
  nailed: number;
  pct: number | null;
  avgRating: number | null;
  ratingCount: number;
  stuckCount: number;
  landedCount: number;
  stuckPct: number | null;
  deltas: {
    pct: number | null;
    avgRating: number | null;
    stuckPct: number | null;
  };
  byEnvironment: AttemptEnvBreakdown[];
  chartSeriesByMetric: {
    hit: AttemptMetricSeries;
    rating: AttemptMetricSeries | null;
    stuck: AttemptMetricSeries | null;
  };
}

export interface PrepExerciseBreakdown {
  key: string;
  name: string;
  completionPct: number | null;
  maxWeightKg: number | null;
  latestWeightKg: number | null;
  bestAchieved: number | null;
  latestAchieved: number | null;
  achievedUnit: 'reps' | 's';
}

export interface PrepMetricSeries {
  values: Array<number | null>;
  compareValues: Array<number | null> | null;
}

export interface PrepPlanQuickStats {
  sessionsCount: number;
  totalMinutes: number;
  avgMinutes: number;
  avgCompletionPct: number | null;
  hasTrackedSets: boolean;
  deltas: {
    sessions: number | null;
    completionPct: number | null;
  };
  byExercise: PrepExerciseBreakdown[];
  chartSeriesByMetric: {
    completion: PrepMetricSeries | null;
    sessions: PrepMetricSeries;
  };
}

const inDateRange = (date: string, range: StatsRange): boolean => date >= range.from && date <= range.to;

/** Filters an item's attempts by date range, optional routine lengths, and optional environment tags. */
export function filterItemAttempts(
  attempts: readonly UAttempt[],
  range: StatsRange,
  filters?: ItemAttemptFilters,
): UAttempt[] {
  const lengths = filters?.lengths ?? [];
  const environments = filters?.environments ?? [];
  return attempts.filter((a) => {
    if (!inDateRange(a.date, range)) return false;
    if (lengths.length > 0 && a.kind === 'routine' && !lengths.includes(a.routineType ?? 'FULL')) return false;
    if (environments.length > 0 && (!a.environmentTag || !environments.includes(a.environmentTag))) return false;
    return true;
  });
}

function groupByDate<T extends { date: string }>(items: readonly T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    let list = map.get(item.date);
    if (!list) {
      list = [];
      map.set(item.date, list);
    }
    list.push(item);
  }
  return map;
}

function summarizeAttempts(list: readonly UAttempt[]) {
  const r = rate([...list]);
  let ratingSum = 0;
  let ratingCount = 0;
  let stuckCount = 0;
  let landedCount = 0;

  for (const a of list) {
    if (a.execution !== undefined) {
      ratingSum += a.execution;
      ratingCount += 1;
    }
    if (a.scorable && a.landing !== undefined) {
      landedCount += 1;
      if (a.landing === 'STUCK') stuckCount += 1;
    }
  }

  const avgRating = ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : null;
  const stuckPct = landedCount > 0 ? Math.round((stuckCount / landedCount) * 100) : null;
  return { ...r, avgRating, ratingCount, stuckCount, landedCount, stuckPct };
}

function bucketRatingAvg(list: readonly UAttempt[], buckets: TimeBucket[]): Array<number | null> {
  const byDay = groupByDate(list);
  return buckets.map((bucket) => {
    let sum = 0;
    let count = 0;
    for (const day of bucket.days) {
      for (const a of byDay.get(day) ?? []) {
        if (a.execution !== undefined) {
          sum += a.execution;
          count += 1;
        }
      }
    }
    return count > 0 ? Math.round((sum / count) * 10) / 10 : null;
  });
}

function bucketStuckRates(list: readonly UAttempt[], buckets: TimeBucket[]): Array<number | null> {
  const byDay = groupByDate(list);
  return buckets.map((bucket) => {
    let stuck = 0;
    let landed = 0;
    for (const day of bucket.days) {
      for (const a of byDay.get(day) ?? []) {
        if (a.scorable && a.landing !== undefined) {
          landed += 1;
          if (a.landing === 'STUCK') stuck += 1;
        }
      }
    }
    return landed > 0 ? Math.round((stuck / landed) * 100) : null;
  });
}

function alignToBuckets(baseLength: number, compValues: Array<number | null>): Array<number | null> {
  return Array.from({ length: baseLength }, (_, i) => compValues[i] ?? null);
}

/** Computes KPIs, period deltas, environment breakdown, and switchable chart series for one routine/vault/skill. */
export function computeAttemptQuickStats(
  attempts: readonly UAttempt[],
  range: StatsRange,
  compRange: StatsRange | null,
  buckets: TimeBucket[],
  compBuckets: TimeBucket[] | null,
  filters?: ItemAttemptFilters,
): AttemptQuickStats {
  const current = filterItemAttempts(attempts, range, filters);
  const currSummary = summarizeAttempts(current);

  const comp = compRange ? filterItemAttempts(attempts, compRange, filters) : null;
  const compSummary = comp ? summarizeAttempts(comp) : null;

  const deltas = {
    pct: compSummary && currSummary.pct !== null && compSummary.pct !== null
      ? currSummary.pct - compSummary.pct
      : null,
    avgRating: compSummary && currSummary.avgRating !== null && compSummary.avgRating !== null
      ? Math.round((currSummary.avgRating - compSummary.avgRating) * 10) / 10
      : null,
    stuckPct: compSummary && currSummary.stuckPct !== null && compSummary.stuckPct !== null
      ? currSummary.stuckPct - compSummary.stuckPct
      : null,
  };

  const envMap = new Map<EnvironmentTag, { nailed: number; total: number }>();
  for (const a of current) {
    if (!a.environmentTag) continue;
    const entry = envMap.get(a.environmentTag) ?? { nailed: 0, total: 0 };
    entry.total += 1;
    if (a.nailed) entry.nailed += 1;
    envMap.set(a.environmentTag, entry);
  }
  const byEnvironment: AttemptEnvBreakdown[] = [...envMap.entries()]
    .map(([env, { nailed, total }]) => ({
      env,
      nailed,
      total,
      pct: Math.round((nailed / total) * 100),
    }))
    .sort((a, b) => b.total - a.total || ENVIRONMENTS.indexOf(a.env) - ENVIRONMENTS.indexOf(b.env));

  const useComp = Boolean(comp && compBuckets);
  const hitSeries: AttemptMetricSeries = {
    values: bucketRates(current, buckets),
    compareValues: useComp ? alignToBuckets(buckets.length, bucketRates(comp!, compBuckets!)) : null,
  };
  const ratingSeries: AttemptMetricSeries | null = currSummary.ratingCount > 0
    ? {
        values: bucketRatingAvg(current, buckets),
        compareValues: useComp ? alignToBuckets(buckets.length, bucketRatingAvg(comp!, compBuckets!)) : null,
      }
    : null;
  const stuckSeries: AttemptMetricSeries | null = currSummary.landedCount > 0
    ? {
        values: bucketStuckRates(current, buckets),
        compareValues: useComp ? alignToBuckets(buckets.length, bucketStuckRates(comp!, compBuckets!)) : null,
      }
    : null;

  return {
    total: currSummary.total,
    nailed: currSummary.nailed,
    pct: currSummary.pct,
    avgRating: currSummary.avgRating,
    ratingCount: currSummary.ratingCount,
    stuckCount: currSummary.stuckCount,
    landedCount: currSummary.landedCount,
    stuckPct: currSummary.stuckPct,
    deltas,
    byEnvironment,
    chartSeriesByMetric: {
      hit: hitSeries,
      rating: ratingSeries,
      stuck: stuckSeries,
    },
  };
}

function summarizePrepLogs(logs: readonly PrepLog[]) {
  const sessionsCount = logs.length;
  let totalMinutes = 0;
  let timedCount = 0;
  let pctSum = 0;
  let trackedCount = 0;

  for (const log of logs) {
    if ((log.durationMinutes ?? 0) > 0) {
      totalMinutes += log.durationMinutes!;
      timedCount += 1;
    }
    const pct = computePrepCompletionPct(log.items);
    if (pct !== undefined) {
      pctSum += pct;
      trackedCount += 1;
    }
  }

  const avgMinutes = timedCount > 0 ? Math.round(totalMinutes / timedCount) : 0;
  const hasTrackedSets = trackedCount > 0;
  const avgCompletionPct = hasTrackedSets ? Math.round(pctSum / trackedCount) : null;
  return { sessionsCount, totalMinutes, avgMinutes, avgCompletionPct, hasTrackedSets };
}

function bucketPrepSessionCounts(logs: readonly PrepLog[], buckets: TimeBucket[]): Array<number | null> {
  if (logs.length === 0) return buckets.map(() => null);
  const byDay = groupByDate(logs);
  return buckets.map((bucket) => bucket.days.reduce((sum, day) => sum + (byDay.get(day)?.length ?? 0), 0));
}

function setAchievedValue(set: PrepSet): number | undefined {
  if (set.status === 'SKIPPED') return undefined;
  const raw = prepSetAchieved(set);
  if (raw !== undefined) return raw;
  if (set.status === 'DONE') {
    const target = prepSetTarget(set);
    if (target > 0) return target;
  }
  return undefined;
}

/** Computes KPIs, period deltas, switchable chart series, and SETS_REPS exercise breakdown for one PrepPlan. */
export function computePrepPlanQuickStats(
  logs: readonly PrepLog[],
  range: StatsRange,
  compRange: StatsRange | null,
  buckets: TimeBucket[],
  compBuckets: TimeBucket[] | null,
): PrepPlanQuickStats {
  const current = logs
    .filter((l) => inDateRange(l.date, range))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.loggedAt < b.loggedAt ? -1 : a.loggedAt > b.loggedAt ? 1 : 0));
  const currSummary = summarizePrepLogs(current);

  const comp = compRange ? logs.filter((l) => inDateRange(l.date, compRange)) : null;
  const compSummary = comp ? summarizePrepLogs(comp) : null;

  const deltas = {
    sessions: compSummary && (currSummary.sessionsCount > 0 || compSummary.sessionsCount > 0)
      ? currSummary.sessionsCount - compSummary.sessionsCount
      : null,
    completionPct: compSummary && currSummary.avgCompletionPct !== null && compSummary.avgCompletionPct !== null
      ? currSummary.avgCompletionPct - compSummary.avgCompletionPct
      : null,
  };

  interface ExerciseAcc {
    key: string;
    name: string;
    trackedSets: PrepSet[];
    maxWeightKg: number | null;
    latestWeightKg: number | null;
    bestAchieved: number | null;
    latestAchieved: number | null;
    achievedUnit: 'reps' | 's';
  }
  const exMap = new Map<string, ExerciseAcc>();

  for (const log of current) {
    if (log.mode !== 'SETS_REPS') continue;
    for (const item of log.items) {
      const sets = item.sets ?? [];
      if (sets.length === 0) continue;
      const key = item.name.trim().toLowerCase() || item.id;
      let acc = exMap.get(key);
      if (!acc) {
        acc = {
          key,
          name: item.name,
          trackedSets: [],
          maxWeightKg: null,
          latestWeightKg: null,
          bestAchieved: null,
          latestAchieved: null,
          achievedUnit: sets.some(isTimeOnlySet) ? 's' : 'reps',
        };
        exMap.set(key, acc);
      } else if (item.name.trim()) {
        acc.name = item.name;
      }

      const itemHasMarked = sets.some(isPrepSetMarked);
      if (itemHasMarked) acc.trackedSets.push(...sets);

      for (const set of sets) {
        if (set.status === 'SKIPPED') continue;
        const canReadWeight = !itemHasMarked || set.status === 'DONE' || set.status === 'FAILED';
        if (canReadWeight) {
          const weight = set.actualWeightKg ?? set.weightKg;
          if (weight !== undefined && weight !== 0) {
            acc.maxWeightKg = acc.maxWeightKg === null ? weight : Math.max(acc.maxWeightKg, weight);
            acc.latestWeightKg = weight;
          }
        }
        const achieved = setAchievedValue(set);
        if (achieved !== undefined) {
          acc.achievedUnit = isTimeOnlySet(set) ? 's' : 'reps';
          acc.bestAchieved = acc.bestAchieved === null ? achieved : Math.max(acc.bestAchieved, achieved);
          acc.latestAchieved = achieved;
        }
      }
    }
  }

  const byExercise: PrepExerciseBreakdown[] = [...exMap.values()].map((acc) => ({
    key: acc.key,
    name: acc.name,
    completionPct: acc.trackedSets.length > 0 ? (computePrepCompletionPct([{ sets: acc.trackedSets }]) ?? null) : null,
    maxWeightKg: acc.maxWeightKg,
    latestWeightKg: acc.latestWeightKg,
    bestAchieved: acc.bestAchieved,
    latestAchieved: acc.latestAchieved,
    achievedUnit: acc.achievedUnit,
  }));

  const useComp = Boolean(comp && compBuckets);
  const completionSeries: PrepMetricSeries | null = currSummary.hasTrackedSets
    ? {
        values: bucketPrepCompletion(current, buckets),
        compareValues: useComp ? alignToBuckets(buckets.length, bucketPrepCompletion(comp!, compBuckets!)) : null,
      }
    : null;
  const sessionsSeries: PrepMetricSeries = {
    values: bucketPrepSessionCounts(current, buckets),
    compareValues: useComp ? alignToBuckets(buckets.length, bucketPrepSessionCounts(comp!, compBuckets!)) : null,
  };

  return {
    sessionsCount: currSummary.sessionsCount,
    totalMinutes: currSummary.totalMinutes,
    avgMinutes: currSummary.avgMinutes,
    avgCompletionPct: currSummary.avgCompletionPct,
    hasTrackedSets: currSummary.hasTrackedSets,
    deltas,
    byExercise,
    chartSeriesByMetric: {
      completion: completionSeries,
      sessions: sessionsSeries,
    },
  };
}

export interface CompetitionCountdown {
  phase: 'UPCOMING' | 'TODAY' | 'PAST';
  daysLeft: number;
  weeks: number;
  remDays: number;
}

export interface CompetitionEventTrackingSeries {
  id: string;
  routineId: string;
  name: string;
  values: Array<number | null>;
  dashed?: boolean;
}

export interface CompetitionEventTracking {
  hasLinkedRoutine: boolean;
  linkedRoutineNames: string[];
  nailed: number;
  total: number;
  pct: number | null;
  granularity: BucketGranularity;
  buckets: TimeBucket[];
  series: CompetitionEventTrackingSeries[];
}

export function hasCompetitionScores(meet: Pick<Competition, 'events'>): boolean {
  return meet.events.some(
    (event) =>
      event.finalScore !== undefined ||
      event.dScore !== undefined ||
      event.eScore !== undefined ||
      (event.vaults ?? []).some(
        (v) => v.score !== undefined || v.dScore !== undefined || v.eScore !== undefined,
      ),
  );
}

export function getCompetitionCountdown(meetDate: string, today: string): CompetitionCountdown {
  const daysLeft = diffDays(today, meetDate);
  if (daysLeft > 0) {
    return {
      phase: 'UPCOMING',
      daysLeft,
      weeks: Math.floor(daysLeft / 7),
      remDays: daysLeft % 7,
    };
  }
  if (daysLeft === 0) {
    return { phase: 'TODAY', daysLeft: 0, weeks: 0, remDays: 0 };
  }
  return { phase: 'PAST', daysLeft, weeks: 0, remDays: 0 };
}

export function sortCompetitionsForDisplay(meets: readonly Competition[], today: string): Competition[] {
  const upcoming = meets
    .filter((m) => m.date > today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name)));
  const pastOrToday = meets
    .filter((m) => m.date <= today)
    .sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : a.name.localeCompare(b.name)));
  return [...upcoming, ...pastOrToday];
}

function resolveCompetitionEventRoutines(
  event: CompetitionEvent,
  routinesById: ReadonlyMap<string, Routine>,
): Routine[] {
  const rawIds: string[] = [];
  if (event.apparatus === 'VT') {
    for (const vault of event.vaults ?? []) {
      if (vault.vaultRoutineId && !rawIds.includes(vault.vaultRoutineId)) {
        rawIds.push(vault.vaultRoutineId);
      }
    }
    if (rawIds.length === 0 && event.routineId) {
      rawIds.push(event.routineId);
    }
  } else if (event.routineId) {
    rawIds.push(event.routineId);
  }
  const resolved: Routine[] = [];
  for (const id of rawIds) {
    const routine = routinesById.get(id);
    if (routine) resolved.push(routine);
  }
  return resolved;
}

export function computeCompetitionEventTracking(
  meet: Pick<Competition, 'date' | 'trackingStartedAt'>,
  event: CompetitionEvent,
  attemptIndex: AttemptIndex,
  routinesById: ReadonlyMap<string, Routine>,
  today: string,
): CompetitionEventTracking {
  const linkedRoutines = resolveCompetitionEventRoutines(event, routinesById);
  const toDate = meet.date < today ? meet.date : today;
  const defaultStart = shiftDay(toDate, -29);
  const fromDate =
    meet.trackingStartedAt && meet.trackingStartedAt < defaultStart
      ? meet.trackingStartedAt
      : defaultStart;
  const { granularity, buckets } = buildTimeBuckets(rangeDays(fromDate, toDate));
  const matchesKind = (kind: UAttempt['kind']) =>
    event.apparatus === 'VT' ? kind === 'vault' || kind === 'routine' : kind === 'routine';

  const allMatchedAttempts: UAttempt[] = [];
  const series: CompetitionEventTrackingSeries[] = linkedRoutines.map((routine, idx) => {
    const attemptsForTarget = (attemptIndex.byTargetId.get(routine.id) ?? []).filter(
      (a) => a.date >= fromDate && a.date <= toDate && matchesKind(a.kind),
    );
    allMatchedAttempts.push(...attemptsForTarget);
    return {
      id: routine.id,
      routineId: routine.id,
      name: routine.name,
      values: bucketRates(attemptsForTarget, buckets),
      ...(idx > 0 ? { dashed: true } : {}),
    };
  });

  const { nailed, total, pct } = rate(allMatchedAttempts);
  return {
    hasLinkedRoutine: linkedRoutines.length > 0,
    linkedRoutineNames: linkedRoutines.map((r) => r.name),
    nailed,
    total,
    pct,
    granularity,
    buckets,
    series,
  };
}
