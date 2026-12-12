import type { CoachSettings } from './coach';
import type {
  AnimationStyle,
  Apparatus,
  ColorMode,
  DockButton,
  EnvironmentTag,
  RoutineType,
  TabId,
  ThemeId,
  TrainingTileLayout,
  WeekdayKey,
} from './core';
import type { FocusChallengeSetup, FocusModeSettings, FocusTabataConfig, FocusTabataPreset } from './focus';
import type { PrepPlanMode } from './prep';

export type LogKind = 'ROUTINE' | 'SKILL';
export type PlanBlockTapBehavior = 'ADD' | 'TOGGLE';
export interface LastLogPreferences {
  byApparatus: Partial<Record<Apparatus, { kind: LogKind; targetId?: string }>>;
  byTarget: Record<string, { routineType?: RoutineType; environmentTag?: EnvironmentTag }>;
  byPrepCategory?: Partial<Record<string, { planId?: string }>>;
}

export interface WeekdayScheduleDefault {
  mode: 'GENERIC' | 'CUSTOM';
  customMinutes?: number;
  isRest?: boolean;
}

export interface LastPrepExerciseDefaults {
  TIMED?: { durationSeconds?: number; restSeconds?: number };
  CIRCUIT?: { reps?: number; durationSeconds?: number; restSeconds?: number };
  SETS_REPS?: { setsCount?: number; reps?: number; holdSeconds?: number; weightKg?: number; restSeconds?: number; restAfterExerciseSeconds?: number };
  SIMPLE?: { reps?: number; durationSeconds?: number };
}

export interface Settings {
  theme: ThemeId;
  /** Base hue (`#rrggbb`) of the Mono style; ignored by every other style. */
  monoHue: string;
  colorMode: ColorMode;
  animationStyle: AnimationStyle;
  hapticsEnabled: boolean;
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
  /** Focus Mode countdown presets in seconds (default [30, 60, 120, 300]; preserves [] if all deleted). */
  focusTimerPresets?: number[];
  /** Last-used first-exercise defaults per Prep plan mode. */
  lastPrepExerciseDefaults?: LastPrepExerciseDefaults;
  /** Focus Mode saved Tabata setups (shown only inside Focus Mode, never in Prep > Plans). */
  focusTabataPresets?: FocusTabataPreset[];
  /** Last-used Tabata configuration shared across Focus Mode & Coach timers. */
  focusLastTabataConfig?: FocusTabataConfig;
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
  /** Active list of available soreness body-part keys/labels (undefined means default SORENESS_AREAS). */
  sorenessAreas?: string[];
  /** MRU list of recently used soreness body parts (most recent first). */
  recentSorenessAreas?: string[];
  /** Tap behavior in Plan Top Builder tiles: 'ADD' appends another block (default), 'TOGGLE' removes existing match. */
  planBlockTapBehavior?: PlanBlockTapBehavior;
}
