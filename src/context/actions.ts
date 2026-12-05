import type {
  Apparatus, AppState, AttendanceStatus, CoachAthlete, CoachCategory, CoachGroup, CoachInjury,
  CoachMusicAssignment, CoachMusicFolder, CoachMusicTargetType, CoachMusicTrack, CoachNote,
  CoachPerson, CoachPlace, DayPlan, EnvironmentTag, FocusChallengeLog, FocusCounterLog, Landing, LearningStatus,
  LogKind, PlannedBlock, PlanTemplate, PrepCategory, PrepLog, PrepPlan, PrepPlanMode, Rating, Routine, RoutineType, Settings, Skill, TrainingDayMeta,
  WeekPlanMeta,
} from '../types';
import type { AttemptKind } from '../utils/attempts';
import { todayKey } from '../utils/dates';
import { cloneBlockWithNewIds, cloneSessionWithNewIds, weekDaysOf } from '../utils/planning';
import { defaultSettings, isWeekdayDefaultRest, weekdayDefaultMinutes } from './appStorage';
import { BUILTIN_PREP_CATEGORIES } from '../data/prepCategories';
import { uid } from '../utils/ids';

/**
 * Pure state transitions. Every function returns a new AppState and never creates ids or timestamps itself
 * (React may run an updater twice), so callers pass them in.
 */

export const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((entry) => entry.id === item.id) ? list.map((entry) => (entry.id === item.id ? item : entry)) : [...list, item];

export const removeById = <T extends { id: string }>(list: T[], id: string): T[] => list.filter((entry) => entry.id !== id);

export interface NewAttempt {
  id: string;
  kind: AttemptKind;
  apparatus: Apparatus;
  targetId: string;
  date: string;
  loggedAt: string;
  nailed: boolean;
  routineType?: RoutineType;
  environmentTag?: EnvironmentTag;
}

export function addAttempt(state: AppState, a: NewAttempt): AppState {
  const base = { id: a.id, date: a.date, loggedAt: a.loggedAt, nailed: a.nailed, environmentTag: a.environmentTag };
  if (a.kind === 'routine') {
    return { ...state, routineAttempts: [...state.routineAttempts, { ...base, apparatus: a.apparatus, routineId: a.targetId, routineType: a.routineType ?? 'FULL' }] };
  }
  if (a.kind === 'vault') {
    const vault = state.routines.find((routine) => routine.id === a.targetId);
    return { ...state, vaultAttempts: [...state.vaultAttempts, { ...base, vaultRoutineId: a.targetId, vaultName: vault?.name, vaultGroup: vault?.vaultGroup, dValue: vault?.manualDScore }] };
  }
  const learningStatus = state.learningSkills.find((entry) => entry.skillId === a.targetId)?.status;
  return { ...state, skillAttempts: [...state.skillAttempts, { ...base, apparatus: a.apparatus, skillId: a.targetId, ...(learningStatus ? { learningStatus } : {}) }] };
}

export interface AttemptPatch {
  nailed?: boolean;
  date?: string;
  loggedAt?: string;
  routineType?: RoutineType;
  landing?: Landing | undefined;
  execution?: Rating | undefined;
  environmentTag?: EnvironmentTag | undefined;
  notes?: string | undefined;
}

export function patchAttempt(state: AppState, kind: AttemptKind, id: string, patch: AttemptPatch): AppState {
  const apply = <T extends { id: string }>(list: T[]): T[] => list.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
  if (kind === 'routine') return { ...state, routineAttempts: apply(state.routineAttempts) };
  const { routineType: _routineType, ...rest } = patch;
  if (kind === 'vault') return { ...state, vaultAttempts: state.vaultAttempts.map((entry) => (entry.id === id ? { ...entry, ...rest } : entry)) };
  return { ...state, skillAttempts: state.skillAttempts.map((entry) => (entry.id === id ? { ...entry, ...rest } : entry)) };
}

export function deleteAttempt(state: AppState, kind: AttemptKind, id: string): AppState {
  if (kind === 'routine') return { ...state, routineAttempts: removeById(state.routineAttempts, id) };
  if (kind === 'vault') return { ...state, vaultAttempts: removeById(state.vaultAttempts, id) };
  return { ...state, skillAttempts: removeById(state.skillAttempts, id) };
}

/** Remembers the last mode / target per apparatus and the last length / environment per target. */
export function rememberLog(
  state: AppState, apparatus: Apparatus, kind: LogKind, targetId: string | undefined,
  extra?: { routineType?: RoutineType; environmentTag?: EnvironmentTag | null },
): AppState {
  const prefs = state.settings.lastLogPreferences;
  const byTarget = { ...prefs.byTarget };
  if (targetId && extra) {
    const current = { ...byTarget[targetId] };
    if (extra.routineType) current.routineType = extra.routineType;
    if (extra.environmentTag === null) delete current.environmentTag;
    else if (extra.environmentTag) current.environmentTag = extra.environmentTag;
    byTarget[targetId] = current;
  }
  return {
    ...state,
    settings: {
      ...state.settings,
      lastLogPreferences: {
        ...prefs,
        byApparatus: { ...prefs.byApparatus, [apparatus]: { kind, targetId } },
        byTarget,
      },
    },
  };
}

/** Remembers the last-used Prep plan for a Prep category. */
export function rememberPrepLog(state: AppState, categoryId: string, planId: string | undefined): AppState {
  const prefs = state.settings.lastLogPreferences;
  return {
    ...state,
    settings: {
      ...state.settings,
      lastLogPreferences: {
        ...prefs,
        byPrepCategory: { ...(prefs.byPrepCategory ?? {}), [categoryId]: { planId } },
      },
    },
  };
}

