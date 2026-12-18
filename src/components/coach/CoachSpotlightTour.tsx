import { ChevronLeft, ChevronRight, Info, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp, useAppUi } from '../../context/AppContext';
import { TAB_TONE } from '../../data/apparatus';
import { patchUiState, readUiState } from '../../storage/uiState';
import type { CoachTabId } from '../../types';
import { prefersReducedMotion } from '../../utils/spring';

export interface CoachTourStep {
  targetId: string;
  title: string;
  body: string;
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
  const tone = TAB_TONE[tab];

  const validSteps = steps;
  const current = validSteps[stepIndex];

  const measure = useCallback(() => {
    if (!isActive || !current) return;
    const el = document.querySelector(`[data-tour-id="${current.targetId}"]`);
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
      top: Math.max(8, r.top - pad),
      left: Math.max(8, r.left - pad),
      width: r.width + pad * 2,
      height: r.height + pad * 2,
    });
  }, [isActive, current]);

  const handleClose = useCallback(() => {
    setStepIndex(0);
    onClose();
  }, [onClose]);

  useLayoutEffect(() => {
    if (!isActive) return;
    const el = current ? document.querySelector(`[data-tour-id="${current.targetId}"]`) : null;
    if (el && typeof el.scrollIntoView === 'function') {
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
  }, [isActive, current, measure]);

  const panelRef = useRef<HTMLDivElement>(null);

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
        if (stepIndex + 1 >= validSteps.length) handleClose();
        else setStepIndex((i) => i + 1);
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
  }, [isActive, handleClose, stepIndex, validSteps.length]);

  if (!isActive || !current) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const placeBelow = !rect || rect.top + rect.height + 210 < vh;
  const cardTop = rect
    ? placeBelow
      ? Math.min(vh - 210, rect.top + rect.height + 12)
      : Math.max(12, rect.top - 196)
    : Math.max(80, vh / 2 - 100);
  const cardWidth = Math.min(340, vw - 24);
  const cardLeft = rect
    ? Math.max(12, Math.min(vw - cardWidth - 12, rect.left + rect.width / 2 - cardWidth / 2))
    : Math.max(12, (vw - cardWidth) / 2);

  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={current.title} data-no-swipe>
      {/* Backdrop click closes/skips or keeps focus */}
      {!rect && <div className="fixed inset-0" style={{ backgroundColor: 'var(--scrim)' }} onClick={handleClose} />}

      {/* Cutout Spotlight Ring */}
      {rect && (
        <div
          data-tone={tone}
          className="pointer-events-none fixed rounded-2xl border-2 border-tone-border transition-[top,left,width,height,opacity] duration-200"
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
        className="kh-card fixed z-10 space-y-3 p-4 shadow-xl transition-[top,left,width,height,opacity] duration-200"
        style={{ top: cardTop, left: cardLeft, width: cardWidth }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="kh-tag" data-tone={tone}>
            {stepIndex + 1} / {validSteps.length}
          </span>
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
            {stepIndex > 0 && (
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
                if (stepIndex + 1 >= validSteps.length) handleClose();
                else setStepIndex((i) => i + 1);
              }}
              className="kh-btn pressable"
              data-size="sm"
              data-variant="solid"
            >
              <span>{stepIndex + 1 >= validSteps.length ? t.common.done : t.common.next}</span>
              {stepIndex + 1 < validSteps.length && <ChevronRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
