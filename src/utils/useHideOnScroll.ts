import { useEffect, useState } from 'react';

/** Scroll travel (px) before a floating bar slides away / comes back. Coming back is deliberately cheaper. */
const HIDE_AFTER_DOWN = 14;
const SHOW_AFTER_UP = 7;
const ALWAYS_SHOWN_ABOVE = 48;

/** Hides a floating bar while the page is scrolled down and brings it back after a small scroll up. */
export function useHideOnScroll(): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const scroller = document.scrollingElement ?? document.documentElement;
    let lastY = window.scrollY;
    let travel = 0;
    let frame = 0;
    const process = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY;
      lastY = y;
      const maxY = Math.max(0, scroller.scrollHeight - window.innerHeight);
      if (!delta || y > maxY + 1) return; // rubber-banding past the ends is not a user scroll
      travel = Math.sign(travel) === Math.sign(delta) ? travel + delta : delta;
      if (y < ALWAYS_SHOWN_ABOVE || y >= maxY - 4) setHidden(false);
      else if (travel >= HIDE_AFTER_DOWN) setHidden(true);
      else if (travel <= -SHOW_AFTER_UP) setHidden(false);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(process); };
    const onOverlayOpen = () => setHidden(false);
    const onScrollRestored = () => {
      lastY = Math.max(0, window.scrollY);
      travel = 0;
      setHidden(false);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('kh:overlay-open', onOverlayOpen);
    document.addEventListener('kh:scroll-restored', onScrollRestored);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('kh:overlay-open', onOverlayOpen);
      document.removeEventListener('kh:scroll-restored', onScrollRestored);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return hidden;
}