export function ensureLearningSkill(state: AppState, skillId: string, learningId: string): AppState {
  if (state.learningSkills.some((entry) => entry.skillId === skillId)) return state;
  return {
    ...state,
    learningSkills: [
      ...state.learningSkills,
      { id: learningId, skillId, status: 'LEARNING', environmentTags: [], notes: '' },
    ],
  };
}

function backfillSkillAttempts(skillAttempts: AppState['skillAttempts'], skillId: string, prevStatus: LearningStatus | undefined, nextStatus: LearningStatus) {
  if (!prevStatus || prevStatus === nextStatus) return skillAttempts;
  let changed = false;
  const next = skillAttempts.map((entry) => {
    if (entry.skillId === skillId && entry.learningStatus === undefined) {
      changed = true;
      return { ...entry, learningStatus: prevStatus };
    }
    return entry;
  });
  return changed ? next : skillAttempts;
}

export function changeSkillPhase(state: AppState, skillId: string, nextStatus: LearningStatus, learningId: string): AppState {
  const existing = state.learningSkills.find((entry) => entry.skillId === skillId);
  const record = existing
    ? { ...existing, status: nextStatus }
    : { id: learningId, skillId, status: nextStatus, environmentTags: [], notes: '' };
  return {
    ...state,
    learningSkills: upsert(state.learningSkills, record),
    skillAttempts: backfillSkillAttempts(state.skillAttempts, skillId, existing?.status, nextStatus),
  };
}

export function saveSkill(
  state: AppState,
  skill: Skill,
  learning: { status: AppState['learningSkills'][number]['status']; environmentTags: EnvironmentTag[]; notes: string; customName?: string } | undefined,
  learningId: string,
): AppState {
  const existing = state.learningSkills.find((entry) => entry.skillId === skill.id);
  // Official CoP skills stay in the read-only static catalog; only personal LearningSkill is stored in IDB.
  const skills = skill.source === 'COP_2025_2028' ? state.skills : upsert(state.skills, skill);
  if (!learning) {
    return { ...state, skills };
  }
  const record = { id: existing?.id ?? learningId, skillId: skill.id, ...learning };
  return {
    ...state,
    skills,
    learningSkills: upsert(state.learningSkills, record),
    skillAttempts: backfillSkillAttempts(state.skillAttempts, skill.id, existing?.status, learning.status),
  };
}

/** Deletes the skill's learning record and attempts (and its custom definition if unused by any routine). Routines keep their elements. */
export function deleteSkill(state: AppState, skillId: string): AppState {
  const usedInRoutine = state.routines.some((routine) => routine.slots.some((slot) => slot.skillId === skillId));
  return {
    ...state,
    skills: usedInRoutine ? state.skills : removeById(state.skills, skillId),
    learningSkills: state.learningSkills.filter((entry) => entry.skillId !== skillId),
    skillAttempts: state.skillAttempts.filter((entry) => entry.skillId !== skillId),
  };
}

/** Deletes the routine / saved vault with its training attempts. Meets keep their scores and lose the link. */
export function deleteRoutine(state: AppState, routineId: string): AppState {
  return {
    ...state,
    routines: removeById(state.routines, routineId),
    routineAttempts: state.routineAttempts.filter((entry) => entry.routineId !== routineId),
    vaultAttempts: state.vaultAttempts.filter((entry) => entry.vaultRoutineId !== routineId),
    competitions: state.competitions.map((meet) => ({
      ...meet,
      events: meet.events.map((event) => ({
        ...event,
        ...(event.routineId === routineId ? { routineId: undefined, routineMode: 'NONE' as const, skillOverrides: [] } : {}),
        vaults: event.vaults?.map((vault) => (vault.vaultRoutineId === routineId ? { ...vault, vaultRoutineId: undefined } : vault)),
      })),
    })),
  };
}

const isEmptyMeta = (meta: TrainingDayMeta): boolean =>
  meta.totalDurationMinutes === undefined && !Object.keys(meta.apparatusDurations ?? {}).length &&
  meta.energyBefore === undefined && meta.satisfaction === undefined && meta.soreness === undefined &&
  !(meta.sorenessAreas?.length) && !meta.dayNotes;

/** Patches the daily log of one day. A log with nothing left in it is removed. */
export function patchDayMeta(state: AppState, date: string, patch: Partial<TrainingDayMeta>): AppState {
  const current = state.dayMeta.find((entry) => entry.date === date) ?? { date };
  const next: TrainingDayMeta = { ...current, ...patch, date };
  if (next.soreness === undefined) next.sorenessAreas = undefined;
  const rest = state.dayMeta.filter((entry) => entry.date !== date);
  return { ...state, dayMeta: isEmptyMeta(next) ? rest : [...rest, next] };
}

export const deleteDayMeta = (state: AppState, date: string): AppState =>
  ({ ...state, dayMeta: state.dayMeta.filter((entry) => entry.date !== date) });

const appendIfMissing = <T extends { id: string }>(list: T[], item: T): T[] =>
  (list.some((entry) => entry.id === item.id) ? list : [...list, item]);

