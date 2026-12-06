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

const inRange = (day: string, range: StatsRange): boolean => day >= range.from && day <= range.to;

export interface Rate { nailed: number; total: number; pct: number | null }

export function rate(list: UAttempt[]): Rate {
  const nailed = list.reduce((sum, a) => sum + (a.nailed ? 1 : 0), 0);
  return { nailed, total: list.length, pct: list.length ? Math.round((nailed / list.length) * 100) : null };
}

/** Nailed % per day (null on days without attempts). */
export function dailyRates(list: UAttempt[], days: string[]): Array<number | null> {
  const byDay = new Map<string, UAttempt[]>();
  for (const a of list) {
    let bucket = byDay.get(a.date);
    if (!bucket) {
      bucket = [];
      byDay.set(a.date, bucket);
    }
    bucket.push(a);
  }
  return days.map((day) => rate(byDay.get(day) ?? []).pct);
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
