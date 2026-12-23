import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  clearFocusSession,
  createDefaultFocusSession,
  readFocusSession,
  sanitizeTabataConfig,
  writeFocusSession,
  type FocusSessionState,
  type FocusToolId,
  type FocusToolSize,
} from '../storage/focusSession';
import type { FocusChallengeSetup, FocusCounterMode, FocusTabataPreset, FocusWidgetId, PrepExerciseItem } from '../types';
import { isAndroidApp } from '../utils/android';
import { playWorkEndChime, playWorkStartBell, unlockFocusAudio } from '../utils/focusAudio';
import { createLiveClockStore } from '../utils/focusClock';
import { useFocusCounterChallenge } from '../utils/focusCounterChallengeHook';
import {
  useFocusFlexTabata,
  type FlexRunnerCallbacks,
  type FlexStopEarlySignal,
} from '../utils/focusFlexHook';
import {
  reconcileFlexTabataOnVisibility,
  stepFlexTabataCuesAndReconcile,
} from '../utils/focusFlexRunner';
import {
  disableFocusDnd,
  enableFocusDnd,
  startFocusPinning,
  stopFocusPinning,
} from '../utils/focusNative';
import {
  addCountdownPresetState,
  deleteTabataPresetWithUndo,
  removeCountdownPresetWithUndo,
  saveTabataPresetState,
} from '../utils/focusPresetActions';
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
  resetTabataCueTracker,
  stepTimerCuesAndReconcile,
  type TimerCueTracker,
} from '../utils/focusTimerRunner';
import {
  clampEarlyStartSeconds,
  reconcileTimers,
  sanitizeTimerStartDelay,
  type FlexibleTabataBlockTarget,
  type FocusTabataConfig,
  type FocusTimerMode,
  type TimerStartDelaySeconds,
} from '../utils/focusTimers';
import { createWakeLockController, type WakeLockController } from '../utils/focusWakeLock';
import { todayKey } from '../utils/dates';
import { uid } from '../utils/ids';
import { DEFAULT_FOCUS_WIDGETS } from './appStorage';
import { useAppState, useAppUi } from './AppContext';
import { addFocusChallengeLog, addFocusCounterLog, upsertLivePrepLog } from './actions';

const focusClock = createLiveClockStore();

/** Subscribe to live animation-frame timestamps while any Focus timer or Challenge clock is active. */
export const useFocusClock = focusClock.useClock;

export type { FlexRunnerCallbacks, FlexStopEarlySignal };

interface FocusContextValue {
  session: FocusSessionState;
  focusActive: boolean;
  wakeLockActive: boolean;
  enterFocusMode: () => void;
  launchTabataInFocus: (config: { workSeconds: number; restSeconds: number; rounds: number; prepSeconds?: number }) => void;
  launchCountdownInFocus: (seconds: number) => void;
  requestExitFocusMode: () => Promise<boolean>;

  toggleTool: (tool: FocusToolId) => void;
  closeTool: (tool: FocusToolId) => void;
  setToolSize: (tool: FocusToolId, size: FocusToolSize) => void;
  setHalfHeightPx: (heightPx: number, coexist?: boolean) => void;

  // Timer actions
  setTimerMode: (mode: FocusTimerMode) => void;
  toggleMute: () => void;
  toggleAutoRest: () => void;
  setStartDelay: (seconds: TimerStartDelaySeconds) => void;
  toggleStopwatch: () => void;
  resetStopwatch: () => void;
  selectCountdownPreset: (seconds: number) => void;
  toggleCountdown: () => void;
  resetCountdown: () => void;
  addCountdownPreset: (seconds: number) => void;
  removeCountdownPreset: (seconds: number) => void;
  triggerAutoRest: (overrideSeconds?: number) => void;

  // Flexible Tabata actions (Gymnast Prep sets in Training Mode)
  lastStopEarly: FlexStopEarlySignal | null;
  registerFlexRunner: (sourceKey: string, cb: FlexRunnerCallbacks) => () => void;
  startFlexibleTabata: (opts: {
    sourceKey: string;
    items: PrepExerciseItem[];
    blockTarget?: FlexibleTabataBlockTarget;
    logId?: string;
    startExerciseIndex?: number;
    prepSeconds?: number;
    enterFocus?: boolean;
  }) => void;
  syncFlexibleTabataAfterItemsChange: (
    sourceKey: string,
    items: PrepExerciseItem[],
    blockTarget?: FlexibleTabataBlockTarget,
    logId?: string,
  ) => void;
  toggleFlexibleTabata: () => void;
  skipFlexibleTabataPhase: () => void;
  stopEarlyFlexibleTabata: () => void;
  clearFlexibleTabata: () => void;

