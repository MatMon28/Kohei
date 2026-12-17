import type {
  Apparatus, DayPlan, EnvironmentTag, PlannedBlock, PlannedRoutineTarget, PlannedSession,
  PlannedSkillTarget, PlannedWeeklyPrepTarget, PlanTemplate, PlanTemplateDay, PrepLog, Routine, RoutineType, Skill, TargetCountMode, WeekdayKey, WeekPlanMeta,
} from '../types';
import type { UAttempt } from './attempts';
import { parseDay, shiftDay, weekdayKeyOf } from './dates';
import { uid } from './ids';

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

export interface WeeklyRoutineRollup {
  key: string;
  target: PlannedRoutineTarget;
  scheduled: number;
  extra: number;
  weeklyTarget: number;
  done: number;
  weeklyOnlyId?: string;
}

export interface WeeklySkillRollup {
  key: string;
  target: PlannedSkillTarget;
  scheduled: number;
  extra: number;
  weeklyTarget: number;
  done: number;
  weeklyOnlyId?: string;
}

export interface WeeklyApparatusRollup {
  apparatus: Apparatus;
  routines: WeeklyRoutineRollup[];
  skills: WeeklySkillRollup[];
  repsTarget: number;
  repsDone: number;
}

export interface WeeklyPrepPlanRollup {
  id: string;
  categoryId: string;
  planId?: string;
  label: string;
  scheduled: number;
  target: number;
  done: number;
}

export interface WeeklyPrepCategoryRollup {
  categoryId: string;
  plans: WeeklyPrepPlanRollup[];
  sessionsTarget: number;
  sessionsDone: number;
}

export interface WeekPlanAggregate {
  weekStart: string;
  dates: string[];
  scheduledSessions: number;
  targetSessions: number;
  scheduledConditioningSessions: number;
  targetConditioningSessions: number;
  doneConditioningSessions: number;
  byApparatus: WeeklyApparatusRollup[];
  byPrepCategory: WeeklyPrepCategoryRollup[];
  totalRepsTarget: number;
  totalRepsDone: number;
}

function matchesWeeklyPrepEntry(
  item: { categoryId: string; planId?: string; title: string },
  categoryId: string,
  entry: PlannedWeeklyPrepTarget,
  needle: string,
): boolean {
  if (item.categoryId !== categoryId) return false;
  if (entry.planId) return item.planId === entry.planId;
  return item.title.trim().toLowerCase() === needle;
}

function computeWeeklyPrepCategoryRollups(
  dailyPrepBlocks: Array<Extract<PlannedBlock, { kind: 'PREP' }>>,
  weekMeta: WeekPlanMeta | undefined,
  dateSet: Set<string>,
  prepLogs?: PrepLog[],
): WeeklyPrepCategoryRollup[] {
  const seenCategories = new Set<string>();
  const categoryIds: string[] = [];
  const addCategory = (categoryId: string) => {
    if (!categoryId || seenCategories.has(categoryId)) return;
    seenCategories.add(categoryId);
    categoryIds.push(categoryId);
  };

  for (const catId of weekMeta?.selectedPrepCategories ?? []) addCategory(catId);
  for (const catId of Object.keys(weekMeta?.weeklyPrepPlans ?? {})) addCategory(catId);
  for (const block of dailyPrepBlocks) addCategory(block.categoryId);

  const weekPrepLogs = prepLogs?.filter((log) => dateSet.has(log.date));

  return categoryIds.map((categoryId) => {
    const entries = weekMeta?.weeklyPrepPlans?.[categoryId] ?? [];
    const plans: WeeklyPrepPlanRollup[] = entries.map((entry) => {
      const needle = entry.label.trim().toLowerCase();
      const target = Math.max(1, entry.target);
      let scheduled = 0;
      let doneFromBlocks = 0;

      for (const block of dailyPrepBlocks) {
        if (!matchesWeeklyPrepEntry(block, categoryId, entry, needle)) continue;
        scheduled += 1;
        if (block.done || Boolean(block.loggedId)) doneFromBlocks += 1;
      }

      const done = weekPrepLogs
        ? weekPrepLogs.filter((log) => matchesWeeklyPrepEntry(log, categoryId, entry, needle)).length
        : doneFromBlocks;

      return {
        id: entry.id,
        categoryId,
        planId: entry.planId,
        label: entry.label,
        scheduled,
        target,
        done,
      };
    });

    const sessionsTarget = plans.reduce((sum, plan) => sum + plan.target, 0);
    const sessionsDone = plans.reduce((sum, plan) => sum + Math.min(plan.done, plan.target), 0);

    return {
      categoryId,
      plans,
      sessionsTarget,
      sessionsDone,
    };
  });
}

