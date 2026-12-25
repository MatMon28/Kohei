import { Activity, memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { TabId } from '../../types';
import { setPagePosition } from '../../utils/pagePosition';
import { haptic } from '../../utils/haptics';
import {
  getMotionConfig,
  hasScrollableHorizontalAncestor,
  prefersReducedMotion,
  SWIPE_FLICK_MIN,
  SWIPE_FLICK_SPEED,
  SWIPE_FOLLOW,
  SWIPE_LOCK_DISTANCE,
  SWIPE_LOCK_RATIO,
  swipeCommitDistance,
} from '../../utils/spring';
import { getOpenModalCount } from './Modal';

interface PageSwiperProps<T extends string = TabId> {
  tabs: T[];
  active: T;
  onChange: (tab: T) => void;
  render: (tab: T) => ReactNode;
  disabled?: boolean;
  /** When false, background pre-mounting waits until tab renderers are ready. */
  ready?: boolean;
  /** Optional key identifying the current scroll/tab session (e.g. athleteId in Group Mode). */
  sessionKey?: string;
  /** Optional saved per-tab scroll positions to hydrate when `sessionKey` changes. */
  initialScrollPositions?: Partial<Record<T, number>>;
  /** Optional callback fired whenever a tab's scroll position is captured (tab switch or swipe). */
  onScrollPositionChange?: (tab: T, top: number) => void;
}

/** The neighbour page shown beside the rail while a swipe is in flight (or the page a swipe just left). */
type Peer<T extends string = TabId> = { tab: T; side: number; top: number };
interface Drag<T extends string = TabId> {
  id: number; origin: Element; startX: number; startY: number; startTime: number; scrollY: number; width: number;
  locked: boolean; side: number; target?: T; offset: number; lastX: number; lastTime: number; velocity: number;
}

/** Space between the page under the finger and its neighbour. */
const PAGE_GAP = 16;

const translate = (px: number) => `translate3d(${px}px,0,0)`;

interface TabPaneProps<T extends string> {
  tab: T;
  visible: boolean;
  render: (tab: T) => ReactNode;
}

function TabPaneInner<T extends string>({ tab, render }: TabPaneProps<T>) {
  return <>{render(tab)}</>;
}

const TabPane = memo(TabPaneInner, (prev, next) => {
  if (!prev.visible && !next.visible) return true;
  return prev.tab === next.tab && prev.visible === next.visible && prev.render === next.render;
}) as typeof TabPaneInner;

/**
 * Horizontal swipe navigation between tabs, synced with the tab pill through `pagePosition`.
 * Visited tabs stay mounted (hidden with `display: none` when inactive) to preserve state and scroll position.
 */
export function PageSwiper<T extends string = TabId>(props: PageSwiperProps<T>) {
  const { tabs, active, render, ready = true, sessionKey } = props;
  const latest = useRef(props);
  useLayoutEffect(() => { latest.current = props; });
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag<T> | null>(null);
  const motion = useRef<Animation | null>(null);
  const frame = useRef(0);
  const previous = useRef<T>(active);
  const prevSessionKey = useRef<string | undefined>(sessionKey);
  const swipeDestination = useRef<T | null>(null);
  const [peer, setPeer] = useState<Peer<T> | null>(null);
  const [mountedTabs, setMountedTabs] = useState<T[]>(() => [active]);
  const [settledTabs, setSettledTabs] = useState<T[]>([]);
  const scrollPositions = useRef<Map<T, number>>(new Map());
  const settledRef = useRef<Set<T>>(new Set());

  const getScroller = useCallback((): HTMLElement | null => {
    const surface = rail.current?.parentElement?.closest<HTMLElement>('main');
    return surface && surface.hasAttribute('data-surface-scroll') ? surface : null;
  }, []);

  const readScrollTop = useCallback((): number => {
    const scroller = getScroller();
    return scroller ? scroller.scrollTop : window.scrollY;
  }, [getScroller]);

  const writeScrollTop = useCallback((top: number) => {
    const scroller = getScroller();
    if (scroller) {
      if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ top, behavior: 'instant' });
      else scroller.scrollTop = top;
    } else {
      window.scrollTo({ top, behavior: 'instant' });
    }
  }, [getScroller]);

  const markSettled = useCallback((tab: T) => {
    if (settledRef.current.has(tab)) return;
    settledRef.current.add(tab);
    setSettledTabs((prev) => (prev.includes(tab) ? prev : [...prev, tab]));
  }, []);

  const needActiveMount = !mountedTabs.includes(active);
  const needPeerMount = Boolean(peer && !mountedTabs.includes(peer.tab));
  if (needActiveMount || needPeerMount) {
    setMountedTabs((prev) => {
      const next = [...prev];
      if (!next.includes(active)) next.push(active);
      if (peer && !next.includes(peer.tab)) next.push(peer.tab);
      return next;
    });
  }

  // Pre-mount unvisited tabs offscreen inside <Activity mode="hidden"> (nearest neighbours first,
  // one per idle slice) so the very first tap or swipe to any page after reload is immediate.
  useEffect(() => {
    if (!ready) return;
    const activeIdx = tabs.indexOf(active);
    const nextTab = tabs
      .filter((t) => !mountedTabs.includes(t))
      .sort((a, b) => {
        if (activeIdx < 0) return 0;
        return Math.abs(tabs.indexOf(a) - activeIdx) - Math.abs(tabs.indexOf(b) - activeIdx);
      })[0];
    if (!nextTab) return;
    let cancelled = false;
    const mountNext = () => {
      if (cancelled) return;
      startTransition(() => {
        setMountedTabs((prev) => (prev.includes(nextTab) ? prev : [...prev, nextTab]));
      });
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(mountNext, { timeout: 150 });
      return () => { cancelled = true; w.cancelIdleCallback?.(id); };
    }
    const timer = window.setTimeout(mountNext, 50);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [tabs, active, ready, mountedTabs]);

  const rest = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const animation = motion.current;
    motion.current = null;
    if (animation) { animation.onfinish = null; animation.cancel(); }
    if (rail.current) { rail.current.style.transform = ''; rail.current.style.willChange = ''; }
    document.documentElement.classList.remove('kh-page-dragging');
    setPagePosition(null);
    setPeer(null);
  }, []);

  /** Animates the rail from `from` px back to rest; the pill indicator follows the same curve. */
  const settle = useCallback((from: number, duration: number) => {
    const el = rail.current;
    if (!el || prefersReducedMotion() || !el.animate || Math.abs(from) < 0.5) { rest(); return; }
    el.style.transform = '';
    const animation = el.animate([{ transform: translate(from) }, { transform: 'none' }], { duration, easing: 'cubic-bezier(.2,0,0,1)' });
    motion.current = animation;
    const index = latest.current.tabs.indexOf(latest.current.active);
    const width = (el.parentElement?.clientWidth || 1) + PAGE_GAP;
    const follow = () => {
      if (motion.current !== animation) return;
      const progress = Number(animation.effect?.getComputedTiming().progress ?? 1);
      setPagePosition(index - (from / width) * (1 - progress));
      frame.current = requestAnimationFrame(follow);
    };
    follow();
    animation.onfinish = () => { if (motion.current === animation) rest(); };
  }, [rest]);

  // Hydrate saved per-tab scroll positions whenever `sessionKey` changes (e.g. switching athletes in Group Mode).
  useLayoutEffect(() => {
    if (prevSessionKey.current === sessionKey) return;
    prevSessionKey.current = sessionKey;
    previous.current = active;
    swipeDestination.current = null;
    drag.current = null;
    rest();
    const map = new Map<T, number>();
    const initial = latest.current.initialScrollPositions;
    if (initial) {
      for (const [k, v] of Object.entries(initial) as Array<[T, number | undefined]>) {
        if (typeof v === 'number' && Number.isFinite(v)) map.set(k, v);
      }
    }
    scrollPositions.current = map;
    const nextScroll = map.get(active) ?? 0;
    writeScrollTop(nextScroll);
    document.dispatchEvent(new Event('kh:scroll-restored'));
  }, [sessionKey, active, rest, writeScrollTop]);

  // Tap on a tab (or any programmatic change): save old scroll, restore target scroll, and slide in.
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = active;
    if (old === active) return;
    if (swipeDestination.current === active) { swipeDestination.current = null; return; }
    drag.current = null;
    rest();
    const oldScroll = readScrollTop();
    scrollPositions.current.set(old, oldScroll);
    latest.current.onScrollPositionChange?.(old, oldScroll);
    markSettled(old);
    const nextScroll = scrollPositions.current.get(active) ?? latest.current.initialScrollPositions?.[active] ?? 0;
    writeScrollTop(nextScroll);
    document.dispatchEvent(new Event('kh:scroll-restored'));
    const el = rail.current;
    if (!el || prefersReducedMotion() || !el.animate) return;
    const fast = getMotionConfig().style === 'fast';
    const tabs = latest.current.tabs;
    const side = tabs.indexOf(active) > tabs.indexOf(old) ? 1 : -1;
    const isSettled = settledRef.current.has(active);
    const keyframes = isSettled
      ? [{ transform: translate(side * 12) }, { transform: 'none' }]
      : [{ opacity: 0, transform: translate(side * 16) }, { opacity: 1, transform: 'none' }];
    const duration = isSettled ? (fast ? 105 : 160) : (fast ? 145 : 220);
    const anim = el.animate(keyframes, { duration, easing: 'cubic-bezier(.2,0,0,1)' });
    motion.current = anim;
    anim.onfinish = () => {
      if (motion.current !== anim) return;
      motion.current = null;
      // Force Chromium/Blink to refresh hit-test regions inside overflow-x-clip after WAAPI de-promotion.
      el.style.transform = 'translateZ(0)';
      void el.offsetHeight;
      el.style.transform = '';
    };
  }, [active, markSettled, readScrollTop, rest, writeScrollTop]);

  useEffect(() => {
    const el = rail.current;
    const viewport = el?.parentElement;
    const surface = viewport?.closest('main');
    if (!el || !viewport || !surface) return;
    let blockClick = false;

    const cancelDrag = () => {
      const g = drag.current;
      drag.current = null;
      document.documentElement.classList.remove('kh-page-dragging');
      if (g?.locked) settle(g.offset, 140);
    };
    const down = (event: PointerEvent) => {
      blockClick = false;
      if (latest.current.disabled || latest.current.tabs.length <= 1 || !event.isPrimary || event.button !== 0 || getOpenModalCount() || document.documentElement.classList.contains('kh-schedule-dragging')) return;
      const origin = event.target;
      if (!(origin instanceof Element) || origin.closest('[data-no-swipe], [role="dialog"], input, textarea, select, [contenteditable="true"]')) return;
      if (motion.current) rest();
      drag.current = {
        id: event.pointerId, origin, startX: event.clientX, startY: event.clientY, startTime: event.timeStamp,
        scrollY: readScrollTop(), width: viewport.clientWidth, locked: false, side: 0, offset: 0,
        lastX: event.clientX, lastTime: event.timeStamp, velocity: 0,
      };
    };
    const move = (event: PointerEvent) => {
      const g = drag.current;
      if (!g || g.id !== event.pointerId) return;
      const dx = event.clientX - g.startX;
      const dy = event.clientY - g.startY;
      if (!g.locked) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
        if (Math.abs(dx) < SWIPE_LOCK_DISTANCE || Math.abs(dx) < Math.abs(dy) * SWIPE_LOCK_RATIO) return;
        if (hasScrollableHorizontalAncestor(g.origin, surface, dx, { yieldToSwipeTabs: true }) || getOpenModalCount() || document.documentElement.classList.contains('kh-schedule-dragging')) { drag.current = null; return; }
        try { surface.setPointerCapture(event.pointerId); } catch { /* pointer already released */ }
        g.locked = true;
        blockClick = true;
        document.documentElement.classList.add('kh-page-dragging');
        el.style.willChange = 'transform';
      }
      if (event.cancelable) event.preventDefault();
      const side = dx < 0 ? 1 : -1;
      const { tabs, active: current } = latest.current;
      const index = tabs.indexOf(current);
      if (side !== g.side) {
        g.side = side;
        g.target = index < 0 ? undefined : tabs[index + side];
        const tab = g.target;
        const peerScroll = tab ? (scrollPositions.current.get(tab) ?? 0) : 0;
        if (!prefersReducedMotion()) flushSync(() => setPeer(tab ? { tab, side, top: g.scrollY - peerScroll } : null));
      }
      const dt = event.timeStamp - g.lastTime;
      if (dt > 0) g.velocity = (event.clientX - g.lastX) / dt;
      g.lastX = event.clientX;
      g.lastTime = event.timeStamp;
      const pull = dx - Math.sign(dx) * SWIPE_LOCK_DISTANCE;
      const travel = g.width + PAGE_GAP;
      g.offset = g.target ? Math.max(-travel, Math.min(travel, pull * SWIPE_FOLLOW)) : Math.max(-28, Math.min(28, pull * 0.2));
      if (prefersReducedMotion()) return;
      el.style.transform = translate(g.offset);
      if (index >= 0) setPagePosition(index - g.offset / travel);
    };
    const up = (event: PointerEvent) => {
      const g = drag.current;
      if (!g || g.id !== event.pointerId) return;
      drag.current = null;
      document.documentElement.classList.remove('kh-page-dragging');
      if (!g.locked) return;
      const dx = event.clientX - g.startX;
      const distance = -dx * g.side;
      const averageSpeed = distance / Math.max(1, event.timeStamp - g.startTime);
      const velocity = event.timeStamp - g.lastTime < 120 ? -g.velocity * g.side : 0;
      const cross = distance > swipeCommitDistance(g.width) ||
        (distance > Math.max(SWIPE_FLICK_MIN, g.width * 0.06) && (velocity > SWIPE_FLICK_SPEED || averageSpeed > SWIPE_FLICK_SPEED));
      let from = g.offset;
      if (g.target && cross) {
        // Promote the keyed neighbour to the active page; the page we leave becomes the neighbour on the other side,
        // shifted so it stays visually aligned while the window jumps to the target tab's saved scroll position.
        const { active: old, onChange } = latest.current;
        const target = g.target;
        haptic('light');
        swipeDestination.current = target;
        scrollPositions.current.set(old, g.scrollY);
        latest.current.onScrollPositionChange?.(old, g.scrollY);
        markSettled(old);
        const targetScroll = scrollPositions.current.get(target) ?? latest.current.initialScrollPositions?.[target] ?? 0;
        from += g.side * (g.width + PAGE_GAP);
        flushSync(() => {
          setPeer({ tab: old, side: -g.side, top: targetScroll - g.scrollY });
          onChange(target);
        });
        writeScrollTop(targetScroll);
        document.dispatchEvent(new Event('kh:scroll-restored'));
      }
      settle(from, Math.min(260, 120 + Math.abs(from) * 0.3));
    };
    const lost = (event: PointerEvent) => {
      if (event.type === 'lostpointercapture' && event.target !== surface) return;
      if (drag.current?.id === event.pointerId) cancelDrag();
    };
    const click = (event: MouseEvent) => {
      if (blockClick && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); }
      blockClick = false;
    };
    // Consume the touch pan only after the horizontal lock; vertical scrolls stay native.
    const consumePan = (event: TouchEvent) => {
      if (drag.current?.locked && event.touches.length === 1 && event.cancelable) event.preventDefault();
    };
    surface.addEventListener('pointerdown', down);
    surface.addEventListener('touchmove', consumePan, { passive: false });
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', lost);
    surface.addEventListener('lostpointercapture', lost);
    window.addEventListener('blur', cancelDrag);
    surface.addEventListener('click', click, true);
    return () => {
      surface.removeEventListener('pointerdown', down);
      surface.removeEventListener('touchmove', consumePan);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', lost);
      surface.removeEventListener('lostpointercapture', lost);
      window.removeEventListener('blur', cancelDrag);
      surface.removeEventListener('click', click, true);
      drag.current = null;
    };
  }, [markSettled, readScrollTop, rest, settle, writeScrollTop]);

  const other = peer && peer.tab !== active ? peer : null;
  const pages = mountedTabs.includes(active) ? mountedTabs : [...mountedTabs, active];
  const pagesWithOther = other && !pages.includes(other.tab) ? [...pages, other.tab] : pages;
  return (
    <div className="relative overflow-x-clip min-h-[60dvh]" data-page-viewport>
      <div ref={rail} className="relative" data-page-rail>
        {pagesWithOther.map((tab) => {
          const ghost = other && tab === other.tab ? other : null;
          const isVisible = tab === active || Boolean(ghost);
          const isHidden = !isVisible;
          const isSettled = settledTabs.includes(tab);
          return (
            <div
              key={tab}
              data-page={tab}
              data-settled={isSettled ? 'true' : undefined}
              hidden={isHidden}
              inert={isHidden || Boolean(ghost)}
              aria-hidden={isHidden || Boolean(ghost) ? true : undefined}
              className={ghost ? 'pointer-events-none absolute w-full' : isHidden ? 'hidden' : undefined}
              style={ghost ? { left: `calc(${ghost.side * 100}% + ${ghost.side * PAGE_GAP}px)`, top: ghost.top } : undefined}
            >
              <Activity mode={isVisible ? 'visible' : 'hidden'}>
                <TabPane tab={tab} visible={isVisible} render={render} />
              </Activity>
            </div>
          );
        })}
      </div>
    </div>
  );
}
