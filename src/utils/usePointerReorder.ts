import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptic } from './haptics';
import { getMotionConfig, prefersReducedMotion } from './spring';

interface DragState {
  pointerId: number;
  index: number;
  startY: number;
  currentY: number;
  scrollParent: HTMLElement | Window;
  lastScrollTop: number;
  rowEl: HTMLElement | null;
}

interface LongPressState {
  pointerId: number;
  index: number;
  startX: number;
  startY: number;
  currentY: number;
  rowEl: HTMLElement;
  timer: number;
  cleanup: () => void;
}

interface PendingFlip {
  draggedEl: HTMLElement | null;
  oldVisualTop: number;
  others: Array<{ el: HTMLElement; oldTop: number }>;
}

const EDGE_ZONE = 64;
const MIN_SCROLL_SPEED = 2;
const MAX_SCROLL_SPEED = 7;
const LONG_PRESS_MS = 260;
const LONG_PRESS_MOVE_LIMIT = 6;
const INTERACTIVE_SELECTOR = 'button, input, textarea, select, a, [role="button"], [data-no-drag]';

function findScrollParent(el: HTMLElement | null): HTMLElement | Window {
  const dialogScroll = el?.closest<HTMLElement>('[data-dialog-scroll]');
  if (dialogScroll) return dialogScroll;
  let cur = el?.parentElement ?? null;
  while (cur) {
    const style = getComputedStyle(cur);
    if (/(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return window;
}

function getScrollTop(target: HTMLElement | Window): number {
  return target === window ? window.scrollY : (target as HTMLElement).scrollTop;
}

function scrollTargetBy(target: HTMLElement | Window, deltaY: number): void {
  if (target === window) {
    window.scrollBy(0, deltaY);
  } else {
    (target as HTMLElement).scrollTop += deltaY;
  }
}

function getVisibleBounds(target: HTMLElement | Window): { top: number; bottom: number } {
  if (target === window) {
    const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
    const navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
    return { top: Math.max(0, navBottom), bottom: window.innerHeight };
  }
  const rect = (target as HTMLElement).getBoundingClientRect();
  return { top: rect.top, bottom: rect.bottom };
}

function clearRowDragStyles(el: HTMLElement | null): void {
  if (!el) return;
  el.style.transform = '';
  el.style.willChange = '';
  el.style.zIndex = '';
  el.style.position = '';
  el.style.transition = '';
  el.style.touchAction = '';
}

function applyActiveDragStyle(el: HTMLElement, dy: number, lockTouchAction = false): void {
  if (lockTouchAction) el.style.touchAction = 'none';
  el.style.transition = 'none';
  el.style.willChange = 'transform';
  el.style.zIndex = '20';
  el.style.position = 'relative';
  el.style.transform = `translate3d(0, ${dy}px, 0)`;
}

function resetRowOrderStyle(el: HTMLElement): void {
  el.style.zIndex = '';
  el.style.position = '';
}

const activeFlipCleanups = new WeakMap<HTMLElement, () => void>();

function animateFlipRow(el: HTMLElement, oldTop: number): void {
  activeFlipCleanups.get(el)?.();
  el.style.transition = '';
  el.style.transform = '';
  const newTop = el.getBoundingClientRect().top;
  const deltaY = oldTop - newTop;
  if (Math.abs(deltaY) < 0.5) return;
  const stepMs = getMotionConfig().durations.step;
  el.style.transition = 'none';
  el.style.transform = `translate3d(0, ${deltaY}px, 0)`;
  void el.offsetHeight;
  el.style.transition = `transform ${stepMs}ms var(--ease-soft)`;
  el.style.transform = 'translate3d(0, 0, 0)';
  let timer = 0;
  const cleanup = () => {
    window.clearTimeout(timer);
    if (activeFlipCleanups.get(el) === cleanup) activeFlipCleanups.delete(el);
    el.style.transition = '';
    el.style.transform = '';
    el.removeEventListener('transitionend', onEnd);
  };
  const onEnd = (e: TransitionEvent) => {
    if (e.target === el && e.propertyName === 'transform') cleanup();
  };
  activeFlipCleanups.set(el, cleanup);
  el.addEventListener('transitionend', onEnd);
  timer = window.setTimeout(cleanup, stepMs + 50);
}

/**
 * Touch-friendly Pointer Events drag-and-drop reordering for vertical lists.
 * - `getHandleProps(index)` on the grip handle starts drag immediately.
 * - `getRowDragProps(index)` on the row container starts drag after a ~260ms long-press
 *   on non-interactive areas, cancelling cleanly if the pointer moves > 6px so scrolling stays fluid.
 * - Zero React re-renders per pixel: moves the dragged row via direct DOM `translate3d`,
 *   and animates adjacent rows via FLIP (`transform 180ms var(--ease-soft)`).
 */
export function usePointerReorder(count: number, onReorder: (from: number, to: number) => void) {
  const rowRefs = useRef<Array<HTMLElement | null>>([]);
  const dragRef = useRef<DragState | null>(null);
  const longPressRef = useRef<LongPressState | null>(null);
  const pendingFlipRef = useRef<PendingFlip | null>(null);
  const countRef = useRef(count);
  const onReorderRef = useRef(onReorder);
  const rafRef = useRef<number | null>(null);
  const cleanupScrollRef = useRef<(() => void) | null>(null);
  const cleanupWindowDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    countRef.current = count;
    rowRefs.current.length = count;
  }, [count]);
  useEffect(() => { onReorderRef.current = onReorder; }, [onReorder]);

  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const registerRow = useCallback((index: number) => (el: HTMLElement | null) => {
    rowRefs.current[index] = el;
  }, []);

  const applyDragTransform = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    const el = rowRefs.current[d.index] ?? d.rowEl;
    if (!el) return;
    d.rowEl = el;
    applyActiveDragStyle(el, d.currentY - d.startY);
  }, []);

  const evaluatePosition = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    const n = countRef.current;
    const y = d.currentY;
    let nextIndex = d.index;

    for (let i = 0; i < d.index; i += 1) {
      const el = rowRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y < rect.top + rect.height / 2) {
        nextIndex = i;
        break;
      }
    }

    if (nextIndex === d.index) {
      for (let i = n - 1; i > d.index; i -= 1) {
        const el = rowRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (y > rect.top + rect.height / 2) {
          nextIndex = i;
          break;
        }
      }
    }

    if (nextIndex !== d.index) {
      const from = d.index;
      const draggedEl = rowRefs.current[from] ?? d.rowEl;
      const oldVisualTop = draggedEl ? draggedEl.getBoundingClientRect().top : 0;
      const others: Array<{ el: HTMLElement; oldTop: number }> = [];
      for (let i = 0; i < n; i += 1) {
        if (i === from) continue;
        const el = rowRefs.current[i];
        if (el) others.push({ el, oldTop: el.getBoundingClientRect().top });
      }
      pendingFlipRef.current = { draggedEl, oldVisualTop, others };
      d.index = nextIndex;
      setDragIndex(nextIndex);
      onReorderRef.current(from, nextIndex);
      return;
    }

    applyDragTransform();
  }, [applyDragTransform]);

  useLayoutEffect(() => {
    const flip = pendingFlipRef.current;
    if (!flip) return;
    pendingFlipRef.current = null;

    const { draggedEl, oldVisualTop, others } = flip;
    const d = dragRef.current;

    if (draggedEl) {
      draggedEl.style.transition = 'none';
      draggedEl.style.transform = '';
      const newNaturalTop = draggedEl.getBoundingClientRect().top;
      const dy = oldVisualTop - newNaturalTop;
      if (d) {
        d.rowEl = draggedEl;
        d.startY = d.currentY - dy;
      }
      applyActiveDragStyle(draggedEl, d ? d.currentY - d.startY : dy);
    }

    if (!prefersReducedMotion()) {
      for (const { el, oldTop } of others) {
        animateFlipRow(el, oldTop);
      }
    }
  }, [dragIndex]);

  const teardownActiveLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    cleanupScrollRef.current?.();
    cleanupScrollRef.current = null;
    cleanupWindowDragRef.current?.();
    cleanupWindowDragRef.current = null;
  }, []);

  const cancelLongPress = useCallback(() => {
    const lp = longPressRef.current;
    if (!lp) return;
    longPressRef.current = null;
    window.clearTimeout(lp.timer);
    lp.cleanup();
  }, []);

  const stopDrag = useCallback((pointerId?: number) => {
    const d = dragRef.current;
    if (!d) return;
    if (pointerId !== undefined && d.pointerId !== pointerId) return;
    const rowEl = rowRefs.current[d.index] ?? d.rowEl;
    dragRef.current = null;
    pendingFlipRef.current = null;
    teardownActiveLoops();
    clearRowDragStyles(rowEl);
    for (const el of rowRefs.current) {
      if (el && el !== rowEl) resetRowOrderStyle(el);
    }
    setDragIndex(null);
  }, [teardownActiveLoops]);

  useEffect(() => () => {
    cancelLongPress();
    stopDrag();
  }, [cancelLongPress, stopDrag]);

  const startActiveLoops = useCallback((scrollParent: HTMLElement | Window, pointerId: number) => {
    teardownActiveLoops();

    const onScroll = () => {
      const d = dragRef.current;
      if (!d) return;
      const currentScrollTop = getScrollTop(d.scrollParent);
      const delta = currentScrollTop - d.lastScrollTop;
      if (delta !== 0) {
        d.lastScrollTop = currentScrollTop;
        d.startY -= delta;
        evaluatePosition();
      }
    };

    if (scrollParent === window) {
      window.addEventListener('scroll', onScroll, { passive: true });
      cleanupScrollRef.current = () => window.removeEventListener('scroll', onScroll);
    } else {
      scrollParent.addEventListener('scroll', onScroll, { passive: true });
      cleanupScrollRef.current = () => scrollParent.removeEventListener('scroll', onScroll);
    }

    const onWindowMove = (event: PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== event.pointerId) return;
      if (event.cancelable) event.preventDefault();
      d.currentY = event.clientY;
      evaluatePosition();
    };
    const onWindowUp = (event: PointerEvent) => {
      if (event.pointerId === pointerId) stopDrag(event.pointerId);
    };
    const onTouchMove = (event: TouchEvent) => {
      if (dragRef.current && event.cancelable) event.preventDefault();
    };
    window.addEventListener('pointermove', onWindowMove, { passive: false });
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    cleanupWindowDragRef.current = () => {
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
      window.removeEventListener('touchmove', onTouchMove);
    };

    const tick = () => {
      const d = dragRef.current;
      if (!d) return;
      const { top, bottom } = getVisibleBounds(d.scrollParent);
      let speed = 0;

      if (d.currentY < top + EDGE_ZONE) {
        const ratio = Math.min(1, Math.max(0, (top + EDGE_ZONE - d.currentY) / EDGE_ZONE));
        speed = -(MIN_SCROLL_SPEED + ratio * (MAX_SCROLL_SPEED - MIN_SCROLL_SPEED));
      } else if (d.currentY > bottom - EDGE_ZONE) {
        const ratio = Math.min(1, Math.max(0, (d.currentY - (bottom - EDGE_ZONE)) / EDGE_ZONE));
        speed = MIN_SCROLL_SPEED + ratio * (MAX_SCROLL_SPEED - MIN_SCROLL_SPEED);
      }

      if (speed !== 0) {
        const prevScrollTop = getScrollTop(d.scrollParent);
        scrollTargetBy(d.scrollParent, speed);
        const nextScrollTop = getScrollTop(d.scrollParent);
        const delta = nextScrollTop - prevScrollTop;
        if (delta !== 0) {
          d.lastScrollTop = nextScrollTop;
          d.startY -= delta;
          evaluatePosition();
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [evaluatePosition, stopDrag, teardownActiveLoops]);

  const beginDrag = useCallback((pointerId: number, index: number, clientY: number, captureEl: HTMLElement | null) => {
    const rowEl = rowRefs.current[index] ?? captureEl;
    const scrollParent = findScrollParent(rowEl);
    dragRef.current = {
      pointerId,
      index,
      startY: clientY,
      currentY: clientY,
      scrollParent,
      lastScrollTop: getScrollTop(scrollParent),
      rowEl,
    };
    if (rowEl) applyActiveDragStyle(rowEl, 0, true);
    setDragIndex(index);
    startActiveLoops(scrollParent, pointerId);
    if (captureEl) {
      try { captureEl.setPointerCapture(pointerId); } catch { /* unavailable */ }
    }
  }, [startActiveLoops]);

  const getHandleProps = useCallback((index: number) => ({
    'data-reorder-handle': 'true',
    style: { touchAction: 'none' } as React.CSSProperties,
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0 || countRef.current < 2) return;
      cancelLongPress();
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
      beginDrag(event.pointerId, index, event.clientY, event.currentTarget);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (countRef.current < 2) return;
      const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
      if (!delta) return;
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= countRef.current) return;
      event.preventDefault();
      onReorderRef.current(index, nextIndex);
      window.requestAnimationFrame(() => {
        rowRefs.current[nextIndex]?.querySelector<HTMLElement>('[data-reorder-handle="true"]')?.focus();
      });
    },
  }), [beginDrag, cancelLongPress]);

  const getRowDragProps = useCallback((index: number) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0 || countRef.current < 2 || dragRef.current) return;
      const target = event.target as Element | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) return;

      cancelLongPress();
      const rowEl = event.currentTarget;
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;

      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const lp = longPressRef.current;
        if (!lp) return;
        lp.currentY = moveEvent.clientY;
        if (Math.hypot(moveEvent.clientX - lp.startX, moveEvent.clientY - lp.startY) > LONG_PRESS_MOVE_LIMIT) {
          cancelLongPress();
        }
      };
      const onEnd = (endEvent: PointerEvent) => {
        if (endEvent.pointerId === pointerId) cancelLongPress();
      };

      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('pointercancel', onEnd);

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onEnd);
        window.removeEventListener('pointercancel', onEnd);
      };

      const timer = window.setTimeout(() => {
        const lp = longPressRef.current;
        if (!lp || lp.pointerId !== pointerId) return;
        longPressRef.current = null;
        lp.cleanup();
        haptic('medium');
        beginDrag(pointerId, index, lp.currentY, lp.rowEl);
      }, LONG_PRESS_MS);

      longPressRef.current = {
        pointerId,
        index,
        startX,
        startY,
        currentY: startY,
        rowEl,
        timer,
        cleanup,
      };
    },
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
      if (dragRef.current || longPressRef.current) event.preventDefault();
    },
  }), [beginDrag, cancelLongPress]);

  return { dragIndex, getHandleProps, getRowDragProps, registerRow };
}
