import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import {
  animateMainOffsetShift,
  animateWidgetHeightTransition,
  cancelMainOffsetShift,
  cancelWidgetHeightTransition,
  createWidgetResizeDrag,
  resolveWidgetResizeSnap,
  stepWidgetResizeDrag,
  type WidgetResizeDragState,
  type WidgetResizeSnapHint,
} from './widgetResizeSnap';

export interface UseWidgetPaneResizeOptions {
  paneRef: RefObject<HTMLDivElement | null>;
  halfBoxRef: RefObject<HTMLDivElement | null>;
  minHeightPx?: number;
  maxViewportRatio: number;
  maxHeightCss: string;
  allowFull: boolean;
  shiftMain: boolean;
  syncOffset: () => void;
  onSnap: (action: 'STRIP' | 'FULL', velocityY: number) => void;
  onCommitHeight: (heightPx: number) => void;
  onUpdatePrevPaneHeight?: (heightPx: number) => void;
}

/**
 * Shared pointer drag-resize controller for Half-mode floating widget panes
 * (FocusWorkspace and CoachWidgetsPane), handling snap hints, GPU `<main>` shift,
 * and spring settle animations.
 */
export function useWidgetPaneResize({
  paneRef,
  halfBoxRef,
  minHeightPx = 180,
  maxViewportRatio,
  maxHeightCss,
  allowFull,
  shiftMain,
  syncOffset,
  onSnap,
  onCommitHeight,
  onUpdatePrevPaneHeight,
}: UseWidgetPaneResizeOptions): {
  isDraggingRef: MutableRefObject<boolean>;
  snapHint: WidgetResizeSnapHint;
  handleProps: {
    ariaValueMin: number;
    ariaValueMax: number;
    ariaValueNow: number;
    onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => void;
  };
} {
  const dragRef = useRef<WidgetResizeDragState | null>(null);
  const isDraggingRef = useRef(false);
  const [snapHint, setSnapHint] = useState<WidgetResizeSnapHint>(null);
  const [ariaValueNow, setAriaValueNow] = useState<number>(minHeightPx);
  const ariaValueMax = typeof window !== 'undefined'
    ? Math.max(minHeightPx, Math.round(window.innerHeight * maxViewportRatio))
    : minHeightPx + 240;

  const restoreBoxBounds = (box: HTMLDivElement | null) => {
    if (!box) return;
    box.style.minHeight = `${minHeightPx}px`;
    box.style.maxHeight = maxHeightCss;
  };

  const clearMainDragTransform = (): HTMLElement | null => {
    if (!shiftMain) return null;
    const main = document.querySelector<HTMLElement>('main[data-surface]');
    if (main) {
      main.style.transform = '';
      main.style.willChange = '';
    }
    return main;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = halfBoxRef.current;
    if (!box) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelWidgetHeightTransition(box);
    isDraggingRef.current = true;
    const maxH = Math.max(minHeightPx, Math.round(window.innerHeight * maxViewportRatio));
    const startH = Math.round(box.getBoundingClientRect().height);
    box.style.minHeight = '0px';
    box.style.maxHeight = 'none';
    if (shiftMain) {
      const main = document.querySelector<HTMLElement>('main[data-surface]');
      if (main) {
        cancelMainOffsetShift(main);
        main.style.willChange = 'transform';
      }
    }
    dragRef.current = createWidgetResizeDrag(e.clientY, startH, maxH, e.timeStamp);
    setSnapHint(null);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const box = halfBoxRef.current;
    if (!drag || !box) return;
    const { previewHeight, snapHint: nextHint } = stepWidgetResizeDrag(
      drag,
      e.clientY,
      minHeightPx,
      allowFull,
      e.timeStamp,
    );
    box.style.height = `${previewHeight}px`;
    setSnapHint(nextHint);
    if (shiftMain) {
      const main = document.querySelector<HTMLElement>('main[data-surface]');
      if (main) {
        main.style.transform = `translate3d(0, ${previewHeight - drag.startH}px, 0)`;
      }
    } else {
      syncOffset();
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    isDraggingRef.current = false;
    setSnapHint(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const main = clearMainDragTransform();
    const res = resolveWidgetResizeSnap({
      rawHeight: drag.rawH,
      startHeight: drag.startH,
      minHeight: minHeightPx,
      maxHeight: drag.maxH,
      velocityY: drag.velocityY,
      allowFull,
    });
    if (res.action === 'STRIP' || res.action === 'FULL') {
      if (paneRef.current) {
        onUpdatePrevPaneHeight?.(paneRef.current.getBoundingClientRect().height);
      }
      restoreBoxBounds(halfBoxRef.current);
      onSnap(res.action, drag.velocityY);
      return;
    }
    const box = halfBoxRef.current;
    if (box) {
      const fromH = Math.round(box.getBoundingClientRect().height);
      restoreBoxBounds(box);
      box.style.height = `${res.heightPx}px`;
      syncOffset();
      if (Math.abs(fromH - res.heightPx) >= 2) {
        animateWidgetHeightTransition(box, fromH, res.heightPx, { velocityPxPerMs: drag.velocityY });
        animateMainOffsetShift(main, fromH - res.heightPx, {
          toShiftPx: 0,
          distancePx: Math.abs(res.heightPx - fromH),
          velocityPxPerMs: drag.velocityY,
        });
      }
    }
    if (paneRef.current) {
      onUpdatePrevPaneHeight?.(paneRef.current.getBoundingClientRect().height);
    }
    onCommitHeight(res.heightPx);
    setAriaValueNow(res.heightPx);
  };

  const applyKeyboardHeight = (nextH: number) => {
    const box = halfBoxRef.current;
    if (box) {
      box.style.height = `${nextH}px`;
      syncOffset();
    }
    if (paneRef.current) {
      onUpdatePrevPaneHeight?.(paneRef.current.getBoundingClientRect().height);
    }
    setAriaValueNow(nextH);
    onCommitHeight(nextH);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const box = halfBoxRef.current;
    const maxH = typeof window !== 'undefined'
      ? Math.max(minHeightPx, Math.round(window.innerHeight * maxViewportRatio))
      : ariaValueMax;
    const cur = box ? Math.round(box.getBoundingClientRect().height || minHeightPx) : minHeightPx;
    const step = 24;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cur <= minHeightPx) onSnap('STRIP', -0.5);
      else applyKeyboardHeight(Math.max(minHeightPx, cur - step));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cur >= maxH && allowFull) onSnap('FULL', 0.5);
      else applyKeyboardHeight(Math.min(maxH, cur + step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSnap('STRIP', -0.5);
    } else if (e.key === 'End') {
      e.preventDefault();
      if (allowFull) onSnap('FULL', 0.5);
      else applyKeyboardHeight(maxH);
    }
  };

  const onPointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    isDraggingRef.current = false;
    setSnapHint(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const main = clearMainDragTransform();
    const box = halfBoxRef.current;
    if (box) {
      const fromH = Math.round(box.getBoundingClientRect().height);
      restoreBoxBounds(box);
      box.style.height = `${drag.startH}px`;
      if (!shiftMain) syncOffset();
      if (Math.abs(fromH - drag.startH) >= 2) {
        animateWidgetHeightTransition(box, fromH, drag.startH);
        animateMainOffsetShift(main, fromH - drag.startH, {
          toShiftPx: 0,
          distancePx: Math.abs(drag.startH - fromH),
        });
      }
    }
  };

  return {
    isDraggingRef,
    snapHint,
    handleProps: {
      ariaValueMin: minHeightPx,
      ariaValueMax,
      ariaValueNow,
      onKeyDown,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
  };
}
