import { useEffect, useRef, useState } from 'react';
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
import { FocusProvider, useFocus } from './context/FocusContext';
import { TABS } from './data/apparatus';
import { patchUiState, readUiState } from './storage/uiState';
import type { AppState, Language, TabId } from './types';
import { isAndroidApp } from './utils/android';
import { isStandaloneApp } from './utils/pwaInstall';

function shouldShowInstallGate(onboardingCompleted: boolean): boolean {
  if (onboardingCompleted || isStandaloneApp() || isAndroidApp() || import.meta.env.VITE_ANDROID_RELEASE === 'true') {
    return false;
  }
  if (new URLSearchParams(window.location.search).get('view') === 'app') return false;
  return !readUiState().installGuideSeen;
}

function renderTab(tab: TabId) {
  switch (tab) {
    case 'training': return <TrainingView />;
    case 'routines': return <RoutinesView />;
    case 'plan': return <PlanView />;
    case 'prep': return <PrepView />;
    case 'competition': return <CompetitionView />;
    case 'stats': return <StatsView />;
  }
}

/** First launch shows the one-screen setup; afterwards the shell: header, five swipeable pages, dialogs. */
function Shell() {
  const { state, activeTab, setActiveTab, setSelectedDate } = useApp();
  const { focusActive, session, requestExitFocusMode } = useFocus();
  const tab = useRef(activeTab);
  const focusRef = useRef(focusActive);
  const exitFocusRef = useRef(requestExitFocusMode);
  useEffect(() => { tab.current = activeTab; }, [activeTab]);
  useEffect(() => { focusRef.current = focusActive; }, [focusActive]);
  useEffect(() => { exitFocusRef.current = requestExitFocusMode; }, [requestExitFocusMode]);

  // Keep Focus Mode locked to Training tab and the date active when entering Focus Mode.
  useEffect(() => {
    if (!focusActive) return;
    if (activeTab !== 'training') setActiveTab('training');
    if (session.lockedDate) setSelectedDate(session.lockedDate);
  }, [focusActive, activeTab, setActiveTab, session.lockedDate, setSelectedDate]);

  const [installGateOpen, setInstallGateOpen] = useState(() => shouldShowInstallGate(Boolean(state.profile?.onboardingCompleted)));
  const [bootLang, setBootLang] = useState<Language>(() => (navigator.language?.toLowerCase().startsWith('it') ? 'it' : 'en'));

  // Android system Back: close the top dialog, else confirm exiting Focus Mode, else return to Training, else leave the app.
  useEffect(() => {
    if (!isAndroidApp()) return;
    let cancelled = false;
    let remove: (() => void) | undefined;
    void import('@capacitor/app').then(async ({ App: NativeApp }) => {
      const handle = await NativeApp.addListener('backButton', () => {
        if (closeTopModal()) return;
        if (focusRef.current) { void exitFocusRef.current(); return; }
        if (tab.current !== 'training') { setActiveTab('training'); return; }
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
  return (
    <>
      <Header />
      <FocusWorkspace />
      <main data-surface className="mx-auto max-w-3xl px-3 pb-36 pt-3 sm:px-4">
        {!focusActive && <PageFirstVisitTip tab={activeTab} />}
        <PageSwiper tabs={TABS} active={activeTab} onChange={setActiveTab} render={renderTab} disabled={focusActive} />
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
        <Shell />
      </FocusProvider>
    </AppProvider>
  );
}
