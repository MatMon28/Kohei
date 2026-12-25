import type { CoachInjury } from './coach';
import type { FocusCounterState, FocusTabataConfig } from './focus';
import type {
  LearningSkill,
  Routine,
  RoutineAttempt,
  Skill,
  SkillAttempt,
  TrainingDayMeta,
  VaultAttempt,
} from './gymnast';
import type { PrepLog } from './prep';
import type { LastLogPreferences } from './settings';

export type GroupModeTabId = 'training' | 'routines' | 'stats';

export type GroupWidgetId = 'timer1' | 'timer2' | 'counter' | 'music' | 'challenge';

export interface CoachGroupModeSettings {
  /** Legacy plaintext 4-digit Coach PIN (verified for backward compatibility until upgraded to `pinHash`). */
  pin?: string;
  /** Salted SHA-256 hash of the 4-digit Coach PIN (`v1:<saltHex>:<hashHex>`), excluded from backups. */
  pinHash?: string;
  /** Coach-chosen recovery question shown when the Coach forgets the PIN (excluded from backups). */
  recoveryQuestion?: string;
  /** Salted SHA-256 hash of the normalized recovery answer (`v1:<saltHex>:<hashHex>`), excluded from backups. */
  recoveryAnswerHash?: string;
  /** Lock Apparatus tab (read-only) so athletes can browse without editing (default true). */
  lockApparatusTab: boolean;
  /** Hide the Apparatus tab in Group Mode (combining with `hideStatsTab` creates a Training-only focus mode). */
  hideApparatusTab?: boolean;
  /** Hide the Stats tab in Group Mode (combining with `hideApparatusTab` creates a Training-only focus mode). */
  hideStatsTab?: boolean;
  /** Keep the shared tablet screen awake via Wake Lock (default true). */
  keepScreenAwake: boolean;
  /** Android APK only: activate Screen Pinning while Group Mode is active. */
  androidPinScreen: boolean;
  /** Last launched Coach group id for convenience. */
  lastGroupId?: string;
}

/**
 * Per-athlete gymnast diary stored inside the Coach profile's IndexedDB namespace,
 * completely isolated from the user's standalone personal Gymnast profile.
 */
export interface CoachAthleteDiary {
  /** Primary key — equals `athleteId` (`CoachAthlete.id`). */
  id: string;
  athleteId: string;
  skills: Skill[];
  learningSkills: LearningSkill[];
  routines: Routine[];
  routineAttempts: RoutineAttempt[];
  vaultAttempts: VaultAttempt[];
  skillAttempts: SkillAttempt[];
  prepLogs: PrepLog[];
  dayMeta: TrainingDayMeta[];
  /** Individual per-athlete Counter widget state preserved across gymnast switches. */
  counter?: FocusCounterState;
  /** Per-athlete last-logged preferences for LogAttemptModal / PrepLogModal. */
  lastLogPreferences?: LastLogPreferences;
  updatedAt: string;
}

export interface GroupCoachBlockMeta {
  startTime: string;
  endTime: string;
  title?: string;
  notes?: string;
}

export type GroupTimerLaunchPayload =
  | { kind: 'TABATA'; tabata: FocusTabataConfig }
  | { kind: 'COUNTDOWN'; seconds: number };

/**
 * Domain-neutral view overrides injected into `AppUiContext` by Group Mode's `ScopedAthleteProvider`
 * so Gymnast views (`TrainingView`, `RoutinesView`, `StatsView`, `LogAttemptModal`, `PrepLogModal`, `ActionDock`)
 * reuse 100% of their logic without importing Coach Mode code.
 */
export interface GroupSessionViewConfig {
  /** Locked Today date (`YYYY-MM-DD`); hides DayNavigator and date pickers. */
  lockedDate: string;
  /** Coach-injected daily plan is read-only (hides Plan CTA, disables block edit/toggle). */
  readOnlyPlan: boolean;
  /** Hide personal Gymnast banners (onboarding checklist, backup reminder) & skip tour/localStorage side effects. */
  hidePersonalChrome: boolean;
  /** Lock Apparatus tab & target creation to read-only browsing. */
  lockApparatusTab: boolean;
  /** Active date-aware non-blocking Coach injury reminders for the selected gymnast. */
  activeInjuries: CoachInjury[];
  /** Optional Coach block timing & notes keyed by adapted block id. */
  coachBlockMeta?: Record<string, GroupCoachBlockMeta>;
  /** Hide ActionDock (e.g. when a Group Mode widget is in Full view). */
  hideActionDock?: boolean;
  /** Optional DOM container element for ActionDock portal on tablet layouts. */
  dockPortalContainer?: HTMLElement | null;
  /** Optional DOM container element for scoped athlete modals so switching athletes stays accessible while a modal is open. */
  modalPortalContainer?: HTMLElement | null;
  /** When true, this athlete's preserved modal layer is temporarily hidden/inactive while another athlete is selected. */
  modalSuspended?: boolean;
  /** Optional scroll container element (`<main data-surface-scroll>`) used by Group Mode chrome (nav pill / scroll-to-top). */
  scrollContainer?: HTMLElement | null;
  /** Optional handler to launch a Prep Tabata/Countdown on shared Group Timer 1 instead of personal Focus Mode. */
  onLaunchGroupTimer?: (payload: GroupTimerLaunchPayload) => void;
}
