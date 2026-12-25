import type {
  CoachWidgetId,
  FocusChallengeSetup,
  FocusCounterEntry,
  FocusCounterMode,
  FocusCounterState,
  FocusTabataConfig,
  GroupModeTabId,
  GroupWidgetId,
} from '../types';
export type { FocusCounterEntry, FocusCounterState };
import { createInitialChallengeSession, type FocusChallengeSessionState } from '../utils/focusChallenge';
import { applySetTabataConfig } from '../utils/focusTimerRunner';
import { isPreviewMode } from '../utils/previewMode';
import {
  clampEarlyStartSeconds,
  createInitialTimerState,
  reconcileFlexibleTabata,
  reconcileTimers,
  sanitizeTimerStartDelay,
  type FocusTimerState,
} from '../utils/focusTimers';

export function sanitizeTabataConfig(config: FocusTabataConfig): FocusTabataConfig {
  return {
    workSeconds: Math.max(1, Math.round(config.workSeconds)),
    restSeconds: Math.max(0, Math.round(config.restSeconds)),
    rounds: Math.max(1, Math.round(config.rounds)),
    prepSeconds: Math.max(0, Math.round(config.prepSeconds)),
    earlyStartSeconds: clampEarlyStartSeconds(config.earlyStartSeconds),
  };
}

export function normalizeTabataConfig(raw: unknown): FocusTabataConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<FocusTabataConfig>;
  if (
    typeof r.workSeconds !== 'number' ||
    !Number.isFinite(r.workSeconds) ||
    typeof r.rounds !== 'number' ||
    !Number.isFinite(r.rounds)
  ) {
    return undefined;
  }
  return sanitizeTabataConfig({
    workSeconds: r.workSeconds,
    restSeconds: typeof r.restSeconds === 'number' && Number.isFinite(r.restSeconds) ? r.restSeconds : 20,
    rounds: r.rounds,
    prepSeconds: typeof r.prepSeconds === 'number' && Number.isFinite(r.prepSeconds) ? r.prepSeconds : 10,
    earlyStartSeconds: typeof r.earlyStartSeconds === 'number' ? r.earlyStartSeconds : 0,
  });
}

function sanitizeChallengeState(raw: unknown, defaults: FocusChallengeSessionState): FocusChallengeSessionState {
  if (!raw || typeof raw !== 'object') return defaults;
  const c = raw as Partial<FocusChallengeSessionState>;
  return {
    ...defaults,
    ...c,
    setup: {
      ...defaults.setup,
      ...(c.setup ?? {}),
      participants:
        Array.isArray(c.setup?.participants) && c.setup.participants.length
          ? c.setup.participants
          : defaults.setup.participants,
    },
    attemptsByParticipant: c.attemptsByParticipant ?? defaults.attemptsByParticipant,
    timedEntries: Array.isArray(c.timedEntries) ? c.timedEntries : [],
    timedCursor: typeof c.timedCursor === 'number' ? c.timedCursor : 0,
  };
}

export const FOCUS_SESSION_KEY = 'kohei_focus_session';

export type FocusToolId = 'timer' | 'counter' | 'challenge';
export type FocusToolSize = 'STRIP' | 'HALF' | 'FULL';

export function createDefaultCounterState(): FocusCounterState {
  return { mode: 'TAP', count: 0, entries: [], note: '' };
}

export function sanitizeCounterState(raw: unknown): FocusCounterState {
  if (!raw || typeof raw !== 'object') return createDefaultCounterState();
  const c = raw as Partial<FocusCounterState>;
  const mode: FocusCounterMode = c.mode === 'SUM' ? 'SUM' : 'TAP';
  const count = typeof c.count === 'number' && Number.isFinite(c.count) ? c.count : 0;
  const entries: FocusCounterEntry[] = Array.isArray(c.entries)
    ? c.entries.filter(
        (e): e is FocusCounterEntry =>
          Boolean(e) &&
          typeof e === 'object' &&
          typeof (e as FocusCounterEntry).id === 'string' &&
          typeof (e as FocusCounterEntry).value === 'number' &&
          Number.isFinite((e as FocusCounterEntry).value),
      )
    : [];
  const note = typeof c.note === 'string' ? c.note : '';
  return { mode, count, entries, note };
}

export interface FocusSessionState {
  active: boolean;
  lockedDate: string;
  toolOpen: Record<FocusToolId, boolean>;
  toolSize: Record<FocusToolId, FocusToolSize>;
  lastExpandedTool?: FocusToolId;
  halfHeightPx?: number;
  coexistHeightPx?: number;
  timer: FocusTimerState;
  counter: FocusCounterState;
  challenge: FocusChallengeSessionState;
}

