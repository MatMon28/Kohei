import { lazy, Suspense, useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { closeTopModal, ConfirmHost, PageUndoRemoval } from './components/common/Modal';
import { Header } from './components/common/Header';
import { PageSwiper } from './components/common/PageSwiper';
import { ToggleIconTooltip } from './components/common/ToggleIconTooltip';
import { FocusWorkspace } from './components/focus/FocusWorkspace';
import { ModalHost } from './components/modals/ModalHost';
import { GymnastTourOverlay } from './components/onboarding/GymnastTourOverlay';
import { CompetitionView } from './components/competition/CompetitionView';
import { PlanView } from './components/plan/PlanView';
import { PrepView } from './components/prep/PrepView';
import { RoutinesView } from './components/routines/RoutinesView';
import { StatsView } from './components/stats/StatsView';
import { TrainingView } from './components/training/TrainingView';
import { AppProvider, useAppState, useAppUi } from './context/AppContext';
import { CoachWidgetSync } from './components/coach/CoachWidgetSync';
import { CoachGroupModeProvider, useCoachGroupMode } from './context/CoachGroupModeContext';
import { CoachMusicProvider } from './context/CoachMusicContext';
import { CoachWidgetsProvider } from './context/CoachWidgetsContext';
import { FocusProvider, useFocus } from './context/FocusContext';
import { getVisibleCoachTabs, getVisibleGymnastTabs } from './data/apparatus';
import { patchUiState, readUiState } from './storage/uiState';
import type { AppState, CoachTabId, GymnastTabId, Language, TabId } from './types';
import { buildEmergencyBackup } from './storage/emergencyBackup';
import { saveLocalFile } from './utils/fileExport';
import { isAndroidApp } from './utils/android';
import { cn } from './utils/cn';
import {
  consumeInitialSharedPlan,
  consumeSharedPlanErrorFlag,
  subscribeSharedPlanIntake,
  type IncomingSharedPlanPayload,
} from './utils/coachPlanShareIntake';
import type { PreviewConfig } from './utils/previewMode';
import { isStandaloneApp } from './utils/pwaInstall';

const Onboarding = lazy(() => import('./components/onboarding/Onboarding').then((m) => ({ default: m.Onboarding })));
const PwaInstallScreen = lazy(() => import('./components/onboarding/PwaInstallScreen').then((m) => ({ default: m.PwaInstallScreen })));
const PreviewSpotlightController = lazy(() =>
  import('./components/onboarding/PreviewSpotlightController').then((m) => ({ default: m.PreviewSpotlightController })),
);

type CoachTabsModule = typeof import('./components/coach/coachTabs');
let coachTabsPromise: Promise<CoachTabsModule> | null = null;
let coachTabsResolved: CoachTabsModule | null = null;

export function loadCoachTabs(): Promise<CoachTabsModule> {
  if (!coachTabsPromise) {
    coachTabsPromise = import('./components/coach/coachTabs').then((mod) => {
      coachTabsResolved = mod;
      return mod;
    });
  }
  return coachTabsPromise;
}

function detectInitialLanguage(): Language {
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('it') ? 'it' : 'en';
}

function shouldShowInstallGate(onboardingCompleted: boolean): boolean {
  if (onboardingCompleted || isStandaloneApp() || isAndroidApp() || import.meta.env.VITE_ANDROID_RELEASE === 'true') {
    return false;
  }
  if (new URLSearchParams(window.location.search).get('view') === 'app') return false;
  return !readUiState().installGuideSeen;
}

function gymnastTabContent(tab: GymnastTabId) {
  switch (tab) {
    case 'training': return <TrainingView />;
    case 'routines': return <RoutinesView />;
    case 'plan': return <PlanView />;
    case 'prep': return <PrepView />;
    case 'competition': return <CompetitionView />;
    case 'stats': return <StatsView />;
  }
}

function coachTabContent(tab: CoachTabId, mod: CoachTabsModule | null) {
  if (tab === 'prep') return <PrepView />;
  if (!mod) return null;
  switch (tab) {
    case 'training': return <mod.CoachTrainingView />;
    case 'schedule': return <mod.CoachScheduleView />;
    case 'plan': return <mod.CoachPlanView />;
    case 'groups': return <mod.CoachGroupsView />;
    case 'music': return <mod.CoachMusicView />;
    case 'stats': return <mod.CoachStatsView />;
  }
}

/** A crash in one tab shows a recovery card for that tab only; keyed by tab so switching tabs resets it. */
function renderGymnastTab(tab: GymnastTabId, onHome: () => void) {
  return <ErrorBoundary key={tab} scope="tab" onHome={onHome}>{gymnastTabContent(tab)}</ErrorBoundary>;
}

function renderCoachTab(tab: CoachTabId, mod: CoachTabsModule | null, onHome: () => void) {
  return <ErrorBoundary key={tab} scope="tab" onHome={onHome}>{coachTabContent(tab, mod)}</ErrorBoundary>;
}

/** Coach-only wrapper reading `useCoachGroupMode()` to switch cleanly into Multi-Gymnast Group Mode or show the launcher/launch sheet. */
function CoachShellHost({
  coachTabsMod,
  renderStandardShell,
  backInterceptRef,
}: {
  coachTabsMod: CoachTabsModule | null;
  renderStandardShell: (groupModeAction: ReactNode) => ReactNode;
  backInterceptRef: MutableRefObject<(() => boolean) | null>;
}) {
  const { t } = useAppState();
  const {
    groupModeActive,
    launchSheetOpen,
    openLaunchSheet,
    closeLaunchSheet,
    requestExitGroupMode,
  } = useCoachGroupMode();

  useEffect(() => {
    backInterceptRef.current = groupModeActive
      ? () => {
          requestExitGroupMode();
          return true;
        }
      : null;
    return () => {
      backInterceptRef.current = null;
    };
  }, [groupModeActive, requestExitGroupMode, backInterceptRef]);

  if (groupModeActive && coachTabsMod) {
    return <coachTabsMod.CoachGroupModeShell />;
  }

  const groupModeAction = coachTabsMod ? (
    <coachTabsMod.CoachGroupModeButton
      onClick={openLaunchSheet}
      label={t.coach.groupMode.launchBtn}
    />
  ) : undefined;

  return (
    <>
      {renderStandardShell(groupModeAction)}
      {launchSheetOpen && coachTabsMod && (
        <coachTabsMod.GroupLaunchModal onClose={closeLaunchSheet} />
      )}
    </>
  );
}

/** First launch shows the one-screen setup; afterwards the shell: header, six swipeable pages, dialogs. */
function Shell({ preview }: { preview?: PreviewConfig }) {
  const { state, isCoach, profiles, switchProfile, persistenceError, retrySave, t } = useAppState();
  const { activeTab, setActiveTab, setSelectedDate, openModal, openPlanForDate, confirm } = useAppUi();
  const { focusActive, session, requestExitFocusMode } = useFocus();
  const tab = useRef(activeTab);
  const focusRef = useRef(focusActive);
  const exitFocusRef = useRef(requestExitFocusMode);
  const coachBackInterceptRef = useRef<(() => boolean) | null>(null);
  useEffect(() => { tab.current = activeTab; }, [activeTab]);
  useEffect(() => { focusRef.current = focusActive; }, [focusActive]);
  useEffect(() => { exitFocusRef.current = requestExitFocusMode; }, [requestExitFocusMode]);

  // Keep Focus Mode locked to Training tab and the date active when entering Focus Mode (Gymnast only).
  useEffect(() => {
    if (!focusActive || isCoach) return;
    if (activeTab !== 'training') setActiveTab('training');
    if (session.lockedDate) setSelectedDate(session.lockedDate);
  }, [focusActive, isCoach, activeTab, setActiveTab, session.lockedDate, setSelectedDate]);

  const [installGateOpen, setInstallGateOpen] = useState(() => !preview && shouldShowInstallGate(Boolean(state.profile?.onboardingCompleted)));
  const [bootLang, setBootLang] = useState<Language>(detectInitialLanguage);

  const planIntakeRef = useRef({ isCoach, profiles, switchProfile, openModal, openPlanForDate, confirm, t });
  useEffect(() => {
    planIntakeRef.current = { isCoach, profiles, switchProfile, openModal, openPlanForDate, confirm, t };
  }, [isCoach, profiles, switchProfile, openModal, openPlanForDate, confirm, t]);

  const consumedInitialPlanRef = useRef(false);
  const onboardingCompleted = Boolean(state.profile?.onboardingCompleted);
  useEffect(() => {
    if (!onboardingCompleted) return;
    const handleIncomingPlan = async (payload: IncomingSharedPlanPayload) => {
      const ctx = planIntakeRef.current;
      if (ctx.isCoach) {
        ctx.openModal({
          type: 'coachImportPlan',
          initialRaw: payload.raw,
          onImported: ({ focusDate }) => planIntakeRef.current.openPlanForDate(focusDate),
        });
        return;
      }
      const coachProfile = ctx.profiles.find((p) => p.role === 'COACH');
      if (coachProfile) {
        const ok = await ctx.confirm({
          title: ctx.t.coach.share.switchToCoachTitle,
          message: ctx.t.coach.share.switchToCoachMsg,
          confirmLabel: ctx.t.coach.share.switchToCoachConfirm,
          danger: false,
        });
        if (!ok) return;
        await ctx.switchProfile(coachProfile.id);
        planIntakeRef.current.openModal({
          type: 'coachImportPlan',
          initialRaw: payload.raw,
          onImported: ({ focusDate }) => planIntakeRef.current.openPlanForDate(focusDate),
        });
        return;
      }
      await ctx.confirm({
        title: ctx.t.coach.share.needCoachProfileTitle,
        message: ctx.t.coach.share.needCoachProfileMsg,
        confirmLabel: ctx.t.common.close,
        danger: false,
      });
    };

    if (!consumedInitialPlanRef.current) {
      consumedInitialPlanRef.current = true;
      if (consumeSharedPlanErrorFlag()) {
        void planIntakeRef.current.confirm({
          title: planIntakeRef.current.t.coach.share.importTitle,
          message: planIntakeRef.current.t.coach.share.invalidPlanError,
          confirmLabel: planIntakeRef.current.t.common.close,
          danger: false,
        });
      }
      void consumeInitialSharedPlan().then((p) => {
        if (p) void handleIncomingPlan(p);
      });
    }
    return subscribeSharedPlanIntake((p) => {
      void handleIncomingPlan(p);
    });
  }, [onboardingCompleted]);

  const visibleTabs: TabId[] = isCoach
    ? getVisibleCoachTabs(state.settings)
    : getVisibleGymnastTabs(state.settings);
  const homeTab = visibleTabs[0];
  const homeTabRef = useRef(homeTab);
  useEffect(() => { homeTabRef.current = homeTab; }, [homeTab]);

  // If the user hides the currently active tab in Settings > Pages, switch to the first visible page.
  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) {
      setActiveTab(homeTab);
    }
  }, [visibleTabs, activeTab, homeTab, setActiveTab]);

  // Android system Back: close the top dialog, else confirm exiting Focus Mode, else return to home page, else leave the app.
  useEffect(() => {
    if (!isAndroidApp()) return;
    let cancelled = false;
    let remove: (() => void) | undefined;
    void import('@capacitor/app').then(async ({ App: NativeApp }) => {
      const handle = await NativeApp.addListener('backButton', () => {
        if (closeTopModal()) return;
        if (coachBackInterceptRef.current?.()) return;
        if (focusRef.current) { void exitFocusRef.current(); return; }
        if (tab.current !== homeTabRef.current) { setActiveTab(homeTabRef.current); return; }
        void NativeApp.exitApp();
      });
      if (cancelled) void handle.remove(); else remove = () => { void handle.remove(); };
    }).catch(() => { /* plugin missing: the WebView default applies */ });
    return () => { cancelled = true; remove?.(); };
  }, [setActiveTab]);

  const [coachTabsMod, setCoachTabsMod] = useState<CoachTabsModule | null>(() => coachTabsResolved);
  useEffect(() => {
    if (!isCoach || coachTabsMod) return;
    let cancelled = false;
    void loadCoachTabs().then((mod) => {
      if (!cancelled) setCoachTabsMod(mod);
    });
    return () => { cancelled = true; };
  }, [isCoach, coachTabsMod]);

  const goHome = useCallback(() => setActiveTab(homeTab), [setActiveTab, homeTab]);
  const renderGymnast = useCallback((next: GymnastTabId) => renderGymnastTab(next, goHome), [goHome]);
  const renderCoach = useCallback((next: CoachTabId) => renderCoachTab(next, coachTabsMod, goHome), [coachTabsMod, goHome]);

  if (!state.profile?.onboardingCompleted) {
    if (installGateOpen) {
      return (
        <Suspense fallback={null}>
          <PwaInstallScreen
            language={bootLang}
            onLanguageChange={setBootLang}
            onContinue={() => {
              patchUiState({ installGuideSeen: true });
              setInstallGateOpen(false);
            }}
          />
        </Suspense>
      );
    }
    return (<><Suspense fallback={null}><Onboarding initialLanguage={bootLang} /></Suspense><ConfirmHost /></>);
  }

  const wideCoachMain = isCoach && (activeTab === 'schedule' || activeTab === 'training');
  const coachTabs = getVisibleCoachTabs(state.settings);
  const gymTabs = getVisibleGymnastTabs(state.settings);
  const safeGymTab: GymnastTabId = (gymTabs as readonly string[]).includes(activeTab) ? (activeTab as GymnastTabId) : gymTabs[0];
  const safeCoachTab: CoachTabId = (coachTabs as readonly string[]).includes(activeTab) ? (activeTab as CoachTabId) : coachTabs[0];

  const profileKey = state.profile?.id ?? 'none';

  const renderShellBody = (coachGroupModeAction?: ReactNode) => (
    <>
      <Header
        coachGroupModeAction={coachGroupModeAction}
        coachInfoAction={isCoach && coachTabsMod ? <coachTabsMod.CoachInfoButton onClick={coachTabsMod.triggerCoachTour} label={t.coach.tour.infoBtn} /> : undefined}
      />
      {isCoach && coachTabsMod && <coachTabsMod.CoachMusicStrip />}
      {isCoach && coachTabsMod && <coachTabsMod.CoachWidgetsPane />}
      {!preview && isCoach && coachTabsMod && <coachTabsMod.CoachTourOverlay />}
      {!isCoach && <FocusWorkspace />}
      {!preview && !isCoach && !focusActive && <GymnastTourOverlay />}
      {preview && <Suspense fallback={null}><PreviewSpotlightController initial={preview} /></Suspense>}
      <main
        data-surface
        className={cn(
          'mx-auto px-3 pb-36 pt-3 sm:px-4',
          wideCoachMain ? 'max-w-3xl md:max-w-6xl' : 'max-w-3xl',
        )}
      >
        {persistenceError && (
          <div className="kh-card mb-3 flex flex-wrap items-center justify-between gap-2 border border-fail-border bg-fail p-3 text-xs font-bold text-fail-ink" role="alert">
            <span className="min-w-0 flex-1">
              {persistenceError.isQuota ? t.backup.saveQuotaBanner : t.backup.saveErrorBanner}
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => void retrySave()}>
                {t.backup.saveRetry}
              </button>
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                onClick={() => {
                  void buildEmergencyBackup().then((b) => saveLocalFile(b.json, b.filename));
                }}
              >
                {t.backup.exportJson}
              </button>
            </div>
          </div>
        )}
        {isCoach ? (
          <PageSwiper<CoachTabId>
            key={profileKey}
            tabs={coachTabs}
            active={safeCoachTab}
            onChange={(next: TabId) => setActiveTab(next)}
            render={renderCoach}
            ready={Boolean(coachTabsMod)}
          />
        ) : (
          <PageSwiper<GymnastTabId>
            key={profileKey}
            tabs={gymTabs}
            active={safeGymTab}
            onChange={(next: TabId) => setActiveTab(next)}
            render={renderGymnast}
            disabled={focusActive}
          />
        )}
      </main>
      <ModalHost />
      <PageUndoRemoval />
      <ConfirmHost />
      <ToggleIconTooltip />
    </>
  );

  if (isCoach) {
    return (
      <CoachWidgetsProvider>
        <CoachMusicProvider>
          <CoachGroupModeProvider>
            <CoachWidgetSync />
            <CoachShellHost
              coachTabsMod={coachTabsMod}
              renderStandardShell={renderShellBody}
              backInterceptRef={coachBackInterceptRef}
            />
          </CoachGroupModeProvider>
        </CoachMusicProvider>
      </CoachWidgetsProvider>
    );
  }
  return renderShellBody();
}

export default function App({ initial, preview }: { initial: AppState; preview?: PreviewConfig }) {
  return (
    <AppProvider initial={initial} ephemeral={Boolean(preview)}>
      <FocusProvider>
        <Shell preview={preview} />
      </FocusProvider>
    </AppProvider>
  );
}
