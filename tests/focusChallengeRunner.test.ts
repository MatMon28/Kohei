import { describe, expect, it } from 'vitest';
import { createInitialChallengeSession } from '../src/utils/focusChallenge';
import type { FocusCounterState } from '../src/storage/focusSession';
import {
  applyAddCounterEntry,
  applyEditChallengeTimedSlot,
  applyEndChallenge,
  applyIncrementCounter,
  applyInsertCounterEntry,
  applyLogChallengeValue,
  applyRematchChallenge,
  applyRemoveCounterEntry,
  applyResetChallengeTimedClock,
  applySelectChallengeParticipant,
  applySetChallengeResultsMeta,
  applyStartChallenge,
  applyStepChallengeTimedCursor,
  applyToggleChallengeTimed,
  applyUndoLastChallengeAttempt,
  buildChallengeLogRecord,
  buildCounterLogRecord,
  sumCounterEntries,
} from '../src/utils/focusChallengeRunner';

function makeSession(overrides?: Partial<ReturnType<typeof createInitialChallengeSession>['setup']>) {
  const base = createInitialChallengeSession(undefined, 'Alex');
  return createInitialChallengeSession({
    ...base.setup,
    participants: [
      { id: 'p1', name: 'Alex' },
      { id: 'p2', name: 'Sam' },
    ],
    ...overrides,
  });
}

