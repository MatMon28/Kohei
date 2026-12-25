import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ALL_GROUP_WIDGET_IDS,
  clearGroupModeSession,
  createDefaultCounterState,
  createDefaultGroupModeSession,
  readGroupModeSession,
  writeGroupModeSession,
  type FocusToolSize,
  type GroupModeSessionState,
} from '../storage/focusSession';
import type {
  CoachAthlete,
  CoachAthleteDiary,
  CoachGroup,
  CoachGroupModeSettings,
  FocusCounterMode,
  FocusCounterState,
  GroupModeTabId,
  GroupWidgetId,
  TrainingTileLayout,
} from '../types';
import {
  createEmptyAthleteDiary,
  getAthleteCounterState,
  sortGroupAthletesForRoster,
  syncCoachSkillsIntoDiary,
  type SortedGroupRoster,
} from '../utils/coachGroupMode';
import {
  clearPinLockout,
  hasCoachPin,
  hashCoachPin,
  isValidCoachPin,
  isValidCoachSecretHash,
} from '../utils/coachPin';
import { nowOn, todayKey } from '../utils/dates';
import { resetExpandedTiles, restoreExpandedTiles, snapshotExpandedTiles } from '../utils/expandedStore';
import {
  applyAddCounterEntry,
  applyIncrementCounter,
  applyInsertCounterEntry,
  applyRemoveCounterEntry,
  buildCounterLogRecord,
} from '../utils/focusChallengeRunner';
import { startFocusPinning, stopFocusPinning } from '../utils/focusNative';
import { createWakeLockController, type WakeLockController } from '../utils/focusWakeLock';
import { uid } from '../utils/ids';
import { fmt } from '../utils/search';
import { clearAllRemovals, offerRemovalUndo } from '../utils/undoRemoval';
import { addFocusCounterLog, patchCoachGroupModeSettings, upsertCoachAthleteDiary } from './actions';
import { useAppState, type ModalSpec, type OpenModal } from './AppContext';
import { normalizeCoachGroupModeSettings } from './appStorage';
import { useCoachWidgets } from './CoachWidgetsContext';

export interface LaunchGroupModeParams {
  groupId: string;
  /** Raw 4-digit PIN (hashed immediately before persisting); optional when `pinHash` or an existing saved hash is used. */
  pin?: string;
  pinHash?: string;
  recoveryQuestion?: string;
  recoveryAnswerHash?: string;
  lockApparatusTab: boolean;
  hideApparatusTab?: boolean;
  hideStatsTab?: boolean;
  keepScreenAwake: boolean;
  androidPinScreen: boolean;
}

export interface AthleteSessionState {
  activeTab: GroupModeTabId;
  expandedKeys: string[];
  scrollByTab: Partial<Record<GroupModeTabId, number>>;
  trainingPlanSummaryOpen: boolean;
  trainingTileLayout: TrainingTileLayout;
}

const DEFAULT_ATHLETE_SESSION: AthleteSessionState = {
  activeTab: 'training',
  expandedKeys: [],
  scrollByTab: {},
  trainingPlanSummaryOpen: true,
  trainingTileLayout: 'LIST',
};

function computeVisibleTabs(hideApparatusTab: boolean, hideStatsTab: boolean): GroupModeTabId[] {
  const tabs: GroupModeTabId[] = ['training'];
  if (!hideApparatusTab) tabs.push('routines');
  if (!hideStatsTab) tabs.push('stats');
  return tabs;
}

function clampTabToVisible(tab: GroupModeTabId, visible: readonly GroupModeTabId[]): GroupModeTabId {
  return visible.includes(tab) ? tab : 'training';
}

export type GroupPinPrompt =
  | { purpose: 'EXIT' }
  | { purpose: 'SETTINGS' }
  | null;

export interface GroupAthleteCounterController {
  state: FocusCounterState;
  incrementCounter: (delta: number) => void;
  setCounterMode: (mode: FocusCounterMode) => void;
  addCounterEntry: (value: number) => void;
  removeCounterEntry: (entryId: string) => void;
  resetCounter: () => void;
  setCounterNote: (note: string) => void;
  saveAndNewCounter: (note: string) => void;
}

