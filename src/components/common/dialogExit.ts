import { getMotionConfig, prefersReducedMotion } from '../../utils/spring';
import { getDockTarget } from './ActionDock';

/**
 * Closing animation of dialogs: animates the live overlay directly via Web Animations API
 * before removing it from the DOM (no cloneNode). When opened from an ActionDock button,
 * the sheet sucks back into that exact button; otherwise it slides cleanly out the bottom.
 */

const activeExits = new Set<() => void>();
let inputGuardsInstalled = false;

let tapRescueUntil = 0;
const TAP_RESCUE_MS = 900;

/** Called by `Modal` when a swipe-down dismisses a dialog. */
export function armTapRescue(): void {
  installInputGuards();
  tapRescueUntil = performance.now() + TAP_RESCUE_MS;
}

/** Ends every closing animation immediately. */
export function finishExitAnimations(): void {
  Array.from(activeExits).forEach((end) => end());
}

/**
 * Document-level guards installed once:
 * 1. Any new press, key, wheel, or overlay open finishes closing animations immediately.
 * 2. Tap rescue for Chromium/Android WebView dropping a click right after a drag on `touch-action: none`.
 */
function installInputGuards(): void {
  if (inputGuardsInstalled || typeof document === 'undefined') return;
  inputGuardsInstalled = true;
  const skip = () => { if (activeExits.size) finishExitAnimations(); };
  (['pointerdown', 'touchstart', 'keydown', 'wheel'] as const).forEach((type) =>
    document.addEventListener(type, skip, { capture: true, passive: true }));
  document.addEventListener('kh:overlay-open', skip);

  let down: { target: EventTarget | null; x: number; y: number; time: number } | null = null;
  document.addEventListener('pointerdown', (e) => {
    down = { target: e.target, x: e.clientX, y: e.clientY, time: performance.now() };
  }, true);
  document.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    const now = performance.now();
    if (!d || now > tapRescueUntil || e.pointerType === 'mouse' || d.target !== e.target) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || now - d.time > 700) return;
    const target = e.target as Element;
    let clicked = false;
    const sawClick = () => { clicked = true; };
    document.addEventListener('click', sawClick, true);
    window.setTimeout(() => {
      document.removeEventListener('click', sawClick, true);
      if (clicked || !target.isConnected || target.closest('[inert], :disabled')) return;
      target.dispatchEvent(new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: e.clientX,
        clientY: e.clientY,
        view: window,
      }));
    }, 80);
  }, true);
}

export interface ExitContext {
  stacked: () => boolean;
  takeSwiped: () => boolean;
  dockId: () => string | undefined;
}

