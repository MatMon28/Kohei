import { describe, expect, it, vi } from 'vitest';
import type { PrepExerciseItem } from '../src/types';
import { createTimerCueTracker, type TimerAudioCallbacks } from '../src/utils/focusTimerRunner';
import {
  applySkipFlexTabataPhase,
  applyStopEarlyFlexTabata,
  applyToggleFlexTabata,
  createFlexRunState,
  reconcileFlexTabataOnVisibility,
  stepFlexTabataCuesAndReconcile,
} from '../src/utils/focusFlexRunner';

function mockAudio(): TimerAudioCallbacks & {
  beeps: boolean[];
  bells: boolean[];
  chimes: boolean[];
} {
  const beeps: boolean[] = [];
  const bells: boolean[] = [];
  const chimes: boolean[] = [];
  return {
    beeps,
    bells,
    chimes,
    countdownBeep: vi.fn((muted: boolean) => beeps.push(muted)),
    workStartBell: vi.fn((muted: boolean) => bells.push(muted)),
    workEndChime: vi.fn((muted: boolean) => chimes.push(muted)),
  };
}

const TIME_ITEMS: PrepExerciseItem[] = [
  {
    id: 'ex-1',
    name: 'Hollow Hold',
    sets: [
      { holdSeconds: 20, restSeconds: 10 },
      { holdSeconds: 20, restSeconds: 0 },
    ],
  },
];

const REPS_FIRST_ITEMS: PrepExerciseItem[] = [
  {
    id: 'ex-reps',
    name: 'Pushups',
    sets: [{ reps: 10, restSeconds: 30 }],
  },
  ...TIME_ITEMS,
];

const DONE_ITEMS: PrepExerciseItem[] = [
  {
    id: 'ex-done',
    name: 'Plank',
    sets: [{ holdSeconds: 30, status: 'DONE' }],
  },
];

describe('focusFlexRunner', () => {
  it('createFlexRunState returns TIME_RUN, WAIT_REPS, or COMPLETE depending on items', () => {
    const complete = createFlexRunState({
      sourceKey: 'k1',
      items: DONE_ITEMS,
      prepSeconds: 5,
      now: 1000,
    });
    expect(complete).toEqual({ kind: 'COMPLETE' });

    const waitReps = createFlexRunState({
      sourceKey: 'k2',
      items: REPS_FIRST_ITEMS,
      prepSeconds: 5,
      now: 1000,
    });
    expect(waitReps.kind).toBe('WAIT_REPS');
    if (waitReps.kind === 'WAIT_REPS') {
      expect(waitReps.flex.phase).toBe('PAUSED_FOR_REPS');
      expect(waitReps.flex.hasFollowingReps).toBe(true);
    }

    const timeRun = createFlexRunState({
      sourceKey: 'k3',
      items: TIME_ITEMS,
      prepSeconds: 5,
      now: 1000,
    });
    expect(timeRun.kind).toBe('TIME_RUN');
    if (timeRun.kind === 'TIME_RUN') {
      expect(timeRun.flex.phase).toBe('PREP');
      expect(timeRun.flex.endAt).toBe(6000);
      expect(timeRun.playWorkStart).toBe(false);
    }
  });

  it('stepFlexTabataCuesAndReconcile deduplicates 3-2-1 beeps and fires bell/chime on phase transitions', () => {
    const audio = mockAudio();
    const cues = createTimerCueTracker();
    const run = createFlexRunState({
      sourceKey: 'k1',
      items: TIME_ITEMS,
      prepSeconds: 5,
      now: 1000,
    });
    if (run.kind !== 'TIME_RUN') throw new Error('Expected TIME_RUN');

    let flex = run.flex;
    // At 4.2s remaining -> no beep
    stepFlexTabataCuesAndReconcile({ flexTabata: flex, muted: false }, cues, 1800, audio);
    expect(audio.beeps).toHaveLength(0);

    // At 2.8s remaining (sec = 3) -> beep once even across multiple ticks
    stepFlexTabataCuesAndReconcile({ flexTabata: flex, muted: false }, cues, 3200, audio);
    stepFlexTabataCuesAndReconcile({ flexTabata: flex, muted: false }, cues, 3500, audio);
    expect(audio.beeps).toHaveLength(1);

    // Sec 2 and Sec 1
    stepFlexTabataCuesAndReconcile({ flexTabata: flex, muted: false }, cues, 4500, audio);
    stepFlexTabataCuesAndReconcile({ flexTabata: flex, muted: false }, cues, 5500, audio);
    expect(audio.beeps).toHaveLength(3);

    // PREP -> WORK at 6000
    const toWork = stepFlexTabataCuesAndReconcile({ flexTabata: flex, muted: false }, cues, 6000, audio);
    expect(toWork?.enteredWork).toBe(true);
    expect(audio.bells).toHaveLength(1);
    flex = toWork!.flex;

    // WORK -> REST at 26000
    const toRest = stepFlexTabataCuesAndReconcile({ flexTabata: flex, muted: false }, cues, 26_000, audio);
    expect(toRest?.workEnded).toBe(true);
    expect(toRest?.completedWorkSteps).toHaveLength(1);
    expect(audio.chimes).toHaveLength(1);
  });

  it('reconcileFlexTabataOnVisibility reconciles elapsed time and plays transition chime', () => {
    const audio = mockAudio();
    const cues = createTimerCueTracker();
    const run = createFlexRunState({
      sourceKey: 'k1',
      items: TIME_ITEMS,
      prepSeconds: 0,
      now: 1000,
    });
    if (run.kind !== 'TIME_RUN') throw new Error('Expected TIME_RUN');
    expect(run.playWorkStart).toBe(true);
    expect(run.flex.phase).toBe('WORK');

    const visRes = reconcileFlexTabataOnVisibility({ flexTabata: run.flex, muted: true }, cues, 21_000, audio);
    expect(visRes?.workEnded).toBe(true);
    expect(audio.chimes).toEqual([true]);
  });

  it('handles toggle, skip phase, and stop early transitions', () => {
    const audio = mockAudio();
    const run = createFlexRunState({
      sourceKey: 'k1',
      items: TIME_ITEMS,
      prepSeconds: 5,
      now: 1000,
    });
    if (run.kind !== 'TIME_RUN') throw new Error('Expected TIME_RUN');

    // Pause during PREP at 2500 -> 3500ms remaining
    const paused = applyToggleFlexTabata(run.flex, 2500, false, audio.workStartBell);
    expect(paused.endAt).toBeNull();
    expect(paused.remainingMs).toBe(3500);

    // Resume at 4000 -> endAt 7500
    const resumed = applyToggleFlexTabata(paused, 4000, false, audio.workStartBell);
    expect(resumed.endAt).toBe(7500);

    // Skip PREP -> WORK
    const skippedToWork = applySkipFlexTabataPhase(resumed, 4500, false, audio);
    expect(skippedToWork.phase).toBe('WORK');
    expect(skippedToWork.endAt).toBe(24_500);
    expect(audio.bells).toHaveLength(1);

    // Stop early during WORK at 9500 (5s elapsed)
    const stopped = applyStopEarlyFlexTabata(skippedToWork, 9500, false, audio.workEndChime);
    expect(stopped).not.toBeNull();
    expect(stopped?.elapsedSeconds).toBe(5);
    expect(stopped?.failedStep.exerciseIndex).toBe(0);
    expect(stopped?.failedStep.setIndex).toBe(0);
    expect(audio.chimes).toHaveLength(1);
  });
});
