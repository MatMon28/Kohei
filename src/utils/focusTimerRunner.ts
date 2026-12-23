import { playCountdownBeep, playWorkEndChime, playWorkStartBell } from './focusAudio';
import {
  clampEarlyStartSeconds,
  getCountdownRemainingMs,
  getStopwatchElapsedMs,
  getTabataRemainingMs,
  getTimerDelayRemainingMs,
  nextTabataStep,
  reconcileTimers,
  sanitizeTimerStartDelay,
  type FocusTabataConfig,
  type FocusTimerState,
  type ReconcileResult,
} from './focusTimers';

export interface TimerCueTracker {
  delay: number | null;
  cd: number | null;
  tabBeep: string | null;
  tabBell: string | null;
  flexBeep: string | null;
}

export interface TimerAudioCallbacks {
  countdownBeep: (muted: boolean) => void;
  workStartBell: (muted: boolean) => void;
  workEndChime: (muted: boolean) => void;
}

const DEFAULT_TIMER_AUDIO: TimerAudioCallbacks = {
  countdownBeep: playCountdownBeep,
  workStartBell: playWorkStartBell,
  workEndChime: playWorkEndChime,
};

export function createTimerCueTracker(): TimerCueTracker {
  return { delay: null, cd: null, tabBeep: null, tabBell: null, flexBeep: null };
}

export function resetTabataCueTracker(cues: TimerCueTracker): void {
  cues.tabBeep = null;
  cues.tabBell = null;
}

export function needsSecondTimerClock(
  timer: Pick<FocusTimerState, 'cdEndAt' | 'tabataEndAt' | 'delayEndAt' | 'flexTabata'>,
): boolean {
  return timer.cdEndAt !== null || timer.tabataEndAt !== null || timer.delayEndAt != null || Boolean(timer.flexTabata?.endAt);
}

/**
 * Evaluates Countdown 3-2-1 warning beeps, Tabata PREP/REST countdown beeps + early-start bell
 * deduplication, and `reconcileTimers()` transition audio triggers for a single timer state.
 */
export function stepTimerCuesAndReconcile(
  timer: FocusTimerState,
  cues: TimerCueTracker,
  now: number,
  audio: TimerAudioCallbacks = DEFAULT_TIMER_AUDIO,
): ReconcileResult {
  // Delayed start 3-2-1 warning beeps
  if (timer.delayEndAt != null) {
    const rem = getTimerDelayRemainingMs(timer, now);
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      if (sec >= 1 && sec <= 3 && cues.delay !== sec) {
        cues.delay = sec;
        audio.countdownBeep(timer.muted);
      }
    }
  } else {
    cues.delay = null;
  }

  // Countdown 3-2-1 warning beeps
  if (timer.cdEndAt !== null) {
    const rem = getCountdownRemainingMs(timer, now);
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      if (sec >= 1 && sec <= 3 && cues.cd !== sec) {
        cues.cd = sec;
        audio.countdownBeep(timer.muted);
      }
    }
  } else {
    cues.cd = null;
  }

  // Tabata countdown beeps & early-start bell (PREP and REST only; never during WORK)
  if (timer.tabataEndAt !== null && (timer.tabataPhase === 'PREP' || timer.tabataPhase === 'REST')) {
    const rem = getTabataRemainingMs(timer, now);
    if (rem > 0) {
      const L = clampEarlyStartSeconds(timer.tabataConfig.earlyStartSeconds);
      const phaseSec = timer.tabataPhase === 'PREP' ? timer.tabataConfig.prepSeconds : timer.tabataConfig.restSeconds;
      const sec = Math.ceil(rem / 1000);
      const beepKey = `${timer.tabataPhase}:${timer.tabataRound}:${sec}`;
      if (sec >= L + 1 && sec <= L + 3 && sec <= phaseSec && cues.tabBeep !== beepKey) {
        cues.tabBeep = beepKey;
        audio.countdownBeep(timer.muted);
      }
      const bellKey = `${timer.tabataPhase}:${timer.tabataRound}`;
      if (L > 0 && sec <= L && cues.tabBell !== bellKey) {
        cues.tabBell = bellKey;
        audio.workStartBell(timer.muted);
      }
    }
  } else if (timer.tabataEndAt === null) {
    cues.tabBeep = null;
    cues.tabBell = null;
  }

  const res = reconcileTimers(timer, now);
  if (res.delayFinished) {
    cues.delay = null;
    if (!res.countdownFinished) {
      audio.workStartBell(timer.muted);
    }
  }
  if (res.countdownFinished) {
    cues.cd = null;
    audio.workStartBell(timer.muted);
  }
  if (res.tabataPhaseChanged) {
    cues.tabBeep = null;
    if (res.tabataWorkEnded || res.tabataFinished) {
      audio.workEndChime(timer.muted);
    } else if (res.tabataEnteredWorkFrom) {
      const L = clampEarlyStartSeconds(timer.tabataConfig.earlyStartSeconds);
      const bellKey = `${res.tabataEnteredWorkFrom.phase}:${res.tabataEnteredWorkFrom.round}`;
      if (L === 0 || cues.tabBell !== bellKey) {
        cues.tabBell = bellKey;
        audio.workStartBell(timer.muted);
      }
    }
  }
  return res;
}

