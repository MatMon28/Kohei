import { CalendarRange, Dumbbell, NotebookPen, PencilRuler, Settings, TrendingUp, Trophy, User } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { TAB_TONE, TABS } from '../../data/apparatus';
import type { TabId } from '../../types';
import { getPagePosition, subscribePagePosition } from '../../utils/pagePosition';
import { useHideOnScroll } from '../../utils/useHideOnScroll';
import { Wordmark } from './Brand';

const TAB_ICON: Record<TabId, typeof NotebookPen> = {
  training: NotebookPen,
  routines: PencilRuler,
  plan: CalendarRange,
  conditioning: Dumbbell,
  competition: Trophy,
  stats: TrendingUp,
};

/** Five icon-only tabs in a pill. The indicator follows the finger during a swipe (see PageSwiper). */
function Tabs({ hidden }: { hidden: boolean }) {
  const { activeTab, setActiveTab, t } = useApp();
  const indicator = useRef<HTMLSpanElement>(null);
  const index = TABS.indexOf(activeTab);
  const latest = useRef(index);
  // Layout effect: it must run before PageSwiper's own layout effect, which may reset the page position.
  useLayoutEffect(() => { latest.current = index; }, [index]);

  useEffect(() => subscribePagePosition(() => {
    const el = indicator.current;
    if (!el) return;
    const position = getPagePosition();
    if (position === null) {
      el.dataset.glide = 'true';
      el.style.setProperty('--tab-pos', String(latest.current));
      el.dataset.tone = TAB_TONE[TABS[latest.current]];
      return;
    }
    const clamped = Math.max(0, Math.min(TABS.length - 1, position));
    el.dataset.glide = 'false';
    el.style.setProperty('--tab-pos', clamped.toFixed(3));
    el.dataset.tone = TAB_TONE[TABS[Math.round(clamped)]];
  }), []);

  return (
    <nav className="kh-nav-pill pointer-events-auto" aria-label={t.nav.primary} data-no-swipe>
      <span ref={indicator} className="kh-tab-indicator" data-glide="true" data-tone={TAB_TONE[activeTab]}
        style={{ '--tab-pos': index } as React.CSSProperties} aria-hidden="true" />
      {TABS.map((tab) => {
        const Icon = TAB_ICON[tab];
        return (
          <button key={tab} type="button" className="kh-tab pressable" data-tone={TAB_TONE[tab]} data-tab-id={tab}
            aria-label={t.nav[tab]} title={t.nav[tab]} aria-current={activeTab === tab ? 'page' : undefined}
            tabIndex={hidden ? -1 : undefined}
            onClick={() => { if (activeTab === tab) window.scrollTo({ top: 0, behavior: 'smooth' }); else setActiveTab(tab); }}>
            <Icon size={20} strokeWidth={2.2} />
          </button>
        );
      })}
    </nav>
  );
}

/** Top shell: non-sticky Profile · `kohei` wordmark · Settings, plus a sticky scroll-hiding floating tab pill. */
export function Header() {
  const { t, openModal, activeTab, setActiveTab } = useApp();
  const hidden = useHideOnScroll();
  return (
    <>
      <header className="px-4 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top))] pb-1">
        <div className="mx-auto max-w-3xl">
          <div className="grid min-h-12 grid-cols-[1fr_auto_1fr] items-center">
            <div className="flex items-center">
              <button type="button" className="kh-icon-btn pressable" onClick={() => openModal({ type: 'profile' })} aria-label={t.nav.profile} title={t.nav.profile}>
                <User size={21} />
              </button>
            </div>
            <button type="button" className="rounded-xl px-2 transition-opacity hover:opacity-80" aria-label="kohei"
              onClick={() => { if (activeTab !== 'training') setActiveTab('training'); else window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
              <Wordmark className="h-11 sm:h-12" />
            </button>
            <div className="flex items-center justify-end">
              <button type="button" className="kh-icon-btn pressable" onClick={() => openModal({ type: 'settings' })} aria-label={t.nav.settings} title={t.nav.settings}>
                <Settings size={21} />
              </button>
            </div>
          </div>
        </div>
      </header>
      <div className="kh-nav-wrap sticky top-[max(0.625rem,env(safe-area-inset-top))] z-40 flex justify-center px-3 pt-1 pb-2 pointer-events-none"
        data-hidden={hidden ? 'true' : undefined}>
        <Tabs hidden={hidden} />
      </div>
    </>
  );
}
