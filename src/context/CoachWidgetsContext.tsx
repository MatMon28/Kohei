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
import type { CoachAthlete, CoachWidgetId, FocusChallengeSetup } from '../types';
import type { FocusToolSize } from '../storage/focusSession';
import { todayKey } from '../utils/dates';
import { playWorkEndChime, playWorkStartBell, unlockFocusAudio } from '../utils/focusAudio';
import {
  createInitialChallengeSession,
  defaultRankingRuleForMode,
  type FocusChallengeSessionState,
} from '../utils/focusChallenge';
import {
  applyEndChallenge,
  applyEditChallengeTimedSlot,
  applyIncrementCounter,
  applyLogChallengeValue,
  applyRematchChallenge,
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
  createInitialTimerState,
  isAnyTimerRunning,
  reconcileTimers,
  type FocusTabataConfig,
  type FocusTimerMode,
  type FocusTimerState,
} from '../utils/focusTimers';
import { createWakeLockController, type WakeLockController } from '../utils/focusWakeLock';
import { uid } from '../utils/ids';
import { fmt } from '../utils/search';
import { addFocusChallengeLog, addFocusCounterLog } from './actions';
import { useApp } from './AppContext';

const COACH_WIDGETS_KEY = 'kohei_coach_widgets';
export type CoachTimerSlot = 'timer1' | 'timer2';

interface CoachWidgetsPersistedState {
  open: Record<CoachWidgetId, boolean>;
  sizes: Record<CoachWidgetId, FocusToolSize>;
  timer1: FocusTimerState;
  timer2: FocusTimerState;
  counter: { count: number; note: string };
  challenge: FocusChallengeSessionState;
}

const clockListeners = new Set<() => void>();
let coachNowMs = Date.now();
const subscribeClock = (listener: () => void) => {
  clockListeners.add(listener);
  return () => {
    clockListeners.delete(listener);
  };
};
const getClockSnapshot = () => coachNowMs;
const emitClock = (now: number) => {
  coachNowMs = now;
  clockListeners.forEach((l) => l());
};

export function useCoachWidgetsClock(): number {
  return useSyncExternalStore(subscribeClock, getClockSnapshot, getClockSnapshot);
}

function createDefaultWidgetsState(lastChallengeSetup?: FocusChallengeSetup): CoachWidgetsPersistedState {
  return {
    open: { timer1: false, timer2: false, counter: false, challenge: false },
    sizes: { timer1: 'STRIP', timer2: 'STRIP', counter: 'STRIP', challenge: 'HALF' },
    timer1: createInitialTimerState(),
    timer2: { ...createInitialTimerState(), mode: 'COUNTDOWN' },
    counter: { count: 0, note: '' },
    challenge: createInitialChallengeSession(lastChallengeSetup),
  };
}

