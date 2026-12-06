import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { APPARATUS, DISCIPLINE_APPARATUS, getVisibleCoachTabs, getVisibleGymnastTabs } from '../data/apparatus';
import { getCachedCopCatalog, getCachedCopSkill, loadCopCatalog, toSkill } from '../data/copCatalog';
import { translations, type Translations } from '../i18n/translations';
import { writeBootCache } from '../storage/bootCache';
import { clearFocusSession } from '../storage/focusSession';
import { flushPersistence, listProfiles, persistState, saveProfileState, switchActiveProfile, wipeStorage } from '../storage/repository';
import { patchUiState, readUiState } from '../storage/uiState';
import type { Apparatus, AppState, CoachMusicTargetType, CopCatalogSkill, DayPlan, GymnastProfile, Language, LearningSkill, PrepCircuitConfig, PrepExerciseItem, PrepPlanMode, PrepTabataConfig, Skill, TabId, TrainingDayMeta } from '../types';
import type { AttemptKind } from '../utils/attempts';
import type { DraftImportFile } from '../utils/musicImportLogic';
import { todayKey } from '../utils/dates';
import { uid } from '../utils/ids';
import { disableFocusDnd, stopFocusPinning } from '../utils/focusNative';
import { applyTheme } from '../utils/themes';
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
  | { type: 'meet'; meetId?: string; dockId?: string }
  | { type: 'profile' }
  | { type: 'settings' }
  | { type: 'planTemplates'; initialTemplateId?: string }
  | { type: 'saveWeekAsPlan'; weekStart: string }
  | { type: 'applyPlanTemplate'; templateId: string; defaultStartDate?: string }
  | { type: 'copyFromPast'; targetType: 'week'; toWeekStart: string }
  | { type: 'copyFromPast'; targetType: 'day'; toDate: string }
  | { type: 'copyFromPast'; targetType: 'apparatus'; toDate: string; apparatus: Apparatus; targetSessionId?: string; replaceBlockId?: string }
  | { type: 'coachBlock'; groupId?: string; date: string; sessionId?: string; blockId?: string; defaultStartTime?: string; defaultScope?: 'DAY' | 'RECURRING'; dockId?: string }
  | { type: 'coachGroup'; groupId?: string; dockId?: string }
  | { type: 'coachAthlete'; athleteId?: string; initialTab?: 'attendance' | 'injuries' | 'skills' | 'notes'; defaultGroupId?: string; dockId?: string }
  | { type: 'coachInjury'; athleteId: string; injuryId?: string; dockId?: string }
  | { type: 'coachPerson'; personId?: string; dockId?: string }
  | { type: 'coachHours'; personId: string }
  | { type: 'coachPlanTemplates'; groupId: string; weekStart: string }
  | { type: 'coachCopyWeek'; groupId: string; toWeekStart: string }
  | { type: 'musicImport'; initialItems: DraftImportFile[]; source?: 'whatsapp' | 'share' | 'files' }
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
  /** Applies a pure transition (see context/actions.ts). Persisted to IndexedDB after the render. */
  mutate: (fn: (state: AppState) => AppState) => void;
  replaceState: (next: AppState) => void;
  resetAll: () => Promise<void>;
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
  isExpanded: (key: string) => boolean;
  setExpanded: (key: string, open: boolean) => void;
  setExpandedMany: (entries: Array<[string, boolean]>) => void;
  clearTrainingExpanded: () => void;
  toggleExpanded: (key: string) => void;
  seenPageTips: string[];
  dismissPageTip: (key: string) => void;
  trainingPlanSummaryOpen: boolean;
  setTrainingPlanSummaryOpen: (open: boolean) => void;

  modals: OpenModal[];
  openModal: (spec: ModalSpec) => void;
  closeModal: (id: string) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  pendingConfirm: PendingConfirm | null;
  resolveConfirm: (ok: boolean) => void;
}

type AppContextValue = AppStateContextValue & AppUiContextValue;

const AppStateContext = createContext<AppStateContextValue | null>(null);
const AppUiContext = createContext<AppUiContextValue | null>(null);

