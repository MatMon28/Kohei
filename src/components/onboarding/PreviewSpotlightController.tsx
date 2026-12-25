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

interface SpotlightGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
  borderRadius: string;
  badgeInside: boolean;
}

interface SpotSpec {
  /** Ordered selector candidates; first visible element wins. */
  selectors: string[];
  /** Optional sibling/related selectors whose visible bounds are unioned with the primary match. */
  unionWith?: string[];
  /** Padding around target bounds in px. */
  pad?: number;
  /** How to scroll target into view when initially entering the slide. */
  scrollBlock?: 'center' | 'start' | 'none';
  /** Clip page targets below sticky header/nav and above floating dock. */
  clipToChrome?: boolean;
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.closest('[aria-hidden="true"], [inert]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width <= 4 || r.height <= 4) return false;
  const visibleW = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
  if (visibleW < Math.min(r.width * 0.6, 40)) return false;
  return window.getComputedStyle(el).visibility !== 'hidden';
}

function findVisibleTarget(selectors: readonly string[], root: ParentNode = document): HTMLElement | null {
  for (const selector of selectors) {
    const matches = root.querySelectorAll<HTMLElement>(selector);
    for (const el of matches) {
      if (isElementVisible(el)) return el;
    }
  }
  return null;
}

function getSpotSpec(section: PreviewConfig['section'], slide: number, primaryAp: Apparatus): SpotSpec | null {
  if (slide >= 3) return null;
  switch (section) {
    case 'g-train':
      if (slide === 0) {
        return { selectors: ['.kh-dock'], pad: 4, scrollBlock: 'none', clipToChrome: false };
      }
      if (slide === 1) {
        return {
          selectors: ['[role="dialog"] [data-tour-id="log-nailed-btn"]'],
          unionWith: [
            '[role="dialog"] [data-tour-id="log-missed-btn"]',
            '[role="dialog"] [data-tour-id="log-attempt-strip"]',
          ],
          pad: 6,
          scrollBlock: 'center',
          clipToChrome: false,
        };
      }
      return {
        selectors: ['[data-tour-id="header-focus-btn"]'],
        pad: 5,
        scrollBlock: 'none',
        clipToChrome: false,
      };

    case 'g-dscore':
      if (slide === 0) {
        return {
          selectors: ['[role="dialog"] [data-preview-target="dscore-card"]'],
          pad: 4,
          scrollBlock: 'center',
          clipToChrome: false,
        };
      }
      if (slide === 1) {
        return {
          selectors: [
            '[role="dialog"] [data-dialog-scroll] .grid.grid-cols-1 > :first-child',
            '[role="dialog"] [data-dialog-scroll] .kh-card',
          ],
          pad: 4,
          scrollBlock: 'center',
          clipToChrome: false,
        };
      }
      return {
        selectors: ['[role="dialog"] [data-preview-target="routine-elements"] li:nth-child(1)'],
        unionWith: ['[role="dialog"] [data-preview-target="routine-elements"] li:nth-child(2)'],
        pad: 5,
        scrollBlock: 'start',
        clipToChrome: false,
      };

    case 'g-planprep':
      if (slide === 0) {
        return { selectors: ['[data-tour-id="gymnast-plan-first-day"]'], pad: 4, scrollBlock: 'center' };
      }
      if (slide === 1) {
        return { selectors: ['[data-tour-id="gymnast-prep-first-category"]'], pad: 4, scrollBlock: 'start' };
      }
      return {
        selectors: ['[role="dialog"] [data-dialog-scroll] .kh-soft'],
        unionWith: ['[role="dialog"] [data-dialog-scroll] .kh-soft + *'],
        pad: 5,
        scrollBlock: 'start',
        clipToChrome: false,
      };

    case 'g-compstats':
      if (slide === 0) {
        return { selectors: ['main .kh-card'], pad: 4, scrollBlock: 'start' };
      }
      if (slide === 1) {
        return { selectors: [`main .kh-card [data-tone="${primaryAp}"]`], pad: 4, scrollBlock: 'center' };
      }
      return { selectors: ['[data-tour-id="stats-primary-card"]'], pad: 4, scrollBlock: 'start' };

    case 'c-session':
      if (slide === 0) {
        return { selectors: ['#coach-tile-rotations', '[data-tour-id="coach-training-rotations"]'], pad: 4, scrollBlock: 'start' };
      }
      if (slide === 1) {
        return { selectors: ['#coach-tile-attendance', '[data-tour-id="coach-training-attendance"]'], pad: 4, scrollBlock: 'center' };
      }
      return { selectors: ['.kh-dock'], pad: 4, scrollBlock: 'none', clipToChrome: false };

    case 'c-schedule':
      if (slide === 0) {
        return { selectors: ['[data-tour-id="coach-schedule-grid"]'], pad: 4, scrollBlock: 'start' };
      }
      if (slide === 1) {
        return { selectors: ['[data-tour-id="coach-schedule-controls"]'], pad: 4, scrollBlock: 'start' };
      }
      return { selectors: ['[role="dialog"] .kh-dialog-footer'], pad: 4, scrollBlock: 'none', clipToChrome: false };

    case 'c-music':
      if (slide === 0) {
        return { selectors: ['[data-tour-id="coach-music-list"] .kh-tile'], pad: 4, scrollBlock: 'start' };
      }
      if (slide === 1) {
        return { selectors: ['[data-tour-id="coach-music-search"]'], pad: 4, scrollBlock: 'start' };
      }
      return {
        selectors: [
          '[role="dialog"] .kh-dialog-body-inner > div > :first-child',
          '[role="dialog"] [data-dialog-scroll] > div > :first-child',
        ],
        pad: 5,
        scrollBlock: 'start',
        clipToChrome: false,
      };

    case 'c-groups':
      if (slide === 0) {
        return { selectors: ['[data-tour-id="coach-groups-list"] .kh-tile'], pad: 4, scrollBlock: 'start' };
      }
      if (slide === 1) {
        return { selectors: ['[data-tour-id="coach-plan-days"] > :first-child'], pad: 4, scrollBlock: 'center' };
      }
      return { selectors: ['[data-tour-id="coach-stats-cards"] > :first-child'], pad: 4, scrollBlock: 'start' };
  }
}

function getStickyChromeBounds(): { minTop: number; maxBottom: number } {
  const vh = window.innerHeight;
  let minTop = 8;
  const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
  const header = document.querySelector<HTMLElement>('header');
  for (const el of [header, nav]) {
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.height > 8 && r.bottom > 0 && r.bottom < vh * 0.45 && window.getComputedStyle(el).opacity !== '0') {
      minTop = Math.max(minTop, Math.round(r.bottom + 6));
    }
  }
  let maxBottom = vh - 8;
  const dock = document.querySelector<HTMLElement>('.kh-dock');
  if (dock) {
    const dr = dock.getBoundingClientRect();
    if (dr.height > 8 && dr.top > vh * 0.5 && dr.top < vh - 4) {
      maxBottom = Math.min(maxBottom, Math.round(dr.top - 6));
    }
  }
  return { minTop, maxBottom };
}

