import { useCallback, useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useAppState } from '../../../context/AppContext';
import { TAB_TONE } from '../../../data/apparatus';
import type { GroupModeTabId } from '../../../types';
import { haptic } from '../../../utils/haptics';
import { TAB_ICON } from '../../common/Header';

const GROUP_MODE_TABS: readonly GroupModeTabId[] = ['training', 'routines', 'stats'];

/**
 * Kohei `.kh-nav-pill` locked to the 3 Group Mode athlete tabs (`Training`, `Apparatus`, `Stats`).
 * Active tab displays icon + label; inactive tabs stay icon-only, with the sliding tone indicator.
 */
export function GroupModeNavPill({
  activeTab,
  onChange,
}: {
  activeTab: GroupModeTabId;
  onChange: (tab: GroupModeTabId) => void;
}) {
  const { t, lang } = useAppState();
  const navRef = useRef<HTMLElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const index = Math.max(0, GROUP_MODE_TABS.indexOf(activeTab));
  const latest = useRef(index);
  const mountedRef = useRef(false);

  const syncIndicator = useCallback((glide: boolean) => {
    const el = indicator.current;
    if (!el) return;
    const btn = tabRefs.current[latest.current];
    el.dataset.glide = glide ? 'true' : 'false';
    el.dataset.tone = TAB_TONE[GROUP_MODE_TABS[latest.current]];
    if (btn) {
      el.style.transform = `translate3d(${btn.offsetLeft}px, 0, 0)`;
      el.style.width = `${btn.offsetWidth}px`;
    }
  }, []);

  useLayoutEffect(() => {
    latest.current = index;
    const glide = mountedRef.current;
    mountedRef.current = true;
    syncIndicator(glide);
  }, [index, lang, syncIndicator]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => syncIndicator(false));
    observer.observe(nav);
    return () => observer.disconnect();
  }, [syncIndicator]);

  return (
    <nav
      ref={navRef}
      className="kh-nav-pill pointer-events-auto"
      style={{ '--tab-others': GROUP_MODE_TABS.length - 1 } as CSSProperties}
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
      {GROUP_MODE_TABS.map((tab, i) => {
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
            onClick={() => {
              if (!isActive) {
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
  );
}
