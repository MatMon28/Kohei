import { describe, expect, it } from 'vitest';
import { DEFAULT_FOCUS_WIDGETS, emptyState, normalizeFocusModeSettings, normalizeSettings } from '../src/context/appStorage';
import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
import {
  disableFocusDnd,
  enableFocusDnd,
  hasFocusDndAccess,
  startFocusPinning,
  stopFocusPinning,
} from '../src/utils/focusNative';
import {
  advanceTurnIndex,
  createDefaultChallengeSetup,
  defaultRankingRuleForMode,
  evaluateChallengeStandings,
  shouldAutoFinishChallenge,
} from '../src/utils/focusChallenge';
import {
  computeFlexStopEarlySeconds,
  createInitialTimerState,
  DEFAULT_TABATA_CONFIG,
  formatPresetSeconds,
  getCountdownRemainingMs,
  getStopwatchElapsedMs,
  nextFlexibleTabataStep,
  nextTabataStep,
  reconcileFlexibleTabata,
  reconcileTimers,
  stopEarlyFlexibleTabataState,
  type FlexibleTabataState,
} from '../src/utils/focusTimers';

describe('Focus timers & Tabata phase engine', () => {
  it('computes zero-drift stopwatch elapsed time from Date.now() anchor', () => {
    const base = createInitialTimerState();
    const running = { ...base, swAccumMs: 1200, swStartedAt: 10_000 };
    expect(getStopwatchElapsedMs(running, 12_500)).toBe(3700);
    expect(getStopwatchElapsedMs({ ...base, swAccumMs: 3700, swStartedAt: null }, 50_000)).toBe(3700);
  });

  it('auto-resets countdown to exact preset duration upon completion', () => {
    const base = createInitialTimerState();
    const running = { ...base, mode: 'COUNTDOWN' as const, cdDurationMs: 45_000, cdRemainingMs: 45_000, cdEndAt: 55_000 };
    expect(getCountdownRemainingMs(running, 30_000)).toBe(25_000);
    const res = reconcileTimers(running, 56_000);
    expect(res.countdownFinished).toBe(true);
    expect(res.timer.cdEndAt).toBeNull();
    expect(res.timer.cdRemainingMs).toBe(45_000);
  });

  it('defaults Tabata prep to 10s with no between-rounds rest and transitions PREP -> WORK -> REST -> next round -> DONE', () => {
    expect(DEFAULT_TABATA_CONFIG.prepSeconds).toBe(10);
    const cfg = { workSeconds: 20, restSeconds: 10, rounds: 2, prepSeconds: 10 };

    const s1 = nextTabataStep('IDLE', 1, cfg);
    expect(s1).toEqual({ phase: 'PREP', round: 1, durationMs: 10_000 });

    const s2 = nextTabataStep(s1.phase, s1.round, cfg);
    expect(s2).toEqual({ phase: 'WORK', round: 1, durationMs: 20_000 });

    const s3 = nextTabataStep(s2.phase, s2.round, cfg);
    expect(s3).toEqual({ phase: 'REST', round: 1, durationMs: 10_000 });

    const s4 = nextTabataStep(s3.phase, s3.round, cfg);
    expect(s4).toEqual({ phase: 'WORK', round: 2, durationMs: 20_000 });

    const s5 = nextTabataStep(s4.phase, s4.round, cfg);
    expect(s5).toEqual({ phase: 'DONE', round: 2, durationMs: 0 });
  });

  it('reconciles Tabata accurately across sleep/background gaps', () => {
    const cfg = { workSeconds: 20, restSeconds: 10, rounds: 2, prepSeconds: 5 };
    const timer = {
      ...createInitialTimerState(),
      mode: 'TABATA' as const,
      tabataConfig: cfg,
      tabataPhase: 'PREP' as const,
      tabataRound: 1,
      tabataRemainingMs: 5_000,
      // PREP ends at t=5000, WORK1 ends at t=25000, REST1 ends at t=35000, WORK2 ends at t=55000
      tabataEndAt: 5_000,
    };

    // Wake up 22 seconds later (17s into WORK 1? No: 5s PREP + 17s = 22s -> 3s left in WORK 1!)
    const midWork = reconcileTimers(timer, 22_000);
    expect(midWork.tabataPhaseChanged).toBe(true);
    expect(midWork.tabataFinished).toBe(false);
    expect(midWork.timer.tabataPhase).toBe('WORK');
    expect(midWork.timer.tabataRound).toBe(1);
    expect(midWork.timer.tabataRemainingMs).toBe(3_000);

    // Wake up after full workout finishes
    const done = reconcileTimers(timer, 60_000);
    expect(done.tabataFinished).toBe(true);
    expect(done.timer.tabataPhase).toBe('DONE');
    expect(done.timer.tabataEndAt).toBeNull();
  });

  it('formats preset labels cleanly', () => {
    expect(formatPresetSeconds(30)).toBe('30s');
    expect(formatPresetSeconds(60)).toBe('1m');
    expect(formatPresetSeconds(90)).toBe('1m 30s');
    expect(formatPresetSeconds(120)).toBe('2m');
  });
});

