import type {
  Apparatus, DayPlan, PlannedBlock, PlannedRoutineTarget, PlannedSkillTarget, WeekdayKey,
} from '../types';
import type { UAttempt } from './attempts';
import { parseDay, shiftDay, weekdayKeyOf } from './dates';

export { weekdayKeyOf };

export const WEEKDAYS_MON_FIRST: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const WEEKDAYS_SUN_FIRST: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const orderedWeekdays = (mondayFirst: boolean): WeekdayKey[] =>
  (mondayFirst ? WEEKDAYS_MON_FIRST : WEEKDAYS_SUN_FIRST);

/** Start of the 7-day week (`YYYY-MM-DD`) containing `date`. */
export function weekStartOf(date: string, mondayFirst: boolean): string {
  const day = parseDay(date).getDay();
  const diff = mondayFirst ? (day === 0 ? -6 : 1 - day) : -day;
  return shiftDay(date, diff);
}

/** Ordered 7 `YYYY-MM-DD` keys starting at `weekStart`. */
export function weekDaysOf(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i));
}

export function routineTargetKey(
  apparatus: Apparatus,
  target: Pick<PlannedRoutineTarget, 'routineId' | 'label' | 'length'>,
): string {
  const len = apparatus === 'VT' ? '' : (target.length ?? '');
  return target.routineId
    ? `${apparatus}:id:${target.routineId}:${len}`
    : `${apparatus}:gen:${target.label.trim().toLowerCase()}:${len}`;
}

export function skillTargetKey(
  apparatus: Apparatus,
  target: Pick<PlannedSkillTarget, 'skillId' | 'label' | 'environmentTag'>,
): string {
  const env = target.environmentTag ?? '';
  return target.skillId
    ? `${apparatus}:id:${target.skillId}:${env}`
    : `${apparatus}:gen:${target.label.trim().toLowerCase()}:${env}`;
}

function toDateSet(dates: string[] | Set<string>): Set<string> {
  return dates instanceof Set ? dates : new Set(dates);
}

function matchesLabel(
  targetId: string,
  needle: string,
  resolveName?: (id: string) => string | string[] | undefined,
): boolean {
  const resolved = resolveName?.(targetId);
  if (Array.isArray(resolved)) {
    return resolved.some((name) => name.trim().toLowerCase() === needle);
  }
  if (typeof resolved === 'string') {
    return resolved.trim().toLowerCase() === needle;
  }
  return targetId.trim().toLowerCase() === needle;
}

function matchingRoutineAttempts(
  attempts: UAttempt[],
  target: PlannedRoutineTarget,
  apparatus: Apparatus,
  dateSet: Set<string>,
  resolveName?: (id: string) => string | string[] | undefined,
): UAttempt[] {
  const expectedKind = apparatus === 'VT' ? 'vault' : 'routine';
  const needle = target.label.trim().toLowerCase();
  const out: UAttempt[] = [];

  for (const a of attempts) {
    if (!dateSet.has(a.date) || a.apparatus !== apparatus || a.kind !== expectedKind) continue;
    if (target.countMode === 'NAILED' && !a.nailed) continue;
    if (apparatus !== 'VT' && target.length && a.routineType !== target.length) continue;
    if (target.routineId) {
      if (a.targetId !== target.routineId) continue;
    } else if (!matchesLabel(a.targetId, needle, resolveName)) {
      continue;
    }
    out.push(a);
  }

  return out;
}

function matchingSkillAttempts(
  attempts: UAttempt[],
  target: PlannedSkillTarget,
  apparatus: Apparatus,
  dateSet: Set<string>,
  resolveName?: (id: string) => string | string[] | undefined,
): UAttempt[] {
  const needle = target.label.trim().toLowerCase();
  const out: UAttempt[] = [];

  for (const a of attempts) {
    if (!dateSet.has(a.date) || a.apparatus !== apparatus || a.kind !== 'skill') continue;
    if (target.countMode === 'NAILED' && !a.nailed) continue;
    if (target.environmentTag && a.environmentTag !== target.environmentTag) continue;
    if (target.skillId) {
      if (a.targetId !== target.skillId) continue;
    } else if (!matchesLabel(a.targetId, needle, resolveName)) {
      continue;
    }
    out.push(a);
  }

  return out;
}

