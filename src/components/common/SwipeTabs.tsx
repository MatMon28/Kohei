import { useCallback, useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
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
  compactPill?: boolean;
  fillHeight?: boolean;
  hidePill?: boolean;
  pillHiddenVisual?: boolean;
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
  startProgress: number;
  fromHeight: number;
  revealedSide: number;
  toHeight: number;
}

interface PendingTransition {
  fromIndex: number;
  startHeight: number;
}

const CLICK_BLOCK_MS = 180;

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
  compactPill = false,
  fillHeight = false,
  hidePill = false,
  pillHiddenVisual = false,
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
  const inFlightPanesRef = useRef<Set<number>>(new Set());

  const latestRef = useRef({ options, activeIndex, disabled, fillHeight, onChange });
  useLayoutEffect(() => {
    latestRef.current = { options, activeIndex, disabled, fillHeight, onChange };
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
      railRef.current.style.transition = dragging || prefersReducedMotion() ? 'none' : '';
    }
    if (pillRef.current) {
      if (val) pillRef.current.setAttribute('data-dragging', val);
      else pillRef.current.removeAttribute('data-dragging');
    }
    if (indicatorRef.current) {
      indicatorRef.current.style.transition = dragging || prefersReducedMotion() ? 'none' : '';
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
    inFlightPanesRef.current.clear();
    const viewport = viewportRef.current;
    if (viewport) {
      viewport.style.height = '';
      viewport.style.overflowY = '';
      viewport.style.transition = '';
    }
    const isFill = latestRef.current.fillHeight;
    paneRefs.current.forEach((pane, idx) => {
      setPaneHidden(pane, isFill ? false : idx !== activeIdx);
    });
  }, [clearSettleTimer]);

  const scheduleSettle = useCallback((activeIdx: number) => {
    clearSettleTimer();
    const surfaceMs = getMotionConfig().durations.surface;
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      if (!dragRef.current) {
        syncRestingPanes(latestRef.current.activeIndex);
      }
    }, surfaceMs + 40);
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

    if (fillHeight) {
      setDraggingAttrs(false);
      applyProgress(activeIndex);
      syncRestingPanes(activeIndex);
      return;
    }

    const interrupting = settleTimerRef.current !== null;
    const fromIndex = pending ? pending.fromIndex : prevIdx;
    const startHeight = pending
      ? pending.startHeight
      : (interrupting ? Math.round(viewport.getBoundingClientRect().height) : viewport.offsetHeight);
    inFlightPanesRef.current.add(fromIndex);
    inFlightPanesRef.current.add(activeIndex);
    paneRefs.current.forEach((pane, idx) => {
      setPaneHidden(pane, !inFlightPanesRef.current.has(idx));
    });

    const endHeight = paneRefs.current[activeIndex]?.offsetHeight || 0;
    setDraggingAttrs(false);
    applyProgress(activeIndex);

    if (prefersReducedMotion() || (startHeight === 0 && endHeight === 0)) {
      syncRestingPanes(activeIndex);
      return;
    }

    const surfaceMs = getMotionConfig().durations.surface;
    viewport.style.overflowY = 'hidden';
    if (Math.abs(startHeight - endHeight) > 1) {
      viewport.style.transition = 'none';
      viewport.style.height = `${startHeight}px`;
      void viewport.offsetHeight;
      viewport.style.transition = `height ${surfaceMs}ms var(--ease-soft)`;
      viewport.style.height = `${endHeight}px`;
    } else if (endHeight > 0) {
      viewport.style.transition = '';
      viewport.style.height = `${endHeight}px`;
    }
    scheduleSettle(activeIndex);
  }, [activeIndex, options.length, hidePill, fillHeight, applyProgress, scheduleSettle, setDraggingAttrs, syncRestingPanes]);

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
      if (latestRef.current.fillHeight) {
        syncRestingPanes(curIdx);
        return;
      }
      const endHeight = paneRefs.current[curIdx]?.offsetHeight || fromHeight;
      if (prefersReducedMotion() || (viewport.offsetHeight === 0 && endHeight === 0)) {
        syncRestingPanes(curIdx);
        return;
      }
      viewport.style.overflowY = 'hidden';
      viewport.style.transition = `height ${getMotionConfig().durations.surface}ms var(--ease-soft)`;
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
      const blocker = target.closest('input, textarea, select, [contenteditable="true"], [data-no-tab-swipe], [data-no-swipe], [data-preset-strip]');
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
        startProgress: latestRef.current.activeIndex,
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
      const { activeIndex: curIdx, options: opts, fillHeight: isFill } = latestRef.current;
      const maxIndex = opts.length - 1;

      if (!g.locked) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
          dragRef.current = null;
          return;
        }
        if (Math.abs(dx) < SWIPE_LOCK_DISTANCE || Math.abs(dx) < Math.abs(dy) * SWIPE_LOCK_RATIO) return;

        // Hand off edge swipes seamlessly to PageSwiper when inside a main page viewport.
        const atLeftEdge = curIdx === 0 && dx > 0;
        const atRightEdge = curIdx >= maxIndex && dx < 0;
        if ((atLeftEdge || atRightEdge) && viewport.closest('[data-page-viewport]')) {
          dragRef.current = null;
          return;
        }
        if (hasScrollableHorizontalAncestor(g.origin, viewport, dx)) {
          dragRef.current = null;
          return;
        }

        const wasSettling = settleTimerRef.current !== null;
        clearSettleTimer();
        g.locked = true;
        blockClickRef.current = true;
        g.startProgress = curIdx;
        if (wasSettling && railRef.current && typeof DOMMatrixReadOnly !== 'undefined') {
          const tx = getComputedStyle(railRef.current).transform;
          if (tx && tx !== 'none') {
            const m41 = new DOMMatrixReadOnly(tx).m41;
            if (Number.isFinite(m41) && g.width > 0) {
              g.startProgress = Math.max(0, Math.min(maxIndex, -m41 / g.width));
            }
          }
        }
        if (!isFill) {
          g.fromHeight = wasSettling
            ? Math.round(viewport.getBoundingClientRect().height)
            : (paneRefs.current[curIdx]?.offsetHeight || viewport.offsetHeight);
          g.toHeight = g.fromHeight;
        }
        setDraggingAttrs(true);
        if (wasSettling) applyProgress(g.startProgress);
        try {
          viewport.setPointerCapture(event.pointerId);
        } catch { /* pointer capture not supported or already released */ }
      }

      if (event.cancelable) event.preventDefault();

      const dt = event.timeStamp - g.lastTime;
      if (dt > 0) g.velocity = (event.clientX - g.lastX) / dt;
      g.lastX = event.clientX;
      g.lastTime = event.timeStamp;

      const pull = dx - Math.sign(dx) * SWIPE_LOCK_DISTANCE;
      let progress = g.startProgress - (pull * SWIPE_FOLLOW) / g.width;
      if (progress < 0) progress *= 0.25;
      else if (progress > maxIndex) progress = maxIndex + (progress - maxIndex) * 0.25;

      if (!isFill) {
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
        distance > swipeCommitDistance(g.width) ||
        (distance > Math.max(SWIPE_FLICK_MIN, g.width * 0.06) && (velocity > SWIPE_FLICK_SPEED || averageSpeed > SWIPE_FLICK_SPEED));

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
  const tabsIdPrefix = useId();
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tabDomId = (val: T) => `${tabsIdPrefix}-tab-${val}`;
  const panelDomId = (val: T) => `${tabsIdPrefix}-panel-${val}`;

  const handleTabListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || options.length < 2) return;
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (activeIndex + 1) % options.length;
    else if (event.key === 'ArrowLeft') nextIdx = (activeIndex - 1 + options.length) % options.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = options.length - 1;
    if (nextIdx < 0) return;
    event.preventDefault();
    const nextOpt = options[nextIdx];
    if (!nextOpt) return;
    if (nextOpt.value !== value) onChange(nextOpt.value);
    tabButtonRefs.current[nextIdx]?.focus();
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      {!hidePill && (
        <div
          ref={pillRef}
          role="tablist"
          aria-label={label}
          data-on-tile={onTile ? 'true' : undefined}
          data-compact={compactPill ? 'true' : undefined}
          className={cn('kh-swipe-tabs-pill', pillHiddenVisual && 'pointer-events-none opacity-0', pillClassName)}
          onKeyDown={handleTabListKeyDown}
        >
          <div
            ref={indicatorRef}
            className="kh-swipe-tabs-indicator"
            aria-hidden="true"
            style={{ width: `calc((100% - 0.5rem) / ${count})` }}
          />
          {options.map((opt, idx) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                ref={(el) => { tabButtonRefs.current[idx] = el; }}
                type="button"
                role="tab"
                id={tabDomId(opt.value)}
                aria-controls={panelDomId(opt.value)}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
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
      )}

      {between}

      <div
        ref={viewportRef}
        data-fill={fillHeight ? 'true' : undefined}
        className={cn('kh-swipe-tabs-viewport overflow-x-hidden touch-pan-y', fillHeight && 'min-h-0 flex-1 select-none', bodyClassName)}
        data-swipe-tabs="true"
        data-swipe-can-prev={!disabled && activeIndex > 0 ? 'true' : 'false'}
        data-swipe-can-next={!disabled && activeIndex < options.length - 1 ? 'true' : 'false'}
      >
        <div ref={railRef} className={cn('kh-swipe-tabs-rail flex w-full', fillHeight ? 'items-stretch h-full' : 'items-start')}>
          {options.map((opt, idx) => {
            const isActive = opt.value === value;
            return (
              <div
                key={opt.value}
                ref={(el) => { paneRefs.current[idx] = el; }}
                role="tabpanel"
                id={panelDomId(opt.value)}
                aria-labelledby={tabDomId(opt.value)}
                className={cn('kh-swipe-tabs-pane w-full min-w-0 shrink-0', fillHeight && 'h-full')}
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
