import { getCachedCopSkill, getCopCatalogRevision } from '../data/copCatalog';
import { getCachedFgiSkill, getFgiCatalogRevision } from '../data/fgiCatalogLoader';
import type {
  AppState, Apparatus, EnvironmentTag, Landing, Language, LearningSkill, LearningStatus, Rating, Routine,
  RoutineAttempt, RoutineType, Skill, SkillAttempt, VaultAttempt,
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
  const rev = getCopCatalogRevision() + getFgiCatalogRevision();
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
  const hasLanding = (skillId: string) =>
    landingSkills.has(skillId) ||
    (getCachedCopSkill(skillId)?.hasLanding ?? false) ||
    (getCachedFgiSkill(skillId)?.hasLanding ?? false);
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
function groupKey(a: UAttempt): string {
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

const skillsMapCache = new WeakMap<Skill[], Map<string, Skill>>();
const learningMapCache = new WeakMap<LearningSkill[], Map<string, LearningSkill>>();
const routinesMapCache = new WeakMap<Routine[], Map<string, Routine>>();

function skillMapOf(skills: Skill[]): Map<string, Skill> {
  let map = skillsMapCache.get(skills);
  if (!map) {
    map = new Map(skills.map((s) => [s.id, s]));
    skillsMapCache.set(skills, map);
  }
  return map;
}

function learningMapOf(learning: LearningSkill[]): Map<string, LearningSkill> {
  let map = learningMapCache.get(learning);
  if (!map) {
    map = new Map(learning.map((ls) => [ls.skillId, ls]));
    learningMapCache.set(learning, map);
  }
  return map;
}

function routineMapOf(routines: Routine[]): Map<string, Routine> {
  let map = routinesMapCache.get(routines);
  if (!map) {
    map = new Map(routines.map((r) => [r.id, r]));
    routinesMapCache.set(routines, map);
  }
  return map;
}

function resolveAnySkill(state: AppState, skillId: string): Skill | undefined {
  return (
    skillMapOf(state.skills).get(skillId) ??
    getCachedCopSkill(skillId) ??
    getCachedFgiSkill(skillId)
  );
}

export function skillLabel(state: AppState, skillId: string, lang: Language): string | undefined {
  const skill = resolveAnySkill(state, skillId);
  if (!skill) return undefined;
  const learning = learningMapOf(state.learningSkills).get(skillId);
  const custom = learning?.customName?.trim();
  if (custom) return custom;
  if (learning?.selectedAlternativeIndex !== undefined) {
    const alts =
      skill.silverMeta?.alternatives ??
      skill.goldBaseMeta?.alternatives ??
      skill.goldAvanzatoMeta?.alternatives;
    const alt = alts?.[learning.selectedAlternativeIndex];
    if (alt) return alt;
  }
  return lang === 'it' && skill.nameIt ? skill.nameIt : skill.nameEn;
}

/** Display name of an attempt's target, or undefined when it no longer exists. */
export function targetLabel(state: AppState, kind: AttemptKind, targetId: string, lang: Language): string | undefined {
  if (kind === 'skill') return skillLabel(state, targetId, lang);
  return routineMapOf(state.routines).get(targetId)?.name;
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
  const learningMap = learningMapOf(state.learningSkills);
  const rMap = routineMapOf(state.routines);
  const groups = groupAttempts(prevAttempts).filter((group) => {
    if (!group.targetId || todayKeys.has(group.key)) return false;
    if (group.kind === 'skill') {
      if (!resolveAnySkill(state, group.targetId)) return false;
      return learningMap.get(group.targetId)?.status !== 'ARCHIVED';
    }
    const routine = rMap.get(group.targetId);
    return Boolean(routine && !routine.isArchived);
  });
  return {
    routines: groups.filter((g) => g.kind !== 'skill'),
    skills: groups.filter((g) => g.kind === 'skill'),
  };
}

export type StoredAttempt = RoutineAttempt | VaultAttempt | SkillAttempt;
