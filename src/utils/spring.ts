import type { AnimationStyle } from '../types';

/**
 * Real spring physics for kohei's motion. A damped spring is sampled into a CSS `linear()`
 * easing, so CSS transitions, keyframes and Web Animations all follow the same curve (including
 * subtle overshoot where appropriate). Browsers without `linear()` get a cubic-bezier that approximates it.
 */

export interface SpringEase {
  /** CSS easing function. */
  easing: string;
  /** Milliseconds until the spring has settled to within 1 % of its target. */
  duration: number;
}

export interface MotionDurations {
  press: number;
  micro: number;
  step: number;
  exit: number;
  surface: number;
  dialog: number;
  reveal: number;
  staggerStep: number;
  bar: number;
}

export interface MotionConfig {
  style: AnimationStyle;
  soft: SpringEase;
  bounce: SpringEase;
  exitEasing: string;
  durations: MotionDurations;
}

const SAMPLES = 40;
const EXIT_EASING = 'cubic-bezier(0.4, 0, 0.8, 0.6)';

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

const supportsLinear = (): boolean =>
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' &&
  CSS.supports('transition-timing-function', 'linear(0, 1)');

const PRESETS: Record<AnimationStyle, Omit<MotionConfig, 'style'>> = supportsLinear()
  ? {
      normal: {
        soft: makeSpring(480, 38),
        bounce: makeSpring(780, 38),
        exitEasing: EXIT_EASING,
        durations: { press: 130, micro: 160, step: 180, exit: 180, surface: 240, dialog: 260, reveal: 240, staggerStep: 24, bar: 320 },
      },
      fast: {
        soft: makeSpring(1100, 58),
        bounce: makeSpring(1500, 56),
        exitEasing: EXIT_EASING,
        durations: { press: 80, micro: 95, step: 110, exit: 110, surface: 145, dialog: 155, reveal: 140, staggerStep: 10, bar: 170 },
      },
    }
  : {
      normal: {
        soft: { easing: 'cubic-bezier(0.22, 1, 0.36, 1)', duration: 240 },
        bounce: { easing: 'cubic-bezier(0.32, 1.22, 0.6, 1)', duration: 220 },
        exitEasing: EXIT_EASING,
        durations: { press: 130, micro: 160, step: 180, exit: 180, surface: 240, dialog: 260, reveal: 240, staggerStep: 24, bar: 320 },
      },
      fast: {
        soft: { easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', duration: 150 },
        bounce: { easing: 'cubic-bezier(0.3, 1.15, 0.6, 1)', duration: 145 },
        exitEasing: EXIT_EASING,
        durations: { press: 80, micro: 95, step: 110, exit: 110, surface: 145, dialog: 155, reveal: 140, staggerStep: 10, bar: 170 },
      },
    };

let activeStyle: AnimationStyle = 'normal';

export const SPRING: { soft: SpringEase; bounce: SpringEase } = {
  soft: PRESETS.normal.soft,
  bounce: PRESETS.normal.bounce,
};

/** Returns the active (or requested) motion configuration: spring easings and coherent duration scale. */
export function getMotionConfig(style: AnimationStyle = activeStyle): MotionConfig {
  const resolved: AnimationStyle = style === 'fast' ? 'fast' : 'normal';
  const preset = PRESETS[resolved];
  return {
    style: resolved,
    soft: preset.soft,
    bounce: preset.bounce,
    exitEasing: preset.exitEasing,
    durations: preset.durations,
  };
}

/** Publishes the active motion preset's spring curves and duration tokens on `<html>`. */
export function applyMotionTokens(style: AnimationStyle = activeStyle): void {
  activeStyle = style === 'fast' ? 'fast' : 'normal';
  const cfg = PRESETS[activeStyle];
  SPRING.soft = cfg.soft;
  SPRING.bounce = cfg.bounce;
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-motion', activeStyle);
  const { style: rootStyle } = root;
  const { durations } = cfg;
  rootStyle.setProperty('--ease-soft', cfg.soft.easing);
  rootStyle.setProperty('--dur-soft', `${cfg.soft.duration}ms`);
  rootStyle.setProperty('--ease-bounce', cfg.bounce.easing);
  rootStyle.setProperty('--dur-bounce', `${cfg.bounce.duration}ms`);
  rootStyle.setProperty('--ease-exit', cfg.exitEasing);
  rootStyle.setProperty('--dur-press', `${durations.press}ms`);
  rootStyle.setProperty('--dur-micro', `${durations.micro}ms`);
  rootStyle.setProperty('--dur-step', `${durations.step}ms`);
  rootStyle.setProperty('--dur-exit', `${durations.exit}ms`);
  rootStyle.setProperty('--dur-surface', `${durations.surface}ms`);
  rootStyle.setProperty('--dur-dialog', `${durations.dialog}ms`);
  rootStyle.setProperty('--dur-reveal', `${durations.reveal}ms`);
  rootStyle.setProperty('--dur-stagger-step', `${durations.staggerStep}ms`);
  rootStyle.setProperty('--dur-bar', `${durations.bar}ms`);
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
