import type { AppState } from '../types';
import { defaultSettings, normalizeSettings } from '../context/appStorage';

/**
 * Versioned schema. Bump SCHEMA_VERSION and append a step to MIGRATIONS whenever a stored shape changes.
 * Steps run in order on the whole athlete state right after it is read, before the first render.
 * Never write a destructive step: the atomic attempt records must survive the CoP catalogue import (docs/roadmap.md).
 */
export const SCHEMA_VERSION = 5;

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
};

export function migrate(state: AppState, storedVersion: number): AppState {
  let next = state;
  for (let version = storedVersion; version < SCHEMA_VERSION; version += 1) {
    const step = MIGRATIONS[version];
    if (step) next = step(next);
  }
  const discipline = next.profile?.discipline ?? 'MAG';
  return { ...next, schemaVersion: SCHEMA_VERSION, settings: normalizeSettings(next.settings ?? defaultSettings(discipline), discipline) };
}