export function countMatchingRoutineAttempts(
  attempts: UAttempt[],
  target: PlannedRoutineTarget,
  apparatus: Apparatus,
  dates: string[] | Set<string>,
  resolveName?: (id: string) => string | string[] | undefined,
): number {
  return matchingRoutineAttempts(attempts, target, apparatus, toDateSet(dates), resolveName).length;
}

export function countMatchingSkillAttempts(
  attempts: UAttempt[],
  target: PlannedSkillTarget,
  apparatus: Apparatus,
  dates: string[] | Set<string>,
  resolveName?: (id: string) => string | string[] | undefined,
): number {
  return matchingSkillAttempts(attempts, target, apparatus, toDateSet(dates), resolveName).length;
}

/**
 * Allocates matching attempts sequentially across ordered target rows (e.g. Morning then Afternoon).
 * Earlier occurrences consume up to `target` matching attempts; the final occurrence receives any remainder.
 */
function allocateSequentialTargetProgress<T extends { id: string; target: number }>(
  items: Array<{ rowKey: string; signature: string; target: T }>,
  getMatches: (target: T) => UAttempt[],
): Map<string, number> {
  const totalBySig = new Map<string, number>();
  for (const item of items) {
    totalBySig.set(item.signature, (totalBySig.get(item.signature) ?? 0) + 1);
  }
  const seenBySig = new Map<string, number>();
  const consumedBySig = new Map<string, Set<string>>();
  const result = new Map<string, number>();

  for (const item of items) {
    const seen = (seenBySig.get(item.signature) ?? 0) + 1;
    seenBySig.set(item.signature, seen);
    const isLast = seen === (totalBySig.get(item.signature) ?? 1);

    let consumed = consumedBySig.get(item.signature);
    if (!consumed) {
      consumed = new Set<string>();
      consumedBySig.set(item.signature, consumed);
    }

    const available = getMatches(item.target).filter((a) => !consumed!.has(a.id));
    if (isLast) {
      result.set(item.rowKey, available.length);
    } else {
      const taken = available.slice(0, Math.max(0, item.target.target));
      for (const a of taken) consumed.add(a.id);
      result.set(item.rowKey, taken.length);
    }
  }

  return result;
}

export function allocateApparatusSessionProgress(
  entries: Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'APPARATUS' }> }>,
  attempts: UAttempt[],
  apparatus: Apparatus,
  date: string,
  resolveRoutineName?: (id: string) => string | string[] | undefined,
  resolveSkillName?: (id: string) => string | string[] | undefined,
): { routines: Map<string, number>; skills: Map<string, number> } {
  const dateSet = new Set([date]);
  const routineItems = entries.flatMap((entry) =>
    entry.block.routines.map((rt) => ({
      rowKey: `${entry.sessionId}:${entry.block.id}:${rt.id}`,
      signature: `${rt.routineId ?? `lbl:${rt.label.trim().toLowerCase()}`}:${apparatus === 'VT' ? '' : (rt.length ?? '')}:${rt.countMode}`,
      target: rt,
    })),
  );
  const skillItems = entries.flatMap((entry) =>
    entry.block.skills.map((st) => ({
      rowKey: `${entry.sessionId}:${entry.block.id}:${st.id}`,
      signature: `${st.skillId ?? `lbl:${st.label.trim().toLowerCase()}`}:${st.environmentTag ?? ''}:${st.countMode}`,
      target: st,
    })),
  );
  return {
    routines: allocateSequentialTargetProgress(routineItems, (rt) =>
      matchingRoutineAttempts(attempts, rt, apparatus, dateSet, resolveRoutineName)),
    skills: allocateSequentialTargetProgress(skillItems, (st) =>
      matchingSkillAttempts(attempts, st, apparatus, dateSet, resolveSkillName)),
  };
}

