import type { Apparatus, Discipline, EnvironmentTag, RoutineType, WeekdayKey } from './core';
import type { PrepCircuitConfig, PrepExerciseItem, PrepPlanMode, PrepTabataConfig } from './prep';

export type TargetCountMode = 'ATTEMPTS' | 'NAILED';

export interface PlannedRoutineTarget {
  id: string;
  routineId?: string;
  label: string;
  length?: RoutineType;
  target: number;
  countMode: TargetCountMode;
  isGeneric?: boolean;
}

export interface PlannedSkillTarget {
  id: string;
  skillId?: string;
  label: string;
  environmentTag?: EnvironmentTag;
  target: number;
  countMode: TargetCountMode;
  isGeneric?: boolean;
}

export interface PlannedWeeklyPrepTarget {
  id: string;
  categoryId: string;
  planId?: string;
  label: string;
  target: number;
}

export type PlannedBlock =
  | {
      id: string;
      kind: 'APPARATUS';
      apparatus: Apparatus;
      minutes: number;
      routines: PlannedRoutineTarget[];
      skills: PlannedSkillTarget[];
      notes?: string[];
      done?: boolean;
    }
  | {
      id: string;
      kind: 'PREP';
      categoryId: string;
      planId?: string;
      title: string;
      mode: PrepPlanMode;
      durationMinutes: number;
      items: Array<PrepExerciseItem & { done?: boolean }>;
      tabata?: PrepTabataConfig;
      circuit?: PrepCircuitConfig;
      done?: boolean;
      loggedId?: string;
    };

export interface PlannedSession {
  id: string;
  name: string;
  durationMinutes: number;
  isDurationManual?: boolean;
  blocks: PlannedBlock[];
}

/** Keyed by local YYYY-MM-DD day key. */
export interface DayPlan {
  date: string;
  isRest: boolean;
  sessions: PlannedSession[];
}

/** Keyed by weekStart YYYY-MM-DD (Monday or Sunday per settings). */
export interface WeekPlanMeta {
  weekStart: string;
  targetSessions?: number;
  targetConditioningSessions?: number;
  /** Extra "anytime this week" reps added on top of scheduled daily sums, keyed by target key. */
  extraTargetByRoutineKey?: Record<string, number>;
  extraTargetBySkillKey?: Record<string, number>;
  weeklyOnlyRoutines?: Partial<Record<Apparatus, PlannedRoutineTarget[]>>;
  weeklyOnlySkills?: Partial<Record<Apparatus, PlannedSkillTarget[]>>;
  selectedApparatus?: Apparatus[];
  selectedPrepCategories?: string[];
  weeklyPrepPlans?: Record<string, PlannedWeeklyPrepTarget[]>;
}

export interface PlanTemplateDay {
  label: string;
  weekday?: WeekdayKey;
  sessions: PlannedSession[];
}

export interface PlanTemplate {
  id: string;
  name: string;
  discipline: Discipline;
  shape: 'N_DAYS' | 'WEEKDAYS';
  days: PlanTemplateDay[];
  updatedAt: string;
}