export function restoreAttemptRecord(
  state: AppState,
  kind: AttemptKind,
  record: AppState['routineAttempts'][number] | AppState['vaultAttempts'][number] | AppState['skillAttempts'][number],
): AppState {
  if (kind === 'routine') return { ...state, routineAttempts: appendIfMissing(state.routineAttempts, record as AppState['routineAttempts'][number]) };
  if (kind === 'vault') return { ...state, vaultAttempts: appendIfMissing(state.vaultAttempts, record as AppState['vaultAttempts'][number]) };
  return { ...state, skillAttempts: appendIfMissing(state.skillAttempts, record as AppState['skillAttempts'][number]) };
}

export function restorePrepLog(state: AppState, log: PrepLog): AppState {
  return { ...state, prepLogs: appendIfMissing(state.prepLogs, log) };
}

/**
 * Upserts a live PrepLog and synchronizes any linked (or matching unlogged) planned PREP block on `record.date`.
 * Keeps `block.loggedId`, `block.items`, and `block.done` in sync without creating duplicate records.
 */
export function upsertLivePrepLog(
  state: AppState,
  record: PrepLog,
  options?: {
    blockTarget?: { sessionId: string; blockId: string };
    done?: boolean;
  },
): AppState {
  let next: AppState = { ...state, prepLogs: upsert(state.prepLogs, record) };
  const dayPlan = next.dayPlans.find((dp) => dp.date === record.date);
  if (!dayPlan) return next;

  let targetRef: { sessionId: string; blockId: string } | undefined = options?.blockTarget;
  if (!targetRef) {
    for (const sess of dayPlan.sessions) {
      const linked = sess.blocks.find((b) => b.kind === 'PREP' && b.loggedId === record.id);
      if (linked) {
        targetRef = { sessionId: sess.id, blockId: linked.id };
        break;
      }
    }
  }
  if (!targetRef) {
    const unlogged = dayPlan.sessions.flatMap((sess) =>
      sess.blocks
        .filter((b): b is Extract<PlannedBlock, { kind: 'PREP' }> => b.kind === 'PREP' && !b.loggedId && !b.done)
        .map((b) => ({ sessionId: sess.id, block: b })),
    );
    if (record.planId) {
      const match = unlogged.find((u) => u.block.planId === record.planId);
      if (match) targetRef = { sessionId: match.sessionId, blockId: match.block.id };
    }
    if (!targetRef) {
      const catMatches = unlogged.filter((u) => u.block.categoryId === record.categoryId);
      if (catMatches.length === 1) {
        targetRef = { sessionId: catMatches[0].sessionId, blockId: catMatches[0].block.id };
      }
    }
  }

  if (!targetRef) return next;

  const computeDone = (b: Extract<PlannedBlock, { kind: 'PREP' }>): boolean => {
    if (options?.done !== undefined) return options.done;
    if (record.mode === 'SETS_REPS') {
      const sets = record.items.flatMap((it) => it.sets ?? []);
      if (sets.length > 0) return sets.every((s) => s.status === 'DONE' || s.status === 'FAILED' || s.status === 'SKIPPED');
    }
    if (record.mode === 'DURATION_FOCUS' || record.items.length === 0) return true;
    if (record.items.some((it) => it.done !== undefined)) {
      return record.items.every((it) => Boolean(it.done));
    }
    return Boolean(b.done);
  };

  next = {
    ...next,
    dayPlans: next.dayPlans.map((dp) => (
      dp.date !== record.date ? dp : {
        ...dp,
        sessions: dp.sessions.map((sess) => (
          sess.id !== targetRef!.sessionId ? sess : {
            ...sess,
            blocks: sess.blocks.map((b) => (
              b.id === targetRef!.blockId && b.kind === 'PREP'
                ? { ...b, loggedId: record.id, items: record.items, done: computeDone(b) }
                : b
            )),
          }
        )),
      }
    )),
  };
  return next;
}

/** Deletes a PrepLog and cleanly detaches `loggedId` / resets `done` on any linked planned PREP block. */
export function deleteLivePrepLog(state: AppState, logId: string): AppState {
  return {
    ...state,
    prepLogs: removeById(state.prepLogs, logId),
    dayPlans: state.dayPlans.map((dp) => ({
      ...dp,
      sessions: dp.sessions.map((sess) => ({
        ...sess,
        blocks: sess.blocks.map((b) => (
          b.kind === 'PREP' && b.loggedId === logId
            ? { ...b, loggedId: undefined, done: false }
            : b
        )),
      })),
    })),
  };
}

export function restorePrepPlan(state: AppState, plan: PrepPlan): AppState {
  return { ...state, prepPlans: appendIfMissing(state.prepPlans, plan) };
}

export function addFocusCounterLog(state: AppState, log: FocusCounterLog): AppState {
  return { ...state, focusCounterLogs: upsert(state.focusCounterLogs, log) };
}

export function deleteFocusCounterLog(state: AppState, id: string): AppState {
  return { ...state, focusCounterLogs: removeById(state.focusCounterLogs, id) };
}

export function restoreFocusCounterLog(state: AppState, log: FocusCounterLog): AppState {
  return { ...state, focusCounterLogs: appendIfMissing(state.focusCounterLogs, log) };
}

export function addFocusChallengeLog(state: AppState, log: FocusChallengeLog): AppState {
  return { ...state, focusChallengeLogs: upsert(state.focusChallengeLogs, log) };
}

export function deleteFocusChallengeLog(state: AppState, id: string): AppState {
  return { ...state, focusChallengeLogs: removeById(state.focusChallengeLogs, id) };
}

export function restoreFocusChallengeLog(state: AppState, log: FocusChallengeLog): AppState {
  return { ...state, focusChallengeLogs: appendIfMissing(state.focusChallengeLogs, log) };
}

