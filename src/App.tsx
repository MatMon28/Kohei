import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { closeTopModal, ConfirmHost, PageUndoRemoval } from './components/common/Modal';
import { Header } from './components/common/Header';
import { PageFirstVisitTip } from './components/common/PageFirstVisitTip';
import { PageSwiper } from './components/common/PageSwiper';
import { FocusWorkspace } from './components/focus/FocusWorkspace';
import { ModalHost } from './components/modals/ModalHost';
import { Onboarding } from './components/onboarding/Onboarding';
import { PwaInstallScreen } from './components/onboarding/PwaInstallScreen';
import { TrainingView } from './components/training/TrainingView';
import { AppProvider, useApp } from './context/AppContext';
import { CoachMusicProvider } from './context/CoachMusicContext';
import { CoachWidgetsProvider } from './context/CoachWidgetsContext';
import { FocusProvider, useFocus } from './context/FocusContext';
import { getVisibleCoachTabs, getVisibleGymnastTabs } from './data/apparatus';
import { patchUiState, readUiState } from './storage/uiState';
import type { AppState, CoachTabId, GymnastTabId, Language, TabId } from './types';
import { isAndroidApp } from './utils/android';
import { cn } from './utils/cn';
import { isStandaloneApp } from './utils/pwaInstall';

const RoutinesView = lazy(() => import('./components/routines/RoutinesView').then((m) => ({ default: m.RoutinesView })));
const PlanView = lazy(() => import('./components/plan/PlanView').then((m) => ({ default: m.PlanView })));
const PrepView = lazy(() => import('./components/prep/PrepView').then((m) => ({ default: m.PrepView })));
const CompetitionView = lazy(() => import('./components/competition/CompetitionView').then((m) => ({ default: m.CompetitionView })));
const StatsView = lazy(() => import('./components/stats/StatsView').then((m) => ({ default: m.StatsView })));

const CoachMusicStrip = lazy(() => import('./components/coach/CoachMusicStrip').then((m) => ({ default: m.CoachMusicStrip })));
const CoachTrainingView = lazy(() => import('./components/coach/CoachTrainingView').then((m) => ({ default: m.CoachTrainingView })));
const CoachScheduleView = lazy(() => import('./components/coach/CoachScheduleView').then((m) => ({ default: m.CoachScheduleView })));
const CoachPlanView = lazy(() => import('./components/coach/CoachPlanView').then((m) => ({ default: m.CoachPlanView })));
const CoachGroupsView = lazy(() => import('./components/coach/CoachGroupsView').then((m) => ({ default: m.CoachGroupsView })));
const CoachMusicView = lazy(() => import('./components/coach/CoachMusicView').then((m) => ({ default: m.CoachMusicView })));
const CoachStatsView = lazy(() => import('./components/coach/CoachStatsView').then((m) => ({ default: m.CoachStatsView })));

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

function coachTabContent(tab: CoachTabId) {
  switch (tab) {
    case 'training': return <Suspense fallback={null}><CoachTrainingView /></Suspense>;
    case 'schedule': return <Suspense fallback={null}><CoachScheduleView /></Suspense>;
    case 'plan': return <Suspense fallback={null}><CoachPlanView /></Suspense>;
    case 'prep': return <Suspense fallback={null}><PrepView /></Suspense>;
    case 'groups': return <Suspense fallback={null}><CoachGroupsView /></Suspense>;
    case 'music': return <Suspense fallback={null}><CoachMusicView /></Suspense>;
    case 'stats': return <Suspense fallback={null}><CoachStatsView /></Suspense>;
  }
}

/** A crash in one tab shows a recovery card for that tab only; keyed by tab so switching tabs resets it. */
function renderGymnastTab(tab: GymnastTabId, onHome: () => void) {
  return <ErrorBoundary key={tab} scope="tab" onHome={onHome}>{gymnastTabContent(tab)}</ErrorBoundary>;
}