export type PlannedTrainingTileItem =
  | { kind: 'APPARATUS'; apparatus: Apparatus }
  | { kind: 'PREP'; categoryId: string };

/**
 * Order planned Training tiles interleaving APPARATUS and PREP blocks.
 * When a day has multiple sessions, rotates sessions so the first incomplete
 * session leads, shifting completed earlier sessions after it.
 */
export function orderPlannedTrainingTiles(
  dayPlan: DayPlan,
  attempts: UAttempt[],
  disabledApparatusSet: Set<Apparatus>,
  validCategoryIds: Set<string>,
  resolveRoutineName?: (id: string) => string | string[] | undefined,
  resolveSkillName?: (id: string) => string | string[] | undefined,
): PlannedTrainingTileItem[] {
  const activeSessions = dayPlan.sessions.filter((s) => s.blocks.length > 0);
  if (activeSessions.length === 0) return [];

  const entriesByApparatus = new Map<Apparatus, Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'APPARATUS' }> }>>();
  for (const session of activeSessions) {
    for (const block of session.blocks) {
      if (block.kind !== 'APPARATUS') continue;
      const list = entriesByApparatus.get(block.apparatus) ?? [];
      list.push({ sessionId: session.id, block });
      entriesByApparatus.set(block.apparatus, list);
    }
  }

  const progressByApparatus = new Map<Apparatus, { routines: Map<string, number>; skills: Map<string, number> }>();
  for (const [ap, entries] of entriesByApparatus.entries()) {
    progressByApparatus.set(
      ap,
      allocateApparatusSessionProgress(entries, attempts, ap, dayPlan.date, resolveRoutineName, resolveSkillName),
    );
  }

  const isBlockDone = (sessionId: string, block: PlannedBlock): boolean => {
    if (block.kind === 'PREP') {
      return Boolean(block.done || block.loggedId || (block.items.length > 0 && block.items.every((i) => i.done)));
    }
    if (block.done) return true;
    if (block.routines.length === 0 && block.skills.length === 0) return false;
    const progress = progressByApparatus.get(block.apparatus);
    if (!progress) return false;
    const routinesDone = block.routines.every((rt) => (progress.routines.get(`${sessionId}:${block.id}:${rt.id}`) ?? 0) >= rt.target);
    const skillsDone = block.skills.every((st) => (progress.skills.get(`${sessionId}:${block.id}:${st.id}`) ?? 0) >= st.target);
    return routinesDone && skillsDone;
  };

  const firstIncomplete = activeSessions.findIndex((s) => s.blocks.some((b) => !isBlockDone(s.id, b)));
  const startIdx = firstIncomplete === -1 ? 0 : firstIncomplete;
  const orderedSessions = [
    ...activeSessions.slice(startIdx),
    ...activeSessions.slice(0, startIdx),
  ];

  const seenApparatus = new Set<Apparatus>();
  const seenPrep = new Set<string>();
  const out: PlannedTrainingTileItem[] = [];

  for (const session of orderedSessions) {
    for (const block of session.blocks) {
      if (block.kind === 'APPARATUS') {
        if (disabledApparatusSet.has(block.apparatus) || seenApparatus.has(block.apparatus)) continue;
        seenApparatus.add(block.apparatus);
        out.push({ kind: 'APPARATUS', apparatus: block.apparatus });
      } else if (block.kind === 'PREP') {
        if (!validCategoryIds.has(block.categoryId) || seenPrep.has(block.categoryId)) continue;
        seenPrep.add(block.categoryId);
        out.push({ kind: 'PREP', categoryId: block.categoryId });
      }
    }
  }

  return out;
}

export interface DayPlanSummary {
  hasPlan: boolean;
  isRest: boolean;
  sessionCount: number;
  activeApparatus: Apparatus[];
  repsTarget: number;
  repsDone: number;
  tasksTotal: number;
  tasksDone: number;
}