export function recordPrepMru(settings: Settings, categoryId?: string, mode?: PrepPlanMode): Settings {
  const recentPrepCategories = categoryId
    ? [categoryId, ...(settings.recentPrepCategories ?? []).filter((id) => id !== categoryId)].slice(0, 10)
    : settings.recentPrepCategories;
  const recentPrepModes = mode
    ? [mode, ...(settings.recentPrepModes ?? []).filter((m) => m !== mode)].slice(0, 10)
    : settings.recentPrepModes;
  return {
    ...settings,
    recentPrepCategories,
    recentPrepModes,
  };
}

export function deletePrepCategory(state: AppState, categoryId: string): AppState {
  const cat = state.prepCategories.find((c) => c.id === categoryId);
  if (!cat || cat.isBuiltin) return state;
  return {
    ...state,
    prepCategories: state.prepCategories.filter((c) => c.id !== categoryId),
    prepPlans: state.prepPlans.map((p) => (p.categoryId === categoryId ? { ...p, categoryId: 'other' } : p)),
    prepLogs: state.prepLogs.map((l) => (l.categoryId === categoryId ? { ...l, categoryId: 'other' } : l)),
    settings: {
      ...state.settings,
      visiblePrepCategories: state.settings.visiblePrepCategories.filter((id) => id !== categoryId),
      trainingDockButtons: state.settings.trainingDockButtons.filter((b) => b !== `PREP:${categoryId}`),
      prepDockButtons: (state.settings.prepDockButtons ?? []).filter((id) => id !== categoryId),
      hiddenPrepCategories: (state.settings.hiddenPrepCategories ?? []).filter((id) => id !== categoryId),
      recentPrepCategories: (state.settings.recentPrepCategories ?? []).filter((id) => id !== categoryId),
    },
  };
}

export function upsertPrepCategory(state: AppState, category: PrepCategory): AppState {
  return { ...state, prepCategories: upsert(state.prepCategories, category).sort((a, b) => a.order - b.order) };
}

export function restoreCompetition(state: AppState, meet: AppState['competitions'][number]): AppState {
  return { ...state, competitions: appendIfMissing(state.competitions, meet) };
}

export interface SkillDeleteSnapshot {
  skill?: Skill;
  learning?: AppState['learningSkills'][number];
  attempts: AppState['skillAttempts'];
  routines: Routine[];
}

export function snapshotSkillDelete(state: AppState, skillId: string): SkillDeleteSnapshot | null {
  const skill = state.skills.find((entry) => entry.id === skillId);
  const learning = state.learningSkills.find((entry) => entry.skillId === skillId);
  const attempts = state.skillAttempts.filter((entry) => entry.skillId === skillId);
  const routines = state.routines.filter((routine) => routine.slots.some((slot) => slot.skillId === skillId));
  if (!skill && !learning && !attempts.length && !routines.length) return null;
  return { skill, learning, attempts, routines };
}

export function restoreSkillBundle(state: AppState, snap: SkillDeleteSnapshot): AppState {
  let routines = state.routines;
  for (const prevRoutine of snap.routines) {
    routines = routines.map((r) => (r.id === prevRoutine.id ? prevRoutine : r));
  }
  return {
    ...state,
    skills: snap.skill ? appendIfMissing(state.skills, snap.skill) : state.skills,
    learningSkills: snap.learning ? appendIfMissing(state.learningSkills, snap.learning) : state.learningSkills,
    skillAttempts: snap.attempts.reduce((acc, item) => appendIfMissing(acc, item), state.skillAttempts),
    routines,
  };
}

export interface RoutineDeleteSnapshot {
  routine: Routine;
  routineAttempts: AppState['routineAttempts'];
  vaultAttempts: AppState['vaultAttempts'];
  competitions: AppState['competitions'];
}

export function snapshotRoutineDelete(state: AppState, routineId: string): RoutineDeleteSnapshot | null {
  const routine = state.routines.find((entry) => entry.id === routineId);
  if (!routine) return null;
  return {
    routine,
    routineAttempts: state.routineAttempts.filter((entry) => entry.routineId === routineId),
    vaultAttempts: state.vaultAttempts.filter((entry) => entry.vaultRoutineId === routineId),
    competitions: state.competitions.filter((meet) =>
      meet.events.some((ev) => ev.routineId === routineId || ev.vaults?.some((v) => v.vaultRoutineId === routineId))),
  };
}

export function restoreRoutineBundle(state: AppState, snap: RoutineDeleteSnapshot): AppState {
  let competitions = state.competitions;
  for (const prevMeet of snap.competitions) {
    competitions = competitions.map((m) => (m.id === prevMeet.id ? prevMeet : m));
  }
  return {
    ...state,
    routines: appendIfMissing(state.routines, snap.routine),
    routineAttempts: snap.routineAttempts.reduce((acc, item) => appendIfMissing(acc, item), state.routineAttempts),
    vaultAttempts: snap.vaultAttempts.reduce((acc, item) => appendIfMissing(acc, item), state.vaultAttempts),
    competitions,
  };
}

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
  !Object.values(meta.weeklyOnlySkills ?? {}).some((list) => (list?.length ?? 0) > 0);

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

export type DeleteDataCategory =
  | 'attempts'
  | 'dayMeta'
  | 'routines'
  | 'skills'
  | 'plans'
  | 'prepLogs'
  | 'prepPlansAndCategories'
  | 'focusHistory'
  | 'competitions'
  | 'music'
  | 'settings';

