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
  writeFocusSession,
  type FocusSessionState,
  type FocusToolId,
  type FocusToolSize,
} from '../storage/focusSession';
import type { FocusChallengeSetup, FocusCounterMode, FocusTabataPreset, FocusWidgetId, PrepExerciseItem } from '../types';
import { isAndroidApp } from '../utils/android';
import { createLiveClockStore } from '../utils/focusClock';
import { useFocusCounterChallenge } from '../utils/focusCounterChallengeHook';
import {
  useFocusFlexTabata,
  type FlexRunnerCallbacks,
  type FlexStopEarlySignal,
} from '../utils/focusFlexHook';
import {
  disableFocusDnd,
  enableFocusDnd,
  startFocusPinning,
  stopFocusPinning,
} from '../utils/focusNative';
import { useFocusTimers } from '../utils/focusTimerHook';
import {
  createTimerCueTracker,
  needsSecondTimerClock,
  type TimerCueTracker,
} from '../utils/focusTimerRunner';
import type {
  FlexibleTabataBlockTarget,
  FocusTabataConfig,
  FocusTimerMode,
  TimerStartDelaySeconds,
} from '../utils/focusTimers';
import { createWakeLockController, type WakeLockController } from '../utils/focusWakeLock';
import { todayKey } from '../utils/dates';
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

  const {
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
  } = useFocusTimers({
    sessionRef,
    stateRef,
    setSession,
    cuesRef,
    emitClock: focusClock.emit,
    isCoach,
    enabledWidgets,
    needsSubsecondClock,
    needsSecondClock,
    applyFlexStepMarks,
    mutate,
  });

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