export function aggregateWeekPlan(
  weekStart: string,
  dayPlans: readonly DayPlan[] | ReadonlyMap<string, DayPlan>,
  weekMeta: WeekPlanMeta | undefined,
  attempts: readonly UAttempt[] | ReadonlyMap<string, readonly UAttempt[]>,
  apparatusList: Apparatus[],
  options?: {
    prepLogs?: PrepLog[];
    resolveRoutineName?: (id: string) => string | string[] | undefined;
    resolveSkillName?: (id: string) => string | string[] | undefined;
  },
): WeekPlanAggregate {
  const dates = weekDaysOf(weekStart);
  const dateSet = new Set(dates);
  const activeDays: DayPlan[] = Array.isArray(dayPlans)
    ? dayPlans.filter((dp) => dateSet.has(dp.date) && !dp.isRest)
    : dates.map((d) => (dayPlans as ReadonlyMap<string, DayPlan>).get(d)).filter((dp): dp is DayPlan => Boolean(dp && !dp.isRest));
  const weekAttempts: UAttempt[] = Array.isArray(attempts)
    ? attempts.filter((a) => dateSet.has(a.date))
    : dates.flatMap((d) => (attempts as ReadonlyMap<string, readonly UAttempt[]>).get(d) ?? []);

  let scheduledSessions = 0;
  let scheduledConditioningSessions = 0;
  const dailyPrepBlocks: Array<Extract<PlannedBlock, { kind: 'PREP' }>> = [];

  const routineMaps = new Map<Apparatus, Map<string, { target: PlannedRoutineTarget; scheduled: number; weeklyOnlyId?: string; weeklyOnlyTarget: number }>>();
  const skillMaps = new Map<Apparatus, Map<string, { target: PlannedSkillTarget; scheduled: number; weeklyOnlyId?: string; weeklyOnlyTarget: number }>>();

  const ensureRoutineMap = (ap: Apparatus) => {
    let map = routineMaps.get(ap);
    if (!map) { map = new Map(); routineMaps.set(ap, map); }
    return map;
  };
  const ensureSkillMap = (ap: Apparatus) => {
    let map = skillMaps.get(ap);
    if (!map) { map = new Map(); skillMaps.set(ap, map); }
    return map;
  };

  for (const dp of activeDays) {
    scheduledSessions += dp.sessions.filter((s) => s.blocks.length > 0).length;
    for (const session of dp.sessions) {
      for (const block of session.blocks) {
        if (block.kind === 'PREP') {
          scheduledConditioningSessions += 1;
          dailyPrepBlocks.push(block);
          continue;
        }
        if (block.kind !== 'APPARATUS') continue;
        const rMap = ensureRoutineMap(block.apparatus);
        for (const rt of block.routines) {
          const key = routineTargetKey(block.apparatus, rt);
          const existing = rMap.get(key);
          if (existing) {
            existing.scheduled += rt.target;
            if (rt.countMode === 'NAILED') existing.target = { ...existing.target, countMode: 'NAILED' };
          } else {
            rMap.set(key, { target: rt, scheduled: rt.target, weeklyOnlyTarget: 0 });
          }
        }
        const sMap = ensureSkillMap(block.apparatus);
        for (const st of block.skills) {
          const key = skillTargetKey(block.apparatus, st);
          const existing = sMap.get(key);
          if (existing) {
            existing.scheduled += st.target;
            if (st.countMode === 'NAILED') existing.target = { ...existing.target, countMode: 'NAILED' };
          } else {
            sMap.set(key, { target: st, scheduled: st.target, weeklyOnlyTarget: 0 });
          }
        }
      }
    }
  }

  for (const ap of apparatusList) {
    const weeklyRoutines = weekMeta?.weeklyOnlyRoutines?.[ap] ?? [];
    if (weeklyRoutines.length) {
      const rMap = ensureRoutineMap(ap);
      for (const wr of weeklyRoutines) {
        const key = routineTargetKey(ap, wr);
        const existing = rMap.get(key);
        if (existing) {
          existing.weeklyOnlyId = existing.weeklyOnlyId ?? wr.id;
          existing.weeklyOnlyTarget += wr.target;
        } else {
          rMap.set(key, { target: wr, scheduled: 0, weeklyOnlyId: wr.id, weeklyOnlyTarget: wr.target });
        }
      }
    }
    const weeklySkills = weekMeta?.weeklyOnlySkills?.[ap] ?? [];
    if (weeklySkills.length) {
      const sMap = ensureSkillMap(ap);
      for (const ws of weeklySkills) {
        const key = skillTargetKey(ap, ws);
        const existing = sMap.get(key);
        if (existing) {
          existing.weeklyOnlyId = existing.weeklyOnlyId ?? ws.id;
          existing.weeklyOnlyTarget += ws.target;
        } else {
          sMap.set(key, { target: ws, scheduled: 0, weeklyOnlyId: ws.id, weeklyOnlyTarget: ws.target });
        }
      }
    }
  }

  let totalRepsTarget = 0;
  let totalRepsDone = 0;

  const byApparatus: WeeklyApparatusRollup[] = apparatusList.map((ap) => {
    const rMap = routineMaps.get(ap);
    const sMap = skillMaps.get(ap);
    const routines: WeeklyRoutineRollup[] = [];
    const skills: WeeklySkillRollup[] = [];
    let apTarget = 0;
    let apDone = 0;

    if (rMap) {
      for (const [key, entry] of rMap.entries()) {
        const extraFromMap = weekMeta?.extraTargetByRoutineKey?.[key] ?? 0;
        const extra = entry.weeklyOnlyTarget + Math.max(0, extraFromMap);
        const weeklyTarget = entry.scheduled + extra;
        const done = countMatchingRoutineAttempts(weekAttempts, entry.target, ap, dateSet, options?.resolveRoutineName);
        routines.push({
          key,
          target: entry.target,
          scheduled: entry.scheduled,
          extra,
          weeklyTarget,
          done,
          weeklyOnlyId: entry.weeklyOnlyId,
        });
        apTarget += weeklyTarget;
        apDone += Math.min(done, weeklyTarget);
      }
    }

    if (sMap) {
      for (const [key, entry] of sMap.entries()) {
        const extraFromMap = weekMeta?.extraTargetBySkillKey?.[key] ?? 0;
        const extra = entry.weeklyOnlyTarget + Math.max(0, extraFromMap);
        const weeklyTarget = entry.scheduled + extra;
        const done = countMatchingSkillAttempts(weekAttempts, entry.target, ap, dateSet, options?.resolveSkillName);
        skills.push({
          key,
          target: entry.target,
          scheduled: entry.scheduled,
          extra,
          weeklyTarget,
          done,
          weeklyOnlyId: entry.weeklyOnlyId,
        });
        apTarget += weeklyTarget;
        apDone += Math.min(done, weeklyTarget);
      }
    }

    totalRepsTarget += apTarget;
    totalRepsDone += apDone;
    return { apparatus: ap, routines, skills, repsTarget: apTarget, repsDone: apDone };
  });

  const targetSessions = weekMeta?.targetSessions ?? scheduledSessions;
  const targetConditioningSessions = weekMeta?.targetConditioningSessions ?? scheduledConditioningSessions;
  const doneConditioningSessions = options?.prepLogs
    ? options.prepLogs.filter((log) => dateSet.has(log.date)).length
    : activeDays.reduce(
      (sum, dp) => sum + dp.sessions.reduce((s, sess) => s + sess.blocks.filter((b) => b.kind === 'PREP' && (b.done || Boolean(b.loggedId))).length, 0),
      0,
    );

  const byPrepCategory = computeWeeklyPrepCategoryRollups(
    dailyPrepBlocks,
    weekMeta,
    dateSet,
    options?.prepLogs,
  );

  return {
    weekStart,
    dates,
    scheduledSessions,
    targetSessions,
    scheduledConditioningSessions,
    targetConditioningSessions,
    doneConditioningSessions,
    byApparatus,
    byPrepCategory,
    totalRepsTarget,
    totalRepsDone,
  };
}

