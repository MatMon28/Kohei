import { getMotionConfig, prefersReducedMotion } from './spring';

const SNAP_OVERDRAG_PX = 36;
const SNAP_FLICK_TRAVEL_PX = 24;
const SNAP_FLICK_VELOCITY_PX_PER_MS = 0.55;
const RUBBER_BAND_MAX_PX = 24;
const RUBBER_BAND_DECAY_PX = 48;

export interface WidgetResizeSnapInput {
  rawHeight: number;
  startHeight: number;
  minHeight: number;
  maxHeight: number;
  /** Smoothed vertical velocity in px/ms (negative = upward, positive = downward). */
  velocityY: number;
  allowFull: boolean;
}

export type WidgetResizeSnapResult =
  | { action: 'STRIP' }
  | { action: 'FULL' }
  | { action: 'KEEP_HALF'; heightPx: number };

export type WidgetResizeSnapHint = 'STRIP' | 'FULL' | null;

export interface WidgetResizeStepResult {
  /** Visual preview height in px (includes soft rubber-band past bounds while dragging). */
  previewHeight: number;
  /** Live visual cue when the pointer is held past the overdrag snap threshold. */
  snapHint: WidgetResizeSnapHint;
}

export interface WidgetResizeDragState {
  startY: number;
  startH: number;
  rawH: number;
  currentH: number;
  maxH: number;
  lastY: number;
  lastTime: number;
  velocityY: number;
}

function resolveTimestamp(timeStamp?: number): number {
  return typeof timeStamp === 'number' && Number.isFinite(timeStamp) ? timeStamp : performance.now();
}

function rubberBand(overshootPx: number): number {
  return Math.round(RUBBER_BAND_MAX_PX * (1 - Math.exp(-overshootPx / RUBBER_BAND_DECAY_PX)));
}

/** Creates an initial drag tracking record for a Half-mode widget resize gesture. */
export function createWidgetResizeDrag(
  clientY: number,
  startH: number,
  maxH: number,
  timeStamp?: number,
): WidgetResizeDragState {
  return {
    startY: clientY,
    startH,
    rawH: startH,
    currentH: startH,
    maxH,
    lastY: clientY,
    lastTime: resolveTimestamp(timeStamp),
    velocityY: 0,
  };
}

/** Updates raw height, smoothed vertical velocity, and returns the preview height + snap hint. */
export function stepWidgetResizeDrag(
  drag: WidgetResizeDragState,
  clientY: number,
  minHeight: number,
  allowFull = true,
  timeStamp?: number,
): WidgetResizeStepResult {
  const rawH = drag.startH + (clientY - drag.startY);
  const now = resolveTimestamp(timeStamp);
  const dt = now - drag.lastTime;
  if (dt > 0) {
    const instant = (clientY - drag.lastY) / dt;
    drag.velocityY = drag.velocityY * 0.4 + instant * 0.6;
    drag.lastY = clientY;
    drag.lastTime = now;
  }
  drag.rawH = rawH;

  let previewHeight: number;
  if (rawH < minHeight) {
    previewHeight = Math.max(0, minHeight - rubberBand(minHeight - rawH));
  } else if (rawH > drag.maxH) {
    previewHeight = allowFull ? drag.maxH + rubberBand(rawH - drag.maxH) : drag.maxH;
  } else {
    previewHeight = Math.round(rawH);
  }
  drag.currentH = previewHeight;

  const snapHint: WidgetResizeSnapHint =
    rawH < minHeight - SNAP_OVERDRAG_PX
      ? 'STRIP'
      : allowFull && rawH > drag.maxH + SNAP_OVERDRAG_PX
        ? 'FULL'
        : null;

  return { previewHeight, snapHint };
}

/** Decides whether a completed widget resize drag snaps to STRIP, snaps to FULL, or stays HALF. */
export function resolveWidgetResizeSnap({
  rawHeight,
  startHeight,
  minHeight,
  maxHeight,
  velocityY,
  allowFull,
}: WidgetResizeSnapInput): WidgetResizeSnapResult {
  const deltaY = rawHeight - startHeight;
  if (
    rawHeight < minHeight - SNAP_OVERDRAG_PX ||
    (deltaY <= -SNAP_FLICK_TRAVEL_PX && velocityY < -SNAP_FLICK_VELOCITY_PX_PER_MS)
  ) {
    return { action: 'STRIP' };
  }
  if (
    allowFull &&
    (rawHeight > maxHeight + SNAP_OVERDRAG_PX ||
      (deltaY >= SNAP_FLICK_TRAVEL_PX && velocityY > SNAP_FLICK_VELOCITY_PX_PER_MS))
  ) {
    return { action: 'FULL' };
  }
  return {
    action: 'KEEP_HALF',
    heightPx: Math.max(minHeight, Math.min(maxHeight, Math.round(rawHeight))),
  };
}

