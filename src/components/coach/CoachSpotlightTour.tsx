import { ChevronLeft, ChevronRight, Info, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp, useAppUi } from '../../context/AppContext';
import { TAB_TONE } from '../../data/apparatus';
import { patchUiState, readUiState } from '../../storage/uiState';
import type { CoachTabId } from '../../types';
import { prefersReducedMotion } from '../../utils/spring';

export interface CoachTourStep {
  targetId?: string;
  targetSelector?: string;
  fallbackSelectors?: string[];
  title: string;
  body: string;
}

function findTarget(
  step: Pick<CoachTourStep, 'targetId' | 'targetSelector' | 'fallbackSelectors'>,
): Element | null {
  if (step.targetId) {
    const byId = document.querySelector(`[data-tour-id="${step.targetId}"]`);
    if (byId) return byId;
  }
  if (step.targetSelector) {
    const bySel = document.querySelector(step.targetSelector);
    if (bySel) return bySel;
  }
  if (step.fallbackSelectors) {
    for (const sel of step.fallbackSelectors) {
      const byFallback = document.querySelector(sel);
      if (byFallback) return byFallback;
    }
  }
  return null;
}

const tourListeners = new Set<() => void>();

export function triggerCoachTour() {
  for (const fn of tourListeners) fn();
}

export function useCoachPageTour(tab: CoachTabId, enabled = true) {
  const { activeTab } = useAppUi();
  const [seenLocally, setSeenLocally] = useState(() =>
    (readUiState().seenCoachTours ?? []).includes(tab),
  );
  const [manualOpen, setManualOpen] = useState(false);

  const markSeen = useCallback(() => {
    const prev = readUiState().seenCoachTours ?? [];
    if (!prev.includes(tab)) {
      patchUiState({ seenCoachTours: [...prev, tab] });
    }
    setSeenLocally(true);
  }, [tab]);

  const startTour = useCallback(() => setManualOpen(true), []);
  const closeTour = useCallback(() => {
    markSeen();
    setManualOpen(false);
  }, [markSeen]);

  useEffect(() => {
    if (activeTab !== tab) return;
    tourListeners.add(startTour);
    return () => {
      tourListeners.delete(startTour);
    };
  }, [activeTab, tab, startTour]);

  const open = manualOpen || (enabled && activeTab === tab && !seenLocally);

  return { open, startTour, closeTour };
}

