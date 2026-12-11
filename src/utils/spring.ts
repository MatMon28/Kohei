/**
 * Real spring physics for kohei's motion. A damped spring is sampled into a CSS `linear()`
 * easing, so CSS transitions, keyframes and Web Animations all follow the same curve (including
 * the overshoot). Browsers without `linear()` get a cubic-bezier that approximates it.
 */

export interface SpringEase {
  /** CSS easing function. */
  easing: string;
  /** Milliseconds until the spring has settled to within 1 % of its target. */
  duration: number;
}

const SAMPLES = 40;

/** Position of a unit-mass damped spring released from 0 towards 1, after `t` seconds. */
function response(t: number, stiffness: number, damping: number): number {
  const w0 = Math.sqrt(stiffness);
  const zeta = damping / (2 * w0);
  const wd = w0 * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
}

/** Builds a spring from stiffness and damping (underdamped: damping < 2 * sqrt(stiffness)). */
function makeSpring(stiffness: number, damping: number): SpringEase {
  const w0 = Math.sqrt(stiffness);
  const zeta = damping / (2 * w0);
  const seconds = Math.log(100) / (zeta * w0);
  const values: string[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    values.push(response((i / (SAMPLES - 1)) * seconds, stiffness, damping).toFixed(4));
  }
  values[0] = '0';
  values[SAMPLES - 1] = '1';
  return { easing: `linear(${values.join(', ')})`, duration: Math.round(seconds * 1000) };
}

const EXACT = {
  soft: makeSpring(520, 34),
  bounce: makeSpring(950, 31),
};

const FALLBACK = {
  soft: { easing: 'cubic-bezier(0.22, 1, 0.36, 1)', duration: 260 },
  bounce: { easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)', duration: 300 },
};

const supportsLinear = (): boolean =>
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' &&
  CSS.supports('transition-timing-function', 'linear(0, 1)');

export const SPRING: { soft: SpringEase; bounce: SpringEase } = supportsLinear() ? EXACT : FALLBACK;

/** Publishes the spring curves as CSS variables (`--ease-soft`, `--dur-soft`, `--ease-bounce`, `--dur-bounce`). */
export function applyMotionTokens(): void {
  const style = document.documentElement.style;
  style.setProperty('--ease-soft', SPRING.soft.easing);
  style.setProperty('--dur-soft', `${SPRING.soft.duration}ms`);
  style.setProperty('--ease-bounce', SPRING.bounce.easing);
  style.setProperty('--dur-bounce', `${SPRING.bounce.duration}ms`);
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Shared swipe tuning: gestures start following after `SWIPE_LOCK_DISTANCE` px,
 * follow at `SWIPE_FOLLOW`x, and commit on ~14 % width (44–72 px) or a light flick.
 */
export const SWIPE_LOCK_DISTANCE = 6;
export const SWIPE_LOCK_RATIO = 1.1;
export const SWIPE_FOLLOW = 0.9;
export const SWIPE_COMMIT_MIN = 44;
const SWIPE_COMMIT_MAX = 72;
const SWIPE_COMMIT_RATIO = 0.14;
export const SWIPE_FLICK_SPEED = 0.22; // px / ms
export const SWIPE_FLICK_MIN = 24;

export function swipeCommitDistance(width: number): number {
  return Math.min(SWIPE_COMMIT_MAX, Math.max(SWIPE_COMMIT_MIN, width * SWIPE_COMMIT_RATIO));
}

/**
 * Returns true if any ancestor between `origin` and `boundary` (exclusive) can
 * consume a horizontal drag of `dx` px (scrollable container or inner SwipeTabs).
 */
export function hasScrollableHorizontalAncestor(
  origin: Element,
  boundary: HTMLElement,
  dx: number,
  options?: { yieldToSwipeTabs?: boolean },
): boolean {
  const yieldToSwipeTabs = options?.yieldToSwipeTabs ?? false;
  for (let el: Element | null = origin; el && el !== boundary; el = el.parentElement) {
    if (!(el instanceof HTMLElement)) continue;
    if (yieldToSwipeTabs && el.dataset.swipeTabs === 'true') {
      if (dx < 0 ? el.dataset.swipeCanNext === 'true' : el.dataset.swipeCanPrev === 'true') return true;
      continue;
    }
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    if (!/auto|scroll/.test(getComputedStyle(el).overflowX)) continue;
    if (dx < 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 1) return true;
  }
  return false;
}
