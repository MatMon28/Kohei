import { AlertTriangle, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAppState } from '../../context/AppContext';
import { fmt } from '../../utils/search';
import { prefersReducedMotion } from '../../utils/spring';

export interface SpotlightStep {
  targetId?: string;
  targetSelector?: string;
  fallbackSelectors?: string[];
  /** When true, picks the last DOM match (useful for topmost stacked modals). */
  matchLast?: boolean;
  title: string;
  body: string;
}

export interface SpotlightSkipConfirm {
  title: string;
  body: string;
  continueLabel: string;
  confirmLabel: string;
}

export interface GymnastSpotlightOverlayProps {
  open: boolean;
  steps: SpotlightStep[];
  stepIndex?: number;
  onStepChange?: (index: number) => void;
  onClose: () => void;
  onSkip?: () => void;
  confirmSkip?: SpotlightSkipConfirm;
  tone?: string;
  interactive?: boolean;
  pulseTarget?: boolean;
  progress?: { current: number; total: number };
  stepLabel?: string;
  positionHint?: 'top' | 'bottom' | 'center' | 'auto';
  footer?: ReactNode | ((helpers: { requestSkip: () => void }) => ReactNode);
  showCloseButton?: boolean;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function queryMatch(selector: string, matchLast: boolean): Element | null {
  if (!matchLast) return document.querySelector(selector);
  const all = document.querySelectorAll(selector);
  return all.length ? all[all.length - 1] : null;
}

function findTarget(
  targetId: string | undefined,
  targetSelector: string | undefined,
  fallbackSelectors: string[] | undefined,
  matchLast = false,
): Element | null {
  if (targetId) {
    const byId = queryMatch(`[data-tour-id="${targetId}"]`, matchLast);
    if (byId) return byId;
  }
  if (targetSelector) {
    const bySel = queryMatch(targetSelector, matchLast);
    if (bySel) return bySel;
  }
  if (fallbackSelectors) {
    for (const sel of fallbackSelectors) {
      const byFallback = queryMatch(sel, matchLast);
      if (byFallback) return byFallback;
    }
  }
  return null;
}

function computeTargetRect(el: Element | null): Rect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  const pad = 6;
  return {
    top: Math.max(4, r.top - pad),
    left: Math.max(4, r.left - pad),
    width: r.width + pad * 2,
    height: r.height + pad * 2,
  };
}

function computeCardLayout(
  rect: Rect | null,
  positionHint: 'top' | 'bottom' | 'center' | 'auto',
  cardHeight: number,
  vw: number,
  vh: number,
): { topValue: string | number; left: number; width: number } {
  const width = Math.min(352, vw - 24);
  const estHeight = Math.min(Math.max(140, cardHeight), vh - 32);
  let topValue: number | string;
  let left = Math.max(12, (vw - width) / 2);

  if (positionHint === 'top') {
    topValue = 'max(12px, calc(env(safe-area-inset-top) + 12px))';
  } else if (positionHint === 'bottom') {
    topValue = Math.max(16, vh - estHeight - 20);
  } else if (positionHint === 'center' || !rect) {
    topValue = Math.max(16, (vh - estHeight) / 2);
  } else {
    const targetCenterY = rect.top + rect.height / 2;
    if (targetCenterY > vh * 0.5) {
      const rawTop = Math.round(rect.top - estHeight - 14);
      topValue = `max(calc(env(safe-area-inset-top) + 12px), ${rawTop}px)`;
    } else {
      const rawTop = Math.round(rect.top + rect.height + 14);
      topValue = Math.max(12, Math.min(vh - estHeight - 16, rawTop));
    }
    left = Math.max(12, Math.min(vw - width - 12, rect.left + rect.width / 2 - width / 2));
  }
  return { topValue, left, width };
}

function blockOutside(e: { preventDefault: () => void; stopPropagation: () => void }): void {
  e.preventDefault();
  e.stopPropagation();
}

