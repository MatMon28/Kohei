import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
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
import {
  applyAddCounterEntry,
  applyEndChallenge,
  applyEditChallengeTimedSlot,
  applyIncrementCounter,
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
} from '../utils/focusChallengeRunner';
import {
  applySkipFlexTabataPhase,
  applyStopEarlyFlexTabata,
  applyToggleFlexTabata,
  createFlexRunState,
  reconcileFlexTabataOnVisibility,
  stepFlexTabataCuesAndReconcile,
} from '../utils/focusFlexRunner';
import {
  disableFocusDnd,
  enableFocusDnd,
  startFocusPinning,
  stopFocusPinning,
} from '../utils/focusNative';
import { DEFAULT_FOCUS_TIMER_PRESETS, DEFAULT_FOCUS_WIDGETS } from './appStorage';
import { upsertLivePrepLog } from './actions';
import { createInitialChallengeSession } from '../utils/focusChallenge';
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
  type FlexibleTabataBlockTarget,
  type FocusTabataConfig,
  type FocusTimerMode,
} from '../utils/focusTimers';
import {
  applyPrepSetPatch,
  extractNextFlexibleTabataRun,
  markPrepSet,
  prepSetTarget,
  restBeforePrepStep,
  updatePrepBlockItems,
  type PrepSetRef,
} from '../utils/prep';
import { createWakeLockController, type WakeLockController } from '../utils/focusWakeLock';
import { todayKey } from '../utils/dates';
import { uid } from '../utils/ids';
import { useApp } from './AppContext';
import { addFocusChallengeLog, addFocusCounterLog } from './actions';

/** High-frequency clock store so only active time readouts re-render at 60fps. */
const clockListeners = new Set<() => void>();
let currentNowMs = Date.now();
const subscribeClock = (listener: () => void) => {
  clockListeners.add(listener);
  return () => {
    clockListeners.delete(listener);
  };
};
const getClockSnapshot = () => currentNowMs;
const emitClock = (now: number) => {
  currentNowMs = now;
  clockListeners.forEach((listener) => listener());
};

/** Subscribe to live animation-frame timestamps while any Focus timer or Challenge clock is active. */
export function useFocusClock(): number {
  return useSyncExternalStore(subscribeClock, getClockSnapshot, getClockSnapshot);
}

export interface FlexRunnerCallbacks {
  onMarkStep: (ref: PrepSetRef, status: 'DONE' | 'FAILED', achievedHoldSeconds?: number) => void;
}

