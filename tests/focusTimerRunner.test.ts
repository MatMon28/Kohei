import { describe, expect, it, vi } from 'vitest';
import {
  applyResetTabata,
  applySetTabataConfig,
  applySkipTabataPhase,
  applyToggleCountdown,
  applyToggleStopwatch,
  applyToggleTabata,
  createTimerCueTracker,
  needsSecondTimerClock,
  reconcileTimerAudioOnVisibility,
  stepTimerCuesAndReconcile,
  type TimerAudioCallbacks,
} from '../src/utils/focusTimerRunner';
import { createInitialTimerState } from '../src/utils/focusTimers';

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

describe('focusTimerRunner', () => {
  it('fires Countdown 3-2-1 warning beeps once per second and chimes on finish', () => {
    const audio = mockAudio();
    const cues = createTimerCueTracker();
    const base = createInitialTimerState();
    const tmr = {
      ...base,
      mode: 'COUNTDOWN' as const,
      cdDurationMs: 5000,
      cdRemainingMs: 5000,
      cdEndAt: 10_000,
    };

    // At 4.2s remaining -> no beep
    stepTimerCuesAndReconcile(tmr, cues, 5800, audio);
    expect(audio.beeps).toHaveLength(0);

    // At 2.9s remaining (sec = 3) -> beep once, repeated subsecond tick does not re-fire
    stepTimerCuesAndReconcile(tmr, cues, 7100, audio);
    stepTimerCuesAndReconcile(tmr, cues, 7300, audio);
    expect(audio.beeps).toHaveLength(1);

    // At 1.5s (sec = 2) and 0.4s (sec = 1)
    stepTimerCuesAndReconcile(tmr, cues, 8500, audio);
    stepTimerCuesAndReconcile(tmr, cues, 9600, audio);
    expect(audio.beeps).toHaveLength(3);
    expect(audio.bells).toHaveLength(0);

    // Finish at 10_000 -> uses workStartBell for timer end
    const res = stepTimerCuesAndReconcile(tmr, cues, 10_000, audio);
    expect(res.countdownFinished).toBe(true);
    expect(res.timer.cdEndAt).toBeNull();
    expect(audio.bells).toHaveLength(1);
    expect(audio.chimes).toHaveLength(0);
    expect(cues.cd).toBeNull();
  });

  it('deduplicates Tabata early-start bell across PREP/REST and WORK transition', () => {
    const audio = mockAudio();
    const cues = createTimerCueTracker();
    const tmr = applySetTabataConfig(createInitialTimerState(), {
      workSeconds: 20,
      restSeconds: 10,
      rounds: 2,
      prepSeconds: 6,
      earlyStartSeconds: 3,
    });
    const started = applyToggleTabata(tmr, 1000, audio.workStartBell);
    expect(started.tabataPhase).toBe('PREP');
    expect(started.tabataEndAt).toBe(7000);
    expect(audio.bells).toHaveLength(0);

    // L=3: beeps at sec = 5, 4 (rem = 4.9s, 3.5s)
    stepTimerCuesAndReconcile(started, cues, 2100, audio); // sec=5
    stepTimerCuesAndReconcile(started, cues, 2300, audio); // still sec=5 -> deduped
    stepTimerCuesAndReconcile(started, cues, 3500, audio); // sec=4
    expect(audio.beeps).toHaveLength(2);
    expect(audio.bells).toHaveLength(0);

    // At sec=3 (rem=2.5s), early-start bell fires once
    stepTimerCuesAndReconcile(started, cues, 4500, audio);
    stepTimerCuesAndReconcile(started, cues, 5200, audio);
    stepTimerCuesAndReconcile(started, cues, 6100, audio);
    expect(audio.bells).toHaveLength(1);

    // Transition PREP -> WORK at 7000: bell must NOT fire a second time
    const res = stepTimerCuesAndReconcile(started, cues, 7000, audio);
    expect(res.tabataPhaseChanged).toBe(true);
    expect(res.timer.tabataPhase).toBe('WORK');
    expect(audio.bells).toHaveLength(1);
  });

  it('fires workStartBell on transition when earlyStartSeconds is 0 and chimes on final DONE', () => {
    const audio = mockAudio();
    const cues = createTimerCueTracker();
    const cfg = { workSeconds: 10, restSeconds: 0, rounds: 1, prepSeconds: 3, earlyStartSeconds: 0 as const };
    const tmr = applyToggleTabata(applySetTabataConfig(createInitialTimerState(), cfg), 1000, audio.workStartBell);

    // Transition PREP -> WORK at 4000
    const workRes = stepTimerCuesAndReconcile(tmr, cues, 4000, audio);
    expect(workRes.timer.tabataPhase).toBe('WORK');
    expect(audio.bells).toHaveLength(1);

    // Transition WORK -> DONE at 14000
    const doneRes = stepTimerCuesAndReconcile(workRes.timer, cues, 14_000, audio);
    expect(doneRes.tabataFinished).toBe(true);
    expect(doneRes.timer.tabataPhase).toBe('DONE');
    expect(audio.chimes).toHaveLength(1);
  });

  it('reconcileTimerAudioOnVisibility avoids duplicate early-start bell and fires finish chime', () => {
    const audio = mockAudio();
    const cues = createTimerCueTracker();
    const tmr = applyToggleTabata(
      applySetTabataConfig(createInitialTimerState(), {
        workSeconds: 10,
        restSeconds: 5,
        rounds: 2,
        prepSeconds: 4,
        earlyStartSeconds: 3,
      }),
      1000,
      audio.workStartBell,
    );

    // Early-start bell already fired at sec=3
    stepTimerCuesAndReconcile(tmr, cues, 2500, audio);
    expect(audio.bells).toHaveLength(1);

    // Visibility returns just as PREP finishes -> bell should not fire again
    const visWork = reconcileTimerAudioOnVisibility(tmr, cues, 5000, audio);
    expect(visWork.timer.tabataPhase).toBe('WORK');
    expect(audio.bells).toHaveLength(1);

    // Visibility returns after WORK finishes -> chime fires
    const visDone = reconcileTimerAudioOnVisibility(visWork.timer, cues, 15_000, audio);
    expect(visDone.tabataWorkEnded).toBe(true);
    expect(audio.chimes).toHaveLength(1);
  });

  it('handles stopwatch, countdown, tabata updaters, and needsSecondTimerClock accurately', () => {
    const base = createInitialTimerState();
    expect(needsSecondTimerClock(base)).toBe(false);

    const swOn = applyToggleStopwatch(base, 1000);
    expect(swOn.swStartedAt).toBe(1000);
    expect(needsSecondTimerClock(swOn)).toBe(false);
    const swOff = applyToggleStopwatch(swOn, 2500);
    expect(swOff.swAccumMs).toBe(1500);
    expect(swOff.swStartedAt).toBeNull();

    const cdOn = applyToggleCountdown(base, 1000);
    expect(cdOn.cdEndAt).toBe(61_000);
    expect(needsSecondTimerClock(cdOn)).toBe(true);
    const cdOff = applyToggleCountdown(cdOn, 11_000);
    expect(cdOff.cdRemainingMs).toBe(50_000);
    expect(cdOff.cdEndAt).toBeNull();

    const tabCfg = applySetTabataConfig(base, {
      workSeconds: 20,
      restSeconds: 10,
      rounds: 1,
      prepSeconds: 0,
      earlyStartSeconds: 0,
    });
    const bellCalls: boolean[] = [];
    const tabOn = applyToggleTabata(tabCfg, 1000, (m) => bellCalls.push(m));
    expect(tabOn.tabataPhase).toBe('WORK');
    expect(bellCalls).toHaveLength(1);
    expect(needsSecondTimerClock(tabOn)).toBe(true);

    const chimeCalls: boolean[] = [];
    const tabSkipped = applySkipTabataPhase(tabOn, 5000, (m) => chimeCalls.push(m));
    expect(tabSkipped.tabataPhase).toBe('DONE');
    expect(chimeCalls).toHaveLength(1);

    const tabReset = applyResetTabata(tabSkipped);
    expect(tabReset.tabataPhase).toBe('IDLE');
    expect(tabReset.tabataEndAt).toBeNull();
  });

  it('supports 3s/5s/10s delayed start for Stopwatch and Countdown with 3-2-1 beeps, start bell, and cancel', () => {
    const audio = mockAudio();
    const cues = createTimerCueTracker();
    const base = { ...createInitialTimerState(), startDelaySeconds: 5 as const };

    // Stopwatch starts with 5s delay when at 0
    const swDelay = applyToggleStopwatch(base, 1000);
    expect(swDelay.swStartedAt).toBeNull();
    expect(swDelay.delayTarget).toBe('STOPWATCH');
    expect(swDelay.delayEndAt).toBe(6000);
    expect(needsSecondTimerClock(swDelay)).toBe(true);

    // At 4.2s remaining -> no beep yet
    stepTimerCuesAndReconcile(swDelay, cues, 1800, audio);
    expect(audio.beeps).toHaveLength(0);

    // At 3, 2, 1 seconds remaining -> 3 warning beeps
    stepTimerCuesAndReconcile(swDelay, cues, 3200, audio); // 2.8s -> sec 3
    stepTimerCuesAndReconcile(swDelay, cues, 4200, audio); // 1.8s -> sec 2
    stepTimerCuesAndReconcile(swDelay, cues, 5200, audio); // 0.8s -> sec 1
    expect(audio.beeps).toHaveLength(3);
    expect(audio.bells).toHaveLength(0);

    // Delay finishes at 6000 -> stopwatch anchored to 6000 and workStartBell plays
    const swStarted = stepTimerCuesAndReconcile(swDelay, cues, 6050, audio);
    expect(swStarted.delayFinished).toBe(true);
    expect(swStarted.timer.delayEndAt).toBeNull();
    expect(swStarted.timer.swStartedAt).toBe(6000);
    expect(audio.bells).toHaveLength(1);

    // Pausing and resuming mid-stopwatch skips delay
    const swPaused = applyToggleStopwatch(swStarted.timer, 8500);
    expect(swPaused.swAccumMs).toBe(2500);
    const swResumed = applyToggleStopwatch(swPaused, 9000);
    expect(swResumed.delayEndAt).toBeNull();
    expect(swResumed.swStartedAt).toBe(9000);

    // Toggling during delay cancels cleanly
    const swDelay2 = applyToggleStopwatch({ ...base, startDelaySeconds: 3 }, 10_000);
    expect(swDelay2.delayEndAt).toBe(13_000);
    const swCancelled = applyToggleStopwatch(swDelay2, 11_000);
    expect(swCancelled.delayEndAt).toBeNull();
    expect(swCancelled.swStartedAt).toBeNull();

    // Countdown with 10s delay transitions cleanly into countdown at exact delayEndAt
    const cdAudio = mockAudio();
    const cdCues = createTimerCueTracker();
    const cdBase = { ...createInitialTimerState(), mode: 'COUNTDOWN' as const, startDelaySeconds: 10 as const, cdDurationMs: 30_000, cdRemainingMs: 30_000 };
    const cdDelay = applyToggleCountdown(cdBase, 2000);
    expect(cdDelay.cdEndAt).toBeNull();
    expect(cdDelay.delayTarget).toBe('COUNTDOWN');
    expect(cdDelay.delayEndAt).toBe(12_000);

    const cdStarted = stepTimerCuesAndReconcile(cdDelay, cdCues, 12_000, cdAudio);
    expect(cdStarted.delayFinished).toBe(true);
    expect(cdStarted.timer.delayEndAt).toBeNull();
    expect(cdStarted.timer.cdEndAt).toBe(42_000);
    expect(cdAudio.bells).toHaveLength(1);
  });
});
