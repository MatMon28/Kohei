import { prefersReducedMotion } from './spring';

export type ScrollFocusAlign = 'center' | 'top';

let cancelActiveScroll: (() => void) | null = null;
let pendingBatchCount = 0;
let pendingBatchTarget: (() => HTMLElement | null) | null = null;
let pendingBatchAlign: ScrollFocusAlign = 'center';
let pendingBatchToken = 0;
let batchScheduled = false;
let suppressExpandScrollUntil = 0;

/** Finds the nearest custom scroll container (`[data-dialog-scroll]` or Group Mode's `[data-surface-scroll]`). */
function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  return el?.closest<HTMLElement>('[data-dialog-scroll], [data-surface-scroll]') ?? null;
}

function cancelPendingExpandBatch(): void {
  pendingBatchToken += 1;
  pendingBatchCount = 0;
  pendingBatchTarget = null;
  batchScheduled = false;
}

/** Suppresses automatic `<Collapse>` expand scrolling briefly (e.g. when jumping straight to a tile from a plan line). */
export function suppressNextExpandScroll(durationMs = 350): void {
  suppressExpandScrollUntil = Math.max(suppressExpandScrollUntil, performance.now() + durationMs);
  cancelPendingExpandBatch();
}

function computeTopSafe(scroller: HTMLElement | null): number {
  if (scroller) {
    if (scroller.hasAttribute('data-dialog-scroll')) {
      const header = scroller.querySelector<HTMLElement>('[data-dialog-header]');
      return header && header.dataset.hidden !== 'true'
        ? header.getBoundingClientRect().height + 8
        : 10;
    }
    // Custom surface scroller (Group Mode `<main data-surface-scroll>`)
    const nav = scroller.querySelector<HTMLElement>('.kh-nav-wrap');
    return nav && nav.dataset.hidden !== 'true'
      ? nav.getBoundingClientRect().height + 10
      : 12;
  }

  let topSafe = 14;
  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  if (nav && nav.dataset.hidden !== 'true' && nav.getClientRects().length > 0) {
    topSafe = Math.max(topSafe, nav.getBoundingClientRect().bottom + 8);
  }
  const focusHeader = document.querySelector<HTMLElement>('[data-focus-header]');
  if (focusHeader && focusHeader.getClientRects().length > 0) {
    topSafe = Math.max(topSafe, focusHeader.getBoundingClientRect().bottom + 8);
  }
  const focusPaneOffset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--focus-pane-offset')) || 0;
  if (focusPaneOffset > 0) {
    topSafe = Math.max(topSafe, focusPaneOffset + 10);
  }
  const coachPaneOffset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--coach-pane-offset')) || 0;
  if (coachPaneOffset > 0) {
    topSafe = Math.max(topSafe, coachPaneOffset + 10);
  }
  // Never let topSafe swallow more than half the viewport (e.g. tall Half widgets)
  return Math.min(topSafe, Math.round(window.innerHeight * 0.45));
}

/** Smoothly scrolls so the top of a tile/day card sits cleanly below the sticky nav pill / pinned header. */
export function scrollToTileTop(el: HTMLElement | null) {
  if (!el) return;
  cancelActiveScroll?.();
  cancelActiveScroll = null;
  suppressNextExpandScroll(350);

  const scroller = findScrollContainer(el);
  const topSafe = computeTopSafe(scroller);
  const behavior: ScrollBehavior = prefersReducedMotion() ? 'instant' : 'smooth';

  if (scroller) {
    const scrollerRect = scroller.getBoundingClientRect();
    const top = Math.max(0, scroller.scrollTop + (el.getBoundingClientRect().top - scrollerRect.top) - topSafe);
    scroller.dataset.khProgrammaticScrollUntil = String(performance.now() + 550);
    document.documentElement.dataset.khProgrammaticScrollUntil = String(performance.now() + 550);
    if (typeof scroller.scrollTo === 'function') {
      scroller.scrollTo({ top, behavior });
    } else {
      scroller.scrollTop = top;
    }
    return;
  }

  const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - topSafe);
  document.documentElement.dataset.khProgrammaticScrollUntil = String(performance.now() + 550);
  window.scrollTo({ top, behavior });
}

function getPredictedElementHeight(el: HTMLElement, currentHeight: number): number {
  let remainingGrowth = 0;
  const openCollapses = el.querySelectorAll<HTMLElement>('.kh-collapse[data-open="true"] > div');
  for (let i = 0; i < openCollapses.length; i += 1) {
    const inner = openCollapses[i];
    const diff = inner.scrollHeight - inner.clientHeight;
    if (diff > 0) remainingGrowth += diff;
  }
  return currentHeight + remainingGrowth;
}