  setTabataConfig: (config: FocusTabataConfig) => void;
  toggleTabata: () => void;
  resetTabata: () => void;
  skipTabataPhase: () => void;
  saveTabataPreset: (name: string, config: FocusTabataConfig) => void;
  deleteTabataPreset: (id: string) => void;
  applyTabataPreset: (preset: FocusTabataPreset) => void;

  // Counter actions
  incrementCounter: (delta?: number) => void;
  setCounterMode: (mode: FocusCounterMode) => void;
  addCounterEntry: (value: number) => void;
  removeCounterEntry: (entryId: string) => void;
  resetCounter: () => void;
  setCounterNote: (note: string) => void;
  saveAndNewCounter: (noteOverride?: string) => void;

  // Challenge actions
  updateChallengeSetup: (updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => void;
  startChallenge: () => void;
  selectChallengeParticipant: (index: number) => void;
  logChallengeValue: (value: number) => void;
  undoLastChallengeAttempt: () => void;
  toggleChallengeTimed: () => void;
  resetChallengeTimedClock: () => void;
  stepChallengeTimedCursor: (delta: -1 | 1) => void;
  editChallengeTimedSlot: (seconds: number) => void;
  endChallenge: () => void;
  setChallengeResultsMeta: (patch: { title?: string; note?: string }) => void;
  saveChallengeResult: () => void;
  rematchChallenge: () => void;
  newChallengeSetup: () => void;
}

const FocusContext = createContext<FocusContextValue | null>(null);

export function FocusProvider({ children }: { children: ReactNode }) {
  const { state, isCoach, mutate, t } = useAppState();
  const { selectedDate, setSelectedDate, setActiveTab, confirm } = useAppUi();
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const [session, setSession] = useState<FocusSessionState>(() => {
    const day = selectedDate || todayKey();
    const { focusLastChallengeSetup, focusLastTabataConfig } = state.settings;
    return (
      readFocusSession(day, focusLastChallengeSetup, state.profile?.name, focusLastTabataConfig) ??
      createDefaultFocusSession(day, focusLastChallengeSetup, state.profile?.name, focusLastTabataConfig)
    );
  });

  // If restored active on boot, ensure shell stays locked to Training and lockedDate.
  const bootSyncedRef = useRef(false);
  useEffect(() => {
    if (bootSyncedRef.current) return;
    bootSyncedRef.current = true;
    if (session.active) {
      setActiveTab('training');
      if (session.lockedDate) setSelectedDate(session.lockedDate);
    }
  }, [session.active, session.lockedDate, setActiveTab, setSelectedDate]);

  // Clear Focus session state if onboarding was reset (wipeStorage already removed localStorage) or profile/role changed.
  const onboardingDone = Boolean(state.profile?.onboardingCompleted);
  const [seenOnboarding, setSeenOnboarding] = useState(onboardingDone);
  if (seenOnboarding !== onboardingDone) {
    setSeenOnboarding(onboardingDone);
    if (!onboardingDone && session.active) {
      setSession(createDefaultFocusSession(todayKey()));
    }
  }
  const profileKey = `${state.profile?.id ?? ''}:${isCoach ? 'C' : 'G'}`;
  const [seenProfileKey, setSeenProfileKey] = useState(profileKey);
  if (seenProfileKey !== profileKey) {
    setSeenProfileKey(profileKey);
    if (session.active) {
      void stopFocusPinning();
      void disableFocusDnd();
      clearFocusSession();
      setSession(createDefaultFocusSession(todayKey()));
    }
  }

  // Ensure any widget disabled in Settings is closed in kohei_focus_session so it cannot remain stuck open.
  const enabledWidgets = state.settings.focusMode?.enabledWidgets ?? DEFAULT_FOCUS_WIDGETS;
  const enabledKey = enabledWidgets.join(',');
  const [seenEnabledKey, setSeenEnabledKey] = useState(enabledKey);
  const hasDisabledToolOpen = (['timer', 'counter', 'challenge'] as FocusWidgetId[]).some(
    (id) => session.toolOpen[id] && !enabledWidgets.includes(id),
  );
  if (seenEnabledKey !== enabledKey || hasDisabledToolOpen) {
    if (seenEnabledKey !== enabledKey) setSeenEnabledKey(enabledKey);
    if (hasDisabledToolOpen) {
      setSession((prev) => ({
        ...prev,
        toolOpen: {
          timer: enabledWidgets.includes('timer') ? prev.toolOpen.timer : false,
          counter: enabledWidgets.includes('counter') ? prev.toolOpen.counter : false,
          challenge: enabledWidgets.includes('challenge') ? prev.toolOpen.challenge : false,
        },
      }));
    }
  }

  // Persist active Focus session to localStorage.
  useEffect(() => {
    writeFocusSession(session);
  }, [session]);

  // Wake Lock controller tied to whether any timer or Challenge timed clock is actively running.
  const wakeRef = useRef<WakeLockController | null>(null);
  useEffect(() => {
    const ctrl = createWakeLockController(setWakeLockActive);
    wakeRef.current = ctrl;
    return () => {
      ctrl.dispose();
      wakeRef.current = null;
    };
  }, []);

  const needsSubsecondClock =
    session.active &&
    (session.timer.swStartedAt !== null || session.challenge.timedStartedAt !== null);
  const needsSecondClock = session.active && needsSecondTimerClock(session.timer);
  const anyRunning = needsSubsecondClock || needsSecondClock;

  useEffect(() => {
    wakeRef.current?.setActive(anyRunning);
  }, [anyRunning]);

  // Refs synced in useLayoutEffect for callbacks & clock loop.
  const cuesRef = useRef<TimerCueTracker>(createTimerCueTracker());
  const sessionRef = useRef(session);
  const stateRef = useRef(state);
  useLayoutEffect(() => {
    sessionRef.current = session;
    stateRef.current = state;
  });

  const activateNativeDistractionBlocking = useCallback(() => {
    if (!isAndroidApp()) return;
    if (state.settings.focusMode?.androidDnd) void enableFocusDnd();
    if (state.settings.focusMode?.androidPinScreen) void startFocusPinning();
  }, [state.settings.focusMode?.androidDnd, state.settings.focusMode?.androidPinScreen]);

  const {
    lastStopEarly,
    applyFlexStepMarks,
    registerFlexRunner,
    startFlexibleTabata,
    syncFlexibleTabataAfterItemsChange,
    toggleFlexibleTabata,
    skipFlexibleTabataPhase,
    stopEarlyFlexibleTabata,
    clearFlexibleTabata,
  } = useFocusFlexTabata({
    sessionRef,
    setSession,
    cuesRef,
    emitClock: focusClock.emit,
    isCoach,
    enabledWidgets,
    selectedDate,
    focusLastChallengeSetup: state.settings.focusLastChallengeSetup,
    profileName: state.profile?.name,
    mutate,
    upsertLivePrepLog,
    setTabataSetupOpen: () => undefined,
    setActiveTab,
    setSelectedDate,
    activateNativeDistractionBlocking,
  });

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

      focusClock.emit(now);
    };

