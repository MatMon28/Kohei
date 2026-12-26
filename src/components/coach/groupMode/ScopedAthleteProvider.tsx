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
import { useCoachGroupMode, type AthleteSessionState } from '../../../context/CoachGroupModeContext';
import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import { APPARATUS, DISCIPLINE_APPARATUS } from '../../../data/apparatus';
import { getCachedCopCatalog, getCachedCopSkill, loadCopCatalog, toSkill } from '../../../data/copCatalog';
import { getCachedFgiSkill, getCachedFgiSkills, loadFgiCatalogs } from '../../../data/fgiCatalogLoader';
import type {
  Apparatus,
  AppState,
  CoachAthlete,
  CoachAthleteDiary,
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
import { ConfirmHost, PageUndoRemoval } from '../../common/Modal';
import { ModalHost } from '../../modals/ModalHost';

interface PendingConfirm extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

const EMPTY_MODALS: OpenModal[] = [];

function hasAthleteDiaryChanged(curSynth: AppState, nextSynth: AppState): boolean {
  return (
    nextSynth.skills !== curSynth.skills ||
    nextSynth.learningSkills !== curSynth.learningSkills ||
    nextSynth.routines !== curSynth.routines ||
    nextSynth.routineAttempts !== curSynth.routineAttempts ||
    nextSynth.vaultAttempts !== curSynth.vaultAttempts ||
    nextSynth.skillAttempts !== curSynth.skillAttempts ||
    nextSynth.prepLogs !== curSynth.prepLogs ||
    nextSynth.dayMeta !== curSynth.dayMeta ||
    nextSynth.settings.lastLogPreferences !== curSynth.settings.lastLogPreferences
  );
}

interface ScopedContextParams {
  athlete: CoachAthlete | null;
  diary: CoachAthleteDiary | null;
  athleteSession: AthleteSessionState;
  modals: OpenModal[];
  hideActionDock: boolean;
  dockPortalContainer: HTMLElement | null;
  modalPortalContainer: HTMLElement | null;
  modalSuspended: boolean;
  scrollContainer: HTMLElement | null;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  pendingConfirm: PendingConfirm | null;
  resolveConfirm: (ok: boolean) => void;
}

function useScopedAthleteContextValues({
  athlete,
  diary,
  athleteSession,
  modals,
  hideActionDock,
  dockPortalContainer,
  modalPortalContainer,
  modalSuspended,
  scrollContainer,
  confirm,
  pendingConfirm,
  resolveConfirm,
}: ScopedContextParams): {
  stateValue: AppStateContextValue;
  uiValue: AppUiContextValue;
} {
  const parent = useAppState();
  const {
    session,
    activeGroup,
    setActiveTab: setGroupTab,
    setAthletePlanSummaryOpen,
    setAthleteTileLayout,
    openAthleteModal,
    closeAthleteModal,
    openWidget,
  } = useCoachGroupMode();
  const { setTimerMode, setTabataConfig, selectCountdownPreset } = useCoachWidgets();

  const discipline = athlete?.discipline ?? 'MAG';
  const [loadedCop, setLoadedCop] = useState<{ discipline: string; items: CopCatalogSkill[] } | null>(null);
  const [loadedFgi, setLoadedFgi] = useState<{ discipline: string; items: Skill[] } | null>(null);
  const copCatalog = loadedCop?.discipline === discipline ? loadedCop.items : getCachedCopCatalog(discipline);
  const fgiSkills = loadedFgi?.discipline === discipline ? loadedFgi.items : getCachedFgiSkills(discipline);

  // Load CoP & FGI catalogs for this athlete's discipline (Coach root skips loading them)
  useEffect(() => {
    let cancelled = false;
    void loadCopCatalog(discipline).then((items) => {
      if (!cancelled) setLoadedCop({ discipline, items });
    });
    void loadFgiCatalogs(discipline).then((items) => {
      if (!cancelled) setLoadedFgi({ discipline, items });
    });
    return () => {
      cancelled = true;
    };
  }, [discipline]);

  const adaptedPlan = useMemo(() => {
    if (!activeGroup || !athlete) {
      return { dayPlan: null, inlinePrepPlans: [], blockMeta: {} };
    }
    return buildAthleteDayPlanFromCoach(parent.state, activeGroup, athlete, session.lockedDate, diary ?? undefined);
  }, [parent.state, activeGroup, athlete, session.lockedDate, diary]);

  const activeInjuries = useMemo(() => {
    if (!athlete) return [];
    return getActiveInjuriesForAthlete(parent.state.coachInjuries, athlete.id, session.lockedDate);
  }, [parent.state.coachInjuries, athlete, session.lockedDate]);

  const synthState = useMemo<AppState>(() => {
    if (!athlete) return parent.state;
    const resolvedDiary = diary ?? createEmptyAthleteDiary(athlete.id);
    const base = synthesizeAthleteAppState(
      parent.state,
      athlete,
      resolvedDiary,
      adaptedPlan.dayPlan,
      adaptedPlan.inlinePrepPlans,
    );
    if (base.settings.trainingTileLayout === athleteSession.trainingTileLayout) return base;
    return {
      ...base,
      settings: {
        ...base.settings,
        trainingTileLayout: athleteSession.trainingTileLayout,
      },
    };
  }, [
    parent.state,
    athlete,
    diary,
    adaptedPlan.dayPlan,
    adaptedPlan.inlinePrepPlans,
    athleteSession.trainingTileLayout,
  ]);

  const adaptedPlanRef = useRef(adaptedPlan);
  const athleteRef = useRef(athlete);
  const athleteSessionRef = useRef(athleteSession);
  const synthStateRef = useRef(synthState);
  useEffect(() => { adaptedPlanRef.current = adaptedPlan; }, [adaptedPlan]);
  useEffect(() => { athleteRef.current = athlete; }, [athlete]);
  useEffect(() => { athleteSessionRef.current = athleteSession; }, [athleteSession]);
  useEffect(() => { synthStateRef.current = synthState; }, [synthState]);

  const mutate = useCallback(
    (fn: (s: AppState) => AppState) => {
      const ath = athleteRef.current;
      if (!ath) return;

      // Intercept per-athlete trainingTileLayout changes cleanly outside parent.mutate's setState updater
      const curPreview = synthStateRef.current;
      const nextPreview = fn(curPreview);
      const nextLayout = nextPreview.settings.trainingTileLayout;
      if (nextLayout && nextLayout !== curPreview.settings.trainingTileLayout) {
        setAthleteTileLayout(ath.id, nextLayout);
        if (!hasAthleteDiaryChanged(curPreview, nextPreview)) return;
      }

      const nowIso = new Date().toISOString();
      parent.mutate((coachState) => {
        const prevDiary =
          coachState.coachAthleteDiaries.find((d) => d.id === ath.id || d.athleteId === ath.id) ??
          createEmptyAthleteDiary(ath.id, nowIso);
        const rawSynth = synthesizeAthleteAppState(
          coachState,
          ath,
          prevDiary,
          adaptedPlanRef.current.dayPlan,
          adaptedPlanRef.current.inlinePrepPlans,
        );
        const currentLayout = athleteSessionRef.current.trainingTileLayout;
        const curSynth =
          rawSynth.settings.trainingTileLayout === currentLayout
            ? rawSynth
            : { ...rawSynth, settings: { ...rawSynth.settings, trainingTileLayout: currentLayout } };
        const nextSynth = fn(curSynth);
        if (nextSynth === curSynth || !hasAthleteDiaryChanged(curSynth, nextSynth)) {
          return coachState;
        }
        const nextDiary = extractDiaryFromAthleteAppState(prevDiary, nextSynth, nowIso);
        return upsertCoachAthleteDiary(coachState, nextDiary);
      });
    },
    [parent, setAthleteTileLayout],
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

  const athleteId = athlete?.id ?? '';

  const openModal = useCallback(
    (spec: ModalSpec) => {
      if (athleteId) openAthleteModal(athleteId, spec);
    },
    [athleteId, openAthleteModal],
  );

  const closeModal = useCallback(
    (id: string) => {
      if (athleteId) closeAthleteModal(athleteId, id);
    },
    [athleteId, closeAthleteModal],
  );

  const setTrainingPlanSummaryOpen = useCallback(
    (open: boolean) => {
      if (athleteId) setAthletePlanSummaryOpen(athleteId, open);
    },
    [athleteId, setAthletePlanSummaryOpen],
  );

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

  const groupSessionView = useMemo<GroupSessionViewConfig>(
    () => ({
      lockedDate: session.lockedDate,
      readOnlyPlan: true,
      hidePersonalChrome: true,
      lockApparatusTab: session.lockApparatusTab,
      activeInjuries,
      coachBlockMeta: adaptedPlan.blockMeta,
      hideActionDock,
      dockPortalContainer,
      modalPortalContainer,
      modalSuspended,
      scrollContainer,
      onLaunchGroupTimer,
    }),
    [
      session.lockedDate,
      session.lockApparatusTab,
      activeInjuries,
      adaptedPlan.blockMeta,
      hideActionDock,
      dockPortalContainer,
      modalPortalContainer,
      modalSuspended,
      scrollContainer,
      onLaunchGroupTimer,
    ],
  );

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

  const stateValue = useMemo<AppStateContextValue>(
    () => ({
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
    }),
    [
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
    ],
  );

  const uiValue = useMemo<AppUiContextValue>(
    () => ({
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
      trainingPlanSummaryOpen: athleteSession.trainingPlanSummaryOpen,
      setTrainingPlanSummaryOpen,
      modals,
      openModal,
      closeModal,
      confirm,
      pendingConfirm,
      resolveConfirm,
      groupSessionView,
    }),
    [
      session.activeTab,
      session.lockedDate,
      setActiveTab,
      noop,
      athleteSession.trainingPlanSummaryOpen,
      setTrainingPlanSummaryOpen,
      modals,
      openModal,
      closeModal,
      confirm,
      pendingConfirm,
      resolveConfirm,
      groupSessionView,
    ],
  );

  return { stateValue, uiValue };
}

/**
 * Keeps a single athlete's `<ModalHost />` mounted under a stable `key={athleteId}` so switching
 * gymnasts suspends (`modalSuspended: true`, hidden + inert) without unmounting live modal forms.
 */
function PreservedAthleteModalHost({
  athleteId,
  active,
  modals,
  hideActionDock,
  dockPortalContainer,
  modalPortalContainer,
  scrollContainer,
  confirm,
}: {
  athleteId: string;
  active: boolean;
  modals: OpenModal[];
  hideActionDock: boolean;
  dockPortalContainer: HTMLElement | null;
  modalPortalContainer: HTMLElement | null;
  scrollContainer: HTMLElement | null;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}) {
  const parent = useAppState();
  const { getAthleteSession } = useCoachGroupMode();

  const athlete = useMemo(
    () => parent.state.coachAthletes.find((a) => a.id === athleteId) ?? null,
    [parent.state.coachAthletes, athleteId],
  );
  const diary = useMemo(() => {
    if (!athlete) return null;
    return (
      parent.state.coachAthleteDiaries.find((d) => d.id === athlete.id || d.athleteId === athlete.id) ??
      createEmptyAthleteDiary(athlete.id)
    );
  }, [parent.state.coachAthleteDiaries, athlete]);
  const athleteSession = getAthleteSession(athleteId);
  const noop = useCallback(() => {}, []);

  const { stateValue, uiValue } = useScopedAthleteContextValues({
    athlete,
    diary,
    athleteSession,
    modals,
    hideActionDock,
    dockPortalContainer,
    modalPortalContainer,
    modalSuspended: !active,
    scrollContainer,
    confirm,
    pendingConfirm: null,
    resolveConfirm: noop,
  });

  if (!athlete) return null;

  return (
    <AppStateContext.Provider value={stateValue}>
      <AppUiContext.Provider value={uiValue}>
        <ModalHost />
      </AppUiContext.Provider>
    </AppStateContext.Provider>
  );
}

/**
 * Provides an isolated Gymnast `AppStateContext` + `AppUiContext` for the active athlete in
 * Multi-Gymnast (Group) Mode. Routes mutations strictly into the Coach profile's `coachAthleteDiaries`
 * store so standalone personal Gymnast data is never touched, while letting `TrainingView`,
 * `RoutinesView`, `StatsView`, `LogAttemptModal`, and `PrepLogModal` run verbatim — and preserving
 * live open modals per athlete across gymnast switches.
 */
export function ScopedAthleteProvider({
  hideActionDock = false,
  dockPortalContainer = null,
  modalPortalContainer = null,
  scrollContainer = null,
  onModalsOpenChange,
  children,
}: {
  hideActionDock?: boolean;
  dockPortalContainer?: HTMLElement | null;
  modalPortalContainer?: HTMLElement | null;
  scrollContainer?: HTMLElement | null;
  onModalsOpenChange?: (hasModal: boolean, hasLogOrPrepModal: boolean) => void;
  children: ReactNode;
}) {
  const {
    selectedAthlete,
    selectedDiary,
    selectedAthleteSession,
    athleteModalsById,
  } = useCoachGroupMode();

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const athleteId = selectedAthlete?.id ?? '';

  // Dismiss any dangling confirm dialog cleanly when switching athletes or unmounting
  useEffect(
    () => () => {
      setPendingConfirm((prev) => {
        prev?.resolve(false);
        return null;
      });
    },
    [athleteId],
  );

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

  const activeModals = useMemo(
    () => (athleteId ? athleteModalsById[athleteId] ?? EMPTY_MODALS : EMPTY_MODALS),
    [athleteId, athleteModalsById],
  );

  // Notify shell about the ACTIVE athlete's open modals only (used by mobile/portrait coexist)
  useEffect(() => {
    const hasLogOrPrep = activeModals.some((m) => m.type === 'log' || m.type === 'prepLog');
    onModalsOpenChange?.(activeModals.length > 0, hasLogOrPrep);
  }, [activeModals, onModalsOpenChange]);

  const preservedModalAthleteIds = useMemo(
    () => Object.keys(athleteModalsById).filter((id) => (athleteModalsById[id]?.length ?? 0) > 0),
    [athleteModalsById],
  );

  const { stateValue, uiValue } = useScopedAthleteContextValues({
    athlete: selectedAthlete,
    diary: selectedDiary,
    athleteSession: selectedAthleteSession,
    modals: activeModals,
    hideActionDock,
    dockPortalContainer,
    modalPortalContainer,
    modalSuspended: false,
    scrollContainer,
    confirm,
    pendingConfirm,
    resolveConfirm,
  });

  return (
    <>
      <AppStateContext.Provider value={stateValue}>
        <AppUiContext.Provider value={uiValue}>
          {children}
          <PageUndoRemoval />
          <ConfirmHost />
        </AppUiContext.Provider>
      </AppStateContext.Provider>
      {preservedModalAthleteIds.map((athId) => (
        <PreservedAthleteModalHost
          key={athId}
          athleteId={athId}
          active={athId === athleteId}
          modals={athleteModalsById[athId] ?? EMPTY_MODALS}
          hideActionDock={hideActionDock}
          dockPortalContainer={dockPortalContainer}
          modalPortalContainer={modalPortalContainer}
          scrollContainer={scrollContainer}
          confirm={confirm}
        />
      ))}
    </>
  );
}
