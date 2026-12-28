import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { APPARATUS, DISCIPLINE_APPARATUS, getVisibleCoachTabs, getVisibleGymnastTabs } from '../data/apparatus';
import { getCachedCopCatalog, getCachedCopSkill, loadCopCatalog, toSkill } from '../data/copCatalog';
import { getCachedFgiSkill, getCachedFgiSkills, loadFgiCatalogs } from '../data/fgiCatalogLoader';
import { getCachedLocale, hasCachedLocale, loadLocale } from '../i18n/loader';
import type { Translations } from '../i18n/translations';
import { writeBootCache } from '../storage/bootCache';
import { clearFocusSession } from '../storage/focusSession';
import { garbageCollectOrphanAudioBinaries } from '../storage/audioStore';
import {
  clearAllAudioBinaries, clearShareInboxDb, deleteProfileData, flushPersistence,
  getPersistenceError, hasPendingWrites, listProfiles, loadStateForProfile, persistState, requestPersistentStorage,
  retryPersistence, saveProfileState, subscribePersistenceError, switchActiveProfile, wipeStorage,
  type PersistenceError,
} from '../storage/repository';
import { subscribeTabSync } from '../storage/tabSync';
import { clearAllRemovals, setActiveUndoProfileId } from '../utils/undoRemoval';
import {
  clearTrainingTilesExpanded,
  resetExpandedTiles,
  setTileExpanded,
  setTilesExpandedMany,
  toggleTileExpanded,
} from '../utils/expandedStore';
import type { Apparatus, AppState, CoachMusicTargetType, CopCatalogSkill, DayPlan, GroupSessionViewConfig, GymnastProfile, Language, LearningSkill, PrepCircuitConfig, PrepExerciseItem, PrepPlanMode, PrepTabataConfig, SharedPlanScope, Skill, TabId, TrainingDayMeta } from '../types';
import type { AttemptKind } from '../utils/attempts';
import type { DraftImportFile } from '../utils/musicImportLogic';
import { todayKey } from '../utils/dates';
import { uid } from '../utils/ids';
import { disableFocusDnd, stopFocusPinning } from '../utils/focusNative';
import { setHapticsEnabled } from '../utils/haptics';
import { applyMotionTokens } from '../utils/spring';
import { applyTheme, subscribeSystemColorMode } from '../utils/themes';
import { emptyState } from './appStorage';

