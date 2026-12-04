import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAppState, useAppUi } from '../../context/AppContext';
import { normalizeFocusModeSettings } from '../../context/appStorage';
import { useFocus } from '../../context/FocusContext';
import type { TabId } from '../../types';
import { useHideOnScroll } from '../../utils/useHideOnScroll';

export interface DockAction {
  id: string;
  icon: ReactNode;
  /** Accessible name and tooltip. */
  label: string;
  tone: string;
  onClick: () => void;
  /** Optional small live indicator dot (e.g. running timer while hidden). */
  liveDot?: boolean;
  /** Optional compact badge text (e.g. counter value). */
  badge?: string | number;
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

function ActionDockPortal({ tab, label, actions }: { tab: TabId; label: string; actions: DockAction[] }) {
  const { state } = useAppState();
  const { focusActive, session } = useFocus();
  const scrollHidden = useHideOnScroll();
  const hideDockInFull = normalizeFocusModeSettings(state.settings.focusMode).hideDockInFull;
  const anyFull = (['timer', 'counter', 'challenge'] as const).some(
    (id) => session.toolOpen[id] && session.toolSize[id] === 'FULL',
  );
  const hidden = focusActive && hideDockInFull && anyFull ? true : (focusActive ? false : scrollHidden);
  return createPortal(
    <div className="kh-dock-wrap fixed bottom-[max(0.875rem,calc(env(safe-area-inset-bottom)+0.375rem))] sm:bottom-6 left-0 right-0 z-30 flex justify-center px-3 pointer-events-none"
      data-no-swipe data-hidden={hidden ? 'true' : undefined}>
      <div role="group" aria-label={label} data-dock data-single={actions.length === 1 ? 'true' : undefined}
        className="kh-dock anim-dock no-scrollbar pointer-events-auto" key={tab}>
        {actions.map((action) => (
          <button key={action.id} type="button" data-dock-action={action.id} data-tone={action.tone}
            className="kh-dock-btn pressable relative" onClick={action.onClick} title={action.label} aria-label={action.label} tabIndex={hidden ? -1 : undefined}>
            {action.icon}
            {action.badge !== undefined && (
              <span
                aria-hidden="true"
                data-tone={action.tone}
                data-tone-ink
                className="pointer-events-none absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-tone px-1 text-[10px] font-extrabold leading-4 text-tone-ink ring-2 ring-card tabular-nums"
              >
                {action.badge}
              </span>
            )}
            {action.badge === undefined && action.liveDot && (
              <span
                aria-hidden="true"
                data-tone="OK"
                className="pointer-events-none absolute right-1 top-1 size-2 rounded-full bg-ok-accent ring-2 ring-card"
              />
            )}
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Context-aware floating bottom bar. Each page owns its dock; it is drawn only while that page is the active tab,
 * so the neighbour page that is mounted during a swipe never shows a second bar.
 */
export function ActionDock({ tab, label, actions }: { tab: TabId; label: string; actions: DockAction[] }) {
  const { activeTab } = useAppUi();
  if (activeTab !== tab || !actions.length) return null;
  return <ActionDockPortal tab={tab} label={label} actions={actions} />;
}