/** Reconciles a timer after tab visibility returns and fires transition chimes/bells once. */
export function reconcileTimerAudioOnVisibility(
  timer: FocusTimerState,
  cues: TimerCueTracker,
  now: number,
  audio: TimerAudioCallbacks = DEFAULT_TIMER_AUDIO,
): ReconcileResult {
  const res = reconcileTimers(timer, now);
  if (res.delayFinished && !res.countdownFinished) {
    audio.workStartBell(timer.muted);
  }
  if (res.countdownFinished) {
    audio.workStartBell(timer.muted);
  }
  if (res.tabataWorkEnded || res.tabataFinished) {
    audio.workEndChime(timer.muted);
  } else if (res.tabataEnteredWorkFrom) {
    const bellKey = `${res.tabataEnteredWorkFrom.phase}:${res.tabataEnteredWorkFrom.round}`;
    if (cues.tabBell !== bellKey) {
      cues.tabBell = bellKey;
      audio.workStartBell(timer.muted);
    }
  }
  return res;
}

export function applyToggleStopwatch(tmr: FocusTimerState, now: number): FocusTimerState {
  if (tmr.delayEndAt != null && tmr.delayTarget === 'STOPWATCH') {
    return {
      ...tmr,
      delayEndAt: null,
      delayTarget: null,
    };
  }
  if (tmr.swStartedAt !== null) {
    return {
      ...tmr,
      swAccumMs: getStopwatchElapsedMs(tmr, now),
      swStartedAt: null,
    };
  }
  const delaySec = sanitizeTimerStartDelay(tmr.startDelaySeconds);
  if (delaySec > 0 && tmr.swAccumMs === 0) {
    return {
      ...tmr,
      delayTarget: 'STOPWATCH',
      delayEndAt: now + delaySec * 1000,
    };
  }
  return {
    ...tmr,
    swStartedAt: now,
    delayEndAt: null,
    delayTarget: null,
  };
}

export function applyToggleCountdown(tmr: FocusTimerState, now: number): FocusTimerState {
  if (tmr.delayEndAt != null && tmr.delayTarget === 'COUNTDOWN') {
    return {
      ...tmr,
      delayEndAt: null,
      delayTarget: null,
    };
  }
  if (tmr.cdEndAt !== null) {
    return {
      ...tmr,
      cdRemainingMs: getCountdownRemainingMs(tmr, now),
      cdEndAt: null,
    };
  }
  const rem = tmr.cdRemainingMs > 0 ? tmr.cdRemainingMs : tmr.cdDurationMs;
  const delaySec = sanitizeTimerStartDelay(tmr.startDelaySeconds);
  if (delaySec > 0 && rem === tmr.cdDurationMs) {
    return {
      ...tmr,
      cdRemainingMs: rem,
      delayTarget: 'COUNTDOWN',
      delayEndAt: now + delaySec * 1000,
    };
  }
  return {
    ...tmr,
    cdRemainingMs: rem,
    cdEndAt: now + rem,
    delayEndAt: null,
    delayTarget: null,
  };
}

function sanitizeTabataConfig(config: FocusTabataConfig): FocusTabataConfig {
  return {
    workSeconds: Math.max(1, Math.round(config.workSeconds)),
    restSeconds: Math.max(0, Math.round(config.restSeconds)),
    rounds: Math.max(1, Math.round(config.rounds)),
    prepSeconds: Math.max(0, Math.round(config.prepSeconds)),
    earlyStartSeconds: clampEarlyStartSeconds(config.earlyStartSeconds),
  };
}

export function applySetTabataConfig(tmr: FocusTimerState, config: FocusTabataConfig): FocusTimerState {
  const safe = sanitizeTabataConfig(config);
  return {
    ...tmr,
    tabataConfig: safe,
    tabataPhase: 'IDLE',
    tabataRound: 1,
    tabataRemainingMs: (safe.prepSeconds > 0 ? safe.prepSeconds : safe.workSeconds) * 1000,
    tabataEndAt: null,
  };
}

export function applyToggleTabata(
  tmr: FocusTimerState,
  now: number,
  onWorkStart: (muted: boolean) => void = playWorkStartBell,
): FocusTimerState {
  if (tmr.tabataEndAt !== null) {
    return {
      ...tmr,
      tabataRemainingMs: getTabataRemainingMs(tmr, now),
      tabataEndAt: null,
    };
  }
  if (tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') {
    const first = nextTabataStep('IDLE', 1, tmr.tabataConfig);
    if (first.phase === 'WORK') {
      onWorkStart(tmr.muted);
    }
    return {
      ...tmr,
      tabataPhase: first.phase,
      tabataRound: first.round,
      tabataRemainingMs: first.durationMs,
      tabataEndAt: now + first.durationMs,
    };
  }
  const rem = Math.max(1, tmr.tabataRemainingMs);
  return {
    ...tmr,
    tabataRemainingMs: rem,
    tabataEndAt: now + rem,
  };
}

export function applyResetTabata(tmr: FocusTimerState): FocusTimerState {
  const cfg = tmr.tabataConfig;
  return {
    ...tmr,
    tabataPhase: 'IDLE',
    tabataRound: 1,
    tabataRemainingMs: (cfg.prepSeconds > 0 ? cfg.prepSeconds : cfg.workSeconds) * 1000,
    tabataEndAt: null,
  };
}

export function applySkipTabataPhase(
  tmr: FocusTimerState,
  now: number,
  onDone: (muted: boolean) => void = playWorkEndChime,
): FocusTimerState {
  if (tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') return tmr;
  const step = nextTabataStep(tmr.tabataPhase, tmr.tabataRound, tmr.tabataConfig);
  const wasRunning = tmr.tabataEndAt !== null;
  if (step.phase === 'DONE') {
    onDone(tmr.muted);
  }
  return {
    ...tmr,
    tabataPhase: step.phase,
    tabataRound: step.round,
    tabataRemainingMs: step.durationMs,
    tabataEndAt: step.phase !== 'DONE' && wasRunning ? now + step.durationMs : null,
  };
}
