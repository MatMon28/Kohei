import { ArrowLeftRight, CalendarDays, ClipboardCheck, Clock, Hash, LayoutGrid, Music, PencilRuler, Settings, TrendingUp, Trophy, User, Users, Zap } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { DEFAULT_FOCUS_WIDGETS } from '../../context/appStorage';
import { useFocus } from '../../context/FocusContext';
import { getVisibleCoachTabs, getVisibleGymnastTabs, TAB_TONE } from '../../data/apparatus';
import type { TabId } from '../../types';
import { cn } from '../../utils/cn';
import { formatDay, todayKey } from '../../utils/dates';
import { isAnyTimerRunning } from '../../utils/focusTimers';
import { getPagePosition, subscribePagePosition } from '../../utils/pagePosition';
import { useHideOnScroll } from '../../utils/useHideOnScroll';
import { Wordmark } from './Brand';
import { GymnasticsGripIcon } from './GymnasticsGripIcon';
import { CoachInfoButton, triggerCoachTour } from '../coach/CoachSpotlightTour';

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

export const PlanTabIcon = glyph(<><rect x="3.5" y="5" width="17" height="15.5" rx="1.5" /><path d="M3.5 9.5h17" /><path d="M8 3v3" /><path d="M16 3v3" /><path d="M8 14h8" /></>);
export const PrepTabIcon = glyph(<path d="M13 3 5 13.5h6L10 21l9-11h-6L13 3Z" />);
const CompetitionTabIcon = glyph(<><rect x="9" y="6" width="6" height="13" rx="1" /><rect x="3" y="11" width="6" height="8" rx="1" /><rect x="15" y="13.5" width="6" height="5.5" rx="1" /></>);

export const TAB_ICON: Record<TabId, ComponentType<TabGlyphProps>> = {
  training: ClipboardCheck,
  routines: PencilRuler,
  schedule: LayoutGrid,
  plan: CalendarDays,
  prep: PrepTabIcon,
  competition: CompetitionTabIcon,
  groups: Users,
  music: Music,
  stats: TrendingUp,
};

