import type { FocusChallengeLog, FocusChallengeSetup, FocusCounterLog, FocusCounterMode } from '../types';
import type { FocusCounterEntry, FocusCounterState } from '../storage/focusSession';
import {
  advanceTurnIndex,
  createInitialChallengeSession,
  defaultRankingRuleForMode,
  evaluateChallengeStandings,
  getChallengeTimedElapsedMs,
  shouldAutoFinishChallenge,
  type FocusChallengeSessionState,
} from './focusChallenge';

export interface StartChallengeOptions {
  defaultAthleteName: (idx: number) => string;
  fallbackName?: string;
  maxParticipants?: number;
  createId: () => string;
}

export function applyStartChallenge(
  ch: FocusChallengeSessionState,
  opts: StartChallengeOptions,
): { nextChallenge: FocusChallengeSessionState; normalizedSetup: FocusChallengeSetup } {
  const mapped = ch.setup.participants
    .map((p, idx) => ({
      id: p.id || opts.createId(),
      name: p.name.trim() || opts.defaultAthleteName(idx),
    }))
    .filter((p) => p.name.length > 0);
  const sliced =
    typeof opts.maxParticipants === 'number' && opts.maxParticipants > 0
      ? mapped.slice(0, opts.maxParticipants)
      : mapped;
  const participants = sliced.length
    ? sliced
    : createInitialChallengeSession(undefined, opts.fallbackName).setup.participants.map((p, idx) => ({
        id: p.id || opts.createId(),
        name: idx === 0 && opts.fallbackName?.trim() ? opts.fallbackName.trim() : opts.defaultAthleteName(idx),
      }));

  const normalizedSetup: FocusChallengeSetup = {
    ...ch.setup,
    participants,
    rankingRule: ch.setup.rankingRule ?? defaultRankingRuleForMode(ch.setup.mode),
  };

  const attemptsByParticipant: Record<string, number[]> = {};
  for (const p of normalizedSetup.participants) attemptsByParticipant[p.id] = [];

  return {
    normalizedSetup,
    nextChallenge: {
      ...ch,
      step: 'LIVE',
      setup: normalizedSetup,
      attemptsByParticipant,
      activeParticipantIndex: 0,
      timedEntries: [],
      timedCursor: 0,
      timedAccumMs: 0,
      timedStartedAt: null,
      resultsTitle: '',
      resultsNote: '',
      savedLogId: null,
    },
  };
}

export function applySelectChallengeParticipant(
  ch: FocusChallengeSessionState,
  index: number,
): FocusChallengeSessionState {
  if (ch.timedStartedAt !== null || !ch.setup.participants.length) return ch;
  return {
    ...ch,
    activeParticipantIndex: Math.max(0, Math.min(ch.setup.participants.length - 1, index)),
    timedCursor: ch.timedEntries.length,
    timedAccumMs: 0,
    timedStartedAt: null,
  };
}

export function applyLogChallengeValue(
  ch: FocusChallengeSessionState,
  value: number,
): FocusChallengeSessionState {
  if (!Number.isFinite(value) || ch.step !== 'LIVE' || !ch.setup.participants.length) return ch;
  const idx = Math.max(0, Math.min(ch.setup.participants.length - 1, ch.activeParticipantIndex));
  const participant = ch.setup.participants[idx];
  const existing = ch.attemptsByParticipant[participant.id] ?? [];
  if (
    ch.setup.mode === 'FIXED_ATTEMPTS' &&
    typeof ch.setup.fixedAttemptsCount === 'number' &&
    existing.length >= ch.setup.fixedAttemptsCount
  ) {
    return ch;
  }
  const nextAttempts = {
    ...ch.attemptsByParticipant,
    [participant.id]: [...existing, value],
  };
  const finished = shouldAutoFinishChallenge(ch.setup, nextAttempts);
  const nextIndex = advanceTurnIndex(
    idx,
    ch.setup.participants,
    ch.setup.orderMode,
    ch.setup.mode,
    nextAttempts,
    ch.setup.fixedAttemptsCount,
  );
  return {
    ...ch,
    attemptsByParticipant: nextAttempts,
    activeParticipantIndex: nextIndex,
    step: finished ? 'RESULTS' : 'LIVE',
  };
}

