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
import type { CoachAthlete, CoachWidgetId, FocusChallengeSetup, FocusCounterMode, FocusTabataPreset } from '../types';
import {
  readPersistedCoachWidgets,
  sanitizeTabataConfig,
  writePersistedCoachWidgets,
  type CoachWidgetsPersistedState,
  type FocusCounterState,
  type FocusToolSize,
} from '../storage/focusSession';
import { todayKey } from '../utils/dates';
import { playWorkEndChime, playWorkStartBell, unlockFocusAudio } from '../utils/focusAudio';
import {
  createInitialChallengeSession,
  defaultRankingRuleForMode,
  type FocusChallengeSessionState,
} from '../utils/focusChallenge';
import {
  applyAddCounterEntry,
  applyEndChallenge,
  applyEditChallengeTimedSlot,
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
  clampEarlyStartSeconds,
  isAnyTimerRunning,
  reconcileTimers,
  sanitizeTimerStartDelay,
  type FocusTabataConfig,
  type FocusTimerMode,
  type FocusTimerState,
  type TimerStartDelaySeconds,
} from '../utils/focusTimers';
import { createLiveClockStore } from '../utils/focusClock';
import {
  addCountdownPresetState,
  deleteTabataPresetWithUndo,
  removeCountdownPresetWithUndo,
  saveTabataPresetState,
} from '../utils/focusPresetActions';
import { createWakeLockController, type WakeLockController } from '../utils/focusWakeLock';
import { uid } from '../utils/ids';
import { fmt } from '../utils/search';
import { offerRemovalUndo } from '../utils/undoRemoval';
import { addFocusChallengeLog, addFocusCounterLog } from './actions';
import { useAppState, useAppUi } from './AppContext';
import { normalizeCoachSettings } from './appStorage';

const coachClock = createLiveClockStore();
const emitClock = coachClock.emit;

export function useCoachWidgetsClock(): number {
  return coachClock.useClock();
}

export type CoachTimerSlot = 'timer1' | 'timer2';

interface CoachWidgetsContextValue {
  open: Record<CoachWidgetId, boolean>;
  sizes: Record<CoachWidgetId, FocusToolSize>;
  lastExpandedTool?: CoachWidgetId;
  halfHeightPx?: number;
  timer1: FocusTimerState;
  timer2: FocusTimerState;
  counter: FocusCounterState;
  challenge: FocusChallengeSessionState;
  isTimer1Running: boolean;
  isTimer2Running: boolean;
  isCounterActive: boolean;
  isChallengeActive: boolean;
  activeGroupId: string;
  setActiveGroupId: (groupId: string) => void;

  toggleWidget: (id: CoachWidgetId) => void;
  openWidget: (id: CoachWidgetId) => void;
  closeWidget: (id: CoachWidgetId) => void;
  setWidgetSize: (id: CoachWidgetId, size: FocusToolSize) => void;
  setHalfHeightPx: (heightPx: number) => void;

  setTimerMode: (slot: CoachTimerSlot, mode: FocusTimerMode) => void;
  toggleMute: (slot: CoachTimerSlot) => void;
  setStartDelay: (slot: CoachTimerSlot, seconds: TimerStartDelaySeconds) => void;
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
  saveTabataPreset: (name: string, config: FocusTabataConfig) => void;
  deleteTabataPreset: (id: string) => void;
  applyTabataPreset: (slot: CoachTimerSlot, preset: FocusTabataPreset) => void;
  applyExternalTimerSnapshot?: (snap: { mode: FocusTimerMode; swAccumMs: number; swStartedAt: number | null; cdDurationMs: number; cdRemainingMs: number; cdEndAt: number | null; tabataWorkSec: number; tabataRestSec: number; tabataRounds: number; tabataPhase: FocusTimerState['tabataPhase']; tabataRound: number; tabataRemainingMs: number; tabataEndAt: number | null; muted: boolean }) => void;

