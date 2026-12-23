/**
 * Pure timestamp-anchored timer math for Focus Mode (Stopwatch, Countdown, Tabata).
 * Anchored to Date.now() so timers never drift and reconcile cleanly after sleep/reload.
 */

import type { FlexibleTabataStep } from './prep';

export type FocusTimerMode = 'STOPWATCH' | 'COUNTDOWN' | 'TABATA';
export type FocusTabataPhase = 'IDLE' | 'PREP' | 'WORK' | 'REST' | 'DONE';
export type FlexibleTabataPhase = 'IDLE' | 'PREP' | 'WORK' | 'REST' | 'PAUSED_FOR_REPS' | 'DONE';

export interface FlexibleTabataBlockTarget {
  date: string;
  sessionId: string;
  blockId: string;
}

export interface FlexibleTabataState {
  sourceKey: string;
  blockTarget?: FlexibleTabataBlockTarget;
  logId?: string;
  steps: FlexibleTabataStep[];
  stepIndex: number;
  phase: FlexibleTabataPhase;
  remainingMs: number;
  endAt: number | null;
  prepSeconds: number;
  hasFollowingReps: boolean;
}

export type EarlyStartSeconds = 0 | 1 | 3 | 5;
export type TimerStartDelaySeconds = 0 | 3 | 5 | 10;

export function sanitizeTimerStartDelay(val?: number): TimerStartDelaySeconds {
  if (val === 3 || val === 5 || val === 10) return val;
  return 0;
}

export function clampEarlyStartSeconds(val?: number): EarlyStartSeconds {
  const n = Math.round(val ?? 0);
  if (n <= 0) return 0;
  if (n <= 2) return 1;
  if (n <= 4) return 3;
  return 5;
}

export interface FocusTabataConfig {
  workSeconds: number;
  restSeconds: number;
  rounds: number;
  prepSeconds: number;
  earlyStartSeconds?: EarlyStartSeconds;
}

export interface FocusTimerState {
  mode: FocusTimerMode;
  autoRest: boolean;
  muted: boolean;
  startDelaySeconds?: TimerStartDelaySeconds;
  delayTarget?: 'STOPWATCH' | 'COUNTDOWN' | null;
  delayEndAt?: number | null;
  swAccumMs: number;
  swStartedAt: number | null;
  cdDurationMs: number;
  cdRemainingMs: number;
  cdEndAt: number | null;
  tabataConfig: FocusTabataConfig;
  tabataPhase: FocusTabataPhase;
  tabataRound: number;
  tabataRemainingMs: number;
  tabataEndAt: number | null;
  flexTabata?: FlexibleTabataState | null;
}

export const DEFAULT_TABATA_CONFIG: FocusTabataConfig = {
  workSeconds: 40,
  restSeconds: 20,
  rounds: 4,
  prepSeconds: 10,
  earlyStartSeconds: 0,
};

export function createInitialTimerState(): FocusTimerState {
  return {
    mode: 'STOPWATCH',
    autoRest: false,
    muted: false,
    startDelaySeconds: 0,
    delayTarget: null,
    delayEndAt: null,
    swAccumMs: 0,
    swStartedAt: null,
    cdDurationMs: 60_000,
    cdRemainingMs: 60_000,
    cdEndAt: null,
    tabataConfig: { ...DEFAULT_TABATA_CONFIG },
    tabataPhase: 'IDLE',
    tabataRound: 1,
    tabataRemainingMs: DEFAULT_TABATA_CONFIG.prepSeconds * 1000,
    tabataEndAt: null,
  };
}

/** Current delayed-start remaining ms at `now`. */
export function getTimerDelayRemainingMs(timer: Pick<FocusTimerState, 'delayEndAt'>, now: number): number {
  if (timer.delayEndAt == null) return 0;
  return Math.max(0, timer.delayEndAt - now);
}

/** Current Stopwatch elapsed ms at `now`. */
export function getStopwatchElapsedMs(timer: Pick<FocusTimerState, 'swAccumMs' | 'swStartedAt'>, now: number): number {
  if (timer.swStartedAt === null) return Math.max(0, timer.swAccumMs);
  return Math.max(0, timer.swAccumMs + Math.max(0, now - timer.swStartedAt));
}