export interface FlexStopEarlySignal {
  sourceKey: string;
  exerciseIndex: number;
  setIndex: number;
  seq: number;
}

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
  tabataSetupOpen: boolean;
  setTabataSetupOpen: (open: boolean) => void;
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
  const { state, isCoach, mutate, selectedDate, setSelectedDate, setActiveTab, confirm, t } = useApp();
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [lastStopEarly, setLastStopEarly] = useState<FlexStopEarlySignal | null>(null);
  const flexRunnersRef = useRef<Map<string, FlexRunnerCallbacks>>(new Map());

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
  const [tabataSetupOpen, setTabataSetupOpen] = useState(false);
  const profileKey = `${state.profile?.id ?? ''}:${isCoach ? 'C' : 'G'}`;
  const [seenProfileKey, setSeenProfileKey] = useState(profileKey);
  if (seenProfileKey !== profileKey) {
    setSeenProfileKey(profileKey);
    if (session.active) {
      void stopFocusPinning();
      void disableFocusDnd();
      clearFocusSession();
      setTabataSetupOpen(false);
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
  const needsSecondClock =
    session.active &&
    needsSecondTimerClock(session.timer);
  const anyRunning = needsSubsecondClock || needsSecondClock;

  useEffect(() => {
    wakeRef.current?.setActive(anyRunning);
  }, [anyRunning]);

  // Audio cue tracking refs (never fire twice for the same second/phase).
  const cuesRef = useRef<TimerCueTracker>(createTimerCueTracker());
  const sessionRef = useRef(session);
  useLayoutEffect(() => {
    sessionRef.current = session;
  });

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
    [mutate],
  );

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

      if (reconciled.countdownFinished || reconciled.tabataPhaseChanged || flexRec?.changed) {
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
      if (res.countdownFinished || res.tabataPhaseChanged || flexRec?.changed) {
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
  }, [needsSubsecondClock, needsSecondClock, applyFlexStepMarks]);

  const activateNativeDistractionBlocking = useCallback(() => {
    if (!isAndroidApp()) return;
    if (state.settings.focusMode?.androidDnd) void enableFocusDnd();
    if (state.settings.focusMode?.androidPinScreen) void startFocusPinning();
  }, [state.settings.focusMode?.androidDnd, state.settings.focusMode?.androidPinScreen]);

  const enterFocusMode = useCallback(() => {
    const day = selectedDate || todayKey();
    const { focusLastChallengeSetup, focusLastTabataConfig } = state.settings;
    setActiveTab('training');
    setSelectedDate(day);
    setTabataSetupOpen(false);
    activateNativeDistractionBlocking();
    setSession((prev) => {
      const defaults = createDefaultFocusSession(day, focusLastChallengeSetup, state.profile?.name, focusLastTabataConfig);
      const tabataConfig = focusLastTabataConfig ? { ...focusLastTabataConfig } : prev.timer.tabataConfig;
      const tabataRemainingMs = (tabataConfig.prepSeconds > 0 ? tabataConfig.prepSeconds : tabataConfig.workSeconds) * 1000;
      return {
        ...defaults,
        // Preserve mute/autoRest/presets preferences if already customized in session, while ensuring tools start hidden.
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

  const launchTabataInFocus = useCallback(
    (config: { workSeconds: number; restSeconds: number; rounds: number; prepSeconds?: number }) => {
      const day = selectedDate || todayKey();
      const prepSeconds = config.prepSeconds ?? 10;
      const nextCfg: FocusTabataConfig = {
        workSeconds: Math.max(1, Math.round(config.workSeconds || 40)),
        restSeconds: Math.max(0, Math.round(config.restSeconds ?? 20)),
        rounds: Math.max(1, Math.round(config.rounds || 4)),
        prepSeconds: Math.max(0, Math.round(prepSeconds)),
      };
      setTabataSetupOpen(false);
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
          timer: {
            ...base.timer,
            mode: 'TABATA',
            tabataConfig: nextCfg,
            tabataPhase: 'IDLE',
            tabataRound: 1,
            tabataRemainingMs: (nextCfg.prepSeconds > 0 ? nextCfg.prepSeconds : nextCfg.workSeconds) * 1000,
            tabataEndAt: null,
            flexTabata: null,
          },
        };
      });
    },
    [selectedDate, setActiveTab, setSelectedDate, activateNativeDistractionBlocking, enabledWidgets, state.settings.focusLastChallengeSetup, state.settings.focusLastTabataConfig, state.profile?.name],
  );

  const launchCountdownInFocus = useCallback(
    (seconds: number) => {
      const day = selectedDate || todayKey();
      const durationMs = Math.max(1, Math.round(seconds || 60)) * 1000;
      setTabataSetupOpen(false);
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
          timer: {
            ...base.timer,
            mode: 'COUNTDOWN',
            autoRest: true,
            cdDurationMs: durationMs,
            cdRemainingMs: durationMs,
            cdEndAt: null,
            flexTabata: null,
          },
        };
      });
    },
    [selectedDate, setActiveTab, setSelectedDate, activateNativeDistractionBlocking, enabledWidgets, state.settings.focusLastChallengeSetup, state.settings.focusLastTabataConfig, state.profile?.name],
  );

  const requestExitFocusMode = useCallback(async () => {
    const ok = await confirm({
      title: t.focus.exitTitle,
      message: t.focus.exitMsg,
      confirmLabel: t.focus.exitConfirm,
      danger: false,
    });
    if (!ok) return false;
    setTabataSetupOpen(false);
    void stopFocusPinning();
    void disableFocusDnd();
    clearFocusSession();
    setSession((prev) => ({
      ...prev,
      active: false,
      timer: {
        ...prev.timer,
        swStartedAt: null,
        cdEndAt: null,
        tabataEndAt: null,
      },
      challenge: {
        ...prev.challenge,
        timedStartedAt: null,
      },
    }));
    return true;
  }, [confirm, t]);

  const toggleTool = useCallback((tool: FocusToolId) => {
    if (!enabledWidgets.includes(tool)) return;
    setSession((prev) => {
      const isCurrentlyOpen = prev.toolOpen[tool];
      if (isCurrentlyOpen) {
        return {
          ...prev,
          toolOpen: { ...prev.toolOpen, [tool]: false },
        };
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
        // If a second tool is opened while one is Full, drop the Full tool to Half so both are visible.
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
    if (tool === 'timer') setTabataSetupOpen(false);
    setSession((prev) => ({
      ...prev,
      toolOpen: { ...prev.toolOpen, [tool]: false },
    }));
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
    setTabataSetupOpen(false);
    setSession((prev) => ({
      ...prev,
      timer: { ...prev.timer, mode },
    }));
  }, []);

  const toggleMute = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      timer: { ...prev.timer, muted: !prev.timer.muted },
    }));
  }, []);

  const toggleAutoRest = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      timer: { ...prev.timer, autoRest: !prev.timer.autoRest },
    }));
  }, []);

  const toggleStopwatch = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setSession((prev) => ({ ...prev, timer: applyToggleStopwatch(prev.timer, now) }));
  }, []);

  const resetStopwatch = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        swAccumMs: 0,
        swStartedAt: null,
      },
    }));
  }, []);

  const selectCountdownPreset = useCallback((seconds: number) => {
    const durationMs = Math.max(1, Math.round(seconds)) * 1000;
    cuesRef.current.cd = null;
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        cdDurationMs: durationMs,
        cdRemainingMs: durationMs,
        cdEndAt: null,
      },
    }));
  }, []);

  const toggleCountdown = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setSession((prev) => ({ ...prev, timer: applyToggleCountdown(prev.timer, now) }));
  }, []);

  const resetCountdown = useCallback(() => {
    cuesRef.current.cd = null;
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        cdRemainingMs: prev.timer.cdDurationMs,
        cdEndAt: null,
      },
    }));
  }, []);

  const addCountdownPreset = useCallback(
    (seconds: number) => {
      const clean = Math.max(1, Math.round(seconds));
      mutate((s) => {
        const current = s.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;
        if (current.includes(clean)) return s;
        return {
          ...s,
          settings: {
            ...s.settings,
            focusTimerPresets: [...current, clean].sort((a, b) => a - b),
          },
        };
      });
    },
    [mutate],
  );

  const removeCountdownPreset = useCallback(
    (seconds: number) => {
      mutate((s) => {
        const current = s.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;
        return {
          ...s,
          settings: {
            ...s.settings,
            focusTimerPresets: current.filter((v) => v !== seconds),
          },
        };
      });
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
        },
      };
    });
  }, [enabledWidgets, isCoach]);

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
          const base = prev.active ? prev : createDefaultFocusSession(day, state.settings.focusLastChallengeSetup, state.profile?.name);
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
        const base = prev.active ? prev : createDefaultFocusSession(day, state.settings.focusLastChallengeSetup, state.profile?.name);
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
    [enabledWidgets, selectedDate, setActiveTab, setSelectedDate, activateNativeDistractionBlocking, state.settings.focusLastChallengeSetup, state.profile?.name],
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
    [isCoach, enabledWidgets, beginFlexRun],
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
    [isCoach, beginFlexRun],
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
  }, []);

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
  }, []);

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
  }, [applyFlexStepMarks]);

  const clearFlexibleTabata = useCallback(() => {
    cuesRef.current.flexBeep = null;
    setSession((prev) => ({
      ...prev,
      timer: { ...prev.timer, flexTabata: null },
    }));
  }, []);

  const setTabataConfig = useCallback((config: FocusTabataConfig) => {
    const safe = sanitizeTabataConfig(config);
    resetTabataCueTracker(cuesRef.current);
    setSession((prev) => ({ ...prev, timer: applySetTabataConfig(prev.timer, safe) }));
    mutate((s) => ({ ...s, settings: { ...s.settings, focusLastTabataConfig: safe } }));
  }, [mutate]);

  const toggleTabata = useCallback(() => {
    setTabataSetupOpen(false);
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
  }, []);

  const resetTabata = useCallback(() => {
    setTabataSetupOpen(false);
    resetTabataCueTracker(cuesRef.current);
    setSession((prev) => ({ ...prev, timer: applyResetTabata(prev.timer) }));
  }, []);

  const skipTabataPhase = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    resetTabataCueTracker(cuesRef.current);
    emitClock(now);
    setSession((prev) => ({ ...prev, timer: applySkipTabataPhase(prev.timer, now, playWorkEndChime) }));
  }, []);

  const saveTabataPreset = useCallback((name: string, config: FocusTabataConfig) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const preset: FocusTabataPreset = { id: uid(), name: trimmed, ...sanitizeTabataConfig(config) };
    mutate((s) => ({
      ...s,
      settings: { ...s.settings, focusTabataPresets: [...(s.settings.focusTabataPresets ?? []), preset] },
    }));
  }, [mutate]);

  const deleteTabataPreset = useCallback((id: string) => {
    mutate((s) => ({
      ...s,
      settings: { ...s.settings, focusTabataPresets: (s.settings.focusTabataPresets ?? []).filter((p) => p.id !== id) },
    }));
  }, [mutate]);

  const applyTabataPreset = useCallback((preset: FocusTabataPreset) => {
    setTabataConfig({
      workSeconds: preset.workSeconds,
      restSeconds: preset.restSeconds,
      rounds: preset.rounds,
      prepSeconds: preset.prepSeconds,
      earlyStartSeconds: clampEarlyStartSeconds(preset.earlyStartSeconds),
    });
  }, [setTabataConfig]);

  // ---- Counter actions ----
  const incrementCounter = useCallback((delta = 1) => {
    setSession((prev) => ({ ...prev, counter: applyIncrementCounter(prev.counter, delta) }));
  }, []);
  const setCounterMode = useCallback((mode: FocusCounterMode) => {
    setSession((prev) => ({ ...prev, counter: { ...prev.counter, mode } }));
  }, []);
  const addCounterEntry = useCallback((value: number) => {
    const id = uid();
    setSession((prev) => ({ ...prev, counter: applyAddCounterEntry(prev.counter, value, id) }));
  }, []);
  const removeCounterEntry = useCallback((entryId: string) => {
    setSession((prev) => ({ ...prev, counter: applyRemoveCounterEntry(prev.counter, entryId) }));
  }, []);
  const resetCounter = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      counter: prev.counter.mode === 'SUM' ? { ...prev.counter, entries: [] } : { ...prev.counter, count: 0 },
    }));
  }, []);
  const setCounterNote = useCallback((note: string) => {
    setSession((prev) => ({ ...prev, counter: { ...prev.counter, note } }));
  }, []);
  const saveAndNewCounter = useCallback((noteOverride?: string) => {
    const cur = sessionRef.current;
    if (cur.counter.mode === 'SUM' && cur.counter.entries.length === 0) return;
    const log = buildCounterLogRecord(cur.counter, {
      id: uid(),
      date: cur.lockedDate || todayKey(),
      loggedAt: new Date().toISOString(),
      noteOverride,
    });
    mutate((s) => addFocusCounterLog(s, log));
    setSession((prev) => ({
      ...prev,
      counter: prev.counter.mode === 'SUM' ? { ...prev.counter, entries: [], note: '' } : { ...prev.counter, count: 0, note: '' },
    }));
  }, [mutate]);

  // ---- Challenge actions ----
  const updateChallengeSetup = useCallback(
    (updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => {
      setSession((prev) => ({
        ...prev,
        challenge: { ...prev.challenge, setup: updater(prev.challenge.setup) },
      }));
    },
    [],
  );

  const startChallenge = useCallback(() => {
    const cur = sessionRef.current;
    const { nextChallenge, normalizedSetup } = applyStartChallenge(cur.challenge, {
      defaultAthleteName: (idx) => `Athlete ${idx + 1}`,
      fallbackName: state.profile?.name,
      createId: uid,
    });
    mutate((s) => ({
      ...s,
      settings: { ...s.settings, focusLastChallengeSetup: normalizedSetup },
    }));
    setSession((prev) => ({ ...prev, challenge: nextChallenge }));
  }, [mutate, state.profile?.name]);

  const selectChallengeParticipant = useCallback((index: number) => {
    setSession((prev) => ({ ...prev, challenge: applySelectChallengeParticipant(prev.challenge, index) }));
  }, []);

  const logChallengeValue = useCallback((value: number) => {
    setSession((prev) => ({ ...prev, challenge: applyLogChallengeValue(prev.challenge, value) }));
  }, []);

  const undoLastChallengeAttempt = useCallback(() => {
    setSession((prev) => ({ ...prev, challenge: applyUndoLastChallengeAttempt(prev.challenge) }));
  }, []);

  const toggleChallengeTimed = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setSession((prev) => ({ ...prev, challenge: applyToggleChallengeTimed(prev.challenge, now) }));
  }, []);

  const resetChallengeTimedClock = useCallback(() => {
    setSession((prev) => ({ ...prev, challenge: applyResetChallengeTimedClock(prev.challenge) }));
  }, []);

  const stepChallengeTimedCursor = useCallback((delta: -1 | 1) => {
    setSession((prev) => ({ ...prev, challenge: applyStepChallengeTimedCursor(prev.challenge, delta) }));
  }, []);

  const editChallengeTimedSlot = useCallback((seconds: number) => {
    setSession((prev) => ({ ...prev, challenge: applyEditChallengeTimedSlot(prev.challenge, seconds) }));
  }, []);

  const endChallenge = useCallback(() => {
    setSession((prev) => ({ ...prev, challenge: applyEndChallenge(prev.challenge) }));
  }, []);

  const setChallengeResultsMeta = useCallback((patch: { title?: string; note?: string }) => {
    setSession((prev) => ({ ...prev, challenge: applySetChallengeResultsMeta(prev.challenge, patch) }));
  }, []);

  const saveChallengeResult = useCallback(() => {
    const cur = sessionRef.current;
    const ch = cur.challenge;
    if (ch.savedLogId) return;
    const id = uid();
    const record = buildChallengeLogRecord(ch, {
      id,
      date: cur.lockedDate || todayKey(),
      loggedAt: new Date().toISOString(),
      defaultTitle: t.focus.challengeDefaultTitle,
    });
    mutate((s) => addFocusChallengeLog(s, record));
    setSession((prev) => ({
      ...prev,
      challenge: { ...prev.challenge, savedLogId: id },
    }));
  }, [mutate, t.focus.challengeDefaultTitle]);

  const rematchChallenge = useCallback(() => {
    setSession((prev) => ({ ...prev, challenge: applyRematchChallenge(prev.challenge) }));
  }, []);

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
          state.settings.focusLastChallengeSetup ?? prev.challenge.setup,
          state.profile?.name,
        ),
      };
    });
  }, [state.settings.focusLastChallengeSetup, state.profile?.name]);

  const value = useMemo<FocusContextValue>(() => ({
    session, focusActive: session.active, wakeLockActive, enterFocusMode, launchTabataInFocus, launchCountdownInFocus,
    requestExitFocusMode, toggleTool, closeTool, setToolSize, setHalfHeightPx, setTimerMode, toggleMute, toggleAutoRest,
    toggleStopwatch, resetStopwatch, selectCountdownPreset, toggleCountdown, resetCountdown, addCountdownPreset,
    removeCountdownPreset, triggerAutoRest, lastStopEarly, registerFlexRunner, startFlexibleTabata,
    syncFlexibleTabataAfterItemsChange, toggleFlexibleTabata, skipFlexibleTabataPhase, stopEarlyFlexibleTabata,
    clearFlexibleTabata, setTabataConfig, tabataSetupOpen, setTabataSetupOpen, toggleTabata, resetTabata,
    skipTabataPhase, saveTabataPreset, deleteTabataPreset, applyTabataPreset, incrementCounter, setCounterMode,
    addCounterEntry, removeCounterEntry, resetCounter, setCounterNote, saveAndNewCounter, updateChallengeSetup,
    startChallenge, selectChallengeParticipant, logChallengeValue, undoLastChallengeAttempt, toggleChallengeTimed,
    resetChallengeTimedClock, stepChallengeTimedCursor, editChallengeTimedSlot, endChallenge, setChallengeResultsMeta,
    saveChallengeResult, rematchChallenge, newChallengeSetup,
  }), [
    session, wakeLockActive, enterFocusMode, launchTabataInFocus, launchCountdownInFocus, requestExitFocusMode,
    toggleTool, closeTool, setToolSize, setHalfHeightPx, setTimerMode, toggleMute, toggleAutoRest, toggleStopwatch,
    resetStopwatch, selectCountdownPreset, toggleCountdown, resetCountdown, addCountdownPreset, removeCountdownPreset,
    triggerAutoRest, lastStopEarly, registerFlexRunner, startFlexibleTabata, syncFlexibleTabataAfterItemsChange,
    toggleFlexibleTabata, skipFlexibleTabataPhase, stopEarlyFlexibleTabata, clearFlexibleTabata, setTabataConfig,
    tabataSetupOpen, setTabataSetupOpen, toggleTabata, resetTabata, skipTabataPhase, saveTabataPreset,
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