/** Dialogs that can be opened from anywhere (and stacked: picker -> new skill -> back). */
export type ModalSpec =
  | { type: 'log'; apparatus: Apparatus; date: string; dockId?: string }
  | { type: 'attempt'; kind: AttemptKind; attemptId: string }
  | { type: 'skill'; skillId?: string; apparatus?: Apparatus; name?: string; stacked?: boolean; addToLearning?: boolean; onSaved?: (id: string) => void; dockId?: string }
  | {
      type: 'skillDetail';
      skillId: string;
      stacked?: boolean;
      selectorMode?: 'routine' | 'vault' | 'skills';
      selectedCount?: number;
      onAddFromSelector?: (skillId: string) => void;
      onRemoveFromSelector?: (skillId: string) => void;
    }
  | { type: 'addSkill'; apparatus?: Apparatus; dockId?: string }
  | { type: 'copBrowser'; apparatus: Apparatus }
  | { type: 'routine'; routineId?: string; apparatus?: Apparatus; name?: string; stacked?: boolean; onSaved?: (id: string) => void; dockId?: string }
  | { type: 'vault'; routineId?: string; name?: string; stacked?: boolean; onSaved?: (id: string) => void; dockId?: string }
  | {
      type: 'prepPlan';
      planId?: string;
      categoryId?: string;
      duplicateFromId?: string;
      dockId?: string;
      /** When opened from Training, edits today's entry and offers "Save for today" + "Update saved plan". */
      trainingContext?: {
        date: string;
        logId?: string;
        blockTarget?: { sessionId: string; blockId: string };
        initialEntry: {
          title: string;
          mode: PrepPlanMode;
          items: Array<PrepExerciseItem & { done?: boolean }>;
          tabata?: PrepTabataConfig;
          circuit?: PrepCircuitConfig;
          durationMinutes?: number;
          notes?: string;
        };
      };
    }
  | { type: 'prepLog'; logId?: string; categoryId?: string; planId?: string; date?: string; blockContext?: { sessionId: string; blockId: string }; dockId?: string }
  | { type: 'prepCategories'; dockId?: string }
  | { type: 'quickStats'; kind: 'routine' | 'skill' | 'prep'; targetId: string }
  | { type: 'meet'; meetId?: string; dockId?: string }
  | { type: 'profile' }
  | { type: 'settings' }
  | { type: 'planTemplates'; initialTemplateId?: string }
  | { type: 'saveWeekAsPlan'; weekStart: string }
  | { type: 'saveDayAsPlan'; date: string }
  | { type: 'applyPlanTemplate'; templateId: string; defaultStartDate?: string }
  | { type: 'copyFromPast'; targetType: 'week'; toWeekStart: string }
  | { type: 'copyFromPast'; targetType: 'day'; toDate: string }
  | { type: 'copyFromPast'; targetType: 'apparatus'; toDate: string; apparatus: Apparatus; targetSessionId?: string; replaceBlockId?: string }
  | { type: 'coachBlock'; groupId?: string; athleteId?: string; date: string; sessionId?: string; blockId?: string; defaultStartTime?: string; defaultScope?: 'DAY' | 'RECURRING'; dockId?: string }
  | { type: 'coachGroup'; groupId?: string; dockId?: string }
  | { type: 'coachCompetition'; groupId: string; competitionId?: string; defaultDate?: string; dockId?: string }
  | { type: 'coachGroupAttendance'; groupId: string }
  | { type: 'coachAllNotes'; groupId: string; onJumpToDay?: (date: string, groupId?: string) => void }
  | { type: 'gymnastAllNotes' }
  | { type: 'coachAthlete'; athleteId?: string; initialTab?: 'attendance' | 'injuries' | 'skills' | 'notes'; defaultGroupId?: string; dockId?: string }
  | { type: 'coachInjury'; athleteId: string; injuryId?: string; date?: string; dockId?: string }
  | { type: 'coachPerson'; personId?: string; dockId?: string }
  | { type: 'coachHours'; personId: string }
  | { type: 'coachPlanTemplates'; groupId: string; weekStart: string }
  | { type: 'coachCopyWeek'; groupId: string; toWeekStart: string; athleteId?: string }
  | {
      type: 'coachSharePlan';
      groupId?: string;
      weekStart: string;
      date?: string;
      scope?: SharedPlanScope;
      dockId?: string;
    }
  | {
      type: 'coachImportPlan';
      initialRaw?: string;
      defaultWeekStart?: string;
      onImported?: (result: { targetGroupId: string; focusDate: string }) => void;
    }
  | { type: 'musicImport'; initialItems: DraftImportFile[]; source?: 'whatsapp' | 'share' | 'files'; pendingShare?: 'pwa' | 'native' }
  | { type: 'musicNewFolder'; folderId?: string }
  | { type: 'musicAddSong'; targetType: CoachMusicTargetType; targetId: string }
  | { type: 'musicTrim'; assignmentId: string }
  | { type: 'musicCopy'; sourceAssignmentId: string }
  | { type: 'musicBundle' };

export type OpenModal = ModalSpec & { id: string };

export interface ConfirmOptions { title: string; message?: string; confirmLabel?: string; danger?: boolean }
interface PendingConfirm extends ConfirmOptions { resolve: (ok: boolean) => void }

