import type {
  Apparatus, AppState, EnvironmentTag, Landing, LogKind, Rating, Routine, RoutineType, Skill, TrainingDayMeta,
} from '../types';
import type { AttemptKind } from '../utils/attempts';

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
  return { ...state, skillAttempts: [...state.skillAttempts, { ...base, apparatus: a.apparatus, skillId: a.targetId }] };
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
    settings: { ...state.settings, lastLogPreferences: { byApparatus: { ...prefs.byApparatus, [apparatus]: { kind, targetId } }, byTarget } },
  };
}

export function saveSkill(state: AppState, skill: Skill, learning: { status: AppState['learningSkills'][number]['status']; environmentTags: EnvironmentTag[]; notes: string }, learningId: string): AppState {
  const existing = state.learningSkills.find((entry) => entry.skillId === skill.id);
  const record = { id: existing?.id ?? learningId, skillId: skill.id, ...learning };
  return { ...state, skills: upsert(state.skills, skill), learningSkills: upsert(state.learningSkills, record) };
}

/** Deletes the skill with its learning record and attempts, and removes it from every routine. */
export function deleteSkill(state: AppState, skillId: string, now: string): AppState {
  return {
    ...state,
    skills: removeById(state.skills, skillId),
    learningSkills: state.learningSkills.filter((entry) => entry.skillId !== skillId),
    skillAttempts: state.skillAttempts.filter((entry) => entry.skillId !== skillId),
    routines: state.routines.map((routine): Routine => (routine.slots.some((slot) => slot.skillId === skillId)
      ? { ...routine, updatedAt: now, slots: routine.slots.filter((slot) => slot.skillId !== skillId).map((slot, index) => ({ ...slot, order: index })) }
      : routine)),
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
