import type { AppState, EnvironmentTag, LearningStatus, Routine, Skill } from '../../types';
import { appendIfMissing, removeById, upsert } from './shared';

export function ensureLearningSkill(
  state: AppState,
  skillId: string,
  learningId: string,
  selectedAlternativeIndex?: number,
): AppState {
  const existing = state.learningSkills.find((entry) => entry.skillId === skillId);
  if (existing) {
    if (selectedAlternativeIndex !== undefined && existing.selectedAlternativeIndex !== selectedAlternativeIndex) {
      return {
        ...state,
        learningSkills: upsert(state.learningSkills, { ...existing, selectedAlternativeIndex }),
      };
    }
    return state;
  }
  return {
    ...state,
    learningSkills: [
      ...state.learningSkills,
      {
        id: learningId,
        skillId,
        status: 'LEARNING',
        environmentTags: [],
        notes: '',
        ...(selectedAlternativeIndex !== undefined ? { selectedAlternativeIndex } : {}),
      },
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
  // Official CoP & FGI Silver skills stay in the read-only static catalog; only personal LearningSkill is stored in IDB.
  const skills =
    skill.source === 'COP_2025_2028' || skill.source === 'FGI_SILVER_2026'
      ? state.skills
      : upsert(state.skills, skill);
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
