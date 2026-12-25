import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AppStateContext,
  AppUiContext,
  useAppState,
  type AppStateContextValue,
  type AppUiContextValue,
  type ConfirmOptions,
  type ModalSpec,
  type OpenModal,
} from '../../../context/AppContext';
import { upsertCoachAthleteDiary } from '../../../context/actions';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import { APPARATUS, DISCIPLINE_APPARATUS } from '../../../data/apparatus';
import { getCachedCopCatalog, getCachedCopSkill, loadCopCatalog, toSkill } from '../../../data/copCatalog';
import { getCachedFgiSkill, getCachedFgiSkills, loadFgiCatalogs } from '../../../data/fgiCatalogLoader';
import type {
  Apparatus,
  AppState,
  CopCatalogSkill,
  GroupModeTabId,
  GroupSessionViewConfig,
  GroupTimerLaunchPayload,
  Skill,
  TabId,
} from '../../../types';
import {
  buildAthleteDayPlanFromCoach,
  createEmptyAthleteDiary,
  extractDiaryFromAthleteAppState,
  getActiveInjuriesForAthlete,
  synthesizeAthleteAppState,
} from '../../../utils/coachGroupMode';
import {
  clearTrainingTilesExpanded,
  setTileExpanded,
  setTilesExpandedMany,
  toggleTileExpanded,
} from '../../../utils/expandedStore';
import { uid } from '../../../utils/ids';
import { ConfirmHost, PageUndoRemoval } from '../../common/Modal';
import { ModalHost } from '../../modals/ModalHost';

interface PendingConfirm extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

/**
 * Provides an isolated Gymnast `AppStateContext` + `AppUiContext` for the active athlete in
 * Multi-Gymnast (Group) Mode. Routes mutations strictly into the Coach profile's `coachAthleteDiaries`
 * store so standalone personal Gymnast data is never touched, while letting `TrainingView`,
 * `RoutinesView`, `StatsView`, `LogAttemptModal`, and `PrepLogModal` run verbatim.
 */