function computeTargetRadius(el: HTMLElement, rect: DOMRect, pad: number, isUnion: boolean): string {
  if (isUnion) return 'calc(var(--inner-radius) + 4px)';
  const raw = window.getComputedStyle(el).borderTopLeftRadius;
  const px = Number.parseFloat(raw);
  if (!Number.isFinite(px) || px <= 0) return 'calc(var(--inner-radius) + 2px)';
  const halfMin = Math.min(rect.width, rect.height) / 2;
  if (raw.includes('%') || px >= halfMin - 2) return '9999px';
  return `${Math.round(px + pad)}px`;
}

function scrollTargetIntoViewInstant(el: HTMLElement, spec: SpotSpec): void {
  if (spec.scrollBlock === 'none') return;
  const scroller = el.closest<HTMLElement>('[data-dialog-scroll]');
  const r = el.getBoundingClientRect();

  if (scroller) {
    const sr = scroller.getBoundingClientRect();
    const margin = 12;
    const fitsTop = r.top >= sr.top + margin;
    const fitsBottom = r.bottom <= sr.bottom - margin;
    if (!fitsTop || !fitsBottom) {
      const delta = spec.scrollBlock === 'start'
        ? (r.top - sr.top - margin)
        : ((r.top + r.bottom) / 2 - (sr.top + sr.bottom) / 2);
      scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
    }
    return;
  }

  const { minTop, maxBottom } = getStickyChromeBounds();
  const fitsTop = r.top >= minTop + 4;
  const fitsBottom = r.bottom <= maxBottom - 4;
  if (!fitsTop || !fitsBottom) {
    const delta = spec.scrollBlock === 'start'
      ? (r.top - minTop - 6)
      : ((r.top + r.bottom) / 2 - (minTop + maxBottom) / 2);
    window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'auto' });
  }
}

