import { useCallback, useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useAppState } from '../../../context/AppContext';
import { TAB_TONE } from '../../../data/apparatus';
import type { GroupModeTabId } from '../../../types';
import { haptic } from '../../../utils/haptics';
import { getPagePosition, subscribePagePosition } from '../../../utils/pagePosition';
import { TAB_ICON } from '../../common/Header';

interface GroupModeNavPillProps {
  tabs: readonly GroupModeTabId[];
  activeTab: GroupModeTabId;
  onChange: (tab: GroupModeTabId) => void;
  hidden?: boolean;
  scrollContainer?: HTMLElement | null;
}

function scrollContainerToTop(container: HTMLElement | null): void {
  if (container) {
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      container.scrollTop = 0;
    }
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function GroupModeNavPillInner({
  tabs,
  activeTab,
  onChange,
  hidden = false,
  scrollContainer = null,
}: GroupModeNavPillProps) {
  const { t, lang } = useAppState();
  const navRef = useRef<HTMLElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rawIndex = tabs.indexOf(activeTab);
  const index = rawIndex >= 0 ? rawIndex : 0;
  const latest = useRef(index);
  const mountedRef = useRef(false);

  const syncIndicator = useCallback(
    (position: number | null, glide: boolean) => {
      const el = indicator.current;
      if (!el || tabs.length === 0) return;
      if (position === null) {
        const clampedIdx = Math.max(0, Math.min(tabs.length - 1, latest.current));
        const btn = tabRefs.current[clampedIdx];
        el.dataset.glide = glide ? 'true' : 'false';
        el.dataset.tone = TAB_TONE[tabs[clampedIdx]];
        if (btn) {
          el.style.transform = `translate3d(${btn.offsetLeft}px, 0, 0)`;
          el.style.width = `${btn.offsetWidth}px`;
        }
        return;
      }
      const clamped = Math.max(0, Math.min(tabs.length - 1, position));
      const low = Math.floor(clamped);
      const high = Math.min(tabs.length - 1, Math.ceil(clamped));
      const frac = clamped - low;
      const btnLow = tabRefs.current[low];
      const btnHigh = tabRefs.current[high];
      el.dataset.glide = 'false';
      el.dataset.tone = TAB_TONE[tabs[Math.round(clamped)]];
      if (btnLow && btnHigh) {
        const x = btnLow.offsetLeft + (btnHigh.offsetLeft - btnLow.offsetLeft) * frac;
        const w = btnLow.offsetWidth + (btnHigh.offsetWidth - btnLow.offsetWidth) * frac;
        el.style.transform = `translate3d(${x}px, 0, 0)`;
        el.style.width = `${w}px`;
      }
    },
    [tabs],
  );

  // Layout effect: runs before PageSwiper's own layout effect, which may reset the page position.
  useLayoutEffect(() => {
    latest.current = index;
    tabRefs.current.length = tabs.length;
    const glide = mountedRef.current;
    mountedRef.current = true;
    syncIndicator(getPagePosition(), glide);
  }, [index, lang, syncIndicator, tabs.length]);

  useEffect(
    () =>
      subscribePagePosition(() => {
        const position = getPagePosition();
        syncIndicator(position, position === null);
      }),
    [syncIndicator],
  );

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncIndicator(getPagePosition(), false);
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [syncIndicator]);

  const scrollToTop = () => scrollContainerToTop(scrollContainer);

  return (
    <div
      className="kh-nav-wrap sticky top-2 z-20 mb-3 flex justify-center pb-2 pointer-events-none"
      data-hidden={hidden ? 'true' : undefined}
      inert={hidden || undefined}
    >
      <nav
        ref={navRef}
        className="kh-nav-pill pointer-events-auto"
        style={{ '--tab-others': Math.max(0, tabs.length - 1) } as CSSProperties}
        aria-label={t.nav.primary}
        data-no-swipe
      >
        <span
          ref={indicator}
          className="kh-tab-indicator"
          data-glide="false"
          data-tone={TAB_TONE[activeTab]}
          aria-hidden="true"
        />
        {tabs.map((tab, i) => {
          const Icon = TAB_ICON[tab];
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              className="kh-tab pressable"
              data-tone={TAB_TONE[tab]}
              data-tab-id={tab}
              aria-label={t.nav[tab]}
              title={t.nav[tab]}
              aria-current={isActive ? 'page' : undefined}
              tabIndex={hidden ? -1 : undefined}
              onClick={() => {
                if (isActive) {
                  scrollToTop();
                } else {
                  haptic('light');
                  onChange(tab);
                }
              }}
            >
              <Icon size={19} strokeWidth={2.2} className="flex-none" />
              {isActive && (
                <span className="kh-tab-label min-w-0 truncate text-xs font-extrabold leading-none">
                  {t.nav[tab]}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

/**
 * Floating Kohei `.kh-nav-pill` for Group Mode visible athlete tabs (`Training`, `Apparatus`, `Stats`).
 * Returns `null` when only a single tab is visible (Focus Mode). Syncs its sliding indicator with
 * `PageSwiper` via `pagePosition` and hides on downward scroll via `.kh-nav-wrap`.
 */
export function GroupModeNavPill(props: GroupModeNavPillProps) {
  if (props.tabs.length <= 1) return null;
  return <GroupModeNavPillInner {...props} />;
}