describe('focusChallengeRunner', () => {
  it('starts a challenge, normalizes names, and respects maxParticipants cap', () => {
    const base = makeSession({
      participants: [
        { id: 'p1', name: '  Alex ' },
        { id: '', name: '' },
        { id: 'p3', name: 'Sam' },
      ],
    });
    let seq = 0;
    const { nextChallenge, normalizedSetup } = applyStartChallenge(base, {
      defaultAthleteName: (idx) => `Athlete ${idx + 1}`,
      maxParticipants: 2,
      createId: () => `gen-${++seq}`,
    });

    expect(nextChallenge.step).toBe('LIVE');
    expect(normalizedSetup.participants).toEqual([
      { id: 'p1', name: 'Alex' },
      { id: 'gen-1', name: 'Athlete 2' },
    ]);
    expect(nextChallenge.attemptsByParticipant).toEqual({
      p1: [],
      'gen-1': [],
    });
  });

  it('auto-finishes FIXED_ATTEMPTS in TURN_BASED order and guards cap', () => {
    let ch = applyStartChallenge(
      makeSession({ mode: 'FIXED_ATTEMPTS', fixedAttemptsCount: 2, orderMode: 'TURN_BASED' }),
      { defaultAthleteName: (i) => `A${i + 1}`, createId: () => 'id' },
    ).nextChallenge;

    expect(ch.activeParticipantIndex).toBe(0);
    ch = applyLogChallengeValue(ch, 5);
    expect(ch.activeParticipantIndex).toBe(1);
    ch = applyLogChallengeValue(ch, 7);
    expect(ch.activeParticipantIndex).toBe(0);
    ch = applyLogChallengeValue(ch, 6);
    expect(ch.activeParticipantIndex).toBe(1);
    expect(ch.step).toBe('LIVE');
    ch = applyLogChallengeValue(ch, 8);
    expect(ch.step).toBe('RESULTS');
    expect(ch.attemptsByParticipant).toEqual({ p1: [5, 6], p2: [7, 8] });

    // No-op when not LIVE or non-finite
    expect(applyLogChallengeValue(ch, 10)).toBe(ch);
    expect(applyLogChallengeValue(ch, Number.NaN)).toBe(ch);
  });

  it('auto-finishes TARGET_NUMBER when target is reached and supports FREE order + undo', () => {
    let ch = applyStartChallenge(
      makeSession({ mode: 'TARGET_NUMBER', targetNumber: 15, orderMode: 'FREE' }),
      { defaultAthleteName: (i) => `A${i + 1}`, createId: () => 'id' },
    ).nextChallenge;

    ch = applySelectChallengeParticipant(ch, 1);
    expect(ch.activeParticipantIndex).toBe(1);
    ch = applyLogChallengeValue(ch, 8);
    expect(ch.activeParticipantIndex).toBe(1);
    expect(ch.step).toBe('LIVE');

    ch = applyUndoLastChallengeAttempt(ch);
    expect(ch.attemptsByParticipant.p2).toEqual([]);
    expect(ch.activeParticipantIndex).toBe(1);

    ch = applyLogChallengeValue(ch, 10);
    ch = applyLogChallengeValue(ch, 5);
    expect(ch.step).toBe('RESULTS');
  });

  it('undoes previous participant attempt in TURN_BASED mode', () => {
    let ch = applyStartChallenge(
      makeSession({ mode: 'FIXED_ATTEMPTS', fixedAttemptsCount: 3, orderMode: 'TURN_BASED' }),
      { defaultAthleteName: (i) => `A${i + 1}`, createId: () => 'id' },
    ).nextChallenge;

    ch = applyLogChallengeValue(ch, 9);
    expect(ch.activeParticipantIndex).toBe(1);
    ch = applyUndoLastChallengeAttempt(ch);
    expect(ch.attemptsByParticipant.p1).toEqual([]);
    expect(ch.activeParticipantIndex).toBe(0);
  });

  it('supports unified TIMED mode: 0.01s precision, multi-attempt, cursor navigation, re-record, manual edit, and stays LIVE until applyEndChallenge', () => {
    let ch = applyStartChallenge(
      makeSession({ mode: 'TIMED', rankingRule: 'FASTEST_TIME', orderMode: 'TURN_BASED' }),
      { defaultAthleteName: (i) => `A${i + 1}`, createId: () => 'id' },
    ).nextChallenge;

    // Attempt 1 for p1: 1234ms -> 1.23s
    ch = applyToggleChallengeTimed(ch, 1000);
    expect(ch.timedStartedAt).toBe(1000);
    // Guard: cannot select participant or step cursor while running
    expect(applySelectChallengeParticipant(ch, 1)).toBe(ch);
    expect(applyStepChallengeTimedCursor(ch, -1)).toBe(ch);

    ch = applyToggleChallengeTimed(ch, 2234);
    expect(ch.step).toBe('LIVE');
    expect(ch.timedStartedAt).toBeNull();
    expect(ch.attemptsByParticipant.p1).toEqual([1.23]);
    expect(ch.timedEntries).toEqual([{ participantId: 'p1', attemptIndex: 0 }]);
    expect(ch.timedCursor).toBe(1);
    expect(ch.activeParticipantIndex).toBe(1);

    // Attempt 2 for p2: 2567ms -> 2.57s
    ch = applyToggleChallengeTimed(ch, 5000);
    ch = applyToggleChallengeTimed(ch, 7567);
    expect(ch.step).toBe('LIVE');
    expect(ch.attemptsByParticipant.p2).toEqual([2.57]);
    expect(ch.timedEntries).toHaveLength(2);
    expect(ch.timedCursor).toBe(2);
    expect(ch.activeParticipantIndex).toBe(0);

    // Multi-attempt for p1 via manual edit at live slot
    ch = applyEditChallengeTimedSlot(ch, 1.116);
    expect(ch.attemptsByParticipant.p1).toEqual([1.23, 1.12]);
    expect(ch.timedEntries).toHaveLength(3);
    expect(ch.timedCursor).toBe(3);

    // Step cursor back to slot 0 and re-record it with stopwatch
    ch = applyStepChallengeTimedCursor(ch, -1);
    ch = applyStepChallengeTimedCursor(ch, -1);
    ch = applyStepChallengeTimedCursor(ch, -1);
    expect(ch.timedCursor).toBe(0);
    ch = applyToggleChallengeTimed(ch, 10_000);
    ch = applyToggleChallengeTimed(ch, 10_986);
    expect(ch.attemptsByParticipant.p1).toEqual([0.99, 1.12]);
    expect(ch.timedEntries).toHaveLength(3);

    // Manual edit on past slot 1 (p2 attempt 0)
    ch = applyStepChallengeTimedCursor(ch, 1);
    expect(ch.timedCursor).toBe(1);
    ch = applyEditChallengeTimedSlot(ch, 2.054);
    expect(ch.attemptsByParticipant.p2).toEqual([2.05]);

    // Selecting a participant jumps back to live slot
    ch = applySelectChallengeParticipant(ch, 1);
    expect(ch.timedCursor).toBe(3);
    expect(ch.activeParticipantIndex).toBe(1);

    // Undo in TIMED mode pops last timed entry
    ch = applyUndoLastChallengeAttempt(ch);
    expect(ch.attemptsByParticipant.p1).toEqual([0.99]);
    expect(ch.timedEntries).toHaveLength(2);
    expect(ch.timedCursor).toBe(2);

    // Reset clock clears running state
    ch = applyToggleChallengeTimed(ch, 20_000);
    ch = applyResetChallengeTimedClock(ch);
    expect(ch.timedStartedAt).toBeNull();
    expect(ch.timedAccumMs).toBe(0);

    // Explicit end moves to RESULTS
    ch = applyEndChallenge(ch);
    expect(ch.step).toBe('RESULTS');

    ch = applySetChallengeResultsMeta(ch, { title: '  Floor Sprint ', note: ' Good pace ' });
    const log = buildChallengeLogRecord(ch, {
      id: 'log-1',
      date: '2026-12-05',
      loggedAt: '2026-12-05T10:00:00.000Z',
      defaultTitle: 'Challenge',
    });
    expect(log.title).toBe('Floor Sprint');
    expect(log.note).toBe('Good pace');
    expect(log.results[0].participantId).toBe('p1');

    const rematch = applyRematchChallenge(ch);
    expect(rematch.step).toBe('LIVE');
    expect(rematch.attemptsByParticipant).toEqual({ p1: [], p2: [] });
    expect(rematch.timedEntries).toEqual([]);
    expect(rematch.savedLogId).toBeNull();
  });

  it('handles counter increment and log record building', () => {
    let counter = { count: 0, note: '  sets ' };
    counter = applyIncrementCounter(counter, 3);
    counter = applyIncrementCounter(counter, -5);
    expect(counter.count).toBe(0);
    counter = applyIncrementCounter(counter, 4);
    const log = buildCounterLogRecord(counter, {
      id: 'c-1',
      date: '2026-12-05',
      loggedAt: '2026-12-05T10:00:00.000Z',
    });
    expect(log).toEqual({
      id: 'c-1',
      date: '2026-12-05',
      loggedAt: '2026-12-05T10:00:00.000Z',
      count: 4,
      note: 'sets',
    });
  });

  it('handles SUM counter entries, validation, position-preserving undo insertion, and float-safe totals', () => {
    let sumCounter: FocusCounterState = { mode: 'SUM', count: 0, entries: [], note: '  reps ' };
    // Reject non-positive & non-finite values
    sumCounter = applyAddCounterEntry(sumCounter, 0, 'bad-0');
    sumCounter = applyAddCounterEntry(sumCounter, -3, 'bad-neg');
    sumCounter = applyAddCounterEntry(sumCounter, Number.NaN, 'bad-nan');
    expect(sumCounter.entries).toEqual([]);

    sumCounter = applyAddCounterEntry(sumCounter, 0.1, 'e1');
    sumCounter = applyAddCounterEntry(sumCounter, 0.2, 'e2');
    sumCounter = applyAddCounterEntry(sumCounter, 12.5, 'e3');
    expect(sumCounter.entries.map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(sumCounter.entries).toHaveLength(3);
    expect(sumCounter.entries[0].value).toBe(0.1);
    expect(sumCounter.entries[1].value).toBe(0.2);
    expect(sumCounter.entries[2].value).toBe(12.5);
    expect(sumCounter.mode).toBe('SUM');
    expect(sumCounterEntries(sumCounter.entries)).toBe(12.8);

    // Remove middle entry and re-insert at original index (plus dedup guard)
    const removed = applyRemoveCounterEntry(sumCounter, 'e2');
    expect(removed.entries.map((e) => e.id)).toEqual(['e1', 'e3']);
    const restored = applyInsertCounterEntry(removed, { id: 'e2', value: 0.2 }, 1);
    expect(restored.entries.map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(applyInsertCounterEntry(restored, { id: 'e2', value: 0.2 }, 0).entries).toHaveLength(3);

    const log = buildCounterLogRecord(restored, {
      id: 'sum-1',
      date: '2026-12-05',
      loggedAt: '2026-12-05T10:30:00.000Z',
    });
    expect(log).toEqual({
      id: 'sum-1',
      date: '2026-12-05',
      loggedAt: '2026-12-05T10:30:00.000Z',
      count: 12.8,
      mode: 'SUM',
      entries: [0.1, 0.2, 12.5],
      note: 'reps',
    });
  });
});