export function ScopedAthleteProvider({
  hideActionDock = false,
  dockPortalContainer = null,
  onModalsOpenChange,
  children,
}: {
  hideActionDock?: boolean;
  dockPortalContainer?: HTMLElement | null;
  onModalsOpenChange?: (hasModal: boolean, hasLogOrPrepModal: boolean) => void;
  children: ReactNode;
}) {
  const parent = useAppState();
  const {
    session,
    activeGroup,
    selectedAthlete,
    selectedDiary,
    setActiveTab: setGroupTab,
    openWidget,
  } = useCoachGroupMode();
  const { setTimerMode, setTabataConfig, selectCountdownPreset } = useCoachWidgets();

  const discipline = selectedAthlete?.discipline ?? 'MAG';
  const [loadedCop, setLoadedCop] = useState<{ discipline: string; items: CopCatalogSkill[] } | null>(null);
  const [loadedFgi, setLoadedFgi] = useState<{ discipline: string; items: Skill[] } | null>(null);
  const copCatalog = loadedCop?.discipline === discipline ? loadedCop.items : getCachedCopCatalog(discipline);
  const fgiSkills = loadedFgi?.discipline === discipline ? loadedFgi.items : getCachedFgiSkills(discipline);
  const [trainingPlanSummaryOpen, setTrainingPlanSummaryOpen] = useState(true);
  const [modals, setModals] = useState<OpenModal[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  // Load CoP & FGI catalogs for the active athlete's discipline (Coach root skips loading them)
  useEffect(() => {
    let cancelled = false;
    void loadCopCatalog(discipline).then((items) => {
      if (!cancelled) setLoadedCop({ discipline, items });
    });
    void loadFgiCatalogs(discipline).then((items) => {
      if (!cancelled) setLoadedFgi({ discipline, items });
    });
    return () => { cancelled = true; };
  }, [discipline]);

  // Reset open modals whenever switching gymnasts (render-time state reset avoids effect cascades)
  const athleteId = selectedAthlete?.id ?? '';
  const [seenAthleteId, setSeenAthleteId] = useState(athleteId);
  if (seenAthleteId !== athleteId) {
    setSeenAthleteId(athleteId);
    if (modals.length > 0) setModals([]);
    if (pendingConfirm) setPendingConfirm(null);
  }

  // Notify shell about open modals (used by mobile FocusWorkspace-style coexist)
  useEffect(() => {
    const hasLogOrPrep = modals.some((m) => m.type === 'log' || m.type === 'prepLog');
    onModalsOpenChange?.(modals.length > 0, hasLogOrPrep);
  }, [modals, onModalsOpenChange]);

  const adaptedPlan = useMemo(() => {
    if (!activeGroup || !selectedAthlete) {
      return { dayPlan: null, inlinePrepPlans: [], blockMeta: {} };
    }
    return buildAthleteDayPlanFromCoach(parent.state, activeGroup, selectedAthlete, session.lockedDate);
  }, [parent.state, activeGroup, selectedAthlete, session.lockedDate]);

  const activeInjuries = useMemo(() => {
    if (!selectedAthlete) return [];
    return getActiveInjuriesForAthlete(parent.state.coachInjuries, selectedAthlete.id, session.lockedDate);
  }, [parent.state.coachInjuries, selectedAthlete, session.lockedDate]);

  const synthState = useMemo<AppState>(() => {
    if (!selectedAthlete) return parent.state;
    const diary = selectedDiary ?? createEmptyAthleteDiary(selectedAthlete.id);
    return synthesizeAthleteAppState(
      parent.state,
      selectedAthlete,
      diary,
      adaptedPlan.dayPlan,
      adaptedPlan.inlinePrepPlans,
    );
  }, [parent.state, selectedAthlete, selectedDiary, adaptedPlan.dayPlan, adaptedPlan.inlinePrepPlans]);

  const adaptedPlanRef = useRef(adaptedPlan);
  const selectedAthleteRef = useRef(selectedAthlete);
  useEffect(() => { adaptedPlanRef.current = adaptedPlan; }, [adaptedPlan]);
  useEffect(() => { selectedAthleteRef.current = selectedAthlete; }, [selectedAthlete]);

  const mutate = useCallback(
    (fn: (s: AppState) => AppState) => {
      const ath = selectedAthleteRef.current;
      if (!ath) return;
      const nowIso = new Date().toISOString();
      parent.mutate((coachState) => {
        const prevDiary =
          coachState.coachAthleteDiaries.find((d) => d.id === ath.id || d.athleteId === ath.id) ??
          createEmptyAthleteDiary(ath.id, nowIso);
        const curSynth = synthesizeAthleteAppState(
          coachState,
          ath,
          prevDiary,
          adaptedPlanRef.current.dayPlan,
          adaptedPlanRef.current.inlinePrepPlans,
        );
        const nextSynth = fn(curSynth);
        if (nextSynth === curSynth) return coachState;
        const nextDiary = extractDiaryFromAthleteAppState(prevDiary, nextSynth, nowIso);
        return upsertCoachAthleteDiary(coachState, nextDiary);
      });
    },
    [parent],
  );

  const personalById = useMemo(() => new Map(synthState.skills.map((s) => [s.id, s])), [synthState.skills]);
  const copSkills = useMemo(() => copCatalog.map(toSkill), [copCatalog]);
  const copById = useMemo(() => new Map(copSkills.map((s) => [s.id, s])), [copSkills]);
  const fgiById = useMemo(() => new Map(fgiSkills.map((s) => [s.id, s])), [fgiSkills]);
  const allSkills = useMemo(() => {
    const out: Skill[] = [...synthState.skills];
    for (const s of copSkills) if (!personalById.has(s.id)) out.push(s);
    for (const s of fgiSkills) if (!personalById.has(s.id) && !copById.has(s.id)) out.push(s);
    return out;
  }, [synthState.skills, copSkills, fgiSkills, personalById, copById]);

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
    () => new Map(synthState.learningSkills.map((ls) => [ls.skillId, ls])),
    [synthState.learningSkills],
  );
  const dayPlanByDate = useMemo(
    () => new Map(synthState.dayPlans.map((dp) => [dp.date, dp])),
    [synthState.dayPlans],
  );
  const dayMetaByDate = useMemo(
    () => new Map(synthState.dayMeta.map((dm) => [dm.date, dm])),
    [synthState.dayMeta],
  );

  const lang = parent.lang;
  const code = useCallback((ap: Apparatus) => APPARATUS[ap].code[lang], [lang]);
  const apparatusName = useCallback((ap: Apparatus) => APPARATUS[ap].name[lang], [lang]);
  const skillName = useCallback(
    (skill: Skill) => {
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
    },
    [learningSkillById, lang],
  );

  const openModal = useCallback((spec: ModalSpec) => {
    setModals((list) => [...list, { ...spec, id: uid() }]);
  }, []);
  const closeModal = useCallback((id: string) => {
    setModals((list) => list.filter((m) => m.id !== id));
  }, []);
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPendingConfirm({ ...options, resolve })),
    [],
  );
  const resolveConfirm = useCallback((ok: boolean) => {
    setPendingConfirm((prev) => {
      prev?.resolve(ok);
      return null;
    });
  }, []);

  const onLaunchGroupTimer = useCallback(
    (payload: GroupTimerLaunchPayload) => {
      if (payload.kind === 'TABATA') {
        setTimerMode('timer1', 'TABATA');
        setTabataConfig('timer1', payload.tabata);
      } else {
        setTimerMode('timer1', 'COUNTDOWN');
        selectCountdownPreset('timer1', payload.seconds);
      }
      openWidget('timer1', 'HALF');
    },
    [setTimerMode, setTabataConfig, selectCountdownPreset, openWidget],
  );

  const groupSessionView = useMemo<GroupSessionViewConfig>(() => ({
    lockedDate: session.lockedDate,
    readOnlyPlan: true,
    hidePersonalChrome: true,
    lockApparatusTab: session.lockApparatusTab,
    activeInjuries,
    coachBlockMeta: adaptedPlan.blockMeta,
    hideActionDock,
    dockPortalContainer,
    onLaunchGroupTimer,
  }), [
    session.lockedDate,
    session.lockApparatusTab,
    activeInjuries,
    adaptedPlan.blockMeta,
    hideActionDock,
    dockPortalContainer,
    onLaunchGroupTimer,
  ]);

  const setActiveTab = useCallback(
    (tab: TabId) => {
      if (tab === 'training' || tab === 'routines' || tab === 'stats') {
        setGroupTab(tab as GroupModeTabId);
      }
    },
    [setGroupTab],
  );

  const noop = useCallback(() => {}, []);
  const noopAsync = useCallback(async () => {}, []);

  const stateValue = useMemo<AppStateContextValue>(() => ({
    state: synthState,
    isCoach: false,
    profiles: parent.profiles,
    refreshProfiles: parent.refreshProfiles,
    switchProfile: noopAsync,
    createSecondProfile: noopAsync,
    deleteAccount: noopAsync,
    mutate,
    replaceState: noop,
    resetAll: noopAsync,
    persistenceError: parent.persistenceError,
    retrySave: parent.retrySave,
    lang,
    t: parent.t,
    apparatusList: DISCIPLINE_APPARATUS[discipline],
    code,
    apparatusName,
    skillName,
    copCatalog,
    allSkills,
    resolveSkill,
    learningSkillById,
    dayPlanByDate,
    dayMetaByDate,
  }), [
    synthState,
    parent.profiles,
    parent.refreshProfiles,
    parent.persistenceError,
    parent.retrySave,
    parent.t,
    noopAsync,
    mutate,
    noop,
    lang,
    discipline,
    code,
    apparatusName,
    skillName,
    copCatalog,
    allSkills,
    resolveSkill,
    learningSkillById,
    dayPlanByDate,
    dayMetaByDate,
  ]);

  const uiValue = useMemo<AppUiContextValue>(() => ({
    activeTab: session.activeTab,
    setActiveTab,
    selectedDate: session.lockedDate,
    setSelectedDate: noop,
    planFocusDate: null,
    clearPlanFocusDate: noop,
    openPlanForDate: noop,
    setExpanded: setTileExpanded,
    setExpandedMany: setTilesExpandedMany,
    clearTrainingExpanded: clearTrainingTilesExpanded,
    toggleExpanded: toggleTileExpanded,
    trainingPlanSummaryOpen,
    setTrainingPlanSummaryOpen,
    modals,
    openModal,
    closeModal,
    confirm,
    pendingConfirm,
    resolveConfirm,
    groupSessionView,
  }), [
    session.activeTab,
    session.lockedDate,
    setActiveTab,
    noop,
    trainingPlanSummaryOpen,
    modals,
    openModal,
    closeModal,
    confirm,
    pendingConfirm,
    resolveConfirm,
    groupSessionView,
  ]);

  return (
    <AppStateContext.Provider value={stateValue}>
      <AppUiContext.Provider value={uiValue}>
        {children}
        <ModalHost />
        <PageUndoRemoval />
        <ConfirmHost />
      </AppUiContext.Provider>
    </AppStateContext.Provider>
  );
}