export const DATED_DELETE_CATEGORIES: ReadonlySet<DeleteDataCategory> = new Set([
  'attempts',
  'dayMeta',
  'plans',
  'prepLogs',
  'focusHistory',
  'competitions',
]);

export interface DeleteDateRange {
  from?: string;
  to?: string;
}

function normalizeDeleteRange(dateRange?: DeleteDateRange): DeleteDateRange | undefined {
  if (!dateRange || (!dateRange.from && !dateRange.to)) return undefined;
  const { from, to } = dateRange;
  if (from && to && from > to) return { from: to, to: from };
  return { from, to };
}

function inDeleteRange(date: string, range?: DeleteDateRange): boolean {
  if (!range) return true;
  if (range.from && date < range.from) return false;
  if (range.to && date > range.to) return false;
  return true;
}

export function countDeletableRecords(
  state: AppState,
  dateRange?: DeleteDateRange,
): Record<DeleteDataCategory, number> {
  const range = normalizeDeleteRange(dateRange);
  return {
    attempts:
      state.routineAttempts.filter((a) => inDeleteRange(a.date, range)).length +
      state.vaultAttempts.filter((a) => inDeleteRange(a.date, range)).length +
      state.skillAttempts.filter((a) => inDeleteRange(a.date, range)).length,
    dayMeta: state.dayMeta.filter((m) => inDeleteRange(m.date, range)).length,
    routines: range ? 0 : state.routines.length,
    skills: range ? 0 : new Set([...state.skills.map((s) => s.id), ...state.learningSkills.map((ls) => ls.skillId)]).size,
    plans:
      state.dayPlans.filter((dp) => inDeleteRange(dp.date, range)).length +
      state.weekPlans.filter((wp) => inDeleteRange(wp.weekStart, range)).length +
      state.coachDayPlans.filter((dp) => inDeleteRange(dp.date, range)).length +
      (range ? 0 : state.planTemplates.length + state.coachRecurringPlans.length + state.coachPlanTemplates.length),
    prepLogs: state.prepLogs.filter((l) => inDeleteRange(l.date, range)).length,
    prepPlansAndCategories: range
      ? 0
      : state.prepPlans.length + state.prepCategories.filter((c) => !c.isBuiltin).length,
    focusHistory:
      state.focusCounterLogs.filter((l) => inDeleteRange(l.date, range)).length +
      state.focusChallengeLogs.filter((l) => inDeleteRange(l.date, range)).length,
    competitions: state.competitions.filter((c) => inDeleteRange(c.date, range)).length,
    music: range
      ? 0
      : state.coachMusicTracks.length + state.coachMusicFolders.length + state.coachMusicAssignments.length,
    settings: range ? 0 : 1,
  };
}

/**
 * Pure selective data deletion across macro categories with optional date-range filtering.
 * Non-dated library categories (`routines`, `skills`, `prepPlansAndCategories`, `settings`)
 * and `planTemplates` are ignored when a date range is active.
 */