interface CoachGroupModeContextValue {
  session: GroupModeSessionState;
  groupModeActive: boolean;
  groupModeSettings: CoachGroupModeSettings;
  visibleTabs: readonly GroupModeTabId[];
  activeGroup: CoachGroup | null;
  roster: SortedGroupRoster | null;
  selectedAthlete: CoachAthlete | null;
  selectedDiary: CoachAthleteDiary | null;
  selectedAthleteSession: AthleteSessionState;
  wakeLockActive: boolean;
  launchSheetOpen: boolean;
  openLaunchSheet: () => void;
  closeLaunchSheet: () => void;
  pinPrompt: GroupPinPrompt;
  dismissPinPrompt: () => void;
  confirmPinVerified: () => void;
  settingsModalOpen: boolean;
  closeSettingsModal: () => void;
  launchGroupMode: (params: LaunchGroupModeParams) => void;
  requestExitGroupMode: () => void;
  requestOpenSettings: () => void;
  emergencyResetAll: () => Promise<void>;
  switchGroup: (groupId: string) => void;
  selectAthlete: (athleteId: string) => void;
  switchAthleteByDelta: (delta: 1 | -1) => void;
  setActiveTab: (tab: GroupModeTabId) => void;
  updateSessionSettings: (patch: Partial<CoachGroupModeSettings>) => void;
  toggleLandscapeSidebar: () => void;
  setLandscapeSidebarCollapsed: (collapsed: boolean) => void;
  getAthleteSession: (athleteId: string) => AthleteSessionState;
  setAthleteScroll: (athleteId: string, tab: GroupModeTabId, top: number) => void;
  setAthletePlanSummaryOpen: (athleteId: string, open: boolean) => void;
  setAthleteTileLayout: (athleteId: string, layout: TrainingTileLayout) => void;
  athleteModalsById: Record<string, OpenModal[]>;
  openAthleteModal: (athleteId: string, spec: ModalSpec) => void;
  closeAthleteModal: (athleteId: string, modalId: string) => void;
  toggleWidget: (id: GroupWidgetId) => void;
  openWidget: (id: GroupWidgetId, size?: FocusToolSize) => void;
  closeWidget: (id: GroupWidgetId) => void;
  setWidgetSize: (id: GroupWidgetId, size: FocusToolSize) => void;
  setWidgetPanelWidthPx: (px: number) => void;
  toggleWidgetPanelCollapsed: () => void;
  setWidgetHeightPx: (id: GroupWidgetId, px: number) => void;
  setMobileHalfHeightPx: (px: number, coexist?: boolean) => void;
  athleteCounter: GroupAthleteCounterController;
}

const CoachGroupModeContext = createContext<CoachGroupModeContextValue | null>(null);

const clampPanelWidth = (px: number) => Math.max(280, Math.min(580, Math.round(px)));
const clampWidgetHeight = (px: number) => Math.max(150, Math.min(720, Math.round(px)));