/** Tabs in a pill: active tab shows icon + label, others stay compact icon-only. Indicator tracks offsetLeft & offsetWidth. */
function Tabs({ hidden }: { hidden: boolean }) {
  const { state, activeTab, setActiveTab, t, lang, isCoach } = useApp();
  const tabs: TabId[] = isCoach ? getVisibleCoachTabs(state.settings) : getVisibleGymnastTabs(state.settings);
  const navRef = useRef<HTMLElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rawIndex = tabs.indexOf(activeTab);
  const index = rawIndex >= 0 ? rawIndex : 0;
  const latest = useRef(index);
  const mountedRef = useRef(false);

  const syncIndicator = useCallback((position: number | null, glide: boolean) => {
    const el = indicator.current;
    if (!el) return;
    if (position === null) {
      const btn = tabRefs.current[latest.current];
      el.dataset.glide = glide ? 'true' : 'false';
      el.dataset.tone = TAB_TONE[tabs[latest.current]];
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
  }, [tabs]);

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

  if (tabs.length <= 1) return null;

  return (
    <nav
      ref={navRef}
      className="kh-nav-pill pointer-events-auto"
      style={{ '--tab-others': Math.max(0, tabs.length - 1) } as CSSProperties}
      aria-label={t.nav.primary}
      data-no-swipe
    >
      <span ref={indicator} className="kh-tab-indicator" data-glide="false" data-tone={TAB_TONE[activeTab]}
        aria-hidden="true" />
      {tabs.map((tab, i) => {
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

/** Top shell: non-sticky Profile + Grip · `kohei` wordmark · (Quick Switch +) Settings, or Focus Header when Focus Mode is active. */
export function Header() {
  const { state, isCoach, profiles, switchProfile, t, lang, openModal, activeTab, setActiveTab } = useApp();
  const {
    focusActive,
    session,
    wakeLockActive,
    enterFocusMode,
    requestExitFocusMode,
    toggleTool,
  } = useFocus();
  const hidden = useHideOnScroll();
  const otherProfile = profiles.find((p) => p.id !== state.profile?.id);

  if (focusActive && !isCoach) {
    const lockedDate = session.lockedDate;
    const isToday = lockedDate === todayKey();
    const timerRunning = isAnyTimerRunning(session.timer);
    const counterBadgeNum =
      session.counter.mode === 'SUM'
        ? Math.round(session.counter.entries.reduce((acc, e) => acc + e.value, 0))
        : session.counter.count;
    const counterHasValue =
      session.counter.mode === 'SUM' ? session.counter.entries.length > 0 : session.counter.count > 0;
    const challengeActive = session.challenge.step !== 'SETUP' || session.challenge.timedStartedAt !== null;
    const enabledWidgets = state.settings.focusMode?.enabledWidgets ?? DEFAULT_FOCUS_WIDGETS;

    return (
      <header
        data-focus-header
        data-no-swipe
        className="kh-header-surface sticky top-0 z-[58] border-b border-line px-3 sm:px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2"
      >
        <div className="mx-auto max-w-3xl">
          <div className="grid min-h-11 grid-cols-[auto_1fr_auto] items-center gap-2">
            <div className="flex items-center">
              <button
                type="button"
                data-tone="FX"
                data-active="true"
                className="kh-icon-btn pressable"
                onClick={() => void requestExitFocusMode()}
                aria-label={t.focus.exitFocus}
                title={t.focus.exitFocus}
              >
                <span data-tone-ink className="grid place-items-center">
                  <GymnasticsGripIcon size={21} />
                </span>
              </button>
            </div>

            <div className="flex min-w-0 flex-col items-center justify-center text-center">
              <div className="flex max-w-full items-center gap-1.5">
                <span className="truncate text-sm font-extrabold capitalize">
                  {isToday ? `${t.common.today} · ` : ''}
                  {formatDay(lockedDate, lang, 'short')}
                </span>
                {wakeLockActive && (
                  <span
                    className="kh-tag flex-none"
                    data-tone="OK"
                    title={t.focus.screenAwake}
                    aria-label={t.focus.screenAwake}
                  >
                    <Zap size={11} strokeWidth={2.6} />
                  </span>
                )}
              </div>
              <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-muted">
                {t.focus.title}
              </span>
            </div>

            <div className="flex items-center justify-end gap-1.5">
              {enabledWidgets.includes('timer') && (
                <span className="relative inline-flex">
                  <button
                    type="button"
                    data-tone="COND"
                    data-active={session.toolOpen.timer ? 'true' : undefined}
                    aria-pressed={session.toolOpen.timer}
                    className="kh-icon-btn pressable"
                    onClick={() => toggleTool('timer')}
                    aria-label={t.focus.timerTitle}
                    title={t.focus.timerTitle}
                    data-toggle-hold-label={t.focus.timerTitle}
                  >
                    <span data-tone-ink={session.toolOpen.timer ? '' : undefined} className="grid place-items-center">
                      <Clock size={19} />
                    </span>
                  </button>
                  {!session.toolOpen.timer && timerRunning && (
                    <span
                      aria-hidden="true"
                      data-tone="OK"
                      className="pointer-events-none absolute right-1 top-1 size-2 rounded-full bg-ok-accent ring-2 ring-card"
                    />
                  )}
                </span>
              )}

              {enabledWidgets.includes('counter') && (
                <span className="relative inline-flex">
                  <button
                    type="button"
                    data-tone="DAILY"
                    data-active={session.toolOpen.counter ? 'true' : undefined}
                    aria-pressed={session.toolOpen.counter}
                    className="kh-icon-btn pressable"
                    onClick={() => toggleTool('counter')}
                    aria-label={t.focus.counterTitle}
                    title={t.focus.counterTitle}
                    data-toggle-hold-label={t.focus.counterTitle}
                  >
                    <span data-tone-ink={session.toolOpen.counter ? '' : undefined} className="grid place-items-center">
                      <Hash size={19} />
                    </span>
                  </button>
                  {!session.toolOpen.counter && counterHasValue && (
                    <span
                      aria-hidden="true"
                      data-tone="DAILY"
                      data-tone-ink
                      className={cn(
                        'pointer-events-none absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-tone px-1 text-[10px] font-extrabold leading-4 text-tone-ink ring-2 ring-card tabular-nums',
                      )}
                    >
                      {counterBadgeNum > 99 ? '99+' : counterBadgeNum}
                    </span>
                  )}
                </span>
              )}

              {enabledWidgets.includes('challenge') && (
                <span className="relative inline-flex">
                  <button
                    type="button"
                    data-tone="PB"
                    data-active={session.toolOpen.challenge ? 'true' : undefined}
                    aria-pressed={session.toolOpen.challenge}
                    className="kh-icon-btn pressable"
                    onClick={() => toggleTool('challenge')}
                    aria-label={t.focus.challengeTitle}
                    title={t.focus.challengeTitle}
                    data-toggle-hold-label={t.focus.challengeTitle}
                  >
                    <span data-tone-ink={session.toolOpen.challenge ? '' : undefined} className="grid place-items-center">
                      <Trophy size={19} />
                    </span>
                  </button>
                  {!session.toolOpen.challenge && challengeActive && (
                    <span
                      aria-hidden="true"
                      data-tone="PB"
                      className="pointer-events-none absolute right-1 top-1 size-2 rounded-full bg-tone-accent ring-2 ring-card"
                    />
                  )}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <>
      <header className="px-4 sm:px-6 pt-[max(0.625rem,env(safe-area-inset-top))] pb-1">
        <div className="mx-auto max-w-3xl">
          <div className="grid min-h-12 grid-cols-[1fr_auto_1fr] items-center">
            <div className="flex items-center gap-2">
              <button type="button" className="kh-icon-btn pressable" onClick={() => openModal({ type: 'profile' })} aria-label={t.nav.profile} title={t.nav.profile}>
                <User size={21} />
              </button>
              {isCoach ? (
                <CoachInfoButton onClick={triggerCoachTour} label={t.coach.tour.infoBtn} />
              ) : (
                <button type="button" className="kh-icon-btn pressable" onClick={enterFocusMode} aria-label={t.focus.enterFocus} title={t.focus.enterFocus}>
                  <GymnasticsGripIcon size={21} />
                </button>
              )}
            </div>
            <button type="button" className="rounded-xl px-2 transition-opacity hover:opacity-80" aria-label="kohei"
              onClick={() => {
                const home = isCoach ? getVisibleCoachTabs(state.settings)[0] : getVisibleGymnastTabs(state.settings)[0];
                if (activeTab !== home) setActiveTab(home);
                else window.scrollTo({ top: 0, behavior: 'smooth' });
              }}>
              <Wordmark className="h-11 sm:h-12" />
            </button>
            <div className="flex items-center justify-end gap-2">
              {otherProfile && (
                <button
                  type="button"
                  className="kh-icon-btn pressable"
                  onClick={() => void switchProfile(otherProfile.id)}
                  aria-label={otherProfile.role === 'COACH' ? t.profile.switchToCoach : t.profile.switchToGymnast}
                  title={otherProfile.role === 'COACH' ? t.profile.switchToCoach : t.profile.switchToGymnast}
                >
                  <ArrowLeftRight size={19} />
                </button>
              )}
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
