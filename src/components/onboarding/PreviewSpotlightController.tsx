import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppState, useAppUi } from '../../context/AppContext';
import { buildPreviewState, PREVIEW_COP_ROUTINE_ID } from '../../data/previewState';
import { loadLocale } from '../../i18n/loader';
import type { Apparatus } from '../../types';
import { todayKey } from '../../utils/dates';
import { resetExpandedTiles, setTileExpanded } from '../../utils/expandedStore';
import { weekStartOf } from '../../utils/planning';
import {
  isCoachPreviewSection,
  type PreviewChildMessage,
  type PreviewConfig,
  type PreviewSyncMessage,
} from '../../utils/previewMode';
import { prefersReducedMotion } from '../../utils/spring';

interface SpotlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function isRectVisibleInViewport(rect: DOMRect): boolean {
  return rect.width > 4 && rect.height > 4 && rect.right > 4 && rect.left < window.innerWidth - 4;
}

function findVisibleTarget(selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const matches = document.querySelectorAll<HTMLElement>(selector);
    for (const el of matches) {
      if (isRectVisibleInViewport(el.getBoundingClientRect())) return el;
    }
  }
  return null;
}

function targetSelectorsFor(section: PreviewConfig['section'], slide: number, primaryAp: Apparatus): string[] {
  if (slide >= 3) return [];
  switch (section) {
    case 'g-train':
      if (slide === 0) return ['.kh-dock', '[data-tour-id="training-apparatus-list"]'];
      if (slide === 1) return ['[role="dialog"] .grid:has(.kh-verdict-lg)', '[role="dialog"] .kh-verdict-lg', '[role="dialog"]'];
      return ['[data-tour-id="header-focus-btn"]', 'header'];
    case 'g-dscore':
      if (slide === 0) return ['[role="dialog"] [data-preview-target="dscore-card"]', '[role="dialog"]'];
      if (slide === 1) return ['[role="dialog"] [data-dialog-scroll] .kh-card', '[role="dialog"] [data-dialog-scroll]'];
      return ['[role="dialog"] [data-preview-target="routine-elements"]', '[role="dialog"]'];
    case 'g-planprep':
      if (slide === 0) return ['[data-tour-id="gymnast-plan-first-day"]', '[data-tour-id="gymnast-plan-days"]'];
      if (slide === 1) return ['[data-tour-id="gymnast-prep-first-category"]', '[data-tour-id="gymnast-prep-categories"]'];
      return ['[role="dialog"] [data-dialog-scroll]', '[role="dialog"]'];
    case 'g-compstats':
      if (slide === 0) return ['main .kh-card'];
      if (slide === 1) return [`main .kh-card [data-tone="${primaryAp}"]`, 'main .kh-card'];
      return ['[data-tour-id="stats-primary-card"]', '[data-tour-id="stats-filters"]'];
    case 'c-session':
      if (slide === 0) return ['[data-tour-id="coach-training-rotations"]', '[data-tour-id="coach-training-groups"]'];
      if (slide === 1) return ['#coach-tile-attendance', '[data-tour-id="coach-training-attendance"]'];
      return ['.kh-dock', '[data-tour-id="coach-training-groups"]'];
    case 'c-schedule':
      if (slide === 0) return ['[data-tour-id="coach-schedule-grid"]'];
      if (slide === 1) return ['[data-tour-id="coach-schedule-controls"]', '[data-tour-id="coach-schedule-day"]'];
      return ['[role="dialog"] [data-dialog-scroll]', '.kh-dock'];
    case 'c-music':
      if (slide === 0) return ['[data-tour-id="coach-music-list"]'];
      if (slide === 1) return ['[data-tour-id="coach-music-search"]', '[data-tour-id="coach-music-list"]'];
      return ['[role="dialog"] [data-dialog-scroll]', '[role="dialog"]'];
    case 'c-groups':
      if (slide === 0) return ['[data-tour-id="coach-groups-list"]'];
      if (slide === 1) return ['[data-tour-id="coach-plan-days"]', '[data-tour-id="coach-plan-week"]'];
      return ['[data-tour-id="coach-stats-cards"]'];
  }
}

function expandTileIfCollapsed(selector: string): void {
  const el = findVisibleTarget([selector]);
  if (!el) return;
  const trigger = el.querySelector<HTMLButtonElement>('button[aria-expanded="false"]');
  if (trigger) trigger.click();
}

function padRect(rect: DOMRect): SpotlightRect {
  const pad = 5;
  const inset = 6;
  const left = Math.max(inset, Math.round(rect.left - pad));
  const top = Math.max(inset, Math.round(rect.top - pad));
  const right = Math.min(window.innerWidth - inset, Math.round(rect.right + pad));
  const bottom = Math.min(window.innerHeight - inset, Math.round(rect.bottom + pad));
  return {
    left,
    top,
    width: Math.max(24, right - left),
    height: Math.max(24, bottom - top),
  };
}

