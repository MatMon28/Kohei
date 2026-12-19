import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import { normalizeFocusModeSettings } from '../../context/appStorage';
import { useFocus } from '../../context/FocusContext';
import type { FocusToolId, FocusToolSize } from '../../storage/focusSession';
import { cn } from '../../utils/cn';
import { useWidgetPaneResize } from '../../utils/useWidgetPaneResize';
import {
  animateMainOffsetShift,
  animateWidgetHeightTransition,
  cancelWidgetHeightTransition,
  isWidgetHeightAnimating,
} from '../../utils/widgetResizeSnap';
import { WidgetResizeHandle } from '../common/WidgetResizeHandle';
import { GymnastFocusTour } from '../onboarding/GymnastPageTour';
import { FocusChallengeWidget } from './FocusChallengeWidget';
import { FocusCounterWidget } from './FocusCounterWidget';
import { FocusTimerWidget } from './FocusTimerWidget';

const TOOL_ORDER: FocusToolId[] = ['timer', 'counter', 'challenge'];
const MIN_HALF_HEIGHT_PX = 180;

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
  const { modals, state } = useApp();
  const { focusActive, session, setToolSize, setHalfHeightPx } = useFocus();
  const paneRef = useRef<HTMLDivElement>(null);
  const halfBoxRef = useRef<HTMLDivElement>(null);
  const prevLayoutKeyRef = useRef<string | null>(null);
  const prevPaneHeightRef = useRef<number | null>(null);
  const prevFillWorkspaceRef = useRef(false);
  const snapVelocityRef = useRef(0);

  const openTools = TOOL_ORDER.filter((id) => session.toolOpen[id]);
  const hasOpenTools = focusActive && openTools.length > 0;
  const hideDockInFull = normalizeFocusModeSettings(state.settings.focusMode).hideDockInFull;

  // Coexistence is active when LogAttemptModal or PrepLogModal is open in the dialog stack.
  const isLogOpen = modals.some((m) => m.type === 'log' || m.type === 'prepLog');
  const coexist = hasOpenTools && isLogOpen;

  const fullTool = openTools.find((id) => session.toolSize[id] === 'FULL');
  const anyExpanded = openTools.some((id) => session.toolSize[id] !== 'STRIP');
  const stripTools = openTools.filter((id) => session.toolSize[id] === 'STRIP');
  const halfTools = openTools.filter((id) => session.toolSize[id] === 'HALF');

  // In Shared Mode (coexist), keep only the most recently opened/expanded widget in Half view;
  // all other open tools collapse to Strip view above it.
  const nonStripTools = openTools.filter((id) => session.toolSize[id] !== 'STRIP');
  const coexistPrimary: FocusToolId | null =
    coexist && nonStripTools.length > 0
      ? session.lastExpandedTool && nonStripTools.includes(session.lastExpandedTool)
        ? session.lastExpandedTool
        : nonStripTools[nonStripTools.length - 1]
      : null;
  const coexistStrips = coexist ? openTools.filter((id) => id !== coexistPrimary) : [];

  const fillWorkspace = !coexist && (Boolean(fullTool) || halfTools.length >= 2);
  const oneHalfMode = !coexist && !fullTool && halfTools.length === 1;
  const hideDockNow = Boolean(fullTool) && hideDockInFull && !coexist;
  const layoutKey = hasOpenTools
    ? `${coexist ? 'coexist' : 'normal'}:${coexistPrimary ?? ''}:${fullTool ?? ''}:${halfTools.join(',')}:${stripTools.join(',')}`
    : '';

  const syncDragOffset = () => {
    const paneEl = paneRef.current;
    if (!paneEl) return;
    const root = document.documentElement;
    const paneH = paneEl.getBoundingClientRect().height;
    const header = document.querySelector<HTMLElement>('[data-focus-header]');
    const headerH = header ? Math.floor(header.getBoundingClientRect().height) : 56;
    if (coexist) {
      root.style.setProperty('--focus-coexist-top', `${Math.round(headerH + paneH)}px`);
    } else {
      root.style.setProperty('--focus-pane-offset', `${Math.max(0, Math.round(paneH - headerH))}px`);
    }
  };

  const { isDraggingRef, snapHint, handleProps } = useWidgetPaneResize({
    paneRef,
    halfBoxRef,
    minHeightPx: MIN_HALF_HEIGHT_PX,
    maxViewportRatio: coexist ? 0.6 : 0.72,
    maxHeightCss: coexist ? '60dvh' : '72dvh',
    allowFull: !coexist,
    shiftMain: !coexist,
    syncOffset: syncDragOffset,
    onSnap: (action, velocityY) => {
      snapVelocityRef.current = velocityY;
      const activeToolId = coexist ? coexistPrimary : halfTools[0];
      if (activeToolId) setToolSize(activeToolId, action);
    },
    onCommitHeight: (heightPx) => setHalfHeightPx(heightPx, coexist),
    onUpdatePrevPaneHeight: (heightPx) => {
      prevPaneHeightRef.current = heightPx;
    },
  });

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
      const headerH = header ? Math.floor(header.getBoundingClientRect().height) : 56;
      const dockH = hideDockNow
        ? 0
        : dock
          ? Math.max(76, window.innerHeight - dock.getBoundingClientRect().top + 8)
          : 84;
      root.style.setProperty('--focus-header-h', `${headerH}px`);
      root.style.setProperty('--focus-dock-h', `${Math.round(dockH)}px`);

      if (!hasOpenTools) {
        root.style.setProperty('--focus-pane-offset', '0px');
        root.style.setProperty('--focus-coexist-top', '0px');
        return;
      }

      const paneEl = paneRef.current;
      const paneH = paneEl ? paneEl.getBoundingClientRect().height : 0;

      if (coexist) {
        root.style.setProperty('--focus-coexist-top', `${Math.round(headerH + paneH)}px`);
        root.style.setProperty('--focus-pane-offset', '0px');
      } else {
        root.style.setProperty('--focus-coexist-top', '0px');
        if (fullTool || halfTools.length >= 2) {
          root.style.setProperty('--focus-pane-offset', '0px');
        } else {
          root.style.setProperty('--focus-pane-offset', `${Math.max(0, Math.round(paneH - headerH))}px`);
        }
      }
    };

    cancelWidgetHeightTransition(paneRef.current);
    syncHeights();
    const onResize = () => {
      if (isDraggingRef.current || isWidgetHeightAnimating(paneRef.current)) return;
      syncHeights();
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    if (ro && paneRef.current) ro.observe(paneRef.current);
    const header = document.querySelector<HTMLElement>('[data-focus-header]');
    if (ro && header) ro.observe(header);
    window.addEventListener('resize', onResize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [focusActive, hasOpenTools, coexist, anyExpanded, fullTool, halfTools.length, openTools.length, hideDockNow, session.halfHeightPx, session.coexistHeightPx, isDraggingRef]);

  // Apply --focus-pane-offset as top padding on <main> while pinned tools sit above Training list.
  useLayoutEffect(() => {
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

  // Smoothly spring-animate pane height and GPU-shift <main> when transitioning between Strip, Half, and Full.
  useLayoutEffect(() => {
    const paneEl = paneRef.current;
    if (!hasOpenTools || !paneEl) {
      prevLayoutKeyRef.current = null;
      prevPaneHeightRef.current = null;
      prevFillWorkspaceRef.current = fillWorkspace;
      return;
    }
    cancelWidgetHeightTransition(paneEl);
    const nextH = paneEl.getBoundingClientRect().height;
    const prevKey = prevLayoutKeyRef.current;
    const prevH = prevPaneHeightRef.current;
    const prevFill = prevFillWorkspaceRef.current;
    const velocityPxPerMs = snapVelocityRef.current;
    if (prevKey !== null && prevKey !== layoutKey && prevH !== null && prevH > 0) {
      animateWidgetHeightTransition(paneEl, prevH, nextH, {
        velocityPxPerMs,
        clearBottom: true,
        fadeChild: true,
      });
      if (!coexist) {
        const main = document.querySelector<HTMLElement>('main[data-surface]');
        if (main) {
          const distancePx = Math.abs(nextH - prevH);
          if (!prevFill && !fillWorkspace) {
            animateMainOffsetShift(main, prevH - nextH, { toShiftPx: 0, distancePx, velocityPxPerMs });
          } else if (!prevFill && fillWorkspace) {
            const header = document.querySelector<HTMLElement>('[data-focus-header]');
            const headerH = header ? Math.floor(header.getBoundingClientRect().height) : 56;
            const holdShift = Math.max(0, Math.round(prevH - headerH));
            animateMainOffsetShift(main, holdShift, { toShiftPx: holdShift, distancePx, velocityPxPerMs });
          }
        }
      }
    }
    snapVelocityRef.current = 0;
    prevLayoutKeyRef.current = layoutKey;
    prevPaneHeightRef.current = nextH;
    prevFillWorkspaceRef.current = fillWorkspace;
  }, [hasOpenTools, layoutKey, coexist, fillWorkspace]);

  if (!hasOpenTools) return focusActive ? <GymnastFocusTour /> : null;

  // Coexistence layout when LogAttemptModal is open:
  // 1. All STRIP -> stay as strips at the top.
  // 2. Any HALF/FULL -> single resizable HALF widget (coexistPrimary) with all others collapsed to STRIP above it.
  if (coexist) {
    const defaultCoexistH = 'clamp(180px, 28dvh, 60dvh)';
    return (
      <>
        {createPortal(
          <div
            ref={paneRef}
            data-focus-pane
            data-no-swipe
            style={{ top: 'calc(var(--focus-header-h, 56px) - 1px)' }}
            className="fixed left-0 right-0 z-[58] flex flex-col bg-canvas border-b border-line px-3 pt-1.5 pb-0.5 sm:px-4"
          >
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-1.5">
              {coexistStrips.length > 0 && (
                <div className="flex flex-none flex-col gap-1">
                  {coexistStrips.map((id) => renderTool(id, 'STRIP'))}
                </div>
              )}
              {coexistPrimary && (
                <div className="flex flex-col gap-0.5">
                  <div
                    ref={halfBoxRef}
                    style={{
                      height: session.coexistHeightPx ? `${session.coexistHeightPx}px` : defaultCoexistH,
                      minHeight: `${MIN_HALF_HEIGHT_PX}px`,
                      maxHeight: '60dvh',
                    }}
                    className="min-h-0"
                  >
                    {renderTool(coexistPrimary, 'HALF', true)}
                  </div>
                  <WidgetResizeHandle snapHint={snapHint} {...handleProps} />
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
        <GymnastFocusTour />
      </>
    );
  }

  // Normal Focus Workspace layout (no LogAttemptModal open):
  // - FULL tool: fills workspace above persistent ActionDock (or bottom: 0px when hideDockInFull)
  // - 2 HALF tools (+ optional STRIP): 50/50 vertical split of workspace above ActionDock
  // - 1 HALF tool (+ optional STRIP): resizable Half height pinned above scrollable Training list
  // - STRIP tools only: compact bars pinned above scrollable Training list
  const defaultHalfH = 'calc((100dvh - var(--focus-header-h, 56px) - var(--focus-dock-h, 84px)) * 0.5)';

  return (
    <>
      {createPortal(
        <div
          ref={paneRef}
          data-focus-pane
          data-no-swipe
          style={{
            top: 0,
            paddingTop: 'calc(var(--focus-header-h, 56px) + 0.375rem)',
            ...(fillWorkspace
              ? { bottom: 0, paddingBottom: 'calc(var(--focus-dock-h, 84px) + 0.375rem)' }
              : {}),
          }}
          className={cn(
            'fixed left-0 right-0 z-[25] flex flex-col bg-canvas px-3 sm:px-4',
            fillWorkspace ? '' : 'border-b border-line pb-0.5',
          )}
        >
          <div
            className={cn(
              'mx-auto flex w-full max-w-3xl flex-col gap-2',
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
                  <div className={cn('grid min-h-0 flex-1 gap-2', halfTools.length >= 3 ? 'grid-rows-3' : 'grid-cols-1 grid-rows-2')}>
                    {halfTools.map((id) => (
                      <div key={id} className="min-h-0">
                        {renderTool(id, 'HALF')}
                      </div>
                    ))}
                  </div>
                )}
                {oneHalfMode && (
                  <div className="flex flex-col gap-0.5">
                    <div
                      ref={halfBoxRef}
                      style={{
                        height: session.halfHeightPx ? `${session.halfHeightPx}px` : defaultHalfH,
                        minHeight: `${MIN_HALF_HEIGHT_PX}px`,
                        maxHeight: '72dvh',
                      }}
                    >
                      {renderTool(halfTools[0], 'HALF')}
                    </div>
                    <WidgetResizeHandle snapHint={snapHint} {...handleProps} />
                  </div>
                )}
              </>
            )}
          </div>
        </div>,
        document.body,
      )}
      <GymnastFocusTour />
    </>
  );
}