function computeDesiredScrollTop(
  el: HTMLElement,
  scroller: HTMLElement | null,
  align: ScrollFocusAlign,
): number {
  const elRect = el.getBoundingClientRect();
  const predictedHeight = getPredictedElementHeight(el, elRect.height);

  if (scroller) {
    const scrollerRect = scroller.getBoundingClientRect();
    const topSafe = computeTopSafe(scroller);
    const bottomSafe = scroller.hasAttribute('data-dialog-scroll') ? 14 : 92;
    const available = Math.max(0, scrollerRect.height - topSafe - bottomSafe);
    const centerOffset = topSafe + Math.max(0, Math.round((available - predictedHeight) / 2));
    const targetOffset = align === 'top'
      ? topSafe
      : Math.max(topSafe, centerOffset);
    return Math.max(0, scroller.scrollTop + (elRect.top - scrollerRect.top) - targetOffset);
  }

  const topSafe = computeTopSafe(null);
  const bottomSafe = 92;
  const viewportHeight = window.innerHeight;
  const available = Math.max(0, viewportHeight - topSafe - bottomSafe);
  const centerOffset = topSafe + Math.max(0, Math.round((available - predictedHeight) / 2));
  const targetOffset = align === 'top'
    ? topSafe
    : Math.max(topSafe, centerOffset);
  return Math.max(0, elRect.top + window.scrollY - targetOffset);
}

function setScrollTop(scroller: HTMLElement | null, top: number): void {
  if (scroller) {
    scroller.scrollTop = top;
  } else {
    window.scrollTo(0, top);
  }
}

function readScrollTop(scroller: HTMLElement | null): number {
  return scroller ? scroller.scrollTop : window.scrollY;
}

function isScrollableTarget(el: HTMLElement | null): el is HTMLElement {
  return Boolean(el && el.isConnected && !el.closest('[inert]') && el.getClientRects().length > 0);
}

/**
 * Animates scrolling into focus in sync with `.kh-collapse` (`--dur-surface`: 240ms normal,
 * 145ms fast, 0ms reduced motion) so scrolling starts immediately and finishes right alongside
 * the expansion. Re-measures live geometry every frame so collapsing siblings above the target
 * or expanding content inside it converge cleanly on the centered position.
 */
