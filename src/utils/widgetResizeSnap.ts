const SNAP_OVERDRAG_PX = 36;
const SNAP_FLICK_TRAVEL_PX = 24;
const SNAP_FLICK_VELOCITY_PX_PER_MS = 0.55;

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

/** Updates raw height, smoothed vertical velocity, and returns the clamped preview height. */
export function stepWidgetResizeDrag(
  drag: WidgetResizeDragState,
  clientY: number,
  minHeight: number,
  timeStamp?: number,
): number {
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
  const clamped = Math.max(minHeight, Math.min(drag.maxH, Math.round(rawH)));
  drag.currentH = clamped;
  return clamped;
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
