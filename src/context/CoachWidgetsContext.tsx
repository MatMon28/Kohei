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
import { playCountdownBeep, playWorkEndChime, playWorkStartBell, unlockFocusAudio } from '../utils/focusAudio';
import {
  advanceTurnIndex,
  createInitialChallengeSession,
  defaultRankingRuleForMode,
  evaluateChallengeStandings,
  getChallengeTimedElapsedMs,
  shouldAutoFinishChallenge,
  type FocusChallengeSessionState,
} from '../utils/focusChallenge';
import {
  clampEarlyStartSeconds,
  createInitialTimerState,
  getCountdownRemainingMs,
  getStopwatchElapsedMs,
  getTabataRemainingMs,
  isAnyTimerRunning,
  nextTabataStep,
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

export const COACH_WIDGETS_KEY = 'kohei_coach_widgets';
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

  useEffect(() => {
    try {
      localStorage.setItem(COACH_WIDGETS_KEY, JSON.stringify(widgets));
    } catch { /* ignore */ }
  }, [widgets]);

  const anyRunning =
    isCoach &&
    (isAnyTimerRunning(widgets.timer1) ||
      isAnyTimerRunning(widgets.timer2) ||
      widgets.challenge.timedStartedAt !== null);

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

  const audioRefs = useRef<{
    timer1: { cd: number | null; tabBeep: string | null; tabBell: string | null };
    timer2: { cd: number | null; tabBeep: string | null; tabBell: string | null };
  }>({
    timer1: { cd: null, tabBeep: null, tabBell: null },
    timer2: { cd: null, tabBeep: null, tabBell: null },
  });

  useEffect(() => {
    if (!anyRunning) return;
    let raf = 0;

    const processSlot = (slot: CoachTimerSlot, timer: FocusTimerState, now: number): FocusTimerState | null => {
      const cues = audioRefs.current[slot];
      if (timer.cdEndAt !== null) {
        const rem = getCountdownRemainingMs(timer, now);
        if (rem > 0) {
          const sec = Math.ceil(rem / 1000);
          if (sec >= 1 && sec <= 3 && cues.cd !== sec) {
            cues.cd = sec;
            playCountdownBeep(timer.muted);
          }
        }
      } else {
        cues.cd = null;
      }

      if (timer.tabataEndAt !== null && (timer.tabataPhase === 'PREP' || timer.tabataPhase === 'REST')) {
        const rem = getTabataRemainingMs(timer, now);
        if (rem > 0) {
          const L = clampEarlyStartSeconds(timer.tabataConfig.earlyStartSeconds);
          const phaseSec = timer.tabataPhase === 'PREP' ? timer.tabataConfig.prepSeconds : timer.tabataConfig.restSeconds;
          const sec = Math.ceil(rem / 1000);
          const beepKey = `${timer.tabataPhase}:${timer.tabataRound}:${sec}`;
          if (sec >= L + 1 && sec <= L + 3 && sec <= phaseSec && cues.tabBeep !== beepKey) {
            cues.tabBeep = beepKey;
            playCountdownBeep(timer.muted);
          }
          const bellKey = `${timer.tabataPhase}:${timer.tabataRound}`;
          if (L > 0 && sec <= L && cues.tabBell !== bellKey) {
            cues.tabBell = bellKey;
            playWorkStartBell(timer.muted);
          }
        }
      } else if (timer.tabataEndAt === null) {
        cues.tabBeep = null;
        cues.tabBell = null;
      }

      const res = reconcileTimers(timer, now);
      if (res.countdownFinished || res.tabataPhaseChanged) {
        if (res.countdownFinished) {
          cues.cd = null;
          playWorkEndChime(timer.muted);
        }
        if (res.tabataPhaseChanged) {
          cues.tabBeep = null;
          if (res.tabataWorkEnded || res.tabataFinished) {
            playWorkEndChime(timer.muted);
          } else if (res.tabataEnteredWorkFrom) {
            const L = clampEarlyStartSeconds(timer.tabataConfig.earlyStartSeconds);
            const bellKey = `${res.tabataEnteredWorkFrom.phase}:${res.tabataEnteredWorkFrom.round}`;
            if (L === 0 || cues.tabBell !== bellKey) {
              cues.tabBell = bellKey;
              playWorkStartBell(timer.muted);
            }
          }
        }
        return res.timer;
      }
      return null;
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
      raf = window.requestAnimationFrame(tick);
    };

    emitClock(Date.now());
    raf = window.requestAnimationFrame(tick);

    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      setWidgets((prev) => ({
        ...prev,
        timer1: reconcileTimers(prev.timer1, now).timer,
        timer2: reconcileTimers(prev.timer2, now).timer,
      }));
      emitClock(now);
    };

    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [anyRunning]);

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
    updateTimer(slot, (tmr) => (
      tmr.swStartedAt !== null
        ? { ...tmr, swAccumMs: getStopwatchElapsedMs(tmr, now), swStartedAt: null }
        : { ...tmr, swStartedAt: now }
    ));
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
    updateTimer(slot, (tmr) => {
      if (tmr.cdEndAt !== null) {
        return { ...tmr, cdRemainingMs: getCountdownRemainingMs(tmr, now), cdEndAt: null };
      }
      const rem = tmr.cdRemainingMs > 0 ? tmr.cdRemainingMs : tmr.cdDurationMs;
      return { ...tmr, cdRemainingMs: rem, cdEndAt: now + rem };
    });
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
    const safe: FocusTabataConfig = {
      workSeconds: Math.max(1, Math.round(config.workSeconds)),
      restSeconds: Math.max(0, Math.round(config.restSeconds)),
      rounds: Math.max(1, Math.round(config.rounds)),
      prepSeconds: Math.max(0, Math.round(config.prepSeconds)),
      earlyStartSeconds: clampEarlyStartSeconds(config.earlyStartSeconds),
    };
    audioRefs.current[slot].tabBeep = null;
    audioRefs.current[slot].tabBell = null;
    updateTimer(slot, (tmr) => ({
      ...tmr,
      tabataConfig: safe,
      tabataPhase: 'IDLE',
      tabataRound: 1,
      tabataRemainingMs: (safe.prepSeconds > 0 ? safe.prepSeconds : safe.workSeconds) * 1000,
      tabataEndAt: null,
    }));
  }, [updateTimer]);

  const toggleTabata = useCallback((slot: CoachTimerSlot) => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    updateTimer(slot, (tmr) => {
      if (tmr.tabataEndAt !== null) {
        audioRefs.current[slot].tabBeep = null;
        audioRefs.current[slot].tabBell = null;
        return { ...tmr, tabataRemainingMs: getTabataRemainingMs(tmr, now), tabataEndAt: null };
      }
      if (tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') {
        audioRefs.current[slot].tabBeep = null;
        audioRefs.current[slot].tabBell = null;
        const first = nextTabataStep('IDLE', 1, tmr.tabataConfig);
        if (first.phase === 'WORK') playWorkStartBell(tmr.muted);
        return {
          ...tmr,
          tabataPhase: first.phase,
          tabataRound: first.round,
          tabataRemainingMs: first.durationMs,
          tabataEndAt: now + first.durationMs,
        };
      }
      const rem = Math.max(1, tmr.tabataRemainingMs);
      return { ...tmr, tabataRemainingMs: rem, tabataEndAt: now + rem };
    });
  }, [updateTimer]);

  const resetTabata = useCallback((slot: CoachTimerSlot) => {
    audioRefs.current[slot].tabBeep = null;
    audioRefs.current[slot].tabBell = null;
    updateTimer(slot, (tmr) => {
      const cfg = tmr.tabataConfig;
      return {
        ...tmr,
        tabataPhase: 'IDLE',
        tabataRound: 1,
        tabataRemainingMs: (cfg.prepSeconds > 0 ? cfg.prepSeconds : cfg.workSeconds) * 1000,
        tabataEndAt: null,
      };
    });
  }, [updateTimer]);

  const skipTabataPhase = useCallback((slot: CoachTimerSlot) => {
    unlockFocusAudio();
    const now = Date.now();
    audioRefs.current[slot].tabBeep = null;
    audioRefs.current[slot].tabBell = null;
    emitClock(now);
    updateTimer(slot, (tmr) => {
      if (tmr.tabataPhase === 'IDLE' || tmr.tabataPhase === 'DONE') return tmr;
      const step = nextTabataStep(tmr.tabataPhase, tmr.tabataRound, tmr.tabataConfig);
      const wasRunning = tmr.tabataEndAt !== null;
      if (step.phase === 'DONE') playWorkEndChime(tmr.muted);
      return {
        ...tmr,
        tabataPhase: step.phase,
        tabataRound: step.round,
        tabataRemainingMs: step.durationMs,
        tabataEndAt: step.phase !== 'DONE' && wasRunning ? now + step.durationMs : null,
      };
    });
  }, [updateTimer]);

  // Counter
  const incrementCounter = useCallback((delta = 1) => {
    setWidgets((prev) => ({
      ...prev,
      counter: { ...prev.counter, count: Math.max(0, prev.counter.count + delta) },
    }));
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
    const note = (noteOverride ?? cur.note).trim();
    const date = selectedDate || todayKey();
    mutate((s) =>
      addFocusCounterLog(s, {
        id: uid(),
        date,
        loggedAt: new Date().toISOString(),
        count: cur.count,
        ...(note ? { note } : {}),
      }),
    );
    setWidgets((prev) => ({ ...prev, counter: { count: 0, note: '' } }));
  }, [mutate, selectedDate]);

  // Challenge
  const updateChallengeSetup = useCallback((updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => {
    setWidgets((prev) => {
      const nextSetup = updater(prev.challenge.setup);
      return { ...prev, challenge: { ...prev.challenge, setup: nextSetup } };
    });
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
    setWidgets((prev) => {
      const cleanParticipants = prev.challenge.setup.participants
        .map((p, idx) => ({ id: p.id || uid(), name: p.name.trim() || fmt(t.focus.athleteN, { n: idx + 1 }) }))
        .slice(0, 24);
      const safeParticipants = cleanParticipants.length ? cleanParticipants : [{ id: uid(), name: fmt(t.focus.athleteN, { n: 1 }) }];
      const nextSetup: FocusChallengeSetup = { ...prev.challenge.setup, participants: safeParticipants };
      mutate((s) => ({ ...s, settings: { ...s.settings, focusLastChallengeSetup: nextSetup } }));
      const attemptsByParticipant: Record<string, number[]> = {};
      for (const p of safeParticipants) attemptsByParticipant[p.id] = [];
      return {
        ...prev,
        challenge: {
          ...prev.challenge,
          step: 'LIVE',
          setup: nextSetup,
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
  }, [mutate, t]);

  const selectChallengeParticipant = useCallback((index: number) => {
    setWidgets((prev) => {
      const count = prev.challenge.setup.participants.length;
      if (index < 0 || index >= count) return prev;
      return { ...prev, challenge: { ...prev.challenge, activeParticipantIndex: index } };
    });
  }, []);

  const logChallengeValue = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    setWidgets((prev) => {
      const ch = prev.challenge;
      if (ch.step !== 'LIVE') return prev;
      const participants = ch.setup.participants;
      const active = participants[ch.activeParticipantIndex];
      if (!active) return prev;
      const nextAttempts = {
        ...ch.attemptsByParticipant,
        [active.id]: [...(ch.attemptsByParticipant[active.id] ?? []), value],
      };
      const autoDone = shouldAutoFinishChallenge(ch.setup, nextAttempts);
      const nextIdx = advanceTurnIndex(
        ch.activeParticipantIndex,
        participants,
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
          activeParticipantIndex: nextIdx,
          step: autoDone ? 'RESULTS' : 'LIVE',
        },
      };
    });
  }, []);

  const undoLastChallengeAttempt = useCallback(() => {
    setWidgets((prev) => {
      const ch = prev.challenge;
      if (ch.step !== 'LIVE') return prev;
      if (ch.setup.mode === 'TIMED') {
        if (!ch.timedEntries.length) return prev;
        const last = ch.timedEntries[ch.timedEntries.length - 1];
        const prevList = [...(ch.attemptsByParticipant[last.participantId] ?? [])];
        prevList.pop();
        return {
          ...prev,
          challenge: {
            ...ch,
            attemptsByParticipant: { ...ch.attemptsByParticipant, [last.participantId]: prevList },
            timedEntries: ch.timedEntries.slice(0, -1),
            timedCursor: Math.max(0, ch.timedEntries.length - 1),
          },
        };
      }
      const active = ch.setup.participants[ch.activeParticipantIndex];
      if (!active) return prev;
      const list = ch.attemptsByParticipant[active.id] ?? [];
      if (!list.length) return prev;
      return {
        ...prev,
        challenge: {
          ...ch,
          attemptsByParticipant: { ...ch.attemptsByParticipant, [active.id]: list.slice(0, -1) },
        },
      };
    });
  }, []);

  const toggleChallengeTimed = useCallback(() => {
    unlockFocusAudio();
    const now = Date.now();
    emitClock(now);
    setWidgets((prev) => {
      const ch = prev.challenge;
      if (ch.step !== 'LIVE' || ch.setup.mode !== 'TIMED') return prev;
      if (ch.timedStartedAt !== null) {
        const elapsedMs = getChallengeTimedElapsedMs(ch, now);
        const seconds = Math.max(0.1, Math.round(elapsedMs / 100) / 10);
        const participants = ch.setup.participants;
        const slotIdx = ch.timedCursor;
        const participant = participants[slotIdx];
        if (!participant) {
          return { ...prev, challenge: { ...ch, timedStartedAt: null, timedAccumMs: elapsedMs } };
        }
        const prevAttempts = ch.attemptsByParticipant[participant.id] ?? [];
        const attemptIndex = prevAttempts.length;
        const nextAttempts = {
          ...ch.attemptsByParticipant,
          [participant.id]: [...prevAttempts, seconds],
        };
        const nextEntries = [...ch.timedEntries, { participantId: participant.id, attemptIndex }];
        const allFinished = slotIdx + 1 >= participants.length;
        playWorkEndChime(prev.timer1.muted);
        return {
          ...prev,
          challenge: {
            ...ch,
            attemptsByParticipant: nextAttempts,
            timedEntries: nextEntries,
            timedCursor: allFinished ? slotIdx : slotIdx + 1,
            timedAccumMs: 0,
            timedStartedAt: null,
            step: allFinished ? 'RESULTS' : 'LIVE',
          },
        };
      }
      return { ...prev, challenge: { ...ch, timedStartedAt: now } };
    });
  }, []);

  const resetChallengeTimedClock = useCallback(() => {
    setWidgets((prev) => ({ ...prev, challenge: { ...prev.challenge, timedAccumMs: 0, timedStartedAt: null } }));
  }, []);

  const stepChallengeTimedCursor = useCallback((delta: -1 | 1) => {
    setWidgets((prev) => {
      const ch = prev.challenge;
      if (ch.step !== 'LIVE' || ch.setup.mode !== 'TIMED') return prev;
      const maxIdx = Math.max(0, ch.setup.participants.length - 1);
      const next = Math.max(0, Math.min(maxIdx, ch.timedCursor + delta));
      return { ...prev, challenge: { ...ch, timedCursor: next } };
    });
  }, []);

  const editChallengeTimedSlot = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const rounded = Math.round(seconds * 10) / 10;
    setWidgets((prev) => {
      const ch = prev.challenge;
      if (ch.step !== 'LIVE' || ch.setup.mode !== 'TIMED') return prev;
      const participants = ch.setup.participants;
      const target = participants[ch.timedCursor];
      if (!target) return prev;
      const existingIdx = ch.timedEntries.findIndex((e) => e.participantId === target.id);
      const nextEntries = [...ch.timedEntries];
      if (existingIdx >= 0) nextEntries[existingIdx] = { participantId: target.id, attemptIndex: 0 };
      else nextEntries.push({ participantId: target.id, attemptIndex: 0 });
      const nextAttempts = { ...ch.attemptsByParticipant, [target.id]: [rounded] };
      const allFinished = nextEntries.length >= participants.length;
      const nextCursor = allFinished ? ch.timedCursor : Math.min(participants.length - 1, ch.timedCursor + 1);
      return {
        ...prev,
        challenge: {
          ...ch,
          attemptsByParticipant: nextAttempts,
          timedEntries: nextEntries,
          timedCursor: nextCursor,
          timedAccumMs: 0,
          timedStartedAt: null,
          step: allFinished ? 'RESULTS' : 'LIVE',
        },
      };
    });
  }, []);

  const endChallenge = useCallback(() => {
    setWidgets((prev) => ({
      ...prev,
      challenge: { ...prev.challenge, timedStartedAt: null, step: 'RESULTS' },
    }));
  }, []);

  const setChallengeResultsMeta = useCallback((patch: { title?: string; note?: string }) => {
    setWidgets((prev) => ({
      ...prev,
      challenge: {
        ...prev.challenge,
        ...(patch.title !== undefined ? { resultsTitle: patch.title } : {}),
        ...(patch.note !== undefined ? { resultsNote: patch.note } : {}),
      },
    }));
  }, []);

  const saveChallengeResult = useCallback(() => {
    const ch = widgetsRef.current.challenge;
    if (ch.savedLogId) return;
    const { ranked } = evaluateChallengeStandings(
      ch.setup.participants,
      ch.attemptsByParticipant,
      ch.setup.rankingRule,
      ch.setup.mode,
      ch.setup.targetNumber,
    );
    const id = uid();
    const date = selectedDate || todayKey();
    mutate((s) =>
      addFocusChallengeLog(s, {
        id,
        date,
        loggedAt: new Date().toISOString(),
        title: ch.resultsTitle.trim() || t.focus.challengeDefaultTitle,
        mode: ch.setup.mode,
        rankingRule: ch.setup.rankingRule,
        results: ranked.map((r) => ({
          participantId: r.participantId,
          name: r.name,
          attempts: r.attempts,
          rank: r.rank,
          metricValue: r.metricValue,
        })),
        ...(ch.resultsNote.trim() ? { note: ch.resultsNote.trim() } : {}),
      }),
    );
    setWidgets((prev) => ({ ...prev, challenge: { ...prev.challenge, savedLogId: id } }));
  }, [mutate, selectedDate, t]);

  const rematchChallenge = useCallback(() => {
    setWidgets((prev) => {
      const attemptsByParticipant: Record<string, number[]> = {};
      for (const p of prev.challenge.setup.participants) attemptsByParticipant[p.id] = [];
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
