import { prefersReducedMotion } from './spring';

/**
 * Full duration of `public/kohei-animation-{light,dark}.svg` up through its built-in exit fade
 * (`kh-stage` reaches `opacity: 0` at 97.391% of 3.0 s ≈ 2922 ms, before 3000 ms).
 */
export const SPLASH_ANIMATION_DURATION_MS = 2940;

/**
 * Maximum time to wait for `#kh-splash-img` to report `load` before falling back to `bootMs`
 * so the splash can never hang indefinitely if an image event is missed.
 */
export const SPLASH_IMAGE_LOAD_FALLBACK_MS = 1000;

export interface KoheiSplashBootstrap {
  skip: boolean;
  interrupted: boolean;
  failed: boolean;
  bootMs: number;
  startMs: number | null;
  onChange: (() => void) | null;
}

declare global {
  interface Window {
    __koheiSplash?: KoheiSplashBootstrap;
  }
}

let activeTimer: ReturnType<typeof setTimeout> | null = null;
let fallbackDetach: (() => void) | null = null;

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function clearPending(): void {
  if (activeTimer !== null) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }
  if (fallbackDetach) {
    fallbackDetach();
    fallbackDetach = null;
  }
  if (typeof window !== 'undefined' && window.__koheiSplash) {
    window.__koheiSplash.onChange = null;
  }
}

export interface DismissSplashOptions {
  /** Remove `#kh-splash` immediately with no fade transition (preview mode, boot error, reduced motion). */
  immediate?: boolean;
  /** Use the shorter fallback cleanup duration for `animationStyle === 'fast'`. */
  fast?: boolean;
  /** Keep pointer capture briefly during the interrupting gesture release to prevent ghost clicks underneath. */
  fromUserInput?: boolean;
}

/** Fades out (or immediately removes) `#kh-splash` and cleans up any pending splash timers. */
export function dismissSplash(options: DismissSplashOptions = {}): void {
  clearPending();
  if (typeof document === 'undefined') return;
  const splash = document.getElementById('kh-splash');
  if (!splash) return;
  if (splash.dataset.khDismissing === 'true') return;
  splash.dataset.khDismissing = 'true';

  if (options.immediate || prefersReducedMotion()) {
    splash.remove();
    return;
  }

  let removed = false;
  const releasePointer = () => {
    splash.classList.add('kh-splash-hiding');
  };
  const cleanup = () => {
    if (removed) return;
    removed = true;
    splash.remove();
  };

  if (options.fromUserInput) {
    // Allow the interrupting tap/click release to finish on `#kh-splash` instead of leaking to the app below.
    splash.addEventListener('pointerup', releasePointer, { once: true });
    splash.addEventListener('touchend', releasePointer, { once: true });
    splash.addEventListener('pointercancel', releasePointer, { once: true });
  } else {
    releasePointer();
  }

  splash.addEventListener('transitionend', cleanup, { once: true });
  setTimeout(cleanup, options.fast ? 140 : 220);
  splash.style.opacity = '0';
}

/**
 * Coordinates `#kh-splash` dismissal once `<App />` has mounted:
 * - Plays the full intro animation (`SPLASH_ANIMATION_DURATION_MS`) before fading into the app.
 * - Interrupts and dismisses immediately if the user touches/clicks the screen at any point
 *   (including before React finished mounting).
 * - Dismisses immediately when `prefers-reduced-motion: reduce`, `?preview=`, or image load fails.
 */
export function completeAppBootSplash(options: { fast?: boolean } = {}): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const splash = document.getElementById('kh-splash');
  if (!splash || splash.dataset.khDismissing === 'true') return;

  const boot = window.__koheiSplash;
  if (!boot || boot.skip || boot.failed || prefersReducedMotion()) {
    dismissSplash({ fast: options.fast });
    return;
  }
  if (boot.interrupted) {
    dismissSplash({ fast: options.fast, fromUserInput: true });
    return;
  }

  const onFallbackInterrupt = (ev: Event) => {
    if ((ev.type === 'touchstart' || ev.type === 'pointerdown') && ev.cancelable) {
      ev.preventDefault();
    }
    if (boot.interrupted) return;
    boot.interrupted = true;
    schedule();
  };

  // Attach fallback listeners in case `#kh-splash` was rendered without index.html's inline listeners.
  splash.addEventListener('touchstart', onFallbackInterrupt, { passive: false });
  splash.addEventListener('pointerdown', onFallbackInterrupt);
  splash.addEventListener('click', onFallbackInterrupt);
  fallbackDetach = () => {
    splash.removeEventListener('touchstart', onFallbackInterrupt);
    splash.removeEventListener('pointerdown', onFallbackInterrupt);
    splash.removeEventListener('click', onFallbackInterrupt);
  };

  const schedule = () => {
    if (activeTimer !== null) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
    if (boot.interrupted) {
      dismissSplash({ fast: options.fast, fromUserInput: true });
      return;
    }
    if (boot.failed || boot.skip) {
      dismissSplash({ fast: options.fast });
      return;
    }

    const now = nowMs();
    if (boot.startMs !== null) {
      const remaining = SPLASH_ANIMATION_DURATION_MS - (now - boot.startMs);
      if (remaining <= 0) {
        dismissSplash({ fast: options.fast });
      } else {
        activeTimer = setTimeout(() => {
          dismissSplash({ fast: options.fast });
        }, remaining);
      }
      return;
    }

    const loadElapsed = now - boot.bootMs;
    if (loadElapsed >= SPLASH_IMAGE_LOAD_FALLBACK_MS) {
      boot.startMs = boot.bootMs;
      schedule();
      return;
    }

    activeTimer = setTimeout(() => {
      if (boot.startMs === null) boot.startMs = boot.bootMs;
      schedule();
    }, SPLASH_IMAGE_LOAD_FALLBACK_MS - loadElapsed);
  };

  boot.onChange = schedule;
  schedule();
}