export function createDefaultFocusSession(
  lockedDate: string,
  lastChallengeSetup?: FocusChallengeSetup,
  athleteName?: string,
  lastTabataConfig?: FocusTabataConfig,
): FocusSessionState {
  const timer = createInitialTimerState();
  if (lastTabataConfig) {
    timer.tabataConfig = { ...lastTabataConfig };
    timer.tabataRemainingMs =
      (lastTabataConfig.prepSeconds > 0 ? lastTabataConfig.prepSeconds : lastTabataConfig.workSeconds) * 1000;
  }
  return {
    active: false,
    lockedDate,
    toolOpen: { timer: false, counter: false, challenge: false },
    toolSize: { timer: 'HALF', counter: 'HALF', challenge: 'HALF' },
    timer,
    counter: createDefaultCounterState(),
    challenge: createInitialChallengeSession(lastChallengeSetup, athleteName),
  };
}

export function readFocusSession(
  fallbackDate: string,
  lastChallengeSetup?: FocusChallengeSetup,
  athleteName?: string,
  lastTabataConfig?: FocusTabataConfig,
): FocusSessionState | null {
  if (isPreviewMode()) return null;
  try {
    const raw = localStorage.getItem(FOCUS_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FocusSessionState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.active) return null;
    const defaults = createDefaultFocusSession(
      parsed.lockedDate || fallbackDate,
      lastChallengeSetup,
      athleteName,
      lastTabataConfig,
    );
    const mergedTimer: FocusTimerState = {
      ...defaults.timer,
      ...(parsed.timer ?? {}),
      startDelaySeconds: sanitizeTimerStartDelay(parsed.timer?.startDelaySeconds),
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
      counter: sanitizeCounterState(parsed.counter),
      challenge: sanitizeChallengeState(parsed.challenge, defaults.challenge),
    };
  } catch {
    return null;
  }
}

export function writeFocusSession(session: FocusSessionState): void {
  if (isPreviewMode()) return;
  try {
    if (!session.active) {
      localStorage.removeItem(FOCUS_SESSION_KEY);
      return;
    }
    localStorage.setItem(FOCUS_SESSION_KEY, JSON.stringify(session));
  } catch { /* storage full or blocked */ }
}

export function clearFocusSession(): void {
  if (isPreviewMode()) return;
  try {
    localStorage.removeItem(FOCUS_SESSION_KEY);
  } catch { /* nothing to clear */ }
}

export const COACH_WIDGETS_KEY = 'kohei_coach_widgets';

export interface CoachWidgetsPersistedState {
  open: Record<CoachWidgetId, boolean>;
  sizes: Record<CoachWidgetId, FocusToolSize>;
  lastExpandedTool?: CoachWidgetId;
  halfHeightPx?: number;
  timer1: FocusTimerState;
  timer2: FocusTimerState;
  counter: FocusCounterState;
  challenge: FocusChallengeSessionState;
}

function createDefaultCoachWidgetsState(
  lastChallengeSetup?: FocusChallengeSetup,
  lastTabataConfig?: FocusTabataConfig,
): CoachWidgetsPersistedState {
  const timer1 = createInitialTimerState();
  const timer2 = { ...createInitialTimerState(), mode: 'COUNTDOWN' as const };
  if (lastTabataConfig) {
    const remMs = (lastTabataConfig.prepSeconds > 0 ? lastTabataConfig.prepSeconds : lastTabataConfig.workSeconds) * 1000;
    timer1.tabataConfig = { ...lastTabataConfig };
    timer1.tabataRemainingMs = remMs;
    timer2.tabataConfig = { ...lastTabataConfig };
    timer2.tabataRemainingMs = remMs;
  }
  return {
    open: { timer1: false, timer2: false, counter: false, challenge: false },
    sizes: { timer1: 'STRIP', timer2: 'STRIP', counter: 'STRIP', challenge: 'HALF' },
    timer1,
    timer2,
    counter: createDefaultCounterState(),
    challenge: createInitialChallengeSession(lastChallengeSetup),
  };
}

