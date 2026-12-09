export interface ToggleHoldTooltipRect {
  top: number;
  left: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
}

export interface ToggleHoldTooltipState {
  label: string;
  rect: ToggleHoldTooltipRect;
  tone?: string;
}

const HOLD_DELAY_MS = 350;
const SLIDE_OUT_TOLERANCE_PX = 4;
const CLICK_SUPPRESS_WINDOW_MS = 400;
const TOUCH_CONTEXT_SUPPRESS_MS = 600;
const HOLD_SELECTOR = '[data-toggle-hold-label]';

interface ActiveGesture {
  pointerId: number;
  pointerType: string;
  el: HTMLElement;
  label: string;
  tone: string | undefined;
  timer: ReturnType<typeof setTimeout> | null;
  held: boolean;
  cancelled: boolean;
}

let tooltipState: ToggleHoldTooltipState | null = null;
const listeners = new Set<() => void>();

let active: ActiveGesture | null = null;
let suppressClickForEl: HTMLElement | null = null;
let suppressClickTimer: ReturnType<typeof setTimeout> | null = null;
let recentTouchHoldEl: HTMLElement | null = null;
let recentTouchHoldUntil = 0;

let installCount = 0;
let uninstallListeners: (() => void) | null = null;

function setTooltipState(next: ToggleHoldTooltipState | null): void {
  if (tooltipState === next) return;
  tooltipState = next;
  listeners.forEach((listener) => listener());
}

export function getToggleHoldTooltip(): ToggleHoldTooltipState | null {
  return tooltipState;
}

