import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { closeTopModal, ConfirmHost, PageUndoRemoval } from './components/common/Modal';
import { Header } from './components/common/Header';
import { PageFirstVisitTip } from './components/common/PageFirstVisitTip';
import { PageSwiper } from './components/common/PageSwiper';
import { ToggleIconTooltip } from './components/common/ToggleIconTooltip';
import { FocusWorkspace } from './components/focus/FocusWorkspace';
import { ModalHost } from './components/modals/ModalHost';
import { GymnastTourOverlay } from './components/onboarding/GymnastTourOverlay';
import { TrainingView } from './components/training/TrainingView';
import { AppProvider, useAppState, useAppUi } from './context/AppContext';
import { CoachWidgetSync } from './components/coach/CoachWidgetSync';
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
import { isStandaloneApp } from './utils/pwaInstall';

const Onboarding = lazy(() => import('./components/onboarding/Onboarding').then((m) => ({ default: m.Onboarding })));
const PwaInstallScreen = lazy(() => import('./components/onboarding/PwaInstallScreen').then((m) => ({ default: m.PwaInstallScreen })));
const RoutinesView = lazy(() => import('./components/routines/RoutinesView').then((m) => ({ default: m.RoutinesView })));
const PlanView = lazy(() => import('./components/plan/PlanView').then((m) => ({ default: m.PlanView })));
const PrepView = lazy(() => import('./components/prep/PrepView').then((m) => ({ default: m.PrepView })));
const CompetitionView = lazy(() => import('./components/competition/CompetitionView').then((m) => ({ default: m.CompetitionView })));
const StatsView = lazy(() => import('./components/stats/StatsView').then((m) => ({ default: m.StatsView })));

type CoachTabsModule = typeof import('./components/coach/coachTabs');
let coachTabsPromise: Promise<CoachTabsModule> | null = null;
let coachTabsResolved: CoachTabsModule | null = null;

function loadCoachTabs(): Promise<CoachTabsModule> {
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
    case 'routines': return <Suspense fallback={null}><RoutinesView /></Suspense>;
    case 'plan': return <Suspense fallback={null}><PlanView /></Suspense>;
    case 'prep': return <Suspense fallback={null}><PrepView /></Suspense>;
    case 'competition': return <Suspense fallback={null}><CompetitionView /></Suspense>;
    case 'stats': return <Suspense fallback={null}><StatsView /></Suspense>;
  }
}

function coachTabContent(tab: CoachTabId, mod: CoachTabsModule | null) {
  if (tab === 'prep') return <Suspense fallback={null}><PrepView /></Suspense>;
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

/** First launch shows the one-screen setup; afterwards the shell: header, six swipeable pages, dialogs. */
function Shell() {
  const { state, isCoach, persistenceError, retrySave, t } = useAppState();
  const { activeTab, setActiveTab, setSelectedDate } = useAppUi();
  const { focusActive, session, requestExitFocusMode } = useFocus();
  const tab = useRef(activeTab);
  const focusRef = useRef(focusActive);
  const exitFocusRef = useRef(requestExitFocusMode);
  useEffect(() => { tab.current = activeTab; }, [activeTab]);
  useEffect(() => { focusRef.current = focusActive; }, [focusActive]);
  useEffect(() => { exitFocusRef.current = requestExitFocusMode; }, [requestExitFocusMode]);

  // Keep Focus Mode locked to Training tab and the date active when entering Focus Mode (Gymnast only).
  useEffect(() => {
    if (!focusActive || isCoach) return;
    if (activeTab !== 'training') setActiveTab('training');
    if (session.lockedDate) setSelectedDate(session.lockedDate);
  }, [focusActive, isCoach, activeTab, setActiveTab, session.lockedDate, setSelectedDate]);

  const [installGateOpen, setInstallGateOpen] = useState(() => shouldShowInstallGate(Boolean(state.profile?.onboardingCompleted)));
  const [bootLang, setBootLang] = useState<Language>(detectInitialLanguage);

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

  useEffect(() => {
    if (!state.profile?.onboardingCompleted) return;
    let cancelled = false;
    const preload = () => {
      if (cancelled) return;
      if (isCoach) {
        void loadCoachTabs();
        void import('./components/prep/PrepView');
      } else {
        void import('./components/routines/RoutinesView');
        void import('./components/plan/PlanView');
        void import('./components/prep/PrepView');
        void import('./components/competition/CompetitionView');
        void import('./components/stats/StatsView');
      }
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(preload, { timeout: 1500 });
      return () => { cancelled = true; w.cancelIdleCallback?.(id); };
    }
    const timer = window.setTimeout(preload, 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [isCoach, state.profile?.onboardingCompleted]);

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

  const shellBody = (
    <>
      <Header coachInfoAction={isCoach && coachTabsMod ? <coachTabsMod.CoachInfoButton onClick={coachTabsMod.triggerCoachTour} label={t.coach.tour.infoBtn} /> : undefined} />
      {isCoach && coachTabsMod && <coachTabsMod.CoachMusicStrip />}
      {isCoach && coachTabsMod && <coachTabsMod.CoachWidgetsPane />}
      {!isCoach && <FocusWorkspace />}
      {!isCoach && !focusActive && <GymnastTourOverlay />}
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
        {!isCoach && !focusActive && <PageFirstVisitTip tab={safeGymTab} />}
        {isCoach ? (
          <PageSwiper<CoachTabId>
            key={profileKey}
            tabs={coachTabs}
            active={safeCoachTab}
            onChange={(next: TabId) => setActiveTab(next)}
            render={renderCoach}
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
          <CoachWidgetSync />
          {shellBody}
        </CoachMusicProvider>
      </CoachWidgetsProvider>
    );
  }
  return shellBody;
}

export default function App({ initial }: { initial: AppState }) {
  return (
    <AppProvider initial={initial}>
      <FocusProvider>
        <Shell />
      </FocusProvider>
    </AppProvider>
  );
}
