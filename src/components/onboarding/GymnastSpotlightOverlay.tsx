import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAppState } from '../../context/AppContext';
import { fmt } from '../../utils/search';
import { prefersReducedMotion } from '../../utils/spring';

export interface SpotlightStep {
  targetId?: string;
  targetSelector?: string;
  title: string;
  body: string;
}

export interface GymnastSpotlightOverlayProps {
  open: boolean;
  steps: SpotlightStep[];
  stepIndex?: number;
  onStepChange?: (index: number) => void;
  onClose: () => void;
  onSkip?: () => void;
  tone?: string;
  interactive?: boolean;
  stepLabel?: string;
  positionHint?: 'top' | 'bottom' | 'center' | 'auto';
  footer?: ReactNode;
  showCloseButton?: boolean;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findTarget(step: SpotlightStep | undefined): Element | null {
  if (!step) return null;
  if (step.targetId) {
    const byId = document.querySelector(`[data-tour-id="${step.targetId}"]`);
    if (byId) return byId;
  }
  if (step.targetSelector) {
    return document.querySelector(step.targetSelector);
  }
  return null;
}

export function GymnastSpotlightOverlay({
  open,
  steps,
  stepIndex: controlledStepIndex,
  onStepChange,
  onClose,
  onSkip,
  tone = 'FX',
  interactive = false,
  stepLabel,
  positionHint = 'auto',
  footer,
  showCloseButton = true,
}: GymnastSpotlightOverlayProps) {
  const { t } = useAppState();
  const [internalIndex, setInternalIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardHeight, setCardHeight] = useState(190);
  const panelRef = useRef<HTMLDivElement>(null);

  const isControlled = controlledStepIndex !== undefined;
  const activeIndex = Math.min(Math.max(0, isControlled ? controlledStepIndex : internalIndex), Math.max(0, steps.length - 1));
  const current = steps[activeIndex];

  const setStep = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(0, next), Math.max(0, steps.length - 1));
      if (!isControlled) setInternalIndex(clamped);
      onStepChange?.(clamped);
    },
    [isControlled, onStepChange, steps.length],
  );

  const handleClose = useCallback(() => {
    if (!isControlled) setInternalIndex(0);
    onClose();
  }, [isControlled, onClose]);

  const handleSkip = useCallback(() => {
    if (!isControlled) setInternalIndex(0);
    if (onSkip) onSkip();
    else onClose();
  }, [isControlled, onSkip, onClose]);

  const measure = useCallback(() => {
    if (!open || !current) return;
    if (panelRef.current) {
      const measured = panelRef.current.getBoundingClientRect().height;
      if (measured > 0) setCardHeight(measured);
    }
    const el = findTarget(current);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setRect(null);
      return;
    }
    const pad = 6;
    setRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: r.width + pad * 2,
      height: r.height + pad * 2,
    });
  }, [open, current]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = findTarget(current);
    if (!interactive && el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    }
    const raf = window.requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, interactive, current, footer, measure]);

  useEffect(() => {
    if (!open || interactive) return;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      if (panelRef.current && !panelRef.current.contains(document.activeElement)) {
        panelRef.current.focus({ preventScroll: true });
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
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
  }, [open, interactive, handleClose, handleSkip, activeIndex, steps.length, setStep]);

  if (!open || !current) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const cardWidth = Math.min(352, vw - 24);
  const estHeight = Math.min(Math.max(140, cardHeight), vh - 32);

  let cardTopValue: number | string;
  let cardLeft = Math.max(12, (vw - cardWidth) / 2);

  if (positionHint === 'top') {
    cardTopValue = 'max(12px, calc(env(safe-area-inset-top) + 12px))';
  } else if (positionHint === 'bottom') {
    cardTopValue = Math.max(16, vh - estHeight - 20);
  } else if (positionHint === 'center' || !rect) {
    cardTopValue = Math.max(16, (vh - estHeight) / 2);
  } else {
    const placeBelow = rect.top + rect.height + estHeight + 24 < vh;
    cardTopValue = placeBelow
      ? Math.min(vh - estHeight - 16, rect.top + rect.height + 12)
      : Math.max(12, rect.top - estHeight - 12);
    cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, rect.left + rect.width / 2 - cardWidth / 2));
  }

  const transitionClass = prefersReducedMotion()
    ? ''
    : 'transition-[top,left,width,height,opacity] duration-200';
  const badgeText = stepLabel ?? fmt(t.gymnastTour.stepOf, { n: activeIndex + 1, total: steps.length });

  return createPortal(
    <div
      className={interactive ? 'pointer-events-none fixed inset-0 z-[70]' : 'fixed inset-0 z-[70]'}
      role="dialog"
      aria-modal={interactive ? 'false' : 'true'}
      aria-label={current.title}
      data-no-swipe
    >
      {!interactive && !rect && (
        <div
          className="fixed inset-0"
          style={{ backgroundColor: 'var(--scrim)' }}
          onClick={positionHint === 'center' ? undefined : handleSkip}
        />
      )}

      {rect && (
        <div
          data-tone={tone}
          className={`pointer-events-none fixed rounded-2xl border-2 border-tone-border ${transitionClass}`}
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
        className={`kh-card fixed z-10 space-y-3 p-4 shadow-xl ${interactive ? 'pointer-events-auto' : ''} ${transitionClass}`}
        style={{ top: cardTopValue, left: cardLeft, width: cardWidth }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="kh-tag" data-tone={tone}>
            <span data-tone-ink>{badgeText}</span>
          </span>
          {showCloseButton && (
            <button
              type="button"
              onClick={handleSkip}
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

        {footer ?? (
          <div className="flex items-center justify-between gap-2 pt-1">
            <button type="button" onClick={handleSkip} className="kh-btn pressable" data-size="sm">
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
    </div>,
    document.body,
  );
}
