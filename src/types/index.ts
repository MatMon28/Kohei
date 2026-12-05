/**
 * kohei data contracts (v1). UUID ids, `YYYY-MM-DD` day keys, ISO timestamps.
 * The schemas are CoP-ready and atomic (one record per logged attempt, grouped in the UI) so the official
 * FIG 2025-2028 catalogue and rules engine can plug in later without destructive migrations (docs/data-model.md).
 */

import type {
  CoachAthlete,
  CoachAttendanceRecord,
  CoachCategory,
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
  CoachSettings,
  ProfileRole,
} from './coach';

export * from './coach';

export type Discipline = 'MAG' | 'WAG';
export type Category = 'SENIOR' | 'JUNIOR';
export type Language = 'en' | 'it';
/** Internal apparatus ids are the FIG short codes. Localised codes (IT: CL, CM, AN, ...) are display only. */
export type Apparatus = 'FX' | 'PH' | 'SR' | 'VT' | 'PB' | 'HB' | 'UB' | 'BB';
export type NailedRule = 'NO_FALL' | 'SCORE_4' | 'STUCK';
export type ThemeId = 'classic' | 'angular' | 'aurora' | 'pop' | 'playful' | 'minimal' | 'mono' | 'glass' | 'material';
export type ColorMode = 'light' | 'lite-dark' | 'dark';
export type ResolvedMode = 'light' | 'lite-dark' | 'dark';
export type TrainingTileLayout = 'GRID' | 'LIST' | 'EXPANDED';
export type DockButton = Apparatus | 'DAILY_LOG' | `PREP:${string}`;
export type FocusWidgetId = 'timer' | 'counter' | 'challenge';

export interface FocusModeSettings {
  /** Enabled Training Mode widgets shown in the Header (default: ['timer', 'counter', 'challenge']). */
  enabledWidgets: FocusWidgetId[];
  /** Hide the floating ActionDock when a Training Mode widget is expanded to Full view (default: true). */
  hideDockInFull: boolean;
  /** Android APK only: activate Screen Pinning (`startLockTask`) when entering Training Mode. */
  androidPinScreen: boolean;
  /** Android APK only: enable Do Not Disturb (`INTERRUPTION_FILTER_PRIORITY`) when entering Training Mode and restore on exit. */
  androidDnd: boolean;
}

export type RoutineType = 'FULL' | 'HALF' | 'LONG';
export type Landing = 'STUCK' | 'SMALL_STEP' | 'BIG_STEP' | 'BIG_ERROR' | 'FALL';
export type EnvironmentTag = 'COMP_SURFACE' | 'SOFT_MAT' | 'FOAM_PIT' | 'SPOTTED' | 'IN_ROUTINE';
export type LearningStatus = 'WISHLIST' | 'LEARNING' | 'COMPETITION_READY' | 'ARCHIVED';
export type ElementIconId = 'SALTO' | 'TWIST' | 'STRENGTH' | 'SWING' | 'CIRCLE' | 'FLIGHT' | 'DANCE' | 'DISMOUNT';
export type SorenessArea = 'WRISTS' | 'SHOULDERS' | 'ELBOWS' | 'LOWER_BACK' | 'UPPER_BACK' | 'HIPS' | 'KNEES' | 'ANKLES';
export type DifficultyLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
export type Rating = 1 | 2 | 3 | 4 | 5;

export interface GymnastProfile {
  id: string;
  role?: ProfileRole;
  name: string;
  discipline: Discipline;
  category: Category;
  language: Language;
  defaultNailedRule: NailedRule;
  onboardingCompleted: boolean;
}

export type AppProfile = GymnastProfile;

export type LogKind = 'ROUTINE' | 'SKILL';
export interface LastLogPreferences {
  byApparatus: Partial<Record<Apparatus, { kind: LogKind; targetId?: string }>>;
  byTarget: Record<string, { routineType?: RoutineType; environmentTag?: EnvironmentTag }>;
  byPrepCategory?: Partial<Record<string, { planId?: string }>>;
}

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export interface WeekdayScheduleDefault {
  mode: 'GENERIC' | 'CUSTOM';
  customMinutes?: number;
  isRest?: boolean;
}

