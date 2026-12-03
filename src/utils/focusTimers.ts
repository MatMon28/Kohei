/**
 * Pure timestamp-anchored timer math for Focus Mode (Stopwatch, Countdown, Tabata).
 * Anchored to Date.now() so timers never drift and reconcile cleanly after sleep/reload.
 */

export type FocusTimerMode = 'STOPWATCH' | 'COUNTDOWN' | 'TABATA';
export type FocusTabataPhase = 'IDLE' | 'PREP' | 'WORK' | 'REST' | 'DONE';

export type EarlyStartSeconds = 0 | 1 | 2 | 3;

export function clampEarlyStartSeconds(val?: number): EarlyStartSeconds {
  const n = Math.round(val ?? 0);
  if (n <= 0) return 0;
  if (n === 1) return 1;
  if (n === 2) return 2;
  return 3;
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

export function isAnyTimerRunning(timer: FocusTimerState): boolean {
  return timer.swStartedAt !== null || timer.cdEndAt !== null || timer.tabataEndAt !== null;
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
  countdownFinished: boolean;
  tabataPhaseChanged: boolean;
  tabataFinished: boolean;
  tabataWorkEnded: boolean;
  tabataEnteredWorkFrom: { phase: 'PREP' | 'REST'; round: number } | null;
}

/**
 * Reconciles running countdown and Tabata timers against `now` (used every animation frame and on boot/visibility resume).
 * Countdown resets cleanly to `cdDurationMs` when finished so it is immediately ready for one-tap repeat.
 */
export function reconcileTimers(timer: FocusTimerState, now: number): ReconcileResult {
  let next = timer;
  let countdownFinished = false;
  let tabataPhaseChanged = false;
  let tabataFinished = false;
  let tabataWorkEnded = false;
  let tabataEnteredWorkFrom: { phase: 'PREP' | 'REST'; round: number } | null = null;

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

  return { timer: next, countdownFinished, tabataPhaseChanged, tabataFinished, tabataWorkEnded, tabataEnteredWorkFrom };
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
