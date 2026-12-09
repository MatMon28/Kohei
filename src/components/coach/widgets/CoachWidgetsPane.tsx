import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useAppState, useAppUi } from '../../../context/AppContext';
import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import type { CoachAthlete, CoachWidgetId } from '../../../types';
import { cn } from '../../../utils/cn';
import {
  animateMainOffsetShift,
  animateWidgetHeightTransition,
  cancelMainOffsetShift,
  cancelWidgetHeightTransition,
  createWidgetResizeDrag,
  isWidgetHeightAnimating,
  resolveWidgetResizeSnap,
  stepWidgetResizeDrag,
  type WidgetResizeDragState,
  type WidgetResizeSnapHint,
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
export function CoachWidgetsPane() {
  const { state } = useAppState();
  const { activeTab } = useAppUi();
  const { open, sizes, halfHeightPx, activeGroupId, setWidgetSize, setHalfHeightPx } = useCoachWidgets();
  const groupAthletes = useMemo(
    () => (activeGroupId ? state.coachAthletes.filter((a) => a.groupIds.includes(activeGroupId)) : state.coachAthletes),
    [state.coachAthletes, activeGroupId],
  );
  const paneRef = useRef<HTMLDivElement>(null);
  const halfBoxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<WidgetResizeDragState | null>(null);
  const isDraggingRef = useRef(false);
  const prevLayoutKeyRef = useRef<string | null>(null);
  const prevPaneHeightRef = useRef<number | null>(null);
  const prevFillWorkspaceRef = useRef(false);
  const snapVelocityRef = useRef(0);
  const [snapHint, setSnapHint] = useState<WidgetResizeSnapHint>(null);

  const openTools = WIDGET_ORDER.filter((id) => open[id]);
  const hasOpenTools = activeTab === 'training' && openTools.length > 0;

  const fullTool = openTools.find((id) => sizes[id] === 'FULL');
  const stripTools = openTools.filter((id) => sizes[id] === 'STRIP');
  const halfTools = openTools.filter((id) => sizes[id] === 'HALF');

  const fillWorkspace = Boolean(fullTool);
  const hasHalfMode = !fullTool && halfTools.length > 0;
  const layoutKey = hasOpenTools
    ? `${fullTool ?? ''}:${halfTools.join(',')}:${stripTools.join(',')}`
    : '';

  // Keep --coach-header-h, --coach-dock-h, and --coach-pane-offset synchronized.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!hasOpenTools) {
      root.style.setProperty('--coach-pane-offset', '0px');
      return;
    }

    const syncHeights = () => {
      const navWrap = document.querySelector<HTMLElement>('.kh-nav-wrap');
      const header = document.querySelector<HTMLElement>('header');
      const strip = document.querySelector<HTMLElement>('[data-coach-music-strip]');
      const headerRect = header?.getBoundingClientRect();
      const headerBottom = headerRect && headerRect.height > 0 ? Math.max(0, Math.ceil(headerRect.bottom)) : 0;

      // Compute .kh-nav-wrap's untransformed resting bottom so its 280ms slide-in transform never yields a negative/stale rect.
      const navVisible = Boolean(navWrap && navWrap.dataset.hidden !== 'true');
      let navBottom = 0;
      if (navVisible && navWrap && navWrap.offsetHeight > 0) {
        const stickyTop = parseFloat(getComputedStyle(navWrap).top) || 10;
        navBottom = Math.ceil(Math.max(stickyTop, headerBottom) + navWrap.offsetHeight);
      }
      const headerBaseH = Math.max(0, navBottom, headerBottom);

      const stripRect = strip?.getBoundingClientRect();
      const stripExpandedFull = Boolean(stripRect && stripRect.height > window.innerHeight * 0.45);
      const rawTopOffset = stripRect && stripRect.height > 0 ? Math.max(headerBaseH, Math.ceil(stripRect.bottom)) : headerBaseH;
      const maxTopOffset = Math.max(headerBaseH, Math.floor(window.innerHeight * 0.45));
      const topOffset = stripExpandedFull ? Math.min(rawTopOffset, maxTopOffset) : rawTopOffset;

      // Measure the active dock from layout dimensions (immune to hidden <Activity> zero-rects and slide transforms).
      const docks = Array.from(document.querySelectorAll<HTMLElement>('.kh-dock-wrap'));
      const activeDock = docks.find((el) => el.offsetHeight > 0) ?? null;
      let dockH = 88;
      if (activeDock) {
        if (activeDock.dataset.hidden === 'true') {
          dockH = 12;
        } else {
          const bottomCss = parseFloat(getComputedStyle(activeDock).bottom) || 14;
          dockH = Math.min(140, Math.max(76, Math.ceil(activeDock.offsetHeight + bottomCss + 8)));
        }
      }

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

    cancelWidgetHeightTransition(paneRef.current);
    syncHeights();
    let mountRaf = window.requestAnimationFrame(() => {
      mountRaf = 0;
      if (!isDraggingRef.current && !isWidgetHeightAnimating(paneRef.current)) syncHeights();
    });
    const onResize = () => {
      if (isDraggingRef.current || isWidgetHeightAnimating(paneRef.current)) return;
      syncHeights();
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    if (ro && paneRef.current) ro.observe(paneRef.current);
    const navWrap = document.querySelector<HTMLElement>('.kh-nav-wrap');
    const header = document.querySelector<HTMLElement>('header');
    if (ro && navWrap) ro.observe(navWrap);
    if (ro && header && header !== navWrap) ro.observe(header);
    let observedStrip = document.querySelector<HTMLElement>('[data-coach-music-strip]');
    if (ro && observedStrip) ro.observe(observedStrip);
    const findActiveDock = () =>
      Array.from(document.querySelectorAll<HTMLElement>('.kh-dock-wrap')).find((el) => el.offsetHeight > 0) ?? null;
    let observedDock = findActiveDock();
    if (ro && observedDock) ro.observe(observedDock);
    const dockAttrMo = typeof MutationObserver !== 'undefined' ? new MutationObserver(onResize) : null;
    const observeDockAttrs = (dockEl: HTMLElement | null) => {
      dockAttrMo?.disconnect();
      if (dockAttrMo && dockEl) {
        dockAttrMo.observe(dockEl, { attributes: true, attributeFilter: ['data-hidden'] });
      }
    };
    observeDockAttrs(observedDock);

    const stripParent = navWrap?.parentElement ?? header?.parentElement;
    const mo = typeof MutationObserver !== 'undefined' && stripParent
      ? new MutationObserver(() => {
          const nextStrip = document.querySelector<HTMLElement>('[data-coach-music-strip]');
          if (nextStrip !== observedStrip) {
            if (ro && observedStrip) ro.unobserve(observedStrip);
            observedStrip = nextStrip;
            if (ro && observedStrip) ro.observe(observedStrip);
            onResize();
          }
        })
      : null;
    if (mo && stripParent) {
      mo.observe(stripParent, { childList: true });
    }
    const bodyDockMo = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
          const nextDock = findActiveDock();
          if (nextDock !== observedDock) {
            if (ro && observedDock) ro.unobserve(observedDock);
            observedDock = nextDock;
            if (ro && observedDock) ro.observe(observedDock);
            observeDockAttrs(observedDock);
            onResize();
          }
        })
      : null;
    bodyDockMo?.observe(document.body, { childList: true });
    const navAttrMo = typeof MutationObserver !== 'undefined' && navWrap
      ? new MutationObserver(onResize)
      : null;
    if (navAttrMo && navWrap) {
      navAttrMo.observe(navWrap, { attributes: true, attributeFilter: ['data-hidden'] });
    }
    let scrollRaf = 0;
    const onScroll = () => {
      if (scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        if (isDraggingRef.current || isWidgetHeightAnimating(paneRef.current)) return;
        syncHeights();
      });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('kh:scroll-restored', onResize);
    return () => {
      if (mountRaf) window.cancelAnimationFrame(mountRaf);
      if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
      ro?.disconnect();
      mo?.disconnect();
      navAttrMo?.disconnect();
      dockAttrMo?.disconnect();
      bodyDockMo?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('kh:scroll-restored', onResize);
    };
  }, [hasOpenTools, fillWorkspace, fullTool, halfTools.length, openTools.length, halfHeightPx]);

  // Apply --coach-pane-offset as top padding on <main> while pinned tools sit above Coach Training content.
  useLayoutEffect(() => {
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

  // Smoothly spring-animate pane height and GPU-shift <main> when transitioning between Strip, Half, and Full.
  useLayoutEffect(() => {
    const paneEl = paneRef.current;
    if (!hasOpenTools || !paneEl) {
      cancelMainOffsetShift(document.querySelector<HTMLElement>('main[data-surface]'));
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
      const main = document.querySelector<HTMLElement>('main[data-surface]');
      if (main) {
        const distancePx = Math.abs(nextH - prevH);
        if (!prevFill && !fillWorkspace) {
          animateMainOffsetShift(main, prevH - nextH, { toShiftPx: 0, distancePx, velocityPxPerMs });
        } else if (!prevFill && fillWorkspace) {
          const holdShift = Math.max(0, Math.round(prevH));
          animateMainOffsetShift(main, holdShift, { toShiftPx: holdShift, distancePx, velocityPxPerMs });
        }
      }
    }
    snapVelocityRef.current = 0;
    prevLayoutKeyRef.current = layoutKey;
    prevPaneHeightRef.current = nextH;
    prevFillWorkspaceRef.current = fillWorkspace;
  }, [hasOpenTools, layoutKey, fillWorkspace]);

  const syncDragOffset = () => {
    const paneEl = paneRef.current;
    if (!paneEl) return;
    const paneH = paneEl.getBoundingClientRect().height;
    document.documentElement.style.setProperty('--coach-pane-offset', `${Math.max(0, Math.round(paneH))}px`);
  };

  const restoreBoxBounds = (box: HTMLDivElement | null) => {
    if (!box) return;
    box.style.minHeight = `${MIN_HALF_HEIGHT_PX}px`;
    box.style.maxHeight = '72dvh';
  };

  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = halfBoxRef.current;
    if (!box) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelWidgetHeightTransition(box);
    isDraggingRef.current = true;
    const maxH = Math.max(MIN_HALF_HEIGHT_PX, Math.round(window.innerHeight * 0.72));
    const startH = Math.round(box.getBoundingClientRect().height);
    box.style.minHeight = '0px';
    box.style.maxHeight = 'none';
    const main = document.querySelector<HTMLElement>('main[data-surface]');
    if (main) {
      cancelMainOffsetShift(main);
      main.style.willChange = 'transform';
    }
    dragRef.current = createWidgetResizeDrag(e.clientY, startH, maxH, e.timeStamp);
    setSnapHint(null);
  };

  const moveResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const box = halfBoxRef.current;
    if (!drag || !box) return;
    const { previewHeight, snapHint: nextHint } = stepWidgetResizeDrag(
      drag,
      e.clientY,
      MIN_HALF_HEIGHT_PX,
      halfTools.length === 1,
      e.timeStamp,
    );
    box.style.height = `${previewHeight}px`;
    setSnapHint(nextHint);
    const main = document.querySelector<HTMLElement>('main[data-surface]');
    if (main) {
      main.style.transform = `translate3d(0, ${previewHeight - drag.startH}px, 0)`;
    }
  };

  const clearMainDragTransform = (): HTMLElement | null => {
    const main = document.querySelector<HTMLElement>('main[data-surface]');
    if (main) {
      main.style.transform = '';
      main.style.willChange = '';
    }
    return main;
  };

  const endResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    isDraggingRef.current = false;
    setSnapHint(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const main = clearMainDragTransform();
    const allowFull = halfTools.length === 1;
    const res = resolveWidgetResizeSnap({
      rawHeight: drag.rawH,
      startHeight: drag.startH,
      minHeight: MIN_HALF_HEIGHT_PX,
      maxHeight: drag.maxH,
      velocityY: drag.velocityY,
      allowFull,
    });
    if (res.action === 'STRIP' || res.action === 'FULL') {
      if (paneRef.current) {
        prevPaneHeightRef.current = paneRef.current.getBoundingClientRect().height;
      }
      snapVelocityRef.current = drag.velocityY;
      restoreBoxBounds(halfBoxRef.current);
      if (res.action === 'FULL' && allowFull && halfTools[0]) {
        setWidgetSize(halfTools[0], 'FULL');
      } else {
        for (const id of halfTools) setWidgetSize(id, 'STRIP');
      }
      return;
    }
    const box = halfBoxRef.current;
    if (box) {
      const fromH = Math.round(box.getBoundingClientRect().height);
      restoreBoxBounds(box);
      box.style.height = `${res.heightPx}px`;
      syncDragOffset();
      if (Math.abs(fromH - res.heightPx) >= 2) {
        animateWidgetHeightTransition(box, fromH, res.heightPx, { velocityPxPerMs: drag.velocityY });
        animateMainOffsetShift(main, fromH - res.heightPx, {
          toShiftPx: 0,
          distancePx: Math.abs(res.heightPx - fromH),
          velocityPxPerMs: drag.velocityY,
        });
      }
    }
    if (paneRef.current) {
      prevPaneHeightRef.current = paneRef.current.getBoundingClientRect().height;
    }
    setHalfHeightPx(res.heightPx);
  };

  const cancelResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    isDraggingRef.current = false;
    setSnapHint(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const main = clearMainDragTransform();
    const box = halfBoxRef.current;
    if (box) {
      const fromH = Math.round(box.getBoundingClientRect().height);
      restoreBoxBounds(box);
      box.style.height = `${drag.startH}px`;
      if (Math.abs(fromH - drag.startH) >= 2) {
        animateWidgetHeightTransition(box, fromH, drag.startH);
        animateMainOffsetShift(main, fromH - drag.startH, {
          toShiftPx: 0,
          distancePx: Math.abs(drag.startH - fromH),
        });
      }
    }
  };

  if (!hasOpenTools) return null;

  const defaultHalfH = 'calc((100dvh - var(--coach-header-h, 56px) - 88px) * 0.5)';

  return createPortal(
    <div
      ref={paneRef}
      data-coach-pane
      data-no-swipe
      style={{
        top: 'max(var(--coach-header-h, 56px), env(safe-area-inset-top, 0px))',
        paddingTop: '0.375rem',
        ...(fillWorkspace
          ? { bottom: 0, paddingBottom: 'calc(max(var(--coach-dock-h, 88px), env(safe-area-inset-bottom, 0px)) + 0.375rem)' }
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
            {hasHalfMode && (
              <div className="flex flex-col gap-0.5">
                <div
                  ref={halfBoxRef}
                  className="overflow-y-auto"
                  style={{
                    height: halfHeightPx ? `${halfHeightPx}px` : defaultHalfH,
                    minHeight: `${MIN_HALF_HEIGHT_PX}px`,
                    maxHeight: '72dvh',
                  }}
                >
                  {halfTools.length === 1 ? (
                    renderWidget(halfTools[0], groupAthletes)
                  ) : (
                    <div className="flex flex-col gap-2">
                      {halfTools.map((id) => (
                        <div key={id} className="min-h-0">
                          {renderWidget(id, groupAthletes)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div
                  role="separator"
                  aria-orientation="horizontal"
                  onPointerDown={startResize}
                  onPointerMove={moveResize}
                  onPointerUp={endResize}
                  onPointerCancel={cancelResize}
                  style={{ touchAction: 'none' }}
                  className="flex h-4 w-full flex-none cursor-row-resize items-center justify-center select-none"
                >
                  <span
                    className={cn(
                      'h-[4px] rounded-full transition-[width,background-color] duration-150',
                      snapHint ? 'w-16 bg-ink/65' : 'w-11 bg-muted/45',
                    )}
                  />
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