function measureSpotGeometry(spec: SpotSpec): { el: HTMLElement; geo: SpotlightGeometry } | null {
  const el = findVisibleTarget(spec.selectors);
  if (!el) return null;

  const pad = spec.pad ?? 4;
  const primaryRect = el.getBoundingClientRect();
  let left = primaryRect.left;
  let top = primaryRect.top;
  let right = primaryRect.right;
  let bottom = primaryRect.bottom;
  let isUnion = false;

  if (spec.unionWith?.length) {
    const dialogRoot = el.closest('[role="dialog"]') ?? document;
    for (const sel of spec.unionWith) {
      const extra = findVisibleTarget([sel], dialogRoot);
      if (!extra || extra === el) continue;
      const er = extra.getBoundingClientRect();
      left = Math.min(left, er.left);
      top = Math.min(top, er.top);
      right = Math.max(right, er.right);
      bottom = Math.max(bottom, er.bottom);
      isUnion = true;
    }
  }

  left -= pad;
  top -= pad;
  right += pad;
  bottom += pad;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let clipLeft = 4;
  let clipRight = vw - 4;
  let clipTop = 4;
  let clipBottom = vh - 4;

  const scroller = el.closest<HTMLElement>('[data-dialog-scroll]');
  if (scroller) {
    const sr = scroller.getBoundingClientRect();
    clipLeft = Math.max(clipLeft, sr.left + 2);
    clipRight = Math.min(clipRight, sr.right - 2);
    clipTop = Math.max(clipTop, sr.top + 2);
    clipBottom = Math.min(clipBottom, sr.bottom - 2);
  } else if (spec.clipToChrome !== false && el.closest('main')) {
    const { minTop, maxBottom } = getStickyChromeBounds();
    clipTop = Math.max(clipTop, minTop);
    clipBottom = Math.min(clipBottom, maxBottom);
  }

  const finalLeft = Math.max(clipLeft, left);
  const finalRight = Math.min(clipRight, right);
  const finalTop = Math.max(clipTop, top);
  const finalBottom = Math.min(clipBottom, bottom);
  const width = finalRight - finalLeft;
  const height = finalBottom - finalTop;
  if (width < 16 || height < 16) return null;

  return {
    el,
    geo: {
      left: Math.round(finalLeft),
      top: Math.round(finalTop),
      width: Math.round(width),
      height: Math.round(height),
      borderRadius: computeTargetRadius(el, primaryRect, pad, isUnion),
      badgeInside: finalTop < 16,
    },
  };
}

function expandTileIfCollapsed(selector: string): boolean {
  const el = findVisibleTarget([selector]);
  if (!el) return false;
  const trigger = el.querySelector<HTMLButtonElement>('button[aria-expanded="false"]');
  if (trigger) {
    trigger.click();
    return true;
  }
  return Boolean(el.querySelector('button[aria-expanded="true"]'));
}

/**
 * Mounted ONLY when Kohei boots in `?preview=` mode inside PwaInstallScreen's phone frames.
 * Drives the real app to each slide's tab/modal/tile state and tracks targets synchronously
 * via direct DOM refs (zero CSS position transitions, zero scroll lag, scroll-container clipping).
 */