/** Current Countdown remaining ms at `now`. */
export function getCountdownRemainingMs(timer: Pick<FocusTimerState, 'cdRemainingMs' | 'cdEndAt'>, now: number): number {
  if (timer.cdEndAt === null) return Math.max(0, timer.cdRemainingMs);
  return Math.max(0, timer.cdEndAt - now);
}

/** Current Tabata phase remaining ms at `now`. */
export function getTabataRemainingMs(timer: Pick<FocusTimerState, 'tabataRemainingMs' | 'tabataEndAt'>, now: number): number {
  if (timer.tabataEndAt === null) return Math.max(0, timer.tabataRemainingMs);
  return Math.max(0, timer.tabataEndAt - now);
}

export function getFlexTabataRemainingMs(flex: FlexibleTabataState | null | undefined, now: number): number {
  if (!flex) return 0;
  if (flex.endAt === null) return Math.max(0, flex.remainingMs);
  return Math.max(0, flex.endAt - now);
}

export function isAnyTimerRunning(timer: FocusTimerState): boolean {
  return (
    timer.swStartedAt !== null ||
    timer.cdEndAt !== null ||
    timer.tabataEndAt !== null ||
    timer.delayEndAt != null ||
    Boolean(timer.flexTabata?.endAt)
  );
}

/** Computes the next Tabata phase & round after `phase` at `round` finishes. */
export function nextTabataStep(
  phase: FocusTabataPhase,
  round: number,
  config: FocusTabataConfig,
): { phase: FocusTabataPhase; round: number; durationMs: number } {
  const safeRounds = Math.max(1, Math.round(config.rounds));
  const workMs = Math.max(1, Math.round(config.workSeconds)) * 1000;
  const restMs = Math.max(0, Math.round(config.restSeconds)) * 1000;
  const prepMs = Math.max(0, Math.round(config.prepSeconds)) * 1000;

  if (phase === 'IDLE' || phase === 'DONE') {
    if (prepMs > 0) return { phase: 'PREP', round: 1, durationMs: prepMs };
    return { phase: 'WORK', round: 1, durationMs: workMs };
  }
  if (phase === 'PREP') {
    return { phase: 'WORK', round: 1, durationMs: workMs };
  }
  if (phase === 'WORK') {
    if (round < safeRounds) {
      if (restMs > 0) return { phase: 'REST', round, durationMs: restMs };
      return { phase: 'WORK', round: round + 1, durationMs: workMs };
    }
    return { phase: 'DONE', round: safeRounds, durationMs: 0 };
  }
  if (phase === 'REST') {
    if (round < safeRounds) {
      return { phase: 'WORK', round: round + 1, durationMs: workMs };
    }
    return { phase: 'DONE', round: safeRounds, durationMs: 0 };
  }
  return { phase: 'DONE', round: safeRounds, durationMs: 0 };
}

export interface ReconcileResult {
  timer: FocusTimerState;
  delayFinished: boolean;
  countdownFinished: boolean;
  tabataPhaseChanged: boolean;
  tabataFinished: boolean;
  tabataWorkEnded: boolean;
  tabataEnteredWorkFrom: { phase: 'PREP' | 'REST'; round: number } | null;
}

/**
 * Reconciles running delayed-start, countdown, and Tabata timers against `now` (used every animation frame and on boot/visibility resume).
 * Countdown resets cleanly to `cdDurationMs` when finished so it is immediately ready for one-tap repeat.
 */
