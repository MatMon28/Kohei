import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface SwipeTabOption<T extends string> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  title?: string;
}

export interface SwipeTabsProps<T extends string> {
  options: SwipeTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  onTile?: boolean;
  disabled?: boolean;
  className?: string;
  pillClassName?: string;
  bodyClassName?: string;
  /** Optional stationary toolbar rendered between the tab pill and the swipeable panes. */
  between?: ReactNode;
  renderPane: (tab: T, isActive: boolean) => ReactNode;
}

interface DragState {
  id: number;
  origin: Element;
  startX: number;
  startY: number;
  startTime: number;
  width: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  locked: boolean;
  fromHeight: number;
  revealedSide: number;
  toHeight: number;
}

interface PendingTransition {
  fromIndex: number;
  startHeight: number;
}

/**
 * Swipe tuning matching PageSwiper and SwipeModePager: starts following the finger after 6 px,
 * follows 0.9x, and commits on ~14 % width (44–72 px) or a light flick.
 */
const LOCK_DISTANCE = 6;
const LOCK_RATIO = 1.1;
const FOLLOW = 0.9;
const COMMIT_MIN = 44;
const COMMIT_MAX = 72;
const COMMIT_RATIO = 0.14;
const FLICK_SPEED = 0.22; // px / ms
const FLICK_MIN = 24;
const TRANSITION_MS = 240;
const TRANSITION_EASING = 'cubic-bezier(.2,0,0,1)';
const CLICK_BLOCK_MS = 180;

const commitDistance = (width: number) => Math.min(COMMIT_MAX, Math.max(COMMIT_MIN, width * COMMIT_RATIO));
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** A horizontally scrollable child inside a pane (e.g. attempt strip) keeps its own gesture. */
function descendantCanScroll(origin: Element, boundary: HTMLElement, dx: number): boolean {
  for (let el: Element | null = origin; el && el !== boundary; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || el.scrollWidth <= el.clientWidth + 1) continue;
    if (!/auto|scroll/.test(getComputedStyle(el).overflowX)) continue;
    if (dx < 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 1) return true;
  }
  return false;
}

function setPaneHidden(pane: HTMLDivElement | null, hidden: boolean) {
  if (!pane) return;
  if (hidden) {
    pane.style.height = '0px';
    pane.style.overflow = 'hidden';
    pane.style.visibility = 'hidden';
  } else {
    pane.style.height = '';
    pane.style.overflow = '';
    pane.style.visibility = '';
  }
}

