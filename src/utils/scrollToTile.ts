import { prefersReducedMotion } from './spring';

export type ScrollFocusAlign = 'center' | 'top';

let cancelActiveScroll: (() => void) | null = null;
let pendingBatchCount = 0;
let pendingBatchTarget: (() => HTMLElement | null) | null = null;
let pendingBatchAlign: ScrollFocusAlign = 'center';
let pendingBatchToken = 0;
let batchScheduled = false;

/** Smoothly scrolls so the top of a tile/day card sits cleanly below the sticky nav pill. */
export function scrollToTileTop(el: HTMLElement | null) {
  if (!el) return;
  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  const navHeight = nav ? nav.getBoundingClientRect().height : 64;
  const top = el.getBoundingClientRect().top + window.scrollY - navHeight - 12;
  document.documentElement.dataset.khProgrammaticScrollUntil = String(performance.now() + 500);
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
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
    const header = scroller.querySelector<HTMLElement>('[data-dialog-header]');
    const topSafe = header && header.dataset.hidden !== 'true'
      ? header.getBoundingClientRect().height + 8
      : 10;
    const bottomSafe = 14;
    const maxOffset = align === 'top'
      ? Math.max(topSafe, Math.round(scrollerRect.height * 0.16))
      : Math.max(topSafe, Math.round(scrollerRect.height * 0.28));
    const fitOffset = scrollerRect.height - bottomSafe - predictedHeight;
    const targetOffset = Math.max(topSafe, Math.min(maxOffset, fitOffset));
    return Math.max(0, scroller.scrollTop + (elRect.top - scrollerRect.top) - targetOffset);
  }

  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  const topSafe = nav && nav.dataset.hidden !== 'true'
    ? nav.getBoundingClientRect().height + 12
    : 14;
  const bottomSafe = 92;
  const viewportHeight = window.innerHeight;
  const maxOffset = align === 'top'
    ? Math.max(topSafe, Math.round(viewportHeight * 0.16))
    : Math.max(topSafe, Math.round(viewportHeight * 0.28));
  const fitOffset = viewportHeight - bottomSafe - predictedHeight;
  const targetOffset = Math.max(topSafe, Math.min(maxOffset, fitOffset));
  return Math.max(0, elRect.top + window.scrollY - targetOffset);
}

function setScrollTop(scroller: HTMLElement | null, top: number): void {
  if (scroller) {
    scroller.scrollTop = top;
  } else {
    window.scrollTo(0, top);
  }
}

function isScrollableTarget(el: HTMLElement | null): el is HTMLElement {
  return Boolean(el && el.isConnected && !el.closest('[inert]') && el.getClientRects().length > 0);
}

/**
 * Animates scrolling into focus in sync with `.kh-collapse` (`--dur-surface`: 240ms normal,
 * 145ms fast, 0ms reduced motion) so scrolling starts immediately and finishes right alongside
 * the expansion. Re-measures live geometry every frame to adapt to expanding/collapsing content.
 */
export function scheduleScrollToBlockFocus(
  getEl: () => HTMLElement | null,
  options?: { waitForCollapse?: boolean; align?: ScrollFocusAlign },
): () => void {
  cancelActiveScroll?.();
  cancelActiveScroll = null;

  const align: ScrollFocusAlign = options?.align ?? 'center';
  const durationMs = prefersReducedMotion()
    ? 0
    : (document.documentElement.dataset.motion === 'fast' ? 165 : 260);

  // Guard main-page scroll chrome immediately so collapse/expand layout shifts before the first
  // rAF (e.g. clicking Next in Planning) never mistake programmatic movement for a user scroll-up.
  const initialTarget = getEl();
  const initialScroller = initialTarget?.closest<HTMLElement>('[data-dialog-scroll]') ?? null;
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

    const scroller = el.closest<HTMLElement>('[data-dialog-scroll]');
    activeGuardEl = scroller ?? document.documentElement;
    if (durationMs === 0) {
      activeGuardEl.dataset.khProgrammaticScrollUntil = String(performance.now() + 200);
      setScrollTop(scroller, computeDesiredScrollTop(el, scroller, align));
      cancel();
      return;
    }

    const startTop = scroller ? scroller.scrollTop : window.scrollY;
    const startTime = performance.now();
    activeGuardEl.dataset.khProgrammaticScrollUntil = String(startTime + durationMs + 140);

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
      const u = Math.min(1, elapsed / durationMs);
      const eased = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
      const desiredTop = computeDesiredScrollTop(currentEl, scroller, align);
      const nextTop = startTop + (desiredTop - startTop) * eased;

      activeGuardEl.dataset.khProgrammaticScrollUntil = String(now + 140);
      setScrollTop(scroller, nextTop);

      if (u < 1) {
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
 * disclosures open simultaneously (e.g. "Expand all"), scrolling is skipped.
 */
export function scheduleExpandScroll(
  getEl: () => HTMLElement | null,
  options?: { align?: ScrollFocusAlign },
): () => void {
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
      pendingBatchToken += 1;
      pendingBatchCount = 0;
      pendingBatchTarget = null;
      batchScheduled = false;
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
    if (count !== 1 || !target || disposed) return;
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
