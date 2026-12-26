import type { Apparatus, AppState, DayPlan, PlanTemplate, WeekPlanMeta } from '../../types';
import { uid } from '../../utils/ids';
import { cloneBlockWithNewIds, cloneSessionWithNewIds, weekDaysOf } from '../../utils/planning';
import { isWeekdayDefaultRest, weekdayDefaultMinutes } from '../appStorage';
import { removeById, upsert } from './shared';

export function upsertDayPlan(state: AppState, dayPlan: DayPlan): AppState {
  const rest = state.dayPlans.filter((entry) => entry.date !== dayPlan.date);
  const hasAnyBlock = dayPlan.sessions.some((s) => s.blocks.length > 0);
  if (!dayPlan.isRest && !hasAnyBlock) {
    if (!isWeekdayDefaultRest(state.settings, dayPlan.date)) {
      return { ...state, dayPlans: rest };
    }
    return { ...state, dayPlans: [...rest, { date: dayPlan.date, isRest: false, sessions: [] }] };
  }
  return { ...state, dayPlans: [...rest, dayPlan] };
}

export function toggleRestDay(state: AppState, date: string): AppState {
  const existing = state.dayPlans.find((entry) => entry.date === date);
  const currentRest = existing ? existing.isRest : isWeekdayDefaultRest(state.settings, date);
  const next: DayPlan = existing
    ? { ...existing, isRest: !currentRest }
    : { date, isRest: !currentRest, sessions: [] };
  return upsertDayPlan(state, next);
}

const isEmptyWeekMeta = (meta: WeekPlanMeta): boolean =>
  meta.targetSessions === undefined &&
  meta.targetConditioningSessions === undefined &&
  !Object.keys(meta.extraTargetByRoutineKey ?? {}).length &&
  !Object.keys(meta.extraTargetBySkillKey ?? {}).length &&
  !Object.values(meta.weeklyOnlyRoutines ?? {}).some((list) => (list?.length ?? 0) > 0) &&
  !Object.values(meta.weeklyOnlySkills ?? {}).some((list) => (list?.length ?? 0) > 0) &&
  !(meta.selectedApparatus?.length ?? 0) &&
  !(meta.selectedPrepCategories?.length ?? 0) &&
  !Object.values(meta.weeklyPrepPlans ?? {}).some((list) => (list?.length ?? 0) > 0);

export function upsertWeekPlanMeta(state: AppState, meta: WeekPlanMeta): AppState {
  const rest = state.weekPlans.filter((entry) => entry.weekStart !== meta.weekStart);
  return { ...state, weekPlans: isEmptyWeekMeta(meta) ? rest : [...rest, meta] };
}

export function upsertPlanTemplate(state: AppState, template: PlanTemplate): AppState {
  return { ...state, planTemplates: upsert(state.planTemplates, template) };
}

export function deletePlanTemplate(state: AppState, id: string): AppState {
  return { ...state, planTemplates: removeById(state.planTemplates, id) };
}

/** Pull-only copy from an earlier week (`fromWeekStart < toWeekStart`). */
export function copyFromPastWeek(state: AppState, fromWeekStart: string, toWeekStart: string, _mondayFirst?: boolean): AppState {
  if (fromWeekStart >= toWeekStart) return state;
  const fromDays = weekDaysOf(fromWeekStart);
  const toDays = weekDaysOf(toWeekStart);
  const planByDate = new Map(state.dayPlans.map((dp) => [dp.date, dp]));

  let next = state;
  for (let i = 0; i < 7; i += 1) {
    const src = planByDate.get(fromDays[i]);
    if (!src) {
      const existingTarget = planByDate.get(toDays[i]);
      if (existingTarget) next = upsertDayPlan(next, { date: toDays[i], isRest: false, sessions: [] });
      continue;
    }
    next = upsertDayPlan(next, {
      date: toDays[i],
      isRest: src.isRest,
      sessions: src.sessions.map((session) => cloneSessionWithNewIds(session, true)),
    });
  }

  const fromMeta = state.weekPlans.find((entry) => entry.weekStart === fromWeekStart);
  if (fromMeta) {
    next = upsertWeekPlanMeta(next, {
      ...fromMeta,
      weekStart: toWeekStart,
      weeklyOnlyRoutines: fromMeta.weeklyOnlyRoutines
        ? Object.fromEntries(Object.entries(fromMeta.weeklyOnlyRoutines).map(([ap, list]) => [ap, list?.map((rt) => ({ ...rt, id: uid() }))]))
        : undefined,
      weeklyOnlySkills: fromMeta.weeklyOnlySkills
        ? Object.fromEntries(Object.entries(fromMeta.weeklyOnlySkills).map(([ap, list]) => [ap, list?.map((st) => ({ ...st, id: uid() }))]))
        : undefined,
      weeklyPrepPlans: fromMeta.weeklyPrepPlans
        ? Object.fromEntries(Object.entries(fromMeta.weeklyPrepPlans).map(([catId, list]) => [catId, list.map((p) => ({ ...p, id: uid() }))]))
        : undefined,
    });
  }
  return next;
}

/** Pull-only copy from an earlier day (`fromDate < toDate`). */
export function copyFromPastDay(state: AppState, fromDate: string, toDate: string): AppState {
  if (fromDate >= toDate) return state;
  const src = state.dayPlans.find((entry) => entry.date === fromDate);
  if (!src || (!src.isRest && src.sessions.length === 0)) return state;
  return upsertDayPlan(state, {
    date: toDate,
    isRest: src.isRest,
    sessions: src.sessions.map((session) => cloneSessionWithNewIds(session, true)),
  });
}

/** Pull-only copy of apparatus block(s) from an earlier day (`fromDate < toDate`). */
export function copyApparatusFromPastDay(
  state: AppState,
  fromDate: string,
  toDate: string,
  apparatus: Apparatus,
  options?: { targetSessionId?: string; replaceBlockId?: string },
): AppState {
  if (fromDate >= toDate) return state;
  const src = state.dayPlans.find((entry) => entry.date === fromDate);
  if (!src) return state;

  const srcBlocks = src.sessions
    .flatMap((session) => session.blocks)
    .filter((block): block is Extract<AppState['dayPlans'][number]['sessions'][number]['blocks'][number], { kind: 'APPARATUS' }> =>
      block.kind === 'APPARATUS' && block.apparatus === apparatus);
  if (!srcBlocks.length) return state;

  const clonedBlocks = srcBlocks.map((block) => cloneBlockWithNewIds(block, true));
  const targetDay = state.dayPlans.find((entry) => entry.date === toDate);

  if (!targetDay || targetDay.sessions.length === 0) {
    return upsertDayPlan(state, {
      date: toDate,
      isRest: false,
      sessions: [{
        id: uid(),
        name: 'Session 1',
        durationMinutes: weekdayDefaultMinutes(state.settings, toDate),
        blocks: clonedBlocks,
      }],
    });
  }

  const targetSessionId = options?.targetSessionId ?? targetDay.sessions[0].id;
  const nextSessions = targetDay.sessions.map((session) => {
    if (session.id !== targetSessionId) return session;
    if (options?.replaceBlockId) {
      const idx = session.blocks.findIndex((b) => b.id === options.replaceBlockId);
      if (idx >= 0) {
        const blocks = [...session.blocks];
        blocks.splice(idx, 1, ...clonedBlocks);
        return { ...session, blocks };
      }
    }
    return { ...session, blocks: [...session.blocks, ...clonedBlocks] };
  });

  return upsertDayPlan(state, {
    date: toDate,
    isRest: false,
    sessions: nextSessions,
  });
}