function readPersistedWidgets(lastChallengeSetup?: FocusChallengeSetup): CoachWidgetsPersistedState {
  const defaults = createDefaultWidgetsState(lastChallengeSetup);
  try {
    const raw = localStorage.getItem(COACH_WIDGETS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CoachWidgetsPersistedState>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    const now = Date.now();
    const mergeTimer = (base: FocusTimerState, inc?: Partial<FocusTimerState>): FocusTimerState =>
      reconcileTimers(
        {
          ...base,
          ...(inc ?? {}),
          tabataConfig: { ...base.tabataConfig, ...(inc?.tabataConfig ?? {}) },
        },
        now,
      ).timer;

    return {
      open: {
        timer1: Boolean(parsed.open?.timer1),
        timer2: Boolean(parsed.open?.timer2),
        counter: Boolean(parsed.open?.counter),
        challenge: Boolean(parsed.open?.challenge),
      },
      sizes: {
        timer1: parsed.sizes?.timer1 ?? defaults.sizes.timer1,
        timer2: parsed.sizes?.timer2 ?? defaults.sizes.timer2,
        counter: parsed.sizes?.counter ?? defaults.sizes.counter,
        challenge: parsed.sizes?.challenge ?? defaults.sizes.challenge,
      },
      timer1: mergeTimer(defaults.timer1, parsed.timer1),
      timer2: mergeTimer(defaults.timer2, parsed.timer2),
      counter: {
        count: typeof parsed.counter?.count === 'number' ? parsed.counter.count : 0,
        note: typeof parsed.counter?.note === 'string' ? parsed.counter.note : '',
      },
      challenge: parsed.challenge
        ? {
            ...defaults.challenge,
            ...parsed.challenge,
            setup: {
              ...defaults.challenge.setup,
              ...(parsed.challenge.setup ?? {}),
              participants:
                Array.isArray(parsed.challenge.setup?.participants) && parsed.challenge.setup.participants.length
                  ? parsed.challenge.setup.participants
                  : defaults.challenge.setup.participants,
            },
            attemptsByParticipant: parsed.challenge.attemptsByParticipant ?? defaults.challenge.attemptsByParticipant,
            timedEntries: Array.isArray(parsed.challenge.timedEntries) ? parsed.challenge.timedEntries : [],
            timedCursor: typeof parsed.challenge.timedCursor === 'number' ? parsed.challenge.timedCursor : 0,
          }
        : defaults.challenge,
    };
  } catch {
    return defaults;
  }
}

interface CoachWidgetsContextValue {
  open: Record<CoachWidgetId, boolean>;
  sizes: Record<CoachWidgetId, FocusToolSize>;
  timer1: FocusTimerState;
  timer2: FocusTimerState;
  counter: { count: number; note: string };
  challenge: FocusChallengeSessionState;
  isTimer1Running: boolean;
  isTimer2Running: boolean;
  isCounterActive: boolean;
  isChallengeActive: boolean;

  toggleWidget: (id: CoachWidgetId) => void;
  openWidget: (id: CoachWidgetId) => void;
  closeWidget: (id: CoachWidgetId) => void;
  setWidgetSize: (id: CoachWidgetId, size: FocusToolSize) => void;

  setTimerMode: (slot: CoachTimerSlot, mode: FocusTimerMode) => void;
  toggleMute: (slot: CoachTimerSlot) => void;
  toggleStopwatch: (slot: CoachTimerSlot) => void;
  resetStopwatch: (slot: CoachTimerSlot) => void;
  selectCountdownPreset: (slot: CoachTimerSlot, seconds: number) => void;
  toggleCountdown: (slot: CoachTimerSlot) => void;
  resetCountdown: (slot: CoachTimerSlot) => void;
  addCountdownPreset: (seconds: number) => void;
  removeCountdownPreset: (seconds: number) => void;
  setTabataConfig: (slot: CoachTimerSlot, config: FocusTabataConfig) => void;
  toggleTabata: (slot: CoachTimerSlot) => void;
  resetTabata: (slot: CoachTimerSlot) => void;
  skipTabataPhase: (slot: CoachTimerSlot) => void;

  incrementCounter: (delta?: number) => void;
  resetCounter: () => void;
  setCounterNote: (note: string) => void;
  saveAndNewCounter: (noteOverride?: string) => void;

  updateChallengeSetup: (updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => void;
  loadChallengeFromGroup: (athletes: CoachAthlete[]) => void;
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

const CoachWidgetsContext = createContext<CoachWidgetsContextValue | null>(null);

export function CoachWidgetsProvider({ children }: { children: ReactNode }) {
  const { state, isCoach, mutate, selectedDate, t } = useApp();
  const [widgets, setWidgets] = useState<CoachWidgetsPersistedState>(() =>
    readPersistedWidgets(state.settings.focusLastChallengeSetup),
  );

  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    try {
      localStorage.setItem(COACH_WIDGETS_KEY, JSON.stringify(widgets));
    } catch { /* ignore */ }
  }, [widgets]);

  const needsSubsecondClock =
    isCoach &&
    (widgets.timer1.swStartedAt !== null ||
      widgets.timer2.swStartedAt !== null ||
      widgets.challenge.timedStartedAt !== null);
  const needsSecondClock =
    isCoach &&
    (needsSecondTimerClock(widgets.timer1) || needsSecondTimerClock(widgets.timer2));
  const anyRunning = needsSubsecondClock || needsSecondClock;

  const wakeRef = useRef<WakeLockController | null>(null);
  useEffect(() => {
    const ctrl = createWakeLockController(() => undefined);
    wakeRef.current = ctrl;
    return () => {
      ctrl.dispose();
      wakeRef.current = null;
    };
  }, []);
  useEffect(() => {
    wakeRef.current?.setActive(anyRunning);
  }, [anyRunning]);

  const widgetsRef = useRef(widgets);
  useLayoutEffect(() => {
    widgetsRef.current = widgets;
  });

  const audioRefs = useRef<{ timer1: TimerCueTracker; timer2: TimerCueTracker }>({
    timer1: createTimerCueTracker(),
    timer2: createTimerCueTracker(),
  });

  useEffect(() => {
    if (!needsSubsecondClock && !needsSecondClock) return;
    let raf = 0;
    let intervalId = 0;

    const processSlot = (slot: CoachTimerSlot, timer: FocusTimerState, now: number): FocusTimerState | null => {
      const res = stepTimerCuesAndReconcile(timer, audioRefs.current[slot], now);
      return res.countdownFinished || res.tabataPhaseChanged ? res.timer : null;
    };

    const tick = () => {
      const now = Date.now();
      const cur = widgetsRef.current;
      const next1 = processSlot('timer1', cur.timer1, now);
      const next2 = processSlot('timer2', cur.timer2, now);
      if (next1 || next2) {
        setWidgets((prev) => ({
          ...prev,
          timer1: next1 ? reconcileTimers(prev.timer1, now).timer : prev.timer1,
          timer2: next2 ? reconcileTimers(prev.timer2, now).timer : prev.timer2,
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

    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      const cur = widgetsRef.current;
      const r1 = reconcileTimerAudioOnVisibility(cur.timer1, audioRefs.current.timer1, now);
      const r2 = reconcileTimerAudioOnVisibility(cur.timer2, audioRefs.current.timer2, now);
      if (r1.countdownFinished || r1.tabataPhaseChanged || r2.countdownFinished || r2.tabataPhaseChanged) {
        setWidgets((prev) => ({
          ...prev,
          timer1: reconcileTimers(prev.timer1, now).timer,
          timer2: reconcileTimers(prev.timer2, now).timer,
        }));
      }
      emitClock(now);
    };

    document.addEventListener('visibilitychange', onVis);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (intervalId) window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [needsSubsecondClock, needsSecondClock]);

  const toggleWidget = useCallback((id: CoachWidgetId) => {
    setWidgets((prev) => ({ ...prev, open: { ...prev.open, [id]: !prev.open[id] } }));
  }, []);
  const openWidget = useCallback((id: CoachWidgetId) => {
    setWidgets((prev) => ({ ...prev, open: { ...prev.open, [id]: true } }));
  }, []);
  const closeWidget = useCallback((id: CoachWidgetId) => {
    setWidgets((prev) => ({ ...prev, open: { ...prev.open, [id]: false } }));
  }, []);
  const setWidgetSize = useCallback((id: CoachWidgetId, size: FocusToolSize) => {
    setWidgets((prev) => ({ ...prev, sizes: { ...prev.sizes, [id]: size } }));
  }, []);

  const updateTimer = useCallback((slot: CoachTimerSlot, fn: (timer: FocusTimerState) => FocusTimerState) => {
    setWidgets((prev) => ({ ...prev, [slot]: fn(prev[slot]) }));
  }, []);

  const setTimerMode = useCallback((slot: CoachTimerSlot, mode: FocusTimerMode) => {
    updateTimer(slot, (tmr) => ({ ...tmr, mode }));
  }, [updateTimer]);

  const toggleMute = useCallback((slot: CoachTimerSlot) => {
    updateTimer(slot, (tmr) => ({ ...tmr, muted: !tmr.muted }));
  }, [updateTimer]);

  const toggleStopwatch = useCallback((slot: CoachTimerSlot) => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    updateTimer(slot, (tmr) => applyToggleStopwatch(tmr, now));
  }, [updateTimer]);

  const resetStopwatch = useCallback((slot: CoachTimerSlot) => {
    updateTimer(slot, (tmr) => ({ ...tmr, swAccumMs: 0, swStartedAt: null }));
  }, [updateTimer]);

  const selectCountdownPreset = useCallback((slot: CoachTimerSlot, seconds: number) => {
    const durationMs = Math.max(1, Math.round(seconds)) * 1000;
    audioRefs.current[slot].cd = null;
    updateTimer(slot, (tmr) => ({ ...tmr, cdDurationMs: durationMs, cdRemainingMs: durationMs, cdEndAt: null }));
  }, [updateTimer]);

  const toggleCountdown = useCallback((slot: CoachTimerSlot) => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    updateTimer(slot, (tmr) => applyToggleCountdown(tmr, now));
  }, [updateTimer]);

  const resetCountdown = useCallback((slot: CoachTimerSlot) => {
    audioRefs.current[slot].cd = null;
    updateTimer(slot, (tmr) => ({ ...tmr, cdRemainingMs: tmr.cdDurationMs, cdEndAt: null }));
  }, [updateTimer]);

  const addCountdownPreset = useCallback((seconds: number) => {
    const clean = Math.max(1, Math.round(seconds));
    mutate((s) => {
      const current = s.settings.focusTimerPresets ?? [30, 60, 120];
      if (current.includes(clean)) return s;
      return { ...s, settings: { ...s.settings, focusTimerPresets: [...current, clean].sort((a, b) => a - b) } };
    });
  }, [mutate]);

  const removeCountdownPreset = useCallback((seconds: number) => {
    mutate((s) => {
      const current = s.settings.focusTimerPresets ?? [30, 60, 120];
      return { ...s, settings: { ...s.settings, focusTimerPresets: current.filter((v) => v !== seconds) } };
    });
  }, [mutate]);

  const setTabataConfig = useCallback((slot: CoachTimerSlot, config: FocusTabataConfig) => {
    resetTabataCueTracker(audioRefs.current[slot]);
    updateTimer(slot, (tmr) => applySetTabataConfig(tmr, config));
  }, [updateTimer]);

  const toggleTabata = useCallback((slot: CoachTimerSlot) => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    updateTimer(slot, (tmr) => {
      if (tmr.tabataEndAt !== null || tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') {
        resetTabataCueTracker(audioRefs.current[slot]);
      }
      return applyToggleTabata(tmr, now, playWorkStartBell);
    });
  }, [updateTimer]);

  const resetTabata = useCallback((slot: CoachTimerSlot) => {
    resetTabataCueTracker(audioRefs.current[slot]);
    updateTimer(slot, applyResetTabata);
  }, [updateTimer]);

  const skipTabataPhase = useCallback((slot: CoachTimerSlot) => {
    unlockFocusAudio();
    const now = Date.now();
    resetTabataCueTracker(audioRefs.current[slot]);
    emitClock(now);
    updateTimer(slot, (tmr) => applySkipTabataPhase(tmr, now, playWorkEndChime));
  }, [updateTimer]);

  // Counter
  const incrementCounter = useCallback((delta = 1) => {
    setWidgets((prev) => ({ ...prev, counter: applyIncrementCounter(prev.counter, delta) }));
  }, []);
  const resetCounter = useCallback(() => {
    setWidgets((prev) => ({ ...prev, counter: { ...prev.counter, count: 0 } }));
  }, []);
  const setCounterNote = useCallback((note: string) => {
    setWidgets((prev) => ({ ...prev, counter: { ...prev.counter, note } }));
  }, []);
  const saveAndNewCounter = useCallback((noteOverride?: string) => {
    const cur = widgetsRef.current.counter;
    if (cur.count <= 0) return;
    const log = buildCounterLogRecord(cur, {
      id: uid(),
      date: selectedDate || todayKey(),
      loggedAt: new Date().toISOString(),
      noteOverride,
    });
    mutate((s) => addFocusCounterLog(s, log));
    setWidgets((prev) => ({ ...prev, counter: { count: 0, note: '' } }));
  }, [mutate, selectedDate]);

  // Challenge
  const updateChallengeSetup = useCallback((updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => {
    setWidgets((prev) => ({
      ...prev,
      challenge: { ...prev.challenge, setup: updater(prev.challenge.setup) },
    }));
  }, []);

  const loadChallengeFromGroup = useCallback((athletes: CoachAthlete[]) => {
    const participants = athletes.length
      ? athletes.map((a) => ({ id: a.id, name: a.name }))
      : [{ id: uid(), name: t.coach.training.participantFallback }];
    setWidgets((prev) => ({
      ...prev,
      challenge: {
        ...createInitialChallengeSession({ ...prev.challenge.setup, participants }),
        step: 'SETUP',
      },
    }));
  }, [t]);

  const startChallenge = useCallback(() => {
    const cur = widgetsRef.current;
    const { nextChallenge, normalizedSetup } = applyStartChallenge(cur.challenge, {
      defaultAthleteName: (idx) => fmt(t.focus.athleteN, { n: idx + 1 }),
      maxParticipants: 24,
      createId: uid,
    });
    mutate((s) => ({ ...s, settings: { ...s.settings, focusLastChallengeSetup: normalizedSetup } }));
    setWidgets((prev) => ({ ...prev, challenge: nextChallenge }));
  }, [mutate, t]);

  const selectChallengeParticipant = useCallback((index: number) => {
    setWidgets((prev) => ({ ...prev, challenge: applySelectChallengeParticipant(prev.challenge, index) }));
  }, []);

  const logChallengeValue = useCallback((value: number) => {
    setWidgets((prev) => ({ ...prev, challenge: applyLogChallengeValue(prev.challenge, value) }));
  }, []);

  const undoLastChallengeAttempt = useCallback(() => {
    setWidgets((prev) => ({ ...prev, challenge: applyUndoLastChallengeAttempt(prev.challenge) }));
  }, []);

  const toggleChallengeTimed = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setWidgets((prev) => ({ ...prev, challenge: applyToggleChallengeTimed(prev.challenge, now) }));
  }, []);

  const resetChallengeTimedClock = useCallback(() => {
    setWidgets((prev) => ({ ...prev, challenge: applyResetChallengeTimedClock(prev.challenge) }));
  }, []);

  const stepChallengeTimedCursor = useCallback((delta: -1 | 1) => {
    setWidgets((prev) => ({ ...prev, challenge: applyStepChallengeTimedCursor(prev.challenge, delta) }));
  }, []);

  const editChallengeTimedSlot = useCallback((seconds: number) => {
    setWidgets((prev) => ({ ...prev, challenge: applyEditChallengeTimedSlot(prev.challenge, seconds) }));
  }, []);

  const endChallenge = useCallback(() => {
    setWidgets((prev) => ({ ...prev, challenge: applyEndChallenge(prev.challenge) }));
  }, []);

  const setChallengeResultsMeta = useCallback((patch: { title?: string; note?: string }) => {
    setWidgets((prev) => ({ ...prev, challenge: applySetChallengeResultsMeta(prev.challenge, patch) }));
  }, []);

  const saveChallengeResult = useCallback(() => {
    const ch = widgetsRef.current.challenge;
    if (ch.savedLogId) return;
    const id = uid();
    const record = buildChallengeLogRecord(ch, {
      id,
      date: selectedDate || todayKey(),
      loggedAt: new Date().toISOString(),
      defaultTitle: t.focus.challengeDefaultTitle,
    });
    mutate((s) => addFocusChallengeLog(s, record));
    setWidgets((prev) => ({ ...prev, challenge: { ...prev.challenge, savedLogId: id } }));
  }, [mutate, selectedDate, t]);

  const rematchChallenge = useCallback(() => {
    setWidgets((prev) => ({ ...prev, challenge: applyRematchChallenge(prev.challenge) }));
  }, []);

  const newChallengeSetup = useCallback(() => {
    setWidgets((prev) => ({
      ...prev,
      challenge: createInitialChallengeSession({
        ...prev.challenge.setup,
        rankingRule: prev.challenge.setup.rankingRule || defaultRankingRuleForMode(prev.challenge.setup.mode),
      }),
    }));
  }, []);

  const isTimer1Running = isAnyTimerRunning(widgets.timer1);
  const isTimer2Running = isAnyTimerRunning(widgets.timer2);
  const isCounterActive = widgets.counter.count > 0;
  const isChallengeActive = widgets.challenge.step !== 'SETUP' || widgets.challenge.timedStartedAt !== null;

  const value = useMemo<CoachWidgetsContextValue>(() => ({
    open: widgets.open,
    sizes: widgets.sizes,
    timer1: widgets.timer1,
    timer2: widgets.timer2,
    counter: widgets.counter,
    challenge: widgets.challenge,
    isTimer1Running,
    isTimer2Running,
    isCounterActive,
    isChallengeActive,
    toggleWidget,
    openWidget,
    closeWidget,
    setWidgetSize,
    setTimerMode,
    toggleMute,
    toggleStopwatch,
    resetStopwatch,
    selectCountdownPreset,
    toggleCountdown,
    resetCountdown,
    addCountdownPreset,
    removeCountdownPreset,
    setTabataConfig,
    toggleTabata,
    resetTabata,
    skipTabataPhase,
    incrementCounter,
    resetCounter,
    setCounterNote,
    saveAndNewCounter,
    updateChallengeSetup,
    loadChallengeFromGroup,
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
  }), [
    widgets,
    isTimer1Running,
    isTimer2Running,
    isCounterActive,
    isChallengeActive,
    toggleWidget,
    openWidget,
    closeWidget,
    setWidgetSize,
    setTimerMode,
    toggleMute,
    toggleStopwatch,
    resetStopwatch,
    selectCountdownPreset,
    toggleCountdown,
    resetCountdown,
    addCountdownPreset,
    removeCountdownPreset,
    setTabataConfig,
    toggleTabata,
    resetTabata,
    skipTabataPhase,
    incrementCounter,
    resetCounter,
    setCounterNote,
    saveAndNewCounter,
    updateChallengeSetup,
    loadChallengeFromGroup,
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
  ]);

  return <CoachWidgetsContext.Provider value={value}>{children}</CoachWidgetsContext.Provider>;
}

export function useCoachWidgets(): CoachWidgetsContextValue {
  const ctx = useContext(CoachWidgetsContext);
  if (!ctx) throw new Error('useCoachWidgets must be used inside <CoachWidgetsProvider>');
  return ctx;
}
