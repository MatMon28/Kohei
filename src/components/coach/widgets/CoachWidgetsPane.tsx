import { useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useAppUi } from '../../../context/AppContext';
import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import type { CoachAthlete, CoachWidgetId } from '../../../types';
import { cn } from '../../../utils/cn';
import {
  createWidgetResizeDrag,
  resolveWidgetResizeSnap,
  stepWidgetResizeDrag,
  type WidgetResizeDragState,
} from '../../../utils/widgetResizeSnap';
import { CoachChallengeCard } from './CoachChallengeCard';
import { CoachCounterCard } from './CoachCounterCard';
import { CoachTimerCard } from './CoachTimerCard';

const WIDGET_ORDER: CoachWidgetId[] = ['timer1', 'timer2', 'counter', 'challenge'];
const MIN_HALF_HEIGHT_PX = 180;

function renderWidget(id: CoachWidgetId, groupAthletes: CoachAthlete[]) {
  switch (id) {
    case 'timer1':
      return <CoachTimerCard key={id} slot="timer1" />;
    case 'timer2':
      return <CoachTimerCard key={id} slot="timer2" />;
    case 'counter':
      return <CoachCounterCard key={id} />;
    case 'challenge':
      return <CoachChallengeCard key={id} groupAthletes={groupAthletes} />;
  }
}

/**
 * Floating, pinned, resizable Coach widget workspace rendered in a document.body portal
 * below the sticky header/nav, mirroring FocusWorkspace.
 */