/** Computes a velocity-aware spring duration (ms) for widget pane height transitions. */
export function computeWidgetSnapDurationMs(
  distancePx: number,
  velocityPxPerMs = 0,
  baseDurationMs = getMotionConfig().soft.duration,
): number {
  const minMs = Math.min(190, Math.round(baseDurationMs * 0.72));
  const maxMs = Math.max(minMs, Math.min(360, Math.round(baseDurationMs * 1.3)));
  const speedBoost = Math.min(Math.round(baseDurationMs * 0.34), Math.abs(velocityPxPerMs) * 65);
  const distanceScale = Math.min(1.15, Math.max(0.82, 0.82 + distancePx / 1200));
  return Math.round(Math.max(minMs, Math.min(maxMs, baseDurationMs * distanceScale - speedBoost)));
}

const activeHeightAnims = new WeakMap<HTMLElement, { anim: Animation; prevOverflow: string }>();
const activeShiftAnims = new WeakMap<HTMLElement, Animation>();

/** Returns true while an element is running a spring height transition. */
export function isWidgetHeightAnimating(el: HTMLElement | null): boolean {
  return Boolean(el && activeHeightAnims.has(el));
}

/** Cancels any active height transition on an element and restores its overflow immediately. */
export function cancelWidgetHeightTransition(el: HTMLElement | null): void {
  if (!el) return;
  const active = activeHeightAnims.get(el);
  if (!active) return;
  activeHeightAnims.delete(el);
  el.style.overflow = active.prevOverflow;
  active.anim.cancel();
}

/** Cancels any active GPU translateY transition on the content container below the widget. */
export function cancelMainOffsetShift(el: HTMLElement | null): void {
  if (!el) return;
  const active = activeShiftAnims.get(el);
  if (!active) return;
  activeShiftAnims.delete(el);
  active.cancel();
}

/** GPU-composited translateY transition for <main> so tiles below glide without layout reflow. */
export function animateMainOffsetShift(
  el: HTMLElement | null,
  fromShiftPx: number,
  options?: { toShiftPx?: number; distancePx?: number; velocityPxPerMs?: number },
): Animation | null {
  const toShiftPx = options?.toShiftPx ?? 0;
  const distancePx = options?.distancePx ?? Math.abs(toShiftPx - fromShiftPx);
  if (
    !el ||
    prefersReducedMotion() ||
    typeof el.animate !== 'function' ||
    (Math.abs(toShiftPx - fromShiftPx) < 1 && Math.abs(fromShiftPx) < 1)
  ) {
    return null;
  }

  cancelMainOffsetShift(el);
  const cfg = getMotionConfig();
  const duration = computeWidgetSnapDurationMs(
    distancePx,
    options?.velocityPxPerMs ?? 0,
    cfg.soft.duration,
  );
  const anim = el.animate(
    [
      { transform: `translate3d(0, ${Math.round(fromShiftPx)}px, 0)` },
      { transform: `translate3d(0, ${Math.round(toShiftPx)}px, 0)` },
    ],
    {
      duration,
      easing: cfg.soft.easing,
    },
  );
  activeShiftAnims.set(el, anim);

  const cleanup = () => {
    if (activeShiftAnims.get(el) === anim) {
      activeShiftAnims.delete(el);
    }
  };
  anim.addEventListener('finish', cleanup, { once: true });
  anim.addEventListener('cancel', cleanup, { once: true });
  return anim;
}

/** Smoothly animates an element's height with Kohei's spring curve, respecting reduced motion. */
export function animateWidgetHeightTransition(
  el: HTMLElement,
  fromHeight: number,
  toHeight: number,
  options?: { velocityPxPerMs?: number; clearBottom?: boolean; fadeChild?: boolean },
): Animation | null {
  if (
    prefersReducedMotion() ||
    typeof el.animate !== 'function' ||
    Math.abs(toHeight - fromHeight) < 4
  ) {
    return null;
  }

  const prev = activeHeightAnims.get(el);
  const prevOverflow = prev ? prev.prevOverflow : el.style.overflow;
  if (prev) {
    activeHeightAnims.delete(el);
    prev.anim.cancel();
  }

  const cfg = getMotionConfig();
  const duration = computeWidgetSnapDurationMs(
    Math.abs(toHeight - fromHeight),
    options?.velocityPxPerMs ?? 0,
    cfg.soft.duration,
  );

  el.style.overflow = 'hidden';
  const fromFrame: Keyframe = options?.clearBottom
    ? { height: `${Math.round(fromHeight)}px`, bottom: 'auto' }
    : { height: `${Math.round(fromHeight)}px` };
  const toFrame: Keyframe = options?.clearBottom
    ? { height: `${Math.round(toHeight)}px`, bottom: 'auto' }
    : { height: `${Math.round(toHeight)}px` };

  const anim = el.animate([fromFrame, toFrame], {
    duration,
    easing: cfg.soft.easing,
  });
  activeHeightAnims.set(el, { anim, prevOverflow });

  const cleanup = () => {
    if (activeHeightAnims.get(el)?.anim === anim) {
      activeHeightAnims.delete(el);
      el.style.overflow = prevOverflow;
    }
  };
  anim.addEventListener('finish', cleanup, { once: true });
  anim.addEventListener('cancel', cleanup, { once: true });

  if (options?.fadeChild && el.firstElementChild instanceof HTMLElement && typeof el.firstElementChild.animate === 'function') {
    el.firstElementChild.animate(
      [{ opacity: 0.84 }, { opacity: 1 }],
      { duration: Math.min(200, Math.round(duration * 0.7)), easing: 'ease-out' },
    );
  }

  return anim;
}
