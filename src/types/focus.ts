import type { FocusWidgetId } from './core';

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

export type EarlyStartSeconds = 0 | 1 | 3 | 5;

export interface FocusTabataConfig {
  workSeconds: number;
  restSeconds: number;
  rounds: number;
  prepSeconds: number;
  earlyStartSeconds?: EarlyStartSeconds;
}

export interface FocusTabataPreset extends FocusTabataConfig {
  id: string;
  name: string;
}

export type FocusCounterMode = 'TAP' | 'SUM';

export interface FocusCounterEntry {
  id: string;
  value: number;
}

export interface FocusCounterState {
  mode: FocusCounterMode;
  count: number;
  entries: FocusCounterEntry[];
  note: string;
}

export interface FocusCounterLog {
  id: string;
  date: string;
  loggedAt: string;
  count: number;
  note?: string;
  mode?: FocusCounterMode;
  entries?: number[];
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