export function deleteDataSubsections(
  state: AppState,
  selection: Partial<Record<DeleteDataCategory, boolean>>,
  dateRange?: DeleteDateRange,
): AppState {
  const range = normalizeDeleteRange(dateRange);
  const keepOutside = <T>(list: T[], getDate: (item: T) => string): T[] =>
    (range ? list.filter((item) => !inDeleteRange(getDate(item), range)) : []);

  let next: AppState = { ...state };

  if (selection.attempts) {
    next = {
      ...next,
      routineAttempts: keepOutside(next.routineAttempts, (a) => a.date),
      vaultAttempts: keepOutside(next.vaultAttempts, (a) => a.date),
      skillAttempts: keepOutside(next.skillAttempts, (a) => a.date),
    };
  }

  if (selection.dayMeta) {
    next = {
      ...next,
      dayMeta: keepOutside(next.dayMeta, (m) => m.date),
    };
  }

  if (selection.routines && !range) {
    next = {
      ...next,
      routines: [],
      routineAttempts: next.routineAttempts.map((a) => (a.routineId ? { ...a, routineId: undefined } : a)),
      vaultAttempts: next.vaultAttempts.map((a) => (a.vaultRoutineId ? { ...a, vaultRoutineId: undefined } : a)),
      competitions: next.competitions.map((meet) => ({
        ...meet,
        events: meet.events.map((ev) => ({
          ...ev,
          ...(ev.routineId ? { routineId: undefined, routineMode: 'NONE' as const, skillOverrides: [] } : {}),
          vaults: ev.vaults?.map((v) => (v.vaultRoutineId ? { ...v, vaultRoutineId: undefined } : v)),
        })),
      })),
    };
  }

  if (selection.skills && !range) {
    next = {
      ...next,
      skills: [],
      learningSkills: [],
    };
  }

  if (selection.plans) {
    next = {
      ...next,
      dayPlans: keepOutside(next.dayPlans, (dp) => dp.date),
      weekPlans: keepOutside(next.weekPlans, (wp) => wp.weekStart),
      planTemplates: range ? next.planTemplates : [],
      coachDayPlans: keepOutside(next.coachDayPlans, (dp) => dp.date),
      coachRecurringPlans: range ? next.coachRecurringPlans : [],
      coachPlanTemplates: range ? next.coachPlanTemplates : [],
    };
  }

  if (selection.prepLogs) {
    next = {
      ...next,
      prepLogs: keepOutside(next.prepLogs, (l) => l.date),
    };
  }

  if (selection.prepPlansAndCategories && !range) {
    const removedCustomIds = new Set(
      next.prepCategories.filter((c) => !c.isBuiltin).map((c) => c.id),
    );
    const builtinSet = new Set(BUILTIN_PREP_CATEGORIES.map((c) => c.id));
    const remainingCategories = next.prepCategories.filter((c) => c.isBuiltin || builtinSet.has(c.id));
    const reassignBlock = <B extends AppState['dayPlans'][number]['sessions'][number]['blocks'][number]>(b: B): B =>
      (b.kind === 'PREP' && removedCustomIds.has(b.categoryId) ? { ...b, categoryId: 'other' } : b);

    next = {
      ...next,
      prepCategories: remainingCategories,
      prepPlans: [],
      prepLogs: next.prepLogs.map((l) => (removedCustomIds.has(l.categoryId) ? { ...l, categoryId: 'other' } : l)),
      dayPlans: next.dayPlans.map((dp) => ({
        ...dp,
        sessions: dp.sessions.map((s) => ({ ...s, blocks: s.blocks.map(reassignBlock) })),
      })),
      planTemplates: next.planTemplates.map((tpl) => ({
        ...tpl,
        days: tpl.days.map((d) => ({
          ...d,
          sessions: d.sessions.map((s) => ({ ...s, blocks: s.blocks.map(reassignBlock) })),
        })),
      })),
      settings: {
        ...next.settings,
        visiblePrepCategories: next.settings.visiblePrepCategories.filter((id) => !removedCustomIds.has(id)),
        trainingDockButtons: next.settings.trainingDockButtons.filter(
          (btn) => !btn.startsWith('PREP:') || !removedCustomIds.has(btn.slice(5)),
        ),
        prepDockButtons: (next.settings.prepDockButtons ?? []).filter((id) => !removedCustomIds.has(id)),
        hiddenPrepCategories: (next.settings.hiddenPrepCategories ?? []).filter((id) => !removedCustomIds.has(id)),
        recentPrepCategories: (next.settings.recentPrepCategories ?? []).filter((id) => !removedCustomIds.has(id)),
      },
    };
  }

  if (selection.focusHistory) {
    next = {
      ...next,
      focusCounterLogs: keepOutside(next.focusCounterLogs, (l) => l.date),
      focusChallengeLogs: keepOutside(next.focusChallengeLogs, (l) => l.date),
    };
  }

  if (selection.competitions) {
    next = {
      ...next,
      competitions: keepOutside(next.competitions, (c) => c.date),
    };
  }

  if (selection.music && !range) {
    next = {
      ...next,
      coachMusicTracks: [],
      coachMusicFolders: [],
      coachMusicAssignments: [],
      settings: {
        ...next.settings,
        coachGymnastMusicOrder: {},
      },
    };
  }

  if (selection.settings && !range) {
    const discipline = next.profile?.discipline ?? 'MAG';
    next = {
      ...next,
      settings: defaultSettings(discipline),
    };
  }

  return next;
}

// ---- Coach Mode pure state transitions ----

const NEXT_ATTENDANCE: Record<AttendanceStatus, AttendanceStatus> = {
  PRESENT: 'ABSENT',
  ABSENT: 'LATE',
  LATE: 'PRESENT',
};

/** 1 tap: PRESENT -> ABSENT -> LATE -> PRESENT (removes record when back to default PRESENT). */
export function cycleCoachAttendance(state: AppState, date: string, groupId: string, athleteId: string): AppState {
  const id = `${date}:${groupId}:${athleteId}`;
  const current = state.coachAttendance.find((r) => r.id === id)?.status ?? 'PRESENT';
  const nextStatus = NEXT_ATTENDANCE[current];
  const rest = state.coachAttendance.filter((r) => r.id !== id);
  if (nextStatus === 'PRESENT') {
    return { ...state, coachAttendance: rest };
  }
  return {
    ...state,
    coachAttendance: [
      ...rest,
      { id, date, groupId, athleteId, status: nextStatus, updatedAt: new Date().toISOString() },
    ],
  };
}

export function upsertCoachInjury(state: AppState, injury: CoachInjury): AppState {
  return { ...state, coachInjuries: upsert(state.coachInjuries, injury) };
}

export function archiveCoachInjury(state: AppState, injuryId: string, today: string = todayKey()): AppState {
  return {
    ...state,
    coachInjuries: state.coachInjuries.map((inj) =>
      inj.id === injuryId
        ? { ...inj, archived: true, toDate: today, updatedAt: new Date().toISOString() }
        : inj,
    ),
  };
}

export function unarchiveCoachInjury(state: AppState, injuryId: string): AppState {
  return {
    ...state,
    coachInjuries: state.coachInjuries.map((inj) =>
      inj.id === injuryId ? { ...inj, archived: false, updatedAt: new Date().toISOString() } : inj,
    ),
  };
}

export function deleteCoachInjury(state: AppState, injuryId: string): AppState {
  return { ...state, coachInjuries: removeById(state.coachInjuries, injuryId) };
}

export function addCoachNote(state: AppState, note: CoachNote): AppState {
  return { ...state, coachNotes: [note, ...state.coachNotes] };
}

export function deleteCoachNote(state: AppState, noteId: string): AppState {
  return { ...state, coachNotes: removeById(state.coachNotes, noteId) };
}

export function restoreCoachNote(state: AppState, note: CoachNote): AppState {
  return { ...state, coachNotes: appendIfMissing(state.coachNotes, note) };
}

