import type { PrepExerciseItem } from '../types';
import { playCountdownBeep, playWorkEndChime, playWorkStartBell } from './focusAudio';
import type { TimerAudioCallbacks, TimerCueTracker } from './focusTimerRunner';
import {
  getFlexTabataRemainingMs,
  nextFlexibleTabataStep,
  reconcileFlexibleTabata,
  stopEarlyFlexibleTabataState,
  type FlexibleTabataBlockTarget,
  type FlexibleTabataState,
  type FocusTimerState,
  type ReconcileFlexResult,
} from './focusTimers';
import { extractNextFlexibleTabataRun, type FlexibleTabataStep } from './prep';

const DEFAULT_FLEX_AUDIO: TimerAudioCallbacks = {
  countdownBeep: playCountdownBeep,
  workStartBell: playWorkStartBell,
  workEndChime: playWorkEndChime,
};

function emitFlexTransitionAudio(
  flexRec: ReconcileFlexResult,
  muted: boolean,
  cues: TimerCueTracker,
  audio: TimerAudioCallbacks,
): void {
  if (!flexRec.changed) return;
  cues.flexBeep = null;
  if (flexRec.workEnded || flexRec.finished || flexRec.pausedForReps) {
    audio.workEndChime(muted);
  } else if (flexRec.enteredWork) {
    audio.workStartBell(muted);
  }
}

export function stepFlexTabataCuesAndReconcile(
  timer: Pick<FocusTimerState, 'flexTabata' | 'muted'>,
  cues: TimerCueTracker,
  now: number,
  audio: TimerAudioCallbacks = DEFAULT_FLEX_AUDIO,
): ReconcileFlexResult | null {
  const flex = timer.flexTabata;
  if (!flex) {
    cues.flexBeep = null;
    return null;
  }

  if (flex.endAt !== null && (flex.phase === 'PREP' || flex.phase === 'REST')) {
    const rem = getFlexTabataRemainingMs(flex, now);
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      const beepKey = `flex:${flex.phase}:${flex.stepIndex}:${sec}`;
      if (sec >= 1 && sec <= 3 && cues.flexBeep !== beepKey) {
        cues.flexBeep = beepKey;
        audio.countdownBeep(timer.muted);
      }
    }
  } else if (!flex.endAt) {
    cues.flexBeep = null;
  }

  const flexRec = reconcileFlexibleTabata(flex, now);
  emitFlexTransitionAudio(flexRec, timer.muted, cues, audio);
  return flexRec;
}

export function reconcileFlexTabataOnVisibility(
  timer: Pick<FocusTimerState, 'flexTabata' | 'muted'>,
  cues: TimerCueTracker,
  now: number,
  audio: TimerAudioCallbacks = DEFAULT_FLEX_AUDIO,
): ReconcileFlexResult | null {
  if (!timer.flexTabata) return null;
  const flexRec = reconcileFlexibleTabata(timer.flexTabata, now);
  emitFlexTransitionAudio(flexRec, timer.muted, cues, audio);
  return flexRec;
}

export type CreateFlexRunResult =
  | { kind: 'COMPLETE' }
  | { kind: 'WAIT_REPS'; flex: FlexibleTabataState }
  | { kind: 'TIME_RUN'; flex: FlexibleTabataState; playWorkStart: boolean };