export function CoachGroupModeProvider({ children }: { children: ReactNode }) {
  const { state, isCoach, mutate, resetAll, t } = useAppState();
  const { setActiveGroupId } = useCoachWidgets();

  const [session, setSession] = useState<GroupModeSessionState>(() => {
    const saved = readGroupModeSession(todayKey());
    return saved ?? createDefaultGroupModeSession(todayKey());
  });
  const [launchSheetOpen, setLaunchSheetOpen] = useState(false);
  const [pinPrompt, setPinPrompt] = useState<GroupPinPrompt>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [athleteModalsById, setAthleteModalsById] = useState<Record<string, OpenModal[]>>({});
  const [athleteSessions, setAthleteSessions] = useState<Record<string, AthleteSessionState>>({});

  const athleteSessionsRef = useRef<Record<string, AthleteSessionState>>({});
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);
  useEffect(() => {
    athleteSessionsRef.current = athleteSessions;
  }, [athleteSessions]);

  const wakeLockRef = useRef<WakeLockController | null>(null);
  const groupModeSettings = useMemo(
    () => normalizeCoachGroupModeSettings(state.settings.coach?.groupMode),
    [state.settings.coach?.groupMode],
  );
  const visibleTabs = useMemo(
    () => computeVisibleTabs(session.hideApparatusTab, session.hideStatsTab),
    [session.hideApparatusTab, session.hideStatsTab],
  );

  // Upgrade legacy plaintext Coach PINs to salted SHA-256 hashes automatically at rest
  useEffect(() => {
    if (!isCoach || groupModeSettings.pinHash || !groupModeSettings.pin) return;
    const legacyPin = groupModeSettings.pin;
    mutate((prev) =>
      patchCoachGroupModeSettings(prev, {
        pin: undefined,
        pinHash: hashCoachPin(legacyPin),
      }),
    );
  }, [isCoach, groupModeSettings.pinHash, groupModeSettings.pin, mutate]);

  // Persist active session so tablet reloads never bypass the Coach PIN lock
  useEffect(() => {
    if (!isCoach) return;
    writeGroupModeSession(session);
  }, [isCoach, session]);

  // Clean up native pinning & persisted session if leaving Coach Mode
  useEffect(() => {
    if (!isCoach && session.active) {
      wakeLockRef.current?.setActive(false);
      void stopFocusPinning();
      clearGroupModeSession();
    }
  }, [isCoach, session.active]);

  // Manage Screen Wake Lock strictly while Group Mode is active and keepScreenAwake is enabled
  useEffect(() => {
    const ctrl = createWakeLockController(setWakeLockActive);
    wakeLockRef.current = ctrl;
    return () => {
      ctrl.dispose();
      wakeLockRef.current = null;
    };
  }, []);

  useEffect(() => {
    wakeLockRef.current?.setActive(Boolean(isCoach && session.active && session.keepScreenAwake));
  }, [isCoach, session.active, session.keepScreenAwake]);

  const activeGroup = useMemo(() => {
    if (!session.active || !session.groupId) return null;
    return state.coachGroups.find((g) => g.id === session.groupId) ?? null;
  }, [session.active, session.groupId, state.coachGroups]);

  const roster = useMemo(() => {
    if (!activeGroup) return null;
    return sortGroupAthletesForRoster(
      activeGroup,
      state.coachAthletes,
      state.coachAttendance,
      session.lockedDate,
    );
  }, [activeGroup, state.coachAthletes, state.coachAttendance, session.lockedDate]);

  const selectedAthlete = useMemo(() => {
    if (!roster || roster.allOrdered.length === 0) return null;
    return (
      roster.allOrdered.find((a) => a.id === session.selectedAthleteId) ??
      roster.presentAthletes[0] ??
      roster.allOrdered[0] ??
      null
    );
  }, [roster, session.selectedAthleteId]);

  const selectedAthleteSession = useMemo<AthleteSessionState>(() => {
    if (!selectedAthlete) return DEFAULT_ATHLETE_SESSION;
    return athleteSessions[selectedAthlete.id] ?? DEFAULT_ATHLETE_SESSION;
  }, [selectedAthlete, athleteSessions]);

  const groupModeActive = Boolean(isCoach && session.active && activeGroup && selectedAthlete);

  // Keep CoachWidgetsContext's activeGroupId synced while Group Mode is active
  useEffect(() => {
    if (groupModeActive && activeGroup) {
      setActiveGroupId(activeGroup.id);
    }
  }, [groupModeActive, activeGroup, setActiveGroupId]);

  const selectedDiary = useMemo(() => {
    if (!selectedAthlete) return null;
    return (
      state.coachAthleteDiaries.find(
        (d) => d.id === selectedAthlete.id || d.athleteId === selectedAthlete.id,
      ) ?? createEmptyAthleteDiary(selectedAthlete.id)
    );
  }, [selectedAthlete, state.coachAthleteDiaries]);

  const seedGroupSkillsIntoDiaries = useCallback(
    (groupId: string) => {
      const nowIso = new Date().toISOString();
      mutate((prev) => {
        const groupAthletes = prev.coachAthletes.filter((a) => a.groupIds.includes(groupId));
        let diaries = prev.coachAthleteDiaries;
        let changed = false;
        for (const ath of groupAthletes) {
          if (!ath.skillsToLearn.length) continue;
          const existing =
            diaries.find((d) => d.id === ath.id || d.athleteId === ath.id) ??
            createEmptyAthleteDiary(ath.id, nowIso);
          const synced = syncCoachSkillsIntoDiary(existing, ath, nowIso);
          if (synced !== existing) {
            changed = true;
            const idx = diaries.findIndex((d) => d.id === ath.id || d.athleteId === ath.id);
            diaries =
              idx >= 0
                ? diaries.map((d, i) => (i === idx ? synced : d))
                : [...diaries, synced];
          }
        }
        return changed ? { ...prev, coachAthleteDiaries: diaries } : prev;
      });
    },
    [mutate],
  );

  const launchGroupMode = useCallback(
    (params: LaunchGroupModeParams) => {
      const today = todayKey();
      const group = state.coachGroups.find((g) => g.id === params.groupId);
      if (!group) return;
      const nextRoster = sortGroupAthletesForRoster(
        group,
        state.coachAthletes,
        state.coachAttendance,
        today,
      );
      const firstAthlete = nextRoster.presentAthletes[0] ?? nextRoster.allOrdered[0];
      if (!firstAthlete) return;

      const nextPinHash =
        params.pinHash && isValidCoachSecretHash(params.pinHash)
          ? params.pinHash
          : params.pin && isValidCoachPin(params.pin)
            ? hashCoachPin(params.pin)
            : groupModeSettings.pinHash;

      const hideApparatusTab = Boolean(params.hideApparatusTab);
      const hideStatsTab = Boolean(params.hideStatsTab);

      mutate((prev) =>
        patchCoachGroupModeSettings(prev, {
          pin: undefined,
          ...(nextPinHash ? { pinHash: nextPinHash } : {}),
          ...(params.recoveryQuestion !== undefined ? { recoveryQuestion: params.recoveryQuestion } : {}),
          ...(params.recoveryAnswerHash !== undefined ? { recoveryAnswerHash: params.recoveryAnswerHash } : {}),
          lockApparatusTab: params.lockApparatusTab,
          hideApparatusTab,
          hideStatsTab,
          keepScreenAwake: params.keepScreenAwake,
          androidPinScreen: params.androidPinScreen,
          lastGroupId: params.groupId,
        }),
      );
      seedGroupSkillsIntoDiaries(params.groupId);
      setActiveGroupId(params.groupId);
      clearAllRemovals(true);
      resetExpandedTiles();
      athleteSessionsRef.current = {};
      setAthleteSessions({});
      setAthleteModalsById({});

      if (params.androidPinScreen) {
        void startFocusPinning();
      }

      setSession({
        ...createDefaultGroupModeSession(today),
        active: true,
        groupId: params.groupId,
        selectedAthleteId: firstAthlete.id,
        activeTab: 'training',
        lockedDate: today,
        lockApparatusTab: params.lockApparatusTab,
        hideApparatusTab,
        hideStatsTab,
        keepScreenAwake: params.keepScreenAwake,
        androidPinScreen: params.androidPinScreen,
        sidebarCollapsedLandscape: false,
      });
      setLaunchSheetOpen(false);
    },
    [state.coachGroups, state.coachAthletes, state.coachAttendance, groupModeSettings.pinHash, mutate, seedGroupSkillsIntoDiaries, setActiveGroupId],
  );

  const performExitGroupMode = useCallback(() => {
    wakeLockRef.current?.setActive(false);
    void stopFocusPinning();
    clearGroupModeSession();
    clearPinLockout();
    clearAllRemovals(true);
    resetExpandedTiles();
    athleteSessionsRef.current = {};
    setAthleteSessions({});
    setAthleteModalsById({});
    setSettingsModalOpen(false);
    setPinPrompt(null);
    setSession(createDefaultGroupModeSession(todayKey()));
  }, []);

  const emergencyResetAll = useCallback(async () => {
    wakeLockRef.current?.setActive(false);
    await stopFocusPinning();
    clearGroupModeSession();
    clearPinLockout();
    clearAllRemovals(true);
    resetExpandedTiles();
    athleteSessionsRef.current = {};
    setAthleteSessions({});
    setAthleteModalsById({});
    setSettingsModalOpen(false);
    setLaunchSheetOpen(false);
    setPinPrompt(null);
    setSession(createDefaultGroupModeSession(todayKey()));
    await resetAll();
  }, [resetAll]);

  const requestExitGroupMode = useCallback(() => {
    if (!hasCoachPin(groupModeSettings)) {
      performExitGroupMode();
      return;
    }
    setPinPrompt({ purpose: 'EXIT' });
  }, [groupModeSettings, performExitGroupMode]);

  const requestOpenSettings = useCallback(() => {
    if (!hasCoachPin(groupModeSettings)) {
      setSettingsModalOpen(true);
      return;
    }
    setPinPrompt({ purpose: 'SETTINGS' });
  }, [groupModeSettings]);

  const dismissPinPrompt = useCallback(() => setPinPrompt(null), []);

  const confirmPinVerified = useCallback(() => {
    const current = pinPrompt;
    setPinPrompt(null);
    if (!current) return;
    if (current.purpose === 'EXIT') {
      performExitGroupMode();
    } else if (current.purpose === 'SETTINGS') {
      setSettingsModalOpen(true);
    }
  }, [pinPrompt, performExitGroupMode]);

  const switchGroup = useCallback(
    (groupId: string) => {
      const group = state.coachGroups.find((g) => g.id === groupId);
      if (!group) return;
      const nextRoster = sortGroupAthletesForRoster(
        group,
        state.coachAthletes,
        state.coachAttendance,
        session.lockedDate,
      );
      const firstAthlete = nextRoster.presentAthletes[0] ?? nextRoster.allOrdered[0];
      if (!firstAthlete) return;
      seedGroupSkillsIntoDiaries(groupId);
      setActiveGroupId(groupId);
      mutate((prev) => patchCoachGroupModeSettings(prev, { lastGroupId: groupId }));
      clearAllRemovals(true);
      resetExpandedTiles();
      athleteSessionsRef.current = {};
      setAthleteSessions({});
      setAthleteModalsById({});
      setSession((prev) => ({
        ...prev,
        groupId,
        selectedAthleteId: firstAthlete.id,
        activeTab: 'training',
      }));
    },
    [state.coachGroups, state.coachAthletes, state.coachAttendance, session.lockedDate, seedGroupSkillsIntoDiaries, setActiveGroupId, mutate],
  );

  const getAthleteSession = useCallback((athleteId: string): AthleteSessionState => {
    return athleteSessionsRef.current[athleteId] ?? DEFAULT_ATHLETE_SESSION;
  }, []);

  const setAthleteScroll = useCallback((athleteId: string, tab: GroupModeTabId, top: number) => {
    if (!athleteId) return;
    const rounded = Math.max(0, Math.round(top));
    const prev = athleteSessionsRef.current[athleteId] ?? { ...DEFAULT_ATHLETE_SESSION, scrollByTab: {} };
    if (prev.scrollByTab[tab] === rounded) return;
    const nextEntry: AthleteSessionState = {
      ...prev,
      scrollByTab: { ...prev.scrollByTab, [tab]: rounded },
    };
    athleteSessionsRef.current = { ...athleteSessionsRef.current, [athleteId]: nextEntry };
    setAthleteSessions((map) => ({ ...map, [athleteId]: nextEntry }));
  }, []);

  const setAthletePlanSummaryOpen = useCallback((athleteId: string, open: boolean) => {
    if (!athleteId) return;
    const prev = athleteSessionsRef.current[athleteId] ?? { ...DEFAULT_ATHLETE_SESSION, scrollByTab: {} };
    if (prev.trainingPlanSummaryOpen === open) return;
    const nextEntry: AthleteSessionState = { ...prev, trainingPlanSummaryOpen: open };
    athleteSessionsRef.current = { ...athleteSessionsRef.current, [athleteId]: nextEntry };
    setAthleteSessions((map) => ({ ...map, [athleteId]: nextEntry }));
  }, []);

  const setAthleteTileLayout = useCallback((athleteId: string, layout: TrainingTileLayout) => {
    if (!athleteId) return;
    const prev = athleteSessionsRef.current[athleteId] ?? { ...DEFAULT_ATHLETE_SESSION, scrollByTab: {} };
    if (prev.trainingTileLayout === layout) return;
    const nextEntry: AthleteSessionState = { ...prev, trainingTileLayout: layout };
    athleteSessionsRef.current = { ...athleteSessionsRef.current, [athleteId]: nextEntry };
    setAthleteSessions((map) => ({ ...map, [athleteId]: nextEntry }));
  }, []);

  const openAthleteModal = useCallback((athleteId: string, spec: ModalSpec) => {
    if (!athleteId) return;
    setAthleteModalsById((prev) => {
      const list = prev[athleteId] ?? [];
      return { ...prev, [athleteId]: [...list, { ...spec, id: uid() }] };
    });
  }, []);

  const closeAthleteModal = useCallback((athleteId: string, modalId: string) => {
    if (!athleteId) return;
    setAthleteModalsById((prev) => {
      const list = prev[athleteId];
      if (!list) return prev;
      const nextList = list.filter((m) => m.id !== modalId);
      if (nextList.length === list.length) return prev;
      if (nextList.length === 0) {
        const next = { ...prev };
        delete next[athleteId];
        return next;
      }
      return { ...prev, [athleteId]: nextList };
    });
  }, []);

  const selectAthlete = useCallback((athleteId: string) => {
    const cur = sessionRef.current;
    const prevId = cur.selectedAthleteId;
    if (prevId === athleteId) return;

    // Save outgoing athlete's tab, live scroll position, and expanded tiles for this session
    if (prevId) {
      const prevSaved = athleteSessionsRef.current[prevId] ?? { ...DEFAULT_ATHLETE_SESSION, scrollByTab: {} };
      const mainEl = typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>('[data-group-mode-shell] main[data-surface-scroll]')
        : null;
      const scrollTop = mainEl ? Math.max(0, Math.round(mainEl.scrollTop)) : (prevSaved.scrollByTab[cur.activeTab] ?? 0);
      const nextEntry: AthleteSessionState = {
        ...prevSaved,
        activeTab: cur.activeTab,
        expandedKeys: snapshotExpandedTiles(),
        scrollByTab: { ...prevSaved.scrollByTab, [cur.activeTab]: scrollTop },
      };
      athleteSessionsRef.current = { ...athleteSessionsRef.current, [prevId]: nextEntry };
      setAthleteSessions((map) => ({ ...map, [prevId]: nextEntry }));
    }

    // Restore incoming athlete's saved expanded tiles and tab (clamped to currently visible tabs)
    const incoming = athleteSessionsRef.current[athleteId];
    restoreExpandedTiles(incoming?.expandedKeys ?? []);
    const allowed = computeVisibleTabs(cur.hideApparatusTab, cur.hideStatsTab);
    const nextTab = clampTabToVisible(incoming?.activeTab ?? 'training', allowed);

    clearAllRemovals(true);
    setSession((prev) => ({ ...prev, selectedAthleteId: athleteId, activeTab: nextTab }));
  }, []);

  const switchAthleteByDelta = useCallback(
    (delta: 1 | -1) => {
      if (!roster) return;
      const curId = selectedAthlete?.id ?? sessionRef.current.selectedAthleteId;
      const pool =
        roster.presentAthletes.length > 1 && roster.presentAthletes.some((a) => a.id === curId)
          ? roster.presentAthletes
          : roster.allOrdered;
      if (pool.length <= 1) return;
      const idx = pool.findIndex((a) => a.id === curId);
      const nextIdx = idx < 0 ? 0 : (idx + delta + pool.length) % pool.length;
      const target = pool[nextIdx];
      if (target && target.id !== curId) {
        selectAthlete(target.id);
      }
    },
    [roster, selectedAthlete?.id, selectAthlete],
  );

  const setActiveTab = useCallback((activeTab: GroupModeTabId) => {
    setSession((prev) => {
      const allowed = computeVisibleTabs(prev.hideApparatusTab, prev.hideStatsTab);
      const nextTab = clampTabToVisible(activeTab, allowed);
      if (prev.selectedAthleteId) {
        const saved = athleteSessionsRef.current[prev.selectedAthleteId] ?? { ...DEFAULT_ATHLETE_SESSION, scrollByTab: {} };
        const nextEntry: AthleteSessionState = { ...saved, activeTab: nextTab };
        athleteSessionsRef.current = { ...athleteSessionsRef.current, [prev.selectedAthleteId]: nextEntry };
        setAthleteSessions((map) => ({ ...map, [prev.selectedAthleteId]: nextEntry }));
      }
      return prev.activeTab === nextTab ? prev : { ...prev, activeTab: nextTab };
    });
  }, []);

  const updateSessionSettings = useCallback(
    (patch: Partial<CoachGroupModeSettings>) => {
      mutate((prev) => patchCoachGroupModeSettings(prev, patch));
      setSession((prev) => {
        const nextPin = patch.androidPinScreen ?? prev.androidPinScreen;
        if (patch.androidPinScreen !== undefined && patch.androidPinScreen !== prev.androidPinScreen) {
          if (nextPin) void startFocusPinning();
          else void stopFocusPinning();
        }
        const nextHideApparatus = patch.hideApparatusTab ?? prev.hideApparatusTab;
        const nextHideStats = patch.hideStatsTab ?? prev.hideStatsTab;
        const nextVisible = computeVisibleTabs(nextHideApparatus, nextHideStats);
        return {
          ...prev,
          lockApparatusTab: patch.lockApparatusTab ?? prev.lockApparatusTab,
          hideApparatusTab: nextHideApparatus,
          hideStatsTab: nextHideStats,
          activeTab: clampTabToVisible(prev.activeTab, nextVisible),
          keepScreenAwake: patch.keepScreenAwake ?? prev.keepScreenAwake,
          androidPinScreen: nextPin,
        };
      });
    },
    [mutate],
  );

  const toggleLandscapeSidebar = useCallback(() => {
    setSession((prev) => ({ ...prev, sidebarCollapsedLandscape: !prev.sidebarCollapsedLandscape }));
  }, []);

  const setLandscapeSidebarCollapsed = useCallback((collapsed: boolean) => {
    setSession((prev) => (prev.sidebarCollapsedLandscape === collapsed ? prev : { ...prev, sidebarCollapsedLandscape: collapsed }));
  }, []);

  // ---- Widget Layout State (Closing never stops running timers or playing music!) ----
  const openWidget = useCallback((id: GroupWidgetId, size: FocusToolSize = 'HALF') => {
    setSession((prev) => {
      const nextSizes = { ...prev.widgetSizes, [id]: size };
      if (size === 'FULL') {
        for (const other of ALL_GROUP_WIDGET_IDS) {
          if (other !== id && nextSizes[other] === 'FULL') nextSizes[other] = 'HALF';
        }
      }
      return {
        ...prev,
        openWidgets: { ...prev.openWidgets, [id]: true },
        widgetSizes: nextSizes,
        lastExpandedWidget: size === 'STRIP' ? prev.lastExpandedWidget : id,
        widgetPanelCollapsed: false,
      };
    });
  }, []);

  const closeWidget = useCallback((id: GroupWidgetId) => {
    setSession((prev) => {
      const nextOpen = { ...prev.openWidgets, [id]: false };
      let nextLast = prev.lastExpandedWidget;
      if (nextLast === id) {
        nextLast = ALL_GROUP_WIDGET_IDS.find((w) => nextOpen[w] && prev.widgetSizes[w] !== 'STRIP');
      }
      return { ...prev, openWidgets: nextOpen, lastExpandedWidget: nextLast };
    });
  }, []);

  const toggleWidget = useCallback((id: GroupWidgetId) => {
    setSession((prev) => {
      const wasOpen = prev.openWidgets[id];
      if (wasOpen) {
        const nextOpen = { ...prev.openWidgets, [id]: false };
        let nextLast = prev.lastExpandedWidget;
        if (nextLast === id) {
          nextLast = ALL_GROUP_WIDGET_IDS.find((w) => nextOpen[w] && prev.widgetSizes[w] !== 'STRIP');
        }
        return { ...prev, openWidgets: nextOpen, lastExpandedWidget: nextLast };
      }
      const nextSize: FocusToolSize = prev.widgetSizes[id] === 'FULL' ? 'FULL' : 'HALF';
      return {
        ...prev,
        openWidgets: { ...prev.openWidgets, [id]: true },
        widgetSizes: { ...prev.widgetSizes, [id]: nextSize },
        lastExpandedWidget: id,
        widgetPanelCollapsed: false,
      };
    });
  }, []);

  const setWidgetSize = useCallback((id: GroupWidgetId, size: FocusToolSize) => {
    setSession((prev) => {
      const nextSizes = { ...prev.widgetSizes, [id]: size };
      if (size === 'FULL') {
        for (const other of ALL_GROUP_WIDGET_IDS) {
          if (other !== id && nextSizes[other] === 'FULL') nextSizes[other] = 'HALF';
        }
      }
      return {
        ...prev,
        openWidgets: { ...prev.openWidgets, [id]: true },
        widgetSizes: nextSizes,
        lastExpandedWidget: size === 'STRIP' ? (prev.lastExpandedWidget === id ? undefined : prev.lastExpandedWidget) : id,
        widgetPanelCollapsed: false,
      };
    });
  }, []);

  const setWidgetPanelWidthPx = useCallback((px: number) => {
    const clamped = clampPanelWidth(px);
    setSession((prev) => (prev.widgetPanelWidthPx === clamped ? prev : { ...prev, widgetPanelWidthPx: clamped }));
  }, []);

  const toggleWidgetPanelCollapsed = useCallback(() => {
    setSession((prev) => ({ ...prev, widgetPanelCollapsed: !prev.widgetPanelCollapsed }));
  }, []);

  const setWidgetHeightPx = useCallback((id: GroupWidgetId, px: number) => {
    const clamped = clampWidgetHeight(px);
    setSession((prev) => ({
      ...prev,
      widgetHeightsPx: { ...(prev.widgetHeightsPx ?? {}), [id]: clamped },
    }));
  }, []);

  const setMobileHalfHeightPx = useCallback((px: number, coexist = false) => {
    const rounded = Math.round(px);
    setSession((prev) => (coexist ? { ...prev, mobileCoexistHeightPx: rounded } : { ...prev, mobileHalfHeightPx: rounded }));
  }, []);

  // ---- Individual Per-Athlete Counter (stored on selectedAthlete's CoachAthleteDiary) ----
  const selectedAthleteId = selectedAthlete?.id ?? null;

  const mutateAthleteCounter = useCallback(
    (updater: (prevCounter: FocusCounterState) => FocusCounterState, targetAthleteId: string | null) => {
      if (!targetAthleteId) return;
      const nowIso = new Date().toISOString();
      mutate((prev) => {
        const diary =
          prev.coachAthleteDiaries.find((d) => d.id === targetAthleteId || d.athleteId === targetAthleteId) ??
          createEmptyAthleteDiary(targetAthleteId, nowIso);
        const nextCounter = updater(getAthleteCounterState(diary));
        return upsertCoachAthleteDiary(prev, { ...diary, counter: nextCounter, updatedAt: nowIso });
      });
    },
    [mutate],
  );

  const counterState = useMemo(
    () => getAthleteCounterState(selectedDiary ?? undefined),
    [selectedDiary],
  );

  const athleteCounter = useMemo<GroupAthleteCounterController>(() => ({
    state: counterState,
    incrementCounter: (delta) => mutateAthleteCounter((c) => applyIncrementCounter(c, delta), selectedAthleteId),
    setCounterMode: (mode) => mutateAthleteCounter((c) => ({ ...c, mode }), selectedAthleteId),
    addCounterEntry: (value) => {
      const entryId = uid();
      mutateAthleteCounter((c) => applyAddCounterEntry(c, value, entryId), selectedAthleteId);
    },
    removeCounterEntry: (entryId) => {
      if (!selectedAthleteId) return;
      const idx = counterState.entries.findIndex((e) => e.id === entryId);
      const removed = idx >= 0 ? counterState.entries[idx] : null;
      mutateAthleteCounter((c) => applyRemoveCounterEntry(c, entryId), selectedAthleteId);
      if (removed) {
        offerRemovalUndo(
          () => mutateAthleteCounter((c) => applyInsertCounterEntry(c, removed, idx), selectedAthleteId),
          { label: t.common.deleted },
        );
      }
    },
    resetCounter: () =>
      mutateAthleteCounter(
        (c) => (c.mode === 'SUM' ? { ...c, entries: [], note: '' } : { ...c, count: 0, note: '' }),
        selectedAthleteId,
      ),
    setCounterNote: (note) => mutateAthleteCounter((c) => ({ ...c, note }), selectedAthleteId),
    saveAndNewCounter: (note) => {
      if (!selectedAthleteId) return;
      const athName = selectedAthlete?.name;
      const noteText = [athName ? fmt(t.coach.groupMode.counterForAthlete, { name: athName }) : undefined, note.trim() || undefined]
        .filter(Boolean)
        .join(' · ');
      const log = buildCounterLogRecord(counterState, {
        id: uid(),
        date: session.lockedDate,
        loggedAt: nowOn(session.lockedDate),
        noteOverride: noteText,
      });
      if (log) {
        mutate((prev) => addFocusCounterLog(prev, log));
      }
      mutateAthleteCounter((c) => ({ ...createDefaultCounterState(), mode: c.mode }), selectedAthleteId);
    },
  }), [counterState, mutateAthleteCounter, mutate, selectedAthleteId, selectedAthlete?.name, session.lockedDate, t.coach.groupMode.counterForAthlete, t.common.deleted]);

  const value = useMemo<CoachGroupModeContextValue>(() => ({
    session,
    groupModeActive,
    groupModeSettings,
    visibleTabs,
    activeGroup,
    roster,
    selectedAthlete,
    selectedDiary,
    selectedAthleteSession,
    wakeLockActive,
    launchSheetOpen,
    openLaunchSheet: () => setLaunchSheetOpen(true),
    closeLaunchSheet: () => setLaunchSheetOpen(false),
    pinPrompt,
    dismissPinPrompt,
    confirmPinVerified,
    settingsModalOpen,
    closeSettingsModal: () => setSettingsModalOpen(false),
    launchGroupMode,
    requestExitGroupMode,
    requestOpenSettings,
    emergencyResetAll,
    switchGroup,
    selectAthlete,
    switchAthleteByDelta,
    setActiveTab,
    updateSessionSettings,
    toggleLandscapeSidebar,
    setLandscapeSidebarCollapsed,
    getAthleteSession,
    setAthleteScroll,
    setAthletePlanSummaryOpen,
    setAthleteTileLayout,
    athleteModalsById,
    openAthleteModal,
    closeAthleteModal,
    toggleWidget,
    openWidget,
    closeWidget,
    setWidgetSize,
    setWidgetPanelWidthPx,
    toggleWidgetPanelCollapsed,
    setWidgetHeightPx,
    setMobileHalfHeightPx,
    athleteCounter,
  }), [
    session,
    groupModeActive,
    groupModeSettings,
    visibleTabs,
    activeGroup,
    roster,
    selectedAthlete,
    selectedDiary,
    selectedAthleteSession,
    wakeLockActive,
    launchSheetOpen,
    pinPrompt,
    dismissPinPrompt,
    confirmPinVerified,
    settingsModalOpen,
    launchGroupMode,
    requestExitGroupMode,
    requestOpenSettings,
    emergencyResetAll,
    switchGroup,
    selectAthlete,
    switchAthleteByDelta,
    setActiveTab,
    updateSessionSettings,
    toggleLandscapeSidebar,
    setLandscapeSidebarCollapsed,
    getAthleteSession,
    setAthleteScroll,
    setAthletePlanSummaryOpen,
    setAthleteTileLayout,
    athleteModalsById,
    openAthleteModal,
    closeAthleteModal,
    toggleWidget,
    openWidget,
    closeWidget,
    setWidgetSize,
    setWidgetPanelWidthPx,
    toggleWidgetPanelCollapsed,
    setWidgetHeightPx,
    setMobileHalfHeightPx,
    athleteCounter,
  ]);

  return (
    <CoachGroupModeContext.Provider value={value}>
      {children}
    </CoachGroupModeContext.Provider>
  );
}

export function useCoachGroupMode(): CoachGroupModeContextValue {
  const ctx = useContext(CoachGroupModeContext);
  if (!ctx) throw new Error('useCoachGroupMode must be used inside <CoachGroupModeProvider>');
  return ctx;
}

export function useCoachGroupModeOptional(): CoachGroupModeContextValue | null {
  return useContext(CoachGroupModeContext);
}