describe('Focus Challenge ranking & flow', () => {
  const participants = [
    { id: 'a', name: 'Alice' },
    { id: 'b', name: 'Bob' },
    { id: 'c', name: 'Cara' },
  ];

  it('never crowns leaders before any attempt is logged and preserves setup order', () => {
    const res = evaluateChallengeStandings(participants, { a: [], b: [], c: [] }, 'HIGHEST_TOTAL', 'FIXED_ATTEMPTS');
    expect(res.leaderIds.size).toBe(0);
    expect(res.inSetupOrder.map((r) => r.participantId)).toEqual(['a', 'b', 'c']);
  });

  it('handles ties for 1st place and all 7 ranking rules accurately', () => {
    const attempts = {
      a: [10, 5],  // sum 15, max 10, min 5
      b: [7, 8],   // sum 15, max 8, min 7
      c: [12],     // sum 12, max 12, min 12
    };

    const highestTotal = evaluateChallengeStandings(participants, attempts, 'HIGHEST_TOTAL', 'FIXED_ATTEMPTS');
    expect(highestTotal.leaderIds).toEqual(new Set(['a', 'b']));
    expect(highestTotal.ranked.map((r) => [r.participantId, r.rank])).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 3],
    ]);
    // Setup order preserved in live scoreboard view
    expect(highestTotal.inSetupOrder.map((r) => r.participantId)).toEqual(['a', 'b', 'c']);

    const lowestTotal = evaluateChallengeStandings(participants, attempts, 'LOWEST_TOTAL', 'FIXED_ATTEMPTS');
    expect(lowestTotal.leaderIds).toEqual(new Set(['c']));

    const bestSingle = evaluateChallengeStandings(participants, attempts, 'BEST_SINGLE', 'FIXED_ATTEMPTS');
    expect(bestSingle.leaderIds).toEqual(new Set(['c']));

    const lowestSingle = evaluateChallengeStandings(participants, attempts, 'LOWEST_SINGLE', 'FIXED_ATTEMPTS');
    expect(lowestSingle.leaderIds).toEqual(new Set(['a']));

    const fastest = evaluateChallengeStandings(participants, { a: [4.5, 4.1], b: [4.1], c: [5.0] }, 'FASTEST_TIME', 'TIMED');
    expect(fastest.leaderIds).toEqual(new Set(['a', 'b']));

    const longest = evaluateChallengeStandings(participants, { a: [12.5], b: [18.2], c: [15.0] }, 'LONGEST_TIME', 'TIMED');
    expect(longest.leaderIds).toEqual(new Set(['b']));

    const fewestTarget = evaluateChallengeStandings(
      participants,
      { a: [20, 20, 15], b: [30, 25], c: [40] },
      'FEWEST_ATTEMPTS',
      'TARGET_NUMBER',
      50,
    );
    expect(fewestTarget.leaderIds).toEqual(new Set(['b']));
  });

  it('auto-defaults ranking rules and evaluates turn advancement & auto-finish', () => {
    expect(defaultRankingRuleForMode('FIXED_ATTEMPTS')).toBe('HIGHEST_TOTAL');
    expect(defaultRankingRuleForMode('TARGET_NUMBER')).toBe('FEWEST_ATTEMPTS');
    expect(defaultRankingRuleForMode('TIMED')).toBe('FASTEST_TIME');

    const setup = { ...createDefaultChallengeSetup('Alice'), participants, mode: 'FIXED_ATTEMPTS' as const, fixedAttemptsCount: 2 };
    expect(shouldAutoFinishChallenge(setup, { a: [1, 2], b: [3], c: [4, 5] })).toBe(false);
    expect(shouldAutoFinishChallenge(setup, { a: [1, 2], b: [3, 4], c: [5, 6] })).toBe(true);

    // Turn skips athlete who already finished fixed attempts
    const nextIdx = advanceTurnIndex(0, participants, 'TURN_BASED', 'FIXED_ATTEMPTS', { a: [1, 2], b: [3, 4], c: [5] }, 2);
    expect(nextIdx).toBe(2);
  });
});