export function computeSessionCalculatedMinutes(session: PlannedSession): number {
  return session.blocks.reduce((sum, block) => (
    sum + (block.kind === 'APPARATUS' ? block.minutes : block.durationMinutes)
  ), 0);
}

export function cloneBlockWithNewIds(block: PlannedBlock, resetDone = true): PlannedBlock {
  if (block.kind === 'APPARATUS') {
    return {
      ...block,
      id: uid(),
      routines: block.routines.map((rt) => ({ ...rt, id: uid() })),
      skills: block.skills.map((st) => ({ ...st, id: uid() })),
    };
  }
  return {
    ...block,
    id: uid(),
    done: resetDone ? false : block.done,
    loggedId: resetDone ? undefined : block.loggedId,
    items: block.items.map((item) => ({ ...item, id: uid(), done: resetDone ? false : item.done })),
  };
}

export function cloneSessionWithNewIds(session: PlannedSession, resetDone = true): PlannedSession {
  return {
    ...session,
    id: uid(),
    blocks: session.blocks.map((block) => cloneBlockWithNewIds(block, resetDone)),
  };
}

export interface GenericSlot {
  slotKey: string;
  kind: 'ROUTINE' | 'SKILL';
  apparatus: Apparatus;
  label: string;
  length?: RoutineType;
  environmentTag?: EnvironmentTag;
  countMode: TargetCountMode;
}

