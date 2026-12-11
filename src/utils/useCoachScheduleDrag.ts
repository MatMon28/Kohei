import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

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
  registerGroupDropZone: (groupId: string, sessionId?: string) => (el: HTMLElement | null) => void;
  registerBlockEl: (groupId: string, blockId: string) => (el: HTMLElement | null) => void;
}

interface GroupZoneEntry {
  el: HTMLElement;
  sessionId?: string;
}

interface ActiveDragState {
  pointerId: number;
  source: ScheduleDragSource;
  sourceEl: HTMLElement | null;
  ghost: HTMLElement | null;
  offsetX: number;
  offsetY: number;
  clientX: number;
  clientY: number;
  scrollContainerH: HTMLElement | null;
  scrollContainerV: HTMLElement | null;
  rafId: number | null;
  cleanupListeners: () => void;
}

const EDGE_ZONE = 64;
const MIN_SCROLL_SPEED = 2;
const MAX_SCROLL_SPEED = 7;
const GUTTER_PADDING = 12;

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
  ghost.classList.add('kh-schedule-drag-ghost');
  ghost.style.width = `${rect.width}px`;
  ghost.style.height = `${rect.height}px`;
  ghost.style.margin = '0';
  ghost.style.left = '0';
  ghost.style.top = '0';
  ghost.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
  document.body.appendChild(ghost);
  return ghost;
}

function matchGroupZone(
  zones: Map<string, GroupZoneEntry>,
  clientX: number,
  clientY: number,
): { groupId: string; sessionId?: string } | null {
  for (const [groupId, entry] of zones) {
    const rect = entry.el.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return { groupId, sessionId: entry.sessionId };
    }
  }

  let bestMatch: { groupId: string; sessionId?: string } | null = null;
  let bestDist = Infinity;

  for (const [groupId, entry] of zones) {
    const rect = entry.el.getBoundingClientRect();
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
        bestMatch = { groupId, sessionId: entry.sessionId };
      }
    }
  }

  return bestMatch;
}

/**
 * Touch- and mouse-friendly grip-handle drag-and-drop for Coach Schedule blocks.
 * Supports reordering within a group and moving blocks across groups with zero
 * per-pixel React re-renders (moves a fixed cloned ghost via `translate3d`).
 */
