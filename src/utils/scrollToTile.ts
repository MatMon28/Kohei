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
  const targetOffset = Math.max(navHeight + 12, Math.round(window.innerHeight * 0.36));
  const top = el.getBoundingClientRect().top + window.scrollY - targetOffset;
  window.scrollTo({
    top: Math.max(0, top),
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
}