export function SwipeTabs<T extends string>({
  options,
  value,
  onChange,
  label,
  onTile = false,
  disabled = false,
  className,
  pillClassName,
  bodyClassName,
  between,
  renderPane,
}: SwipeTabsProps<T>) {
  const activeIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const viewportRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const paneRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragRef = useRef<DragState | null>(null);
  const blockClickRef = useRef(false);
  const blockClickTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const prevIndexRef = useRef<number>(activeIndex);
  const mountedRef = useRef(false);
  const pendingTransitionRef = useRef<PendingTransition | null>(null);

  const latestRef = useRef({ options, activeIndex, disabled, onChange });
  useLayoutEffect(() => {
    latestRef.current = { options, activeIndex, disabled, onChange };
  });

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const setDraggingAttrs = useCallback((dragging: boolean) => {
    const val = dragging ? 'true' : null;
    if (railRef.current) {
      if (val) railRef.current.setAttribute('data-dragging', val);
      else railRef.current.removeAttribute('data-dragging');
      railRef.current.style.transition = dragging || reducedMotion()
        ? 'none'
        : `transform ${TRANSITION_MS}ms ${TRANSITION_EASING}`;
    }
    if (pillRef.current) {
      if (val) pillRef.current.setAttribute('data-dragging', val);
      else pillRef.current.removeAttribute('data-dragging');
    }
    if (indicatorRef.current) {
      indicatorRef.current.style.transition = dragging || reducedMotion()
        ? 'none'
        : `transform ${TRANSITION_MS}ms ${TRANSITION_EASING}`;
    }
    if (viewportRef.current) {
      viewportRef.current.style.userSelect = dragging ? 'none' : '';
    }
  }, []);

  const applyProgress = useCallback((progress: number) => {
    if (railRef.current) {
      railRef.current.style.transform = `translate3d(${-progress * 100}%, 0, 0)`;
    }
    if (indicatorRef.current) {
      indicatorRef.current.style.transform = `translate3d(${progress * 100}%, 0, 0)`;
    }
  }, []);

  const syncRestingPanes = useCallback((activeIdx: number) => {
    clearSettleTimer();
    const viewport = viewportRef.current;
    if (viewport) {
      viewport.style.height = '';
      viewport.style.overflowY = '';
      viewport.style.transition = '';
    }
    paneRefs.current.forEach((pane, idx) => {
      setPaneHidden(pane, idx !== activeIdx);
    });
  }, [clearSettleTimer]);

  const scheduleSettle = useCallback((activeIdx: number) => {
    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      if (!dragRef.current) {
        syncRestingPanes(latestRef.current.activeIndex);
      }
    }, TRANSITION_MS + 40);
    // Avoid unused parameter lint while keeping explicit intent clear
    void activeIdx;
  }, [clearSettleTimer, syncRestingPanes]);

  useLayoutEffect(() => {
    paneRefs.current.length = options.length;
    if (dragRef.current) return;

    const prevIdx = prevIndexRef.current;
    prevIndexRef.current = activeIndex;
    const pending = pendingTransitionRef.current;
    pendingTransitionRef.current = null;

    if (!mountedRef.current) {
      mountedRef.current = true;
      if (railRef.current) railRef.current.style.transition = 'none';
      if (indicatorRef.current) indicatorRef.current.style.transition = 'none';
      applyProgress(activeIndex);
      syncRestingPanes(activeIndex);
      return;
    }

    const viewport = viewportRef.current;
    const activeChanged = prevIdx !== activeIndex || pending !== null;
    if (!activeChanged || !viewport) {
      setDraggingAttrs(false);
      applyProgress(activeIndex);
      if (settleTimerRef.current === null) syncRestingPanes(activeIndex);
      return;
    }

    const fromIndex = pending ? pending.fromIndex : prevIdx;
    const startHeight = pending ? pending.startHeight : viewport.offsetHeight;
    setPaneHidden(paneRefs.current[fromIndex] ?? null, false);
    setPaneHidden(paneRefs.current[activeIndex] ?? null, false);
    paneRefs.current.forEach((pane, idx) => {
      if (idx !== fromIndex && idx !== activeIndex) setPaneHidden(pane, true);
    });

    const endHeight = paneRefs.current[activeIndex]?.offsetHeight || 0;
    setDraggingAttrs(false);
    applyProgress(activeIndex);

    if (reducedMotion() || (startHeight === 0 && endHeight === 0)) {
      syncRestingPanes(activeIndex);
      return;
    }

    viewport.style.overflowY = 'hidden';
    if (Math.abs(startHeight - endHeight) > 1) {
      viewport.style.transition = 'none';
      viewport.style.height = `${startHeight}px`;
      void viewport.offsetHeight;
      viewport.style.transition = `height ${TRANSITION_MS}ms ${TRANSITION_EASING}`;
      viewport.style.height = `${endHeight}px`;
    } else if (endHeight > 0) {
      viewport.style.transition = '';
      viewport.style.height = `${endHeight}px`;
    }
    scheduleSettle(activeIndex);
  }, [activeIndex, options.length, applyProgress, scheduleSettle, setDraggingAttrs, syncRestingPanes]);

  useEffect(() => () => {
    clearSettleTimer();
    if (blockClickTimerRef.current !== null) window.clearTimeout(blockClickTimerRef.current);
  }, [clearSettleTimer]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const armClickBlock = () => {
      blockClickRef.current = true;
      if (blockClickTimerRef.current !== null) window.clearTimeout(blockClickTimerRef.current);
      blockClickTimerRef.current = window.setTimeout(() => {
        blockClickRef.current = false;
        blockClickTimerRef.current = null;
      }, CLICK_BLOCK_MS);
    };

    const snapBack = (curIdx: number, fromHeight: number) => {
      setDraggingAttrs(false);
      applyProgress(curIdx);
      const endHeight = paneRefs.current[curIdx]?.offsetHeight || fromHeight;
      if (reducedMotion() || (viewport.offsetHeight === 0 && endHeight === 0)) {
        syncRestingPanes(curIdx);
        return;
      }
      viewport.style.overflowY = 'hidden';
      viewport.style.transition = `height ${TRANSITION_MS}ms ${TRANSITION_EASING}`;
      viewport.style.height = `${endHeight}px`;
      scheduleSettle(curIdx);
    };

    const cancelDrag = () => {
      const g = dragRef.current;
      dragRef.current = null;
      if (g?.locked) {
        armClickBlock();
        snapBack(latestRef.current.activeIndex, g.fromHeight);
      } else {
        setDraggingAttrs(false);
      }
    };

    const down = (event: PointerEvent) => {
      blockClickRef.current = false;
      if (blockClickTimerRef.current !== null) {
        window.clearTimeout(blockClickTimerRef.current);
        blockClickTimerRef.current = null;
      }
      const { disabled: isDisabled, options: opts } = latestRef.current;
      if (isDisabled || opts.length <= 1 || event.isPrimary === false) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const blocker = target.closest('input, textarea, select, [contenteditable="true"], [data-no-tab-swipe]');
      if (blocker && viewport.contains(blocker)) return;

      dragRef.current = {
        id: event.pointerId,
        origin: target,
        startX: event.clientX,
        startY: event.clientY,
        startTime: event.timeStamp,
        width: viewport.clientWidth || 1,
        lastX: event.clientX,
        lastTime: event.timeStamp,
        velocity: 0,
        locked: false,
        fromHeight: 0,
        revealedSide: 0,
        toHeight: 0,
      };
    };

    const move = (event: PointerEvent) => {
      const g = dragRef.current;
      if (!g || g.id !== event.pointerId) return;
      const dx = event.clientX - g.startX;
      const dy = event.clientY - g.startY;
      const { activeIndex: curIdx, options: opts } = latestRef.current;
      const maxIndex = opts.length - 1;

      if (!g.locked) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
          dragRef.current = null;
          return;
        }
        if (Math.abs(dx) < LOCK_DISTANCE || Math.abs(dx) < Math.abs(dy) * LOCK_RATIO) return;

        // Hand off edge swipes seamlessly to PageSwiper when inside a main page viewport.
        const atLeftEdge = curIdx === 0 && dx > 0;
        const atRightEdge = curIdx >= maxIndex && dx < 0;
        if ((atLeftEdge || atRightEdge) && viewport.closest('[data-page-viewport]')) {
          dragRef.current = null;
          return;
        }
        if (descendantCanScroll(g.origin, viewport, dx)) {
          dragRef.current = null;
          return;
        }

        clearSettleTimer();
        g.locked = true;
        blockClickRef.current = true;
        g.fromHeight = paneRefs.current[curIdx]?.offsetHeight || viewport.offsetHeight;
        g.toHeight = g.fromHeight;
        setDraggingAttrs(true);
        try {
          viewport.setPointerCapture(event.pointerId);
        } catch { /* pointer capture not supported or already released */ }
      }

      if (event.cancelable) event.preventDefault();

      const dt = event.timeStamp - g.lastTime;
      if (dt > 0) g.velocity = (event.clientX - g.lastX) / dt;
      g.lastX = event.clientX;
      g.lastTime = event.timeStamp;

      const pull = dx - Math.sign(dx) * LOCK_DISTANCE;
      let progress = curIdx - (pull * FOLLOW) / g.width;
      if (progress < 0) progress *= 0.25;
      else if (progress > maxIndex) progress = maxIndex + (progress - maxIndex) * 0.25;

      const delta = progress - curIdx;
      const desiredSide = delta > 0.001 && curIdx < maxIndex ? 1 : delta < -0.001 && curIdx > 0 ? -1 : 0;
      if (desiredSide !== g.revealedSide) {
        if (g.revealedSide !== 0) {
          setPaneHidden(paneRefs.current[curIdx + g.revealedSide] ?? null, true);
        }
        g.revealedSide = desiredSide;
        if (desiredSide !== 0) {
          const targetPane = paneRefs.current[curIdx + desiredSide] ?? null;
          setPaneHidden(targetPane, false);
          g.toHeight = targetPane?.offsetHeight || g.fromHeight;
        } else {
          g.toHeight = g.fromHeight;
        }
      }

      if (g.fromHeight > 0 || g.toHeight > 0) {
        const interp = Math.min(1, Math.abs(delta));
        const h = g.fromHeight + (g.toHeight - g.fromHeight) * interp;
        viewport.style.transition = 'none';
        viewport.style.overflowY = 'hidden';
        viewport.style.height = `${h}px`;
      }

      applyProgress(progress);
    };

    const up = (event: PointerEvent) => {
      const g = dragRef.current;
      if (!g || g.id !== event.pointerId) return;
      dragRef.current = null;
      if (!g.locked) return;

      armClickBlock();
      try {
        if (viewport.hasPointerCapture(event.pointerId)) {
          viewport.releasePointerCapture(event.pointerId);
        }
      } catch { /* ignore */ }

      const { activeIndex: curIdx, options: opts, onChange: notifyChange } = latestRef.current;
      const dx = event.clientX - g.startX;
      const distance = Math.abs(dx);
      const averageSpeed = distance / Math.max(1, event.timeStamp - g.startTime);
      const velocity = event.timeStamp - g.lastTime < 120 ? Math.abs(g.velocity) : 0;
      const cross =
        distance > commitDistance(g.width) ||
        (distance > Math.max(FLICK_MIN, g.width * 0.06) && (velocity > FLICK_SPEED || averageSpeed > FLICK_SPEED));

      let nextIndex = curIdx;
      if (cross && dx < 0 && curIdx < opts.length - 1) nextIndex = curIdx + 1;
      else if (cross && dx > 0 && curIdx > 0) nextIndex = curIdx - 1;

      if (nextIndex !== curIdx) {
        pendingTransitionRef.current = {
          fromIndex: curIdx,
          startHeight: viewport.offsetHeight,
        };
        setDraggingAttrs(false);
        applyProgress(nextIndex);
        notifyChange(opts[nextIndex].value);
      } else {
        snapBack(curIdx, g.fromHeight);
      }
    };

    const lost = (event: PointerEvent) => {
      if (event.type === 'lostpointercapture' && event.target !== viewport) return;
      if (dragRef.current?.id === event.pointerId) cancelDrag();
    };

    const click = (event: MouseEvent) => {
      if (blockClickRef.current && event.detail !== 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const consumePan = (event: TouchEvent) => {
      if (dragRef.current?.locked && event.touches.length === 1 && event.cancelable) {
        event.preventDefault();
      }
    };

    viewport.addEventListener('pointerdown', down);
    viewport.addEventListener('touchmove', consumePan, { passive: false });
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', lost);
    viewport.addEventListener('lostpointercapture', lost);
    window.addEventListener('blur', cancelDrag);
    viewport.addEventListener('click', click, true);

    return () => {
      viewport.removeEventListener('pointerdown', down);
      viewport.removeEventListener('touchmove', consumePan);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', lost);
      viewport.removeEventListener('lostpointercapture', lost);
      window.removeEventListener('blur', cancelDrag);
      viewport.removeEventListener('click', click, true);
      dragRef.current = null;
    };
  }, [applyProgress, clearSettleTimer, scheduleSettle, setDraggingAttrs, syncRestingPanes]);

  const count = Math.max(1, options.length);

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div
        ref={pillRef}
        role="group"
        aria-label={label}
        data-on-tile={onTile ? 'true' : undefined}
        className={cn('kh-swipe-tabs-pill', pillClassName)}
      >
        <div
          ref={indicatorRef}
          className="kh-swipe-tabs-indicator"
          aria-hidden="true"
          style={{ width: `calc((100% - 0.5rem) / ${count})` }}
        />
        {options.map((opt) => {
          const selected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={selected}
              aria-label={opt.ariaLabel}
              title={opt.title}
              disabled={disabled}
              onClick={() => {
                if (!disabled && opt.value !== value) onChange(opt.value);
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {between}

      <div
        ref={viewportRef}
        className={cn('kh-swipe-tabs-viewport overflow-x-hidden touch-pan-y', bodyClassName)}
        data-swipe-tabs="true"
        data-swipe-can-prev={!disabled && activeIndex > 0 ? 'true' : 'false'}
        data-swipe-can-next={!disabled && activeIndex < options.length - 1 ? 'true' : 'false'}
      >
        <div ref={railRef} className="kh-swipe-tabs-rail flex w-full items-start">
          {options.map((opt, idx) => {
            const isActive = opt.value === value;
            return (
              <div
                key={opt.value}
                ref={(el) => { paneRefs.current[idx] = el; }}
                className="kh-swipe-tabs-pane w-full min-w-0 shrink-0"
                aria-hidden={!isActive}
                inert={!isActive}
              >
                {renderPane(opt.value, isActive)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