export function applyUndoLastChallengeAttempt(
  ch: FocusChallengeSessionState,
): FocusChallengeSessionState {
  const participants = ch.setup.participants;
  if (!participants.length) return ch;

  if (ch.setup.mode === 'TIMED') {
    if (!ch.timedEntries.length) return ch;
    const last = ch.timedEntries[ch.timedEntries.length - 1];
    const prevList = [...(ch.attemptsByParticipant[last.participantId] ?? [])];
    if (!prevList.length) return ch;
    prevList.pop();
    const nextEntries = ch.timedEntries.slice(0, -1);
    const pIdx = participants.findIndex((p) => p.id === last.participantId);
    return {
      ...ch,
      attemptsByParticipant: {
        ...ch.attemptsByParticipant,
        [last.participantId]: prevList,
      },
      timedEntries: nextEntries,
      timedCursor: nextEntries.length,
      activeParticipantIndex: pIdx >= 0 ? pIdx : ch.activeParticipantIndex,
      timedAccumMs: 0,
      timedStartedAt: null,
    };
  }

  let targetIdx = Math.max(0, Math.min(participants.length - 1, ch.activeParticipantIndex));
  if (ch.setup.orderMode === 'TURN_BASED') {
    const prevIdx = (targetIdx - 1 + participants.length) % participants.length;
    if ((ch.attemptsByParticipant[participants[prevIdx].id] ?? []).length > 0) {
      targetIdx = prevIdx;
    }
  }
  const target = participants[targetIdx];
  const list = ch.attemptsByParticipant[target.id] ?? [];
  if (!list.length) {
    const fallbackIdx = [...participants]
      .reverse()
      .findIndex((p) => (ch.attemptsByParticipant[p.id] ?? []).length > 0);
    if (fallbackIdx < 0) return ch;
    targetIdx = participants.length - 1 - fallbackIdx;
  }
  const p = participants[targetIdx];
  const arr = ch.attemptsByParticipant[p.id] ?? [];
  if (!arr.length) return ch;
  return {
    ...ch,
    attemptsByParticipant: {
      ...ch.attemptsByParticipant,
      [p.id]: arr.slice(0, -1),
    },
    activeParticipantIndex: targetIdx,
  };
}

function recordTimedSlotValue(
  ch: FocusChallengeSessionState,
  seconds: number,
): FocusChallengeSessionState {
  if (ch.timedCursor < ch.timedEntries.length) {
    const slot = ch.timedEntries[ch.timedCursor];
    const prevList = ch.attemptsByParticipant[slot.participantId] ?? [];
    const updatedList = prevList.map((v, i) => (i === slot.attemptIndex ? seconds : v));
    return {
      ...ch,
      attemptsByParticipant: {
        ...ch.attemptsByParticipant,
        [slot.participantId]: updatedList,
      },
      timedAccumMs: 0,
      timedStartedAt: null,
    };
  }

  const idx = Math.max(0, Math.min(ch.setup.participants.length - 1, ch.activeParticipantIndex));
  const participant = ch.setup.participants[idx];
  if (!participant) return ch;
  const prevList = ch.attemptsByParticipant[participant.id] ?? [];
  const attemptIndex = prevList.length;
  const nextAttempts = {
    ...ch.attemptsByParticipant,
    [participant.id]: [...prevList, seconds],
  };
  const nextEntries = [...ch.timedEntries, { participantId: participant.id, attemptIndex }];
  const nextIdx = advanceTurnIndex(
    idx,
    ch.setup.participants,
    ch.setup.orderMode,
    ch.setup.mode,
    nextAttempts,
    ch.setup.fixedAttemptsCount,
  );
  return {
    ...ch,
    attemptsByParticipant: nextAttempts,
    timedEntries: nextEntries,
    timedCursor: nextEntries.length,
    activeParticipantIndex: nextIdx,
    timedAccumMs: 0,
    timedStartedAt: null,
  };
}

export function applyToggleChallengeTimed(
  ch: FocusChallengeSessionState,
  now: number,
): FocusChallengeSessionState {
  if (ch.step !== 'LIVE' || ch.setup.mode !== 'TIMED' || !ch.setup.participants.length) return ch;
  if (ch.timedStartedAt !== null) {
    const elapsedMs = getChallengeTimedElapsedMs(ch, now);
    const seconds = Number((elapsedMs / 1000).toFixed(2));
    return recordTimedSlotValue(ch, seconds);
  }
  return {
    ...ch,
    timedAccumMs: 0,
    timedStartedAt: now,
  };
}

export function applyResetChallengeTimedClock(
  ch: FocusChallengeSessionState,
): FocusChallengeSessionState {
  return {
    ...ch,
    timedAccumMs: 0,
    timedStartedAt: null,
  };
}

export function applyStepChallengeTimedCursor(
  ch: FocusChallengeSessionState,
  delta: -1 | 1,
): FocusChallengeSessionState {
  if (ch.timedStartedAt !== null) return ch;
  const nextCursor = Math.max(0, Math.min(ch.timedEntries.length, ch.timedCursor + delta));
  return {
    ...ch,
    timedCursor: nextCursor,
    timedAccumMs: 0,
  };
}