export function summarizeDayPlan(
  dayPlan: DayPlan | undefined,
  attempts: readonly UAttempt[] | ReadonlyMap<string, readonly UAttempt[]>,
  apparatusList: Apparatus[],
  resolveRoutineName?: (id: string) => string | string[] | undefined,
  resolveSkillName?: (id: string) => string | string[] | undefined,
): DayPlanSummary {
  if (!dayPlan) {
    return {
      hasPlan: false,
      isRest: false,
      sessionCount: 0,
      activeApparatus: [],
      repsTarget: 0,
      repsDone: 0,
      tasksTotal: 0,
      tasksDone: 0,
    };
  }
  const activeSessions = dayPlan.sessions.filter((s) => s.blocks.length > 0);
  const hasPlan = dayPlan.isRest || activeSessions.length > 0;
  if (dayPlan.isRest) {
    return {
      hasPlan,
      isRest: true,
      sessionCount: 0,
      activeApparatus: [],
      repsTarget: 0,
      repsDone: 0,
      tasksTotal: 0,
      tasksDone: 0,
    };
  }

  const seenAp = new Set<Apparatus>();
  const extraAp: Apparatus[] = [];
  const dayAttempts: UAttempt[] = Array.isArray(attempts)
    ? attempts.filter((a) => a.date === dayPlan.date)
    : [...((attempts as ReadonlyMap<string, readonly UAttempt[]>).get(dayPlan.date) ?? [])];

  const apparatusEntriesByAp = new Map<Apparatus, Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'APPARATUS' }> }>>();
  for (const session of dayPlan.sessions) {
    for (const block of session.blocks) {
      if (block.kind !== 'APPARATUS') continue;
      if (!seenAp.has(block.apparatus)) {
        seenAp.add(block.apparatus);
        if (!apparatusList.includes(block.apparatus)) extraAp.push(block.apparatus);
      }
      const list = apparatusEntriesByAp.get(block.apparatus);
      if (list) list.push({ sessionId: session.id, block });
      else apparatusEntriesByAp.set(block.apparatus, [{ sessionId: session.id, block }]);
    }
  }
  const progressByAp = new Map<Apparatus, { routines: Map<string, number>; skills: Map<string, number> }>();
  for (const [ap, entries] of apparatusEntriesByAp) {
    progressByAp.set(ap, allocateApparatusSessionProgress(entries, dayAttempts, ap, dayPlan.date, resolveRoutineName, resolveSkillName));
  }

  let repsTarget = 0;
  let repsDone = 0;
  let tasksTotal = 0;
  let tasksDone = 0;

  for (const session of dayPlan.sessions) {
    for (const block of session.blocks) {
      if (block.kind === 'APPARATUS') {
        const apProg = progressByAp.get(block.apparatus);
        for (const rt of block.routines) {
          repsTarget += rt.target;
          const done = apProg?.routines.get(`${session.id}:${block.id}:${rt.id}`) ?? 0;
          repsDone += Math.min(rt.target, done);
        }
        for (const st of block.skills) {
          repsTarget += st.target;
          const done = apProg?.skills.get(`${session.id}:${block.id}:${st.id}`) ?? 0;
          repsDone += Math.min(st.target, done);
        }
      } else if (block.kind === 'PREP') {
        if (block.items.length > 0) {
          tasksTotal += block.items.length;
          tasksDone += block.items.filter((item) => item.done || block.done || Boolean(block.loggedId)).length;
        } else {
          tasksTotal += 1;
          if (block.done || block.loggedId) tasksDone += 1;
        }
      }
    }
  }

  const activeApparatus = [...apparatusList.filter((ap) => seenAp.has(ap)), ...extraAp];
  return {
    hasPlan,
    isRest: false,
    sessionCount: activeSessions.length,
    activeApparatus,
    repsTarget,
    repsDone,
    tasksTotal,
    tasksDone,
  };
}