describe('Focus migrations & settings normalization', () => {
  it('migrates v6 state to v7 with empty focusCounterLogs and focusChallengeLogs', () => {
    const legacy = emptyState();
    delete (legacy as unknown as Record<string, unknown>).focusCounterLogs;
    delete (legacy as unknown as Record<string, unknown>).focusChallengeLogs;
    const upgraded = migrate(legacy, 6);
    expect(upgraded.schemaVersion).toBe(SCHEMA_VERSION);
    expect(upgraded.focusCounterLogs).toEqual([]);
    expect(upgraded.focusChallengeLogs).toEqual([]);
  });

  it('normalizes countdown presets: defaults [30, 60, 120, 300] when missing, preserves [] when deleted', () => {
    const withMissing = normalizeSettings({}, 'MAG');
    expect(withMissing.focusTimerPresets).toEqual([30, 60, 120, 300]);

    const withEmpty = normalizeSettings({ focusTimerPresets: [] }, 'MAG');
    expect(withEmpty.focusTimerPresets).toEqual([]);

    const withCustom = normalizeSettings({ focusTimerPresets: [45, 90] }, 'MAG');
    expect(withCustom.focusTimerPresets).toEqual([45, 90]);
  });

  it('normalizes focusMode settings with defaults, deduplication, and empty widget list support', () => {
    const defaults = normalizeSettings({}, 'MAG').focusMode;
    expect(defaults).toEqual({
      enabledWidgets: DEFAULT_FOCUS_WIDGETS,
      hideDockInFull: true,
      androidPinScreen: false,
      androidDnd: false,
    });

    const empty = normalizeFocusModeSettings({ enabledWidgets: [], hideDockInFull: false, androidPinScreen: true, androidDnd: true });
    expect(empty).toEqual({
      enabledWidgets: [],
      hideDockInFull: false,
      androidPinScreen: true,
      androidDnd: true,
    });

    const deduped = normalizeFocusModeSettings({
      enabledWidgets: ['timer', 'timer', 'invalid' as never, 'challenge'],
    });
    expect(deduped.enabledWidgets).toEqual(['timer', 'challenge']);
  });

  it('treats focusNative helpers as safe no-ops on web/PWA', async () => {
    expect(await startFocusPinning()).toEqual({ pinned: false });
    expect(await stopFocusPinning()).toEqual({ pinned: false });
    expect(await hasFocusDndAccess()).toEqual({ granted: false });
    expect(await enableFocusDnd()).toEqual({ enabled: false });
    expect(await disableFocusDnd()).toEqual({ restored: false });
  });
});

describe('Flexible Tabata runner & Smart Stop-Early', () => {
  it('advances across variable work/rest durations and pauses for following rep sets', () => {
    const base: FlexibleTabataState = {
      sourceKey: 'block:2026-12-05:s1:b1',
      steps: [
        { exerciseIndex: 0, setIndex: 0, exerciseName: 'Hollow', workSeconds: 30, restSeconds: 15 },
        { exerciseIndex: 0, setIndex: 1, exerciseName: 'Hollow', workSeconds: 45, restSeconds: 20 },
      ],
      stepIndex: 0,
      phase: 'IDLE',
      remainingMs: 0,
      endAt: null,
      prepSeconds: 5,
      hasFollowingReps: true,
    };

    const s1 = nextFlexibleTabataStep(base);
    expect(s1).toEqual({ phase: 'PREP', stepIndex: 0, durationMs: 5_000 });

    const running: FlexibleTabataState = { ...base, phase: 'PREP', stepIndex: 0, remainingMs: 5_000, endAt: 5_000 };
    // At t = 5s(PREP) + 30s(WORK1) + 15s(REST1) + 10s = 60_000: inside WORK2 (35s left), WORK1 completed!
    const midWork2 = reconcileFlexibleTabata(running, 60_000);
    expect(midWork2.changed).toBe(true);
    expect(midWork2.completedWorkSteps).toHaveLength(1);
    expect(midWork2.completedWorkSteps[0].setIndex).toBe(0);
    expect(midWork2.flex.phase).toBe('WORK');
    expect(midWork2.flex.stepIndex).toBe(1);
    expect(midWork2.flex.remainingMs).toBe(35_000);

    // After WORK2 (35s more -> 95s) + REST2 (20s -> 115s): transitions to PAUSED_FOR_REPS
    const paused = reconcileFlexibleTabata(midWork2.flex, 120_000);
    expect(paused.pausedForReps).toBe(true);
    expect(paused.completedWorkSteps).toHaveLength(1);
    expect(paused.completedWorkSteps[0].setIndex).toBe(1);
    expect(paused.flex.phase).toBe('PAUSED_FOR_REPS');
    expect(paused.flex.endAt).toBeNull();
  });

  it('computes Smart Stop-Early elapsed seconds and transitions directly into rest', () => {
    // 30s hold stopped with 7.8s left -> readout shows 00:08, elapsed = 22s
    expect(computeFlexStopEarlySeconds(30, 7_800)).toBe(22);
    expect(computeFlexStopEarlySeconds(30, 30_000)).toBe(0);
    expect(computeFlexStopEarlySeconds(30, 100)).toBe(29);

    const workFlex: FlexibleTabataState = {
      sourceKey: 'modal:1',
      steps: [
        { exerciseIndex: 0, setIndex: 0, exerciseName: 'L-sit', workSeconds: 30, restSeconds: 25 },
      ],
      stepIndex: 0,
      phase: 'WORK',
      remainingMs: 30_000,
      endAt: 107_800,
      prepSeconds: 10,
      hasFollowingReps: false,
    };

    const res = stopEarlyFlexibleTabataState(workFlex, 100_000);
    expect(res).not.toBeNull();
    expect(res!.elapsedSeconds).toBe(22);
    expect(res!.failedStep.exerciseName).toBe('L-sit');
    expect(res!.nextFlex.phase).toBe('REST');
    expect(res!.nextFlex.remainingMs).toBe(25_000);
    expect(res!.nextFlex.endAt).toBe(125_000);
  });
});
