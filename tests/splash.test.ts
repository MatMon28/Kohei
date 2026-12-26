// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SPLASH_ANIMATION_DURATION_MS,
  SPLASH_IMAGE_LOAD_FALLBACK_MS,
  completeAppBootSplash,
  dismissSplash,
  type KoheiSplashBootstrap,
} from '../src/utils/splash';

function mountSplashDom(boot?: Partial<KoheiSplashBootstrap>): { splash: HTMLDivElement; boot: KoheiSplashBootstrap } {
  document.body.innerHTML = '<div id="kh-splash" aria-hidden="true"><img id="kh-splash-img" alt="" /></div>';
  const splash = document.getElementById('kh-splash') as HTMLDivElement;
  const state: KoheiSplashBootstrap = {
    skip: false,
    interrupted: false,
    failed: false,
    bootMs: performance.now(),
    startMs: performance.now(),
    onChange: null,
    ...boot,
  };
  window.__koheiSplash = state;
  return { splash, boot: state };
}

describe('splash intro animation controller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });
  });

  afterEach(() => {
    dismissSplash({ immediate: true });
    delete window.__koheiSplash;
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('plays the full animation duration before fading out and removing #kh-splash', () => {
    const { splash } = mountSplashDom();

    completeAppBootSplash();

    // Still visible mid-animation
    const midpoint = Math.floor(SPLASH_ANIMATION_DURATION_MS / 2);
    vi.advanceTimersByTime(midpoint);
    expect(document.getElementById('kh-splash')).toBe(splash);
    expect(splash.style.opacity).not.toBe('0');

    // Just before completion
    vi.advanceTimersByTime(SPLASH_ANIMATION_DURATION_MS - midpoint - 50);
    expect(document.getElementById('kh-splash')).toBe(splash);
    expect(splash.style.opacity).not.toBe('0');

    // Reaches full animation duration -> starts fading out and releases pointer capture
    vi.advanceTimersByTime(60);
    expect(splash.style.opacity).toBe('0');
    expect(splash.classList.contains('kh-splash-hiding')).toBe(true);

    // Removed after fade fallback timer
    vi.advanceTimersByTime(220);
    expect(document.getElementById('kh-splash')).toBeNull();
  });

  it('interrupts immediately when the user touches the screen during the animation', () => {
    const { splash } = mountSplashDom();

    completeAppBootSplash();
    vi.advanceTimersByTime(800);
    expect(splash.style.opacity).not.toBe('0');

    const touchEvent = new Event('touchstart', { bubbles: true, cancelable: true });
    splash.dispatchEvent(touchEvent);

    expect(touchEvent.defaultPrevented).toBe(true);
    expect(splash.style.opacity).toBe('0');
    // Keeps pointer capture until gesture release so the tap cannot click the app underneath
    expect(splash.classList.contains('kh-splash-hiding')).toBe(false);

    splash.dispatchEvent(new Event('touchend', { bubbles: true }));
    expect(splash.classList.contains('kh-splash-hiding')).toBe(true);

    vi.advanceTimersByTime(220);
    expect(document.getElementById('kh-splash')).toBeNull();
  });

  it('interrupts immediately on pointerdown (mouse/stylus) during the animation', () => {
    const { splash } = mountSplashDom();

    completeAppBootSplash({ fast: true });
    vi.advanceTimersByTime(500);

    const ptrDown = new Event('pointerdown', { bubbles: true, cancelable: true });
    splash.dispatchEvent(ptrDown);

    expect(ptrDown.defaultPrevented).toBe(true);
    expect(splash.style.opacity).toBe('0');

    vi.advanceTimersByTime(140);
    expect(document.getElementById('kh-splash')).toBeNull();
  });

  it('dismisses immediately on mount if the user already touched before React mounted', () => {
    const { splash } = mountSplashDom({ interrupted: true });

    completeAppBootSplash();

    expect(splash.style.opacity).toBe('0');
    vi.advanceTimersByTime(220);
    expect(document.getElementById('kh-splash')).toBeNull();
  });

  it('dismisses immediately when prefers-reduced-motion is enabled or skip is set', () => {
    (window.matchMedia as ReturnType<typeof vi.fn>).mockReturnValue({ matches: true });
    mountSplashDom({ skip: true });

    completeAppBootSplash();

    expect(document.getElementById('kh-splash')).toBeNull();
  });

  it('dismisses immediately if the animation image fails to load', () => {
    const { splash, boot } = mountSplashDom({ startMs: null });

    completeAppBootSplash();
    expect(splash.style.opacity).not.toBe('0');

    boot.failed = true;
    boot.onChange?.();

    expect(splash.style.opacity).toBe('0');
    vi.advanceTimersByTime(220);
    expect(document.getElementById('kh-splash')).toBeNull();
  });

  it('falls back to bootMs if the image load event never fires', () => {
    const { splash } = mountSplashDom({ startMs: null });

    completeAppBootSplash();

    vi.advanceTimersByTime(SPLASH_IMAGE_LOAD_FALLBACK_MS + 100);
    expect(splash.style.opacity).not.toBe('0');

    vi.advanceTimersByTime(SPLASH_ANIMATION_DURATION_MS - SPLASH_IMAGE_LOAD_FALLBACK_MS);
    expect(splash.style.opacity).toBe('0');

    vi.advanceTimersByTime(220);
    expect(document.getElementById('kh-splash')).toBeNull();
  });

  it('supports immediate removal via dismissSplash({ immediate: true })', () => {
    mountSplashDom();

    dismissSplash({ immediate: true });

    expect(document.getElementById('kh-splash')).toBeNull();
  });
});
