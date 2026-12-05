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
  writeFocusSession,
  type FocusSessionState,
  type FocusToolId,
  type FocusToolSize,
} from '../storage/focusSession';
import type { FocusChallengeSetup, FocusTabataPreset, FocusWidgetId, PrepExerciseItem } from '../types';
import { isAndroidApp } from '../utils/android';
import { playCountdownBeep, playWorkEndChime, playWorkStartBell, unlockFocusAudio } from '../utils/focusAudio';
import {
  disableFocusDnd,
  enableFocusDnd,
  startFocusPinning,
  stopFocusPinning,
} from '../utils/focusNative';
import { DEFAULT_FOCUS_WIDGETS } from './appStorage';
import { upsertLivePrepLog } from './actions';
import {
  advanceTurnIndex,
  createInitialChallengeSession,
  defaultRankingRuleForMode,
  evaluateChallengeStandings,
  getChallengeTimedElapsedMs,
  shouldAutoFinishChallenge,
} from '../utils/focusChallenge';
import {
  clampEarlyStartSeconds,
  getCountdownRemainingMs,
  getFlexTabataRemainingMs,
  getStopwatchElapsedMs,
  getTabataRemainingMs,
  isAnyTimerRunning,
  nextFlexibleTabataStep,
  nextTabataStep,
  reconcileFlexibleTabata,
  reconcileTimers,
  stopEarlyFlexibleTabataState,
  type FlexibleTabataBlockTarget,
  type FlexibleTabataState,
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
    const restored = readFocusSession(
      selectedDate || todayKey(),
      state.settings.focusLastChallengeSetup,
      state.profile?.name,
    );
    return (
      restored ??
      createDefaultFocusSession(
        selectedDate || todayKey(),
        state.settings.focusLastChallengeSetup,
        state.profile?.name,
      )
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

  // Clear Focus session state if onboarding was reset (wipeStorage already removed localStorage).
  const onboardingDone = Boolean(state.profile?.onboardingCompleted);
  const [seenOnboarding, setSeenOnboarding] = useState(onboardingDone);
  if (seenOnboarding !== onboardingDone) {
    setSeenOnboarding(onboardingDone);
    if (!onboardingDone && session.active) {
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

  const anyRunning =
    session.active &&
    (isAnyTimerRunning(session.timer) || session.challenge.timedStartedAt !== null);

  useEffect(() => {
    wakeRef.current?.setActive(anyRunning);
  }, [anyRunning]);

  const [tabataSetupOpen, setTabataSetupOpen] = useState(false);

  // Audio cue tracking refs (never fire twice for the same second/phase).
  const lastCdBeepRef = useRef<number | null>(null);
  const lastTabataBeepRef = useRef<string | null>(null);
  const lastTabataBellRef = useRef<string | null>(null);
  const lastFlexBeepRef = useRef<string | null>(null);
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

  // Animation frame loop + visibilitychange reconciliation when timers run.
  useEffect(() => {
    if (!anyRunning) return;
    let raf = 0;

    const tick = () => {
      const now = Date.now();
      const cur = sessionRef.current;
      const timer = cur.timer;

      // Countdown 3-2-1 warning beeps
      if (timer.cdEndAt !== null) {
        const rem = getCountdownRemainingMs(timer, now);
        if (rem > 0) {
          const sec = Math.ceil(rem / 1000);
          if (sec >= 1 && sec <= 3 && lastCdBeepRef.current !== sec) {
            lastCdBeepRef.current = sec;
            playCountdownBeep(timer.muted);
          }
        }
      } else {
        lastCdBeepRef.current = null;
      }

      // Tabata countdown beeps & early-start bell (PREP and REST only; never during WORK)
      if (timer.tabataEndAt !== null && (timer.tabataPhase === 'PREP' || timer.tabataPhase === 'REST')) {
        const rem = getTabataRemainingMs(timer, now);
        if (rem > 0) {
          const L = clampEarlyStartSeconds(timer.tabataConfig.earlyStartSeconds);
          const phaseSec = timer.tabataPhase === 'PREP' ? timer.tabataConfig.prepSeconds : timer.tabataConfig.restSeconds;
          const sec = Math.ceil(rem / 1000);
          const beepKey = `${timer.tabataPhase}:${timer.tabataRound}:${sec}`;
          if (sec >= L + 1 && sec <= L + 3 && sec <= phaseSec && lastTabataBeepRef.current !== beepKey) {
            lastTabataBeepRef.current = beepKey;
            playCountdownBeep(timer.muted);
          }
          const bellKey = `${timer.tabataPhase}:${timer.tabataRound}`;
          if (L > 0 && sec <= L && lastTabataBellRef.current !== bellKey) {
            lastTabataBellRef.current = bellKey;
            playWorkStartBell(timer.muted);
          }
        }
      } else if (timer.tabataEndAt === null) {
        lastTabataBeepRef.current = null;
        lastTabataBellRef.current = null;
      }

      // Flexible Tabata 3-2-1 countdown beeps during PREP and REST
      if (timer.flexTabata?.endAt !== null && (timer.flexTabata?.phase === 'PREP' || timer.flexTabata?.phase === 'REST')) {
        const rem = getFlexTabataRemainingMs(timer.flexTabata, now);
        if (rem > 0) {
          const sec = Math.ceil(rem / 1000);
          const beepKey = `flex:${timer.flexTabata.phase}:${timer.flexTabata.stepIndex}:${sec}`;
          if (sec >= 1 && sec <= 3 && lastFlexBeepRef.current !== beepKey) {
            lastFlexBeepRef.current = beepKey;
            playCountdownBeep(timer.muted);
          }
        }
      } else if (!timer.flexTabata?.endAt) {
        lastFlexBeepRef.current = null;
      }

      const reconciled = reconcileTimers(timer, now);
      const flexRec = timer.flexTabata ? reconcileFlexibleTabata(timer.flexTabata, now) : null;

      if (reconciled.countdownFinished || reconciled.tabataPhaseChanged || flexRec?.changed) {
        if (reconciled.countdownFinished) {
          lastCdBeepRef.current = null;
          playWorkEndChime(timer.muted);
        }
        if (reconciled.tabataPhaseChanged) {
          lastTabataBeepRef.current = null;
          if (reconciled.tabataWorkEnded || reconciled.tabataFinished) {
            playWorkEndChime(timer.muted);
          } else if (reconciled.tabataEnteredWorkFrom) {
            const L = clampEarlyStartSeconds(timer.tabataConfig.earlyStartSeconds);
            const bellKey = `${reconciled.tabataEnteredWorkFrom.phase}:${reconciled.tabataEnteredWorkFrom.round}`;
            if (L === 0 || lastTabataBellRef.current !== bellKey) {
              lastTabataBellRef.current = bellKey;
              playWorkStartBell(timer.muted);
            }
          }
        }
        if (flexRec?.changed) {
          lastFlexBeepRef.current = null;
          if (flexRec.workEnded || flexRec.finished || flexRec.pausedForReps) {
            playWorkEndChime(timer.muted);
          } else if (flexRec.enteredWork) {
            playWorkStartBell(timer.muted);
          }
          if (flexRec.completedWorkSteps.length > 0 && timer.flexTabata) {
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
      raf = window.requestAnimationFrame(tick);
    };

    emitClock(Date.now());
    raf = window.requestAnimationFrame(tick);

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      const cur = sessionRef.current;
      const res = reconcileTimers(cur.timer, now);
      const flexRec = cur.timer.flexTabata ? reconcileFlexibleTabata(cur.timer.flexTabata, now) : null;
      if (res.countdownFinished || res.tabataPhaseChanged || flexRec?.changed) {
        if (res.countdownFinished || res.tabataWorkEnded || res.tabataFinished || flexRec?.workEnded || flexRec?.finished || flexRec?.pausedForReps) {
          playWorkEndChime(cur.timer.muted);
        } else if (res.tabataEnteredWorkFrom) {
          const bellKey = `${res.tabataEnteredWorkFrom.phase}:${res.tabataEnteredWorkFrom.round}`;
          if (lastTabataBellRef.current !== bellKey) {
            lastTabataBellRef.current = bellKey;
            playWorkStartBell(cur.timer.muted);
          }
        } else if (flexRec?.enteredWork) {
          playWorkStartBell(cur.timer.muted);
        }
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
      window.cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [anyRunning, applyFlexStepMarks]);

  const activateNativeDistractionBlocking = useCallback(() => {
    if (!isAndroidApp()) return;
    if (state.settings.focusMode?.androidDnd) void enableFocusDnd();
    if (state.settings.focusMode?.androidPinScreen) void startFocusPinning();
  }, [state.settings.focusMode?.androidDnd, state.settings.focusMode?.androidPinScreen]);

  const enterFocusMode = useCallback(() => {
    const day = selectedDate || todayKey();
    setActiveTab('training');
    setSelectedDate(day);
    setTabataSetupOpen(false);
    activateNativeDistractionBlocking();
    setSession((prev) => ({
      ...createDefaultFocusSession(day, state.settings.focusLastChallengeSetup, state.profile?.name),
      // Preserve mute/autoRest/presets preferences if already customized in session, while ensuring tools start hidden.
      timer: {
        ...prev.timer,
        swStartedAt: null,
        swAccumMs: 0,
        cdEndAt: null,
        cdRemainingMs: prev.timer.cdDurationMs,
        tabataEndAt: null,
        tabataPhase: 'IDLE',
        tabataRound: 1,
        tabataRemainingMs: prev.timer.tabataConfig.prepSeconds * 1000,
        flexTabata: null,
      },
      active: true,
      lockedDate: day,
      toolOpen: { timer: false, counter: false, challenge: false },
    }));
  }, [selectedDate, setActiveTab, setSelectedDate, activateNativeDistractionBlocking, state.settings.focusLastChallengeSetup, state.profile?.name]);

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
      setSession((prev) => ({
        ...createDefaultFocusSession(day, state.settings.focusLastChallengeSetup, state.profile?.name),
        active: true,
        lockedDate: day,
        toolOpen: { timer: timerEnabled, counter: false, challenge: false },
        toolSize: { ...prev.toolSize, timer: 'HALF' },
        timer: {
          ...prev.timer,
          mode: 'TABATA',
          tabataConfig: nextCfg,
          tabataPhase: 'IDLE',
          tabataRound: 1,
          tabataRemainingMs: (nextCfg.prepSeconds > 0 ? nextCfg.prepSeconds : nextCfg.workSeconds) * 1000,
          tabataEndAt: null,
          flexTabata: null,
        },
      }));
    },
    [selectedDate, setActiveTab, setSelectedDate, activateNativeDistractionBlocking, enabledWidgets, state.settings.focusLastChallengeSetup, state.profile?.name],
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
    setSession((prev) => {
      const tmr = prev.timer;
      if (tmr.swStartedAt !== null) {
        return {
          ...prev,
          timer: {
            ...tmr,
            swAccumMs: getStopwatchElapsedMs(tmr, now),
            swStartedAt: null,
          },
        };
      }
      return {
        ...prev,
        timer: {
          ...tmr,
          swStartedAt: now,
        },
      };
    });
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
    lastCdBeepRef.current = null;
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
    setSession((prev) => {
      const tmr = prev.timer;
      if (tmr.cdEndAt !== null) {
        return {
          ...prev,
          timer: {
            ...tmr,
            cdRemainingMs: getCountdownRemainingMs(tmr, now),
            cdEndAt: null,
          },
        };
      }
      const rem = tmr.cdRemainingMs > 0 ? tmr.cdRemainingMs : tmr.cdDurationMs;
      return {
        ...prev,
        timer: {
          ...tmr,
          cdRemainingMs: rem,
          cdEndAt: now + rem,
        },
      };
    });
  }, []);

  const resetCountdown = useCallback(() => {
    lastCdBeepRef.current = null;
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
        const current = s.settings.focusTimerPresets ?? [30, 60, 120];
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
        const current = s.settings.focusTimerPresets ?? [30, 60, 120];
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
    lastCdBeepRef.current = null;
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
    ) => {
      const analysis = extractNextFlexibleTabataRun(items, startExerciseIndex);
      if (analysis.kind === 'COMPLETE') return;
      unlockFocusAudio();
      const now = Date.now();
      lastFlexBeepRef.current = null;
      emitClock(now);

      if (analysis.kind === 'WAIT_REPS') {
        if (!analysis.nextTimeStep) return;
        const pausedState: FlexibleTabataState = {
          sourceKey,
          blockTarget,
          logId,
          steps: [],
          stepIndex: 0,
          phase: 'PAUSED_FOR_REPS',
          remainingMs: 0,
          endAt: null,
          prepSeconds,
          hasFollowingReps: true,
        };
        setSession((prev) => {
          if (!prev.active || !enabledWidgets.includes('timer')) return prev;
          const wasOpen = prev.toolOpen.timer;
          return {
            ...prev,
            toolOpen: { ...prev.toolOpen, timer: true },
            toolSize: { ...prev.toolSize, timer: wasOpen ? prev.toolSize.timer : 'STRIP' },
            timer: {
              ...prev.timer,
              mode: 'COUNTDOWN',
              autoRest: true,
              tabataEndAt: null,
              flexTabata: pausedState,
            },
          };
        });
        return;
      }

      const init: FlexibleTabataState = {
        sourceKey,
        blockTarget,
        logId,
        steps: analysis.steps,
        stepIndex: 0,
        phase: 'IDLE',
        remainingMs: 0,
        endAt: null,
        prepSeconds,
        hasFollowingReps: analysis.hasFollowingReps,
      };
      const first = nextFlexibleTabataStep(init);
      const runningState: FlexibleTabataState = {
        ...init,
        phase: first.phase,
        stepIndex: first.stepIndex,
        remainingMs: first.durationMs,
        endAt: first.durationMs > 0 ? now + first.durationMs : null,
      };
      const curMuted = sessionRef.current.timer.muted;
      if (first.phase === 'WORK') playWorkStartBell(curMuted);

      setSession((prev) => {
        if (!prev.active || !enabledWidgets.includes('timer')) return prev;
        const wasOpen = prev.toolOpen.timer;
        return {
          ...prev,
          toolOpen: { ...prev.toolOpen, timer: true },
          toolSize: { ...prev.toolSize, timer: wasOpen ? prev.toolSize.timer : 'HALF' },
          timer: {
            ...prev.timer,
            mode: 'TABATA',
            cdEndAt: null,
            tabataEndAt: null,
            flexTabata: runningState,
          },
        };
      });
    },
    [enabledWidgets],
  );

  const startFlexibleTabata = useCallback(
    (opts: {
      sourceKey: string;
      items: PrepExerciseItem[];
      blockTarget?: FlexibleTabataBlockTarget;
      logId?: string;
      startExerciseIndex?: number;
      prepSeconds?: number;
    }) => {
      if (isCoach) return;
      const cur = sessionRef.current;
      if (!cur.active || !enabledWidgets.includes('timer')) return;
      beginFlexRun(
        opts.sourceKey,
        opts.items,
        opts.blockTarget,
        opts.prepSeconds ?? 10,
        opts.logId,
        opts.startExerciseIndex,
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
    setSession((prev) => {
      const flex = prev.timer.flexTabata;
      if (!flex) return prev;
      if (flex.endAt !== null) {
        lastFlexBeepRef.current = null;
        return {
          ...prev,
          timer: {
            ...prev.timer,
            flexTabata: { ...flex, remainingMs: getFlexTabataRemainingMs(flex, now), endAt: null },
          },
        };
      }
      if (flex.phase === 'IDLE' || flex.phase === 'DONE') {
        lastFlexBeepRef.current = null;
        const first = nextFlexibleTabataStep({ ...flex, phase: 'IDLE' });
        if (first.phase === 'WORK') playWorkStartBell(prev.timer.muted);
        return {
          ...prev,
          timer: {
            ...prev.timer,
            flexTabata: {
              ...flex,
              phase: first.phase,
              stepIndex: first.stepIndex,
              remainingMs: first.durationMs,
              endAt: first.durationMs > 0 ? now + first.durationMs : null,
            },
          },
        };
      }
      const rem = Math.max(1, flex.remainingMs);
      return {
        ...prev,
        timer: {
          ...prev.timer,
          flexTabata: { ...flex, remainingMs: rem, endAt: now + rem },
        },
      };
    });
  }, []);

  const skipFlexibleTabataPhase = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    lastFlexBeepRef.current = null;
    emitClock(now);
    const cur = sessionRef.current;
    const flex = cur.timer.flexTabata;
    if (!flex || flex.phase === 'IDLE' || flex.phase === 'DONE' || flex.phase === 'PAUSED_FOR_REPS') return;
    const step = nextFlexibleTabataStep(flex);
    const wasRunning = flex.endAt !== null;
    if (step.phase === 'DONE' || step.phase === 'PAUSED_FOR_REPS') {
      playWorkEndChime(cur.timer.muted);
    } else if (step.phase === 'WORK') {
      playWorkStartBell(cur.timer.muted);
    }
    const nextFlex: FlexibleTabataState = {
      ...flex,
      phase: step.phase,
      stepIndex: step.stepIndex,
      remainingMs: step.durationMs,
      endAt: step.phase !== 'DONE' && step.phase !== 'PAUSED_FOR_REPS' && wasRunning ? now + step.durationMs : null,
    };
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        flexTabata: nextFlex,
        ...(step.phase === 'PAUSED_FOR_REPS' ? { mode: 'COUNTDOWN' as const, autoRest: true } : {}),
      },
    }));
  }, []);

  const stopEarlyFlexibleTabata = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    lastFlexBeepRef.current = null;
    emitClock(now);
    const cur = sessionRef.current;
    const flex = cur.timer.flexTabata;
    if (!flex) return;
    const res = stopEarlyFlexibleTabataState(flex, now);
    if (!res) return;
    playWorkEndChime(cur.timer.muted);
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
    lastFlexBeepRef.current = null;
    setSession((prev) => ({
      ...prev,
      timer: { ...prev.timer, flexTabata: null },
    }));
  }, []);

  const setTabataConfig = useCallback((config: FocusTabataConfig) => {
    const safe: FocusTabataConfig = {
      workSeconds: Math.max(1, Math.round(config.workSeconds)),
      restSeconds: Math.max(0, Math.round(config.restSeconds)),
      rounds: Math.max(1, Math.round(config.rounds)),
      prepSeconds: Math.max(0, Math.round(config.prepSeconds)),
      earlyStartSeconds: clampEarlyStartSeconds(config.earlyStartSeconds),
    };
    lastTabataBeepRef.current = null;
    lastTabataBellRef.current = null;
    setSession((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        tabataConfig: safe,
        tabataPhase: 'IDLE',
        tabataRound: 1,
        tabataRemainingMs: (safe.prepSeconds > 0 ? safe.prepSeconds : safe.workSeconds) * 1000,
        tabataEndAt: null,
      },
    }));
  }, []);

  const toggleTabata = useCallback(() => {
    setTabataSetupOpen(false);
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setSession((prev) => {
      const tmr = prev.timer;
      if (tmr.tabataEndAt !== null) {
        lastTabataBeepRef.current = null;
        lastTabataBellRef.current = null;
        return {
          ...prev,
          timer: {
            ...tmr,
            tabataRemainingMs: getTabataRemainingMs(tmr, now),
            tabataEndAt: null,
          },
        };
      }
      if (tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') {
        lastTabataBeepRef.current = null;
        lastTabataBellRef.current = null;
        const first = nextTabataStep('IDLE', 1, tmr.tabataConfig);
        if (first.phase === 'WORK') {
          playWorkStartBell(tmr.muted);
        }
        return {
          ...prev,
          timer: {
            ...tmr,
            tabataPhase: first.phase,
            tabataRound: first.round,
            tabataRemainingMs: first.durationMs,
            tabataEndAt: now + first.durationMs,
          },
        };
      }
      const rem = Math.max(1, tmr.tabataRemainingMs);
      return {
        ...prev,
        timer: {
          ...tmr,
          tabataRemainingMs: rem,
          tabataEndAt: now + rem,
        },
      };
    });
  }, []);

  const resetTabata = useCallback(() => {
    setTabataSetupOpen(false);
    lastTabataBeepRef.current = null;
    lastTabataBellRef.current = null;
    setSession((prev) => {
      const cfg = prev.timer.tabataConfig;
      return {
        ...prev,
        timer: {
          ...prev.timer,
          tabataPhase: 'IDLE',
          tabataRound: 1,
          tabataRemainingMs: (cfg.prepSeconds > 0 ? cfg.prepSeconds : cfg.workSeconds) * 1000,
          tabataEndAt: null,
        },
      };
    });
  }, []);

  const skipTabataPhase = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    lastTabataBeepRef.current = null;
    lastTabataBellRef.current = null;
    emitClock(now);
    setSession((prev) => {
      const tmr = prev.timer;
      if (tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') return prev;
      const step = nextTabataStep(tmr.tabataPhase, tmr.tabataRound, tmr.tabataConfig);
      const wasRunning = tmr.tabataEndAt !== null;
      if (step.phase === 'DONE') {
        playWorkEndChime(tmr.muted);
      }
      return {
        ...prev,
        timer: {
          ...tmr,
          tabataPhase: step.phase,
          tabataRound: step.round,
          tabataRemainingMs: step.durationMs,
          tabataEndAt: step.phase !== 'DONE' && wasRunning ? now + step.durationMs : null,
        },
      };
    });
  }, []);

  const saveTabataPreset = useCallback(
    (name: string, config: FocusTabataConfig) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const preset: FocusTabataPreset = {
        id: uid(),
        name: trimmed,
        workSeconds: Math.max(1, Math.round(config.workSeconds)),
        restSeconds: Math.max(0, Math.round(config.restSeconds)),
        rounds: Math.max(1, Math.round(config.rounds)),
        prepSeconds: Math.max(0, Math.round(config.prepSeconds)),
        earlyStartSeconds: clampEarlyStartSeconds(config.earlyStartSeconds),
      };
      mutate((s) => ({
        ...s,
        settings: {
          ...s.settings,
          focusTabataPresets: [...(s.settings.focusTabataPresets ?? []), preset],
        },
      }));
    },
    [mutate],
  );

  const deleteTabataPreset = useCallback(
    (id: string) => {
      mutate((s) => ({
        ...s,
        settings: {
          ...s.settings,
          focusTabataPresets: (s.settings.focusTabataPresets ?? []).filter((p) => p.id !== id),
        },
      }));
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

  // ---- Counter actions ----
  const incrementCounter = useCallback((delta = 1) => {
    setSession((prev) => ({
      ...prev,
      counter: {
        ...prev.counter,
        count: Math.max(0, prev.counter.count + delta),
      },
    }));
  }, []);

  const resetCounter = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      counter: { ...prev.counter, count: 0 },
    }));
  }, []);

  const setCounterNote = useCallback((note: string) => {
    setSession((prev) => ({
      ...prev,
      counter: { ...prev.counter, note },
    }));
  }, []);

  const saveAndNewCounter = useCallback(
    (noteOverride?: string) => {
      const cur = sessionRef.current;
      const note = (noteOverride ?? cur.counter.note).trim();
      const log = {
        id: uid(),
        date: cur.lockedDate || todayKey(),
        loggedAt: new Date().toISOString(),
        count: cur.counter.count,
        ...(note ? { note } : {}),
      };
      mutate((s) => addFocusCounterLog(s, log));
      setSession((prev) => ({
        ...prev,
        counter: { count: 0, note: '' },
      }));
    },
    [mutate],
  );

  // ---- Challenge actions ----
  const updateChallengeSetup = useCallback(
    (updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => {
      setSession((prev) => {
        const nextSetup = updater(prev.challenge.setup);
        return {
          ...prev,
          challenge: {
            ...prev.challenge,
            setup: nextSetup,
          },
        };
      });
    },
    [],
  );

  const startChallenge = useCallback(() => {
    const cur = sessionRef.current;
    const cleanParticipants = cur.challenge.setup.participants
      .map((p, idx) => ({ id: p.id, name: p.name.trim() || `Athlete ${idx + 1}` }))
      .filter((p) => p.name.length > 0);
    const setup: FocusChallengeSetup = {
      ...cur.challenge.setup,
      participants: cleanParticipants.length
        ? cleanParticipants
        : createInitialChallengeSession(undefined, state.profile?.name).setup.participants,
      rankingRule: cur.challenge.setup.rankingRule ?? defaultRankingRuleForMode(cur.challenge.setup.mode),
    };
    mutate((s) => ({
      ...s,
      settings: { ...s.settings, focusLastChallengeSetup: setup },
    }));
    const attemptsByParticipant: Record<string, number[]> = {};
    for (const p of setup.participants) attemptsByParticipant[p.id] = [];
    setSession((prev) => ({
      ...prev,
      challenge: {
        ...prev.challenge,
        step: 'LIVE',
        setup,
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
    }));
  }, [mutate, state.profile?.name]);

  const selectChallengeParticipant = useCallback((index: number) => {
    setSession((prev) => {
      if (prev.challenge.timedStartedAt !== null) return prev;
      return {
        ...prev,
        challenge: {
          ...prev.challenge,
          activeParticipantIndex: Math.max(0, Math.min(prev.challenge.setup.participants.length - 1, index)),
          // Return to live slot if selecting a participant while inspecting a past timed slot
          timedCursor: prev.challenge.timedEntries.length,
          timedAccumMs: 0,
          timedStartedAt: null,
        },
      };
    });
  }, []);

  const logChallengeValue = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    setSession((prev) => {
      const ch = prev.challenge;
      if (ch.step !== 'LIVE' || !ch.setup.participants.length) return prev;
      const idx = Math.max(0, Math.min(ch.setup.participants.length - 1, ch.activeParticipantIndex));
      const participant = ch.setup.participants[idx];
      const existing = ch.attemptsByParticipant[participant.id] ?? [];
      if (
        ch.setup.mode === 'FIXED_ATTEMPTS' &&
        typeof ch.setup.fixedAttemptsCount === 'number' &&
        existing.length >= ch.setup.fixedAttemptsCount
      ) {
        return prev;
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
        ...prev,
        challenge: {
          ...ch,
          attemptsByParticipant: nextAttempts,
          activeParticipantIndex: nextIndex,
          step: finished ? 'RESULTS' : 'LIVE',
        },
      };
    });
  }, []);

  const undoLastChallengeAttempt = useCallback(() => {
    setSession((prev) => {
      const ch = prev.challenge;
      const participants = ch.setup.participants;
      if (!participants.length) return prev;
      // In turn-based mode, undo the previous participant's latest attempt if current hasn't gone yet, or current's if free order.
      let targetIdx = ch.activeParticipantIndex;
      if (ch.setup.orderMode === 'TURN_BASED') {
        const prevIdx = (ch.activeParticipantIndex - 1 + participants.length) % participants.length;
        if ((ch.attemptsByParticipant[participants[prevIdx].id] ?? []).length > 0) {
          targetIdx = prevIdx;
        }
      }
      const target = participants[targetIdx];
      const list = ch.attemptsByParticipant[target.id] ?? [];
      if (!list.length) {
        // Fallback: find any last participant with attempts
        const fallbackIdx = [...participants]
          .reverse()
          .findIndex((p) => (ch.attemptsByParticipant[p.id] ?? []).length > 0);
        if (fallbackIdx < 0) return prev;
        targetIdx = participants.length - 1 - fallbackIdx;
      }
      const p = participants[targetIdx];
      const arr = ch.attemptsByParticipant[p.id] ?? [];
      if (!arr.length) return prev;
      return {
        ...prev,
        challenge: {
          ...ch,
          attemptsByParticipant: {
            ...ch.attemptsByParticipant,
            [p.id]: arr.slice(0, -1),
          },
          activeParticipantIndex: targetIdx,
        },
      };
    });
  }, []);

  const toggleChallengeTimed = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setSession((prev) => {
      const ch = prev.challenge;
      if (ch.step !== 'LIVE' || ch.setup.mode !== 'TIMED' || !ch.setup.participants.length) return prev;
      if (ch.timedStartedAt !== null) {
        // Stop -> record immediately!
        const elapsedMs = getChallengeTimedElapsedMs(ch, now);
        const seconds = Number((elapsedMs / 1000).toFixed(2));
        if (ch.timedCursor < ch.timedEntries.length) {
          // Re-record an earlier slot in place
          const slot = ch.timedEntries[ch.timedCursor];
          const prevList = ch.attemptsByParticipant[slot.participantId] ?? [];
          const updatedList = prevList.map((v, i) => (i === slot.attemptIndex ? seconds : v));
          return {
            ...prev,
            challenge: {
              ...ch,
              attemptsByParticipant: {
                ...ch.attemptsByParticipant,
                [slot.participantId]: updatedList,
              },
              timedAccumMs: 0,
              timedStartedAt: null,
            },
          };
        }
        // Live slot: append new recorded time for active participant and advance turn
        const idx = Math.max(0, Math.min(ch.setup.participants.length - 1, ch.activeParticipantIndex));
        const participant = ch.setup.participants[idx];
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
          ...prev,
          challenge: {
            ...ch,
            attemptsByParticipant: nextAttempts,
            timedEntries: nextEntries,
            timedCursor: nextEntries.length,
            activeParticipantIndex: nextIdx,
            timedAccumMs: 0,
            timedStartedAt: null,
          },
        };
      }
      // Start stopwatch
      return {
        ...prev,
        challenge: {
          ...ch,
          timedAccumMs: 0,
          timedStartedAt: now,
        },
      };
    });
  }, []);

  const resetChallengeTimedClock = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      challenge: {
        ...prev.challenge,
        timedAccumMs: 0,
        timedStartedAt: null,
      },
    }));
  }, []);

  const stepChallengeTimedCursor = useCallback((delta: -1 | 1) => {
    setSession((prev) => {
      const ch = prev.challenge;
      if (ch.timedStartedAt !== null) return prev;
      const nextCursor = Math.max(0, Math.min(ch.timedEntries.length, ch.timedCursor + delta));
      return {
        ...prev,
        challenge: {
          ...ch,
          timedCursor: nextCursor,
          timedAccumMs: 0,
        },
      };
    });
  }, []);

  const editChallengeTimedSlot = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    const clean = Number(seconds.toFixed(2));
    setSession((prev) => {
      const ch = prev.challenge;
      if (ch.timedCursor < ch.timedEntries.length) {
        const slot = ch.timedEntries[ch.timedCursor];
        const prevList = ch.attemptsByParticipant[slot.participantId] ?? [];
        const updatedList = prevList.map((v, i) => (i === slot.attemptIndex ? clean : v));
        return {
          ...prev,
          challenge: {
            ...ch,
            attemptsByParticipant: {
              ...ch.attemptsByParticipant,
              [slot.participantId]: updatedList,
            },
            timedAccumMs: 0,
            timedStartedAt: null,
          },
        };
      }
      const idx = Math.max(0, Math.min(ch.setup.participants.length - 1, ch.activeParticipantIndex));
      const participant = ch.setup.participants[idx];
      if (!participant) return prev;
      const prevList = ch.attemptsByParticipant[participant.id] ?? [];
      const attemptIndex = prevList.length;
      const nextAttempts = {
        ...ch.attemptsByParticipant,
        [participant.id]: [...prevList, clean],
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
        ...prev,
        challenge: {
          ...ch,
          attemptsByParticipant: nextAttempts,
          timedEntries: nextEntries,
          timedCursor: nextEntries.length,
          activeParticipantIndex: nextIdx,
          timedAccumMs: 0,
          timedStartedAt: null,
        },
      };
    });
  }, []);

  const endChallenge = useCallback(() => {
    setSession((prev) => ({
      ...prev,
      challenge: {
        ...prev.challenge,
        step: 'RESULTS',
        timedStartedAt: null,
        timedAccumMs: 0,
      },
    }));
  }, []);

  const setChallengeResultsMeta = useCallback((patch: { title?: string; note?: string }) => {
    setSession((prev) => ({
      ...prev,
      challenge: {
        ...prev.challenge,
        ...(patch.title !== undefined ? { resultsTitle: patch.title } : {}),
        ...(patch.note !== undefined ? { resultsNote: patch.note } : {}),
      },
    }));
  }, []);

  const saveChallengeResult = useCallback(() => {
    const cur = sessionRef.current;
    const ch = cur.challenge;
    if (ch.savedLogId) return;
    const id = uid();
    const fallbackTitle = t.focus.challengeDefaultTitle;
    const title = ch.resultsTitle.trim() || fallbackTitle;
    const note = ch.resultsNote.trim() || undefined;
    const { ranked } = evaluateChallengeStandings(
      ch.setup.participants,
      ch.attemptsByParticipant,
      ch.setup.rankingRule,
      ch.setup.mode,
      ch.setup.targetNumber,
    );
    mutate((s) =>
      addFocusChallengeLog(s, {
        id,
        date: cur.lockedDate || todayKey(),
        loggedAt: new Date().toISOString(),
        title,
        mode: ch.setup.mode,
        rankingRule: ch.setup.rankingRule,
        results: ranked,
        note,
      }),
    );
    setSession((prev) => ({
      ...prev,
      challenge: { ...prev.challenge, savedLogId: id },
    }));
  }, [mutate, t.focus.challengeDefaultTitle]);

  const rematchChallenge = useCallback(() => {
    setSession((prev) => {
      const setup = prev.challenge.setup;
      const attemptsByParticipant: Record<string, number[]> = {};
      for (const p of setup.participants) attemptsByParticipant[p.id] = [];
      return {
        ...prev,
        challenge: {
          ...prev.challenge,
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
        },
      };
    });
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

  const value = useMemo<FocusContextValue>(
    () => ({
      session,
      focusActive: session.active,
      wakeLockActive,
      enterFocusMode,
      launchTabataInFocus,
      requestExitFocusMode,
      toggleTool,
      closeTool,
      setToolSize,
      setHalfHeightPx,
      setTimerMode,
      toggleMute,
      toggleAutoRest,
      toggleStopwatch,
      resetStopwatch,
      selectCountdownPreset,
      toggleCountdown,
      resetCountdown,
      addCountdownPreset,
      removeCountdownPreset,
      triggerAutoRest,
      lastStopEarly,
      registerFlexRunner,
      startFlexibleTabata,
      syncFlexibleTabataAfterItemsChange,
      toggleFlexibleTabata,
      skipFlexibleTabataPhase,
      stopEarlyFlexibleTabata,
      clearFlexibleTabata,
      setTabataConfig,
      tabataSetupOpen,
      setTabataSetupOpen,
      toggleTabata,
      resetTabata,
      skipTabataPhase,
      saveTabataPreset,
      deleteTabataPreset,
      applyTabataPreset,
      incrementCounter,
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
    }),
    [
      session,
      wakeLockActive,
      enterFocusMode,
      launchTabataInFocus,
      requestExitFocusMode,
      toggleTool,
      closeTool,
      setToolSize,
      setHalfHeightPx,
      setTimerMode,
      toggleMute,
      toggleAutoRest,
      toggleStopwatch,
      resetStopwatch,
      selectCountdownPreset,
      toggleCountdown,
      resetCountdown,
      addCountdownPreset,
      removeCountdownPreset,
      triggerAutoRest,
      lastStopEarly,
      registerFlexRunner,
      startFlexibleTabata,
      syncFlexibleTabataAfterItemsChange,
      toggleFlexibleTabata,
      skipFlexibleTabataPhase,
      stopEarlyFlexibleTabata,
      clearFlexibleTabata,
      setTabataConfig,
      tabataSetupOpen,
      setTabataSetupOpen,
      toggleTabata,
      resetTabata,
      skipTabataPhase,
      saveTabataPreset,
      deleteTabataPreset,
      applyTabataPreset,
      incrementCounter,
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
    ],
  );

  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

export function useFocus(): FocusContextValue {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error('useFocus must be used inside <FocusProvider>');
  return ctx;
}