function renderCoachTab(tab: CoachTabId, onHome: () => void) {
  return <ErrorBoundary key={tab} scope="tab" onHome={onHome}>{coachTabContent(tab)}</ErrorBoundary>;
}

/** First launch shows the one-screen setup; afterwards the shell: header, six swipeable pages, dialogs. */
function Shell() {
  const { state, isCoach, activeTab, setActiveTab, setSelectedDate } = useApp();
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
  const [bootLang, setBootLang] = useState<Language>(() => (navigator.language?.toLowerCase().startsWith('it') ? 'it' : 'en'));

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

  // Preload the active role's tab chunks on idle so PageSwiper drags never suspend mid-swipe.
  useEffect(() => {
    if (!state.profile?.onboardingCompleted) return;
    const preload = () => {
      if (isCoach) {
        void import('./components/coach/CoachTrainingView');
        void import('./components/coach/CoachScheduleView');
        void import('./components/coach/CoachPlanView');
        void import('./components/prep/PrepView');
        void import('./components/coach/CoachGroupsView');
        void import('./components/coach/CoachMusicView');
        void import('./components/coach/CoachStatsView');
      } else {
        void import('./components/routines/RoutinesView');
        void import('./components/plan/PlanView');
        void import('./components/prep/PrepView');
        void import('./components/competition/CompetitionView');
        void import('./components/stats/StatsView');
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(preload, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(preload, 600);
    return () => window.clearTimeout(timer);
  }, [isCoach, state.profile?.onboardingCompleted]);

  if (!state.profile?.onboardingCompleted) {
    if (installGateOpen) {
      return (
        <PwaInstallScreen
          language={bootLang}
          onLanguageChange={setBootLang}
          onContinue={() => {
            patchUiState({ installGuideSeen: true });
            setInstallGateOpen(false);
          }}
        />
      );
    }
    return (<><Onboarding initialLanguage={bootLang} /><ConfirmHost /></>);
  }

  const wideCoachMain = isCoach && (activeTab === 'schedule' || activeTab === 'training');
  const coachTabs = getVisibleCoachTabs(state.settings);
  const gymTabs = getVisibleGymnastTabs(state.settings);
  const safeGymTab: GymnastTabId = (gymTabs as readonly string[]).includes(activeTab) ? (activeTab as GymnastTabId) : gymTabs[0];
  const safeCoachTab: CoachTabId = (coachTabs as readonly string[]).includes(activeTab) ? (activeTab as CoachTabId) : coachTabs[0];

  const goHome = () => setActiveTab(homeTab);

  const shellBody = (
    <>
      <Header />
      {isCoach && (
        <Suspense fallback={null}>
          <CoachMusicStrip />
        </Suspense>
      )}
      {!isCoach && <FocusWorkspace />}
      <main
        data-surface
        className={cn(
          'mx-auto px-3 pb-36 pt-3 sm:px-4',
          wideCoachMain ? 'max-w-3xl md:max-w-6xl' : 'max-w-3xl',
        )}
      >
        {!isCoach && !focusActive && <PageFirstVisitTip tab={safeGymTab} />}
        {isCoach ? (
          <PageSwiper<CoachTabId>
            tabs={coachTabs}
            active={safeCoachTab}
            onChange={(next: TabId) => setActiveTab(next)}
            render={(next) => renderCoachTab(next, goHome)}
          />
        ) : (
          <PageSwiper<GymnastTabId>
            tabs={gymTabs}
            active={safeGymTab}
            onChange={(next: TabId) => setActiveTab(next)}
            render={(next) => renderGymnastTab(next, goHome)}
            disabled={focusActive}
          />
        )}
      </main>
      <ModalHost />
      <PageUndoRemoval />
      <ConfirmHost />
    </>
  );

  if (isCoach) {
    return (
      <CoachWidgetsProvider>
        <CoachMusicProvider>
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