/**
 * Mounted ONLY when Kohei boots in `?preview=` mode inside PwaInstallScreen's phone frames.
 * Receives live sync messages from the parent landing page, drives the real app to each step's
 * tab/modal/tile state, and renders a non-blocking 4-panel spotlight cutout over the real UI.
 */
export function PreviewSpotlightController({ initial }: { initial: PreviewConfig }) {
  const { state, mutate, replaceState } = useAppState();
  const { setActiveTab, setTrainingPlanSummaryOpen, modals, openModal, closeModal } = useAppUi();

  const [config, setConfig] = useState<PreviewConfig>(initial);
  const [spotRect, setSpotRect] = useState<SpotlightRect | null>(null);
  const [stateVersion, setStateVersion] = useState(0);

  const stateRef = useRef(state);
  const modalsRef = useRef(modals);
  const configRef = useRef(config);
  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => { modalsRef.current = modals; }, [modals]);
  useEffect(() => { configRef.current = config; }, [config]);

  const closeAllModals = useCallback(() => {
    for (const m of modalsRef.current) closeModal(m.id);
  }, [closeModal]);

  const postToParent = useCallback((msg: PreviewChildMessage) => {
    if (window.parent === window) return;
    try {
      window.parent.postMessage(msg, window.location.origin);
    } catch { /* ignore cross-origin or detached frames */ }
  }, []);

  // Announce readiness to the parent landing frame once mounted.
  useEffect(() => {
    postToParent({ type: 'kh-preview-ready', section: initial.section });
  }, [initial.section, postToParent]);

  // Listen for live sync messages (lang, mode, discipline, program, slide) without reloading the iframe.
  useEffect(() => {
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as Partial<PreviewSyncMessage> | null;
      if (!data || data.type !== 'kh-preview-sync') return;
      const prev = configRef.current;
      const next: PreviewConfig = {
        section: prev.section,
        lang: data.lang === 'it' ? 'it' : 'en',
        mode: data.mode === 'dark' ? 'dark' : 'light',
        discipline: data.discipline === 'WAG' ? 'WAG' : 'MAG',
        program: data.program === 'FGI_GOLD' || data.program === 'FGI_SILVER' ? data.program : 'COP',
        slide: typeof data.slide === 'number' ? Math.max(0, Math.min(3, Math.floor(data.slide))) : prev.slide,
      };
      setConfig(next);

      const needsStateRebuild =
        next.lang !== prev.lang ||
        (!isCoachPreviewSection(prev.section) && (next.discipline !== prev.discipline || next.program !== prev.program));

      if (needsStateRebuild) {
        void (async () => {
          await loadLocale(next.lang);
          const rebuilt = await buildPreviewState(next);
          resetExpandedTiles();
          replaceState(rebuilt, { skipPersist: true });
          setStateVersion((v) => v + 1);
        })();
      } else if (next.mode !== prev.mode) {
        mutate((cur) => ({
          ...cur,
          settings: { ...cur.settings, theme: 'classic', colorMode: next.mode },
        }));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [mutate, replaceState]);

  const { section, slide, discipline } = config;

  // Drive the real Kohei app into the exact tab/modal/tile state for the current slide.
  useEffect(() => {
    const primaryAp: Apparatus = discipline === 'MAG' ? 'FX' : 'BB';
    const curState = stateRef.current;
    const today = todayKey();
    const timers: number[] = [];

    const later = (ms: number, fn: () => void) => {
      timers.push(window.setTimeout(fn, ms));
    };

    switch (section) {
      case 'g-train': {
        setActiveTab('training');
        setTrainingPlanSummaryOpen(false);
        setTileExpanded(`training:${primaryAp}`, true);
        if (slide === 1) {
          closeAllModals();
          later(40, () => openModal({ type: 'log', apparatus: primaryAp, date: today }));
        } else {
          closeAllModals();
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        break;
      }
      case 'g-dscore': {
        setActiveTab('routines');
        setTileExpanded(`routines:${primaryAp}`, true);
        closeAllModals();
        if (slide === 0 || slide === 2) {
          later(50, () => {
            openModal({ type: 'routine', routineId: PREVIEW_COP_ROUTINE_ID, apparatus: primaryAp });
            if (slide === 2) {
              later(240, () => {
                const el = findVisibleTarget(['[role="dialog"] [data-preview-target="routine-elements"]']);
                el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
              });
            }
          });
        } else if (slide === 1) {
          later(50, () => openModal({ type: 'copBrowser', apparatus: primaryAp }));
        } else {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        break;
      }
      case 'g-planprep': {
        closeAllModals();
        if (slide === 0 || slide >= 3) {
          setActiveTab('plan');
          window.scrollTo({ top: 0, behavior: 'auto' });
        } else if (slide === 1) {
          setActiveTab('prep');
          const firstCat = curState.prepCategories[0];
          if (firstCat) setTileExpanded(`prep:${firstCat.id}`, true);
          window.scrollTo({ top: 0, behavior: 'auto' });
        } else if (slide === 2) {
          setActiveTab('prep');
          const firstPlan = curState.prepPlans.find((p) => !p.isArchived);
          if (firstPlan) {
            later(60, () => openModal({ type: 'prepLog', categoryId: firstPlan.categoryId, planId: firstPlan.id, date: today }));
          }
        }
        break;
      }
      case 'g-compstats': {
        closeAllModals();
        if (slide === 0 || slide === 1 || slide >= 3) {
          setActiveTab('competition');
          window.scrollTo({ top: 0, behavior: 'auto' });
          if (slide === 1) {
            later(220, () => {
              const eventBtn = findVisibleTarget([`main .kh-card button[data-tone="${primaryAp}"]`]);
              if (eventBtn && eventBtn.getAttribute('aria-expanded') !== 'true') eventBtn.click();
            });
          }
        } else if (slide === 2) {
          setActiveTab('stats');
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        break;
      }
      case 'c-session': {
        closeAllModals();
        setActiveTab('training');
        if (slide === 0) {
          window.scrollTo({ top: 0, behavior: 'auto' });
          later(180, () => expandTileIfCollapsed('#coach-tile-rotations'));
        } else if (slide === 1) {
          later(180, () => expandTileIfCollapsed('#coach-tile-attendance'));
        } else {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        break;
      }
      case 'c-schedule': {
        closeAllModals();
        setActiveTab('schedule');
        if (slide === 2) {
          const firstGroup = curState.coachGroups[0];
          later(80, () => openModal({
            type: 'coachSharePlan',
            groupId: firstGroup?.id,
            weekStart: weekStartOf(today, curState.settings.weekStartsOnMonday),
          }));
        }
        break;
      }
      case 'c-music': {
        closeAllModals();
        setActiveTab('music');
        if (slide === 0 || slide >= 3) {
          later(200, () => expandTileIfCollapsed('[data-tour-id="coach-music-list"] .kh-tile'));
        } else if (slide === 2) {
          const firstAssign = curState.coachMusicAssignments.find((a) => !a.archived);
          if (firstAssign) {
            later(80, () => openModal({ type: 'musicTrim', assignmentId: firstAssign.id }));
          }
        }
        break;
      }
      case 'c-groups': {
        closeAllModals();
        if (slide === 0 || slide >= 3) {
          setActiveTab('groups');
          later(200, () => expandTileIfCollapsed('[data-tour-id="coach-groups-list"] .kh-tile'));
        } else if (slide === 1) {
          setActiveTab('plan');
          window.scrollTo({ top: 0, behavior: 'auto' });
        } else if (slide === 2) {
          setActiveTab('stats');
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        break;
      }
    }

    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [section, slide, discipline, stateVersion, setActiveTab, setTrainingPlanSummaryOpen, openModal, closeAllModals]);

  // Measure and track the spotlight target DOMRect live.
  useEffect(() => {
    if (slide >= 3) return;
    const primaryAp: Apparatus = discipline === 'MAG' ? 'FX' : 'BB';
    const selectors = targetSelectorsFor(section, slide, primaryAp);
    let scrolledOnce = false;
    let rafId = 0;

    const measure = () => {
      const target = findVisibleTarget(selectors);
      if (!target) {
        setSpotRect(null);
        return;
      }
      const rect = target.getBoundingClientRect();
      if (!scrolledOnce && (rect.top < 20 || rect.bottom > window.innerHeight - 20)) {
        scrolledOnce = true;
        target.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'center',
        });
      }
      setSpotRect(padRect(target.getBoundingClientRect()));
    };

    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    const settles = [60, 220, 420, 700].map((ms) => window.setTimeout(schedule, ms));
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    schedule();

    return () => {
      cancelAnimationFrame(rafId);
      for (const id of settles) window.clearTimeout(id);
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
    };
  }, [section, slide, discipline, stateVersion]);

  if (config.slide >= 3 || !spotRect) return null;

  const { left, top, width, height } = spotRect;
  const rightEdge = left + width;
  const bottomEdge = top + height;

  return createPortal(
    <div className="kh-preview-spotlight-layer" aria-hidden="true">
      <div className="kh-preview-scrim" style={{ left: 0, top: 0, right: 0, height: `${top}px` }} />
      <div className="kh-preview-scrim" style={{ left: 0, top: `${bottomEdge}px`, right: 0, bottom: 0 }} />
      <div className="kh-preview-scrim" style={{ left: 0, top: `${top}px`, width: `${left}px`, height: `${height}px` }} />
      <div className="kh-preview-scrim" style={{ left: `${rightEdge}px`, top: `${top}px`, right: 0, height: `${height}px` }} />
      <div
        className="kh-preview-ring"
        style={{ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }}
      >
        <span className="kh-preview-ring-badge tabular-nums">{config.slide + 1}</span>
      </div>
    </div>,
    document.body,
  );
}
