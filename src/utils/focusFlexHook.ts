import { useCallback, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { createDefaultFocusSession, type FocusSessionState } from '../storage/focusSession';
import type { AppState, FocusChallengeSetup, FocusWidgetId, PrepExerciseItem, PrepLog, TabId } from '../types';
import { todayKey } from './dates';
import { playWorkEndChime, playWorkStartBell, unlockFocusAudio } from './focusAudio';
import {
  applySkipFlexTabataPhase,
  applyStopEarlyFlexTabata,
  applyToggleFlexTabata,
  createFlexRunState,
} from './focusFlexRunner';
import type { TimerCueTracker } from './focusTimerRunner';
import type { FlexibleTabataBlockTarget } from './focusTimers';
import {
  applyPrepSetPatch,
  extractNextFlexibleTabataRun,
  markPrepSet,
  prepSetTarget,
  restBeforePrepStep,
  updatePrepBlockItems,
  type PrepSetRef,
} from './prep';

export interface FlexRunnerCallbacks {
  onMarkStep: (ref: PrepSetRef, status: 'DONE' | 'FAILED', achievedHoldSeconds?: number) => void;
}

export interface FlexStopEarlySignal {
  sourceKey: string;
  exerciseIndex: number;
  setIndex: number;
  seq: number;
}

export interface UseFocusFlexTabataOptions {
  sessionRef: RefObject<FocusSessionState>;
  setSession: Dispatch<SetStateAction<FocusSessionState>>;
  cuesRef: RefObject<TimerCueTracker>;
  emitClock: (now: number) => void;
  isCoach: boolean;
  enabledWidgets: FocusWidgetId[];
  selectedDate: string;
  focusLastChallengeSetup?: FocusChallengeSetup;
  profileName?: string;
  mutate: (fn: (s: AppState) => AppState) => void;
  upsertLivePrepLog: (
    state: AppState,
    record: PrepLog,
    options?: { blockTarget?: { sessionId: string; blockId: string }; done?: boolean },
  ) => AppState;
  setTabataSetupOpen: (open: boolean) => void;
  setActiveTab: (tab: TabId) => void;
  setSelectedDate: (date: string) => void;
  activateNativeDistractionBlocking: () => void;
}

export function useFocusFlexTabata({
  sessionRef,
  setSession,
  cuesRef,
  emitClock,
  isCoach,
  enabledWidgets,
  selectedDate,
  focusLastChallengeSetup,
  profileName,
  mutate,
  upsertLivePrepLog,
  setTabataSetupOpen,
  setActiveTab,
  setSelectedDate,
  activateNativeDistractionBlocking,
}: UseFocusFlexTabataOptions) {
  const [lastStopEarly, setLastStopEarly] = useState<FlexStopEarlySignal | null>(null);
  const flexRunnersRef = useRef<Map<string, FlexRunnerCallbacks>>(new Map());

  const applyFlexStepMarks = useCallback(
    (
      sourceKey: string,
      blockTarget: FlexibleTabataBlockTarget | undefined,
      logId: string | undefined,
      entries: Array<{ exerciseIndex: number; setIndex: number; status: 'DONE' | 'FAILED'; achievedHoldSeconds?: number }>,
    ) => {
      if (!entries.length) return;
      const patchEntries = (items: PrepExerciseItem[]) => {
        let nextItems = items;
        for (const entry of entries) {
          nextItems = applyPrepSetPatch(nextItems, { exerciseIndex: entry.exerciseIndex, setIndex: entry.setIndex }, (set) => {
            if (entry.status === 'DONE') return markPrepSet(set, 'DONE');
            const target = prepSetTarget(set);
            const achieved = entry.achievedHoldSeconds ?? Math.max(0, target - 1);
            return { ...markPrepSet(set, 'FAILED'), achievedHoldSeconds: achieved };
          });
        }
        return nextItems;
      };

      if (logId || blockTarget) {
        mutate((s) => {
          const existingLog = logId ? s.prepLogs.find((l) => l.id === logId) : undefined;
          if (existingLog) {
            const nextItems = patchEntries(existingLog.items);
            return upsertLivePrepLog(
              s,
              { ...existingLog, items: nextItems },
              blockTarget ? { blockTarget: { sessionId: blockTarget.sessionId, blockId: blockTarget.blockId } } : undefined,
            );
          }
          if (blockTarget) {
            return updatePrepBlockItems(s, blockTarget, patchEntries);
          }
          return s;
        });
        return;
      }
      const cb = flexRunnersRef.current.get(sourceKey);
      if (cb) {
        for (const entry of entries) {
          cb.onMarkStep(
            { exerciseIndex: entry.exerciseIndex, setIndex: entry.setIndex },
            entry.status,
            entry.achievedHoldSeconds,
          );
        }
      }
    },
    [mutate, upsertLivePrepLog],
  );

  const registerFlexRunner = useCallback((sourceKey: string, cb: FlexRunnerCallbacks) => {
    flexRunnersRef.current.set(sourceKey, cb);
    return () => {
      if (flexRunnersRef.current.get(sourceKey) === cb) {
        flexRunnersRef.current.delete(sourceKey);
      }
    };
  }, []);

  const beginFlexRun = useCallback(
    (
      sourceKey: string,
      items: PrepExerciseItem[],
      blockTarget: FlexibleTabataBlockTarget | undefined,
      prepSeconds: number,
      logId?: string,
      startExerciseIndex?: number,
      enterFocus?: boolean,
    ) => {
      const now = Date.now();
      const run = createFlexRunState({ sourceKey, items, blockTarget, logId, startExerciseIndex, prepSeconds, now });
      if (run.kind === 'COMPLETE') return;
      const day = selectedDate || todayKey();
      if (enterFocus && !sessionRef.current.active) {
        setTabataSetupOpen(false);
        setActiveTab('training');
        setSelectedDate(day);
        activateNativeDistractionBlocking();
      }
      unlockFocusAudio();
      cuesRef.current.flexBeep = null;
      emitClock(now);

      if (run.kind === 'WAIT_REPS') {
        setSession((prev) => {
          const active = prev.active || Boolean(enterFocus);
          if (!active || !enabledWidgets.includes('timer')) return prev;
          const base = prev.active ? prev : createDefaultFocusSession(day, focusLastChallengeSetup, profileName);
          const wasOpen = prev.active && prev.toolOpen.timer;
          return {
            ...base,
            active: true,
            lockedDate: day,
            toolOpen: { ...base.toolOpen, timer: true },
            toolSize: { ...base.toolSize, timer: wasOpen ? base.toolSize.timer : 'STRIP' },
            timer: {
              ...base.timer,
              mode: 'COUNTDOWN',
              autoRest: true,
              tabataEndAt: null,
              flexTabata: run.flex,
            },
          };
        });
        return;
      }

      if (run.playWorkStart) playWorkStartBell(sessionRef.current.timer.muted);

      setSession((prev) => {
        const active = prev.active || Boolean(enterFocus);
        if (!active || !enabledWidgets.includes('timer')) return prev;
        const base = prev.active ? prev : createDefaultFocusSession(day, focusLastChallengeSetup, profileName);
        const wasOpen = prev.active && prev.toolOpen.timer;
        return {
          ...base,
          active: true,
          lockedDate: day,
          toolOpen: { ...base.toolOpen, timer: true },
          toolSize: { ...base.toolSize, timer: wasOpen ? base.toolSize.timer : 'HALF' },
          timer: {
            ...base.timer,
            mode: 'TABATA',
            cdEndAt: null,
            tabataEndAt: null,
            flexTabata: run.flex,
          },
        };
      });
    },
    [
      sessionRef,
      setSession,
      cuesRef,
      emitClock,
      enabledWidgets,
      selectedDate,
      setTabataSetupOpen,
      setActiveTab,
      setSelectedDate,
      activateNativeDistractionBlocking,
      focusLastChallengeSetup,
      profileName,
    ],
  );

  const startFlexibleTabata = useCallback(
    (opts: {
      sourceKey: string;
      items: PrepExerciseItem[];
      blockTarget?: FlexibleTabataBlockTarget;
      logId?: string;
      startExerciseIndex?: number;
      prepSeconds?: number;
      enterFocus?: boolean;
    }) => {
      if (isCoach) return;
      const cur = sessionRef.current;
      if ((!cur.active && !opts.enterFocus) || !enabledWidgets.includes('timer')) return;
      beginFlexRun(
        opts.sourceKey,
        opts.items,
        opts.blockTarget,
        opts.prepSeconds ?? 10,
        opts.logId,
        opts.startExerciseIndex,
        opts.enterFocus,
      );
    },
    [isCoach, sessionRef, enabledWidgets, beginFlexRun],
  );

  const syncFlexibleTabataAfterItemsChange = useCallback(
    (sourceKey: string, items: PrepExerciseItem[], blockTarget?: FlexibleTabataBlockTarget, logId?: string) => {
      if (isCoach) return;
      const cur = sessionRef.current;
      const flex = cur.timer.flexTabata;
      if (!cur.active || !flex || flex.sourceKey !== sourceKey || flex.phase !== 'PAUSED_FOR_REPS') return;
      const analysis = extractNextFlexibleTabataRun(items);
      if (analysis.kind === 'COMPLETE') {
        setSession((prev) => ({
          ...prev,
          timer: { ...prev.timer, flexTabata: null },
        }));
        return;
      }
      if (analysis.kind === 'TIME_RUN') {
        const restBefore = restBeforePrepStep(items, {
          exerciseIndex: analysis.steps[0].exerciseIndex,
          setIndex: analysis.steps[0].setIndex,
        });
        beginFlexRun(sourceKey, items, blockTarget, restBefore ?? 10, logId ?? flex.logId);
      }
    },
    [isCoach, sessionRef, setSession, beginFlexRun],
  );

  const toggleFlexibleTabata = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    cuesRef.current.flexBeep = null;
    setSession((prev) => {
      const flex = prev.timer.flexTabata;
      if (!flex) return prev;
      return {
        ...prev,
        timer: { ...prev.timer, flexTabata: applyToggleFlexTabata(flex, now, prev.timer.muted, playWorkStartBell) },
      };
    });
  }, [cuesRef, emitClock, setSession]);

  const skipFlexibleTabataPhase = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    cuesRef.current.flexBeep = null;
    emitClock(now);
    const cur = sessionRef.current;
    const flex = cur.timer.flexTabata;
    if (!flex || flex.phase === 'IDLE' || flex.phase === 'DONE' || flex.phase === 'PAUSED_FOR_REPS') return;
    const nextFlex = applySkipFlexTabataPhase(flex, now, cur.timer.muted, {
      workStartBell: playWorkStartBell,
      workEndChime: playWorkEndChime,
    });
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        flexTabata: nextFlex,
        ...(nextFlex.phase === 'PAUSED_FOR_REPS' ? { mode: 'COUNTDOWN' as const, autoRest: true } : {}),
      },
    }));
  }, [sessionRef, cuesRef, emitClock, setSession]);

  const stopEarlyFlexibleTabata = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    cuesRef.current.flexBeep = null;
    emitClock(now);
    const cur = sessionRef.current;
    const flex = cur.timer.flexTabata;
    if (!flex) return;
    const res = applyStopEarlyFlexTabata(flex, now, cur.timer.muted, playWorkEndChime);
    if (!res) return;
    applyFlexStepMarks(flex.sourceKey, flex.blockTarget, flex.logId, [{
      exerciseIndex: res.failedStep.exerciseIndex,
      setIndex: res.failedStep.setIndex,
      status: 'FAILED',
      achievedHoldSeconds: res.elapsedSeconds,
    }]);
    setLastStopEarly({
      sourceKey: flex.sourceKey,
      exerciseIndex: res.failedStep.exerciseIndex,
      setIndex: res.failedStep.setIndex,
      seq: now,
    });
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        flexTabata: res.nextFlex,
        ...(res.pausedForReps ? { mode: 'COUNTDOWN' as const, autoRest: true } : {}),
      },
    }));
  }, [sessionRef, cuesRef, emitClock, applyFlexStepMarks, setSession]);

  const clearFlexibleTabata = useCallback(() => {
    cuesRef.current.flexBeep = null;
    setSession((prev) => ({
      ...prev,
      timer: { ...prev.timer, flexTabata: null },
    }));
  }, [cuesRef, setSession]);

  return {
    lastStopEarly,
    applyFlexStepMarks,
    registerFlexRunner,
    startFlexibleTabata,
    syncFlexibleTabataAfterItemsChange,
    toggleFlexibleTabata,
    skipFlexibleTabataPhase,
    stopEarlyFlexibleTabata,
    clearFlexibleTabata,
  };
}
