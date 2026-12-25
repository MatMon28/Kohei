import { useEffect, useState } from 'react';

/** Scroll travel (px) before a floating bar slides away / comes back. Coming back is deliberately cheaper. */
const HIDE_AFTER_DOWN = 14;
const SHOW_AFTER_UP = 7;
const ALWAYS_SHOWN_ABOVE = 48;

/**
 * Hides a floating bar while the page (or an explicit custom scroll container such as Group Mode's
 * `<main data-surface-scroll>`) is scrolled down and brings it back on upward scroll or near the top.
 */
export function useHideOnScroll(container?: HTMLElement | null): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const isCustom = Boolean(container);
    const scroller = container ?? document.scrollingElement ?? document.documentElement;
    const guardEl = container ?? document.documentElement;
    const readRawY = () => (isCustom ? Math.max(0, scroller.scrollTop) : Math.max(0, scroller.scrollTop, window.scrollY));
    let lastY = readRawY();
    let travel = 0;
    let frame = 0;
    const process = () => {
      frame = 0;
      const viewportHeight = isCustom ? scroller.clientHeight : (scroller.clientHeight || window.innerHeight);
      const maxY = Math.max(0, scroller.scrollHeight - viewportHeight);
      // Clamp to [0, maxY] so bottom rubber-banding / overscroll bounce-back never looks like scrolling up.
      const y = Math.max(0, Math.min(maxY, readRawY()));
      const programmaticUntil = Math.max(
        Number(guardEl.dataset.khProgrammaticScrollUntil || 0),
        Number(document.documentElement.dataset.khProgrammaticScrollUntil || 0),
      );

      if (document.querySelector('[data-tour-keep-nav]')) {
        setHidden(false);
        travel = 0;
        lastY = y;
        return;
      }

      if (performance.now() < programmaticUntil) {
        if (y <= 4) setHidden(false);
        travel = 0;
        lastY = y;
        return;
      }

      if (y <= ALWAYS_SHOWN_ABOVE || maxY <= ALWAYS_SHOWN_ABOVE) {
        setHidden(false);
        travel = 0;
        lastY = y;
        return;
      }

      const delta = y - lastY;
      lastY = y;
      if (!delta) return;
      travel = Math.sign(travel) === Math.sign(delta) ? travel + delta : delta;
      if (travel >= HIDE_AFTER_DOWN) setHidden(true);
      else if (travel <= -SHOW_AFTER_UP) setHidden(false);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(process); };
    const onOverlayOpen = () => setHidden(false);
    const onScrollRestored = () => {
      lastY = readRawY();
      travel = 0;
      setHidden(false);
    };
    const eventTarget: EventTarget = container ?? window;
    eventTarget.addEventListener('scroll', schedule, { passive: true });
    eventTarget.addEventListener('scrollend', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    document.addEventListener('kh:overlay-open', onOverlayOpen);
    document.addEventListener('kh:scroll-restored', onScrollRestored);
    const observeTarget = container?.firstElementChild ?? (container ?? document.body);
    const ro = typeof ResizeObserver !== 'undefined' && observeTarget
      ? new ResizeObserver(schedule)
      : null;
    if (ro && observeTarget) ro.observe(observeTarget);
    if (ro && container && container.firstElementChild) ro.observe(container);
    return () => {
      eventTarget.removeEventListener('scroll', schedule);
      eventTarget.removeEventListener('scrollend', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('kh:overlay-open', onOverlayOpen);
      document.removeEventListener('kh:scroll-restored', onScrollRestored);
      ro?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [container]);
  return hidden;
}
