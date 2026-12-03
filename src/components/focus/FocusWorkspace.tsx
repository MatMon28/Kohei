import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import type { FocusToolId, FocusToolSize } from '../../storage/focusSession';
import { cn } from '../../utils/cn';
import { FocusChallengeWidget } from './FocusChallengeWidget';
import { FocusCounterWidget } from './FocusCounterWidget';
import { FocusTimerWidget } from './FocusTimerWidget';

const TOOL_ORDER: FocusToolId[] = ['timer', 'counter', 'challenge'];

function renderTool(id: FocusToolId, size: FocusToolSize, coexistCompact = false) {
  switch (id) {
    case 'timer':
      return <FocusTimerWidget key={id} size={size} coexistCompact={coexistCompact} />;
    case 'counter':
      return <FocusCounterWidget key={id} size={size} coexistCompact={coexistCompact} />;
    case 'challenge':
      return <FocusChallengeWidget key={id} size={size} coexistCompact={coexistCompact} />;
  }
}

/**
 * Option A Focus Workspace rendered in a document.body portal so it stays visible and interactive
 * even when LogAttemptModal is open underneath (non-blocking coexistence).
 */
export function FocusWorkspace() {
  const { modals } = useApp();
  const { focusActive, session } = useFocus();
  const paneRef = useRef<HTMLDivElement>(null);

  const openTools = TOOL_ORDER.filter((id) => session.toolOpen[id]);
  const hasOpenTools = focusActive && openTools.length > 0;

  // Coexistence is active when a LogAttemptModal is open in the dialog stack.
  const isLogOpen = modals.some((m) => m.type === 'log');
  const coexist = hasOpenTools && isLogOpen;

  const fullTool = openTools.find((id) => session.toolSize[id] === 'FULL');
  const anyExpanded = openTools.some((id) => session.toolSize[id] !== 'STRIP');
  const stripTools = openTools.filter((id) => session.toolSize[id] === 'STRIP');
  const halfTools = openTools.filter((id) => session.toolSize[id] === 'HALF');

  // Keep --focus-header-h, --focus-dock-h, --focus-pane-offset, and --focus-coexist-top synchronized.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!focusActive) {
      root.style.setProperty('--focus-pane-offset', '0px');
      root.style.setProperty('--focus-coexist-top', '0px');
      return;
    }

    const syncHeights = () => {
      const header = document.querySelector<HTMLElement>('[data-focus-header]');
      const dock = document.querySelector<HTMLElement>('.kh-dock-wrap');
      const headerH = header ? header.getBoundingClientRect().height : 56;
      const dockH = dock ? Math.max(76, window.innerHeight - dock.getBoundingClientRect().top + 8) : 84;
      root.style.setProperty('--focus-header-h', `${Math.round(headerH)}px`);
      root.style.setProperty('--focus-dock-h', `${Math.round(dockH)}px`);

      if (!hasOpenTools) {
        root.style.setProperty('--focus-pane-offset', '0px');
        root.style.setProperty('--focus-coexist-top', '0px');
        return;
      }

      const paneEl = paneRef.current;
      const paneH = paneEl ? paneEl.getBoundingClientRect().height : 0;

      if (coexist) {
        if (anyExpanded) {
          root.style.setProperty('--focus-coexist-top', '33.333dvh');
        } else {
          root.style.setProperty('--focus-coexist-top', `${Math.round(headerH + paneH)}px`);
        }
        root.style.setProperty('--focus-pane-offset', '0px');
      } else {
        root.style.setProperty('--focus-coexist-top', '0px');
        if (fullTool || halfTools.length >= 2) {
          root.style.setProperty('--focus-pane-offset', '0px');
        } else {
          root.style.setProperty('--focus-pane-offset', `${Math.round(paneH)}px`);
        }
      }
    };

    syncHeights();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncHeights) : null;
    if (ro && paneRef.current) ro.observe(paneRef.current);
    const header = document.querySelector<HTMLElement>('[data-focus-header]');
    if (ro && header) ro.observe(header);
    window.addEventListener('resize', syncHeights);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncHeights);
    };
  }, [focusActive, hasOpenTools, coexist, anyExpanded, fullTool, halfTools.length, openTools.length]);

  // Apply --focus-pane-offset as top padding on <main> while pinned tools sit above Training list.
  useEffect(() => {
    const main = document.querySelector<HTMLElement>('main[data-surface]');
    if (!main) return;
    if (!focusActive || !hasOpenTools || coexist || Boolean(fullTool) || halfTools.length >= 2) {
      main.style.paddingTop = '';
    } else {
      main.style.paddingTop = 'calc(var(--focus-pane-offset, 0px) + 0.75rem)';
    }
    return () => {
      main.style.paddingTop = '';
    };
  }, [focusActive, hasOpenTools, coexist, fullTool, halfTools.length]);

  if (!hasOpenTools) return null;

  // Coexistence layout when LogAttemptModal is open:
  // 1. All STRIP -> stay as strips at the top.
  // 2. Any HALF or FULL -> compress to 1/3 of screen height at top (2 HALF tools fit side-by-side).
  if (coexist) {
    const nonStripTools = openTools.filter((id) => session.toolSize[id] !== 'STRIP');
    const stripOnly = openTools.filter((id) => session.toolSize[id] === 'STRIP');

    return createPortal(
      <div
        ref={paneRef}
        data-focus-pane
        data-no-swipe
        style={{
          top: 'var(--focus-header-h, 56px)',
          ...(anyExpanded ? { height: 'calc(33.333dvh - var(--focus-header-h, 56px))' } : {}),
        }}
        className="fixed left-0 right-0 z-[58] flex flex-col gap-1.5 overflow-hidden px-3 pt-1 pb-1.5 sm:px-4"
      >
        <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col gap-1.5">
          {!anyExpanded ? (
            stripTools.map((id) => renderTool(id, 'STRIP'))
          ) : (
            <>
              {stripOnly.length > 0 && (
                <div className="flex flex-none flex-col gap-1">
                  {stripOnly.map((id) => renderTool(id, 'STRIP'))}
                </div>
              )}
              <div
                className={cn(
                  'grid min-h-0 flex-1 gap-1.5',
                  nonStripTools.length >= 3 ? 'grid-cols-3' : nonStripTools.length === 2 ? 'grid-cols-2' : 'grid-cols-1',
                )}
              >
                {nonStripTools.map((id) =>
                  renderTool(id, session.toolSize[id], true),
                )}
              </div>
            </>
          )}
        </div>
      </div>,
      document.body,
    );
  }

  // Normal Focus Workspace layout (no LogAttemptModal open):
  // - FULL tool: fills workspace above persistent ActionDock
  // - 2 HALF tools (+ optional STRIP): 50/50 vertical split of workspace above ActionDock
  // - 1 HALF tool (+ optional STRIP): 50% of workspace height pinned above scrollable Training list
  // - STRIP tools only: compact bars pinned above scrollable Training list
  const fillWorkspace = Boolean(fullTool) || halfTools.length >= 2;
  const oneHalfMode = !fullTool && halfTools.length === 1;

  return createPortal(
    <div
      ref={paneRef}
      data-focus-pane
      data-no-swipe
      style={{
        top: 'var(--focus-header-h, 56px)',
        ...(fillWorkspace ? { bottom: 'var(--focus-dock-h, 84px)' } : {}),
      }}
      className={cn(
        'fixed left-0 right-0 z-[25] flex flex-col px-3 pt-1.5 pb-1.5 sm:px-4 pointer-events-none',
      )}
    >
      <div
        className={cn(
          'mx-auto flex w-full max-w-3xl flex-col gap-2 pointer-events-auto',
          fillWorkspace && 'h-full min-h-0',
        )}
      >
        {fullTool ? (
          <div className="min-h-0 flex-1">{renderTool(fullTool, 'FULL')}</div>
        ) : (
          <>
            {stripTools.length > 0 && (
              <div className="flex flex-none flex-col gap-1.5">
                {stripTools.map((id) => renderTool(id, 'STRIP'))}
              </div>
            )}
            {halfTools.length >= 2 && (
              <div className={cn('grid min-h-0 flex-1 gap-2', halfTools.length >= 3 ? 'grid-rows-3' : 'grid-rows-2')}>
                {halfTools.map((id) => (
                  <div key={id} className="min-h-0">
                    {renderTool(id, 'HALF')}
                  </div>
                ))}
              </div>
            )}
            {oneHalfMode && (
              <div
                style={{
                  height: 'calc((100dvh - var(--focus-header-h, 56px) - var(--focus-dock-h, 84px)) * 0.5)',
                }}
                className="min-h-[14rem]"
              >
                {renderTool(halfTools[0], 'HALF')}
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
