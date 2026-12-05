export type PrepTone = 'FX' | 'PH' | 'SR' | 'VT' | 'PB' | 'HB' | 'COND' | 'DAILY' | 'CORAL' | 'INDIGO' | 'LIME' | 'MAGENTA' | 'NEUTRAL';
export type PrepIconId = 'DUMBBELL' | 'MUSIC' | 'FLAME' | 'STRETCH' | 'SHIELD' | 'HEART_PULSE' | 'TIMER' | 'ZAP' | 'TARGET' | 'LIST';

export interface PrepCategory {
  id: string;
  nameEn: string;
  nameIt?: string;
  icon: PrepIconId;
  tone: PrepTone;
  isBuiltin?: boolean;
  order: number;
}

export type PrepPlanMode = 'SIMPLE' | 'TIMED' | 'SETS_REPS' | 'TABATA' | 'CIRCUIT' | 'DURATION_FOCUS';

export type PrepSetStatus = 'DONE' | 'FAILED' | 'SKIPPED';

export interface PrepSet {
  reps?: number;
  holdSeconds?: number;
  /** `+` added weight, `-` assisted. */
  weightKg?: number;
  restSeconds?: number;
  // ---- Execution fields (PrepLog items and planned PREP blocks only; never saved on PrepPlan templates) ----
  status?: PrepSetStatus;
  /** Reps actually performed (may be below or above `reps`). */
  achievedReps?: number;
  /** Seconds actually held / worked for time-only sets (incl. Flexible Tabata stop-early). */
  achievedHoldSeconds?: number;
  /** On-the-fly weight for this log only (never mutates the saved PrepPlan). */
  actualWeightKg?: number;
  note?: string;
}

export interface PrepExerciseItem {
  id: string;
  name: string;
  reps?: number;
  durationSeconds?: number;
  sets?: PrepSet[];
  restSeconds?: number;
  /** SETS_REPS: rest between the last set of this exercise and the first set of the next one. */
  restAfterExerciseSeconds?: number;
  notes?: string;
}

export interface PrepTabataConfig {
  workSeconds: number;
  restSeconds: number;
  rounds: number;
  restBetweenRoundsSeconds?: number;
}

export interface PrepCircuitConfig {
  rounds: number;
  restBetweenRoundsSeconds?: number;
}

export interface PrepPlan {
  id: string;
  categoryId: string;
  name: string;
  mode: PrepPlanMode;
  items: PrepExerciseItem[];
  tabata?: PrepTabataConfig;
  circuit?: PrepCircuitConfig;
  /** Total duration in minutes (explicit for DURATION_FOCUS, or auto-computed/overridden). */
  durationMinutes?: number;
  notes?: string;
  /** Coach Mode: optional group tags for prioritizing & filtering prep plans. */
  groupIds?: string[];
  isArchived: boolean;
  updatedAt: string;
}

export interface PrepLog {
  id: string;
  date: string;
  loggedAt: string;
  categoryId: string;
  planId?: string;
  title: string;
  mode: PrepPlanMode;
  items: Array<PrepExerciseItem & { done?: boolean }>;
  tabata?: PrepTabataConfig;
  circuit?: PrepCircuitConfig;
  durationMinutes?: number;
  notes?: string;
}
