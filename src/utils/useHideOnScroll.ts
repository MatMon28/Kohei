import { useEffect, useState } from 'react';

/** Scroll travel (px) before a floating bar slides away / comes back. Coming back is deliberately cheaper. */
const HIDE_AFTER_DOWN = 14;
const SHOW_AFTER_UP = 7;
const ALWAYS_SHOWN_ABOVE = 48;
const ALWAYS_SHOWN_BOTTOM = 48;

/** Hides a floating bar while the page is scrolled down and brings it back after a small scroll up or near the bottom. */
export function useHideOnScroll(): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const scroller = document.scrollingElement ?? document.documentElement;
    const readY = () => Math.max(0, scroller.scrollTop, window.scrollY);
    let lastY = readY();
    let travel = 0;
    let frame = 0;
    const process = () => {
      frame = 0;
      const y = readY();
      const viewportHeight = scroller.clientHeight || window.innerHeight;
      const maxY = Math.max(0, scroller.scrollHeight - viewportHeight);

      if (y <= ALWAYS_SHOWN_ABOVE || maxY <= ALWAYS_SHOWN_ABOVE || y >= maxY - ALWAYS_SHOWN_BOTTOM) {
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
      lastY = readY();
      travel = 0;
      setHidden(false);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('scrollend', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    document.addEventListener('kh:overlay-open', onOverlayOpen);
    document.addEventListener('kh:scroll-restored', onScrollRestored);
    const ro = typeof ResizeObserver !== 'undefined' && document.body
      ? new ResizeObserver(schedule)
      : null;
    if (ro && document.body) ro.observe(document.body);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('scrollend', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('kh:overlay-open', onOverlayOpen);
      document.removeEventListener('kh:scroll-restored', onScrollRestored);
      ro?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return hidden;
}