export function createFlexRunState(opts: {
  sourceKey: string;
  items: PrepExerciseItem[];
  blockTarget?: FlexibleTabataBlockTarget;
  logId?: string;
  startExerciseIndex?: number;
  prepSeconds: number;
  now?: number;
}): CreateFlexRunResult {
  const analysis = extractNextFlexibleTabataRun(opts.items, opts.startExerciseIndex);
  if (analysis.kind === 'COMPLETE') {
    return { kind: 'COMPLETE' };
  }
  if (analysis.kind === 'WAIT_REPS') {
    if (!analysis.nextTimeStep) return { kind: 'COMPLETE' };
    return {
      kind: 'WAIT_REPS',
      flex: {
        sourceKey: opts.sourceKey,
        blockTarget: opts.blockTarget,
        logId: opts.logId,
        steps: [],
        stepIndex: 0,
        phase: 'PAUSED_FOR_REPS',
        remainingMs: 0,
        endAt: null,
        prepSeconds: opts.prepSeconds,
        hasFollowingReps: true,
      },
    };
  }

  const now = opts.now ?? Date.now();
  const init: FlexibleTabataState = {
    sourceKey: opts.sourceKey,
    blockTarget: opts.blockTarget,
    logId: opts.logId,
    steps: analysis.steps,
    stepIndex: 0,
    phase: 'IDLE',
    remainingMs: 0,
    endAt: null,
    prepSeconds: opts.prepSeconds,
    hasFollowingReps: analysis.hasFollowingReps,
  };
  const first = nextFlexibleTabataStep(init);
  return {
    kind: 'TIME_RUN',
    playWorkStart: first.phase === 'WORK',
    flex: {
      ...init,
      phase: first.phase,
      stepIndex: first.stepIndex,
      remainingMs: first.durationMs,
      endAt: first.durationMs > 0 ? now + first.durationMs : null,
    },
  };
}

export function applyToggleFlexTabata(
  flex: FlexibleTabataState,
  now: number,
  muted: boolean,
  onWorkStart: (muted: boolean) => void = playWorkStartBell,
): FlexibleTabataState {
  if (flex.endAt !== null) {
    return {
      ...flex,
      remainingMs: getFlexTabataRemainingMs(flex, now),
      endAt: null,
    };
  }
  if (flex.phase === 'IDLE' || flex.phase === 'DONE') {
    const first = nextFlexibleTabataStep({ ...flex, phase: 'IDLE' });
    if (first.phase === 'WORK') onWorkStart(muted);
    return {
      ...flex,
      phase: first.phase,
      stepIndex: first.stepIndex,
      remainingMs: first.durationMs,
      endAt: first.durationMs > 0 ? now + first.durationMs : null,
    };
  }
  const rem = Math.max(1, flex.remainingMs);
  return {
    ...flex,
    remainingMs: rem,
    endAt: now + rem,
  };
}

export function applySkipFlexTabataPhase(
  flex: FlexibleTabataState,
  now: number,
  muted: boolean,
  audio: Pick<TimerAudioCallbacks, 'workStartBell' | 'workEndChime'> = DEFAULT_FLEX_AUDIO,
): FlexibleTabataState {
  if (flex.phase === 'IDLE' || flex.phase === 'DONE' || flex.phase === 'PAUSED_FOR_REPS') {
    return flex;
  }
  const step = nextFlexibleTabataStep(flex);
  const wasRunning = flex.endAt !== null;
  if (step.phase === 'DONE' || step.phase === 'PAUSED_FOR_REPS') {
    audio.workEndChime(muted);
  } else if (step.phase === 'WORK') {
    audio.workStartBell(muted);
  }
  return {
    ...flex,
    phase: step.phase,
    stepIndex: step.stepIndex,
    remainingMs: step.durationMs,
    endAt:
      step.phase !== 'DONE' && step.phase !== 'PAUSED_FOR_REPS' && wasRunning
        ? now + step.durationMs
        : null,
  };
}

export function applyStopEarlyFlexTabata(
  flex: FlexibleTabataState,
  now: number,
  muted: boolean,
  onWorkEnd: (muted: boolean) => void = playWorkEndChime,
): {
  nextFlex: FlexibleTabataState;
  failedStep: FlexibleTabataStep;
  elapsedSeconds: number;
  pausedForReps: boolean;
} | null {
  const res = stopEarlyFlexibleTabataState(flex, now);
  if (!res) return null;
  onWorkEnd(muted);
  return res;
}