export function upsertCoachGroup(state: AppState, group: CoachGroup): AppState {
  return { ...state, coachGroups: upsert(state.coachGroups, group) };
}

export function deleteCoachGroup(state: AppState, groupId: string): AppState {
  return {
    ...state,
    coachGroups: removeById(state.coachGroups, groupId),
    coachAthletes: state.coachAthletes.map((a) => {
      if (!a.groupIds.includes(groupId)) return a;
      const nextSub = { ...a.subgroupByGroup };
      delete nextSub[groupId];
      return {
        ...a,
        groupIds: a.groupIds.filter((id) => id !== groupId),
        subgroupByGroup: nextSub,
        updatedAt: new Date().toISOString(),
      };
    }),
    coachRecurringPlans: state.coachRecurringPlans.filter((rp) => rp.groupId !== groupId),
    coachDayPlans: state.coachDayPlans.filter((dp) => dp.groupId !== groupId),
    prepPlans: state.prepPlans.map((p) =>
      p.groupIds?.includes(groupId) ? { ...p, groupIds: p.groupIds.filter((id) => id !== groupId) } : p,
    ),
  };
}

export function upsertCoachAthlete(state: AppState, athlete: CoachAthlete): AppState {
  return { ...state, coachAthletes: upsert(state.coachAthletes, athlete) };
}

export function deleteCoachAthlete(state: AppState, athleteId: string): AppState {
  return {
    ...state,
    coachAthletes: removeById(state.coachAthletes, athleteId),
    coachInjuries: state.coachInjuries.filter((i) => i.athleteId !== athleteId),
    coachAttendance: state.coachAttendance.filter((a) => a.athleteId !== athleteId),
    coachNotes: state.coachNotes.filter((n) => n.athleteId !== athleteId),
  };
}

export function upsertCoachPerson(state: AppState, person: CoachPerson): AppState {
  return { ...state, coachPeople: upsert(state.coachPeople, person) };
}

export function deleteCoachPerson(state: AppState, personId: string): AppState {
  return {
    ...state,
    coachPeople: removeById(state.coachPeople, personId),
    coachGroups: state.coachGroups.map((g) => ({
      ...g,
      coachIds: g.coachIds.filter((id) => id !== personId),
      subgroups: g.subgroups.map((sg) =>
        sg.defaultCoachId === personId ? { ...sg, defaultCoachId: undefined } : sg,
      ),
    })),
  };
}

export function setCoachHourOverride(
  state: AppState,
  personId: string,
  key: string,
  value: string | undefined,
): AppState {
  return {
    ...state,
    coachPeople: state.coachPeople.map((p) => {
      if (p.id !== personId) return p;
      const nextOverrides = { ...(p.hourOverrides ?? {}) };
      if (!value || !value.trim()) {
        delete nextOverrides[key];
      } else {
        nextOverrides[key] = value.trim();
      }
      return { ...p, hourOverrides: nextOverrides, updatedAt: new Date().toISOString() };
    }),
  };
}

export function upsertCoachCategory(state: AppState, category: CoachCategory): AppState {
  return {
    ...state,
    coachCategories: upsert(state.coachCategories, category).sort((a, b) => a.order - b.order),
  };
}

export function deleteCoachCategory(state: AppState, categoryId: string): AppState {
  const cat = state.coachCategories.find((c) => c.id === categoryId);
  if (!cat || cat.isBuiltin) return state;
  return {
    ...state,
    coachCategories: removeById(state.coachCategories, categoryId),
    coachGroups: state.coachGroups.map((g) => ({
      ...g,
      categoryIds: g.categoryIds.filter((id) => id !== categoryId),
    })),
    coachAthletes: state.coachAthletes.map((a) =>
      a.categoryId === categoryId ? { ...a, categoryId: undefined } : a,
    ),
  };
}

export function upsertCoachPlace(state: AppState, place: CoachPlace): AppState {
  return {
    ...state,
    coachPlaces: upsert(state.coachPlaces, place).sort((a, b) => a.order - b.order),
  };
}

export function deleteCoachPlace(state: AppState, placeId: string): AppState {
  return {
    ...state,
    coachPlaces: removeById(state.coachPlaces, placeId),
    coachGroups: state.coachGroups.map((g) =>
      g.defaultPlaceId === placeId ? { ...g, defaultPlaceId: undefined } : g,
    ),
  };
}

// ---- Coach Mode Music pure state transitions ----

/** Removes any CoachMusicTrack no longer referenced by any assignment, returning removed tracks for binary GC. */
export function pruneOrphanedMusicTracks(state: AppState): { state: AppState; orphanedTracks: CoachMusicTrack[] } {
  const referencedIds = new Set(state.coachMusicAssignments.map((a) => a.trackId));
  const orphanedTracks = state.coachMusicTracks.filter((t) => !referencedIds.has(t.id));
  if (orphanedTracks.length === 0) return { state, orphanedTracks: [] };
  return {
    state: {
      ...state,
      coachMusicTracks: state.coachMusicTracks.filter((t) => referencedIds.has(t.id)),
    },
    orphanedTracks,
  };
}

export function setPrimaryGymnastSong(state: AppState, athleteId: string, assignmentId: string): AppState {
  return {
    ...state,
    coachMusicAssignments: state.coachMusicAssignments.map((a) => {
      if (a.targetType !== 'GYMNAST' || a.targetId !== athleteId) return a;
      return { ...a, isPrimary: a.id === assignmentId };
    }),
  };
}

/**
 * Links an existing track to a new target without duplicating the binary.
 * Copies the source assignment's current trimStartSec, trimEndSec, and leadInSilenceSec.
 */