function playExit(overlay: HTMLElement, context: ExitContext, done: () => void): boolean {
  const panel = overlay.querySelector<HTMLElement>('[data-sheet-panel]');
  const scrim = overlay.querySelector<HTMLElement>('[data-sheet-scrim]');
  if (!panel || !scrim || typeof panel.animate !== 'function' || typeof scrim.animate !== 'function') return false;
  const swiped = context.takeSwiped();
  const target = context.stacked() ? null : getDockTarget(context.dockId());

  const panelStyle = getComputedStyle(panel);
  const startTransform = panelStyle.transform === 'none' ? 'translate3d(0,0,0)' : panelStyle.transform;
  const startOpacity = panelStyle.opacity || '1';
  const startScrim = getComputedStyle(scrim).opacity || '1';

  const box = overlay.getBoundingClientRect();
  const left = box.left + panel.offsetLeft;
  const top = box.top + panel.offsetTop;
  const width = Math.max(1, panel.offsetWidth);
  const height = Math.max(1, panel.offsetHeight);
  const visualViewport = window.visualViewport;
  const visibleBottom = (visualViewport?.offsetTop ?? 0) + (visualViewport?.height ?? window.innerHeight);

  overlay.setAttribute('aria-hidden', 'true');
  overlay.setAttribute('inert', '');
  overlay.style.pointerEvents = 'none';
  panel.style.animation = 'none';
  scrim.style.animation = 'none';

  const isDesktopCentered = window.innerWidth >= 640 && overlay.dataset.focusCoexist !== 'true';
  const cfg = getMotionConfig();

  let end: string;
  if (target) {
    const dx = target.x - (left + width / 2);
    const dy = target.y - (top + height / 2);
    end = `translate3d(${dx}px,${dy}px,0) scale(${Math.max(0.04, target.width / width)},${Math.max(0.04, target.height / height)})`;
  } else if (isDesktopCentered && !swiped) {
    end = 'translate3d(0,12px,0) scale(0.97)';
  } else {
    const travel = swiped
      ? visibleBottom - top + 8
      : Math.min(visibleBottom - top + 8, Math.max(140, Math.round(height * 0.48)));
    end = `translate3d(0,${travel}px,0)`;
  }

  const duration = target
    ? (swiped ? Math.round(cfg.durations.exit * 0.72) : cfg.durations.exit)
    : (swiped ? Math.round(cfg.durations.exit * 0.72) : Math.round(cfg.durations.exit * (isDesktopCentered ? 0.88 : 1)));
  const easing = swiped ? 'cubic-bezier(.2,.25,.6,.5)' : cfg.exitEasing;
  const options: KeyframeAnimationOptions = { duration, easing, fill: 'forwards' };
  const running: Animation[] = [
    panel.animate([
      { transform: startTransform, opacity: startOpacity },
      { opacity: startOpacity, offset: target ? 0.65 : 0.45 },
      { transform: end, opacity: 0 },
    ], options),
    scrim.animate([{ opacity: startScrim }, { opacity: 0 }], { duration, easing: 'ease-out', fill: 'forwards' }),
  ];

  let finished = false;
  let fallback = 0;
  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(fallback);
    activeExits.delete(finish);
    running.forEach((a) => { a.onfinish = null; a.oncancel = null; a.cancel(); });
    done();
  };
  installInputGuards();
  activeExits.add(finish);
  running[0].onfinish = finish;
  running[0].oncancel = finish;
  fallback = window.setTimeout(finish, duration + 300);

  if (target && typeof target.pulse.animate === 'function') {
    const isBar = target.pulse.hasAttribute('data-dock');
    running.push(target.pulse.animate(
      [{ transform: 'scale(1)' }, { transform: `scale(${isBar ? 1.03 : 1.09})`, offset: 0.4 }, { transform: 'scale(1)' }],
      { duration: cfg.durations.micro, delay: Math.round(duration * 0.65), easing: cfg.bounce.easing },
    ));
  }
  return true;
}

export interface DialogHost {
  element: HTMLDivElement;
  setContext: (next: ExitContext) => void;
  sync: (open: boolean, container?: HTMLElement | null) => void;
  retain: () => void;
  dispose: () => void;
}

const DEFAULT_CONTEXT: ExitContext = {
  stacked: () => false,
  takeSwiped: () => false,
  dockId: () => undefined,
};

/**
 * Portals a `Modal` into its own host element so React's `removeChild` triggers
 * a live-node exit animation before the DOM node is removed.
 */
export function createDialogHost(): DialogHost {
  let context: ExitContext = DEFAULT_CONTEXT;
  const element = document.createElement('div');
  element.setAttribute('data-dialog-host', '');
  element.style.display = 'contents';
  let alive = true;
  let wasOpen = false;
  let mountedTarget: HTMLElement | null = null;
  const dropIfEmpty = () => { if (!alive && !element.firstChild) element.remove(); };
  const nativeRemoveChild = element.removeChild.bind(element) as <T extends Node>(child: T) => T;

  element.removeChild = (<T extends Node>(child: T): T => {
    if (child instanceof HTMLElement && child.classList.contains('kh-dialog-viewport') && !prefersReducedMotion()) {
      const started = playExit(child, context, () => { child.remove(); dropIfEmpty(); });
      if (started) return child;
    }
    const removed = nativeRemoveChild(child);
    dropIfEmpty();
    return removed;
  }) as typeof element.removeChild;

  return {
    element,
    setContext(next) {
      context = next;
    },
    sync(open, container) {
      const target = container ?? document.body;
      if (open && (!wasOpen || mountedTarget !== target || element.parentElement !== target)) {
        alive = true;
        mountedTarget = target;
        target.appendChild(element);
      }
      wasOpen = open;
    },
    retain() {
      alive = true;
    },
    dispose() {
      alive = false;
      dropIfEmpty();
    },
  };
}
