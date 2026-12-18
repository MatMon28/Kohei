import type { AppState, CoachGroup, CoachPerson, CoachPlannedSession } from '../types';
import { parseTimeMinutes, resolveEffectiveGroupDay } from './coachSchedule';
import { weekdayKeyOf } from './planning';

type CoachResolvedDay = ReturnType<typeof resolveEffectiveGroupDay>;

/**
 * Parses manual hour overrides:
 * - Decimal hours: "3.5", "2,5", "4"
 * - Time range: "16:00-19:30" (or "16:00 - 19:30")
 */
export function parseHourOverride(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const rangeMatch = trimmed.match(/^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/);
  if (rangeMatch) {
    const start = parseTimeMinutes(rangeMatch[1]);
    const end = parseTimeMinutes(rangeMatch[2]);
    if (end > start) return Math.round(((end - start) / 60) * 100) / 100;
    return null;
  }

  const normalized = trimmed.replace(',', '.');
  const num = Number(normalized);
  if (Number.isFinite(num) && num >= 0 && num <= 24) {
    return Math.round(num * 100) / 100;
  }
  return null;
}

/** Merges overlapping [startMin, endMin] intervals so simultaneous groups/subgroups do not double-count coach hours. */
export function mergeMinuteIntervals(intervals: Array<[number, number]>): number {
  const valid = intervals
    .filter(([s, e]) => e > s)
    .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  if (valid.length === 0) return 0;

  let total = 0;
  let [curStart, curEnd] = valid[0];
  for (let i = 1; i < valid.length; i += 1) {
    const [s, e] = valid[i];
    if (s <= curEnd) {
      curEnd = Math.max(curEnd, e);
    } else {
      total += curEnd - curStart;
      curStart = s;
      curEnd = e;
    }
  }
  total += curEnd - curStart;
  return total;
}

function collectCoachIntervalsForDay(
  group: CoachGroup,
  sessions: CoachPlannedSession[],
  coachId: string,
): Array<[number, number]> {
  const intervals: Array<[number, number]> = [];
  const isGroupCoach = group.coachIds.includes(coachId);

  for (const session of sessions) {
    if (session.isRest) continue;

    if (session.blocks.length === 0) {
      if (isGroupCoach) {
        intervals.push([parseTimeMinutes(session.startTime), parseTimeMinutes(session.endTime)]);
      }
      continue;
    }

    for (const block of session.blocks) {
      const start = parseTimeMinutes(block.startTime);
      const end = parseTimeMinutes(block.endTime);
      if (end <= start) continue;

      if (!block.splitBySubgroup) {
        const effectiveCoach = block.coachIdOverride ?? (isGroupCoach ? coachId : undefined);
        if (effectiveCoach === coachId) {
          intervals.push([start, end]);
        }
      } else {
        const subEntries = Object.entries(block.bySubgroup ?? {});
        const coveredBySub = group.subgroups.some((sg) => {
          const detail = block.bySubgroup?.[sg.id];
          const eff = detail?.coachIdOverride ?? block.coachIdOverride ?? sg.defaultCoachId ?? (isGroupCoach ? coachId : undefined);
          return eff === coachId;
        });
        const coveredByRawSub = subEntries.some(([, detail]) => detail.coachIdOverride === coachId);
        if (coveredBySub || coveredByRawSub) {
          intervals.push([start, end]);
        }
      }
    }

    // If the group coach covers the session window outside explicit blocks when session start/end exceeds blocks:
    if (isGroupCoach) {
      const sessStart = parseTimeMinutes(session.startTime);
      const sessEnd = parseTimeMinutes(session.endTime);
      let firstBlockStart = Infinity;
      let lastBlockEnd = -Infinity;
      for (const block of session.blocks) {
        const bStart = parseTimeMinutes(block.startTime);
        const bEnd = parseTimeMinutes(block.endTime);
        if (bStart < firstBlockStart) firstBlockStart = bStart;
        if (bEnd > lastBlockEnd) lastBlockEnd = bEnd;
      }
      if (sessStart < firstBlockStart) intervals.push([sessStart, firstBlockStart]);
      if (sessEnd > lastBlockEnd) intervals.push([lastBlockEnd, sessEnd]);
    }
  }

  return intervals;
}

export interface CoachDayHoursResult {
  hours: number;
  source: 'MANUAL_DATE' | 'MANUAL_WEEKDAY' | 'AUTO';
  raw?: string;
}

function computeCoachDayHoursWithPerson(
  state: Pick<AppState, 'coachPeople' | 'coachGroups' | 'coachRecurringPlans' | 'coachDayPlans'>,
  person: CoachPerson | undefined,
  coachId: string,
  date: string,
  resolvedCache?: Map<string, CoachResolvedDay>,
): CoachDayHoursResult {
  const dateRaw = person?.hourOverrides?.[date];
  const dateParsed = parseHourOverride(dateRaw);
  if (dateParsed !== null) {
    return { hours: dateParsed, source: 'MANUAL_DATE', raw: dateRaw };
  }

  const weekday = weekdayKeyOf(date);
  const weekdayRaw = person?.hourOverrides?.[weekday];
  const weekdayParsed = parseHourOverride(weekdayRaw);
  if (weekdayParsed !== null) {
    return { hours: weekdayParsed, source: 'MANUAL_WEEKDAY', raw: weekdayRaw };
  }

  const intervals: Array<[number, number]> = [];
  for (const group of state.coachGroups) {
    const cacheKey = resolvedCache ? `${group.id}\0${date}` : '';
    let resolved = resolvedCache?.get(cacheKey);
    if (!resolved) {
      resolved = resolveEffectiveGroupDay(state, group, date);
      resolvedCache?.set(cacheKey, resolved);
    }
    if (resolved.isRest) continue;
    intervals.push(...collectCoachIntervalsForDay(group, resolved.sessions, coachId));
  }

  const minutes = mergeMinuteIntervals(intervals);
  return { hours: Math.round((minutes / 60) * 100) / 100, source: 'AUTO' };
}

export function computeCoachDayHours(
  state: Pick<AppState, 'coachPeople' | 'coachGroups' | 'coachRecurringPlans' | 'coachDayPlans'>,
  coachId: string,
  date: string,
): CoachDayHoursResult {
  const person = state.coachPeople.find((p) => p.id === coachId);
  return computeCoachDayHoursWithPerson(state, person, coachId, date);
}

export function computeCoachRangeHours(
  state: Pick<AppState, 'coachPeople' | 'coachGroups' | 'coachRecurringPlans' | 'coachDayPlans'>,
  coachId: string,
  dates: string[],
  sharedResolvedCache?: Map<string, CoachResolvedDay>,
): { totalHours: number; byDay: Record<string, number>; hasManualOverride: boolean } {
  const person = state.coachPeople.find((p) => p.id === coachId);
  const resolvedCache = sharedResolvedCache ?? new Map<string, CoachResolvedDay>();
  const byDay: Record<string, number> = {};
  let total = 0;
  let hasManualOverride = false;
  for (const date of dates) {
    const res = computeCoachDayHoursWithPerson(state, person, coachId, date, resolvedCache);
    byDay[date] = res.hours;
    total += res.hours;
    if (res.source !== 'AUTO') hasManualOverride = true;
  }
  return {
    totalHours: Math.round(total * 100) / 100,
    byDay,
    hasManualOverride,
  };
}
