/**
 * kohei data contracts (v1). UUID ids, `YYYY-MM-DD` day keys, ISO timestamps.
 * The schemas are CoP-ready and atomic (one record per logged attempt, grouped in the UI) so the official
 * FIG 2025-2028 catalogue and rules engine can plug in later without destructive migrations (docs/data-model.md).
 */

import type {
  CoachAthlete,
  CoachAthleteDayPlan,
  CoachAthleteRecurringPlan,
  CoachAttendanceRecord,
  CoachCategory,
  CoachCompetition,
  CoachDayPlan,
  CoachGroup,
  CoachInjury,
  CoachMusicAssignment,
  CoachMusicFolder,
  CoachMusicTrack,
  CoachNote,
  CoachPerson,
  CoachPlace,
  CoachPlanTemplate,
  CoachRecurringPlan,
} from './coach';
import type { FocusChallengeLog, FocusCounterLog } from './focus';
import type { CoachAthleteDiary } from './groupMode';
import type {
  Competition,
  GymnastProfile,
  LearningSkill,
  Routine,
  RoutineAttempt,
  Skill,
  SkillAttempt,
  TrainingDayMeta,
  VaultAttempt,
} from './gymnast';
import type { DayPlan, PlanTemplate, WeekPlanMeta } from './planning';
import type { PrepCategory, PrepLog, PrepPlan } from './prep';
import type { Settings } from './settings';

export * from './core';
export * from './fgi';
export * from './gymnast';
export * from './prep';
export * from './planning';
export * from './focus';
export * from './settings';
export * from './coach';
export * from './groupMode';
export * from './planShare';

/** Everything below `profile` belongs to that athlete (namespaced for future multi-athlete support). */
export interface AppState {
  schemaVersion: number;
  profile: GymnastProfile | null;
  settings: Settings;
  skills: Skill[];
  learningSkills: LearningSkill[];
  routines: Routine[];
  routineAttempts: RoutineAttempt[];
  vaultAttempts: VaultAttempt[];
  skillAttempts: SkillAttempt[];
  prepCategories: PrepCategory[];
  prepPlans: PrepPlan[];
  prepLogs: PrepLog[];
  dayMeta: TrainingDayMeta[];
  competitions: Competition[];
  dayPlans: DayPlan[];
  weekPlans: WeekPlanMeta[];
  planTemplates: PlanTemplate[];
  focusCounterLogs: FocusCounterLog[];
  focusChallengeLogs: FocusChallengeLog[];
  coachPeople: CoachPerson[];
  coachCategories: CoachCategory[];
  coachPlaces: CoachPlace[];
  coachGroups: CoachGroup[];
  coachAthletes: CoachAthlete[];
  coachInjuries: CoachInjury[];
  coachAttendance: CoachAttendanceRecord[];
  coachNotes: CoachNote[];
  coachRecurringPlans: CoachRecurringPlan[];
  coachDayPlans: CoachDayPlan[];
  coachAthleteRecurringPlans: CoachAthleteRecurringPlan[];
  coachAthleteDayPlans: CoachAthleteDayPlan[];
  coachPlanTemplates: CoachPlanTemplate[];
  coachMusicTracks: CoachMusicTrack[];
  coachMusicFolders: CoachMusicFolder[];
  coachMusicAssignments: CoachMusicAssignment[];
  coachAthleteDiaries: CoachAthleteDiary[];
  coachCompetitions: CoachCompetition[];
}
