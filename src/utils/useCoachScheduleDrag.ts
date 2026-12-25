import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic } from './haptics';
import { prefersReducedMotion } from './spring';

export interface ScheduleDragSource {
  groupId: string;
  sessionId: string;
  blockId: string;
  index: number;
}

export interface ScheduleDropTarget {
  groupId: string;
  sessionId?: string;
  index: number;
}

export interface UseCoachScheduleDragResult {
  dragging: ScheduleDragSource | null;
  dropTarget: ScheduleDropTarget | null;
  getHandleProps: (source: ScheduleDragSource) => {
    style: React.CSSProperties;
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  };
  /** Press-and-hold (~260ms) drag initiator for whole block tiles; suppresses click if drag activated. */
  getTileDragProps?: (source: ScheduleDragSource) => {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => void;
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => void;
  };
  registerGroupDropZone: (groupId: string, sessionId?: string) => (el: HTMLElement | null) => void;
  registerBlockEl: (groupId: string, blockId: string) => (el: HTMLElement | null) => void;
}

interface GroupZoneEntry {
  el: HTMLElement;
  sessionId?: string;
}

interface CachedZoneRect {
  groupId: string;
  sessionId?: string;
  rect: DOMRect;
}

interface CachedBlockEntry {
  blockId: string;
  el: HTMLElement;
  naturalTop: number;
  height: number;
}

interface ActiveDragState {
  pointerId: number;
  source: ScheduleDragSource;
  sourceEl: HTMLElement | null;
  ghost: HTMLElement | null;
  draggedHeight: number;
  offsetX: number;
  offsetY: number;
  clientX: number;
  clientY: number;
  dirtyMove: boolean;
  scrollContainerH: HTMLElement | null;
  scrollContainerV: HTMLElement | null;
  cachedZones: CachedZoneRect[];
  cachedBlocksByGroup: Map<string, CachedBlockEntry[]>;
  scrollVRect: DOMRect | null;
  scrollHRect: DOMRect | null;
  rafId: number | null;
  cleanupListeners: () => void;
}

interface LongPressState {
  pointerId: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  tileEl: HTMLElement;
  timer: number;
  cleanup: () => void;
}

const EDGE_ZONE = 64;
const MIN_SCROLL_SPEED = 2;
const MAX_SCROLL_SPEED = 7;
const GUTTER_PADDING = 12;
const LONG_PRESS_MS = 260;
const LONG_PRESS_MOVE_LIMIT = 6;
const TILE_NO_DRAG_SELECTOR = '[data-no-drag], [data-drag-handle]';
const SIBLING_SHIFT_TRANSITION = 'transform 180ms var(--ease-soft)';