export interface Settings {
  theme: ThemeId;
  /** Base hue (`#rrggbb`) of the Mono style; ignored by every other style. */
  monoHue: string;
  colorMode: ColorMode;
  weekStartsOnMonday: boolean;
  /** Ordered, max length 6. */
  trainingDockButtons: DockButton[];
  /** Ordered Prep category ids for the Prep tab dock (max length 6). */
  prepDockButtons?: string[];
  /** Prep category ids hidden on the Prep tab only (default []). */
  hiddenPrepCategories?: string[];
  /** MRU Prep category ids (most recent first). */
  recentPrepCategories?: string[];
  /** MRU PrepPlanModes (most recent first). */
  recentPrepModes?: PrepPlanMode[];
  /** Prep category ids always shown as tiles on the Training tab even when not planned. */
  visiblePrepCategories: string[];
  /** Apparatus ids hidden from the main Training list (moved under Show all (+N)). */
  hiddenApparatus?: Apparatus[];
  /** Whether the Daily Log tile is shown in the main Training list (default true). */
  showDailyLog?: boolean;
  /** Training page tile layout: 1-column ('LIST') or 2-column ('GRID'). */
  trainingTileLayout?: TrainingTileLayout;
  defaultSessionDurationMinutes: number;
  defaultApparatusDurationMinutes: Partial<Record<Apparatus, number>>;
  weekdayScheduleDefaults?: Partial<Record<WeekdayKey, WeekdayScheduleDefault>>;
  sessionNameDefaults?: { single?: string; multi?: string[] };
  lastLogPreferences: LastLogPreferences;
  /** Focus Mode countdown presets in seconds (default [30, 60, 120]; preserves [] if all deleted). */
  focusTimerPresets?: number[];
  /** Focus Mode saved Tabata setups (shown only inside Focus Mode, never in Prep > Plans). */
  focusTabataPresets?: FocusTabataPreset[];
  /** Last Challenge setup used in Focus Mode (pre-filled when opening Challenge Setup). */
  focusLastChallengeSetup?: FocusChallengeSetup;
  /** Focus / Training Mode preferences (enabled widgets + Android distraction blocking). */
  focusMode?: FocusModeSettings;
  /** ISO timestamp of the last successful JSON backup save or share. */
  lastBackupAt?: string;
  /** ISO timestamp when the 7-day backup reminder was last dismissed. */
  backupReminderDismissedAt?: string;
  /** Coach Mode preferences (widgets, default block duration). */
  coach?: CoachSettings;
  /** Whether the Coach Mode Music tab is shown in the main tab bar (default true). */
  coachMusicPageEnabled?: boolean;
  /** Custom tab order for the active profile's role. */
  pageOrder?: TabId[];
  /** Tabs hidden by the user for the active profile's role. */
  hiddenPages?: TabId[];
  /** Last-used playback order of athleteIds per groupId (or 'UNASSIGNED'). */
  coachGymnastMusicOrder?: Record<string, string[]>;
}

export interface CopMeta {
  category?: 'ACRO' | 'DANCE' | 'NON_ACRO' | 'STRENGTH' | 'SWING' | 'FLIGHT' | 'DISMOUNT';
  direction?: 'FWD' | 'BWD' | 'SIDE' | 'NONE';
  isFlight?: boolean;
  flightDirection?: 'HB_TO_LB' | 'LB_TO_HB' | 'SAME_BAR';
  isSalto?: boolean;
  hasFullTwistOrMore?: boolean;
  hasDoubleTwistOrMore?: boolean;
  isMultipleSalto?: boolean;
  isSplit180?: boolean;
  isTurn360?: boolean;
  isGripOrCloseCircle360?: boolean;
  isGripChange?: boolean;
  isNonFlightTurn360?: boolean;
  isStrengthHold?: boolean;
  vaultGroup?: 1 | 2 | 3 | 4 | 5;
}

