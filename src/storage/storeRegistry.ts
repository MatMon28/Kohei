import type { AppState } from '../types';

/**
 * Single source of truth for every persisted `AppState` entity store (IndexedDB stores, migrations defaults,
 * backup validation / merge / conflict detection). Dependency-free on purpose: only a type import.
 * Adding a store to `AppState` fails `npm run typecheck` until it is registered here.
 */
export type EntityStore = Exclude<keyof AppState, 'schemaVersion' | 'profile' | 'settings'>;
export type StoreKeyField = 'id' | 'date' | 'weekStart';

export interface StoreDescriptor {
  keyField: StoreKeyField;
  /** Whether this store belongs to Gymnast, Coach, or Shared data. */
  domain: 'gymnast' | 'coach' | 'shared';
}

export const STORE_REGISTRY = {
  skills: { keyField: 'id', domain: 'gymnast' },
  learningSkills: { keyField: 'id', domain: 'gymnast' },
  routines: { keyField: 'id', domain: 'gymnast' },
  routineAttempts: { keyField: 'id', domain: 'gymnast' },
  vaultAttempts: { keyField: 'id', domain: 'gymnast' },
  skillAttempts: { keyField: 'id', domain: 'gymnast' },
  prepCategories: { keyField: 'id', domain: 'shared' },
  prepPlans: { keyField: 'id', domain: 'shared' },
  prepLogs: { keyField: 'id', domain: 'shared' },
  dayMeta: { keyField: 'date', domain: 'gymnast' },
  competitions: { keyField: 'id', domain: 'gymnast' },
  dayPlans: { keyField: 'date', domain: 'gymnast' },
  weekPlans: { keyField: 'weekStart', domain: 'gymnast' },
  planTemplates: { keyField: 'id', domain: 'gymnast' },
  focusCounterLogs: { keyField: 'id', domain: 'gymnast' },
  focusChallengeLogs: { keyField: 'id', domain: 'gymnast' },
  coachPeople: { keyField: 'id', domain: 'coach' },
  coachCategories: { keyField: 'id', domain: 'coach' },
  coachPlaces: { keyField: 'id', domain: 'coach' },
  coachGroups: { keyField: 'id', domain: 'coach' },
  coachAthletes: { keyField: 'id', domain: 'coach' },
  coachInjuries: { keyField: 'id', domain: 'coach' },
  coachAttendance: { keyField: 'id', domain: 'coach' },
  coachNotes: { keyField: 'id', domain: 'coach' },
  coachRecurringPlans: { keyField: 'id', domain: 'coach' },
  coachDayPlans: { keyField: 'id', domain: 'coach' },
  coachAthleteRecurringPlans: { keyField: 'id', domain: 'coach' },
  coachAthleteDayPlans: { keyField: 'id', domain: 'coach' },
  coachPlanTemplates: { keyField: 'id', domain: 'coach' },
  coachMusicTracks: { keyField: 'id', domain: 'coach' },
  coachMusicFolders: { keyField: 'id', domain: 'coach' },
  coachMusicAssignments: { keyField: 'id', domain: 'coach' },
  coachAthleteDiaries: { keyField: 'id', domain: 'coach' },
  coachCompetitions: { keyField: 'id', domain: 'coach' },
} as const satisfies Record<EntityStore, StoreDescriptor>;

export const ENTITY_STORES: readonly EntityStore[] = Object.keys(STORE_REGISTRY) as EntityStore[];

/** Primary key of a record inside its store (day for day logs/plans, weekStart for week plans, id otherwise). */
export function recordKey(store: EntityStore, record: unknown): string {
  const field: StoreKeyField = STORE_REGISTRY[store].keyField;
  return (record as Record<StoreKeyField, string>)[field];
}

/** Fresh `[]` for every store; callers override builtin defaults such as `prepCategories` / `coachCategories`. */
export function createEmptyEntityArrays(): Pick<AppState, EntityStore> {
  const out: Record<string, unknown[]> = {};
  for (const store of ENTITY_STORES) out[store] = [];
  return out as unknown as Pick<AppState, EntityStore>;
}