export function readPersistedCoachWidgets(
  lastChallengeSetup?: FocusChallengeSetup,
  lastTabataConfig?: FocusTabataConfig,
): CoachWidgetsPersistedState {
  const defaults = createDefaultCoachWidgetsState(lastChallengeSetup, lastTabataConfig);
  if (isPreviewMode()) return defaults;
  try {
    const raw = localStorage.getItem(COACH_WIDGETS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CoachWidgetsPersistedState>;
    if (!parsed || typeof parsed !== 'object') return defaults;
    const now = Date.now();
    const mergeTimer = (base: FocusTimerState, inc?: Partial<FocusTimerState>): FocusTimerState => {
      const reconciled = reconcileTimers(
        {
          ...base,
          ...(inc ?? {}),
          startDelaySeconds: sanitizeTimerStartDelay(inc?.startDelaySeconds),
          tabataConfig: { ...base.tabataConfig, ...(inc?.tabataConfig ?? {}) },
        },
        now,
      ).timer;
      if (lastTabataConfig && (reconciled.tabataPhase === 'IDLE' || reconciled.tabataPhase === 'DONE')) {
        return applySetTabataConfig(reconciled, lastTabataConfig);
      }
      return reconciled;
    };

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
      lastExpandedTool:
        parsed.lastExpandedTool === 'timer1' ||
        parsed.lastExpandedTool === 'timer2' ||
        parsed.lastExpandedTool === 'counter' ||
        parsed.lastExpandedTool === 'challenge'
          ? parsed.lastExpandedTool
          : undefined,
      halfHeightPx:
        typeof parsed.halfHeightPx === 'number' && Number.isFinite(parsed.halfHeightPx)
          ? parsed.halfHeightPx
          : undefined,
      timer1: mergeTimer(defaults.timer1, parsed.timer1),
      timer2: mergeTimer(defaults.timer2, parsed.timer2),
      counter: sanitizeCounterState(parsed.counter),
      challenge: sanitizeChallengeState(parsed.challenge, defaults.challenge),
    };
  } catch {
    return defaults;
  }
}

export function writePersistedCoachWidgets(state: CoachWidgetsPersistedState): void {
  if (isPreviewMode()) return;
  try {
    localStorage.setItem(COACH_WIDGETS_KEY, JSON.stringify(state));
  } catch { /* storage full or blocked */ }
}

export function clearPersistedCoachWidgets(): void {
  if (isPreviewMode()) return;
  try {
    localStorage.removeItem(COACH_WIDGETS_KEY);
  } catch { /* nothing to clear */ }
}

const GROUP_MODE_SESSION_KEY = 'kohei_group_mode_session';

export const ALL_GROUP_WIDGET_IDS: readonly GroupWidgetId[] = ['timer1', 'timer2', 'counter', 'music', 'challenge'];

export interface GroupModeSessionState {
  active: boolean;
  groupId: string;
  selectedAthleteId: string;
  activeTab: GroupModeTabId;
  lockedDate: string;
  lockApparatusTab: boolean;
  hideApparatusTab: boolean;
  hideStatsTab: boolean;
  keepScreenAwake: boolean;
  androidPinScreen: boolean;
  sidebarCollapsedLandscape?: boolean;
  openWidgets: Record<GroupWidgetId, boolean>;
  widgetSizes: Record<GroupWidgetId, FocusToolSize>;
  lastExpandedWidget?: GroupWidgetId;
  widgetPanelWidthPx?: number;
  widgetPanelCollapsed?: boolean;
  widgetHeightsPx?: Partial<Record<GroupWidgetId, number>>;
  mobileHalfHeightPx?: number;
  mobileCoexistHeightPx?: number;
}

export function createDefaultGroupModeSession(lockedDate: string): GroupModeSessionState {
  return {
    active: false,
    groupId: '',
    selectedAthleteId: '',
    activeTab: 'training',
    lockedDate,
    lockApparatusTab: true,
    hideApparatusTab: false,
    hideStatsTab: false,
    keepScreenAwake: true,
    androidPinScreen: false,
    sidebarCollapsedLandscape: false,
    openWidgets: { timer1: false, timer2: false, counter: false, music: false, challenge: false },
    widgetSizes: { timer1: 'HALF', timer2: 'HALF', counter: 'HALF', music: 'HALF', challenge: 'HALF' },
  };
}

function isGroupWidgetId(v: unknown): v is GroupWidgetId {
  return v === 'timer1' || v === 'timer2' || v === 'counter' || v === 'music' || v === 'challenge';
}

function isFocusToolSize(v: unknown): v is FocusToolSize {
  return v === 'STRIP' || v === 'HALF' || v === 'FULL';
}

