import { useCallback, useEffect, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { sanitizeTabataConfig, type FocusSessionState } from '../storage/focusSession';
import type { AppState, FocusTabataPreset, FocusWidgetId } from '../types';
import { playWorkEndChime, playWorkStartBell, unlockFocusAudio } from './focusAudio';
import {
  reconcileFlexTabataOnVisibility,
  stepFlexTabataCuesAndReconcile,
} from './focusFlexRunner';
import {
  addCountdownPresetState,
  deleteTabataPresetWithUndo,
  removeCountdownPresetWithUndo,
  saveTabataPresetState,
} from './focusPresetActions';
import {
  applyResetTabata,
  applySetTabataConfig,
  applySkipTabataPhase,
  applyToggleCountdown,
  applyToggleStopwatch,
  applyToggleTabata,
  reconcileTimerAudioOnVisibility,
  resetTabataCueTracker,
  stepTimerCuesAndReconcile,
  type TimerCueTracker,
} from './focusTimerRunner';
import {
  clampEarlyStartSeconds,
  reconcileTimers,
  sanitizeTimerStartDelay,
  type FlexibleTabataBlockTarget,
  type FocusTabataConfig,
  type FocusTimerMode,
  type TimerStartDelaySeconds,
} from './focusTimers';
import { uid } from './ids';

export interface UseFocusTimersOptions {
  sessionRef: RefObject<FocusSessionState>;
  stateRef: RefObject<AppState>;
  setSession: Dispatch<SetStateAction<FocusSessionState>>;
  cuesRef: RefObject<TimerCueTracker>;
  emitClock: (now: number) => void;
  isCoach: boolean;
  enabledWidgets: FocusWidgetId[];
  needsSubsecondClock: boolean;
  needsSecondClock: boolean;
  applyFlexStepMarks: (
    sourceKey: string,
    blockTarget: FlexibleTabataBlockTarget | undefined,
    logId: string | undefined,
    entries: Array<{ exerciseIndex: number; setIndex: number; status: 'DONE' | 'FAILED'; achievedHoldSeconds?: number }>,
  ) => void;
  mutate: (fn: (s: AppState) => AppState) => void;
}

export function useFocusTimers({
  sessionRef,
  stateRef,
  setSession,
  cuesRef,
  emitClock,
  isCoach,
  enabledWidgets,
  needsSubsecondClock,
  needsSecondClock,
  applyFlexStepMarks,
  mutate,
}: UseFocusTimersOptions) {
  // Throttled clock loop + visibilitychange reconciliation when timers run.
  useEffect(() => {
    if (!needsSubsecondClock && !needsSecondClock) return;
    let raf = 0;
    let intervalId = 0;

    const tick = () => {
      const now = Date.now();
      const cur = sessionRef.current;
      const timer = cur.timer;
      const cues = cuesRef.current;

      const reconciled = stepTimerCuesAndReconcile(timer, cues, now);
      const flexRec = stepFlexTabataCuesAndReconcile(timer, cues, now);

      if (reconciled.delayFinished || reconciled.countdownFinished || reconciled.tabataPhaseChanged || flexRec?.changed) {
        if (flexRec?.changed && flexRec.completedWorkSteps.length > 0 && timer.flexTabata) {
          applyFlexStepMarks(
            timer.flexTabata.sourceKey,
            timer.flexTabata.blockTarget,
            timer.flexTabata.logId,
            flexRec.completedWorkSteps.map((st) => ({
              exerciseIndex: st.exerciseIndex,
              setIndex: st.setIndex,
              status: 'DONE' as const,
              achievedHoldSeconds: st.workSeconds,
            })),
          );
        }

        const nextTimer = {
          ...reconciled.timer,
          ...(flexRec ? { flexTabata: flexRec.flex } : {}),
          ...(flexRec?.pausedForReps ? { mode: 'COUNTDOWN' as const, autoRest: true } : {}),
        };
        sessionRef.current = { ...cur, timer: nextTimer };
        setSession((prev) => ({
          ...prev,
          timer: {
            ...reconcileTimers(prev.timer, now).timer,
            ...(flexRec ? { flexTabata: flexRec.flex } : {}),
            ...(flexRec?.pausedForReps ? { mode: 'COUNTDOWN' as const, autoRest: true } : {}),
          },
        }));
      }

      emitClock(now);
    };

    emitClock(Date.now());
    if (needsSubsecondClock) {
      const loop = () => {
        tick();
        raf = window.requestAnimationFrame(loop);
      };
      raf = window.requestAnimationFrame(loop);
    } else {
      intervalId = window.setInterval(tick, 150);
    }

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      const cur = sessionRef.current;
      const res = reconcileTimerAudioOnVisibility(cur.timer, cuesRef.current, now);
      const flexRec = reconcileFlexTabataOnVisibility(cur.timer, cuesRef.current, now);
      if (res.delayFinished || res.countdownFinished || res.tabataPhaseChanged || flexRec?.changed) {
        if (flexRec?.completedWorkSteps.length && cur.timer.flexTabata) {
          applyFlexStepMarks(
            cur.timer.flexTabata.sourceKey,
            cur.timer.flexTabata.blockTarget,
            cur.timer.flexTabata.logId,
            flexRec.completedWorkSteps.map((st) => ({
              exerciseIndex: st.exerciseIndex,
              setIndex: st.setIndex,
              status: 'DONE' as const,
              achievedHoldSeconds: st.workSeconds,
            })),
          );
        }
        const nextTimer = {
          ...res.timer,
          ...(flexRec ? { flexTabata: flexRec.flex } : {}),
          ...(flexRec?.pausedForReps ? { mode: 'COUNTDOWN' as const, autoRest: true } : {}),
        };
        sessionRef.current = { ...cur, timer: nextTimer };
        setSession((prev) => ({ ...prev, timer: nextTimer }));
      }
      emitClock(now);
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (intervalId) window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [needsSubsecondClock, needsSecondClock, applyFlexStepMarks, cuesRef, emitClock, sessionRef, setSession]);

  const setTimerMode = useCallback((mode: FocusTimerMode) => {
    setSession((prev) => ({ ...prev, timer: { ...prev.timer, mode } }));
  }, [setSession]);

  const toggleMute = useCallback(() => {
    setSession((prev) => ({ ...prev, timer: { ...prev.timer, muted: !prev.timer.muted } }));
  }, [setSession]);

  const toggleAutoRest = useCallback(() => {
    setSession((prev) => ({ ...prev, timer: { ...prev.timer, autoRest: !prev.timer.autoRest } }));
  }, [setSession]);

  const setStartDelay = useCallback((seconds: TimerStartDelaySeconds) => {
    const safe = sanitizeTimerStartDelay(seconds);
    setSession((prev) => ({ ...prev, timer: { ...prev.timer, startDelaySeconds: safe } }));
  }, [setSession]);

  const toggleStopwatch = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    cuesRef.current.delay = null;
    emitClock(now);
    setSession((prev) => ({ ...prev, timer: applyToggleStopwatch(prev.timer, now) }));
  }, [cuesRef, emitClock, setSession]);

  const resetStopwatch = useCallback(() => {
    cuesRef.current.delay = null;
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        swAccumMs: 0,
        swStartedAt: null,
        ...(prev.timer.delayTarget === 'STOPWATCH' ? { delayEndAt: null, delayTarget: null } : {}),
      },
    }));
  }, [cuesRef, setSession]);

  const selectCountdownPreset = useCallback((seconds: number) => {
    const durationMs = Math.max(1, Math.round(seconds)) * 1000;
    cuesRef.current.cd = null;
    cuesRef.current.delay = null;
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        cdDurationMs: durationMs,
        cdRemainingMs: durationMs,
        cdEndAt: null,
        ...(prev.timer.delayTarget === 'COUNTDOWN' ? { delayEndAt: null, delayTarget: null } : {}),
      },
    }));
  }, [cuesRef, setSession]);

  const toggleCountdown = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    cuesRef.current.delay = null;
    emitClock(now);
    setSession((prev) => ({ ...prev, timer: applyToggleCountdown(prev.timer, now) }));
  }, [cuesRef, emitClock, setSession]);

  const resetCountdown = useCallback(() => {
    cuesRef.current.cd = null;
    cuesRef.current.delay = null;
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        cdRemainingMs: prev.timer.cdDurationMs,
        cdEndAt: null,
        ...(prev.timer.delayTarget === 'COUNTDOWN' ? { delayEndAt: null, delayTarget: null } : {}),
      },
    }));
  }, [cuesRef, setSession]);

  const addCountdownPreset = useCallback(
    (seconds: number) => {
      mutate((s) => addCountdownPresetState(s, seconds));
    },
    [mutate],
  );

  const removeCountdownPreset = useCallback(
    (seconds: number) => {
      removeCountdownPresetWithUndo(stateRef, mutate, seconds);
    },
    [mutate, stateRef],
  );

  const triggerAutoRest = useCallback((overrideSeconds?: number) => {
    if (isCoach) return;
    const cur = sessionRef.current;
    if (!cur.active || !cur.timer.autoRest || !enabledWidgets.includes('timer')) return;
    unlockFocusAudio();
    const now = Date.now();
    cuesRef.current.cd = null;
    emitClock(now);
    setSession((prev) => {
      if (!prev.active || !prev.timer.autoRest || !enabledWidgets.includes('timer')) return prev;
      const durationMs = overrideSeconds !== undefined && overrideSeconds > 0
        ? Math.round(overrideSeconds) * 1000
        : (prev.timer.cdDurationMs || 60_000);
      const wasOpen = prev.toolOpen.timer;
      return {
        ...prev,
        toolOpen: { ...prev.toolOpen, timer: true },
        toolSize: { ...prev.toolSize, timer: wasOpen ? prev.toolSize.timer : 'STRIP' },
        timer: {
          ...prev.timer,
          mode: 'COUNTDOWN',
          cdDurationMs: durationMs,
          cdRemainingMs: durationMs,
          cdEndAt: now + durationMs,
          delayEndAt: null,
          delayTarget: null,
        },
      };
    });
  }, [cuesRef, emitClock, enabledWidgets, isCoach, sessionRef, setSession]);

  const setTabataConfig = useCallback((config: FocusTabataConfig) => {
    const safe = sanitizeTabataConfig(config);
    resetTabataCueTracker(cuesRef.current);
    setSession((prev) => ({ ...prev, timer: applySetTabataConfig(prev.timer, safe) }));
    mutate((s) => ({ ...s, settings: { ...s.settings, focusLastTabataConfig: safe } }));
  }, [cuesRef, mutate, setSession]);

  const toggleTabata = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setSession((prev) => {
      const tmr = prev.timer;
      if (tmr.tabataEndAt !== null || tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') {
        resetTabataCueTracker(cuesRef.current);
      }
      return { ...prev, timer: applyToggleTabata(tmr, now, playWorkStartBell) };
    });
  }, [cuesRef, emitClock, setSession]);

  const resetTabata = useCallback(() => {
    resetTabataCueTracker(cuesRef.current);
    setSession((prev) => ({ ...prev, timer: applyResetTabata(prev.timer) }));
  }, [cuesRef, setSession]);

  const skipTabataPhase = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    resetTabataCueTracker(cuesRef.current);
    emitClock(now);
    setSession((prev) => ({ ...prev, timer: applySkipTabataPhase(prev.timer, now, playWorkEndChime) }));
  }, [cuesRef, emitClock, setSession]);

  const saveTabataPreset = useCallback(
    (name: string, config: FocusTabataConfig) => {
      const id = uid();
      mutate((s) => saveTabataPresetState(s, name, config, id));
    },
    [mutate],
  );

  const deleteTabataPreset = useCallback(
    (id: string) => {
      deleteTabataPresetWithUndo(stateRef, mutate, id);
    },
    [mutate, stateRef],
  );

  const applyTabataPreset = useCallback((preset: FocusTabataPreset) => {
    setTabataConfig({
      workSeconds: preset.workSeconds,
      restSeconds: preset.restSeconds,
      rounds: preset.rounds,
      prepSeconds: preset.prepSeconds,
      earlyStartSeconds: clampEarlyStartSeconds(preset.earlyStartSeconds),
    });
  }, [setTabataConfig]);

  return {
    setTimerMode,
    toggleMute,
    toggleAutoRest,
    setStartDelay,
    toggleStopwatch,
    resetStopwatch,
    selectCountdownPreset,
    toggleCountdown,
    resetCountdown,
    addCountdownPreset,
    removeCountdownPreset,
    triggerAutoRest,
    setTabataConfig,
    toggleTabata,
    resetTabata,
    skipTabataPhase,
    saveTabataPreset,
    deleteTabataPreset,
    applyTabataPreset,
  };
}