export function CoachWidgetsPane({ groupAthletes }: { groupAthletes: CoachAthlete[] }) {
  const { activeTab } = useAppUi();
  const { open, sizes, halfHeightPx, setWidgetSize, setHalfHeightPx } = useCoachWidgets();
  const paneRef = useRef<HTMLDivElement>(null);
  const halfBoxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<WidgetResizeDragState | null>(null);

  const openTools = WIDGET_ORDER.filter((id) => open[id]);
  const hasOpenTools = activeTab === 'training' && openTools.length > 0;

  const fullTool = openTools.find((id) => sizes[id] === 'FULL');
  const stripTools = openTools.filter((id) => sizes[id] === 'STRIP');
  const halfTools = openTools.filter((id) => sizes[id] === 'HALF');

  const fillWorkspace = Boolean(fullTool) || halfTools.length >= 2;
  const oneHalfMode = !fullTool && halfTools.length === 1;

  // Keep --coach-header-h, --coach-dock-h, and --coach-pane-offset synchronized.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!hasOpenTools) {
      root.style.setProperty('--coach-pane-offset', '0px');
      return;
    }

    const syncHeights = () => {
      const header = document.querySelector<HTMLElement>('.kh-nav-wrap, header');
      const strip = document.querySelector<HTMLElement>('[data-coach-music-strip]');
      const dock = document.querySelector<HTMLElement>('.kh-dock-wrap');
      const headerBaseH = header ? Math.floor(header.getBoundingClientRect().height) : 56;
      const stripRect = strip?.getBoundingClientRect();
      const topOffset = stripRect && stripRect.height > 0 ? Math.max(headerBaseH, Math.ceil(stripRect.bottom)) : headerBaseH;
      const dockH = dock ? Math.max(76, window.innerHeight - dock.getBoundingClientRect().top + 8) : 84;
      root.style.setProperty('--coach-header-h', `${topOffset}px`);
      root.style.setProperty('--coach-dock-h', `${Math.round(dockH)}px`);

      if (fillWorkspace) {
        root.style.setProperty('--coach-pane-offset', '0px');
      } else {
        const paneEl = paneRef.current;
        const paneH = paneEl ? paneEl.getBoundingClientRect().height : 0;
        root.style.setProperty('--coach-pane-offset', `${Math.max(0, Math.round(paneH))}px`);
      }
    };

    syncHeights();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncHeights) : null;
    if (ro && paneRef.current) ro.observe(paneRef.current);
    const header = document.querySelector<HTMLElement>('.kh-nav-wrap, header');
    if (ro && header) ro.observe(header);
    let observedStrip = document.querySelector<HTMLElement>('[data-coach-music-strip]');
    if (ro && observedStrip) ro.observe(observedStrip);
    const dock = document.querySelector<HTMLElement>('.kh-dock-wrap');
    if (ro && dock) ro.observe(dock);
    const mo = typeof MutationObserver !== 'undefined' && header?.parentElement
      ? new MutationObserver(() => {
          const nextStrip = document.querySelector<HTMLElement>('[data-coach-music-strip]');
          if (nextStrip !== observedStrip) {
            if (ro && observedStrip) ro.unobserve(observedStrip);
            observedStrip = nextStrip;
            if (ro && observedStrip) ro.observe(observedStrip);
            syncHeights();
          }
        })
      : null;
    if (mo && header?.parentElement) {
      mo.observe(header.parentElement, { childList: true });
    }
    window.addEventListener('resize', syncHeights);
    return () => {
      ro?.disconnect();
      mo?.disconnect();
      window.removeEventListener('resize', syncHeights);
    };
  }, [hasOpenTools, fillWorkspace, fullTool, halfTools.length, openTools.length, halfHeightPx]);

  // Apply --coach-pane-offset as top padding on <main> while pinned tools sit above Coach Training content.
  useEffect(() => {
    const main = document.querySelector<HTMLElement>('main[data-surface]');
    if (!main) return;
    if (!hasOpenTools || fillWorkspace) {
      main.style.paddingTop = '';
    } else {
      main.style.paddingTop = 'calc(var(--coach-pane-offset, 0px) + 0.75rem)';
    }
    return () => {
      main.style.paddingTop = '';
    };
  }, [hasOpenTools, fillWorkspace]);

  const syncDragOffset = () => {
    const paneEl = paneRef.current;
    if (!paneEl) return;
    const paneH = paneEl.getBoundingClientRect().height;
    document.documentElement.style.setProperty('--coach-pane-offset', `${Math.max(0, Math.round(paneH))}px`);
  };

  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = halfBoxRef.current;
    if (!box) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const maxH = Math.max(MIN_HALF_HEIGHT_PX, Math.round(window.innerHeight * 0.72));
    const startH = Math.round(box.getBoundingClientRect().height);
    dragRef.current = createWidgetResizeDrag(e.clientY, startH, maxH, e.timeStamp);
  };

  const moveResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const box = halfBoxRef.current;
    if (!drag || !box) return;
    const nextH = stepWidgetResizeDrag(drag, e.clientY, MIN_HALF_HEIGHT_PX, e.timeStamp);
    box.style.height = `${nextH}px`;
    syncDragOffset();
  };

  const endResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const res = resolveWidgetResizeSnap({
      rawHeight: drag.rawH,
      startHeight: drag.startH,
      minHeight: MIN_HALF_HEIGHT_PX,
      maxHeight: drag.maxH,
      velocityY: drag.velocityY,
      allowFull: true,
    });
    const activeToolId = halfTools[0];
    if (res.action === 'STRIP') {
      if (activeToolId) setWidgetSize(activeToolId, 'STRIP');
      return;
    }
    if (res.action === 'FULL') {
      if (activeToolId) setWidgetSize(activeToolId, 'FULL');
      return;
    }
    if (halfBoxRef.current) {
      halfBoxRef.current.style.height = `${res.heightPx}px`;
    }
    setHalfHeightPx(res.heightPx);
  };

  const cancelResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (halfBoxRef.current) {
      halfBoxRef.current.style.height = `${drag.startH}px`;
    }
    syncDragOffset();
  };

  if (!hasOpenTools) return null;

  const defaultHalfH = 'calc((100dvh - var(--coach-header-h, 56px) - var(--coach-dock-h, 84px)) * 0.5)';

  return createPortal(
    <div
      ref={paneRef}
      data-coach-pane
      data-no-swipe
      style={{
        top: 'var(--coach-header-h, 56px)',
        paddingTop: '0.375rem',
        ...(fillWorkspace
          ? { bottom: 0, paddingBottom: 'calc(var(--coach-dock-h, 84px) + 0.375rem)' }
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
          <div className="min-h-0 flex-1">{renderWidget(fullTool, groupAthletes)}</div>
        ) : (
          <>
            {stripTools.length > 0 && (
              <div className="flex flex-none flex-col gap-1.5">
                {stripTools.map((id) => renderWidget(id, groupAthletes))}
              </div>
            )}
            {halfTools.length >= 2 && (
              <div
                className={cn(
                  'grid min-h-0 flex-1 gap-2',
                  halfTools.length >= 4
                    ? 'grid-rows-4'
                    : halfTools.length === 3
                      ? 'grid-rows-3'
                      : 'grid-cols-1 grid-rows-2',
                )}
              >
                {halfTools.map((id) => (
                  <div key={id} className="min-h-0">
                    {renderWidget(id, groupAthletes)}
                  </div>
                ))}
              </div>
            )}
            {oneHalfMode && (
              <div className="flex flex-col gap-0.5">
                <div
                  ref={halfBoxRef}
                  style={{
                    height: halfHeightPx ? `${halfHeightPx}px` : defaultHalfH,
                    minHeight: `${MIN_HALF_HEIGHT_PX}px`,
                    maxHeight: '72dvh',
                  }}
                >
                  {renderWidget(halfTools[0], groupAthletes)}
                </div>
                <div
                  role="separator"
                  aria-orientation="horizontal"
                  onPointerDown={startResize}
                  onPointerMove={moveResize}
                  onPointerUp={endResize}
                  onPointerCancel={cancelResize}
                  style={{ touchAction: 'none' }}
                  className="flex h-3 w-full flex-none cursor-row-resize items-center justify-center select-none"
                >
                  <span className="h-[3px] w-9 rounded-full bg-muted/35" />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