export function applyEditChallengeTimedSlot(
  ch: FocusChallengeSessionState,
  seconds: number,
): FocusChallengeSessionState {
  if (!Number.isFinite(seconds) || seconds < 0 || ch.step !== 'LIVE' || ch.setup.mode !== 'TIMED') {
    return ch;
  }
  const clean = Number(seconds.toFixed(2));
  return recordTimedSlotValue(ch, clean);
}

export function applyEndChallenge(
  ch: FocusChallengeSessionState,
): FocusChallengeSessionState {
  return {
    ...ch,
    step: 'RESULTS',
    timedStartedAt: null,
    timedAccumMs: 0,
  };
}

export function applySetChallengeResultsMeta(
  ch: FocusChallengeSessionState,
  patch: { title?: string; note?: string },
): FocusChallengeSessionState {
  return {
    ...ch,
    ...(patch.title !== undefined ? { resultsTitle: patch.title } : {}),
    ...(patch.note !== undefined ? { resultsNote: patch.note } : {}),
  };
}

export function applyRematchChallenge(
  ch: FocusChallengeSessionState,
): FocusChallengeSessionState {
  const attemptsByParticipant: Record<string, number[]> = {};
  for (const p of ch.setup.participants) attemptsByParticipant[p.id] = [];
  return {
    ...ch,
    step: 'LIVE',
    attemptsByParticipant,
    activeParticipantIndex: 0,
    timedEntries: [],
    timedCursor: 0,
    timedAccumMs: 0,
    timedStartedAt: null,
    resultsTitle: '',
    resultsNote: '',
    savedLogId: null,
  };
}

export function buildChallengeLogRecord(
  ch: FocusChallengeSessionState,
  opts: { id: string; date: string; loggedAt: string; defaultTitle: string },
): FocusChallengeLog {
  const { ranked } = evaluateChallengeStandings(
    ch.setup.participants,
    ch.attemptsByParticipant,
    ch.setup.rankingRule,
    ch.setup.mode,
    ch.setup.targetNumber,
  );
  const note = ch.resultsNote.trim();
  return {
    id: opts.id,
    date: opts.date,
    loggedAt: opts.loggedAt,
    title: ch.resultsTitle.trim() || opts.defaultTitle,
    mode: ch.setup.mode,
    rankingRule: ch.setup.rankingRule,
    results: ranked,
    ...(note ? { note } : {}),
  };
}

export function applyIncrementCounter<T extends { count: number; note: string }>(
  counter: T,
  delta = 1,
): T {
  return {
    ...counter,
    count: Math.max(0, counter.count + delta),
  };
}

function roundCounterSum(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function sumCounterEntries(entries: ReadonlyArray<{ value: number }>): number {
  return roundCounterSum(entries.reduce((acc, e) => acc + e.value, 0));
}

export function applyAddCounterEntry(
  counter: FocusCounterState,
  value: number,
  id: string,
): FocusCounterState {
  if (!Number.isFinite(value) || value <= 0) return counter;
  const rounded = roundCounterSum(value);
  if (rounded <= 0) return counter;
  return {
    ...counter,
    entries: [...counter.entries, { id, value: rounded }],
  };
}

export function applyRemoveCounterEntry(
  counter: FocusCounterState,
  entryId: string,
): FocusCounterState {
  return {
    ...counter,
    entries: counter.entries.filter((e) => e.id !== entryId),
  };
}

export function applyInsertCounterEntry(
  counter: FocusCounterState,
  entry: FocusCounterEntry,
  index: number,
): FocusCounterState {
  if (counter.entries.some((e) => e.id === entry.id)) return counter;
  const next = [...counter.entries];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, entry);
  return { ...counter, entries: next };
}

export function buildCounterLogRecord(
  counter: { mode?: FocusCounterMode; count: number; entries?: FocusCounterEntry[]; note: string },
  opts: { id: string; date: string; loggedAt: string; noteOverride?: string },
): FocusCounterLog {
  const note = (opts.noteOverride ?? counter.note).trim();
  const mode: FocusCounterMode = counter.mode === 'SUM' ? 'SUM' : 'TAP';
  if (mode === 'SUM') {
    const entries = (counter.entries ?? []).map((e) => e.value);
    const total = roundCounterSum(entries.reduce((acc, v) => acc + v, 0));
    return {
      id: opts.id,
      date: opts.date,
      loggedAt: opts.loggedAt,
      count: total,
      mode: 'SUM',
      entries,
      ...(note ? { note } : {}),
    };
  }
  return {
    id: opts.id,
    date: opts.date,
    loggedAt: opts.loggedAt,
    count: counter.count,
    ...(counter.mode ? { mode } : {}),
    ...(note ? { note } : {}),
  };
}
