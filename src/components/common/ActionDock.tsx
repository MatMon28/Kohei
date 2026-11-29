import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import type { TabId } from '../../types';

export interface DockAction {
  id: string;
  icon: ReactNode;
  /** Accessible name and tooltip. */
  label: string;
  /** Short text under the icon (apparatus codes on Training). */
  caption?: string;
  /** Render visible text next to the icon (page quick actions): `text`, or the label when no text is given. */
  showLabel?: boolean;
  text?: string;
  tone: string;
  onClick: () => void;
}

/** Scroll travel (px) before the bar slides away / comes back. Coming back is deliberately cheaper. */
const HIDE_AFTER_DOWN = 14;
const SHOW_AFTER_UP = 7;
const ALWAYS_SHOWN_ABOVE = 48;

/** Hides the dock while the page is scrolled down and brings it back after a small scroll up. */
function useHideOnScroll(): boolean {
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
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('kh:overlay-open', onOverlayOpen);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('kh:overlay-open', onOverlayOpen);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return hidden;
}

export interface DockTarget { x: number; y: number; width: number; height: number; pulse: HTMLElement }

/** Returns the viewport target for a dock button (or the dock bar center as fallback) for dock-suck exit. */
export function getDockTarget(dockId?: string): DockTarget | null {
  if (typeof document === 'undefined') return null;
  const bar = document.querySelector<HTMLElement>('[data-dock]');
  if (!bar) return null;
  const btn = dockId ? bar.querySelector<HTMLElement>(`[data-dock-action="${dockId}"]`) : null;
  const el = btn ?? bar;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height, pulse: el };
}

/**
 * Context-aware floating bottom bar. Each page owns its dock; it is drawn only while that page is the active tab,
 * so the neighbour page that is mounted during a swipe never shows a second bar.
 */
export function ActionDock({ tab, label, actions }: { tab: TabId; label: string; actions: DockAction[] }) {
  const { activeTab } = useApp();
  const hidden = useHideOnScroll();
  if (activeTab !== tab || !actions.length) return null;
  return createPortal(
    <div className="kh-dock-wrap fixed bottom-[max(0.875rem,calc(env(safe-area-inset-bottom)+0.375rem))] sm:bottom-6 left-0 right-0 z-30 flex justify-center px-3 pointer-events-none"
      data-no-swipe data-hidden={hidden ? 'true' : undefined}>
      <div role="group" aria-label={label} data-dock className="kh-dock anim-dock no-scrollbar pointer-events-auto" key={tab}>
        {actions.map((action) => (
          <button key={action.id} type="button" data-dock-action={action.id} data-tone={action.tone} data-labelled={action.showLabel ? 'true' : undefined}
            className="kh-dock-btn pressable" onClick={action.onClick} title={action.label} aria-label={action.label} tabIndex={hidden ? -1 : undefined}>
            {action.icon}
            {action.showLabel ? <span>{action.text ?? action.label}</span> : action.caption ? <span aria-hidden="true">{action.caption}</span> : null}
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
