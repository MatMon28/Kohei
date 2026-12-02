import { PencilRuler, Settings, TrendingUp, User } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { TAB_TONE, TABS } from '../../data/apparatus';
import type { TabId } from '../../types';
import { getPagePosition, subscribePagePosition } from '../../utils/pagePosition';
import { useHideOnScroll } from '../../utils/useHideOnScroll';
import { Wordmark } from './Brand';

type TabGlyphProps = { size?: number; strokeWidth?: number; className?: string };

function glyph(children: ReactNode) {
  return function TabGlyph({ size = 20, strokeWidth = 2.2, className }: TabGlyphProps) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
        {children}
      </svg>
    );
  };
}

export const TrainingTabIcon = glyph(<><rect x="5" y="3.5" width="14" height="17" rx="1.5" /><path d="M9 8.5h6" /><path d="M9 12.5h6" /><path d="M9 16.5h3.5" /></>);
export const PlanTabIcon = glyph(<><rect x="3.5" y="5" width="17" height="15.5" rx="1.5" /><path d="M3.5 9.5h17" /><path d="M8 3v3" /><path d="M16 3v3" /><path d="M8 14h8" /></>);
export const PrepTabIcon = glyph(<path d="M13 3 5 13.5h6L10 21l9-11h-6L13 3Z" />);
export const CompetitionTabIcon = glyph(<><rect x="9" y="6" width="6" height="13" rx="1" /><rect x="3" y="11" width="6" height="8" rx="1" /><rect x="15" y="13.5" width="6" height="5.5" rx="1" /></>);

const TAB_ICON: Record<TabId, ComponentType<TabGlyphProps>> = {
  training: TrainingTabIcon,
  routines: PencilRuler,
  plan: PlanTabIcon,
  prep: PrepTabIcon,
  competition: CompetitionTabIcon,
  stats: TrendingUp,
};

/** Six tabs in a pill: active tab shows icon + label, others stay compact icon-only. Indicator tracks offsetLeft & offsetWidth. */
function Tabs({ hidden }: { hidden: boolean }) {
  const { activeTab, setActiveTab, t, lang } = useApp();
  const navRef = useRef<HTMLElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const index = TABS.indexOf(activeTab);
  const latest = useRef(index);
  const mountedRef = useRef(false);

  const syncIndicator = useCallback((position: number | null, glide: boolean) => {
    const el = indicator.current;
    if (!el) return;
    if (position === null) {
      const btn = tabRefs.current[latest.current];
      el.dataset.glide = glide ? 'true' : 'false';
      el.dataset.tone = TAB_TONE[TABS[latest.current]];
      if (btn) {
        el.style.transform = `translate3d(${btn.offsetLeft}px, 0, 0)`;
        el.style.width = `${btn.offsetWidth}px`;
      }
      return;
    }
    const clamped = Math.max(0, Math.min(TABS.length - 1, position));
    const low = Math.floor(clamped);
    const high = Math.min(TABS.length - 1, Math.ceil(clamped));
    const frac = clamped - low;
    const btnLow = tabRefs.current[low];
    const btnHigh = tabRefs.current[high];
    el.dataset.glide = 'false';
    el.dataset.tone = TAB_TONE[TABS[Math.round(clamped)]];
    if (btnLow && btnHigh) {
      const x = btnLow.offsetLeft + (btnHigh.offsetLeft - btnLow.offsetLeft) * frac;
      const w = btnLow.offsetWidth + (btnHigh.offsetWidth - btnLow.offsetWidth) * frac;
      el.style.transform = `translate3d(${x}px, 0, 0)`;
      el.style.width = `${w}px`;
    }
  }, []);

  // Layout effect: must run before PageSwiper's own layout effect, which may reset the page position.
  useLayoutEffect(() => {
    latest.current = index;
    const glide = mountedRef.current;
    mountedRef.current = true;
    syncIndicator(getPagePosition(), glide);
  }, [index, lang, syncIndicator]);

  useEffect(() => subscribePagePosition(() => {
    const position = getPagePosition();
    syncIndicator(position, position === null);
  }), [syncIndicator]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncIndicator(getPagePosition(), false);
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [syncIndicator]);

  return (
    <nav ref={navRef} className="kh-nav-pill pointer-events-auto" aria-label={t.nav.primary} data-no-swipe>
      <span ref={indicator} className="kh-tab-indicator" data-glide="false" data-tone={TAB_TONE[activeTab]}
        aria-hidden="true" />
      {TABS.map((tab, i) => {
        const Icon = TAB_ICON[tab];
        const isActive = activeTab === tab;
        return (
          <button
            key={tab}
            ref={(el) => { tabRefs.current[i] = el; }}
            type="button"
            className="kh-tab pressable"
            data-tone={TAB_TONE[tab]}
            data-tab-id={tab}
            aria-label={t.nav[tab]}
            title={t.nav[tab]}
            aria-current={isActive ? 'page' : undefined}
            tabIndex={hidden ? -1 : undefined}
            onClick={() => { if (isActive) window.scrollTo({ top: 0, behavior: 'smooth' }); else setActiveTab(tab); }}
          >
            <Icon size={19} strokeWidth={2.2} className="flex-none" />
            {isActive && (
              <span className="min-w-0 truncate text-xs font-extrabold leading-none">{t.nav[tab]}</span>
            )}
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
