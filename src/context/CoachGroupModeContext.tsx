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
import { resetExpandedTiles } from '../utils/expandedStore';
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
import { useAppState } from './AppContext';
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
  keepScreenAwake: boolean;
  androidPinScreen: boolean;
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
  activeGroup: CoachGroup | null;
  roster: SortedGroupRoster | null;
  selectedAthlete: CoachAthlete | null;
  selectedDiary: CoachAthleteDiary | null;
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
  setActiveTab: (tab: GroupModeTabId) => void;
  updateSessionSettings: (patch: Partial<CoachGroupModeSettings>) => void;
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

  const wakeLockRef = useRef<WakeLockController | null>(null);
  const groupModeSettings = useMemo(
    () => normalizeCoachGroupModeSettings(state.settings.coach?.groupMode),
    [state.settings.coach?.groupMode],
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

      mutate((prev) =>
        patchCoachGroupModeSettings(prev, {
          pin: undefined,
          ...(nextPinHash ? { pinHash: nextPinHash } : {}),
          ...(params.recoveryQuestion !== undefined ? { recoveryQuestion: params.recoveryQuestion } : {}),
          ...(params.recoveryAnswerHash !== undefined ? { recoveryAnswerHash: params.recoveryAnswerHash } : {}),
          lockApparatusTab: params.lockApparatusTab,
          keepScreenAwake: params.keepScreenAwake,
          androidPinScreen: params.androidPinScreen,
          lastGroupId: params.groupId,
        }),
      );
      seedGroupSkillsIntoDiaries(params.groupId);
      setActiveGroupId(params.groupId);
      clearAllRemovals(true);
      resetExpandedTiles();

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
        keepScreenAwake: params.keepScreenAwake,
        androidPinScreen: params.androidPinScreen,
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
      setSession((prev) => ({
        ...prev,
        groupId,
        selectedAthleteId: firstAthlete.id,
        activeTab: 'training',
      }));
    },
    [state.coachGroups, state.coachAthletes, state.coachAttendance, session.lockedDate, seedGroupSkillsIntoDiaries, setActiveGroupId, mutate],
  );

  const selectAthlete = useCallback((athleteId: string) => {
    clearAllRemovals(true);
    resetExpandedTiles();
    setSession((prev) => (prev.selectedAthleteId === athleteId ? prev : { ...prev, selectedAthleteId: athleteId }));
  }, []);

  const setActiveTab = useCallback((activeTab: GroupModeTabId) => {
    setSession((prev) => (prev.activeTab === activeTab ? prev : { ...prev, activeTab }));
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
        return {
          ...prev,
          lockApparatusTab: patch.lockApparatusTab ?? prev.lockApparatusTab,
          keepScreenAwake: patch.keepScreenAwake ?? prev.keepScreenAwake,
          androidPinScreen: nextPin,
        };
      });
    },
    [mutate],
  );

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
    activeGroup,
    roster,
    selectedAthlete,
    selectedDiary,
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
    setActiveTab,
    updateSessionSettings,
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
    activeGroup,
    roster,
    selectedAthlete,
    selectedDiary,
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
    setActiveTab,
    updateSessionSettings,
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