export function scheduleScrollToBlockFocus(
  getEl: () => HTMLElement | null,
  options?: { waitForCollapse?: boolean; align?: ScrollFocusAlign },
): () => void {
  cancelActiveScroll?.();
  cancelActiveScroll = null;

  const align: ScrollFocusAlign = options?.align ?? 'center';
  const waitForCollapse = Boolean(options?.waitForCollapse);
  const baseDurationMs = prefersReducedMotion()
    ? 0
    : (document.documentElement.dataset.motion === 'fast' ? 175 : 270);
  const durationMs = waitForCollapse && baseDurationMs > 0 ? baseDurationMs + 40 : baseDurationMs;

  // Guard main-page scroll chrome immediately so collapse/expand layout shifts before the first
  // rAF (e.g. clicking Next in Planning) never mistake programmatic movement for a user scroll-up.
  const initialTarget = getEl();
  const initialScroller = findScrollContainer(initialTarget);
  const initialGuardEl = initialScroller ?? document.documentElement;
  initialGuardEl.dataset.khProgrammaticScrollUntil = String(performance.now() + durationMs + 220);

  let cancelled = false;
  let rafId: number | undefined;
  let detachListeners: (() => void) | null = null;
  let activeGuardEl: HTMLElement = initialGuardEl;

  const cleanup = () => {
    if (rafId !== undefined) {
      window.cancelAnimationFrame(rafId);
      rafId = undefined;
    }
    if (detachListeners) {
      detachListeners();
      detachListeners = null;
    }
  };

  const cancel = (clearGuard = false) => {
    if (cancelled) return;
    cancelled = true;
    cleanup();
    if (clearGuard) activeGuardEl.dataset.khProgrammaticScrollUntil = '0';
    if (cancelActiveScroll === cancel) cancelActiveScroll = null;
  };

  rafId = window.requestAnimationFrame(() => {
    rafId = undefined;
    if (cancelled) return;
    const el = getEl();
    if (!isScrollableTarget(el)) {
      cancel();
      return;
    }

    const scroller = findScrollContainer(el);
    activeGuardEl = scroller ?? document.documentElement;
    if (durationMs === 0) {
      activeGuardEl.dataset.khProgrammaticScrollUntil = String(performance.now() + 200);
      setScrollTop(scroller, computeDesiredScrollTop(el, scroller, align));
      cancel();
      return;
    }

    const startTime = performance.now();
    let prevTime = startTime;
    activeGuardEl.dataset.khProgrammaticScrollUntil = String(startTime + durationMs + 160);

    const interruptTarget: EventTarget = scroller ?? window;
    const onUserInterrupt = () => cancel(true);
    interruptTarget.addEventListener('wheel', onUserInterrupt, { passive: true, capture: true });
    interruptTarget.addEventListener('touchstart', onUserInterrupt, { passive: true, capture: true });
    interruptTarget.addEventListener('pointerdown', onUserInterrupt, { passive: true, capture: true });
    detachListeners = () => {
      interruptTarget.removeEventListener('wheel', onUserInterrupt, true);
      interruptTarget.removeEventListener('touchstart', onUserInterrupt, true);
      interruptTarget.removeEventListener('pointerdown', onUserInterrupt, true);
    };

    const step = () => {
      rafId = undefined;
      if (cancelled) return;
      const currentEl = getEl();
      if (!isScrollableTarget(currentEl)) {
        cancel();
        return;
      }

      const now = performance.now();
      const elapsed = Math.max(0, now - startTime);
      const dt = Math.max(1, Math.min(48, now - prevTime));
      prevTime = now;
      const remaining = Math.max(0, durationMs - elapsed);
      const desiredTop = computeDesiredScrollTop(currentEl, scroller, align);
      const currentTop = readScrollTop(scroller);

      // Move smoothly toward the live `desiredTop` each frame so collapsing siblings above `currentEl`
      // never cause the scroll animation to lag behind or land off-center.
      const nextTop = elapsed <= 0
        ? currentTop
        : remaining <= 0
          ? desiredTop
          : currentTop + (desiredTop - currentTop) * Math.min(1, 1 - Math.pow(0.08, dt / Math.max(16, remaining)));

      activeGuardEl.dataset.khProgrammaticScrollUntil = String(now + 160);
      document.documentElement.dataset.khProgrammaticScrollUntil = String(now + 160);
      setScrollTop(scroller, nextTop);

      if (elapsed < durationMs) {
        rafId = window.requestAnimationFrame(step);
      } else {
        cancel();
      }
    };

    step();
  });

  cancelActiveScroll = cancel;
  return () => cancel();
}

/**
 * Schedules an expand-to-center scroll batched across the current microtask. If multiple
 * disclosures open simultaneously (e.g. "Expand all") or a tile-jump scroll just ran, scrolling is skipped.
 */
export function scheduleExpandScroll(
  getEl: () => HTMLElement | null,
  options?: { align?: ScrollFocusAlign },
): () => void {
  if (performance.now() < suppressExpandScrollUntil) {
    return () => {};
  }
  const align: ScrollFocusAlign = options?.align ?? 'center';

  if (batchScheduled) {
    pendingBatchCount += 1;
    pendingBatchTarget = null;
    const token = pendingBatchToken;
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      if (token === pendingBatchToken && pendingBatchCount === 1 && pendingBatchTarget === getEl) {
        cancelActiveScroll?.();
      }
    };
  }

  batchScheduled = true;
  pendingBatchCount = 1;
  pendingBatchTarget = getEl;
  pendingBatchAlign = align;
  const token = ++pendingBatchToken;
  let innerCancel: (() => void) | null = null;
  let disposed = false;

  const batchCancel = () => {
    if (token === pendingBatchToken) {
      cancelPendingExpandBatch();
    }
    if (innerCancel) {
      innerCancel();
      innerCancel = null;
    }
  };

  queueMicrotask(() => {
    if (token !== pendingBatchToken) return;
    const count = pendingBatchCount;
    const target = pendingBatchTarget;
    const batchAlign = pendingBatchAlign;
    pendingBatchCount = 0;
    pendingBatchTarget = null;
    batchScheduled = false;
    if (count !== 1 || !target || disposed || performance.now() < suppressExpandScrollUntil) return;
    innerCancel = scheduleScrollToBlockFocus(target, { waitForCollapse: true, align: batchAlign });
  });

  return () => {
    if (disposed) return;
    disposed = true;
    if (innerCancel) {
      innerCancel();
      innerCancel = null;
    } else if (token === pendingBatchToken) {
      batchCancel();
    }
  };
}
