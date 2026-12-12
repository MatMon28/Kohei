import { prefersReducedMotion } from './spring';

/** Smoothly scrolls so the top of a tile/day card sits cleanly below the sticky nav pill. */
export function scrollToTileTop(el: HTMLElement | null) {
  if (!el) return;
  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  const navHeight = nav ? nav.getBoundingClientRect().height : 64;
  const top = el.getBoundingClientRect().top + window.scrollY - navHeight - 12;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

/** Smoothly scrolls so a newly added or focused block sits slightly above the vertical midpoint. */
export function scrollToBlockFocus(el: HTMLElement | null): void {
  if (!el) return;
  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  const navHeight = nav ? nav.getBoundingClientRect().height : 64;
  const targetOffset = Math.max(navHeight + 12, Math.round(window.innerHeight * 0.34));
  const top = el.getBoundingClientRect().top + window.scrollY - targetOffset;
  window.scrollTo({
    top: Math.max(0, top),
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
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

  return () => {
    cancelled = true;
    if (timerId !== undefined) window.clearTimeout(timerId);
    if (rafId1 !== undefined) window.cancelAnimationFrame(rafId1);
    if (rafId2 !== undefined) window.cancelAnimationFrame(rafId2);
  };
}