export function copyMusicAssignment(
  state: AppState,
  sourceAssignmentId: string,
  targetType: CoachMusicTargetType,
  targetId: string,
  newId: string,
  addedAt: string,
): AppState {
  const source = state.coachMusicAssignments.find((a) => a.id === sourceAssignmentId);
  if (!source) return state;
  const existingForTarget = state.coachMusicAssignments.filter(
    (a) => a.targetType === targetType && a.targetId === targetId,
  );
  const nextOrder = existingForTarget.reduce((max, a) => Math.max(max, a.order), -1) + 1;
  const hasPrimary = existingForTarget.some((a) => a.isPrimary && !a.archived);
  const copied: CoachMusicAssignment = {
    id: newId,
    trackId: source.trackId,
    targetType,
    targetId,
    trimStartSec: source.trimStartSec,
    trimEndSec: source.trimEndSec,
    leadInSilenceSec: source.leadInSilenceSec,
    isPrimary: targetType === 'GYMNAST' ? !hasPrimary : undefined,
    archived: false,
    order: nextOrder,
    addedAt,
  };
  return {
    ...state,
    coachMusicAssignments: [...state.coachMusicAssignments, copied],
  };
}

export function renameMusicTrack(state: AppState, trackId: string, title: string): AppState {
  const trimmed = title.trim();
  if (!trimmed) return state;
  return {
    ...state,
    coachMusicTracks: state.coachMusicTracks.map((tr) =>
      tr.id === trackId ? { ...tr, title: trimmed } : tr,
    ),
  };
}

/** Fork-on-edit: updates trim & lead-in silence for ONLY the specified assignment. */
export function forkUpdateAssignmentTrim(
  state: AppState,
  assignmentId: string,
  patch: { trimStartSec: number; trimEndSec: number; leadInSilenceSec: number },
): AppState {
  const target = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!target) return state;
  const track = state.coachMusicTracks.find((t) => t.id === target.trackId);
  const maxDur = track && track.durationSeconds > 0 ? track.durationSeconds : Math.max(patch.trimEndSec, 0);
  const trimStartSec = Math.max(0, Math.min(patch.trimStartSec, maxDur));
  const trimEndSec = Math.max(trimStartSec, Math.min(patch.trimEndSec, maxDur));
  const leadInSilenceSec = Math.max(0, Math.round(patch.leadInSilenceSec * 10) / 10);
  return {
    ...state,
    coachMusicAssignments: state.coachMusicAssignments.map((a) =>
      a.id === assignmentId
        ? { ...a, trimStartSec, trimEndSec, leadInSilenceSec }
        : a,
    ),
  };
}

/** Per-assignment archive toggle: never archives the track on other targets. */
export function setMusicAssignmentArchived(state: AppState, assignmentId: string, archived: boolean): AppState {
  const target = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!target) return state;
  const updated = state.coachMusicAssignments.map((a) => {
    if (a.id !== assignmentId) return a;
    return { ...a, archived, isPrimary: archived ? false : a.isPrimary };
  });
  // If we archived the primary gymnast song, promote the first remaining active song if any
  if (archived && target.targetType === 'GYMNAST' && target.isPrimary) {
    const fallback = updated.find(
      (a) => a.targetType === 'GYMNAST' && a.targetId === target.targetId && !a.archived,
    );
    if (fallback) {
      return {
        ...state,
        coachMusicAssignments: updated.map((a) => (a.id === fallback.id ? { ...a, isPrimary: true } : a)),
      };
    }
  }
  return { ...state, coachMusicAssignments: updated };
}

export function deleteMusicAssignment(
  state: AppState,
  assignmentId: string,
): { state: AppState; orphanedTracks: CoachMusicTrack[] } {
  const target = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!target) return { state, orphanedTracks: [] };
  let remaining = state.coachMusicAssignments.filter((a) => a.id !== assignmentId);
  if (target.targetType === 'GYMNAST' && target.isPrimary) {
    const fallback = remaining.find(
      (a) => a.targetType === 'GYMNAST' && a.targetId === target.targetId && !a.archived,
    );
    if (fallback) {
      remaining = remaining.map((a) => (a.id === fallback.id ? { ...a, isPrimary: true } : a));
    }
  }
  return pruneOrphanedMusicTracks({ ...state, coachMusicAssignments: remaining });
}

export function deleteMusicFolder(
  state: AppState,
  folderId: string,
): { state: AppState; orphanedTracks: CoachMusicTrack[] } {
  const nextFolders = state.coachMusicFolders.filter((f: CoachMusicFolder) => f.id !== folderId);
  const nextAssignments = state.coachMusicAssignments.filter(
    (a) => !(a.targetType === 'FOLDER' && a.targetId === folderId),
  );
  return pruneOrphanedMusicTracks({
    ...state,
    coachMusicFolders: nextFolders,
    coachMusicAssignments: nextAssignments,
  });
}

export function reorderMusicAssignments(
  state: AppState,
  targetType: CoachMusicTargetType,
  targetId: string,
  orderedIds: string[],
): AppState {
  const rank = new Map(orderedIds.map((id, idx) => [id, idx]));
  return {
    ...state,
    coachMusicAssignments: state.coachMusicAssignments.map((a) => {
      if (a.targetType !== targetType || a.targetId !== targetId) return a;
      const nextOrder = rank.get(a.id);
      return nextOrder === undefined ? a : { ...a, order: nextOrder };
    }),
  };
}
