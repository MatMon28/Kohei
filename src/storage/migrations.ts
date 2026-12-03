import type { AppState, PlannedBlock } from '../types';
import { defaultSettings, normalizeSettings } from '../context/appStorage';
import { BUILTIN_PREP_CATEGORIES, ensureBuiltinPrepCategories } from '../data/prepCategories';

/**
 * Versioned schema. Bump SCHEMA_VERSION and append a step to MIGRATIONS whenever a stored shape changes.
 * Steps run in order on the whole athlete state right after it is read, before the first render.
 * Never write a destructive step: the atomic attempt records must survive the CoP catalogue import (docs/roadmap.md).
 */
export const SCHEMA_VERSION = 8;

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
};

export function migrate(state: AppState, storedVersion: number): AppState {
  let next = state;
  for (let version = storedVersion; version < SCHEMA_VERSION; version += 1) {
    const step = MIGRATIONS[version];
    if (step) next = step(next);
  }
  const discipline = next.profile?.discipline ?? 'MAG';
  const prepCategories = ensureBuiltinPrepCategories(next.prepCategories);
  return {
    ...next,
    schemaVersion: SCHEMA_VERSION,
    prepCategories,
    prepPlans: next.prepPlans ?? [],
    prepLogs: next.prepLogs ?? [],
    focusCounterLogs: next.focusCounterLogs ?? [],
    focusChallengeLogs: next.focusChallengeLogs ?? [],
    settings: normalizeSettings(next.settings ?? defaultSettings(discipline), discipline, prepCategories.map((c) => c.id)),
  };
}
