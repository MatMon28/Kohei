import { getCachedCopSkill, getCopCatalogRevision } from '../data/copCatalog';
import type {
  AppState, Apparatus, EnvironmentTag, Landing, Language, LearningStatus, NailedRule, Rating, RoutineAttempt, RoutineType,
  SkillAttempt, VaultAttempt,
} from '../types';
import { shiftDay } from './dates';

export type AttemptKind = 'routine' | 'vault' | 'skill';

/**
 * One logged attempt, whatever it is stored as (RoutineAttempt / VaultAttempt / SkillAttempt).
 * The stores stay atomic and separate; the UI works on this view.
 */
export interface UAttempt {
  kind: AttemptKind;
  id: string;
  date: string;
  loggedAt: string;
  apparatus: Apparatus;
  /** Routine id, saved-vault id or skill id (empty when the routine was deleted). */
  targetId: string;
  routineType?: RoutineType;
  learningStatus?: LearningStatus;
  nailed: boolean;
  landing?: Landing;
  execution?: Rating;
  environmentTag?: EnvironmentTag;
  notes?: string;
  /** Routines, vaults and skills with a landing can carry a 1-5 score and a landing. */
  scorable: boolean;
}

export interface AttemptIndex {
  all: UAttempt[];
  byDate: Map<string, UAttempt[]>;
  byApparatus: Map<Apparatus, UAttempt[]>;
  byTargetId: Map<string, UAttempt[]>;
  lastLoggedByTarget: Map<string, string>;
  loggedDates: Set<string>;
}

interface CachedAttemptIndex {
  routineAttempts: AppState['routineAttempts'];
  vaultAttempts: AppState['vaultAttempts'];
  skillAttempts: AppState['skillAttempts'];
  skills: AppState['skills'];
  rev: number;
  index: AttemptIndex;
}

let lastAttemptIndex: CachedAttemptIndex | null = null;

/**
 * Indexed view of all logged attempts, oldest first.
 * Memoized strictly on `[routineAttempts, vaultAttempts, skillAttempts, skills, copCatalogRevision]`
 * so unrelated state changes (dayMeta, dayPlans, settings, UI) never trigger a rebuild.
 */
export function getAttemptIndex(state: AppState): AttemptIndex {
  const rev = getCopCatalogRevision();
  if (
    lastAttemptIndex &&
    lastAttemptIndex.routineAttempts === state.routineAttempts &&
    lastAttemptIndex.vaultAttempts === state.vaultAttempts &&
    lastAttemptIndex.skillAttempts === state.skillAttempts &&
    lastAttemptIndex.skills === state.skills &&
    lastAttemptIndex.rev === rev
  ) {
    return lastAttemptIndex.index;
  }

  const landingSkills = new Set(state.skills.filter((skill) => skill.hasLanding).map((skill) => skill.id));
  const hasLanding = (skillId: string) => landingSkills.has(skillId) || (getCachedCopSkill(skillId)?.hasLanding ?? false);
  const all: UAttempt[] = [
    ...state.routineAttempts.map((a): UAttempt => ({
      kind: 'routine', id: a.id, date: a.date, loggedAt: a.loggedAt, apparatus: a.apparatus, targetId: a.routineId ?? '',
      routineType: a.routineType, nailed: a.nailed, landing: a.landing, execution: a.execution,
      environmentTag: a.environmentTag, notes: a.notes, scorable: true,
    })),
    ...state.vaultAttempts.map((a): UAttempt => ({
      kind: 'vault', id: a.id, date: a.date, loggedAt: a.loggedAt, apparatus: 'VT', targetId: a.vaultRoutineId ?? '',
      nailed: a.nailed, landing: a.landing, execution: a.execution, environmentTag: a.environmentTag, notes: a.notes,
      scorable: true,
    })),
    ...state.skillAttempts.map((a): UAttempt => ({
      kind: 'skill', id: a.id, date: a.date, loggedAt: a.loggedAt, apparatus: a.apparatus, targetId: a.skillId,
      learningStatus: a.learningStatus, nailed: a.nailed, landing: a.landing, execution: a.execution, environmentTag: a.environmentTag, notes: a.notes,
      scorable: hasLanding(a.skillId),
    })),
  ].sort((a, b) => (a.loggedAt < b.loggedAt ? -1 : a.loggedAt > b.loggedAt ? 1 : 0));

  const byDate = new Map<string, UAttempt[]>();
  const byApparatus = new Map<Apparatus, UAttempt[]>();
  const byTargetId = new Map<string, UAttempt[]>();
  const lastLoggedByTargetMap = new Map<string, string>();
  const loggedDates = new Set<string>();

  for (const a of all) {
    loggedDates.add(a.date);

    let dateList = byDate.get(a.date);
    if (!dateList) {
      dateList = [];
      byDate.set(a.date, dateList);
    }
    dateList.push(a);

    let apList = byApparatus.get(a.apparatus);
    if (!apList) {
      apList = [];
      byApparatus.set(a.apparatus, apList);
    }
    apList.push(a);

    if (a.targetId) {
      let targetList = byTargetId.get(a.targetId);
      if (!targetList) {
        targetList = [];
        byTargetId.set(a.targetId, targetList);
      }
      targetList.push(a);
      lastLoggedByTargetMap.set(a.targetId, a.loggedAt);
    }
  }

  const index: AttemptIndex = {
    all,
    byDate,
    byApparatus,
    byTargetId,
    lastLoggedByTarget: lastLoggedByTargetMap,
    loggedDates,
  };

  lastAttemptIndex = {
    routineAttempts: state.routineAttempts,
    vaultAttempts: state.vaultAttempts,
    skillAttempts: state.skillAttempts,
    skills: state.skills,
    rev,
    index,
  };

  return index;
}

