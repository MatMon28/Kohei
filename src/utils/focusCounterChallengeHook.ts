import { useCallback, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { FocusSessionState, FocusToolId, FocusToolSize } from '../storage/focusSession';
import type { AppState, FocusChallengeLog, FocusChallengeSetup, FocusCounterLog, FocusCounterMode } from '../types';
import { todayKey } from './dates';
import { unlockFocusAudio } from './focusAudio';
import { createInitialChallengeSession } from './focusChallenge';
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
} from './focusChallengeRunner';
import { uid } from './ids';
import { fmt } from './search';
import { offerRemovalUndo } from './undoRemoval';

export interface UseFocusCounterChallengeOptions {
  sessionRef: RefObject<FocusSessionState>;
  setSession: Dispatch<SetStateAction<FocusSessionState>>;
  emitClock: (now: number) => void;
  mutate: (fn: (s: AppState) => AppState) => void;
  onAddCounterLog: (s: AppState, log: FocusCounterLog) => AppState;
  onAddChallengeLog: (s: AppState, log: FocusChallengeLog) => AppState;
  focusLastChallengeSetup?: FocusChallengeSetup;
  profileName?: string;
  athleteNTemplate: string;
  challengeDefaultTitle: string;
}

export function useFocusCounterChallenge({
  sessionRef,
  setSession,
  emitClock,
  mutate,
  onAddCounterLog,
  onAddChallengeLog,
  focusLastChallengeSetup,
  profileName,
  athleteNTemplate,
  challengeDefaultTitle,
}: UseFocusCounterChallengeOptions) {
  // ---- Counter actions ----
  const incrementCounter = useCallback(
    (delta = 1) => {
      setSession((prev) => ({ ...prev, counter: applyIncrementCounter(prev.counter, delta) }));
    },
    [setSession],
  );

  const setCounterMode = useCallback(
    (mode: FocusCounterMode) => {
      setSession((prev) => ({ ...prev, counter: { ...prev.counter, mode } }));
    },
    [setSession],
  );

  const addCounterEntry = useCallback(
    (value: number) => {
      const id = uid();
      setSession((prev) => ({ ...prev, counter: applyAddCounterEntry(prev.counter, value, id) }));
    },
    [setSession],
  );

  const removeCounterEntry = useCallback(
    (entryId: string) => {
      const entries = sessionRef.current.counter.entries;
      const idx = entries.findIndex((e) => e.id === entryId);
      if (idx < 0) return;
      const removed = entries[idx];
      setSession((prev) => ({ ...prev, counter: applyRemoveCounterEntry(prev.counter, entryId) }));
      offerRemovalUndo(() => {
        setSession((prev) => ({
          ...prev,
          counter: applyInsertCounterEntry(prev.counter, removed, idx),
        }));
      });
    },
    [sessionRef, setSession],
  );

  const resetCounter = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      counter: prev.counter.mode === 'SUM' ? { ...prev.counter, entries: [] } : { ...prev.counter, count: 0 },
    }));
  }, [setSession]);

  const setCounterNote = useCallback(
    (note: string) => {
      setSession((prev) => ({ ...prev, counter: { ...prev.counter, note } }));
    },
    [setSession],
  );

  const saveAndNewCounter = useCallback(
    (noteOverride?: string) => {
      const cur = sessionRef.current;
      if (cur.counter.mode === 'SUM' && cur.counter.entries.length === 0) return;
      const log = buildCounterLogRecord(cur.counter, {
        id: uid(),
        date: cur.lockedDate || todayKey(),
        loggedAt: new Date().toISOString(),
        noteOverride,
      });
      mutate((s) => onAddCounterLog(s, log));
      setSession((prev) => ({
        ...prev,
        counter: prev.counter.mode === 'SUM' ? { ...prev.counter, entries: [], note: '' } : { ...prev.counter, count: 0, note: '' },
      }));
    },
    [sessionRef, mutate, onAddCounterLog, setSession],
  );

  // ---- Challenge actions ----
  const updateChallengeSetup = useCallback(
    (updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => {
      setSession((prev) => ({
        ...prev,
        challenge: { ...prev.challenge, setup: updater(prev.challenge.setup) },
      }));
    },
    [setSession],
  );

  const startChallenge = useCallback(() => {
    const cur = sessionRef.current;
    const { nextChallenge, normalizedSetup } = applyStartChallenge(cur.challenge, {
      defaultAthleteName: (idx) => fmt(athleteNTemplate, { n: idx + 1 }),
      fallbackName: profileName,
      createId: uid,
    });
    mutate((s) => ({
      ...s,
      settings: { ...s.settings, focusLastChallengeSetup: normalizedSetup },
    }));
    setSession((prev) => ({ ...prev, challenge: nextChallenge }));
  }, [sessionRef, athleteNTemplate, profileName, mutate, setSession]);

  const selectChallengeParticipant = useCallback(
    (index: number) => {
      setSession((prev) => ({ ...prev, challenge: applySelectChallengeParticipant(prev.challenge, index) }));
    },
    [setSession],
  );

  const logChallengeValue = useCallback(
    (value: number) => {
      setSession((prev) => ({ ...prev, challenge: applyLogChallengeValue(prev.challenge, value) }));
    },
    [setSession],
  );

  const undoLastChallengeAttempt = useCallback(() => {
    setSession((prev) => ({ ...prev, challenge: applyUndoLastChallengeAttempt(prev.challenge) }));
  }, [setSession]);

  const toggleChallengeTimed = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setSession((prev) => ({ ...prev, challenge: applyToggleChallengeTimed(prev.challenge, now) }));
  }, [emitClock, setSession]);

  const resetChallengeTimedClock = useCallback(() => {
    setSession((prev) => ({ ...prev, challenge: applyResetChallengeTimedClock(prev.challenge) }));
  }, [setSession]);

  const stepChallengeTimedCursor = useCallback(
    (delta: -1 | 1) => {
      setSession((prev) => ({ ...prev, challenge: applyStepChallengeTimedCursor(prev.challenge, delta) }));
    },
    [setSession],
  );

  const editChallengeTimedSlot = useCallback(
    (seconds: number) => {
      setSession((prev) => ({ ...prev, challenge: applyEditChallengeTimedSlot(prev.challenge, seconds) }));
    },
    [setSession],
  );

  const endChallenge = useCallback(() => {
    setSession((prev) => ({ ...prev, challenge: applyEndChallenge(prev.challenge) }));
  }, [setSession]);

  const setChallengeResultsMeta = useCallback(
    (patch: { title?: string; note?: string }) => {
      setSession((prev) => ({ ...prev, challenge: applySetChallengeResultsMeta(prev.challenge, patch) }));
    },
    [setSession],
  );

  const saveChallengeResult = useCallback(() => {
    const cur = sessionRef.current;
    const ch = cur.challenge;
    if (ch.savedLogId) return;
    const id = uid();
    const record = buildChallengeLogRecord(ch, {
      id,
      date: cur.lockedDate || todayKey(),
      loggedAt: new Date().toISOString(),
      defaultTitle: challengeDefaultTitle,
    });
    mutate((s) => onAddChallengeLog(s, record));
    setSession((prev) => ({
      ...prev,
      challenge: { ...prev.challenge, savedLogId: id },
    }));
  }, [sessionRef, challengeDefaultTitle, mutate, onAddChallengeLog, setSession]);

  const rematchChallenge = useCallback(() => {
    setSession((prev) => ({ ...prev, challenge: applyRematchChallenge(prev.challenge) }));
  }, [setSession]);

  const newChallengeSetup = useCallback(() => {
    setSession((prev) => {
      const nextSize = { ...prev.toolSize, challenge: 'FULL' as FocusToolSize };
      for (const id of ['timer', 'counter'] as FocusToolId[]) {
        if (nextSize[id] === 'FULL') nextSize[id] = 'HALF';
      }
      return {
        ...prev,
        toolOpen: { ...prev.toolOpen, challenge: true },
        toolSize: nextSize,
        lastExpandedTool: 'challenge',
        challenge: createInitialChallengeSession(
          focusLastChallengeSetup ?? prev.challenge.setup,
          profileName,
        ),
      };
    });
  }, [setSession, focusLastChallengeSetup, profileName]);

  return {
    incrementCounter,
    setCounterMode,
    addCounterEntry,
    removeCounterEntry,
    resetCounter,
    setCounterNote,
    saveAndNewCounter,
    updateChallengeSetup,
    startChallenge,
    selectChallengeParticipant,
    logChallengeValue,
    undoLastChallengeAttempt,
    toggleChallengeTimed,
    resetChallengeTimedClock,
    stepChallengeTimedCursor,
    editChallengeTimedSlot,
    endChallenge,
    setChallengeResultsMeta,
    saveChallengeResult,
    rematchChallenge,
    newChallengeSetup,
  };
}