export function reconcileTimers(timer: FocusTimerState, now: number): ReconcileResult {
  let next = timer;
  let delayFinished = false;
  let countdownFinished = false;
  let tabataPhaseChanged = false;
  let tabataFinished = false;
  let tabataWorkEnded = false;
  let tabataEnteredWorkFrom: { phase: 'PREP' | 'REST'; round: number } | null = null;

  if (next.delayEndAt != null && now >= next.delayEndAt) {
    const finishedAt = next.delayEndAt;
    const target = next.delayTarget;
    delayFinished = true;
    if (target === 'STOPWATCH') {
      next = {
        ...next,
        delayEndAt: null,
        delayTarget: null,
        swStartedAt: finishedAt,
      };
    } else if (target === 'COUNTDOWN') {
      const rem = next.cdRemainingMs > 0 ? next.cdRemainingMs : next.cdDurationMs;
      next = {
        ...next,
        delayEndAt: null,
        delayTarget: null,
        cdRemainingMs: rem,
        cdEndAt: finishedAt + rem,
      };
    } else {
      next = {
        ...next,
        delayEndAt: null,
        delayTarget: null,
      };
    }
  }

  if (next.cdEndAt !== null && now >= next.cdEndAt) {
    countdownFinished = true;
    next = {
      ...next,
      cdEndAt: null,
      cdRemainingMs: next.cdDurationMs,
    };
  }

  if (next.tabataEndAt !== null && now >= next.tabataEndAt) {
    let phase = next.tabataPhase;
    let round = next.tabataRound;
    let endAt: number | null = next.tabataEndAt;
    let remainingMs = 0;

    while (endAt !== null && now >= endAt) {
      const prevPhase = phase;
      const prevRound = round;
      const overshoot = now - endAt;
      const step = nextTabataStep(phase, round, next.tabataConfig);
      phase = step.phase;
      round = step.round;
      tabataPhaseChanged = true;
      if (prevPhase === 'WORK') {
        tabataWorkEnded = true;
      }
      if ((prevPhase === 'PREP' || prevPhase === 'REST') && phase === 'WORK') {
        tabataEnteredWorkFrom = { phase: prevPhase, round: prevRound };
      }
      if (phase === 'DONE') {
        endAt = null;
        remainingMs = 0;
        tabataFinished = true;
        break;
      }
      if (overshoot < step.durationMs) {
        endAt = now + (step.durationMs - overshoot);
        remainingMs = step.durationMs - overshoot;
        break;
      }
      // Passed through this entire phase while sleeping: continue advancing from the end of this phase.
      endAt = endAt + step.durationMs;
    }

    next = {
      ...next,
      tabataPhase: phase,
      tabataRound: round,
      tabataEndAt: endAt,
      tabataRemainingMs: remainingMs,
    };
  }

  return { timer: next, delayFinished, countdownFinished, tabataPhaseChanged, tabataFinished, tabataWorkEnded, tabataEnteredWorkFrom };
}

/** Computes elapsed work seconds on stop-early so displayedRemaining + elapsed === workSeconds. */
export function computeFlexStopEarlySeconds(workSeconds: number, remainingMs: number): number {
  const total = Math.max(1, Math.round(workSeconds));
  const remSec = Math.ceil(Math.max(0, Math.min(total * 1000, remainingMs)) / 1000);
  return Math.max(0, Math.min(total, total - remSec));
}

export function nextFlexibleTabataStep(flex: FlexibleTabataState): {
  phase: FlexibleTabataPhase;
  stepIndex: number;
  durationMs: number;
} {
  if (!flex.steps.length) {
    return {
      phase: flex.hasFollowingReps ? 'PAUSED_FOR_REPS' : 'DONE',
      stepIndex: 0,
      durationMs: 0,
    };
  }
  const idx = Math.max(0, Math.min(flex.steps.length - 1, flex.stepIndex));
  const step = flex.steps[idx];

  if (flex.phase === 'IDLE' || flex.phase === 'DONE') {
    const prepMs = Math.max(0, Math.round(flex.prepSeconds)) * 1000;
    if (prepMs > 0) return { phase: 'PREP', stepIndex: 0, durationMs: prepMs };
    return { phase: 'WORK', stepIndex: 0, durationMs: Math.max(1, Math.round(flex.steps[0].workSeconds)) * 1000 };
  }
  if (flex.phase === 'PREP') {
    return { phase: 'WORK', stepIndex: idx, durationMs: Math.max(1, Math.round(step.workSeconds)) * 1000 };
  }
  if (flex.phase === 'WORK') {
    const restMs = Math.max(0, Math.round(step.restSeconds)) * 1000;
    if (restMs > 0) return { phase: 'REST', stepIndex: idx, durationMs: restMs };
    if (idx + 1 < flex.steps.length) {
      return { phase: 'WORK', stepIndex: idx + 1, durationMs: Math.max(1, Math.round(flex.steps[idx + 1].workSeconds)) * 1000 };
    }
    return { phase: flex.hasFollowingReps ? 'PAUSED_FOR_REPS' : 'DONE', stepIndex: idx, durationMs: 0 };
  }
  if (flex.phase === 'REST') {
    if (idx + 1 < flex.steps.length) {
      return { phase: 'WORK', stepIndex: idx + 1, durationMs: Math.max(1, Math.round(flex.steps[idx + 1].workSeconds)) * 1000 };
    }
    return { phase: flex.hasFollowingReps ? 'PAUSED_FOR_REPS' : 'DONE', stepIndex: idx, durationMs: 0 };
  }
  return { phase: flex.phase, stepIndex: idx, durationMs: 0 };
}