export function CoachInfoButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="kh-icon-btn pressable !size-8 flex-none border border-line bg-card text-muted hover:text-ink"
    >
      <Info size={16} />
    </button>
  );
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function CoachSpotlightTour({
  tab,
  open,
  steps,
  onClose,
}: {
  tab: CoachTabId;
  open: boolean;
  steps: CoachTourStep[];
  onClose: () => void;
}) {
  const { t, activeTab } = useApp();
  const isActive = open && activeTab === tab;
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardHeight, setCardHeight] = useState(190);
  const panelRef = useRef<HTMLDivElement>(null);
  const tone = TAB_TONE[tab];

  const validSteps = steps;
  const activeIndex = Math.min(Math.max(0, stepIndex), Math.max(0, validSteps.length - 1));
  const current = validSteps[activeIndex];
  const hasCurrent = Boolean(current);
  const targetId = current?.targetId;
  const targetSelector = current?.targetSelector;
  const fallbackKey = current?.fallbackSelectors?.join('\n') ?? '';

  const measure = useCallback(() => {
    if (!isActive || !hasCurrent) return;
    if (panelRef.current) {
      const measured = panelRef.current.getBoundingClientRect().height;
      if (measured > 0) {
        setCardHeight((prev) => (Math.abs(prev - measured) < 1 ? prev : measured));
      }
    }
    const fallbackSelectors = fallbackKey ? fallbackKey.split('\n') : undefined;
    const el = findTarget({ targetId, targetSelector, fallbackSelectors });
    if (!el) {
      setRect((prev) => (prev === null ? prev : null));
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setRect((prev) => (prev === null ? prev : null));
      return;
    }
    const pad = 6;
    const nextRect: Rect = {
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: r.width + pad * 2,
      height: r.height + pad * 2,
    };
    setRect((prev) => {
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
  }, [isActive, hasCurrent, targetId, targetSelector, fallbackKey]);

  const handleClose = useCallback(() => {
    setStepIndex(0);
    onClose();
  }, [onClose]);

  useLayoutEffect(() => {
    if (!isActive) return;
    const fallbackSelectors = fallbackKey ? fallbackKey.split('\n') : undefined;
    const el = findTarget({ targetId, targetSelector, fallbackSelectors });
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    }
    const raf = window.requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 120);
    const interval = window.setInterval(measure, 220);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [isActive, targetId, targetSelector, fallbackKey, measure]);

  useEffect(() => {
    if (!isActive) return;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      if (panelRef.current && !panelRef.current.contains(document.activeElement)) {
        panelRef.current.focus({ preventScroll: true });
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.key === 'ArrowRight') {
        if (activeIndex + 1 >= validSteps.length) handleClose();
        else setStepIndex((i) => Math.min(validSteps.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1));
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
  }, [isActive, handleClose, activeIndex, validSteps.length]);

  if (!isActive || !current) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const cardWidth = Math.min(352, vw - 24);
  const estHeight = Math.min(Math.max(140, cardHeight), vh - 32);

  let cardTopValue: number | string;
  let cardLeft = Math.max(12, (vw - cardWidth) / 2);

  if (!rect) {
    cardTopValue = Math.max(16, (vh - estHeight) / 2);
  } else {
    const targetCenterY = rect.top + rect.height / 2;
    if (targetCenterY > vh * 0.5) {
      const rawTop = Math.round(rect.top - estHeight - 14);
      cardTopValue = `max(calc(env(safe-area-inset-top) + 12px), ${rawTop}px)`;
    } else {
      const rawTop = Math.round(rect.top + rect.height + 14);
      cardTopValue = Math.max(12, Math.min(vh - estHeight - 16, rawTop));
    }
    cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, rect.left + rect.width / 2 - cardWidth / 2));
  }

  const reducedMotion = prefersReducedMotion();
  const transitionClass = reducedMotion
    ? ''
    : 'transition-[top,left,width,height,opacity] duration-200';
  const pulseClass = reducedMotion ? '' : 'ring-2 ring-tone-border/50 animate-pulse';
  const progressPct =
    validSteps.length > 0
      ? Math.min(100, Math.max(0, ((activeIndex + 1) / validSteps.length) * 100))
      : 0;

  return createPortal(
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={current.title} data-no-swipe>
      {/* Backdrop click closes/skips or keeps focus */}
      {!rect && (
        <div
          aria-hidden="true"
          className="fixed inset-0"
          style={{ backgroundColor: 'var(--scrim)' }}
          onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
        />
      )}

      {/* Cutout Spotlight Ring */}
      {rect && (
        <div
          data-tone={tone}
          className={`pointer-events-none fixed rounded-2xl border-2 border-tone-border ${pulseClass} ${transitionClass}`}
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: '0 0 0 9999px var(--scrim)',
          }}
        />
      )}

      {/* Floating Callout Card */}
      <div
        ref={panelRef}
        tabIndex={-1}
        data-tone={tone}
        data-no-swipe
        className={`kh-card fixed z-10 space-y-3 p-4 shadow-xl ${transitionClass}`}
        style={{ top: cardTopValue, left: cardLeft, width: cardWidth }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="kh-tag flex-none" data-tone={tone}>
              <span data-tone-ink>
                {activeIndex + 1} / {validSteps.length}
              </span>
            </span>
            <div
              className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-inset"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={validSteps.length}
              aria-valuenow={activeIndex + 1}
            >
              <div
                className={`h-full rounded-full bg-tone ${reducedMotion ? '' : 'transition-[width] duration-200'}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="kh-mini-btn pressable !size-7"
            aria-label={t.common.close}
            title={t.common.close}
          >
            <X size={14} />
          </button>
        </div>

        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-ink">{current.title}</h3>
          <p className="text-xs leading-relaxed text-muted">{current.body}</p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button type="button" onClick={handleClose} className="kh-btn pressable" data-size="sm">
            {t.coach.tour.skip}
          </button>
          <div className="flex items-center gap-1.5">
            {activeIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="kh-btn pressable"
                data-size="sm"
              >
                <ChevronLeft size={14} /> {t.common.back}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (activeIndex + 1 >= validSteps.length) handleClose();
                else setStepIndex((i) => Math.min(validSteps.length - 1, i + 1));
              }}
              className="kh-btn pressable"
              data-size="sm"
              data-variant="solid"
            >
              <span>{activeIndex + 1 >= validSteps.length ? t.common.done : t.common.next}</span>
              {activeIndex + 1 < validSteps.length && <ChevronRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