export function AppProvider({ initial, children }: { initial: AppState; children: ReactNode }) {
  const [state, setState] = useState<AppState>(initial);
  const [profiles, setProfiles] = useState<GymnastProfile[]>(() => (initial.profile ? [initial.profile] : []));
  const persisted = useRef<AppState>(initial);
  const isCoach = state.profile?.role === 'COACH';

  const refreshProfiles = useCallback(async () => {
    const list = await listProfiles();
    setProfiles((prev) => {
      if (list.length > 0) return list;
      return prev;
    });
  }, []);

  useEffect(() => {
    let active = true;
    void listProfiles().then((list) => {
      if (active && list.length > 0) setProfiles(list);
    });
    return () => { active = false; };
  }, []);
  const prevBootRef = useRef({
    profile: initial.profile,
    theme: initial.settings.theme,
    monoHue: initial.settings.monoHue,
    colorMode: initial.settings.colorMode,
    trainingDockButtons: initial.settings.trainingDockButtons,
  });

  // Write-through persistence: only the records whose reference changed are written.
  useEffect(() => {
    if (persisted.current === state) return;
    void persistState(persisted.current, state);
    persisted.current = state;
    const prevBoot = prevBootRef.current;
    if (
      prevBoot.profile !== state.profile ||
      prevBoot.theme !== state.settings.theme ||
      prevBoot.monoHue !== state.settings.monoHue ||
      prevBoot.colorMode !== state.settings.colorMode ||
      prevBoot.trainingDockButtons !== state.settings.trainingDockButtons
    ) {
      prevBootRef.current = {
        profile: state.profile,
        theme: state.settings.theme,
        monoHue: state.settings.monoHue,
        colorMode: state.settings.colorMode,
        trainingDockButtons: state.settings.trainingDockButtons,
      };
      writeBootCache(state);
    }
  }, [state]);

  const mutate = useCallback((fn: (current: AppState) => AppState) => setState(fn), []);
  const replaceState = useCallback((next: AppState) => {
    setState(next);
    if (next.profile) {
      setProfiles((prev) => {
        const exists = prev.some((p) => p.id === next.profile!.id);
        return exists ? prev.map((p) => (p.id === next.profile!.id ? next.profile! : p)) : [...prev, next.profile!];
      });
    }
  }, []);

  const [activeTab, setActiveTabState] = useState<TabId>(() => {
    const saved = readUiState().activeTab as string | undefined;
    const normalized = saved === 'skills' ? 'routines' : saved === 'conditioning' ? 'prep' : saved;
    const allowed: readonly TabId[] = initial.profile?.role === 'COACH'
      ? getVisibleCoachTabs(initial.settings)
      : getVisibleGymnastTabs(initial.settings);
    return normalized && (allowed as readonly string[]).includes(normalized) ? (normalized as TabId) : allowed[0];
  });
  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
    patchUiState({ activeTab: tab });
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
  const [expanded, setExpandedSet] = useState<Set<string>>(
    () => new Set((readUiState().expandedTiles ?? []).filter((k) => !k.startsWith('training:'))),
  );
  const [seenPageTips, setSeenPageTips] = useState<string[]>(() => readUiState().seenPageTips ?? []);
  const [trainingPlanSummaryOpen, setTrainingPlanSummaryOpen] = useState(true);
  const [modals, setModals] = useState<OpenModal[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const switchProfile = useCallback(async (profileId: string) => {
    if (state.profile?.id === profileId) return;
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
      trainingDockButtons: loaded.settings.trainingDockButtons,
    };
    writeBootCache(loaded);
    applyTheme(loaded.settings.theme, loaded.settings.colorMode, loaded.settings.monoHue);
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
      trainingDockButtons: nextState.settings.trainingDockButtons,
    };
    writeBootCache(nextState);
    applyTheme(nextState.settings.theme, nextState.settings.colorMode, nextState.settings.monoHue);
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
      trainingDockButtons: fresh.settings.trainingDockButtons,
    };
    applyTheme(fresh.settings.theme, fresh.settings.colorMode, fresh.settings.monoHue);
    setModals([]);
    setExpandedSet(new Set());
    setSeenPageTips([]);
    setTrainingPlanSummaryOpen(true);
    setActiveTabState(getVisibleGymnastTabs(fresh.settings)[0]);
    setSelectedDate(todayKey());
    setPlanFocusDate(null);
    setProfiles([]);
    setState(fresh);
  }, []);

  const { theme, colorMode, monoHue } = state.settings;
  useEffect(() => {
    applyTheme(theme, colorMode, monoHue);
  }, [theme, colorMode, monoHue]);

  const lang: Language = state.profile?.language ?? 'en';
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setExpanded = useCallback((key: string, open: boolean) => {
    setExpandedSet((current) => {
      if (current.has(key) === open) return current;
      const next = new Set(current);
      if (open) next.add(key); else next.delete(key);
      patchUiState({ expandedTiles: [...next].filter((k) => !k.startsWith('training:')) });
      return next;
    });
  }, []);
  const setExpandedMany = useCallback((entries: Array<[string, boolean]>) => {
    setExpandedSet((current) => {
      const next = new Set(current);
      for (const [key, open] of entries) {
        if (open) next.add(key); else next.delete(key);
      }
      patchUiState({ expandedTiles: [...next].filter((k) => !k.startsWith('training:')) });
      return next;
    });
  }, []);
  const clearTrainingExpanded = useCallback(() => {
    setExpandedSet((current) => {
      const next = new Set([...current].filter((k) => !k.startsWith('training:')));
      patchUiState({ expandedTiles: [...next] });
      return next;
    });
  }, []);
  const toggleExpanded = useCallback((key: string) => {
    setExpandedSet((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      patchUiState({ expandedTiles: [...next].filter((k) => !k.startsWith('training:')) });
      return next;
    });
  }, []);
  const dismissPageTip = useCallback((key: string) => {
    setSeenPageTips((current) => {
      if (current.includes(key)) return current;
      const next = [...current, key];
      patchUiState({ seenPageTips: next });
      return next;
    });
  }, []);

  const openModal = useCallback((spec: ModalSpec) => setModals((list) => [...list, { ...spec, id: uid() }]), []);
  const closeModal = useCallback((id: string) => setModals((list) => list.filter((modal) => modal.id !== id)), []);
  const confirm = useCallback((options: ConfirmOptions) =>
    new Promise<boolean>((resolve) => setPendingConfirm({ ...options, resolve })), []);
  const resolveConfirm = useCallback((ok: boolean) => {
    setPendingConfirm((current) => {
      current?.resolve(ok);
      return null;
    });
  }, []);

  const discipline = state.profile?.discipline ?? 'MAG';
  const [copCatalog, setCopCatalog] = useState<CopCatalogSkill[]>(() => (isCoach ? [] : getCachedCopCatalog(discipline)));
  useEffect(() => {
    if (isCoach) return;
    let cancelled = false;
    void loadCopCatalog(discipline).then((entries) => {
      if (!cancelled) setCopCatalog(entries);
    });
    return () => { cancelled = true; };
  }, [discipline, isCoach]);

  const personalById = useMemo(() => new Map(state.skills.map((s) => [s.id, s])), [state.skills]);
  const copSkills = useMemo(() => copCatalog.map(toSkill), [copCatalog]);
  const copById = useMemo(() => new Map(copSkills.map((s) => [s.id, s])), [copSkills]);
  const allSkills = useMemo(
    () => [...state.skills, ...copSkills.filter((s) => !personalById.has(s.id))],
    [state.skills, copSkills, personalById],
  );
  const resolveSkill = useCallback(
    (id: string) => personalById.get(id) ?? copById.get(id) ?? getCachedCopSkill(id),
    [personalById, copById],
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
    const custom = learningSkillById.get(skill.id)?.customName?.trim();
    if (custom) return custom;
    return lang === 'it' && skill.nameIt ? skill.nameIt : skill.nameEn;
  }, [learningSkillById, lang]);

  const isExpanded = useCallback((key: string) => expanded.has(key), [expanded]);

  const stateValue = useMemo<AppStateContextValue>(() => ({
    state, isCoach, profiles, refreshProfiles, switchProfile, createSecondProfile,
    mutate, replaceState, resetAll, lang, t: translations[lang],
    apparatusList: DISCIPLINE_APPARATUS[discipline],
    code, apparatusName, skillName,
    copCatalog, allSkills, resolveSkill,
    learningSkillById, dayPlanByDate, dayMetaByDate,
  }), [
    state, isCoach, profiles, refreshProfiles, switchProfile, createSecondProfile,
    mutate, replaceState, resetAll, lang, discipline,
    code, apparatusName, skillName,
    copCatalog, allSkills, resolveSkill,
    learningSkillById, dayPlanByDate, dayMetaByDate,
  ]);

  const uiValue = useMemo<AppUiContextValue>(() => ({
    activeTab, setActiveTab, selectedDate, setSelectedDate,
    planFocusDate, clearPlanFocusDate, openPlanForDate,
    isExpanded, setExpanded, setExpandedMany, clearTrainingExpanded, toggleExpanded,
    seenPageTips, dismissPageTip, trainingPlanSummaryOpen, setTrainingPlanSummaryOpen,
    modals, openModal, closeModal, confirm, pendingConfirm, resolveConfirm,
  }), [
    activeTab, setActiveTab, selectedDate, planFocusDate, clearPlanFocusDate, openPlanForDate,
    isExpanded, setExpanded, setExpandedMany, clearTrainingExpanded, toggleExpanded,
    seenPageTips, dismissPageTip, trainingPlanSummaryOpen,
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