export function collectGenericSlots(template: PlanTemplate, dayIndices?: number[]): GenericSlot[] {
  const seen = new Map<string, GenericSlot>();
  const days = dayIndices
    ? dayIndices.map((idx) => template.days[idx]).filter((d): d is PlanTemplateDay => Boolean(d))
    : template.days;
  for (const day of days) {
    for (const session of day.sessions) {
      for (const block of session.blocks) {
        if (block.kind !== 'APPARATUS') continue;
        for (const rt of block.routines) {
          if (!rt.isGeneric && rt.routineId) continue;
          const slotKey = routineTargetKey(block.apparatus, rt);
          if (!seen.has(slotKey)) {
            seen.set(slotKey, {
              slotKey,
              kind: 'ROUTINE',
              apparatus: block.apparatus,
              label: rt.label,
              length: block.apparatus === 'VT' ? undefined : rt.length,
              countMode: rt.countMode,
            });
          }
        }
        for (const st of block.skills) {
          if (!st.isGeneric && st.skillId) continue;
          const slotKey = skillTargetKey(block.apparatus, st);
          if (!seen.has(slotKey)) {
            seen.set(slotKey, {
              slotKey,
              kind: 'SKILL',
              apparatus: block.apparatus,
              label: st.label,
              environmentTag: st.environmentTag,
              countMode: st.countMode,
            });
          }
        }
      }
    }
  }
  return [...seen.values()];
}

export interface ApplyPlanDayAssignment { date: string; templateDayIndex: number }