export function GymnastSpotlightOverlay({
  open,
  steps,
  stepIndex: controlledStepIndex,
  onStepChange,
  onClose,
  onSkip,
  confirmSkip,
  tone = 'FX',
  interactive = false,
  pulseTarget,
  progress,
  stepLabel,
  positionHint = 'auto',
  footer,
  showCloseButton = true,
}: GymnastSpotlightOverlayProps) {
  const { t } = useAppState();
  const [internalIndex, setInternalIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardHeight, setCardHeight] = useState(190);
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false);

  const portalRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const scrimTopRef = useRef<HTMLDivElement>(null);
  const scrimBottomRef = useRef<HTMLDivElement>(null);
  const scrimLeftRef = useRef<HTMLDivElement>(null);
  const scrimRightRef = useRef<HTMLDivElement>(null);
  const cardHeightRef = useRef(190);
  const rafRef = useRef<number | null>(null);
  const pendingRectRef = useRef<Rect | null>(null);

  const showSkipConfirm = open && Boolean(confirmSkip) && skipConfirmOpen;

  const isControlled = controlledStepIndex !== undefined;
  const activeIndex = Math.min(Math.max(0, isControlled ? controlledStepIndex : internalIndex), Math.max(0, steps.length - 1));
  const current = steps[activeIndex];
  const hasCurrent = Boolean(current);
  const targetId = current?.targetId;
  const targetSelector = current?.targetSelector;
  const matchLast = Boolean(current?.matchLast);
  const fallbackKey = current?.fallbackSelectors?.join('\n') ?? '';

  const setStep = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(0, next), Math.max(0, steps.length - 1));
      if (!isControlled) setInternalIndex(clamped);
      onStepChange?.(clamped);
    },
    [isControlled, onStepChange, steps.length],
  );

  const handleClose = useCallback(() => {
    setSkipConfirmOpen(false);
    if (!isControlled) setInternalIndex(0);
    onClose();
  }, [isControlled, onClose]);

  const handleSkip = useCallback(() => {
    setSkipConfirmOpen(false);
    if (!isControlled) setInternalIndex(0);
    if (onSkip) onSkip();
    else onClose();
  }, [isControlled, onSkip, onClose]);

  const requestSkip = useCallback(() => {
    if (confirmSkip) {
      setSkipConfirmOpen(true);
    } else {
      handleSkip();
    }
  }, [confirmSkip, handleSkip]);

  const syncDomPosition = useCallback((nextRect: Rect | null) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844;

    if (nextRect) {
      const ring = ringRef.current;
      if (ring) {
        ring.style.transition = 'none';
        ring.style.top = `${nextRect.top}px`;
        ring.style.left = `${nextRect.left}px`;
        ring.style.width = `${nextRect.width}px`;
        ring.style.height = `${nextRect.height}px`;
      }
      if (interactive) {
        const top = Math.max(0, Math.min(vh, nextRect.top));
        const left = Math.max(0, Math.min(vw, nextRect.left));
        const right = Math.max(left, Math.min(vw, nextRect.left + nextRect.width));
        const bottom = Math.max(top, Math.min(vh, nextRect.top + nextRect.height));
        const h = Math.max(0, bottom - top);
        if (scrimTopRef.current) scrimTopRef.current.style.height = `${top}px`;
        if (scrimBottomRef.current) scrimBottomRef.current.style.top = `${bottom}px`;
        if (scrimLeftRef.current) {
          scrimLeftRef.current.style.top = `${top}px`;
          scrimLeftRef.current.style.width = `${left}px`;
          scrimLeftRef.current.style.height = `${h}px`;
        }
        if (scrimRightRef.current) {
          scrimRightRef.current.style.top = `${top}px`;
          scrimRightRef.current.style.left = `${right}px`;
          scrimRightRef.current.style.height = `${h}px`;
        }
      }
    }

    const panel = panelRef.current;
    if (panel && positionHint === 'auto') {
      const layout = computeCardLayout(nextRect, positionHint, cardHeightRef.current, vw, vh);
      panel.style.transition = 'none';
      panel.style.top = typeof layout.topValue === 'number' ? `${layout.topValue}px` : layout.topValue;
      panel.style.left = `${layout.left}px`;
    }
  }, [interactive, positionHint]);

  const measure = useCallback((fromScroll = false) => {
    if (!open || !hasCurrent) return;
    if (panelRef.current) {
      const measured = panelRef.current.getBoundingClientRect().height;
      if (measured > 0) {
        cardHeightRef.current = measured;
        if (!fromScroll) {
          setCardHeight((prev) => (Math.abs(prev - measured) < 1 ? prev : measured));
        }
      }
    }
    const fallbacks = fallbackKey ? fallbackKey.split('\n') : undefined;
    const el = findTarget(targetId, targetSelector, fallbacks, matchLast);
    const nextRect = computeTargetRect(el);
    const isNavOrHeader = Boolean(el?.closest('.kh-nav-wrap, header'));
    if (portalRef.current) {
      if (isNavOrHeader) portalRef.current.setAttribute('data-tour-keep-nav', 'true');
      else portalRef.current.removeAttribute('data-tour-keep-nav');
    }

    if (fromScroll) {
      syncDomPosition(nextRect);
      pendingRectRef.current = nextRect;
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          const r = pendingRectRef.current;
          setRect((prev) => {
            if (!r) return prev === null ? prev : null;
            if (
              prev &&
              Math.abs(prev.top - r.top) < 1 &&
              Math.abs(prev.left - r.left) < 1 &&
              Math.abs(prev.width - r.width) < 1 &&
              Math.abs(prev.height - r.height) < 1
            ) {
              return prev;
            }
            return r;
          });
        });
      }
      return;
    }

    setRect((prev) => {
      if (!nextRect) return prev === null ? prev : null;
      if (
        prev &&
        Math.abs(prev.top - nextRect.top) < 1 &&
        Math.abs(prev.left - nextRect.left) < 1 &&
        Math.abs(prev.width - nextRect.width) < 1 &&
        Math.abs(prev.height - nextRect.height) < 1
      ) {
        return prev;
      }
      return nextRect;
    });
  }, [open, hasCurrent, targetId, targetSelector, fallbackKey, matchLast, syncDomPosition]);

  useLayoutEffect(() => {
    if (!open) return;
    const fallbacks = fallbackKey ? fallbackKey.split('\n') : undefined;
    const el = findTarget(targetId, targetSelector, fallbacks, matchLast);
    const isNavOrHeader = Boolean(el?.closest('.kh-nav-wrap, header'));
    if (portalRef.current) {
      if (isNavOrHeader) portalRef.current.setAttribute('data-tour-keep-nav', 'true');
      else portalRef.current.removeAttribute('data-tour-keep-nav');
    }

    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    if (isNavOrHeader) {
      document.dispatchEvent(new Event('kh:overlay-open'));
      if (typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior });
      }
    } else if (
      el &&
      !el.matches('[data-sheet-panel], [data-dialog-scroll]') &&
      !el.closest('[data-dock]') &&
      typeof el.scrollIntoView === 'function'
    ) {
      if (!interactive) {
        el.scrollIntoView({ behavior, block: 'center' });
      } else {
        const r = el.getBoundingClientRect();
        if (r.top < 16 || r.bottom > window.innerHeight - 16) {
          el.scrollIntoView({ behavior, block: 'center' });
        }
      }
    }

    const onScroll = () => measure(true);
    const onResize = () => measure(false);
    const raf = window.requestAnimationFrame(() => measure(false));
    const timer = window.setTimeout(() => measure(false), 120);
    const interval = window.setInterval(() => measure(false), 220);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, interactive, targetId, targetSelector, fallbackKey, matchLast, measure]);

  useEffect(() => {
    if (!open) return;
    if (interactive && !showSkipConfirm) {
      const onInteractiveKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          requestSkip();
        }
      };
      window.addEventListener('keydown', onInteractiveKey);
      return () => window.removeEventListener('keydown', onInteractiveKey);
    }

    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      if (panelRef.current && !panelRef.current.contains(document.activeElement)) {
        panelRef.current.focus({ preventScroll: true });
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showSkipConfirm) setSkipConfirmOpen(false);
        else requestSkip();
      } else if (showSkipConfirm) {
        return;
      } else if (e.key === 'ArrowRight') {
        if (activeIndex + 1 >= steps.length) handleClose();
        else setStep(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        setStep(activeIndex - 1);
      } else if (e.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;
        const stops = Array.from(
          panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'),
        ).filter((el) => el.tabIndex >= 0);
        if (!stops.length) {
          e.preventDefault();
          return;
        }
        const index = stops.indexOf(document.activeElement as HTMLElement);
        if (index === -1 || (e.shiftKey ? index === 0 : index === stops.length - 1)) {
          e.preventDefault();
          stops[e.shiftKey ? stops.length - 1 : 0].focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true });
    };
  }, [open, interactive, showSkipConfirm, handleClose, requestSkip, activeIndex, steps.length, setStep]);

  if (!open || !current) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const { topValue: cardTopValue, left: cardLeft, width: cardWidth } = computeCardLayout(
    rect,
    positionHint,
    cardHeight,
    vw,
    vh,
  );

  const reducedMotion = prefersReducedMotion();
  const fadeClass = reducedMotion ? '' : 'transition-opacity duration-150';
  const shouldPulse = (pulseTarget ?? interactive) && !reducedMotion;
  const pulseClass = shouldPulse ? 'ring-2 ring-tone-border/50 animate-pulse' : '';
  const badgeText = stepLabel ?? fmt(t.gymnastTour.stepOf, { n: activeIndex + 1, total: steps.length });
  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.max(0, (progress.current / progress.total) * 100))
      : null;

  const renderedFooter = typeof footer === 'function' ? footer({ requestSkip }) : footer;

  return createPortal(
    <div
      ref={portalRef}
      className={interactive && !showSkipConfirm ? 'pointer-events-none fixed inset-0 z-[70]' : 'fixed inset-0 z-[70]'}
      role="dialog"
      aria-modal={interactive && !showSkipConfirm ? 'false' : 'true'}
      aria-label={showSkipConfirm && confirmSkip ? confirmSkip.title : current.title}
      data-no-swipe
      data-tour-overlay
      onClick={!interactive || showSkipConfirm ? blockOutside : undefined}
    >
      {showSkipConfirm && confirmSkip ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-auto fixed inset-0"
            style={{ backgroundColor: 'var(--scrim)' }}
            onPointerDown={blockOutside}
            onClick={blockOutside}
          />
          <div
            ref={panelRef}
            tabIndex={-1}
            data-tone="PB"
            data-no-swipe
            data-tour-skip-confirm
            className={`kh-card pointer-events-auto fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 space-y-3 p-4 shadow-xl ${fadeClass}`}
            style={{ width: cardWidth }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2.5">
              <span
                data-tone="PB"
                className="grid size-8 flex-none place-items-center rounded-xl border border-tone-border bg-tone-soft text-tone-ink"
              >
                <AlertTriangle size={16} data-tone-ink />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-sm font-extrabold text-ink">{confirmSkip.title}</h3>
                <p className="text-xs leading-relaxed text-muted">{confirmSkip.body}</p>
              </div>
            </div>
            <div className="flex flex-col gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setSkipConfirmOpen(false)}
                className="kh-btn pressable w-full justify-center"
                data-size="sm"
                data-variant="solid"
              >
                {confirmSkip.continueLabel}
              </button>
              <button
                type="button"
                onClick={handleSkip}
                className="kh-btn pressable w-full justify-center"
                data-size="sm"
                data-variant="danger"
              >
                {confirmSkip.confirmLabel}
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          {interactive && rect ? (() => {
            const top = Math.max(0, Math.min(vh, rect.top));
            const left = Math.max(0, Math.min(vw, rect.left));
            const right = Math.max(left, Math.min(vw, rect.left + rect.width));
            const bottom = Math.max(top, Math.min(vh, rect.top + rect.height));
            const h = Math.max(0, bottom - top);
            const scrimStyle = { backgroundColor: 'var(--scrim)' };
            return (
              <>
                <div
                  ref={scrimTopRef}
                  aria-hidden="true"
                  className="pointer-events-auto fixed left-0 right-0 top-0"
                  style={{ ...scrimStyle, height: top }}
                  onPointerDown={blockOutside}
                  onClick={blockOutside}
                />
                <div
                  ref={scrimBottomRef}
                  aria-hidden="true"
                  className="pointer-events-auto fixed bottom-0 left-0 right-0"
                  style={{ ...scrimStyle, top: bottom }}
                  onPointerDown={blockOutside}
                  onClick={blockOutside}
                />
                <div
                  ref={scrimLeftRef}
                  aria-hidden="true"
                  className="pointer-events-auto fixed left-0"
                  style={{ ...scrimStyle, top, width: left, height: h }}
                  onPointerDown={blockOutside}
                  onClick={blockOutside}
                />
                <div
                  ref={scrimRightRef}
                  aria-hidden="true"
                  className="pointer-events-auto fixed right-0"
                  style={{ ...scrimStyle, top, left: right, height: h }}
                  onPointerDown={blockOutside}
                  onClick={blockOutside}
                />
              </>
            );
          })() : (!rect && (
            <div
              aria-hidden="true"
              className="pointer-events-auto fixed inset-0"
              style={{ backgroundColor: 'var(--scrim)' }}
              onPointerDown={blockOutside}
              onClick={blockOutside}
            />
          ))}

          {rect && (
            <div
              ref={ringRef}
              data-tone={tone}
              className={`pointer-events-none fixed rounded-2xl border-2 border-tone-border ${pulseClass} ${fadeClass}`}
              style={{
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
                boxShadow: interactive ? undefined : '0 0 0 9999px var(--scrim)',
              }}
            />
          )}

          <div
            ref={panelRef}
            tabIndex={-1}
            data-tone={tone}
            data-no-swipe
            className={`kh-card fixed z-10 space-y-3 p-4 shadow-xl ${interactive ? 'pointer-events-auto' : ''} ${fadeClass}`}
            style={{ top: cardTopValue, left: cardLeft, width: cardWidth }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="kh-tag flex-none" data-tone={tone}>
                  <span data-tone-ink>{badgeText}</span>
                </span>
                {progressPct !== null && (
                  <div
                    className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-inset"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={progress?.total}
                    aria-valuenow={progress?.current}
                  >
                    <div
                      className={`h-full rounded-full bg-tone ${reducedMotion ? '' : 'transition-[width] duration-200'}`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}
              </div>
              {showCloseButton && (
                <button
                  type="button"
                  onClick={requestSkip}
                  className="kh-mini-btn pressable !size-7"
                  aria-label={t.common.close}
                  title={t.common.close}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-ink">{current.title}</h3>
              <p className="text-xs leading-relaxed text-muted">{current.body}</p>
            </div>

            {renderedFooter ?? (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button type="button" onClick={requestSkip} className="kh-btn pressable" data-size="sm">
                  {t.gymnastTour.skip}
                </button>
                <div className="flex items-center gap-1.5">
                  {activeIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => setStep(activeIndex - 1)}
                      className="kh-btn pressable"
                      data-size="sm"
                    >
                      <ChevronLeft size={14} /> {t.gymnastTour.back}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (activeIndex + 1 >= steps.length) handleClose();
                      else setStep(activeIndex + 1);
                    }}
                    className="kh-btn pressable"
                    data-size="sm"
                    data-variant="solid"
                  >
                    <span>{activeIndex + 1 >= steps.length ? t.common.done : t.gymnastTour.next}</span>
                    {activeIndex + 1 < steps.length && <ChevronRight size={14} />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
