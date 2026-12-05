import type { FocusChallengeSetup } from '../types';
import { createInitialChallengeSession, type FocusChallengeSessionState } from '../utils/focusChallenge';
import {
  createInitialTimerState,
  reconcileFlexibleTabata,
  reconcileTimers,
  type FocusTimerState,
} from '../utils/focusTimers';

export const FOCUS_SESSION_KEY = 'kohei_focus_session';

export type FocusToolId = 'timer' | 'counter' | 'challenge';
export type FocusToolSize = 'STRIP' | 'HALF' | 'FULL';

export interface FocusSessionState {
  active: boolean;
  lockedDate: string;
  toolOpen: Record<FocusToolId, boolean>;
  toolSize: Record<FocusToolId, FocusToolSize>;
  lastExpandedTool?: FocusToolId;
  halfHeightPx?: number;
  coexistHeightPx?: number;
  timer: FocusTimerState;
  counter: {
    count: number;
    note: string;
  };
  challenge: FocusChallengeSessionState;
}

export function createDefaultFocusSession(
  lockedDate: string,
  lastChallengeSetup?: FocusChallengeSetup,
  athleteName?: string,
): FocusSessionState {
  return {
    active: false,
    lockedDate,
    toolOpen: { timer: false, counter: false, challenge: false },
    toolSize: { timer: 'HALF', counter: 'HALF', challenge: 'HALF' },
    timer: createInitialTimerState(),
    counter: { count: 0, note: '' },
    challenge: createInitialChallengeSession(lastChallengeSetup, athleteName),
  };
}

export function readFocusSession(
  fallbackDate: string,
  lastChallengeSetup?: FocusChallengeSetup,
  athleteName?: string,
): FocusSessionState | null {
  try {
    const raw = localStorage.getItem(FOCUS_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FocusSessionState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.active) return null;
    const defaults = createDefaultFocusSession(parsed.lockedDate || fallbackDate, lastChallengeSetup, athleteName);
    const mergedTimer: FocusTimerState = {
      ...defaults.timer,
      ...(parsed.timer ?? {}),
      tabataConfig: {
        ...defaults.timer.tabataConfig,
        ...(parsed.timer?.tabataConfig ?? {}),
      },
    };
    let reconciled = reconcileTimers(mergedTimer, Date.now()).timer;
    if (reconciled.flexTabata) {
      // Modal-scoped Flexible Tabata without a persisted logId/blockTarget cannot resume after a full reload.
      reconciled = (reconciled.flexTabata.blockTarget || reconciled.flexTabata.logId)
        ? { ...reconciled, flexTabata: reconcileFlexibleTabata(reconciled.flexTabata, Date.now()).flex }
        : { ...reconciled, flexTabata: null };
    }
    return {
      active: true,
      lockedDate: typeof parsed.lockedDate === 'string' && parsed.lockedDate ? parsed.lockedDate : fallbackDate,
      toolOpen: {
        timer: Boolean(parsed.toolOpen?.timer),
        counter: Boolean(parsed.toolOpen?.counter),
        challenge: Boolean(parsed.toolOpen?.challenge),
      },
      toolSize: {
        timer: parsed.toolSize?.timer === 'STRIP' || parsed.toolSize?.timer === 'FULL' ? parsed.toolSize.timer : 'HALF',
        counter: parsed.toolSize?.counter === 'STRIP' || parsed.toolSize?.counter === 'FULL' ? parsed.toolSize.counter : 'HALF',
        challenge: parsed.toolSize?.challenge === 'STRIP' || parsed.toolSize?.challenge === 'FULL' ? parsed.toolSize.challenge : 'HALF',
      },
      lastExpandedTool:
        parsed.lastExpandedTool === 'timer' || parsed.lastExpandedTool === 'counter' || parsed.lastExpandedTool === 'challenge'
          ? parsed.lastExpandedTool
          : undefined,
      halfHeightPx: typeof parsed.halfHeightPx === 'number' && Number.isFinite(parsed.halfHeightPx) ? parsed.halfHeightPx : undefined,
      coexistHeightPx: typeof parsed.coexistHeightPx === 'number' && Number.isFinite(parsed.coexistHeightPx) ? parsed.coexistHeightPx : undefined,
      timer: reconciled,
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
              participants: Array.isArray(parsed.challenge.setup?.participants) && parsed.challenge.setup.participants.length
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
    return null;
  }
}

export function writeFocusSession(session: FocusSessionState): void {
  try {
    if (!session.active) {
      localStorage.removeItem(FOCUS_SESSION_KEY);
      return;
    }
    localStorage.setItem(FOCUS_SESSION_KEY, JSON.stringify(session));
  } catch { /* storage full or blocked */ }
}

export function clearFocusSession(): void {
  try {
    localStorage.removeItem(FOCUS_SESSION_KEY);
  } catch { /* nothing to clear */ }
}
