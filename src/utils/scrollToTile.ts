import { prefersReducedMotion } from './spring';

let cancelActiveScroll: (() => void) | null = null;
let pendingBatchCount = 0;
let pendingBatchTarget: (() => HTMLElement | null) | null = null;
let pendingBatchToken = 0;
let batchScheduled = false;

/** Smoothly scrolls so the top of a tile/day card sits cleanly below the sticky nav pill. */
export function scrollToTileTop(el: HTMLElement | null) {
  if (!el) return;
  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  const navHeight = nav ? nav.getBoundingClientRect().height : 64;
  const top = el.getBoundingClientRect().top + window.scrollY - navHeight - 12;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

/** Smoothly scrolls so a newly added or focused block sits slightly above the vertical midpoint. */
function scrollToBlockFocus(el: HTMLElement | null): void {
  if (!el || !el.isConnected || el.closest('[inert]') || el.getClientRects().length === 0) return;

  const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
  const scroller = el.closest<HTMLElement>('[data-dialog-scroll]');

  if (scroller) {
    const scrollerRect = scroller.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const header = scroller.querySelector<HTMLElement>('[data-dialog-header]');
    const headerPad = header && header.dataset.hidden !== 'true'
      ? header.getBoundingClientRect().height + 12
      : 16;
    const targetOffset = Math.max(headerPad, Math.round(scrollerRect.height * 0.30));
    const top = Math.max(0, scroller.scrollTop + (elRect.top - scrollerRect.top) - targetOffset);
    scroller.dataset.khProgrammaticScrollUntil = String(performance.now() + 500);
    if (typeof scroller.scrollTo === 'function') {
      scroller.scrollTo({ top, behavior });
    } else {
      scroller.scrollTop = top;
    }
    return;
  }

  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  const navHeight = nav ? nav.getBoundingClientRect().height : 64;
  const targetOffset = Math.max(navHeight + 12, Math.round(window.innerHeight * 0.32));
  const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - targetOffset);
  window.scrollTo({ top, behavior });
}

/**
 * Schedules `scrollToBlockFocus` after `.kh-collapse` finishes animating (`--dur-surface`:
 * 240ms normal, 145ms fast, 0ms reduced motion) so collapsing a previous block does not shift
 * the target block off-center. Returns a cleanup function cancelling any pending timer or RAF.
 */
export function scheduleScrollToBlockFocus(
  getEl: () => HTMLElement | null,
  options?: { waitForCollapse?: boolean },
): () => void {
  cancelActiveScroll?.();
  cancelActiveScroll = null;

  const waitForCollapse = options?.waitForCollapse ?? true;
  const delayMs = !waitForCollapse || prefersReducedMotion()
    ? 0
    : (document.documentElement.dataset.motion === 'fast' ? 175 : 275);

  let cancelled = false;
  let timerId: number | undefined;
  let rafId1: number | undefined;
  let rafId2: number | undefined;

  if (delayMs === 0) {
    rafId1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      rafId2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        scrollToBlockFocus(getEl());
      });
    });
  } else {
    timerId = window.setTimeout(() => {
      if (cancelled) return;
      rafId1 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        scrollToBlockFocus(getEl());
      });
    }, delayMs);
  }

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    if (timerId !== undefined) window.clearTimeout(timerId);
    if (rafId1 !== undefined) window.cancelAnimationFrame(rafId1);
    if (rafId2 !== undefined) window.cancelAnimationFrame(rafId2);
    if (cancelActiveScroll === cancel) cancelActiveScroll = null;
  };

  cancelActiveScroll = cancel;
  return cancel;
}

/**
 * Schedules an expand-to-center scroll batched across the current microtask. If multiple
 * disclosures open simultaneously (e.g. "Expand all"), scrolling is skipped.
 */
export function scheduleExpandScroll(getEl: () => HTMLElement | null): () => void {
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

  cancelActiveScroll?.();
  cancelActiveScroll = null;

  batchScheduled = true;
  pendingBatchCount = 1;
  pendingBatchTarget = getEl;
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
    if (cancelActiveScroll === batchCancel) cancelActiveScroll = null;
  };

  cancelActiveScroll = batchCancel;

  queueMicrotask(() => {
    if (token !== pendingBatchToken) return;
    const count = pendingBatchCount;
    const target = pendingBatchTarget;
    pendingBatchCount = 0;
    pendingBatchTarget = null;
    batchScheduled = false;
    if (cancelActiveScroll === batchCancel) cancelActiveScroll = null;
    if (count !== 1 || !target || disposed) return;
    innerCancel = scheduleScrollToBlockFocus(target, { waitForCollapse: true });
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