export interface Skill {
  id: string;
  source: 'CUSTOM' | 'COP_2025_2028';
  discipline: Discipline;
  apparatus: Apparatus;
  codeNumber?: string;
  elementGroup?: 1 | 2 | 3 | 4 | 5 | 6;
  nameEn: string;
  nameIt?: string;
  eponym?: string;
  difficultyLetter?: DifficultyLetter;
  difficultyValue?: number;
  isDismount?: boolean;
  /** User-editable only when `source === 'CUSTOM'`. */
  hasLanding: boolean;
  shorthandSvgPath: string | null;
  skillImagePath?: string | null;
  customIconId?: ElementIconId;
  copMeta?: CopMeta;
  tags: string[];
  createdAt: string;
}

export interface CopCatalogSkill {
  id: string;
  source: 'COP_2025_2028';
  discipline: Discipline;
  apparatus: Apparatus;
  codeNumber: string;
  elementGroup: 1 | 2 | 3 | 4 | 5 | 6;
  nameEn: string;
  nameIt: string;
  eponym?: string;
  difficultyLetter?: DifficultyLetter;
  difficultyValue: number;
  isDismount: boolean;
  hasLanding: boolean;
  shorthandSvgPath: string | null;
  skillImagePath?: string | null;
  copMeta?: CopMeta;
}

export interface LearningSkill {
  id: string;
  skillId: string;
  customName?: string;
  status: LearningStatus;
  environmentTags: EnvironmentTag[];
  notes: string;
}

export interface RoutineSlot {
  slotId: string;
  skillId: string;
  order: number;
  connectedToNext?: boolean;
  autoConnectionBonus?: number;
  manualConnectionOverride?: { enabled: boolean; value: number };
}

/** Includes saved vaults (`isVault`, apparatus `VT`). */
export interface Routine {
  id: string;
  name: string;
  discipline: Discipline;
  category: Category;
  apparatus: Apparatus;
  isVault: boolean;
  vaultGroup?: 1 | 2 | 3 | 4 | 5;
  vaultGroupName?: string;
  manualDScore?: number;
  useManualDScore?: boolean;
  slots: RoutineSlot[];
  notes: string;
  isArchived: boolean;
  updatedAt: string;
}

export interface RoutineAttempt {
  id: string;
  date: string;
  loggedAt: string;
  apparatus: Apparatus;
  routineId?: string;
  routineType: RoutineType;
  nailed: boolean;
  landing?: Landing;
  execution?: Rating;
  environmentTag?: EnvironmentTag;
  notes?: string;
}

export interface VaultAttempt {
  id: string;
  date: string;
  loggedAt: string;
  vaultRoutineId?: string;
  vaultName?: string;
  vaultGroup?: number;
  dValue?: number;
  nailed: boolean;
  landing?: Landing;
  execution?: Rating;
  environmentTag?: EnvironmentTag;
  notes?: string;
}

export interface SkillAttempt {
  id: string;
  date: string;
  loggedAt: string;
  apparatus: Apparatus;
  skillId: string;
  nailed: boolean;
  /** Preparation phase active when this attempt was logged (or backfilled on phase change). */
  learningStatus?: LearningStatus;
  /** Only when `skill.hasLanding`. */
  landing?: Landing;
  /** Only when `skill.hasLanding`. */
  execution?: Rating;
  environmentTag?: EnvironmentTag;
  notes?: string;
}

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

/** Daily log. Every field is optional. */
export interface TrainingDayMeta {
  date: string;
  totalDurationMinutes?: number;
  apparatusDurations?: Partial<Record<Apparatus, number>>;
  energyBefore?: Rating;
  satisfaction?: Rating;
  soreness?: Rating;
  sorenessAreas?: SorenessArea[];
  dayNotes?: string;
}

