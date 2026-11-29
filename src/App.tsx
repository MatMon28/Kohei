import { useEffect, useRef } from 'react';
import { closeTopModal, ConfirmHost, PageUndoRemoval } from './components/common/Modal';
import { Header } from './components/common/Header';
import { PageSwiper } from './components/common/PageSwiper';
import { CompetitionView } from './components/competition/CompetitionView';
import { ConditioningView } from './components/conditioning/ConditioningView';
import { ModalHost } from './components/modals/ModalHost';
import { Onboarding } from './components/onboarding/Onboarding';
import { RoutinesView } from './components/routines/RoutinesView';
import { SkillsView } from './components/skills/SkillsView';
import { StatsView } from './components/stats/StatsView';
import { TrainingView } from './components/training/TrainingView';
import { AppProvider, useApp } from './context/AppContext';
import { TABS } from './data/apparatus';
import type { AppState, TabId } from './types';
import { isAndroidApp } from './utils/android';

function renderTab(tab: TabId) {
  switch (tab) {
    case 'training': return <TrainingView />;
    case 'routines': return <RoutinesView />;
    case 'skills': return <SkillsView />;
    case 'conditioning': return <ConditioningView />;
    case 'competition': return <CompetitionView />;
    case 'stats': return <StatsView />;
  }
}

/** First launch shows the one-screen setup; afterwards the shell: header, six swipeable pages, dialogs. */
function Shell() {
  const { state, activeTab, setActiveTab } = useApp();
  const tab = useRef(activeTab);
  useEffect(() => { tab.current = activeTab; }, [activeTab]);

  // Android system Back: close the top dialog, else return to Training, else leave the app.
  useEffect(() => {
    if (!isAndroidApp()) return;
    let cancelled = false;
    let remove: (() => void) | undefined;
    void import('@capacitor/app').then(async ({ App: NativeApp }) => {
      const handle = await NativeApp.addListener('backButton', () => {
        if (closeTopModal()) return;
        if (tab.current !== 'training') { setActiveTab('training'); return; }
        void NativeApp.exitApp();
      });
      if (cancelled) void handle.remove(); else remove = () => { void handle.remove(); };
    }).catch(() => { /* plugin missing: the WebView default applies */ });
    return () => { cancelled = true; remove?.(); };
  }, [setActiveTab]);

  if (!state.profile?.onboardingCompleted) {
    return (<><Onboarding /><ConfirmHost /></>);
  }
  return (
    <>
      <Header />
      <main data-surface className="mx-auto max-w-3xl px-3 pb-36 pt-3 sm:px-4">
        <PageSwiper tabs={TABS} active={activeTab} onChange={setActiveTab} render={renderTab} />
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
      <Shell />
    </AppProvider>
  );
}