function findScrollContainers(startEl: HTMLElement | null): {
  horizontal: HTMLElement | null;
  vertical: HTMLElement | null;
} {
  let horizontal: HTMLElement | null = null;
  let vertical: HTMLElement | null = null;
  let cur = startEl?.parentElement ?? null;

  while (cur && cur !== document.documentElement && cur !== document.body) {
    const style = getComputedStyle(cur);
    if (!horizontal && /(auto|scroll)/.test(style.overflowX) && cur.scrollWidth > cur.clientWidth) {
      horizontal = cur;
    }
    if (!vertical && /(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight) {
      vertical = cur;
    }
    if (horizontal && vertical) break;
    cur = cur.parentElement;
  }

  return { horizontal, vertical };
}

function getWindowVerticalBounds(): { top: number; bottom: number } {
  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  const navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
  return { top: Math.max(0, navBottom), bottom: window.innerHeight };
}

function computeEdgeSpeed(pos: number, min: number, max: number): number {
  if (pos < min + EDGE_ZONE) {
    const ratio = Math.min(1, Math.max(0, (min + EDGE_ZONE - pos) / EDGE_ZONE));
    return -(MIN_SCROLL_SPEED + ratio * (MAX_SCROLL_SPEED - MIN_SCROLL_SPEED));
  }
  if (pos > max - EDGE_ZONE) {
    const ratio = Math.min(1, Math.max(0, (pos - (max - EDGE_ZONE)) / EDGE_ZONE));
    return MIN_SCROLL_SPEED + ratio * (MAX_SCROLL_SPEED - MIN_SCROLL_SPEED);
  }
  return 0;
}

function createDragGhost(sourceEl: HTMLElement): HTMLElement {
  const rect = sourceEl.getBoundingClientRect();
  const ghost = sourceEl.cloneNode(true) as HTMLElement;
  ghost.classList.remove('relative', 'h-full');
  ghost.classList.add('kh-schedule-drag-ghost');
  ghost.removeAttribute('id');
  ghost.removeAttribute('data-schedule-block');
  ghost.setAttribute('aria-hidden', 'true');
  const tone =
    sourceEl.getAttribute('data-tone') ??
    sourceEl.querySelector('[data-tone]')?.getAttribute('data-tone');
  if (tone) {
    ghost.setAttribute('data-tone', tone);
  }
  const tileSize =
    sourceEl.getAttribute('data-size') ??
    sourceEl.querySelector('[data-size]')?.getAttribute('data-size');
  if (tileSize) {
    ghost.setAttribute('data-size', tileSize);
  }
  ghost.style.position = 'fixed';
  ghost.style.transition = 'none';
  ghost.style.width = `${rect.width}px`;
  ghost.style.height = `${rect.height}px`;
  ghost.style.margin = '0';
  ghost.style.left = '0';
  ghost.style.top = '0';
  ghost.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1.02)`;
  document.body.appendChild(ghost);
  return ghost;
}

function clearBlockShifts(
  blockEls: Map<string, Map<string, HTMLElement>>,
  appliedShifts: Map<HTMLElement, number>,
): void {
  for (const groupMap of blockEls.values()) {
    for (const el of groupMap.values()) {
      el.style.transform = '';
      el.style.transition = '';
    }
  }
  for (const el of appliedShifts.keys()) {
    el.style.transform = '';
    el.style.transition = '';
  }
  appliedShifts.clear();
}

function syncBlockShifts(
  appliedShifts: Map<HTMLElement, number>,
  nextShifts: Map<HTMLElement, number>,
  transitionValue: string,
): void {
  for (const [el, prevShift] of appliedShifts) {
    if (!nextShifts.has(el) && prevShift !== 0) {
      el.style.transition = transitionValue;
      el.style.transform = '';
      appliedShifts.delete(el);
    }
  }
  for (const [el, shift] of nextShifts) {
    if (appliedShifts.get(el) !== shift) {
      el.style.transition = transitionValue;
      el.style.transform = `translate3d(0, ${shift}px, 0)`;
      appliedShifts.set(el, shift);
    }
  }
}

function matchCachedGroupZone(
  zones: readonly CachedZoneRect[],
  clientX: number,
  clientY: number,
): { groupId: string; sessionId?: string } | null {
  for (const entry of zones) {
    const rect = entry.rect;
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return { groupId: entry.groupId, sessionId: entry.sessionId };
    }
  }

  let bestMatch: { groupId: string; sessionId?: string } | null = null;
  let bestDist = Infinity;

  for (const entry of zones) {
    const rect = entry.rect;
    if (
      clientX >= rect.left - GUTTER_PADDING &&
      clientX <= rect.right + GUTTER_PADDING &&
      clientY >= rect.top - GUTTER_PADDING &&
      clientY <= rect.bottom + GUTTER_PADDING
    ) {
      const dx = clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
      const dy = clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
      const dist = dx + dy;
      if (dist < bestDist) {
        bestDist = dist;
        bestMatch = { groupId: entry.groupId, sessionId: entry.sessionId };
      }
    }
  }

  return bestMatch;
}

/**
 * Touch- and mouse-friendly drag-and-drop for Coach Schedule blocks.
 * - `getHandleProps(source)` on the grip handle starts drag immediately.
 * - `getTileDragProps(source)` on the block tile starts drag after a ~260ms press-and-hold.
 * - Zero per-pixel React re-renders: moves a fixed cloned ghost via `translate3d`
 *   and smoothly shifts sibling blocks in real time (`transform 180ms var(--ease-soft)`).
 */
export function useCoachScheduleDrag(
  onDrop: (source: ScheduleDragSource, target: ScheduleDropTarget) => void,
): UseCoachScheduleDragResult {
  const groupZonesRef = useRef<Map<string, GroupZoneEntry>>(new Map());
  const zoneSessionIdsRef = useRef<Map<string, string | undefined>>(new Map());
  const groupZoneCallbacksRef = useRef<Map<string, (el: HTMLElement | null) => void>>(new Map());
  const blockElsRef = useRef<Map<string, Map<string, HTMLElement>>>(new Map());
  const blockElCallbacksRef = useRef<Map<string, (el: HTMLElement | null) => void>>(new Map());
  const appliedShiftsRef = useRef<Map<HTMLElement, number>>(new Map());
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const longPressRef = useRef<LongPressState | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const lastDropTargetRef = useRef<ScheduleDropTarget | null>(null);
  const onDropRef = useRef(onDrop);

  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  const [dragging, setDragging] = useState<ScheduleDragSource | null>(null);
  const [dropTarget, setDropTarget] = useState<ScheduleDropTarget | null>(null);

  const registerGroupDropZone = useCallback((groupId: string, sessionId?: string) => {
    zoneSessionIdsRef.current.set(groupId, sessionId);
    const existingEntry = groupZonesRef.current.get(groupId);
    if (existingEntry) existingEntry.sessionId = sessionId;
    let cb = groupZoneCallbacksRef.current.get(groupId);
    if (!cb) {
      cb = (el: HTMLElement | null) => {
        if (!el) {
          groupZonesRef.current.delete(groupId);
        } else {
          groupZonesRef.current.set(groupId, { el, sessionId: zoneSessionIdsRef.current.get(groupId) });
        }
      };
      groupZoneCallbacksRef.current.set(groupId, cb);
    }
    return cb;
  }, []);

  const registerBlockEl = useCallback((groupId: string, blockId: string) => {
    const key = `${groupId}\0${blockId}`;
    let cb = blockElCallbacksRef.current.get(key);
    if (!cb) {
      cb = (el: HTMLElement | null) => {
        if (!el) {
          const groupMap = blockElsRef.current.get(groupId);
          if (groupMap) {
            const prevEl = groupMap.get(blockId);
            if (prevEl) appliedShiftsRef.current.delete(prevEl);
            groupMap.delete(blockId);
            if (groupMap.size === 0) {
              blockElsRef.current.delete(groupId);
            }
          }
          return;
        }
        let groupMap = blockElsRef.current.get(groupId);
        if (!groupMap) {
          groupMap = new Map();
          blockElsRef.current.set(groupId, groupMap);
        }
        groupMap.set(blockId, el);
      };
      blockElCallbacksRef.current.set(key, cb);
    }
    return cb;
  }, []);

  const measureDragGeometry = useCallback((drag: ActiveDragState) => {
    const zones: CachedZoneRect[] = [];
    for (const [groupId, entry] of groupZonesRef.current) {
      zones.push({ groupId, sessionId: entry.sessionId, rect: entry.el.getBoundingClientRect() });
    }
    drag.cachedZones = zones;

    const byGroup = new Map<string, CachedBlockEntry[]>();
    for (const [groupId, groupBlocks] of blockElsRef.current) {
      const items: CachedBlockEntry[] = [];
      for (const [blockId, el] of groupBlocks) {
        const rect = el.getBoundingClientRect();
        const appliedShift = appliedShiftsRef.current.get(el) ?? 0;
        items.push({
          blockId,
          el,
          naturalTop: rect.top - appliedShift,
          height: rect.height,
        });
      }
      items.sort((a, b) => a.naturalTop - b.naturalTop);
      byGroup.set(groupId, items);
    }
    drag.cachedBlocksByGroup = byGroup;
    drag.scrollVRect = drag.scrollContainerV ? drag.scrollContainerV.getBoundingClientRect() : null;
    drag.scrollHRect = drag.scrollContainerH ? drag.scrollContainerH.getBoundingClientRect() : null;
  }, []);

  const getOrderedGroupBlocks = useCallback((groupId: string) => {
    const drag = activeDragRef.current;
    if (drag) {
      return drag.cachedBlocksByGroup.get(groupId) ?? [];
    }
    const groupBlocks = blockElsRef.current.get(groupId);
    if (!groupBlocks) return [];
    const items: CachedBlockEntry[] = [];
    for (const [blockId, el] of groupBlocks) {
      const rect = el.getBoundingClientRect();
      const appliedShift = appliedShiftsRef.current.get(el) ?? 0;
      items.push({
        blockId,
        el,
        naturalTop: rect.top - appliedShift,
        height: rect.height,
      });
    }
    items.sort((a, b) => a.naturalTop - b.naturalTop);
    return items;
  }, []);

  const clearSiblingShifts = useCallback(() => {
    clearBlockShifts(blockElsRef.current, appliedShiftsRef.current);
  }, []);

  const applySiblingShifts = useCallback((
    source: ScheduleDragSource,
    draggedHeight: number,
    target: ScheduleDropTarget | null,
  ) => {
    const reduceMotion = prefersReducedMotion();
    const transitionValue = reduceMotion ? 'none' : SIBLING_SHIFT_TRANSITION;
    const nextShifts = new Map<HTMLElement, number>();

    if (target) {
      if (target.groupId === source.groupId) {
        const ordered = getOrderedGroupBlocks(source.groupId);
        for (let i = 0; i < ordered.length; i += 1) {
          const item = ordered[i];
          if (!item || item.blockId === source.blockId) continue;
          if (target.index < source.index && i >= target.index && i < source.index) {
            nextShifts.set(item.el, draggedHeight);
          } else if (target.index > source.index + 1 && i > source.index && i < target.index) {
            nextShifts.set(item.el, -draggedHeight);
          }
        }
      } else {
        const sourceOrdered = getOrderedGroupBlocks(source.groupId);
        for (let i = 0; i < sourceOrdered.length; i += 1) {
          const item = sourceOrdered[i];
          if (!item || item.blockId === source.blockId) continue;
          if (i > source.index) {
            nextShifts.set(item.el, -draggedHeight);
          }
        }
        const targetOrdered = getOrderedGroupBlocks(target.groupId);
        for (let i = 0; i < targetOrdered.length; i += 1) {
          const item = targetOrdered[i];
          if (!item) continue;
          if (i >= target.index) {
            nextShifts.set(item.el, draggedHeight);
          }
        }
      }
    }

    syncBlockShifts(appliedShiftsRef.current, nextShifts, transitionValue);
  }, [getOrderedGroupBlocks]);

  const evaluateDropTarget = useCallback((clientX: number, clientY: number) => {
    const activeDrag = activeDragRef.current;
    const zone = activeDrag
      ? matchCachedGroupZone(activeDrag.cachedZones, clientX, clientY)
      : null;
    let nextTarget: ScheduleDropTarget | null = null;

    if (zone) {
      const ordered = getOrderedGroupBlocks(zone.groupId);
      let index = 0;
      for (const item of ordered) {
        if (item.naturalTop + item.height / 2 < clientY) {
          index += 1;
        }
      }

      nextTarget = {
        groupId: zone.groupId,
        sessionId: zone.sessionId,
        index,
      };
    }

    const prev = lastDropTargetRef.current;
    if (
      prev?.groupId !== nextTarget?.groupId ||
      prev?.sessionId !== nextTarget?.sessionId ||
      prev?.index !== nextTarget?.index
    ) {
      lastDropTargetRef.current = nextTarget;
      const drag = activeDragRef.current;
      if (drag) {
        applySiblingShifts(drag.source, drag.draggedHeight, nextTarget);
      }
      setDropTarget(nextTarget);
    }
  }, [applySiblingShifts, getOrderedGroupBlocks]);

  const cancelLongPress = useCallback(() => {
    const lp = longPressRef.current;
    if (!lp) return;
    longPressRef.current = null;
    window.clearTimeout(lp.timer);
    lp.cleanup();
  }, []);

  const teardownDrag = useCallback(() => {
    const drag = activeDragRef.current;
    if (!drag) return null;

    activeDragRef.current = null;
    document.documentElement.classList.remove('kh-schedule-dragging');
    if (drag.rafId !== null) {
      window.cancelAnimationFrame(drag.rafId);
    }
    drag.cleanupListeners();
    if (drag.ghost && drag.ghost.parentNode) {
      drag.ghost.parentNode.removeChild(drag.ghost);
    }
    if (drag.sourceEl) {
      drag.sourceEl.style.opacity = '';
    }
    clearSiblingShifts();

    if (suppressClickRef.current) {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
      suppressTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
        suppressTimerRef.current = null;
      }, 300);
    }

    const finalTarget = lastDropTargetRef.current;
    lastDropTargetRef.current = null;
    setDragging(null);
    setDropTarget(null);
    return { source: drag.source, target: finalTarget };
  }, [clearSiblingShifts]);

  const cancelDrag = useCallback(() => {
    teardownDrag();
  }, [teardownDrag]);

  const commitDrag = useCallback(() => {
    const pending = activeDragRef.current;
    if (pending?.dirtyMove) {
      pending.dirtyMove = false;
      evaluateDropTarget(pending.clientX, pending.clientY);
    }
    const result = teardownDrag();
    if (!result || !result.target) return;

    const { source, target } = result;
    let toIndex = target.index;
    if (target.groupId === source.groupId && target.index > source.index) {
      toIndex = target.index - 1;
    }

    if (target.groupId === source.groupId && toIndex === source.index) {
      return;
    }

    onDropRef.current(source, {
      groupId: target.groupId,
      sessionId: target.sessionId,
      index: toIndex,
    });
  }, [evaluateDropTarget, teardownDrag]);

  useEffect(() => () => {
    cancelLongPress();
    cancelDrag();
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
  }, [cancelDrag, cancelLongPress]);

  const startDrag = useCallback((
    pointerId: number,
    source: ScheduleDragSource,
    clientX: number,
    clientY: number,
    fallbackEl: HTMLElement | null,
  ) => {
    if (activeDragRef.current) return;

    const sourceEl = blockElsRef.current.get(source.groupId)?.get(source.blockId) ?? null;
    let ghost: HTMLElement | null = null;
    let offsetX = 0;
    let offsetY = 0;
    let draggedHeight = 56;

    if (sourceEl) {
      const rect = sourceEl.getBoundingClientRect();
      offsetX = clientX - rect.left;
      offsetY = clientY - rect.top;
      draggedHeight = rect.height + 6;
      ghost = createDragGhost(sourceEl);
      sourceEl.style.opacity = '0.2';
    }

    const { horizontal, vertical } = findScrollContainers(sourceEl ?? fallbackEl);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || drag.pointerId !== moveEvent.pointerId) return;
      if (moveEvent.cancelable) moveEvent.preventDefault();
      drag.clientX = moveEvent.clientX;
      drag.clientY = moveEvent.clientY;
      drag.dirtyMove = true;
    };

    const onPointerUp = (upEvent: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || drag.pointerId !== upEvent.pointerId) return;
      commitDrag();
    };

    const onPointerCancel = (cancelEvent: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || drag.pointerId !== cancelEvent.pointerId) return;
      cancelDrag();
    };

    const onTouchMove = (touchEvent: TouchEvent) => {
      if (activeDragRef.current && touchEvent.cancelable) {
        touchEvent.preventDefault();
      }
    };

    const onBlur = () => {
      cancelDrag();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('blur', onBlur);

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('blur', onBlur);
    };

    const dragState: ActiveDragState = {
      pointerId,
      source,
      sourceEl,
      ghost,
      draggedHeight,
      offsetX,
      offsetY,
      clientX,
      clientY,
      dirtyMove: false,
      scrollContainerH: horizontal,
      scrollContainerV: vertical,
      cachedZones: [],
      cachedBlocksByGroup: new Map(),
      scrollVRect: null,
      scrollHRect: null,
      rafId: null,
      cleanupListeners,
    };

    measureDragGeometry(dragState);
    activeDragRef.current = dragState;
    document.documentElement.classList.add('kh-schedule-dragging');
    setDragging(source);
    evaluateDropTarget(clientX, clientY);

    const tick = () => {
      const drag = activeDragRef.current;
      if (!drag) return;

      let scrolled = false;

      const winBounds = getWindowVerticalBounds();
      const winSpeedY = computeEdgeSpeed(drag.clientY, winBounds.top, winBounds.bottom);
      if (winSpeedY !== 0) {
        const prevY = window.scrollY;
        window.scrollBy(0, winSpeedY);
        if (window.scrollY !== prevY) scrolled = true;
      }

      if (drag.scrollContainerV && drag.scrollVRect) {
        const speedV = computeEdgeSpeed(drag.clientY, drag.scrollVRect.top, drag.scrollVRect.bottom);
        if (speedV !== 0) {
          const prevTop = drag.scrollContainerV.scrollTop;
          drag.scrollContainerV.scrollTop += speedV;
          if (drag.scrollContainerV.scrollTop !== prevTop) scrolled = true;
        }
      }

      if (drag.scrollContainerH && drag.scrollHRect) {
        const speedH = computeEdgeSpeed(drag.clientX, drag.scrollHRect.left, drag.scrollHRect.right);
        if (speedH !== 0) {
          const prevLeft = drag.scrollContainerH.scrollLeft;
          drag.scrollContainerH.scrollLeft += speedH;
          if (drag.scrollContainerH.scrollLeft !== prevLeft) scrolled = true;
        }
      }

      if (scrolled) {
        measureDragGeometry(drag);
      }

      if (drag.dirtyMove || scrolled) {
        drag.dirtyMove = false;
        if (drag.ghost) {
          drag.ghost.style.transform = `translate3d(${drag.clientX - drag.offsetX}px, ${drag.clientY - drag.offsetY}px, 0) scale(1.02)`;
        }
        evaluateDropTarget(drag.clientX, drag.clientY);
      }

      drag.rafId = window.requestAnimationFrame(tick);
    };

    dragState.rafId = window.requestAnimationFrame(tick);
  }, [cancelDrag, commitDrag, evaluateDropTarget, measureDragGeometry]);

  const getHandleProps = useCallback((source: ScheduleDragSource) => ({
    style: { touchAction: 'none' } as React.CSSProperties,
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0 || activeDragRef.current) return;
      cancelLongPress();
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
      startDrag(event.pointerId, source, event.clientX, event.clientY, event.currentTarget);
    },
  }), [cancelLongPress, startDrag]);

  const getTileDragProps = useCallback((source: ScheduleDragSource) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0 || activeDragRef.current) return;
      const target = event.target as Element | null;
      if (target?.closest(TILE_NO_DRAG_SELECTOR)) return;

      cancelLongPress();
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
      suppressClickRef.current = false;

      const tileEl = event.currentTarget;
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;

      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const lp = longPressRef.current;
        if (!lp) return;
        lp.currentX = moveEvent.clientX;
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
        suppressClickRef.current = true;
        startDrag(pointerId, source, lp.currentX, lp.currentY, lp.tileEl);
      }, LONG_PRESS_MS);

      longPressRef.current = {
        pointerId,
        startX,
        startY,
        currentX: startX,
        currentY: startY,
        tileEl,
        timer,
        cleanup,
      };
    },
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
      if (suppressClickRef.current && event.detail !== 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
      if (activeDragRef.current || longPressRef.current || suppressClickRef.current) {
        event.preventDefault();
      }
    },
  }), [cancelLongPress, startDrag]);

  return {
    dragging,
    dropTarget,
    getHandleProps,
    getTileDragProps,
    registerGroupDropZone,
    registerBlockEl,
  };
}