export function useCoachScheduleDrag(
  onDrop: (source: ScheduleDragSource, target: ScheduleDropTarget) => void,
): UseCoachScheduleDragResult {
  const groupZonesRef = useRef<Map<string, GroupZoneEntry>>(new Map());
  const blockElsRef = useRef<Map<string, Map<string, HTMLElement>>>(new Map());
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const lastDropTargetRef = useRef<ScheduleDropTarget | null>(null);
  const onDropRef = useRef(onDrop);

  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  const [dragging, setDragging] = useState<ScheduleDragSource | null>(null);
  const [dropTarget, setDropTarget] = useState<ScheduleDropTarget | null>(null);

  const registerGroupDropZone = useCallback((groupId: string, sessionId?: string) => {
    return (el: HTMLElement | null) => {
      if (!el) {
        groupZonesRef.current.delete(groupId);
      } else {
        groupZonesRef.current.set(groupId, { el, sessionId });
      }
    };
  }, []);

  const registerBlockEl = useCallback((groupId: string, blockId: string) => {
    return (el: HTMLElement | null) => {
      if (!el) {
        const groupMap = blockElsRef.current.get(groupId);
        if (groupMap) {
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
  }, []);

  const evaluateDropTarget = useCallback((clientX: number, clientY: number) => {
    const zone = matchGroupZone(groupZonesRef.current, clientX, clientY);
    let nextTarget: ScheduleDropTarget | null = null;

    if (zone) {
      const groupBlocks = blockElsRef.current.get(zone.groupId);
      const rects: DOMRect[] = [];
      if (groupBlocks) {
        for (const el of groupBlocks.values()) {
          rects.push(el.getBoundingClientRect());
        }
        rects.sort((a, b) => a.top - b.top);
      }

      let index = 0;
      for (const rect of rects) {
        if (rect.top + rect.height / 2 < clientY) {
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
      setDropTarget(nextTarget);
    }
  }, []);

  const teardownDrag = useCallback(() => {
    const drag = activeDragRef.current;
    if (!drag) return null;

    activeDragRef.current = null;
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

    const finalTarget = lastDropTargetRef.current;
    lastDropTargetRef.current = null;
    setDragging(null);
    setDropTarget(null);
    return { source: drag.source, target: finalTarget };
  }, []);

  const cancelDrag = useCallback(() => {
    teardownDrag();
  }, [teardownDrag]);

  const commitDrag = useCallback(() => {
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
  }, [teardownDrag]);

  useEffect(() => () => {
    cancelDrag();
  }, [cancelDrag]);

  const getHandleProps = useCallback((source: ScheduleDragSource) => ({
    style: { touchAction: 'none' } as React.CSSProperties,
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0 || activeDragRef.current) return;
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();

      const sourceEl = blockElsRef.current.get(source.groupId)?.get(source.blockId) ?? null;
      let ghost: HTMLElement | null = null;
      let offsetX = 0;
      let offsetY = 0;

      if (sourceEl) {
        const rect = sourceEl.getBoundingClientRect();
        offsetX = event.clientX - rect.left;
        offsetY = event.clientY - rect.top;
        ghost = createDragGhost(sourceEl);
        sourceEl.style.opacity = '0.35';
      }

      const { horizontal, vertical } = findScrollContainers(sourceEl ?? event.currentTarget);
      const pointerId = event.pointerId;

      const onPointerMove = (moveEvent: PointerEvent) => {
        const drag = activeDragRef.current;
        if (!drag || drag.pointerId !== moveEvent.pointerId) return;
        if (moveEvent.cancelable) moveEvent.preventDefault();
        drag.clientX = moveEvent.clientX;
        drag.clientY = moveEvent.clientY;
        if (drag.ghost) {
          drag.ghost.style.transform = `translate3d(${moveEvent.clientX - drag.offsetX}px, ${moveEvent.clientY - drag.offsetY}px, 0)`;
        }
        evaluateDropTarget(moveEvent.clientX, moveEvent.clientY);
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
        offsetX,
        offsetY,
        clientX: event.clientX,
        clientY: event.clientY,
        scrollContainerH: horizontal,
        scrollContainerV: vertical,
        rafId: null,
        cleanupListeners,
      };

      activeDragRef.current = dragState;
      setDragging(source);
      evaluateDropTarget(event.clientX, event.clientY);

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

        if (drag.scrollContainerV) {
          const rect = drag.scrollContainerV.getBoundingClientRect();
          const speedV = computeEdgeSpeed(drag.clientY, rect.top, rect.bottom);
          if (speedV !== 0) {
            const prevTop = drag.scrollContainerV.scrollTop;
            drag.scrollContainerV.scrollTop += speedV;
            if (drag.scrollContainerV.scrollTop !== prevTop) scrolled = true;
          }
        }

        if (drag.scrollContainerH) {
          const rect = drag.scrollContainerH.getBoundingClientRect();
          const speedH = computeEdgeSpeed(drag.clientX, rect.left, rect.right);
          if (speedH !== 0) {
            const prevLeft = drag.scrollContainerH.scrollLeft;
            drag.scrollContainerH.scrollLeft += speedH;
            if (drag.scrollContainerH.scrollLeft !== prevLeft) scrolled = true;
          }
        }

        if (scrolled) {
          evaluateDropTarget(drag.clientX, drag.clientY);
        }

        drag.rafId = window.requestAnimationFrame(tick);
      };

      dragState.rafId = window.requestAnimationFrame(tick);
    },
  }), [cancelDrag, commitDrag, evaluateDropTarget]);

  return {
    dragging,
    dropTarget,
    getHandleProps,
    registerGroupDropZone,
    registerBlockEl,
  };
}
