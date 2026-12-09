import { Activity, memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { TabId } from '../../types';
import { setPagePosition } from '../../utils/pagePosition';
import { getOpenModalCount } from './Modal';

interface PageSwiperProps<T extends string = TabId> {
  tabs: T[];
  active: T;
  onChange: (tab: T) => void;
  render: (tab: T) => ReactNode;
  disabled?: boolean;
}

/** The neighbour page shown beside the rail while a swipe is in flight (or the page a swipe just left). */
type Peer<T extends string = TabId> = { tab: T; side: number; top: number };
interface Drag<T extends string = TabId> {
  id: number; origin: Element; startX: number; startY: number; startTime: number; scrollY: number; width: number;
  locked: boolean; side: number; target?: T; offset: number; lastX: number; lastTime: number; velocity: number;
}

/**
 * Swipe tuning (same feel as kakcal): the page starts following the finger after 6 px, follows it almost 1:1,
 * and a short drag (about 14 % of the width) or a light flick changes the page.
 */
const LOCK_DISTANCE = 6;
const LOCK_RATIO = 1.1;
const FOLLOW = 0.9;
const COMMIT_MIN = 44;
const COMMIT_MAX = 72;
const COMMIT_RATIO = 0.14;
const FLICK_SPEED = 0.22; // px / ms
const FLICK_MIN = 24;
/** Space between the page under the finger and its neighbour. */
const PAGE_GAP = 16;

const commitDistance = (width: number) => Math.min(COMMIT_MAX, Math.max(COMMIT_MIN, width * COMMIT_RATIO));
const translate = (px: number) => `translate3d(${px}px,0,0)`;
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** A horizontally scrollable ancestor (the dock, a chip strip) or an inner SwipeTabs keeps its own gesture. */
function listCanScroll(origin: Element, surface: HTMLElement, dx: number): boolean {
  for (let el: Element | null = origin; el && el !== surface; el = el.parentElement) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.dataset.swipeTabs === 'true') {
      if (dx < 0 ? el.dataset.swipeCanNext === 'true' : el.dataset.swipeCanPrev === 'true') return true;
      continue;
    }
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    if (!/auto|scroll/.test(getComputedStyle(el).overflowX)) continue;
    if (dx < 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 1) return true;
  }
  return false;
}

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
  const { active, render } = props;
  const latest = useRef(props);
  useLayoutEffect(() => { latest.current = props; });
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag<T> | null>(null);
  const motion = useRef<Animation | null>(null);
  const frame = useRef(0);
  const previous = useRef<T>(active);
  const swipeDestination = useRef<T | null>(null);
  const [peer, setPeer] = useState<Peer<T> | null>(null);
  const [mountedTabs, setMountedTabs] = useState<T[]>(() => [active]);
  const [settledTabs, setSettledTabs] = useState<T[]>([]);
  const scrollPositions = useRef<Map<T, number>>(new Map());
  const settledRef = useRef<Set<T>>(new Set());

  const markSettled = useCallback((tab: T) => {
    if (settledRef.current.has(tab)) return;
    settledRef.current.add(tab);
    setSettledTabs((prev) => (prev.includes(tab) ? prev : [...prev, tab]));
  }, []);

  if (!mountedTabs.includes(active) || (peer && !mountedTabs.includes(peer.tab))) {
    setMountedTabs((prev) => {
      const next = [...prev];
      if (!next.includes(active)) next.push(active);
      if (peer && !next.includes(peer.tab)) next.push(peer.tab);
      return next;
    });
  }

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
    if (!el || reducedMotion() || !el.animate || Math.abs(from) < 0.5) { rest(); return; }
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

  // Tap on a tab (or any programmatic change): save old scroll, restore target scroll, and slide in.
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = active;
    if (old === active) return;
    if (swipeDestination.current === active) { swipeDestination.current = null; return; }
    drag.current = null;
    rest();
    scrollPositions.current.set(old, window.scrollY);
    markSettled(old);
    const nextScroll = scrollPositions.current.get(active) ?? 0;
    window.scrollTo({ top: nextScroll, behavior: 'instant' });
    document.dispatchEvent(new Event('kh:scroll-restored'));
    const el = rail.current;
    if (!el || reducedMotion() || !el.animate) return;
    const tabs = latest.current.tabs;
    const side = tabs.indexOf(active) > tabs.indexOf(old) ? 1 : -1;
    const isSettled = settledRef.current.has(active);
    const keyframes = isSettled
      ? [{ transform: translate(side * 12) }, { transform: 'none' }]
      : [{ opacity: 0, transform: translate(side * 16) }, { opacity: 1, transform: 'none' }];
    const anim = el.animate(keyframes, { duration: isSettled ? 160 : 220, easing: 'cubic-bezier(.2,0,0,1)' });
    anim.onfinish = () => {
      // Force Chromium/Blink to refresh hit-test regions inside overflow-x-clip after WAAPI de-promotion.
      el.style.transform = 'translateZ(0)';
      void el.offsetHeight;
      el.style.transform = '';
    };
  }, [active, markSettled, rest]);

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
      if (latest.current.disabled || !event.isPrimary || event.button !== 0 || getOpenModalCount()) return;
      const origin = event.target;
      if (!(origin instanceof Element) || origin.closest('[data-no-swipe], [role="dialog"], input, textarea, select, [contenteditable="true"]')) return;
      if (motion.current) rest();
      drag.current = {
        id: event.pointerId, origin, startX: event.clientX, startY: event.clientY, startTime: event.timeStamp,
        scrollY: window.scrollY, width: viewport.clientWidth, locked: false, side: 0, offset: 0,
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
        if (Math.abs(dx) < LOCK_DISTANCE || Math.abs(dx) < Math.abs(dy) * LOCK_RATIO) return;
        if (listCanScroll(g.origin, surface, dx) || getOpenModalCount()) { drag.current = null; return; }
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
        if (!reducedMotion()) flushSync(() => setPeer(tab ? { tab, side, top: g.scrollY - peerScroll } : null));
      }
      const dt = event.timeStamp - g.lastTime;
      if (dt > 0) g.velocity = (event.clientX - g.lastX) / dt;
      g.lastX = event.clientX;
      g.lastTime = event.timeStamp;
      const pull = dx - Math.sign(dx) * LOCK_DISTANCE;
      const travel = g.width + PAGE_GAP;
      g.offset = g.target ? Math.max(-travel, Math.min(travel, pull * FOLLOW)) : Math.max(-28, Math.min(28, pull * 0.2));
      if (reducedMotion()) return;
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
      const cross = distance > commitDistance(g.width) ||
        (distance > Math.max(FLICK_MIN, g.width * 0.06) && (velocity > FLICK_SPEED || averageSpeed > FLICK_SPEED));
      let from = g.offset;
      if (g.target && cross) {
        // Promote the keyed neighbour to the active page; the page we leave becomes the neighbour on the other side,
        // shifted so it stays visually aligned while the window jumps to the target tab's saved scroll position.
        const { active: old, onChange } = latest.current;
        const target = g.target;
        swipeDestination.current = target;
        scrollPositions.current.set(old, g.scrollY);
        markSettled(old);
        const targetScroll = scrollPositions.current.get(target) ?? 0;
        from += g.side * (g.width + PAGE_GAP);
        flushSync(() => {
          setPeer({ tab: old, side: -g.side, top: targetScroll - g.scrollY });
          onChange(target);
        });
        window.scrollTo({ top: targetScroll, behavior: 'instant' });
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
  }, [markSettled, rest, settle]);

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