export type SkillOverrideStatus = 'CREDITED' | 'NOT_RECOGNIZED' | 'NOT_EXECUTED' | 'DOWNGRADED';
export interface SkillOverride { slotId: string; skillId: string; status: SkillOverrideStatus; downgradedTo?: DifficultyLetter }

export interface CompetitionVault {
  vaultRoutineId?: string;
  dScore?: number;
  eScore?: number;
  neutralDeduction?: number;
  score?: number;
}

export interface CompetitionEvent {
  apparatus: Apparatus;
  dScore?: number;
  eScore?: number;
  neutralDeduction?: number;
  finalScore?: number;
  fallCount: number;
  placement?: number;
  routineMode: 'NONE' | 'SAVED' | 'MODIFIED' | 'AD_HOC';
  routineId?: string;
  skillOverrides: SkillOverride[];
  /** VT only: 1 entry (all-around / qualification) or 2 (vault final, averaged). */
  vaults?: CompetitionVault[];
  notes?: string;
}

export interface Competition {
  id: string;
  name: string;
  date: string;
  location?: string;
  discipline: Discipline;
  category: Category;
  /** Per meet, never per event and never in daily training logs. */
  competitionContext: 'INDIVIDUAL' | 'TEAM';
  events: CompetitionEvent[];
  allAroundTotal: number;
  allAroundPlacement?: number;
}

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

export type PlannedBlock =
  | { id: string; kind: 'APPARATUS'; apparatus: Apparatus; minutes: number; routines: PlannedRoutineTarget[]; skills: PlannedSkillTarget[]; done?: boolean }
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

export interface FocusTabataPreset {
  id: string;
  name: string;
  workSeconds: number;
  restSeconds: number;
  rounds: number;
  prepSeconds: number;
  earlyStartSeconds?: 0 | 1 | 2 | 3;
}

export interface FocusCounterLog {
  id: string;
  date: string;
  loggedAt: string;
  count: number;
  note?: string;
}

export type FocusChallengeMode = 'FIXED_ATTEMPTS' | 'TARGET_NUMBER' | 'TIMED';
export type FocusChallengeRankingRule =
  | 'HIGHEST_TOTAL'
  | 'LOWEST_TOTAL'
  | 'BEST_SINGLE'
  | 'LOWEST_SINGLE'
  | 'FASTEST_TIME'
  | 'LONGEST_TIME'
  | 'FEWEST_ATTEMPTS';
export type FocusChallengeOrderMode = 'TURN_BASED' | 'FREE';

export interface FocusChallengeParticipantSetup {
  id: string;
  name: string;
}

export interface FocusChallengeSetup {
  mode: FocusChallengeMode;
  rankingRule: FocusChallengeRankingRule;
  orderMode: FocusChallengeOrderMode;
  fixedAttemptsCount?: number;
  targetNumber?: number;
  participants: FocusChallengeParticipantSetup[];
}

export interface FocusChallengeAthleteResult {
  participantId: string;
  name: string;
  attempts: number[];
  rank: number;
  metricValue: number | null;
}

export interface FocusChallengeLog {
  id: string;
  date: string;
  loggedAt: string;
  title: string;
  mode: FocusChallengeMode;
  rankingRule: FocusChallengeRankingRule;
  results: FocusChallengeAthleteResult[];
  note?: string;
}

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
  coachPlanTemplates: CoachPlanTemplate[];
  coachMusicTracks: CoachMusicTrack[];
  coachMusicFolders: CoachMusicFolder[];
  coachMusicAssignments: CoachMusicAssignment[];
}

export type GymnastTabId = 'training' | 'routines' | 'plan' | 'prep' | 'competition' | 'stats';
export type CoachTabId = 'training' | 'schedule' | 'plan' | 'prep' | 'groups' | 'music' | 'stats';
export type TabId = GymnastTabId | CoachTabId;