export interface ReconcileFlexResult {
  flex: FlexibleTabataState;
  changed: boolean;
  completedWorkSteps: FlexibleTabataStep[];
  workEnded: boolean;
  enteredWork: boolean;
  finished: boolean;
  pausedForReps: boolean;
}

export function reconcileFlexibleTabata(flex: FlexibleTabataState, now: number): ReconcileFlexResult {
  const completedWorkSteps: FlexibleTabataStep[] = [];
  let changed = false;
  let workEnded = false;
  let enteredWork = false;
  let finished = false;
  let pausedForReps = false;

  if (flex.endAt === null || now < flex.endAt) {
    return { flex, changed, completedWorkSteps, workEnded, enteredWork, finished, pausedForReps };
  }

  let phase = flex.phase;
  let stepIndex = flex.stepIndex;
  let endAt: number | null = flex.endAt;
  let remainingMs = 0;

  while (endAt !== null && now >= endAt) {
    const prevPhase = phase;
    const prevIdx = stepIndex;
    const overshoot = now - endAt;
    if (prevPhase === 'WORK' && flex.steps[prevIdx]) {
      completedWorkSteps.push(flex.steps[prevIdx]);
      workEnded = true;
    }
    const nextStep = nextFlexibleTabataStep({ ...flex, phase, stepIndex });
    phase = nextStep.phase;
    stepIndex = nextStep.stepIndex;
    changed = true;
    if (phase === 'WORK') enteredWork = true;
    if (phase === 'DONE') {
      endAt = null;
      remainingMs = 0;
      finished = true;
      break;
    }
    if (phase === 'PAUSED_FOR_REPS') {
      endAt = null;
      remainingMs = 0;
      pausedForReps = true;
      break;
    }
    if (overshoot < nextStep.durationMs) {
      endAt = now + (nextStep.durationMs - overshoot);
      remainingMs = nextStep.durationMs - overshoot;
      break;
    }
    endAt = endAt + nextStep.durationMs;
  }

  return {
    flex: { ...flex, phase, stepIndex, endAt, remainingMs },
    changed,
    completedWorkSteps,
    workEnded,
    enteredWork,
    finished,
    pausedForReps,
  };
}

/** Handles Smart Stop-Early during a Flexible Tabata WORK phase: computes elapsed seconds and transitions to REST/next. */
export function stopEarlyFlexibleTabataState(flex: FlexibleTabataState, now: number): {
  nextFlex: FlexibleTabataState;
  failedStep: FlexibleTabataStep;
  elapsedSeconds: number;
  pausedForReps: boolean;
  finished: boolean;
} | null {
  if (flex.phase !== 'WORK' || !flex.steps[flex.stepIndex]) return null;
  const failedStep = flex.steps[flex.stepIndex];
  const remainingMs = getFlexTabataRemainingMs(flex, now);
  const elapsedSeconds = computeFlexStopEarlySeconds(failedStep.workSeconds, remainingMs);
  const next = nextFlexibleTabataStep(flex);
  const runningNext = next.phase !== 'DONE' && next.phase !== 'PAUSED_FOR_REPS' && next.durationMs > 0;
  return {
    nextFlex: {
      ...flex,
      phase: next.phase,
      stepIndex: next.stepIndex,
      remainingMs: next.durationMs,
      endAt: runningNext ? now + next.durationMs : null,
    },
    failedStep,
    elapsedSeconds,
    pausedForReps: next.phase === 'PAUSED_FOR_REPS',
    finished: next.phase === 'DONE',
  };
}

/** Formats stopwatch ms as `MM:SS.d` (e.g. `00:00.0`). */
export function formatStopwatchMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const tenthsTotal = Math.floor(clamped / 100);
  const tenths = tenthsTotal % 10;
  const totalSeconds = Math.floor(tenthsTotal / 10);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}

/** Formats countdown / Tabata ms as `MM:SS` (ceiling so `59.2s` shows `01:00` until 0). */
export function formatCountdownMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Formats a preset duration in seconds cleanly: `30s`, `1m`, `1m 30s`, `2m`. */
export function formatPresetSeconds(totalSeconds: number): string {
  const sec = Math.max(1, Math.round(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  if (s === 0) return `${m}m`;
  return `${m}m ${s}s`;
}
