import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface DragState {
  pointerId: number;
  index: number;
  startY: number;
  currentY: number;
  scrollParent: HTMLElement | Window;
  lastScrollTop: number;
}

const EDGE_ZONE = 64;
const MIN_SCROLL_SPEED = 2;
const MAX_SCROLL_SPEED = 7;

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

/**
 * Touch-friendly Pointer Events drag-and-drop reordering for vertical lists.
 * Attach `getHandleProps(index)` strictly to the grip handle (`touch-action: none`)
 * so normal list scrolling on the rest of the row is never blocked.
 * Supports multi-step swapping, slow edge auto-scroll, and two-finger scrolling.
 */
export function usePointerReorder(count: number, onReorder: (from: number, to: number) => void) {
  const rowRefs = useRef<Array<HTMLElement | null>>([]);
  const dragRef = useRef<DragState | null>(null);
  const countRef = useRef(count);
  const onReorderRef = useRef(onReorder);
  const rafRef = useRef<number | null>(null);
  const cleanupScrollRef = useRef<(() => void) | null>(null);

  useEffect(() => { countRef.current = count; }, [count]);
  useEffect(() => { onReorderRef.current = onReorder; }, [onReorder]);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const registerRow = useCallback((index: number) => (el: HTMLElement | null) => {
    rowRefs.current[index] = el;
  }, []);

  const evaluatePosition = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    const n = countRef.current;
    const y = d.currentY;
    let nextIndex = d.index;

    // Scan upward from 0..d.index-1 for the furthest slot whose midpoint we crossed.
    for (let i = 0; i < d.index; i += 1) {
      const el = rowRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y < rect.top + rect.height / 2) {
        nextIndex = i;
        break;
      }
    }

    // If not moving up, scan downward from n-1..d.index+1 for the furthest slot whose midpoint we crossed.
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
      const currentEl = rowRefs.current[d.index];
      const targetEl = rowRefs.current[nextIndex];
      let shift = 0;
      if (currentEl && targetEl) {
        const currentRect = currentEl.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        shift = nextIndex < d.index
          ? targetRect.top - currentRect.top
          : (targetRect.bottom - currentRect.height) - currentRect.top;
      }
      const from = d.index;
      d.index = nextIndex;
      d.startY += shift;
      setDragIndex(nextIndex);
      onReorderRef.current(from, nextIndex);
    }

    setDragOffsetY(d.currentY - d.startY);
  }, []);

  const teardownActiveLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    cleanupScrollRef.current?.();
    cleanupScrollRef.current = null;
  }, []);

  const stopDrag = useCallback((pointerId: number) => {
    if (dragRef.current?.pointerId !== pointerId) return;
    dragRef.current = null;
    teardownActiveLoops();
    setDragIndex(null);
    setDragOffsetY(0);
  }, [teardownActiveLoops]);

  useEffect(() => () => {
    dragRef.current = null;
    teardownActiveLoops();
  }, [teardownActiveLoops]);

  const startActiveLoops = useCallback((scrollParent: HTMLElement | Window) => {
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
  }, [evaluatePosition, teardownActiveLoops]);

  const getHandleProps = useCallback((index: number) => ({
    style: { touchAction: 'none' } as React.CSSProperties,
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0 || count < 2) return;
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
      const scrollParent = findScrollParent(rowRefs.current[index] ?? event.currentTarget);
      dragRef.current = {
        pointerId: event.pointerId,
        index,
        startY: event.clientY,
        currentY: event.clientY,
        scrollParent,
        lastScrollTop: getScrollTop(scrollParent),
      };
      setDragIndex(index);
      setDragOffsetY(0);
      startActiveLoops(scrollParent);
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* unavailable */ }
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== event.pointerId) return;
      if (event.cancelable) event.preventDefault();
      d.currentY = event.clientY;
      evaluatePosition();
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => stopDrag(event.pointerId),
    onPointerCancel: (event: React.PointerEvent<HTMLElement>) => stopDrag(event.pointerId),
    onLostPointerCapture: (event: React.PointerEvent<HTMLElement>) => stopDrag(event.pointerId),
  }), [count, evaluatePosition, startActiveLoops, stopDrag]);

  return { dragIndex, dragOffsetY, getHandleProps, registerRow };
}
