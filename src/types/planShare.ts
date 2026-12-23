import type { CoachDiscipline, CoachPlannedSession } from './coach';
import type { WeekdayKey } from './core';
import type { PrepCategory, PrepPlan, PrepTone } from './prep';

export const SHARED_PLAN_FORMAT = 'kohei-plan';
export const SHARED_PLAN_VERSION = 1;

export type SharedPlanScope = 'DAY' | 'MULTI_DAY' | 'WEEK';

export interface SharedPlanGroupMeta {
  name: string;
  discipline: CoachDiscipline;
  tone: PrepTone;
  startTime: string;
  endTime: string;
  subgroups: Array<{ id: string; name: string; short: string }>;
}

export interface SharedPlanDay {
  weekday: WeekdayKey;
  sourceDate?: string;
  isRest: boolean;
  sessions: CoachPlannedSession[];
}

export interface SharedPlanPlace {
  id: string;
  name: string;
  tone?: PrepTone;
}

export interface SharedPlanCoach {
  id: string;
  name: string;
  initials: string;
  role: string;
  tone: PrepTone;
}

export interface SharedPlanBundle {
  format: typeof SHARED_PLAN_FORMAT;
  version: typeof SHARED_PLAN_VERSION;
  kind: 'COACH_PLAN';
  exportedAt: string;
  scope: SharedPlanScope;
  sourceWeekStart: string;
  group: SharedPlanGroupMeta;
  days: SharedPlanDay[];
  places: SharedPlanPlace[];
  coaches: SharedPlanCoach[];
  prepCategories: PrepCategory[];
  prepPlans: PrepPlan[];
}

export type SharedPlanGroupTarget =
  | { mode: 'TEMPORARY' }
  | { mode: 'EXISTING'; groupId: string };

export type SharedPlanEntityMapping =
  | { mode: 'NEW' }
  | { mode: 'EXISTING'; id: string }
  | { mode: 'NONE' };

export interface SharedPlanImportDefaults {
  targetGroup: SharedPlanGroupTarget;
  exactGroupMatchId?: string;
  rankedGroupIds: string[];
  applyMode: 'OVERRIDE' | 'RECURRING';
  saveAsTemplate: boolean;
  savePrepPlanIds: string[];
  placeMappings: Record<string, SharedPlanEntityMapping>;
  coachMappings: Record<string, SharedPlanEntityMapping>;
  dayAssignments: Partial<Record<WeekdayKey, number | null>>;
}

export interface SharedPlanImportOptions {
  targetGroup: SharedPlanGroupTarget;
  targetWeekStart: string;
  applyMode: 'OVERRIDE' | 'RECURRING';
  saveAsTemplate: boolean;
  templateName?: string;
  savePrepPlanIds: string[];
  placeMappings: Record<string, SharedPlanEntityMapping>;
  coachMappings: Record<string, SharedPlanEntityMapping>;
  dayAssignments: Partial<Record<WeekdayKey, number | null>>;
}

export interface SharedPlanImportResult {
  state: import('./index').AppState;
  targetGroupId: string;
  focusDate: string;
}