export function readGroupModeSession(fallbackDate: string): GroupModeSessionState | null {
  if (isPreviewMode()) return null;
  try {
    const raw = localStorage.getItem(GROUP_MODE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GroupModeSessionState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.active || typeof parsed.groupId !== 'string' || !parsed.groupId) {
      return null;
    }
    const defaults = createDefaultGroupModeSession(fallbackDate);
    const hideApparatusTab = Boolean(parsed.hideApparatusTab);
    const hideStatsTab = Boolean(parsed.hideStatsTab);
    const rawTab: GroupModeTabId =
      parsed.activeTab === 'routines' || parsed.activeTab === 'stats' ? parsed.activeTab : 'training';
    const activeTab: GroupModeTabId =
      (rawTab === 'routines' && hideApparatusTab) || (rawTab === 'stats' && hideStatsTab)
        ? 'training'
        : rawTab;
    const openWidgets: Record<GroupWidgetId, boolean> = {
      timer1: Boolean(parsed.openWidgets?.timer1),
      timer2: Boolean(parsed.openWidgets?.timer2),
      counter: Boolean(parsed.openWidgets?.counter),
      music: Boolean(parsed.openWidgets?.music),
      challenge: Boolean(parsed.openWidgets?.challenge),
    };
    const widgetSizes: Record<GroupWidgetId, FocusToolSize> = {
      timer1: isFocusToolSize(parsed.widgetSizes?.timer1) ? parsed.widgetSizes.timer1 : defaults.widgetSizes.timer1,
      timer2: isFocusToolSize(parsed.widgetSizes?.timer2) ? parsed.widgetSizes.timer2 : defaults.widgetSizes.timer2,
      counter: isFocusToolSize(parsed.widgetSizes?.counter) ? parsed.widgetSizes.counter : defaults.widgetSizes.counter,
      music: isFocusToolSize(parsed.widgetSizes?.music) ? parsed.widgetSizes.music : defaults.widgetSizes.music,
      challenge: isFocusToolSize(parsed.widgetSizes?.challenge) ? parsed.widgetSizes.challenge : defaults.widgetSizes.challenge,
    };
    const widgetHeightsPx: Partial<Record<GroupWidgetId, number>> = {};
    if (parsed.widgetHeightsPx && typeof parsed.widgetHeightsPx === 'object') {
      for (const id of ALL_GROUP_WIDGET_IDS) {
        const val = parsed.widgetHeightsPx[id];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 140 && val <= 760) {
          widgetHeightsPx[id] = Math.round(val);
        }
      }
    }
    return {
      active: true,
      groupId: parsed.groupId,
      selectedAthleteId: typeof parsed.selectedAthleteId === 'string' ? parsed.selectedAthleteId : '',
      activeTab,
      lockedDate: typeof parsed.lockedDate === 'string' && parsed.lockedDate ? parsed.lockedDate : fallbackDate,
      lockApparatusTab: parsed.lockApparatusTab !== false,
      hideApparatusTab,
      hideStatsTab,
      keepScreenAwake: parsed.keepScreenAwake !== false,
      androidPinScreen: Boolean(parsed.androidPinScreen),
      sidebarCollapsedLandscape: Boolean(parsed.sidebarCollapsedLandscape),
      openWidgets,
      widgetSizes,
      lastExpandedWidget: isGroupWidgetId(parsed.lastExpandedWidget) ? parsed.lastExpandedWidget : undefined,
      widgetPanelWidthPx:
        typeof parsed.widgetPanelWidthPx === 'number' && Number.isFinite(parsed.widgetPanelWidthPx)
          ? Math.max(280, Math.min(580, Math.round(parsed.widgetPanelWidthPx)))
          : undefined,
      widgetPanelCollapsed: Boolean(parsed.widgetPanelCollapsed),
      widgetHeightsPx: Object.keys(widgetHeightsPx).length ? widgetHeightsPx : undefined,
      mobileHalfHeightPx:
        typeof parsed.mobileHalfHeightPx === 'number' && Number.isFinite(parsed.mobileHalfHeightPx)
          ? parsed.mobileHalfHeightPx
          : undefined,
      mobileCoexistHeightPx:
        typeof parsed.mobileCoexistHeightPx === 'number' && Number.isFinite(parsed.mobileCoexistHeightPx)
          ? parsed.mobileCoexistHeightPx
          : undefined,
    };
  } catch {
    return null;
  }
}

export function writeGroupModeSession(session: GroupModeSessionState): void {
  if (isPreviewMode()) return;
  try {
    if (!session.active) {
      localStorage.removeItem(GROUP_MODE_SESSION_KEY);
      return;
    }
    localStorage.setItem(GROUP_MODE_SESSION_KEY, JSON.stringify(session));
  } catch { /* storage full or blocked */ }
}

export function clearGroupModeSession(): void {
  if (isPreviewMode()) return;
  try {
    localStorage.removeItem(GROUP_MODE_SESSION_KEY);
  } catch { /* nothing to clear */ }
}

export const PIN_LOCKOUT_KEY = 'kohei_coach_pin_lockout';

export function readPinLockoutRaw(): string | null {
  if (isPreviewMode()) return null;
  try {
    return localStorage.getItem(PIN_LOCKOUT_KEY);
  } catch {
    return null;
  }
}

export function writePinLockoutRaw(raw: string | null): void {
  if (isPreviewMode()) return;
  try {
    if (!raw) {
      localStorage.removeItem(PIN_LOCKOUT_KEY);
      return;
    }
    localStorage.setItem(PIN_LOCKOUT_KEY, raw);
  } catch { /* storage full or blocked */ }
}

export function clearPinLockout(): void {
  if (isPreviewMode()) return;
  try {
    localStorage.removeItem(PIN_LOCKOUT_KEY);
  } catch { /* nothing to clear */ }
}