  incrementCounter: (delta?: number) => void;
  setCounterMode: (mode: FocusCounterMode) => void;
  addCounterEntry: (value: number) => void;
  removeCounterEntry: (entryId: string) => void;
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

const COACH_WIDGET_IDS: CoachWidgetId[] = ['timer1', 'timer2', 'counter', 'challenge'];

function applyOpenCoachWidget(prev: CoachWidgetsPersistedState, id: CoachWidgetId): CoachWidgetsPersistedState {
  const nextOpen = { ...prev.open, [id]: true };
  const nextSizes = { ...prev.sizes };
  const otherOpen = COACH_WIDGET_IDS.filter((w) => w !== id && prev.open[w]);
  if (id === 'challenge' && prev.challenge.step === 'SETUP') {
    nextSizes.challenge = 'FULL';
    for (const w of otherOpen) {
      if (nextSizes[w] === 'FULL') nextSizes[w] = 'HALF';
    }
  } else if (otherOpen.length > 0) {
    for (const w of otherOpen) {
      if (nextSizes[w] === 'FULL') nextSizes[w] = 'HALF';
    }
    if (nextSizes[id] === 'FULL') nextSizes[id] = 'HALF';
  }
  return {
    ...prev,
    open: nextOpen,
    sizes: nextSizes,
    lastExpandedTool: nextSizes[id] !== 'STRIP' ? id : prev.lastExpandedTool,
  };
}

const CoachWidgetsContext = createContext<CoachWidgetsContextValue | null>(null);

export function CoachWidgetsProvider({ children }: { children: ReactNode }) {
  const { state, isCoach, mutate, t } = useAppState();
  const { selectedDate } = useAppUi();
  const [activeGroupId, setActiveGroupId] = useState('');
  const [widgets, setWidgets] = useState<CoachWidgetsPersistedState>(() =>
    readPersistedCoachWidgets(state.settings.focusLastChallengeSetup, state.settings.focusLastTabataConfig),
  );

  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    writePersistedCoachWidgets(widgets);
  }, [widgets]);

  const enabledWidgets = useMemo(
    () => normalizeCoachSettings(state.settings.coach).enabledWidgets,
    [state.settings.coach],
  );
  const enabledSet = useMemo(() => new Set<CoachWidgetId>(enabledWidgets), [enabledWidgets]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setWidgets((prev) => {
        let changed = false;
        const nextOpen = { ...prev.open };
        for (const id of COACH_WIDGET_IDS) {
          if (nextOpen[id] && !enabledSet.has(id)) {
            nextOpen[id] = false;
            changed = true;
          }
        }
        return changed ? { ...prev, open: nextOpen } : prev;
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [enabledSet]);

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

  const stateRef = useRef(state);
  const widgetsRef = useRef(widgets);
  useLayoutEffect(() => {
    stateRef.current = state;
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
      return res.delayFinished || res.countdownFinished || res.tabataPhaseChanged ? res.timer : null;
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
      if (r1.delayFinished || r1.countdownFinished || r1.tabataPhaseChanged || r2.delayFinished || r2.countdownFinished || r2.tabataPhaseChanged) {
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
    setWidgets((prev) => (prev.open[id] ? { ...prev, open: { ...prev.open, [id]: false } } : applyOpenCoachWidget(prev, id)));
  }, []);
  const openWidget = useCallback((id: CoachWidgetId) => {
    setWidgets((prev) => (prev.open[id] ? prev : applyOpenCoachWidget(prev, id)));
  }, []);
  const closeWidget = useCallback((id: CoachWidgetId) => {
    setWidgets((prev) => ({ ...prev, open: { ...prev.open, [id]: false } }));
  }, []);
  const setWidgetSize = useCallback((id: CoachWidgetId, size: FocusToolSize) => {
    setWidgets((prev) => {
      const nextSizes = { ...prev.sizes, [id]: size };
      if (size === 'FULL') {
        for (const w of COACH_WIDGET_IDS) {
          if (w !== id && nextSizes[w] === 'FULL') nextSizes[w] = 'HALF';
        }
      }
      return {
        ...prev,
        open: { ...prev.open, [id]: true },
        sizes: nextSizes,
        lastExpandedTool: size !== 'STRIP' ? id : prev.lastExpandedTool,
      };
    });
  }, []);
  const setHalfHeightPx = useCallback((heightPx: number) => {
    const clean = Math.max(180, Math.round(heightPx));
    setWidgets((prev) => ({ ...prev, halfHeightPx: clean }));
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

  const setStartDelay = useCallback((slot: CoachTimerSlot, seconds: TimerStartDelaySeconds) => {
    const safe = sanitizeTimerStartDelay(seconds);
    updateTimer(slot, (tmr) => ({ ...tmr, startDelaySeconds: safe }));
  }, [updateTimer]);

  const toggleStopwatch = useCallback((slot: CoachTimerSlot) => {
    unlockFocusAudio();
    const now = Date.now();
    audioRefs.current[slot].delay = null;
    emitClock(now);
    updateTimer(slot, (tmr) => applyToggleStopwatch(tmr, now));
  }, [updateTimer]);

  const resetStopwatch = useCallback((slot: CoachTimerSlot) => {
    audioRefs.current[slot].delay = null;
    updateTimer(slot, (tmr) => ({
      ...tmr,
      swAccumMs: 0,
      swStartedAt: null,
      ...(tmr.delayTarget === 'STOPWATCH' ? { delayEndAt: null, delayTarget: null } : {}),
    }));
  }, [updateTimer]);

  const selectCountdownPreset = useCallback((slot: CoachTimerSlot, seconds: number) => {
    const durationMs = Math.max(1, Math.round(seconds)) * 1000;
    audioRefs.current[slot].cd = null;
    audioRefs.current[slot].delay = null;
    updateTimer(slot, (tmr) => ({
      ...tmr,
      cdDurationMs: durationMs,
      cdRemainingMs: durationMs,
      cdEndAt: null,
      ...(tmr.delayTarget === 'COUNTDOWN' ? { delayEndAt: null, delayTarget: null } : {}),
    }));
  }, [updateTimer]);

  const toggleCountdown = useCallback((slot: CoachTimerSlot) => {
    unlockFocusAudio();
    const now = Date.now();
    audioRefs.current[slot].delay = null;
    emitClock(now);
    updateTimer(slot, (tmr) => applyToggleCountdown(tmr, now));
  }, [updateTimer]);

  const resetCountdown = useCallback((slot: CoachTimerSlot) => {
    audioRefs.current[slot].cd = null;
    audioRefs.current[slot].delay = null;
    updateTimer(slot, (tmr) => ({
      ...tmr,
      cdRemainingMs: tmr.cdDurationMs,
      cdEndAt: null,
      ...(tmr.delayTarget === 'COUNTDOWN' ? { delayEndAt: null, delayTarget: null } : {}),
    }));
  }, [updateTimer]);

  const addCountdownPreset = useCallback((seconds: number) => {
    mutate((s) => addCountdownPresetState(s, seconds));
  }, [mutate]);

  const removeCountdownPreset = useCallback((seconds: number) => {
    removeCountdownPresetWithUndo(stateRef, mutate, seconds);
  }, [mutate]);

  const setTabataConfig = useCallback((slot: CoachTimerSlot, config: FocusTabataConfig) => {
    const safe = sanitizeTabataConfig(config);
    const otherSlot: CoachTimerSlot = slot === 'timer1' ? 'timer2' : 'timer1';
    resetTabataCueTracker(audioRefs.current[slot]);
    setWidgets((prev) => {
      const nextActive = applySetTabataConfig(prev[slot], safe);
      const other = prev[otherSlot];
      const nextOther = (other.tabataPhase === 'IDLE' || other.tabataPhase === 'DONE')
        ? (resetTabataCueTracker(audioRefs.current[otherSlot]), applySetTabataConfig(other, safe))
        : { ...other, tabataConfig: safe };
      return { ...prev, [slot]: nextActive, [otherSlot]: nextOther };
    });
    mutate((s) => ({ ...s, settings: { ...s.settings, focusLastTabataConfig: safe } }));
  }, [mutate]);

  const saveTabataPreset = useCallback((name: string, config: FocusTabataConfig) => {
    const id = uid();
    mutate((s) => saveTabataPresetState(s, name, config, id));
  }, [mutate]);

  const deleteTabataPreset = useCallback((id: string) => {
    deleteTabataPresetWithUndo(stateRef, mutate, id);
  }, [mutate]);

  const applyTabataPreset = useCallback((slot: CoachTimerSlot, preset: FocusTabataPreset) => {
    setTabataConfig(slot, {
      workSeconds: preset.workSeconds,
      restSeconds: preset.restSeconds,
      rounds: preset.rounds,
      prepSeconds: preset.prepSeconds,
      earlyStartSeconds: clampEarlyStartSeconds(preset.earlyStartSeconds),
    });
  }, [setTabataConfig]);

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

  const applyExternalTimerSnapshot = useCallback((snap: {
    mode: FocusTimerMode; swAccumMs: number; swStartedAt: number | null; cdDurationMs: number; cdRemainingMs: number; cdEndAt: number | null;
    tabataWorkSec: number; tabataRestSec: number; tabataRounds: number; tabataPhase: FocusTimerState['tabataPhase']; tabataRound: number; tabataRemainingMs: number; tabataEndAt: number | null; muted: boolean;
  }) => {
    const now = Date.now();
    audioRefs.current.timer1.cd = null;
    resetTabataCueTracker(audioRefs.current.timer1);
    emitClock(now);
    setWidgets((prev) => {
      const merged: FocusTimerState = {
        ...prev.timer1,
        mode: snap.mode, muted: snap.muted, swAccumMs: snap.swAccumMs, swStartedAt: snap.swStartedAt,
        cdDurationMs: snap.cdDurationMs, cdRemainingMs: snap.cdRemainingMs, cdEndAt: snap.cdEndAt,
        tabataConfig: sanitizeTabataConfig({ ...prev.timer1.tabataConfig, workSeconds: snap.tabataWorkSec, restSeconds: snap.tabataRestSec, rounds: snap.tabataRounds }),
        tabataPhase: snap.tabataPhase, tabataRound: snap.tabataRound, tabataRemainingMs: snap.tabataRemainingMs, tabataEndAt: snap.tabataEndAt,
      };
      const next: CoachWidgetsPersistedState = { ...prev, timer1: reconcileTimers(merged, now).timer };
      writePersistedCoachWidgets(next);
      return next;
    });
  }, []);

  // Counter
  const incrementCounter = useCallback((delta = 1) => {
    setWidgets((prev) => ({ ...prev, counter: applyIncrementCounter(prev.counter, delta) }));
  }, []);
  const setCounterMode = useCallback((mode: FocusCounterMode) => {
    setWidgets((prev) => ({ ...prev, counter: { ...prev.counter, mode } }));
  }, []);
  const addCounterEntry = useCallback((value: number) => {
    const id = uid();
    setWidgets((prev) => ({ ...prev, counter: applyAddCounterEntry(prev.counter, value, id) }));
  }, []);
  const removeCounterEntry = useCallback((entryId: string) => {
    const entries = widgetsRef.current.counter.entries;
    const idx = entries.findIndex((e) => e.id === entryId);
    if (idx < 0) return;
    const removed = entries[idx];
    setWidgets((prev) => ({ ...prev, counter: applyRemoveCounterEntry(prev.counter, entryId) }));
    offerRemovalUndo(() => {
      setWidgets((prev) => ({ ...prev, counter: applyInsertCounterEntry(prev.counter, removed, idx) }));
    });
  }, []);
  const resetCounter = useCallback(() => {
    setWidgets((prev) => ({
      ...prev,
      counter:
        prev.counter.mode === 'SUM'
          ? { ...prev.counter, entries: [] }
          : { ...prev.counter, count: 0 },
    }));
  }, []);
  const setCounterNote = useCallback((note: string) => {
    setWidgets((prev) => ({ ...prev, counter: { ...prev.counter, note } }));
  }, []);
  const saveAndNewCounter = useCallback((noteOverride?: string) => {
    const cur = widgetsRef.current.counter;
    if (cur.mode === 'SUM' && cur.entries.length === 0) return;
    const log = buildCounterLogRecord(cur, {
      id: uid(),
      date: selectedDate || todayKey(),
      loggedAt: new Date().toISOString(),
      noteOverride,
    });
    mutate((s) => addFocusCounterLog(s, log));
    setWidgets((prev) => ({
      ...prev,
      counter:
        prev.counter.mode === 'SUM'
          ? { ...prev.counter, entries: [], note: '' }
          : { ...prev.counter, count: 0, note: '' },
    }));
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
  const isCounterActive =
    widgets.counter.mode === 'SUM' ? widgets.counter.entries.length > 0 : widgets.counter.count > 0;
  const isChallengeActive =
    widgets.challenge.step === 'LIVE' &&
    (widgets.challenge.timedStartedAt !== null ||
      Object.values(widgets.challenge.attemptsByParticipant).some((list) => list.length > 0));

  const value = useMemo<CoachWidgetsContextValue>(() => ({
    open: widgets.open, sizes: widgets.sizes, lastExpandedTool: widgets.lastExpandedTool,
    halfHeightPx: widgets.halfHeightPx, timer1: widgets.timer1, timer2: widgets.timer2,
    counter: widgets.counter, challenge: widgets.challenge, isTimer1Running, isTimer2Running,
    isCounterActive, isChallengeActive, activeGroupId, setActiveGroupId, toggleWidget, openWidget, closeWidget, setWidgetSize, setHalfHeightPx,
    setTimerMode, toggleMute, setStartDelay, toggleStopwatch, resetStopwatch, selectCountdownPreset, toggleCountdown,
    resetCountdown, addCountdownPreset, removeCountdownPreset, setTabataConfig, toggleTabata, resetTabata,
    skipTabataPhase, saveTabataPreset, deleteTabataPreset, applyTabataPreset, applyExternalTimerSnapshot, incrementCounter,
    setCounterMode, addCounterEntry, removeCounterEntry, resetCounter, setCounterNote, saveAndNewCounter,
    updateChallengeSetup, loadChallengeFromGroup, startChallenge, selectChallengeParticipant,
    logChallengeValue, undoLastChallengeAttempt, toggleChallengeTimed, resetChallengeTimedClock,
    stepChallengeTimedCursor, editChallengeTimedSlot, endChallenge, setChallengeResultsMeta,
    saveChallengeResult, rematchChallenge, newChallengeSetup,
  }), [
    widgets, isTimer1Running, isTimer2Running, isCounterActive, isChallengeActive, activeGroupId,
    toggleWidget, openWidget, closeWidget, setWidgetSize, setHalfHeightPx, setTimerMode, toggleMute, setStartDelay,
    toggleStopwatch, resetStopwatch, selectCountdownPreset, toggleCountdown, resetCountdown,
    addCountdownPreset, removeCountdownPreset, setTabataConfig, toggleTabata, resetTabata,
    skipTabataPhase, saveTabataPreset, deleteTabataPreset, applyTabataPreset, applyExternalTimerSnapshot, incrementCounter,
    setCounterMode, addCounterEntry, removeCounterEntry, resetCounter, setCounterNote, saveAndNewCounter,
    updateChallengeSetup, loadChallengeFromGroup, startChallenge, selectChallengeParticipant,
    logChallengeValue, undoLastChallengeAttempt, toggleChallengeTimed, resetChallengeTimedClock,
    stepChallengeTimedCursor, editChallengeTimedSlot, endChallenge, setChallengeResultsMeta,
    saveChallengeResult, rematchChallenge, newChallengeSetup,
  ]);

  return <CoachWidgetsContext.Provider value={value}>{children}</CoachWidgetsContext.Provider>;
}

export function useCoachWidgets(): CoachWidgetsContextValue {
  const ctx = useContext(CoachWidgetsContext);
  if (!ctx) throw new Error('useCoachWidgets must be used inside <CoachWidgetsProvider>');
  return ctx;
}
