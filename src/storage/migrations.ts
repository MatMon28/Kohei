import type { AppState, PlannedBlock } from '../types';
import { defaultSettings, isGoldAllieveProfile, normalizeCoachSettings, normalizeSettings, shouldShowMiniTrampoline } from '../context/appStorage';
import { ensureBuiltinCoachCategories } from '../data/coachDefaults';
import { BUILTIN_PREP_CATEGORIES, ensureBuiltinPrepCategories } from '../data/prepCategories';
import { ENTITY_STORES, type EntityStore } from './storeRegistry';

/**
 * Versioned schema. Bump SCHEMA_VERSION and append a step to MIGRATIONS whenever a stored shape changes.
 * Steps run in order on the whole athlete state right after it is read, before the first render.
 * Never write a destructive step: the atomic attempt records must survive the CoP catalogue import (docs/roadmap.md).
 */
export const SCHEMA_VERSION = 18;

type Migration = (state: AppState) => AppState;

/** MIGRATIONS[n] upgrades a state stored with schemaVersion n to n + 1. */
const MIGRATIONS: Record<number, Migration> = {
  1: (state) => ({
    ...state,
    routines: state.routines.map((routine) => (
      !routine.isVault && routine.manualDScore !== undefined && routine.slots.length === 0 && routine.useManualDScore === undefined
        ? { ...routine, useManualDScore: true }
        : routine
    )),
  }),
  // v2 -> v3: SkillAttempt.learningStatus is optional; existing logs stay untouched until a phase change backfills them.
  2: (state) => state,
  // v3 -> v4: LearningSkill.customName is optional; existing records keep using the catalog name.
  3: (state) => state,
  // v4 -> v5: Planning stores (dayPlans, weekPlans, planTemplates).
  4: (state) => ({
    ...state,
    dayPlans: state.dayPlans ?? [],
    weekPlans: state.weekPlans ?? [],
    planTemplates: state.planTemplates ?? [],
  }),
  // v5 -> v6: Unified Prep model (prepCategories, prepPlans, prepLogs); drop legacy non-apparatus plan blocks.
  5: (state) => {
    const keepBlock = (block: PlannedBlock) => block.kind === 'APPARATUS' || block.kind === 'PREP';
    return {
      ...state,
      prepCategories: ensureBuiltinPrepCategories(state.prepCategories),
      prepPlans: state.prepPlans ?? [],
      prepLogs: state.prepLogs ?? [],
      dayPlans: (state.dayPlans ?? []).map((dp) => ({
        ...dp,
        sessions: dp.sessions.map((sess) => ({ ...sess, blocks: sess.blocks.filter(keepBlock) })),
      })),
      planTemplates: (state.planTemplates ?? []).map((tpl) => ({
        ...tpl,
        days: tpl.days.map((d) => ({
          ...d,
          sessions: d.sessions.map((sess) => ({ ...sess, blocks: sess.blocks.filter(keepBlock) })),
        })),
      })),
    };
  },
  // v6 -> v7: Focus Mode history stores (focusCounterLogs, focusChallengeLogs).
  6: (state) => ({
    ...state,
    focusCounterLogs: state.focusCounterLogs ?? [],
    focusChallengeLogs: state.focusChallengeLogs ?? [],
  }),
  // v7 -> v8: Canonical Prep colour-spectrum order (Warm-up -> FX, Rehab -> PH, updated order).
  7: (state) => {
    const builtinById = new Map(BUILTIN_PREP_CATEGORIES.map((c) => [c.id, c]));
    const updated = (state.prepCategories ?? []).map((cat) => {
      const builtin = builtinById.get(cat.id);
      if (!builtin) return cat;
      return { ...cat, tone: builtin.tone, order: builtin.order };
    });
    return {
      ...state,
      prepCategories: ensureBuiltinPrepCategories(updated),
    };
  },
  // v8 -> v9: Coach Mode stores.
  8: (state) => ({
    ...state,
    coachPeople: state.coachPeople ?? [],
    coachCategories: ensureBuiltinCoachCategories(state.coachCategories),
    coachPlaces: state.coachPlaces ?? [],
    coachGroups: state.coachGroups ?? [],
    coachAthletes: state.coachAthletes ?? [],
    coachInjuries: state.coachInjuries ?? [],
    coachAttendance: state.coachAttendance ?? [],
    coachNotes: state.coachNotes ?? [],
    coachRecurringPlans: state.coachRecurringPlans ?? [],
    coachDayPlans: state.coachDayPlans ?? [],
    coachPlanTemplates: state.coachPlanTemplates ?? [],
  }),
  // v9 -> v10: Coach Mode Music System stores & settings.
  9: (state) => ({
    ...state,
    coachMusicTracks: state.coachMusicTracks ?? [],
    coachMusicFolders: state.coachMusicFolders ?? [],
    coachMusicAssignments: state.coachMusicAssignments ?? [],
    settings: {
      ...state.settings,
      coachMusicPageEnabled: state.settings?.coachMusicPageEnabled ?? true,
      coachGymnastMusicOrder: state.settings?.coachGymnastMusicOrder ?? {},
    },
  }),
  // v10 -> v11: Migrate coachMusicPageEnabled === false into settings.hiddenPages.
  10: (state) => {
    const prevHidden = Array.isArray(state.settings?.hiddenPages) ? state.settings.hiddenPages : [];
    const hiddenPages = state.settings?.coachMusicPageEnabled === false && !prevHidden.includes('music')
      ? [...prevHidden, 'music' as const]
      : prevHidden;
    return {
      ...state,
      settings: {
        ...state.settings,
        hiddenPages,
      },
    };
  },
  // v11 -> v12: Upgrade default focusTimerPresets [30, 60, 120] -> [30, 60, 120, 300].
  11: (state) => {
    const prev = state.settings?.focusTimerPresets;
    const isOldDefault =
      prev === undefined ||
      (Array.isArray(prev) && prev.length === 3 && prev[0] === 30 && prev[1] === 60 && prev[2] === 120);
    if (!isOldDefault) return state;
    return {
      ...state,
      settings: {
        ...state.settings,
        focusTimerPresets: [30, 60, 120, 300],
      },
    };
  },
  // v12 -> v13: Additive FGI Silver GAF 2026 fields on profile/routines/skills; existing records stay Gold by default.
  12: (state) => state,
  // v13 -> v14: Add Cinghietti ('SB') apparatus; hide it by default for existing non-Gold-Allieve profiles.
  13: (state) => {
    if (isGoldAllieveProfile(state.profile)) return state;
    const prevHidden = Array.isArray(state.settings?.hiddenApparatus) ? state.settings.hiddenApparatus : [];
    const hiddenApparatus = prevHidden.includes('SB') ? prevHidden : [...prevHidden, 'SB' as const];
    return {
      ...state,
      settings: {
        ...state.settings,
        hiddenApparatus,
      },
    };
  },
  // v14 -> v15: Add Mini Trampolino ('MT') apparatus; hide it by default for existing MAG profiles unless Silver LA–LC.
  14: (state) => {
    if (state.profile?.discipline !== 'MAG' || shouldShowMiniTrampoline(state.profile)) return state;
    const prevHidden = Array.isArray(state.settings?.hiddenApparatus) ? state.settings.hiddenApparatus : [];
    const hiddenApparatus = prevHidden.includes('MT') ? prevHidden : [...prevHidden, 'MT' as const];
    return {
      ...state,
      settings: {
        ...state.settings,
        hiddenApparatus,
      },
    };
  },
  // v15 -> v16: Multi-Gymnast (Group) Mode per-athlete diaries store and Coach Group Mode settings.
  15: (state) => ({
    ...state,
    coachAthleteDiaries: state.coachAthleteDiaries ?? [],
  }),
  // v16 -> v17: Individual gymnast plan overrides (coachAthleteDayPlans, coachAthleteRecurringPlans).
  16: (state) => ({
    ...state,
    coachAthleteDayPlans: state.coachAthleteDayPlans ?? [],
    coachAthleteRecurringPlans: state.coachAthleteRecurringPlans ?? [],
  }),
  // v17 -> v18: Coach Competitions store (coachCompetitions).
  17: (state) => ({
    ...state,
    coachCompetitions: state.coachCompetitions ?? [],
  }),
};

export function migrate(state: AppState, storedVersion: number): AppState {
  let next = state;
  for (let version = storedVersion; version < SCHEMA_VERSION; version += 1) {
    const step = MIGRATIONS[version];
    if (step) next = step(next);
  }
  const discipline = next.profile?.discipline ?? 'MAG';
  const prepCategories = ensureBuiltinPrepCategories(next.prepCategories);
  const coachCategories = ensureBuiltinCoachCategories(next.coachCategories);
  const settings = normalizeSettings(next.settings ?? defaultSettings(discipline), discipline, prepCategories.map((c) => c.id));
  settings.coach = normalizeCoachSettings(settings.coach);
  const defaults: Record<string, unknown> = {};
  for (const store of ENTITY_STORES) defaults[store] = next[store] ?? [];
  return {
    ...next,
    ...(defaults as Pick<AppState, EntityStore>),
    schemaVersion: SCHEMA_VERSION,
    prepCategories,
    coachCategories,
    settings,
  };
}
