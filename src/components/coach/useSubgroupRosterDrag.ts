import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GroupRosterBucket } from '../../utils/coachGroups';
import { haptic } from '../../utils/haptics';

export interface RosterDropTarget {
  bucketId: string;
  index: number;
}

interface ActiveDrag {
  pointerId: number;
  athleteId: string;
  fromBucketId: string;
  fromIndex: number;
  startY: number;
  currentY: number;
  scrollParent: HTMLElement | Window;
  lastScrollTop: number;
  rowEl: HTMLElement | null;
  target: RosterDropTarget;
}

interface LongPressState {
  pointerId: number;
  athleteId: string;
  fromBucketId: string;
  fromIndex: number;
  startX: number;
  startY: number;
  currentY: number;
  rowEl: HTMLElement;
  timer: number;
  cleanup: () => void;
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

function applyRowDragStyle(el: HTMLElement, dy: number, lockTouchAction = false): void {
  if (lockTouchAction) el.style.touchAction = 'none';
  el.style.transition = 'none';
  el.style.willChange = 'transform';
  el.style.zIndex = '20';
  el.style.position = 'relative';
  el.style.transform = `translate3d(0, ${dy}px, 0)`;
}

function clearRowDragStyle(el: HTMLElement | null): void {
  if (!el) return;
  el.style.transform = '';
  el.style.willChange = '';
  el.style.zIndex = '';
  el.style.position = '';
  el.style.transition = '';
  el.style.touchAction = '';
}

/**
 * Cross-subgroup Pointer Events drag-and-drop for group roster sections.
 * Keeps the dragged row glued to the pointer with zero re-renders per pixel,
 * highlights the hovered target subgroup + insertion slot, and commits one
 * atomic move on pointerup (cancels cleanly on pointercancel).
 */
export function useSubgroupRosterDrag(
  buckets: GroupRosterBucket[],
  enabled: boolean,
  onMove: (athleteId: string, targetBucketId: string, targetIndex: number) => void,
) {
  const bucketRefs = useRef<Map<string, HTMLElement>>(new Map());
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map());
  const bucketsRef = useRef(buckets);
  const enabledRef = useRef(enabled);
  const onMoveRef = useRef(onMove);
  const dragRef = useRef<ActiveDrag | null>(null);
  const longPressRef = useRef<LongPressState | null>(null);
  const rafRef = useRef<number | null>(null);
  const cleanupScrollRef = useRef<(() => void) | null>(null);
  const cleanupWindowRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    bucketsRef.current = buckets;
  }, [buckets]);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);
  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  const [draggingAthleteId, setDraggingAthleteId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<RosterDropTarget | null>(null);

  const registerBucket = useCallback(
    (bucketId: string) => (el: HTMLElement | null) => {
      if (el) bucketRefs.current.set(bucketId, el);
      else bucketRefs.current.delete(bucketId);
    },
    [],
  );

  const registerRow = useCallback(
    (athleteId: string) => (el: HTMLElement | null) => {
      if (el) rowRefs.current.set(athleteId, el);
      else rowRefs.current.delete(athleteId);
    },
    [],
  );

  const resolveDropTarget = useCallback((clientY: number, athleteId: string): RosterDropTarget | null => {
    const measured: Array<{ bucket: GroupRosterBucket; rect: DOMRect }> = [];
    for (const bucket of bucketsRef.current) {
      const el = bucketRefs.current.get(bucket.id);
      if (el) measured.push({ bucket, rect: el.getBoundingClientRect() });
    }
    if (measured.length === 0) return null;

    let chosen = measured[0];
    if (clientY <= measured[0].rect.top) {
      chosen = measured[0];
    } else if (clientY >= measured[measured.length - 1].rect.bottom) {
      chosen = measured[measured.length - 1];
    } else {
      let found = false;
      for (const entry of measured) {
        if (clientY >= entry.rect.top && clientY <= entry.rect.bottom) {
          chosen = entry;
          found = true;
          break;
        }
      }
      if (!found) {
        let bestDist = Number.POSITIVE_INFINITY;
        for (const entry of measured) {
          const dist = Math.min(Math.abs(clientY - entry.rect.top), Math.abs(clientY - entry.rect.bottom));
          if (dist < bestDist) {
            bestDist = dist;
            chosen = entry;
          }
        }
      }
    }

    const others = chosen.bucket.athletes.filter((a) => a.id !== athleteId);
    let insertIndex = 0;
    for (const ath of others) {
      const rowEl = rowRefs.current.get(ath.id);
      if (!rowEl) {
        insertIndex += 1;
        continue;
      }
      const r = rowEl.getBoundingClientRect();
      if (clientY > r.top + r.height / 2) {
        insertIndex += 1;
      } else {
        break;
      }
    }

    return { bucketId: chosen.bucket.id, index: insertIndex };
  }, []);

  const updateDragVisuals = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    const rowEl = rowRefs.current.get(d.athleteId) ?? d.rowEl;
    if (rowEl) {
      d.rowEl = rowEl;
      applyRowDragStyle(rowEl, d.currentY - d.startY);
    }
    const next = resolveDropTarget(d.currentY, d.athleteId);
    if (next && (next.bucketId !== d.target.bucketId || next.index !== d.target.index)) {
      d.target = next;
      setDropTarget(next);
    }
  }, [resolveDropTarget]);

  const teardownLoops = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    cleanupScrollRef.current?.();
    cleanupScrollRef.current = null;
    cleanupWindowRef.current?.();
    cleanupWindowRef.current = null;
  }, []);

  const cancelLongPress = useCallback(() => {
    const lp = longPressRef.current;
    if (!lp) return;
    longPressRef.current = null;
    window.clearTimeout(lp.timer);
    lp.cleanup();
  }, []);

  const finishDrag = useCallback(
    (pointerId: number | undefined, commit: boolean) => {
      const d = dragRef.current;
      if (!d) return;
      if (pointerId !== undefined && d.pointerId !== pointerId) return;
      dragRef.current = null;
      teardownLoops();
      clearRowDragStyle(rowRefs.current.get(d.athleteId) ?? d.rowEl);
      setDraggingAthleteId(null);
      setDropTarget(null);
      if (commit && (d.target.bucketId !== d.fromBucketId || d.target.index !== d.fromIndex)) {
        onMoveRef.current(d.athleteId, d.target.bucketId, d.target.index);
      }
    },
    [teardownLoops],
  );

  useEffect(
    () => () => {
      cancelLongPress();
      finishDrag(undefined, false);
    },
    [cancelLongPress, finishDrag],
  );

  const startActiveLoops = useCallback(
    (scrollParent: HTMLElement | Window, pointerId: number) => {
      teardownLoops();

      const onScroll = () => {
        const d = dragRef.current;
        if (!d) return;
        const nextScrollTop = getScrollTop(d.scrollParent);
        const delta = nextScrollTop - d.lastScrollTop;
        if (delta !== 0) {
          d.lastScrollTop = nextScrollTop;
          d.startY -= delta;
          updateDragVisuals();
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
        updateDragVisuals();
      };
      const onWindowUp = (event: PointerEvent) => {
        if (event.pointerId === pointerId) finishDrag(event.pointerId, true);
      };
      const onWindowCancel = (event: PointerEvent) => {
        if (event.pointerId === pointerId) finishDrag(event.pointerId, false);
      };
      const onTouchMove = (event: TouchEvent) => {
        if (dragRef.current && event.cancelable) event.preventDefault();
      };

      window.addEventListener('pointermove', onWindowMove, { passive: false });
      window.addEventListener('pointerup', onWindowUp);
      window.addEventListener('pointercancel', onWindowCancel);
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      cleanupWindowRef.current = () => {
        window.removeEventListener('pointermove', onWindowMove);
        window.removeEventListener('pointerup', onWindowUp);
        window.removeEventListener('pointercancel', onWindowCancel);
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
            updateDragVisuals();
          }
        }
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    },
    [finishDrag, teardownLoops, updateDragVisuals],
  );

  const beginDrag = useCallback(
    (
      pointerId: number,
      athleteId: string,
      fromBucketId: string,
      fromIndex: number,
      clientY: number,
      captureEl: HTMLElement | null,
    ) => {
      const rowEl = rowRefs.current.get(athleteId) ?? captureEl;
      const scrollParent = findScrollParent(rowEl);
      const initialTarget = { bucketId: fromBucketId, index: fromIndex };
      dragRef.current = {
        pointerId,
        athleteId,
        fromBucketId,
        fromIndex,
        startY: clientY,
        currentY: clientY,
        scrollParent,
        lastScrollTop: getScrollTop(scrollParent),
        rowEl,
        target: initialTarget,
      };
      if (rowEl) applyRowDragStyle(rowEl, 0, true);
      setDraggingAthleteId(athleteId);
      setDropTarget(initialTarget);
      startActiveLoops(scrollParent, pointerId);
      if (captureEl) {
        try {
          captureEl.setPointerCapture(pointerId);
        } catch {
          /* unavailable */
        }
      }
    },
    [startActiveLoops],
  );

  const getHandleProps = useCallback(
    (athleteId: string, bucketId: string, rowIndex: number) => ({
      'data-reorder-handle': 'true',
      style: { touchAction: 'none' } as React.CSSProperties,
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        if (!enabledRef.current || !event.isPrimary || event.button !== 0) return;
        cancelLongPress();
        event.stopPropagation();
        if (event.cancelable) event.preventDefault();
        beginDrag(event.pointerId, athleteId, bucketId, rowIndex, event.clientY, event.currentTarget);
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        if (!enabledRef.current) return;
        const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
        if (!delta) return;
        const list = bucketsRef.current;
        const bucketIdx = list.findIndex((b) => b.id === bucketId);
        if (bucketIdx === -1) return;
        const bucket = list[bucketIdx];

        let targetBucketId = bucketId;
        let targetIndex = rowIndex + delta;

        if (delta < 0 && rowIndex === 0) {
          if (bucketIdx === 0) return;
          const prevBucket = list[bucketIdx - 1];
          targetBucketId = prevBucket.id;
          targetIndex = prevBucket.athletes.length;
        } else if (delta > 0 && rowIndex === bucket.athletes.length - 1) {
          if (bucketIdx >= list.length - 1) return;
          const nextBucket = list[bucketIdx + 1];
          targetBucketId = nextBucket.id;
          targetIndex = 0;
        }

        event.preventDefault();
        onMoveRef.current(athleteId, targetBucketId, targetIndex);
        window.requestAnimationFrame(() => {
          rowRefs.current
            .get(athleteId)
            ?.querySelector<HTMLElement>('[data-reorder-handle="true"]')
            ?.focus();
        });
      },
    }),
    [beginDrag, cancelLongPress],
  );

  const getRowDragProps = useCallback(
    (athleteId: string, bucketId: string, rowIndex: number) => ({
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
        if (!enabledRef.current || !event.isPrimary || event.button !== 0 || dragRef.current) return;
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
          if (
            Math.hypot(moveEvent.clientX - lp.startX, moveEvent.clientY - lp.startY) >
            LONG_PRESS_MOVE_LIMIT
          ) {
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
          beginDrag(pointerId, athleteId, bucketId, rowIndex, lp.currentY, lp.rowEl);
        }, LONG_PRESS_MS);

        longPressRef.current = {
          pointerId,
          athleteId,
          fromBucketId: bucketId,
          fromIndex: rowIndex,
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
    }),
    [beginDrag, cancelLongPress],
  );

  return {
    draggingAthleteId,
    dropTarget,
    registerBucket,
    registerRow,
    getHandleProps,
    getRowDragProps,
  };
}
