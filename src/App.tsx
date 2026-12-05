import { useEffect, useRef, useState } from 'react';
import { CoachGroupsView } from './components/coach/CoachGroupsView';
import { CoachMusicStrip } from './components/coach/CoachMusicStrip';
import { CoachMusicView } from './components/coach/CoachMusicView';
import { CoachPlanView } from './components/coach/CoachPlanView';
import { CoachScheduleView } from './components/coach/CoachScheduleView';
import { CoachStatsView } from './components/coach/CoachStatsView';
import { CoachTrainingView } from './components/coach/CoachTrainingView';
import { closeTopModal, ConfirmHost, PageUndoRemoval } from './components/common/Modal';
import { Header } from './components/common/Header';
import { PageFirstVisitTip } from './components/common/PageFirstVisitTip';
import { PageSwiper } from './components/common/PageSwiper';
import { CompetitionView } from './components/competition/CompetitionView';
import { FocusWorkspace } from './components/focus/FocusWorkspace';
import { ModalHost } from './components/modals/ModalHost';
import { Onboarding } from './components/onboarding/Onboarding';
import { PwaInstallScreen } from './components/onboarding/PwaInstallScreen';
import { PlanView } from './components/plan/PlanView';
import { PrepView } from './components/prep/PrepView';
import { RoutinesView } from './components/routines/RoutinesView';
import { StatsView } from './components/stats/StatsView';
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

function shouldShowInstallGate(onboardingCompleted: boolean): boolean {
  if (onboardingCompleted || isStandaloneApp() || isAndroidApp() || import.meta.env.VITE_ANDROID_RELEASE === 'true') {
    return false;
  }
  if (new URLSearchParams(window.location.search).get('view') === 'app') return false;
  return !readUiState().installGuideSeen;
}

function renderGymnastTab(tab: GymnastTabId) {
  switch (tab) {
    case 'training': return <TrainingView />;
    case 'routines': return <RoutinesView />;
    case 'plan': return <PlanView />;
    case 'prep': return <PrepView />;
    case 'competition': return <CompetitionView />;
    case 'stats': return <StatsView />;
  }
}

function renderCoachTab(tab: CoachTabId) {
  switch (tab) {
    case 'training': return <CoachTrainingView />;
    case 'schedule': return <CoachScheduleView />;
    case 'plan': return <CoachPlanView />;
    case 'prep': return <PrepView />;
    case 'groups': return <CoachGroupsView />;
    case 'music': return <CoachMusicView />;
    case 'stats': return <CoachStatsView />;
  }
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

  return (
    <>
      <Header />
      {isCoach && <CoachMusicStrip />}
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
            render={renderCoachTab}
          />
        ) : (
          <PageSwiper<GymnastTabId>
            tabs={gymTabs}
            active={safeGymTab}
            onChange={(next: TabId) => setActiveTab(next)}
            render={renderGymnastTab}
            disabled={focusActive}
          />
        )}
      </main>
      <ModalHost />
      <PageUndoRemoval />
      <ConfirmHost />
    </>
  );
}

export default function App({ initial }: { initial: AppState }) {
  return (
    <AppProvider initial={initial}>
      <FocusProvider>
        <CoachWidgetsProvider>
          <CoachMusicProvider>
            <Shell />
          </CoachMusicProvider>
        </CoachWidgetsProvider>
      </FocusProvider>
    </AppProvider>
  );
}