export interface AppStateContextValue {
  state: AppState;
  isCoach: boolean;
  profiles: GymnastProfile[];
  refreshProfiles: () => Promise<void>;
  switchProfile: (profileId: string) => Promise<void>;
  createSecondProfile: (nextState: AppState) => Promise<void>;
  deleteAccount: (profileId: string) => Promise<void>;
  /** Applies a pure transition (see context/actions.ts). Persisted to IndexedDB after the render. */
  mutate: (fn: (state: AppState) => AppState) => void;
  replaceState: (next: AppState, options?: { skipPersist?: boolean }) => void;
  resetAll: () => Promise<void>;
  persistenceError: PersistenceError | null;
  retrySave: () => Promise<boolean>;
  lang: Language;
  t: Translations;
  /** Apparatus of the athlete's discipline, in Olympic order. */
  apparatusList: Apparatus[];
  /** Localised short code: FX / CL, PH / CM, ... */
  code: (apparatus: Apparatus) => string;
  apparatusName: (apparatus: Apparatus) => string;
  skillName: (skill: Skill) => string;
  copCatalog: CopCatalogSkill[];
  allSkills: Skill[];
  resolveSkill: (id: string) => Skill | undefined;
  learningSkillById: Map<string, LearningSkill>;
  dayPlanByDate: Map<string, DayPlan>;
  dayMetaByDate: Map<string, TrainingDayMeta>;
}

export interface AppUiContextValue {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  /** The diary day shown on the Training tab. */
  selectedDate: string;
  setSelectedDate: (day: string) => void;
  /** Optional target date when jumping from Training -> Plan. */
  planFocusDate: string | null;
  clearPlanFocusDate: () => void;
  openPlanForDate: (date: string) => void;
  setExpanded: (key: string, open: boolean) => void;
  setExpandedMany: (entries: Array<[string, boolean]>) => void;
  clearTrainingExpanded: () => void;
  toggleExpanded: (key: string) => void;
  trainingPlanSummaryOpen: boolean;
  setTrainingPlanSummaryOpen: (open: boolean) => void;