export function PreviewSpotlightController({ initial }: { initial: PreviewConfig }) {
  const { state, mutate, replaceState } = useAppState();
  const { setActiveTab, setTrainingPlanSummaryOpen, modals, openModal, closeModal } = useAppUi();

  const [config, setConfig] = useState<PreviewConfig>(initial);
  const [stateVersion, setStateVersion] = useState(0);

  const stateRef = useRef(state);
  const modalsRef = useRef(modals);
  const configRef = useRef(config);
  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => { modalsRef.current = modals; }, [modals]);
  useEffect(() => { configRef.current = config; }, [config]);

  const layerRef = useRef<HTMLDivElement>(null);
  const scrimTopRef = useRef<HTMLDivElement>(null);
  const scrimBottomRef = useRef<HTMLDivElement>(null);
  const scrimLeftRef = useRef<HTMLDivElement>(null);
  const scrimRightRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);

  const closeAllModals = useCallback(() => {
    for (const m of modalsRef.current) closeModal(m.id);
  }, [closeModal]);

  const postToParent = useCallback((msg: PreviewChildMessage) => {
    if (window.parent === window) return;
    try {
      window.parent.postMessage(msg, window.location.origin);
    } catch { /* ignore cross-origin or detached frames */ }
  }, []);

  useEffect(() => {
    postToParent({ type: 'kh-preview-ready', section: initial.section });
  }, [initial.section, postToParent]);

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
      if (
        next.lang === prev.lang &&
        next.mode === prev.mode &&
        next.discipline === prev.discipline &&
        next.program === prev.program &&
        next.slide === prev.slide
      ) {
        return;
      }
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

    const tryUntil = (fn: () => boolean, attempts = 8, stepMs = 45) => {
      let left = attempts;
      const tick = () => {
        if (fn() || left <= 0) return;
        left -= 1;
        later(stepMs, tick);
      };
      later(16, tick);
    };

    switch (section) {
      case 'g-train': {
        setActiveTab('training');
        setTrainingPlanSummaryOpen(false);
        setTileExpanded(`training:${primaryAp}`, true);
        if (slide === 1) {
          closeAllModals();
          later(16, () => openModal({ type: 'log', apparatus: primaryAp, date: today }));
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
          later(16, () => openModal({ type: 'routine', routineId: PREVIEW_COP_ROUTINE_ID, apparatus: primaryAp }));
        } else if (slide === 1) {
          later(16, () => openModal({ type: 'copBrowser', apparatus: primaryAp }));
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
            later(16, () => openModal({ type: 'prepLog', categoryId: firstPlan.categoryId, planId: firstPlan.id, date: today }));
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
            tryUntil(() => {
              const eventBtn = findVisibleTarget([`main .kh-card button[data-tone="${primaryAp}"]`]);
              if (!eventBtn) return false;
              if (eventBtn.getAttribute('aria-expanded') !== 'true') eventBtn.click();
              return true;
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
        setTileExpanded('coach-tr:rotations', true);
        setTileExpanded('coach-tr:attendance', true);
        if (slide === 0 || slide >= 2) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        break;
      }
      case 'c-schedule': {
        closeAllModals();
        setActiveTab('schedule');
        if (slide === 2) {
          const firstGroup = curState.coachGroups[0];
          later(16, () => openModal({
            type: 'coachSharePlan',
            groupId: firstGroup?.id,
            weekStart: weekStartOf(today, curState.settings.weekStartsOnMonday),
          }));
        } else {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        break;
      }
      case 'c-music': {
        closeAllModals();
        setActiveTab('music');
        if (slide === 0 || slide >= 3) {
          window.scrollTo({ top: 0, behavior: 'auto' });
          tryUntil(() => expandTileIfCollapsed('[data-tour-id="coach-music-list"] .kh-tile'));
        } else if (slide === 1) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        } else if (slide === 2) {
          const firstAssign = curState.coachMusicAssignments.find((a) => !a.archived);
          if (firstAssign) {
            later(16, () => openModal({ type: 'musicTrim', assignmentId: firstAssign.id }));
          }
        }
        break;
      }
      case 'c-groups': {
        closeAllModals();
        if (slide === 0 || slide >= 3) {
          setActiveTab('groups');
          window.scrollTo({ top: 0, behavior: 'auto' });
          tryUntil(() => expandTileIfCollapsed('[data-tour-id="coach-groups-list"] .kh-tile'));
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

  // Zero-lag direct-DOM spotlight tracker: synchronous on scroll/resize, rAF-coalesced on
  // ResizeObserver/MutationObserver (strictly ignoring mutations inside the spotlight overlay itself),
  // plus a short 60fps settle loop during slide transitions to follow modal & collapse animations seamlessly.
  useEffect(() => {
    const primaryAp: Apparatus = discipline === 'MAG' ? 'FX' : 'BB';
    const spec = getSpotSpec(section, slide, primaryAp);
    if (!spec) return;

    const layer = layerRef.current;
    if (layer) layer.style.opacity = '0';

    let scrolledForTarget = false;
    let observedTarget: HTMLElement | null = null;
    let rafLoopId = 0;
    let pendingSyncRafId = 0;
    let lastVisible = false;
    let lastGeo: SpotlightGeometry | null = null;

    const hideOverlay = () => {
      lastGeo = null;
      if (!lastVisible) return;
      lastVisible = false;
      if (layerRef.current) layerRef.current.style.opacity = '0';
    };

    const applyGeometry = (geo: SpotlightGeometry) => {
      if (
        lastVisible &&
        lastGeo &&
        lastGeo.left === geo.left &&
        lastGeo.top === geo.top &&
        lastGeo.width === geo.width &&
        lastGeo.height === geo.height &&
        lastGeo.borderRadius === geo.borderRadius &&
        lastGeo.badgeInside === geo.badgeInside
      ) {
        return;
      }
      lastGeo = geo;
      const rightEdge = geo.left + geo.width;
      const bottomEdge = geo.top + geo.height;
      const topEl = scrimTopRef.current;
      const bottomEl = scrimBottomRef.current;
      const leftEl = scrimLeftRef.current;
      const rightEl = scrimRightRef.current;
      const ringEl = ringRef.current;
      const badgeEl = badgeRef.current;

      if (topEl) topEl.style.height = `${geo.top}px`;
      if (bottomEl) bottomEl.style.top = `${bottomEdge}px`;
      if (leftEl) {
        leftEl.style.top = `${geo.top}px`;
        leftEl.style.width = `${geo.left}px`;
        leftEl.style.height = `${geo.height}px`;
      }
      if (rightEl) {
        rightEl.style.top = `${geo.top}px`;
        rightEl.style.left = `${rightEdge}px`;
        rightEl.style.height = `${geo.height}px`;
      }
      if (ringEl) {
        ringEl.style.left = `${geo.left}px`;
        ringEl.style.top = `${geo.top}px`;
        ringEl.style.width = `${geo.width}px`;
        ringEl.style.height = `${geo.height}px`;
        ringEl.style.borderRadius = geo.borderRadius;
      }
      if (badgeEl) {
        const nextInside = geo.badgeInside ? 'true' : 'false';
        if (badgeEl.getAttribute('data-badge-inside') !== nextInside) {
          badgeEl.setAttribute('data-badge-inside', nextInside);
        }
      }
      if (!lastVisible) {
        lastVisible = true;
        if (layerRef.current) layerRef.current.style.opacity = '1';
      }
    };

    const syncDom = (allowAutoScroll: boolean) => {
      if (allowAutoScroll && !scrolledForTarget) {
        const candidate = findVisibleTarget(spec.selectors);
        if (candidate) {
          scrolledForTarget = true;
          scrollTargetIntoViewInstant(candidate, spec);
        }
      }
      const result = measureSpotGeometry(spec);
      if (!result) {
        hideOverlay();
        return;
      }
      if (resizeObserver && observedTarget !== result.el) {
        resizeObserver.disconnect();
        resizeObserver.observe(result.el);
        observedTarget = result.el;
      }
      applyGeometry(result.geo);
    };

    const scheduleSync = () => {
      if (pendingSyncRafId) return;
      pendingSyncRafId = window.requestAnimationFrame(() => {
        pendingSyncRafId = 0;
        syncDom(false);
      });
    };

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(scheduleSync)
      : null;

    const isInternalMutation = (record: MutationRecord): boolean => {
      const overlay = layerRef.current;
      if (!overlay) return false;
      if (overlay.contains(record.target)) return true;
      if (record.type === 'childList') {
        const changed: Node[] = [...record.addedNodes, ...record.removedNodes];
        if (changed.length > 0 && changed.every((node) => node === overlay || overlay.contains(node))) {
          return true;
        }
      }
      return false;
    };

    const onScroll = () => syncDom(false);
    const onResize = () => syncDom(false);

    // Track animations (modal slide-up, tile expand, tab swipe) at native frame rate for 850ms.
    const settleUntil = performance.now() + 850;
    const tick = () => {
      syncDom(true);
      if (performance.now() < settleUntil) {
        rafLoopId = window.requestAnimationFrame(tick);
      } else {
        rafLoopId = 0;
      }
    };

    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    const mutationObserver = new MutationObserver((records) => {
      if (records.some((record) => !isInternalMutation(record))) {
        scheduleSync();
      }
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true, attributes: true });
    rafLoopId = window.requestAnimationFrame(tick);

    return () => {
      if (rafLoopId) window.cancelAnimationFrame(rafLoopId);
      if (pendingSyncRafId) window.cancelAnimationFrame(pendingSyncRafId);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, [section, slide, discipline, stateVersion]);

  if (slide >= 3) return null;

  return createPortal(
    <div ref={layerRef} className="kh-preview-spotlight-layer" aria-hidden="true">
      <div ref={scrimTopRef} className="kh-preview-scrim" style={{ left: 0, top: 0, right: 0, height: 0 }} />
      <div ref={scrimBottomRef} className="kh-preview-scrim" style={{ left: 0, top: 0, right: 0, bottom: 0 }} />
      <div ref={scrimLeftRef} className="kh-preview-scrim" style={{ left: 0, top: 0, width: 0, height: 0 }} />
      <div ref={scrimRightRef} className="kh-preview-scrim" style={{ left: 0, top: 0, right: 0, height: 0 }} />
      <div ref={ringRef} className="kh-preview-ring">
        <span ref={badgeRef} className="kh-preview-ring-badge tabular-nums">{slide + 1}</span>
      </div>
    </div>,
    document.body,
  );
}
