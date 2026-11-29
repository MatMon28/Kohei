import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface DragState {
  pointerId: number;
  index: number;
  startY: number;
  currentY: number;
}

/**
 * Touch-friendly Pointer Events drag-and-drop reordering for vertical lists.
 * Attach `getHandleProps(index)` strictly to the grip handle (`touch-action: none`)
 * so normal list scrolling on the rest of the row is never blocked.
 */
export function usePointerReorder(count: number, onReorder: (from: number, to: number) => void) {
  const rowRefs = useRef<Array<HTMLElement | null>>([]);
  const dragRef = useRef<DragState | null>(null);
  const onReorderRef = useRef(onReorder);
  useEffect(() => { onReorderRef.current = onReorder; }, [onReorder]);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const registerRow = useCallback((index: number) => (el: HTMLElement | null) => {
    rowRefs.current[index] = el;
  }, []);

  const stopDrag = useCallback((pointerId: number) => {
    if (dragRef.current?.pointerId !== pointerId) return;
    dragRef.current = null;
    setDragIndex(null);
    setDragOffsetY(0);
  }, []);

  const getHandleProps = useCallback((index: number) => ({
    style: { touchAction: 'none' } as React.CSSProperties,
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0 || count < 2) return;
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
      dragRef.current = {
        pointerId: event.pointerId,
        index,
        startY: event.clientY,
        currentY: event.clientY,
      };
      setDragIndex(index);
      setDragOffsetY(0);
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* unavailable */ }
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== event.pointerId) return;
      if (event.cancelable) event.preventDefault();
      d.currentY = event.clientY;
      let nextIndex = d.index;

      // Compare pointer Y against adjacent row midpoints to swap cleanly.
      if (d.index > 0) {
        const prev = rowRefs.current[d.index - 1];
        if (prev) {
          const rect = prev.getBoundingClientRect();
          if (event.clientY < rect.top + rect.height / 2) nextIndex = d.index - 1;
        }
      }
      if (nextIndex === d.index && d.index < count - 1) {
        const next = rowRefs.current[d.index + 1];
        if (next) {
          const rect = next.getBoundingClientRect();
          if (event.clientY > rect.top + rect.height / 2) nextIndex = d.index + 1;
        }
      }

      if (nextIndex !== d.index) {
        const currentEl = rowRefs.current[d.index];
        const targetEl = rowRefs.current[nextIndex];
        const shift = currentEl && targetEl
          ? targetEl.getBoundingClientRect().top - currentEl.getBoundingClientRect().top
          : 0;
        const from = d.index;
        d.index = nextIndex;
        d.startY += shift;
        setDragIndex(nextIndex);
        onReorderRef.current(from, nextIndex);
      }

      setDragOffsetY(event.clientY - d.startY);
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => stopDrag(event.pointerId),
    onPointerCancel: (event: React.PointerEvent<HTMLElement>) => stopDrag(event.pointerId),
    onLostPointerCapture: (event: React.PointerEvent<HTMLElement>) => stopDrag(event.pointerId),
  }), [count, stopDrag]);

  return { dragIndex, dragOffsetY, getHandleProps, registerRow };
}
