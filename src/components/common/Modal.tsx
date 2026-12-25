import { ArrowLeft, X } from 'lucide-react';
import type React from 'react';
import { useEffect, useLayoutEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import { getMotionConfig, prefersReducedMotion } from '../../utils/spring';
import { armTapRescue, createDialogHost, finishExitAnimations, type ExitContext } from './dialogExit';
import { UndoRemovalNotice } from './UndoRemovalNotice';

interface ModalProps {
  title: string;
  /** Optional interactive replacement for the visible header title (keeps `title` as accessible dialog label). */
  titleContent?: ReactNode;
  eyebrow?: string;
  subtitle?: ReactNode;
  headerLeading?: ReactNode;
  onClose: () => void;
  /** Explicit parent-step navigation (stacked dialogs: picker -> new skill -> back). */
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** `data-tone` for the dialog subtree (apparatus colours on the logging sheet). */
  tone?: string;
  wide?: boolean;
  fitContent?: boolean;
  fullscreen?: boolean;
  tall?: boolean;
  hideHeaderOnScroll?: boolean;
  headerAction?: ReactNode;
  /** Id of the ActionDock button that opened this dialog: on close the dialog sucks into it. */
  dockId?: string;
  /** When true, sits below the Focus tools pane without making it inert or covering it with a scrim. */
  focusCoexist?: boolean;
  /** Unsaved-changes guard: prompts Save / Discard / Cancel on close/Back/Escape/scrim/swipe when dirty. */
  unsaved?: {
    dirty: boolean;
    onSave: () => void;
    canSave?: boolean;
  };
}

interface ModalStackEntry {
  close: () => void;
  focusCoexist: boolean;
  scopedInertEl: HTMLElement | null;
}

const openModalStack: ModalStackEntry[] = [];
const modalListeners = new Set<() => void>();
const getTopModal = () => openModalStack.at(-1)?.close;
const subscribeToModals = (listener: () => void) => {
  modalListeners.add(listener);
  return () => { modalListeners.delete(listener); };
};
const notifyModalStack = () => modalListeners.forEach((listener) => listener());

function syncModalInert(): void {
  const root = document.getElementById('root');
  const main = document.querySelector('main');
  const clearScopedMains = () => {
    document.querySelectorAll<HTMLElement>('main[data-modal-inert="true"]').forEach((el) => {
      el.removeAttribute('inert');
      el.removeAttribute('data-modal-inert');
    });
  };
  if (!openModalStack.length) {
    if (root) {
      root.removeAttribute('inert');
      void root.offsetHeight;
    }
    main?.removeAttribute('inert');
    clearScopedMains();
    return;
  }
  const hasBlockingModal = openModalStack.some((entry) => !entry.focusCoexist && !entry.scopedInertEl);
  if (hasBlockingModal) {
    main?.removeAttribute('inert');
    clearScopedMains();
    root?.setAttribute('inert', '');
    return;
  }
  root?.removeAttribute('inert');
  const scopedTargets = new Set<HTMLElement>();
  let needsDefaultMainInert = false;
  for (const entry of openModalStack) {
    if (entry.scopedInertEl) scopedTargets.add(entry.scopedInertEl);
    else needsDefaultMainInert = true;
  }
  document.querySelectorAll<HTMLElement>('main[data-modal-inert="true"]').forEach((el) => {
    if (!scopedTargets.has(el)) {
      el.removeAttribute('inert');
      el.removeAttribute('data-modal-inert');
    }
  });
  for (const el of scopedTargets) {
    el.setAttribute('inert', '');
    el.setAttribute('data-modal-inert', 'true');
  }
  if (needsDefaultMainInert) {
    main?.setAttribute('inert', '');
  } else if (main && !scopedTargets.has(main)) {
    main.removeAttribute('inert');
  }
}

/** Renders the floating Undo toast above the dock only when no modal is open. */
export function PageUndoRemoval() {
  const top = useSyncExternalStore(subscribeToModals, getTopModal, getTopModal);
  return top ? null : <UndoRemovalNotice floating />;
}

/** PageSwiper ignores drags while a dialog is open. */
export const getOpenModalCount = (): number => openModalStack.length;

/** Closes the top-most dialog (Android Back button). Returns false when none is open. */
export function closeTopModal(): boolean {
  const dismiss = openModalStack[openModalStack.length - 1]?.close;
  if (!dismiss) return false;
  dismiss();
  return true;
}

export { finishExitAnimations };

const FOCUS_SELECTOR = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';
const HIDE_AFTER_DOWN = 14;
const SHOW_AFTER_UP = 7;
const ALWAYS_SHOWN_ABOVE = 48;

/** Bottom sheet on phones, centred card on wider screens. Supports swipe-down and dock-suck exit. */
export function Modal({ title, titleContent, eyebrow, subtitle, headerLeading, onClose, onBack, children, footer, tone, wide, fitContent, fullscreen, tall, hideHeaderOnScroll, headerAction, dockId, focusCoexist, unsaved }: ModalProps) {
  const { t, groupSessionView } = useApp();
  const scopedContainer = groupSessionView?.modalPortalContainer ?? null;
  const modalSuspended = Boolean(groupSessionView?.modalSuspended);
  const top = useSyncExternalStore(subscribeToModals, getTopModal, getTopModal);
  const titleId = useId();
  const viewportRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const bodyInnerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const onBackRef = useRef(onBack);
  const unsavedRef = useRef(unsaved);
  const dockIdRef = useRef(dockId);
  const swipedRef = useRef(false);
  const [confirmIntent, setConfirmIntent] = useState<'close' | 'back' | null>(null);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [closeHandler] = useState(() => () => {
    if (unsavedRef.current?.dirty) {
      setConfirmIntent('close');
    } else {
      onCloseRef.current();
    }
  });
  const handleBack = () => {
    if (unsavedRef.current?.dirty) {
      setConfirmIntent('back');
    } else {
      onBackRef.current?.();
    }
  };
  const sheetDrag = useRef<{ id: number; start: number; y: number; time: number; velocity: number; offset: number; active: boolean } | null>(null);
  const animations = useRef<Animation[]>([]);

  const [host] = useState(() => createDialogHost());

  useEffect(() => {
    onCloseRef.current = onClose;
    onBackRef.current = onBack;
    unsavedRef.current = unsaved;
    dockIdRef.current = dockId;
  }, [onClose, onBack, unsaved, dockId]);

  const useStickyHeader = Boolean(hideHeaderOnScroll && !fullscreen);

  useEffect(() => {
    if (!useStickyHeader) return;
    const scroller = bodyRef.current;
    if (!scroller) return;

    let lastY = Math.max(0, scroller.scrollTop);
    let anchorY = lastY;
    let direction: 'up' | 'down' | null = null;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const maxY = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      // Clamp to [0, maxY] so bottom overscroll bounce-back never counts as an upward scroll.
      const y = Math.max(0, Math.min(maxY, scroller.scrollTop));
      const programmaticUntil = Number(scroller.dataset.khProgrammaticScrollUntil || 0);

      if (performance.now() < programmaticUntil) {
        if (y <= 4) setHeaderHidden(false);
        lastY = y;
        anchorY = y;
        direction = null;
        return;
      }

      if (y <= ALWAYS_SHOWN_ABOVE || maxY <= ALWAYS_SHOWN_ABOVE) {
        setHeaderHidden(false);
        lastY = y;
        anchorY = y;
        direction = null;
        return;
      }

      const delta = y - lastY;
      lastY = y;
      if (delta === 0) return;

      const nextDir = delta > 0 ? 'down' : 'up';
      if (nextDir !== direction) {
        direction = nextDir;
        anchorY = y - delta;
      }

      if (direction === 'down' && y - anchorY >= HIDE_AFTER_DOWN) {
        setHeaderHidden(true);
      } else if (direction === 'up' && anchorY - y >= SHOW_AFTER_UP) {
        setHeaderHidden(false);
      }
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(update);
    };

    scroller.addEventListener('scroll', scheduleUpdate, { passive: true });
    scroller.addEventListener('scrollend', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    const inner = bodyInnerRef.current;
    const ro = typeof ResizeObserver !== 'undefined' && inner
      ? new ResizeObserver(scheduleUpdate)
      : null;
    if (ro && inner) ro.observe(inner);
    return () => {
      scroller.removeEventListener('scroll', scheduleUpdate);
      scroller.removeEventListener('scrollend', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      ro?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [useStickyHeader]);

  useLayoutEffect(() => {
    host.setContext({
      stacked: () => openModalStack.some((entry) => entry.close !== closeHandler),
      takeSwiped: () => { const was = swipedRef.current; swipedRef.current = false; return was; },
      dockId: () => dockIdRef.current,
    } satisfies ExitContext);
    host.retain();
    return () => host.dispose();
  }, [host, closeHandler]);

  host.sync(true, scopedContainer);

  useLayoutEffect(() => {
    if (modalSuspended) return;
    const panel = panelRef.current;
    const overlay = viewportRef.current;
    if (!panel || !overlay) return;

    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scopedInertEl = scopedContainer
      ? (scopedContainer.parentElement?.querySelector<HTMLElement>('main[data-surface]') ?? scopedContainer)
      : null;
    const entry: ModalStackEntry = { close: closeHandler, focusCoexist: Boolean(focusCoexist), scopedInertEl };
    if (!openModalStack.length) {
      document.body.style.overflow = 'hidden';
      document.documentElement.classList.add('kh-sheet-open');
    }
    openModalStack.push(entry);
    syncModalInert();
    notifyModalStack();
    document.dispatchEvent(new Event('kh:overlay-open'));

    const viewport = scopedContainer ? null : window.visualViewport;
    let revealFrame = 0;
    const isTop = () => openModalStack[openModalStack.length - 1]?.close === closeHandler;
    const revealField = () => {
      const field = document.activeElement;
      if (!isTop() || !(field instanceof HTMLElement) || !panel.contains(field) ||
          !field.matches('input, textarea, select, [contenteditable]')) return;
      const scroller = field.closest<HTMLElement>('[data-dialog-scroll]');
      if (!scroller) return;
      const bounds = scroller.getBoundingClientRect();
      const input = field.getBoundingClientRect();
      if (input.top < bounds.top + 12) scroller.scrollTop += input.top - bounds.top - 12;
      else if (input.bottom > bounds.bottom - 12) scroller.scrollTop += input.bottom - bounds.bottom + 12;
    };
    const syncViewport = () => {
      if (!viewport) return;
      overlay.style.setProperty('--dialog-top', `${viewport.offsetTop}px`);
      overlay.style.setProperty('--dialog-left', `${viewport.offsetLeft}px`);
      overlay.style.setProperty('--dialog-width', `${viewport.width}px`);
      overlay.style.setProperty('--dialog-height', `${viewport.height}px`);
    };
    const onViewportResize = () => {
      syncViewport();
      window.cancelAnimationFrame(revealFrame);
      revealFrame = window.requestAnimationFrame(revealField);
    };
    syncViewport();
    viewport?.addEventListener('resize', onViewportResize);
    viewport?.addEventListener('scroll', syncViewport);

    const focusFrame = window.requestAnimationFrame(() => {
      if (isTop() && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTop() || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeHandler();
      } else if (event.key === 'Tab') {
        const stops = Array.from(panel.querySelectorAll<HTMLElement>(FOCUS_SELECTOR))
          .filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert]'));
        if (!stops.length) {
          event.preventDefault();
          return;
        }
        const index = stops.indexOf(document.activeElement as HTMLElement);
        if (index === -1 || (event.shiftKey ? index === 0 : index === stops.length - 1)) {
          event.preventDefault();
          stops[event.shiftKey ? stops.length - 1 : 0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      viewport?.removeEventListener('resize', onViewportResize);
      viewport?.removeEventListener('scroll', syncViewport);
      window.cancelAnimationFrame(focusFrame);
      window.cancelAnimationFrame(revealFrame);
      sheetDrag.current = null;
      animations.current.forEach((a) => { a.onfinish = null; a.cancel(); });
      animations.current = [];

      const wasTop = isTop();
      const idx = openModalStack.lastIndexOf(entry);
      if (idx >= 0) openModalStack.splice(idx, 1);
      syncModalInert();
      notifyModalStack();
      if (!openModalStack.length) {
        document.body.style.overflow = '';
        document.documentElement.classList.remove('kh-sheet-open');
      }
      if (wasTop && trigger?.isConnected && !panel.contains(trigger)) trigger.focus({ preventScroll: true });
    };
  }, [closeHandler, focusCoexist, modalSuspended, scopedContainer]);

  const settleBack = (from: number) => {
    const panel = panelRef.current;
    const scrim = backdropRef.current;
    if (!panel || !scrim) return;
    const opacity = scrim.style.opacity || '1';
    panel.style.transform = '';
    scrim.style.opacity = '';
    if (prefersReducedMotion() || typeof panel.animate !== 'function' || from < 0.5) return;
    const cfg = getMotionConfig();
    const duration = Math.round(
      Math.max(cfg.durations.micro, Math.min(cfg.durations.surface, cfg.durations.micro + from * 0.35)),
    );
    const options = { duration, easing: cfg.soft.easing };
    animations.current = [
      panel.animate([{ transform: `translate3d(0,${from}px,0)` }, { transform: 'translate3d(0,0,0)' }], options),
      scrim.animate([{ opacity }, { opacity: 1 }], options),
    ];
  };

  const DISMISS_DISTANCE = 56;
  const DISMISS_FLICK_DISTANCE = 10;
  const DISMISS_FLICK_SPEED = 0.3;
  const DRAG_START = 2;

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = sheetDrag.current;
    if (!d || d.id !== event.pointerId) return;
    sheetDrag.current = null;
    if (!d.active) return;
    const dismiss = !cancelled && (
      d.offset > DISMISS_DISTANCE ||
      (d.offset > DISMISS_FLICK_DISTANCE && event.timeStamp - d.time < 120 && d.velocity > DISMISS_FLICK_SPEED)
    );
    if (!dismiss) { settleBack(d.offset); return; }
    swipedRef.current = true;
    armTapRescue();
    closeHandler();
    window.setTimeout(() => {
      if (!swipedRef.current || !panelRef.current?.isConnected) return;
      swipedRef.current = false;
      settleBack(d.offset);
    }, 120);
  };

  const dragHandlers = {
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      if (!event.isPrimary || event.button !== 0 || swipedRef.current || (event.target as Element).closest('button, input, textarea')) return;
      const panel = panelRef.current;
      const scrim = backdropRef.current;
      if (!panel || !scrim) return;
      const matrix = getComputedStyle(panel).transform;
      const offset = matrix === 'none' || typeof DOMMatrixReadOnly === 'undefined' ? 0 : Math.max(0, new DOMMatrixReadOnly(matrix).m42);
      const opacity = getComputedStyle(scrim).opacity || '1';
      animations.current.forEach((a) => { a.onfinish = null; a.cancel(); });
      animations.current = [];
      panel.style.animation = 'none';
      scrim.style.animation = 'none';
      panel.style.transform = offset ? `translate3d(0,${offset}px,0)` : '';
      scrim.style.opacity = opacity;
      sheetDrag.current = { id: event.pointerId, start: event.clientY - offset, y: event.clientY, time: event.timeStamp, velocity: 0, offset, active: offset > 0 };
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer capture unavailable */ }
    },
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      const d = sheetDrag.current;
      if (!d || event.pointerId !== d.id) return;
      d.offset = Math.max(0, event.clientY - d.start);
      if (!d.active && d.offset < DRAG_START) return;
      d.active = true;
      if (event.cancelable) event.preventDefault();
      const instant = (event.clientY - d.y) / Math.max(1, event.timeStamp - d.time);
      d.velocity = d.velocity * 0.35 + instant * 0.65;
      d.y = event.clientY;
      d.time = event.timeStamp;
      if (panelRef.current) panelRef.current.style.transform = `translate3d(0,${d.offset}px,0)`;
      if (backdropRef.current) backdropRef.current.style.opacity = String(Math.max(0.1, 1 - d.offset / 300));
    },
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => finishDrag(event, false),
    onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => finishDrag(event, true),
    onLostPointerCapture: (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) finishDrag(event, true);
    },
  };

  const headerEl = (
    <header
      data-dialog-header={useStickyHeader ? '' : undefined}
      data-hidden={useStickyHeader && headerHidden ? 'true' : undefined}
      className={fullscreen
        ? 'flex flex-none items-center gap-3 border-b border-line bg-card px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]'
        : useStickyHeader
          ? 'kh-dialog-sticky-header flex items-center gap-2 border-b border-line px-4 pb-3 pt-2 sm:px-6 sm:pt-5 sm:pb-4 touch-none'
          : 'flex flex-none items-center gap-2 border-b border-line px-4 pb-3 pt-2 sm:px-6 sm:pt-5 sm:pb-4 touch-none'}
      {...(fullscreen ? {} : dragHandlers)}
    >
      {onBack && (
        <button type="button" onClick={handleBack} className="kh-icon-btn pressable -ml-1" aria-label={t.common.back} title={t.common.back}>
          <ArrowLeft size={20} />
        </button>
      )}
      {headerLeading}
      <div className="min-w-0 flex-1">
        {eyebrow && <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-muted">{eyebrow}</div>}
        {titleContent ? (
          <>
            <h2 id={titleId} className="sr-only">{title}</h2>
            {titleContent}
          </>
        ) : (
          <h2 id={titleId} className={fullscreen ? 'truncate text-base font-extrabold leading-tight' : 'truncate text-xl font-extrabold leading-tight tracking-tight'}>{title}</h2>
        )}
        {subtitle && <p className="truncate text-xs font-semibold text-muted tabular-nums">{subtitle}</p>}
      </div>
      {headerAction}
      <button type="button" onClick={closeHandler} className="kh-icon-btn pressable -mr-1" aria-label={t.common.close} title={t.common.close}>
        <X size={20} />
      </button>
    </header>
  );

  return createPortal(
    <>
      <div ref={viewportRef} className={fullscreen ? 'kh-dialog-viewport !p-0' : 'kh-dialog-viewport'} data-no-swipe
        data-focus-coexist={focusCoexist ? 'true' : undefined}
        data-scoped-modal={scopedContainer ? 'true' : undefined}
        hidden={modalSuspended || undefined}
        inert={modalSuspended || undefined}
        aria-hidden={modalSuspended || (top !== undefined && top !== closeHandler) ? true : undefined}>
        {!fullscreen && <div ref={backdropRef} data-sheet-scrim className="kh-dialog-scrim anim-backdrop" onClick={closeHandler} aria-hidden="true" />}
        <div ref={panelRef} data-sheet-panel role="dialog" aria-modal={focusCoexist || scopedContainer ? undefined : 'true'} aria-labelledby={titleId} tabIndex={-1} data-tone={tone}
          data-wide={wide ? 'true' : undefined}
          data-fit={fitContent ? 'true' : undefined}
          data-tall={tall ? 'true' : undefined}
          className={fullscreen ? 'kh-dialog anim-dialog !max-w-none !w-full !h-[100dvh] !max-h-[100dvh] !rounded-none bg-canvas text-ink' : 'kh-dialog anim-dialog'}>
          {!fullscreen && (
            <div className="shrink-0 touch-none flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true" data-sheet-handle {...dragHandlers}>
              <span className="h-1.5 w-12 rounded-full bg-inset" />
            </div>
          )}
          {!useStickyHeader && headerEl}
          <div
            ref={bodyRef}
            className={fullscreen ? 'kh-dialog-body min-h-0 flex-1 !px-4 !py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]' : 'kh-dialog-body min-h-0 flex-1'}
            data-dialog-scroll
            data-sticky-header={useStickyHeader ? 'true' : undefined}
          >
            {useStickyHeader ? (
              <>
                {headerEl}
                <div ref={bodyInnerRef} className="kh-dialog-body-inner">{children}</div>
              </>
            ) : children}
          </div>
          {top !== undefined && top === closeHandler && <UndoRemovalNotice />}
          {footer && <footer className="kh-dialog-footer flex-none">{footer}</footer>}
        </div>
      </div>
      {confirmIntent !== null && unsaved && (
        <Modal
          title={t.confirm.discardTitle}
          onClose={() => setConfirmIntent(null)}
          footer={(
            <div className="flex flex-wrap gap-2">
              <button type="button" className="kh-btn pressable flex-1" onClick={() => setConfirmIntent(null)}>{t.common.cancel}</button>
              <button type="button" className="kh-btn pressable flex-1" data-variant="danger"
                onClick={() => {
                  const intent = confirmIntent;
                  setConfirmIntent(null);
                  if (intent === 'back' && onBackRef.current) {
                    onBackRef.current();
                  } else {
                    onCloseRef.current();
                  }
                }}>
                {t.confirm.discard}
              </button>
              <button type="button" className="kh-btn pressable flex-1" data-variant="solid" disabled={unsaved.canSave === false}
                onClick={() => { setConfirmIntent(null); unsaved.onSave(); }}>
                {t.common.save}
              </button>
            </div>
          )}
        >
          <p className="text-[0.9375rem] leading-relaxed text-muted">{t.confirm.unsavedMsg}</p>
        </Modal>
      )}
    </>,
    host.element,
  );
}

function ConfirmDialog({ pendingConfirm, resolveConfirm }: {
  pendingConfirm: { title: string; message?: string; confirmLabel?: string; danger?: boolean };
  resolveConfirm: (ok: boolean) => void;
}) {
  const { t } = useApp();
  return (
    <Modal title={pendingConfirm.title} onClose={() => resolveConfirm(false)}
      footer={(
        <div className="flex gap-2">
          <button type="button" className="kh-btn pressable flex-1" onClick={() => resolveConfirm(false)}>{t.common.cancel}</button>
          <button type="button" className="kh-btn pressable flex-1" data-variant={pendingConfirm.danger === false ? 'solid' : 'danger'} onClick={() => resolveConfirm(true)}>
            {pendingConfirm.confirmLabel ?? t.common.delete}
          </button>
        </div>
      )}>
      <p className="text-[0.9375rem] leading-relaxed text-muted">{pendingConfirm.message}</p>
    </Modal>
  );
}

/** Host of the promise-based `confirm()` from the app context. */
export function ConfirmHost() {
  const { pendingConfirm, resolveConfirm } = useApp();
  if (!pendingConfirm) return null;
  return <ConfirmDialog pendingConfirm={pendingConfirm} resolveConfirm={resolveConfirm} />;
}