  modals: OpenModal[];
  openModal: (spec: ModalSpec) => void;
  closeModal: (id: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  pendingConfirm: PendingConfirm | null;
  resolveConfirm: (ok: boolean) => void;
  /** Optional Multi-Gymnast (Group) Mode view overrides injected by ScopedAthleteProvider. */
  groupSessionView?: GroupSessionViewConfig;
}

type AppContextValue = AppStateContextValue & AppUiContextValue;

export const AppStateContext = createContext<AppStateContextValue | null>(null);
export const AppUiContext = createContext<AppUiContextValue | null>(null);

export function AppProvider({ initial, ephemeral = false, children }: { initial: AppState; ephemeral?: boolean; children: ReactNode }) {
  const [state, setState] = useState<AppState>(initial);
  const [profiles, setProfiles] = useState<GymnastProfile[]>(() => (initial.profile ? [initial.profile] : []));
  const [persistenceError, setPersistenceError] = useState<PersistenceError | null>(() => (ephemeral ? null : getPersistenceError()));
  const persisted = useRef<AppState>(initial);
  const isCoach = state.profile?.role === 'COACH';
  const activeProfileIdRef = useRef(state.profile?.id);

  useEffect(() => {
    activeProfileIdRef.current = state.profile?.id;
    setActiveUndoProfileId(state.profile?.id);
  }, [state.profile?.id]);

  useEffect(() => (ephemeral ? undefined : subscribePersistenceError(setPersistenceError)), [ephemeral]);

  const persistentRequestedRef = useRef(false);
  useEffect(() => {
    if (ephemeral || !state.profile?.onboardingCompleted || persistentRequestedRef.current) return;
    persistentRequestedRef.current = true;
    void requestPersistentStorage();
  }, [ephemeral, state.profile?.onboardingCompleted]);

  // Flush pending writes on pagehide/visibilitychange and warn before unload if a write is in flight or failed.
  useEffect(() => {
    if (ephemeral) return;
    const onHide = () => {
      void flushPersistence();
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') void flushPersistence();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasPendingWrites() || getPersistenceError()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [ephemeral]);

  // Multi-tab sync: reload if another tab commits changes, switches profiles, or wipes storage.
  useEffect(() => {
    if (ephemeral) return;
    return subscribeTabSync((msg) => {
      if (msg.type === 'wipe-requested') {
        window.location.reload();
        return;
      }
      const curId = activeProfileIdRef.current;
      if (msg.type === 'profile-switched' || (msg.type === 'state-committed' && msg.profileId === curId)) {
        void loadStateForProfile(msg.profileId).then((fresh) => {
          if (!fresh) return;
          persisted.current = fresh;
          setState(fresh);
          void listProfiles().then((list) => {
            if (list.length > 0) setProfiles(list);
          });
        });
      }
    });
  }, [ephemeral]);

  // Safe startup orphan audio GC across ALL stored profiles.
  const audioGcDoneRef = useRef(false);
  useEffect(() => {
    if (ephemeral || audioGcDoneRef.current || !state.profile?.onboardingCompleted) return;
    audioGcDoneRef.current = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        const allProfs = await listProfiles();
        const referencedIds = new Set<string>();
        const referencedPaths = new Set<string>();
        for (const prof of allProfs) {
          const st = prof.id === activeProfileIdRef.current ? state : await loadStateForProfile(prof.id);
          if (!st) continue;
          for (const tr of st.coachMusicTracks) {
            referencedIds.add(tr.id);
            if (tr.nativeFilePath) referencedPaths.add(tr.nativeFilePath);
          }
        }
        await garbageCollectOrphanAudioBinaries(referencedIds, referencedPaths);
      })();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [ephemeral, state]);

  const retrySave = useCallback(() => retryPersistence(), []);

  const refreshProfiles = useCallback(async () => {
    const list = await listProfiles();
    setProfiles((prev) => {
      if (list.length > 0) return list;
      return prev;
    });
  }, []);

  useEffect(() => {
    if (ephemeral) return;
    let active = true;
    void listProfiles().then((list) => {
      if (active && list.length > 0) setProfiles(list);
    });
    return () => { active = false; };
  }, [ephemeral]);
  const prevBootRef = useRef({
    profile: initial.profile,
    theme: initial.settings.theme,
    monoHue: initial.settings.monoHue,
    colorMode: initial.settings.colorMode,
    animationStyle: initial.settings.animationStyle,
    trainingDockButtons: initial.settings.trainingDockButtons,
  });

  // Write-through persistence: only the records whose reference changed are written.
  useEffect(() => {
    if (ephemeral) return;
    if (persisted.current === state) return;
    void persistState(persisted.current, state);
    persisted.current = state;
    const prevBoot = prevBootRef.current;
    if (
      prevBoot.profile !== state.profile ||
      prevBoot.theme !== state.settings.theme ||
      prevBoot.monoHue !== state.settings.monoHue ||
      prevBoot.colorMode !== state.settings.colorMode ||
      prevBoot.animationStyle !== state.settings.animationStyle ||
      prevBoot.trainingDockButtons !== state.settings.trainingDockButtons
    ) {
      prevBootRef.current = {
        profile: state.profile,
        theme: state.settings.theme,
        monoHue: state.settings.monoHue,
        colorMode: state.settings.colorMode,
        animationStyle: state.settings.animationStyle,
        trainingDockButtons: state.settings.trainingDockButtons,
      };
      writeBootCache(state);
    }
  }, [ephemeral, state]);

  const mutate = useCallback((fn: (current: AppState) => AppState) => setState(fn), []);
  const replaceState = useCallback((next: AppState, options?: { skipPersist?: boolean }) => {
    clearAllRemovals(false);
    if (options?.skipPersist) persisted.current = next;
    setState(next);
    if (next.profile) {
      setProfiles((prev) => {
        const exists = prev.some((p) => p.id === next.profile!.id);
        return exists ? prev.map((p) => (p.id === next.profile!.id ? next.profile! : p)) : [...prev, next.profile!];
      });
    }
  }, []);

  const [activeTab, setActiveTabState] = useState<TabId>(() => {
    const allowed: readonly TabId[] = initial.profile?.role === 'COACH'
      ? getVisibleCoachTabs(initial.settings)
      : getVisibleGymnastTabs(initial.settings);
    return allowed[0];
  });
  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
  }, []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [planFocusDate, setPlanFocusDate] = useState<string | null>(null);
  const clearPlanFocusDate = useCallback(() => setPlanFocusDate(null), []);
  const openPlanForDate = useCallback((date: string) => {
    setPlanFocusDate(date);
    setActiveTab('plan');
  }, [setActiveTab]);
  const lastTodayRef = useRef<string>(todayKey());
  useEffect(() => {
    const checkRollover = () => {
      if (document.visibilityState === 'hidden') return;
      const nowToday = todayKey();
      const prevToday = lastTodayRef.current;
      if (nowToday !== prevToday) {
        lastTodayRef.current = nowToday;
        setSelectedDate((current) => (current === prevToday ? nowToday : current));
      }
    };
    document.addEventListener('visibilitychange', checkRollover);
    window.addEventListener('focus', checkRollover);
    return () => {
      document.removeEventListener('visibilitychange', checkRollover);
      window.removeEventListener('focus', checkRollover);
    };
  }, []);
  const [trainingPlanSummaryOpen, setTrainingPlanSummaryOpen] = useState(true);
  const [modals, setModals] = useState<OpenModal[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const switchProfile = useCallback(async (profileId: string) => {
    if (state.profile?.id === profileId) return;
    clearAllRemovals(true);
    clearFocusSession();
    void stopFocusPinning();
    void disableFocusDnd();
    await persistState(persisted.current, state);
    await flushPersistence();
    const loaded = await switchActiveProfile(profileId);
    if (!loaded) return;
    persisted.current = loaded;
    prevBootRef.current = {
      profile: loaded.profile,
      theme: loaded.settings.theme,
      monoHue: loaded.settings.monoHue,
      colorMode: loaded.settings.colorMode,
      animationStyle: loaded.settings.animationStyle,
      trainingDockButtons: loaded.settings.trainingDockButtons,
    };
    writeBootCache(loaded);
    applyTheme(loaded.settings.theme, loaded.settings.colorMode, loaded.settings.monoHue);
    applyMotionTokens(loaded.settings.animationStyle);
    setHapticsEnabled(loaded.settings.hapticsEnabled);
    setModals([]);
    setTrainingPlanSummaryOpen(true);
    const targetTabs = loaded.profile?.role === 'COACH'
      ? getVisibleCoachTabs(loaded.settings)
      : getVisibleGymnastTabs(loaded.settings);
    setActiveTab(targetTabs[0]);
    setState(loaded);
    await refreshProfiles();
  }, [state, setActiveTab, refreshProfiles]);

  const createSecondProfile = useCallback(async (nextState: AppState) => {
    if (!nextState.profile) return;
    clearAllRemovals(true);
    clearFocusSession();
    void stopFocusPinning();
    void disableFocusDnd();
    await persistState(persisted.current, state);
    await flushPersistence();
    await saveProfileState(nextState, { setActive: true, replaceAll: true });
    persisted.current = nextState;
    prevBootRef.current = {
      profile: nextState.profile,
      theme: nextState.settings.theme,
      monoHue: nextState.settings.monoHue,
      colorMode: nextState.settings.colorMode,
      animationStyle: nextState.settings.animationStyle,
      trainingDockButtons: nextState.settings.trainingDockButtons,
    };
    writeBootCache(nextState);
    applyTheme(nextState.settings.theme, nextState.settings.colorMode, nextState.settings.monoHue);
    applyMotionTokens(nextState.settings.animationStyle);
    setHapticsEnabled(nextState.settings.hapticsEnabled);
    setModals([]);
    setTrainingPlanSummaryOpen(true);
    const targetTabs = nextState.profile.role === 'COACH'
      ? getVisibleCoachTabs(nextState.settings)
      : getVisibleGymnastTabs(nextState.settings);
    setActiveTab(targetTabs[0]);
    setState(nextState);
    setProfiles((prev) => {
      const exists = prev.some((p) => p.id === nextState.profile!.id);
      return exists ? prev.map((p) => (p.id === nextState.profile!.id ? nextState.profile! : p)) : [...prev, nextState.profile!];
    });
  }, [state, setActiveTab]);

  const resetAll = useCallback(async () => {
    clearAllRemovals(false);
    void stopFocusPinning();
    void disableFocusDnd();
    await wipeStorage();
    const fresh = emptyState();
    persisted.current = fresh;
    prevBootRef.current = {
      profile: fresh.profile,
      theme: fresh.settings.theme,
      monoHue: fresh.settings.monoHue,
      colorMode: fresh.settings.colorMode,
      animationStyle: fresh.settings.animationStyle,
      trainingDockButtons: fresh.settings.trainingDockButtons,
    };
    applyTheme(fresh.settings.theme, fresh.settings.colorMode, fresh.settings.monoHue);
    applyMotionTokens(fresh.settings.animationStyle);
    setHapticsEnabled(fresh.settings.hapticsEnabled);
    setModals([]);
    resetExpandedTiles();
    setTrainingPlanSummaryOpen(true);
    setActiveTabState(getVisibleGymnastTabs(fresh.settings)[0]);
    setSelectedDate(todayKey());
    setPlanFocusDate(null);
    setProfiles([]);
    setState(fresh);
  }, []);

  const deleteAccount = useCallback(async (profileId: string) => {
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return;
    clearAllRemovals(false);
    const remaining = profiles.filter((p) => p.id !== profileId);
    if (remaining.length === 0) {
      await resetAll();
      return;
    }
    const other = remaining[0];
    if (target.role === 'COACH' && !remaining.some((p) => p.role === 'COACH')) {
      await clearAllAudioBinaries();
      await clearShareInboxDb();
    }
    if (profileId === state.profile?.id) {
      await switchProfile(other.id);
    }
    await deleteProfileData(profileId);
    await refreshProfiles();
  }, [profiles, state.profile?.id, resetAll, switchProfile, refreshProfiles]);

  const { theme, colorMode, monoHue, animationStyle, hapticsEnabled } = state.settings;
  useEffect(() => {
    applyTheme(theme, colorMode, monoHue);
    if (colorMode === 'system') {
      return subscribeSystemColorMode(() => applyTheme(theme, 'system', monoHue));
    }
  }, [theme, colorMode, monoHue]);
  useEffect(() => {
    applyMotionTokens(animationStyle);
  }, [animationStyle]);
  useEffect(() => {
    setHapticsEnabled(hapticsEnabled);
  }, [hapticsEnabled]);

  const lang: Language = state.profile?.language ?? 'en';
  const [, setLocaleTick] = useState(0);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    if (hasCachedLocale(lang)) return;
    let cancelled = false;
    void loadLocale(lang).then(() => {
      if (!cancelled) setLocaleTick((v) => v + 1);
    });
    return () => { cancelled = true; };
  }, [lang]);
  const t = getCachedLocale(lang);

  const openModal = useCallback((spec: ModalSpec) => setModals((list) => [...list, { ...spec, id: uid() }]), []);
  const closeModal = useCallback((id: string) => setModals((list) => list.filter((modal) => modal.id !== id)), []);
  const confirm = useCallback((options: ConfirmOptions) =>
    new Promise<boolean>((resolve) => {
      setPendingConfirm((current) => {
        current?.resolve(false);
        return { ...options, resolve };
      });
    }), []);
  const resolveConfirm = useCallback((ok: boolean) => {
    setPendingConfirm((current) => {
      current?.resolve(ok);
      return null;
    });
  }, []);

  const discipline = state.profile?.discipline ?? 'MAG';
  const [copCatalog, setCopCatalog] = useState<CopCatalogSkill[]>(() => (isCoach ? [] : getCachedCopCatalog(discipline)));
  const [fgiSkills, setFgiSkills] = useState<Skill[]>(() => (isCoach ? [] : getCachedFgiSkills(discipline)));
  useEffect(() => {
    if (isCoach) return;
    let cancelled = false;
    void loadCopCatalog(discipline)
      .then((entries) => {
        if (!cancelled) setCopCatalog(entries);
      })
      .catch(() => undefined);
    void loadFgiCatalogs(discipline)
      .then((entries) => {
        if (!cancelled) setFgiSkills(entries);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [discipline, isCoach]);

  const personalById = useMemo(() => new Map(state.skills.map((s) => [s.id, s])), [state.skills]);
  const copSkills = useMemo(() => (isCoach ? [] : copCatalog.map(toSkill)), [copCatalog, isCoach]);
  const copById = useMemo(() => new Map(copSkills.map((s) => [s.id, s])), [copSkills]);
  const fgiById = useMemo(() => new Map(fgiSkills.map((s) => [s.id, s])), [fgiSkills]);
  const allSkills = useMemo(
    () => (
      isCoach
        ? []
        : [
            ...state.skills,
            ...copSkills.filter((s) => !personalById.has(s.id)),
            ...fgiSkills.filter((s) => !personalById.has(s.id)),
          ]
    ),
    [isCoach, state.skills, copSkills, fgiSkills, personalById],
  );
  const resolveSkill = useCallback(
    (id: string) =>
      personalById.get(id) ??
      copById.get(id) ??
      fgiById.get(id) ??
      getCachedCopSkill(id) ??
      getCachedFgiSkill(id),
    [personalById, copById, fgiById],
  );

  const learningSkillById = useMemo(
    () => new Map(state.learningSkills.map((ls) => [ls.skillId, ls])),
    [state.learningSkills],
  );
  const dayPlanByDate = useMemo(
    () => new Map(state.dayPlans.map((dp) => [dp.date, dp])),
    [state.dayPlans],
  );
  const dayMetaByDate = useMemo(
    () => new Map(state.dayMeta.map((dm) => [dm.date, dm])),
    [state.dayMeta],
  );

  const code = useCallback((apparatus: Apparatus) => APPARATUS[apparatus].code[lang], [lang]);
  const apparatusName = useCallback((apparatus: Apparatus) => APPARATUS[apparatus].name[lang], [lang]);
  const skillName = useCallback((skill: Skill) => {
    const learning = learningSkillById.get(skill.id);
    const custom = learning?.customName?.trim();
    if (custom) return custom;
    if (learning?.selectedAlternativeIndex !== undefined) {
      const alts =
        skill.silverMeta?.alternatives ??
        skill.goldBaseMeta?.alternatives ??
        skill.goldAvanzatoMeta?.alternatives;
      const alt = alts?.[learning.selectedAlternativeIndex];
      if (alt) return alt;
    }
    return lang === 'it' && skill.nameIt ? skill.nameIt : skill.nameEn;
  }, [learningSkillById, lang]);

  const stateValue = useMemo<AppStateContextValue>(() => ({
    state, isCoach, profiles, refreshProfiles, switchProfile, createSecondProfile, deleteAccount,
    mutate, replaceState, resetAll, persistenceError, retrySave, lang, t,
    apparatusList: DISCIPLINE_APPARATUS[discipline],
    code, apparatusName, skillName,
    copCatalog, allSkills, resolveSkill,
    learningSkillById, dayPlanByDate, dayMetaByDate,
  }), [
    state, isCoach, profiles, refreshProfiles, switchProfile, createSecondProfile, deleteAccount,
    mutate, replaceState, resetAll, persistenceError, retrySave, lang, t, discipline,
    code, apparatusName, skillName,
    copCatalog, allSkills, resolveSkill,
    learningSkillById, dayPlanByDate, dayMetaByDate,
  ]);

  const uiValue = useMemo<AppUiContextValue>(() => ({
    activeTab, setActiveTab, selectedDate, setSelectedDate,
    planFocusDate, clearPlanFocusDate, openPlanForDate,
    setExpanded: setTileExpanded,
    setExpandedMany: setTilesExpandedMany,
    clearTrainingExpanded: clearTrainingTilesExpanded,
    toggleExpanded: toggleTileExpanded,
    trainingPlanSummaryOpen, setTrainingPlanSummaryOpen,
    modals, openModal, closeModal, confirm, pendingConfirm, resolveConfirm,
  }), [
    activeTab, setActiveTab, selectedDate, planFocusDate, clearPlanFocusDate, openPlanForDate,
    trainingPlanSummaryOpen,
    modals, openModal, closeModal, confirm, pendingConfirm, resolveConfirm,
  ]);

  return (
    <AppStateContext.Provider value={stateValue}>
      <AppUiContext.Provider value={uiValue}>
        {children}
      </AppUiContext.Provider>
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const value = useContext(AppStateContext);
  if (!value) throw new Error('useAppState must be used inside <AppProvider>');
  return value;
}

export function useAppUi(): AppUiContextValue {
  const value = useContext(AppUiContext);
  if (!value) throw new Error('useAppUi must be used inside <AppProvider>');
  return value;
}

export function useApp(): AppContextValue {
  const stateCtx = useAppState();
  const uiCtx = useAppUi();
  return useMemo(() => ({ ...stateCtx, ...uiCtx }), [stateCtx, uiCtx]);
}