/** Every attempt of the athlete, oldest first. Cached per attempt stores and CoP catalog revision. */
export function unifiedAttempts(state: AppState): UAttempt[] {
  return getAttemptIndex(state).all;
}

export function findAttempt(state: AppState, kind: AttemptKind, id: string): UAttempt | undefined {
  return unifiedAttempts(state).find((a) => a.kind === kind && a.id === id);
}

/**
 * Grouping key: the exact same routine + length, vault or skill. Lengths never merge; environments always do
 * (each attempt keeps its own environment tag).
 */
export function groupKey(a: UAttempt): string {
  return a.kind === 'routine' ? `routine:${a.targetId}:${a.routineType}` : `${a.kind}:${a.targetId}`;
}

export interface AttemptGroup {
  key: string;
  kind: AttemptKind;
  targetId: string;
  routineType?: RoutineType;
  attempts: UAttempt[];
  nailed: number;
}

/** Groups attempts (already filtered to one day) in order of first appearance. */
export function groupAttempts(list: UAttempt[]): AttemptGroup[] {
  const groups = new Map<string, AttemptGroup>();
  for (const a of list) {
    const key = groupKey(a);
    let group = groups.get(key);
    if (!group) {
      group = { key, kind: a.kind, targetId: a.targetId, routineType: a.routineType, attempts: [], nailed: 0 };
      groups.set(key, group);
    }
    group.attempts.push(a);
    if (a.nailed) group.nailed += 1;
  }
  return [...groups.values()];
}

export interface NailedFilter { scoreMin4: boolean; stuckOnly: boolean }

export const filterFromRule = (rule: NailedRule): NailedFilter => ({ scoreMin4: rule === 'SCORE_4', stuckOnly: rule === 'STUCK' });

/**
 * Did the attempt count as nailed? The base rule is "no fall" (`nailed === true`). The stricter filters only
 * apply to attempts that can carry a score / landing; a skill without a landing is judged on ✓ / ✗ alone.
 */
export function countsAsNailed(a: UAttempt, filter: NailedFilter): boolean {
  if (!a.nailed) return false;
  if (!a.scorable) return true;
  if (filter.scoreMin4 && (a.execution ?? 0) < 4) return false;
  if (filter.stuckOnly && a.landing !== 'STUCK') return false;
  return true;
}

export function hitRate(list: UAttempt[], filter: NailedFilter): { nailed: number; total: number; pct: number | null } {
  const nailed = list.reduce((sum, a) => sum + (countsAsNailed(a, filter) ? 1 : 0), 0);
  return { nailed, total: list.length, pct: list.length ? Math.round((nailed / list.length) * 100) : null };
}

export function skillLabel(state: AppState, skillId: string, lang: Language): string | undefined {
  const skill = state.skills.find((item) => item.id === skillId) ?? getCachedCopSkill(skillId);
  if (!skill) return undefined;
  const custom = state.learningSkills.find((entry) => entry.skillId === skillId)?.customName?.trim();
  if (custom) return custom;
  return lang === 'it' && skill.nameIt ? skill.nameIt : skill.nameEn;
}

/** Display name of an attempt's target, or undefined when it no longer exists. */
export function targetLabel(state: AppState, kind: AttemptKind, targetId: string, lang: Language): string | undefined {
  if (kind === 'skill') return skillLabel(state, targetId, lang);
  return state.routines.find((routine) => routine.id === targetId)?.name;
}

/** Most recent `loggedAt` per target id, for "recent" suggestions in pickers. */
export function lastLoggedByTarget(state: AppState): Map<string, string> {
  return getAttemptIndex(state).lastLoggedByTarget;
}

/**
 * Targets logged on `shiftDay(date, -1)` on `apparatus` that have not yet been logged on `date`,
 * excluding deleted or archived routines, vaults, and skills.
 */
export function yesterdaySuggestions(
  state: AppState,
  apparatus: Apparatus,
  date: string,
): { routines: AttemptGroup[]; skills: AttemptGroup[] } {
  const prevDate = shiftDay(date, -1);
  const { byDate } = getAttemptIndex(state);
  const todayAttempts = byDate.get(date) ?? [];
  const prevDayAttempts = byDate.get(prevDate) ?? [];
  const todayKeys = new Set(todayAttempts.filter((a) => a.apparatus === apparatus).map(groupKey));
  const prevAttempts = prevDayAttempts.filter((a) => a.apparatus === apparatus);
  const groups = groupAttempts(prevAttempts).filter((group) => {
    if (!group.targetId || todayKeys.has(group.key)) return false;
    if (group.kind === 'skill') {
      const exists = state.skills.some((s) => s.id === group.targetId) || Boolean(getCachedCopSkill(group.targetId));
      if (!exists) return false;
      return state.learningSkills.find((ls) => ls.skillId === group.targetId)?.status !== 'ARCHIVED';
    }
    const routine = state.routines.find((r) => r.id === group.targetId);
    return Boolean(routine && !routine.isArchived);
  });
  return {
    routines: groups.filter((g) => g.kind !== 'skill'),
    skills: groups.filter((g) => g.kind === 'skill'),
  };
}

export type StoredAttempt = RoutineAttempt | VaultAttempt | SkillAttempt;