export function subscribeToggleHoldTooltip(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function closestToggleHoldTarget(target: EventTarget | null): HTMLElement | null {
  const el =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  return el ? el.closest<HTMLElement>(HOLD_SELECTOR) : null;
}

function isElementDisabled(el: HTMLElement): boolean {
  return el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true';
}

function readRect(el: HTMLElement): ToggleHoldTooltipRect {
  const r = el.getBoundingClientRect();
  return {
    top: r.top,
    left: r.left,
    width: r.width,
    height: r.height,
    bottom: r.bottom,
    right: r.right,
  };
}

function clearSuppressClick(): void {
  if (suppressClickTimer !== null) {
    clearTimeout(suppressClickTimer);
    suppressClickTimer = null;
  }
  suppressClickForEl = null;
}

function armSuppressClick(el: HTMLElement): void {
  clearSuppressClick();
  suppressClickForEl = el;
  suppressClickTimer = setTimeout(() => {
    suppressClickForEl = null;
    suppressClickTimer = null;
  }, CLICK_SUPPRESS_WINDOW_MS);
}

function cancelActiveGesture(): void {
  if (!active) return;
  active.cancelled = true;
  if (active.timer !== null) {
    clearTimeout(active.timer);
    active.timer = null;
  }
  setTooltipState(null);
}

function clearActiveGesture(): void {
  if (!active) return;
  if (active.timer !== null) {
    clearTimeout(active.timer);
    active.timer = null;
  }
  active = null;
  setTooltipState(null);
}

function attachListeners(): () => void {
  const onPointerDown = (e: PointerEvent) => {
    if (e.isPrimary === false) return;
    if (typeof e.button === 'number' && e.button !== 0) return;

    clearSuppressClick();

    const el = closestToggleHoldTarget(e.target);
    if (!el || isElementDisabled(el)) return;

    const label = el.getAttribute('data-toggle-hold-label')?.trim() ?? '';
    if (!label) return;

    if (active) clearActiveGesture();

    const tone = el.closest<HTMLElement>('[data-tone]')?.getAttribute('data-tone') ?? undefined;
    const gesture: ActiveGesture = {
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      el,
      label,
      tone,
      timer: null,
      held: false,
      cancelled: false,
    };
    active = gesture;

    gesture.timer = setTimeout(() => {
      gesture.timer = null;
      if (active !== gesture || gesture.cancelled) return;
      if (!gesture.el.isConnected || isElementDisabled(gesture.el)) {
        clearActiveGesture();
        return;
      }
      gesture.held = true;
      if (gesture.pointerType !== 'mouse') {
        recentTouchHoldEl = gesture.el;
        recentTouchHoldUntil = Date.now() + TOUCH_CONTEXT_SUPPRESS_MS;
      }
      setTooltipState({
        label: gesture.label,
        rect: readRect(gesture.el),
        tone: gesture.tone,
      });
    }, HOLD_DELAY_MS);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!active || e.pointerId !== active.pointerId || active.cancelled) return;
    if (!active.el.isConnected) {
      cancelActiveGesture();
      return;
    }
    const r = active.el.getBoundingClientRect();
    const inside =
      e.clientX >= r.left - SLIDE_OUT_TOLERANCE_PX &&
      e.clientX <= r.right + SLIDE_OUT_TOLERANCE_PX &&
      e.clientY >= r.top - SLIDE_OUT_TOLERANCE_PX &&
      e.clientY <= r.bottom + SLIDE_OUT_TOLERANCE_PX;
    if (!inside) {
      cancelActiveGesture();
    }
  };

  const onPointerEnd = (e: PointerEvent) => {
    if (!active || e.pointerId !== active.pointerId) return;
    const finished = active;
    clearActiveGesture();
    if (finished.held || finished.cancelled) {
      armSuppressClick(finished.el);
    }
    if (finished.held && finished.pointerType !== 'mouse') {
      recentTouchHoldEl = finished.el;
      recentTouchHoldUntil = Date.now() + TOUCH_CONTEXT_SUPPRESS_MS;
    }
  };

  const onClickCapture = (e: MouseEvent) => {
    if (e.detail === 0 || !suppressClickForEl) return;
    const el = closestToggleHoldTarget(e.target);
    if (el && el === suppressClickForEl) {
      e.preventDefault();
      e.stopPropagation();
      clearSuppressClick();
    }
  };

  const onContextMenuCapture = (e: MouseEvent) => {
    const el = closestToggleHoldTarget(e.target);
    if (active && active.pointerType !== 'mouse' && (el === active.el || active.held)) {
      e.preventDefault();
      return;
    }
    if (recentTouchHoldEl && Date.now() <= recentTouchHoldUntil && el === recentTouchHoldEl) {
      e.preventDefault();
    }
  };

  const onInterrupt = () => {
    if (active) cancelActiveGesture();
  };

  document.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);
  document.addEventListener('click', onClickCapture, true);
  document.addEventListener('contextmenu', onContextMenuCapture, true);
  window.addEventListener('scroll', onInterrupt, { capture: true, passive: true });
  window.addEventListener('blur', onInterrupt);
  document.addEventListener('kh:overlay-open', onInterrupt);

  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerEnd);
    window.removeEventListener('pointercancel', onPointerEnd);
    document.removeEventListener('click', onClickCapture, true);
    document.removeEventListener('contextmenu', onContextMenuCapture, true);
    window.removeEventListener('scroll', onInterrupt, true);
    window.removeEventListener('blur', onInterrupt);
    document.removeEventListener('kh:overlay-open', onInterrupt);
  };
}

/** Installs document/window gesture listeners for `[data-toggle-hold-label]` elements (ref-counted). */
export function installToggleIconHold(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
  installCount += 1;
  if (installCount === 1) {
    uninstallListeners = attachListeners();
  }
  let cleaned = false;
  return () => {
    if (cleaned) return;
    cleaned = true;
    installCount = Math.max(0, installCount - 1);
    if (installCount === 0 && uninstallListeners) {
      uninstallListeners();
      uninstallListeners = null;
      clearActiveGesture();
      clearSuppressClick();
      recentTouchHoldEl = null;
      recentTouchHoldUntil = 0;
    }
  };
}