function applyTemplateDayToDate(
  nextMap: Map<string, DayPlan>, targetDate: string, tplDay: PlanTemplateDay, mode: 'replace' | 'merge',
  bindings: Record<string, string | undefined>, routineById: Map<string, Routine>, skillById: Map<string, Skill>,
  resolveSkillLabel?: (skill: Skill) => string,
): void {
  const clonedSessions = tplDay.sessions.map((session) => {
    const cloned = cloneSessionWithNewIds(session, true);
    return {
      ...cloned,
      blocks: cloned.blocks.map((block): PlannedBlock => {
        if (block.kind !== 'APPARATUS') return block;
        return {
          ...block,
          routines: block.routines.map((rt) => {
            if (!rt.isGeneric && rt.routineId) return rt;
            const boundId = bindings[routineTargetKey(block.apparatus, rt)];
            const bound = boundId ? routineById.get(boundId) : undefined;
            return bound ? { ...rt, routineId: bound.id, label: bound.name, isGeneric: false } : rt;
          }),
          skills: block.skills.map((st) => {
            if (!st.isGeneric && st.skillId) return st;
            const boundId = bindings[skillTargetKey(block.apparatus, st)];
            const bound = boundId ? skillById.get(boundId) : undefined;
            if (!bound) return st;
            return { ...st, skillId: bound.id, label: resolveSkillLabel ? resolveSkillLabel(bound) : bound.nameEn, isGeneric: false };
          }),
        };
      }),
    };
  });

  const existing = nextMap.get(targetDate);
  if (mode === 'merge' && existing) {
    const mergedSessions = [...existing.sessions, ...clonedSessions];
    if (!existing.isRest && mergedSessions.length === 0) nextMap.delete(targetDate);
    else nextMap.set(targetDate, { date: targetDate, isRest: clonedSessions.length > 0 ? false : existing.isRest, sessions: mergedSessions });
  } else if (clonedSessions.length > 0) {
    nextMap.set(targetDate, { date: targetDate, isRest: false, sessions: clonedSessions });
  } else if (mode === 'replace') {
    nextMap.delete(targetDate);
  }
}

export function applyPlanTemplateToDays(
  dayPlans: DayPlan[], template: PlanTemplate, startDate: string, mode: 'replace' | 'merge',
  bindings: Record<string, string | undefined>, routines: Routine[], skills: Skill[],
  resolveSkillLabel?: (skill: Skill) => string, dayAssignments?: ApplyPlanDayAssignment[],
): DayPlan[] {
  const routineById = new Map(routines.map((r) => [r.id, r]));
  const skillById = new Map(skills.map((s) => [s.id, s]));
  const weekDates = weekDaysOf(startDate);
  const nextMap = new Map(dayPlans.map((dp) => [dp.date, dp]));

  if (dayAssignments) {
    for (const { date, templateDayIndex } of dayAssignments) {
      const tplDay = template.days[templateDayIndex];
      if (tplDay) applyTemplateDayToDate(nextMap, date, tplDay, mode, bindings, routineById, skillById, resolveSkillLabel);
    }
    return [...nextMap.values()];
  }

  template.days.forEach((tplDay, index) => {
    let targetDate = shiftDay(startDate, index);
    if (template.shape === 'WEEKDAYS' && tplDay.weekday) {
      const match = weekDates.find((d) => weekdayKeyOf(d) === tplDay.weekday);
      if (match) targetDate = match;
    }
    applyTemplateDayToDate(nextMap, targetDate, tplDay, mode, bindings, routineById, skillById, resolveSkillLabel);
  });

  return [...nextMap.values()];
}

export function isPlanBlockModified(
  block: PlannedBlock,
  defaults: { apparatusMinutes: number; prepCategoryName?: string; prepDefaultMinutes?: number },
): boolean {
  if (block.kind === 'APPARATUS') {
    return block.routines.length > 0 || block.skills.length > 0 || block.minutes !== defaults.apparatusMinutes;
  }
  return Boolean(block.planId) || block.mode !== 'SIMPLE' || block.durationMinutes !== (defaults.prepDefaultMinutes ?? 20) || block.items.length > 0 || block.title.trim() !== (defaults.prepCategoryName ?? '').trim();
}