    focusClock.emit(Date.now());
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
      focusClock.emit(now);
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (intervalId) window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [needsSubsecondClock, needsSecondClock, applyFlexStepMarks]);

  const enterFocusMode = useCallback(() => {
    const day = selectedDate || todayKey();
    const { focusLastChallengeSetup, focusLastTabataConfig } = state.settings;
    setActiveTab('training');
    setSelectedDate(day);
    activateNativeDistractionBlocking();
    setSession((prev) => {
      const defaults = createDefaultFocusSession(day, focusLastChallengeSetup, state.profile?.name, focusLastTabataConfig);
      const tabataConfig = focusLastTabataConfig ? { ...focusLastTabataConfig } : prev.timer.tabataConfig;
      const tabataRemainingMs = (tabataConfig.prepSeconds > 0 ? tabataConfig.prepSeconds : tabataConfig.workSeconds) * 1000;
      return {
        ...defaults,
        timer: {
          ...prev.timer,
          swStartedAt: null,
          swAccumMs: 0,
          cdEndAt: null,
          cdRemainingMs: prev.timer.cdDurationMs,
          tabataConfig,
          tabataEndAt: null,
          tabataPhase: 'IDLE',
          tabataRound: 1,
          tabataRemainingMs,
          flexTabata: null,
        },
        active: true,
        lockedDate: day,
        toolOpen: { timer: false, counter: false, challenge: false },
      };
    });
  }, [selectedDate, setActiveTab, setSelectedDate, activateNativeDistractionBlocking, state.settings, state.profile?.name]);

  const launchTimerInFocus = useCallback(
    (patchTimer: (base: FocusSessionState['timer']) => FocusSessionState['timer']) => {
      const day = selectedDate || todayKey();
      setActiveTab('training');
      setSelectedDate(day);
      activateNativeDistractionBlocking();
      const timerEnabled = enabledWidgets.includes('timer');
      setSession((prev) => {
        const base = prev.active
          ? prev
          : createDefaultFocusSession(
              day,
              state.settings.focusLastChallengeSetup,
              state.profile?.name,
              state.settings.focusLastTabataConfig,
            );
        return {
          ...base,
          active: true,
          lockedDate: prev.active ? prev.lockedDate : day,
          toolOpen: prev.active
            ? { ...prev.toolOpen, timer: timerEnabled }
            : { timer: timerEnabled, counter: false, challenge: false },
          toolSize: {
            counter: base.toolSize.counter === 'FULL' ? 'HALF' : base.toolSize.counter,
            challenge: base.toolSize.challenge === 'FULL' ? 'HALF' : base.toolSize.challenge,
            timer: 'HALF',
          },
          timer: patchTimer(base.timer),
        };
      });
    },
    [selectedDate, setActiveTab, setSelectedDate, activateNativeDistractionBlocking, enabledWidgets, state.settings.focusLastChallengeSetup, state.settings.focusLastTabataConfig, state.profile?.name],
  );

  const launchTabataInFocus = useCallback(
    (config: { workSeconds: number; restSeconds: number; rounds: number; prepSeconds?: number }) => {
      const nextCfg: FocusTabataConfig = {
        workSeconds: Math.max(1, Math.round(config.workSeconds || 40)),
        restSeconds: Math.max(0, Math.round(config.restSeconds ?? 20)),
        rounds: Math.max(1, Math.round(config.rounds || 4)),
        prepSeconds: Math.max(0, Math.round(config.prepSeconds ?? 10)),
      };
      launchTimerInFocus((baseTimer) => ({
        ...baseTimer,
        mode: 'TABATA',
        tabataConfig: nextCfg,
        tabataPhase: 'IDLE',
        tabataRound: 1,
        tabataRemainingMs: (nextCfg.prepSeconds > 0 ? nextCfg.prepSeconds : nextCfg.workSeconds) * 1000,
        tabataEndAt: null,
        flexTabata: null,
      }));
    },
    [launchTimerInFocus],
  );

  const launchCountdownInFocus = useCallback(
    (seconds: number) => {
      const durationMs = Math.max(1, Math.round(seconds || 60)) * 1000;
      launchTimerInFocus((baseTimer) => ({
        ...baseTimer,
        mode: 'COUNTDOWN',
        autoRest: true,
        cdDurationMs: durationMs,
        cdRemainingMs: durationMs,
        cdEndAt: null,
        flexTabata: null,
      }));
    },
    [launchTimerInFocus],
  );

  const requestExitFocusMode = useCallback(async () => {
    const ok = await confirm({
      title: t.focus.exitTitle,
      message: t.focus.exitMsg,
      confirmLabel: t.focus.exitConfirm,
      danger: false,
    });
    if (!ok) return false;
    void stopFocusPinning();
    void disableFocusDnd();
    clearFocusSession();
    setSession((prev) => ({
      ...prev,
      active: false,
      timer: { ...prev.timer, swStartedAt: null, cdEndAt: null, tabataEndAt: null },
      challenge: { ...prev.challenge, timedStartedAt: null },
    }));
    return true;
  }, [confirm, t]);

  const toggleTool = useCallback((tool: FocusToolId) => {
    if (!enabledWidgets.includes(tool)) return;
    setSession((prev) => {
      if (prev.toolOpen[tool]) {
        return { ...prev, toolOpen: { ...prev.toolOpen, [tool]: false } };
      }
      const nextOpen = { ...prev.toolOpen, [tool]: true };
      const nextSize = { ...prev.toolSize };
      const otherOpen = (['timer', 'counter', 'challenge'] as FocusToolId[]).filter(
        (id) => id !== tool && prev.toolOpen[id],
      );
      if (tool === 'challenge' && prev.challenge.step === 'SETUP') {
        nextSize.challenge = 'FULL';
        for (const id of otherOpen) {
          if (nextSize[id] === 'FULL') nextSize[id] = 'HALF';
        }
      } else if (otherOpen.length > 0) {
        for (const id of otherOpen) {
          if (nextSize[id] === 'FULL') nextSize[id] = 'HALF';
        }
        if (nextSize[tool] === 'FULL') nextSize[tool] = 'HALF';
      }
      return {
        ...prev,
        toolOpen: nextOpen,
        toolSize: nextSize,
        lastExpandedTool: nextSize[tool] !== 'STRIP' ? tool : prev.lastExpandedTool,
      };
    });
  }, [enabledWidgets]);

  const closeTool = useCallback((tool: FocusToolId) => {
    setSession((prev) => ({ ...prev, toolOpen: { ...prev.toolOpen, [tool]: false } }));
  }, []);

  const setToolSize = useCallback((tool: FocusToolId, size: FocusToolSize) => {
    setSession((prev) => {
      const nextSize = { ...prev.toolSize, [tool]: size };
      if (size === 'FULL') {
        for (const id of ['timer', 'counter', 'challenge'] as FocusToolId[]) {
          if (id !== tool && nextSize[id] === 'FULL') nextSize[id] = 'HALF';
        }
      }
      return {
        ...prev,
        toolOpen: { ...prev.toolOpen, [tool]: true },
        toolSize: nextSize,
        lastExpandedTool: size !== 'STRIP' ? tool : prev.lastExpandedTool,
      };
    });
  }, []);

  const setHalfHeightPx = useCallback((heightPx: number, coexist = false) => {
    const clean = Math.max(180, Math.round(heightPx));
    setSession((prev) => ({
      ...prev,
      ...(coexist ? { coexistHeightPx: clean } : { halfHeightPx: clean }),
    }));
  }, []);

  // ---- Timer actions ----
  const setTimerMode = useCallback((mode: FocusTimerMode) => {
    setSession((prev) => ({ ...prev, timer: { ...prev.timer, mode } }));
  }, []);

  const toggleMute = useCallback(() => {
    setSession((prev) => ({ ...prev, timer: { ...prev.timer, muted: !prev.timer.muted } }));
  }, []);

  const toggleAutoRest = useCallback(() => {
    setSession((prev) => ({ ...prev, timer: { ...prev.timer, autoRest: !prev.timer.autoRest } }));
  }, []);

  const setStartDelay = useCallback((seconds: TimerStartDelaySeconds) => {
    const safe = sanitizeTimerStartDelay(seconds);
    setSession((prev) => ({ ...prev, timer: { ...prev.timer, startDelaySeconds: safe } }));
  }, []);

  const toggleStopwatch = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    cuesRef.current.delay = null;
    focusClock.emit(now);
    setSession((prev) => ({ ...prev, timer: applyToggleStopwatch(prev.timer, now) }));
  }, []);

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
  }, []);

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
  }, []);

  const toggleCountdown = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    cuesRef.current.delay = null;
    focusClock.emit(now);
    setSession((prev) => ({ ...prev, timer: applyToggleCountdown(prev.timer, now) }));
  }, []);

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
  }, []);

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
    [mutate],
  );

  const triggerAutoRest = useCallback((overrideSeconds?: number) => {
    if (isCoach) return;
    const cur = sessionRef.current;
    if (!cur.active || !cur.timer.autoRest || !enabledWidgets.includes('timer')) return;
    unlockFocusAudio();
    const now = Date.now();
    cuesRef.current.cd = null;
    focusClock.emit(now);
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
  }, [enabledWidgets, isCoach]);

  const setTabataConfig = useCallback((config: FocusTabataConfig) => {
    const safe = sanitizeTabataConfig(config);
    resetTabataCueTracker(cuesRef.current);
    setSession((prev) => ({ ...prev, timer: applySetTabataConfig(prev.timer, safe) }));
    mutate((s) => ({ ...s, settings: { ...s.settings, focusLastTabataConfig: safe } }));
  }, [mutate]);

  const toggleTabata = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    focusClock.emit(now);
    setSession((prev) => {
      const tmr = prev.timer;
      if (tmr.tabataEndAt !== null || tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') {
        resetTabataCueTracker(cuesRef.current);
      }
      return { ...prev, timer: applyToggleTabata(tmr, now, playWorkStartBell) };
    });
  }, []);

  const resetTabata = useCallback(() => {
    resetTabataCueTracker(cuesRef.current);
    setSession((prev) => ({ ...prev, timer: applyResetTabata(prev.timer) }));
  }, []);

  const skipTabataPhase = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    resetTabataCueTracker(cuesRef.current);
    focusClock.emit(now);
    setSession((prev) => ({ ...prev, timer: applySkipTabataPhase(prev.timer, now, playWorkEndChime) }));
  }, []);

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
    [mutate],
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

  const {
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
  } = useFocusCounterChallenge({
    sessionRef,
    setSession,
    emitClock: focusClock.emit,
    mutate,
    onAddCounterLog: addFocusCounterLog,
    onAddChallengeLog: addFocusChallengeLog,
    focusLastChallengeSetup: state.settings.focusLastChallengeSetup,
    profileName: state.profile?.name,
    athleteNTemplate: t.focus.athleteN,
    challengeDefaultTitle: t.focus.challengeDefaultTitle,
  });

  const value = useMemo<FocusContextValue>(() => ({
    session, focusActive: session.active, wakeLockActive, enterFocusMode, launchTabataInFocus, launchCountdownInFocus,
    requestExitFocusMode, toggleTool, closeTool, setToolSize, setHalfHeightPx, setTimerMode, toggleMute, toggleAutoRest,
    setStartDelay, toggleStopwatch, resetStopwatch, selectCountdownPreset, toggleCountdown, resetCountdown, addCountdownPreset,
    removeCountdownPreset, triggerAutoRest, lastStopEarly, registerFlexRunner, startFlexibleTabata,
    syncFlexibleTabataAfterItemsChange, toggleFlexibleTabata, skipFlexibleTabataPhase, stopEarlyFlexibleTabata,
    clearFlexibleTabata, setTabataConfig, toggleTabata, resetTabata,
    skipTabataPhase, saveTabataPreset, deleteTabataPreset, applyTabataPreset, incrementCounter, setCounterMode,
    addCounterEntry, removeCounterEntry, resetCounter, setCounterNote, saveAndNewCounter, updateChallengeSetup,
    startChallenge, selectChallengeParticipant, logChallengeValue, undoLastChallengeAttempt, toggleChallengeTimed,
    resetChallengeTimedClock, stepChallengeTimedCursor, editChallengeTimedSlot, endChallenge, setChallengeResultsMeta,
    saveChallengeResult, rematchChallenge, newChallengeSetup,
  }), [
    session, wakeLockActive, enterFocusMode, launchTabataInFocus, launchCountdownInFocus, requestExitFocusMode,
    toggleTool, closeTool, setToolSize, setHalfHeightPx, setTimerMode, toggleMute, toggleAutoRest, setStartDelay, toggleStopwatch,
    resetStopwatch, selectCountdownPreset, toggleCountdown, resetCountdown, addCountdownPreset, removeCountdownPreset,
    triggerAutoRest, lastStopEarly, registerFlexRunner, startFlexibleTabata, syncFlexibleTabataAfterItemsChange,
    toggleFlexibleTabata, skipFlexibleTabataPhase, stopEarlyFlexibleTabata, clearFlexibleTabata, setTabataConfig,
    toggleTabata, resetTabata, skipTabataPhase, saveTabataPreset,
    deleteTabataPreset, applyTabataPreset, incrementCounter, setCounterMode, addCounterEntry, removeCounterEntry,
    resetCounter, setCounterNote, saveAndNewCounter, updateChallengeSetup, startChallenge, selectChallengeParticipant,
    logChallengeValue, undoLastChallengeAttempt, toggleChallengeTimed, resetChallengeTimedClock,
    stepChallengeTimedCursor, editChallengeTimedSlot, endChallenge, setChallengeResultsMeta, saveChallengeResult,
    rematchChallenge, newChallengeSetup,
  ]);

  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

export function useFocus(): FocusContextValue {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error('useFocus must be used inside <FocusProvider>');
  return ctx;
}
