import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { prefersReducedMotion } from './spring';

interface RelRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const MIN_WIDTH_DELTA_PX = 12;
const MAX_VERTICAL_SHIFT_PX = 320;
const FALLBACK_DURATION_MS = 240;
const FALLBACK_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

function measureRelRect(el: HTMLElement): RelRect | null {
  const parent = el.parentElement;
  if (!parent) return null;
  const er = el.getBoundingClientRect();
  const pr = parent.getBoundingClientRect();
  if (er.width <= 0 || er.height <= 0) return null;
  return {
    left: er.left - pr.left,
    top: er.top - pr.top,
    width: er.width,
    height: er.height,
  };
}

function parseCssMs(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith('ms')) {
    const n = Number.parseFloat(trimmed.slice(0, -2));
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  if (trimmed.endsWith('s')) {
    const n = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(n) && n >= 0 ? n * 1000 : null;
  }
  return null;
}

function stripInteractiveAndDuplicateIds(root: HTMLElement): void {
  root.removeAttribute('id');
  root.removeAttribute('data-tour-id');
  root.setAttribute('aria-hidden', 'true');
  root.setAttribute('data-tile-resize-ghost', 'true');
  root.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  root.querySelectorAll('[data-tour-id]').forEach((node) => node.removeAttribute('data-tour-id'));
  root.querySelectorAll('.kh-collapse').forEach((node) => node.remove());
}

/**
 * Smoothly resizes a 2-column grid tile when it transitions from full-width (`col-span-2`)
 * back into a half-row compressed grid card (`col-span-1`), shrinking uniformly from its outer
 * corner toward its final left or right column slot without squishing text or border radii.
 */
export function useTileCollapseResize(
  ref: RefObject<HTMLElement | null>,
  options: {
    isGridCard: boolean;
    expanded: boolean;
  },
): void {
  const { isGridCard, expanded } = options;
  const prevIsGridCardRef = useRef(isGridCard);
  const fullRectRef = useRef<RelRect | null>(null);
  const wasExpandedRef = useRef(expanded);
  const cleanupRef = useRef<(() => void) | null>(null);

  // Track settled full-width geometry while expanded or spanning full width.
  useEffect(() => {
    wasExpandedRef.current = expanded;
  }, [expanded]);

  useEffect(() => {
    if (isGridCard) return undefined;
    const el = ref.current;
    if (!el) return undefined;

    const record = () => {
      const next = measureRelRect(el);
      if (next) fullRectRef.current = next;
    };

    record();

    const onPointerDown = () => record();
    el.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => record());
      ro.observe(el);
    }

    return () => {
      el.removeEventListener('pointerdown', onPointerDown, true);
      ro?.disconnect();
    };
  }, [ref, isGridCard, expanded]);

  // On transition from full-width -> half-row grid card, play the uniform box-resize animation.
  useLayoutEffect(() => {
    const prevIsGridCard = prevIsGridCardRef.current;
    prevIsGridCardRef.current = isGridCard;

    cleanupRef.current?.();
    cleanupRef.current = null;

    if (prevIsGridCard || !isGridCard) return undefined;

    const first = fullRectRef.current;
    const wasExpanded = wasExpandedRef.current;
    fullRectRef.current = null;

    const el = ref.current;
    if (!el || !first || prefersReducedMotion()) return undefined;

    const last = measureRelRect(el);
    if (!last || first.width - last.width < MIN_WIDTH_DELTA_PX) return undefined;

    const ghost = el.cloneNode(true) as HTMLElement;
    if (typeof ghost.animate !== 'function') return undefined;

    stripInteractiveAndDuplicateIds(ghost);

    const dx = first.left - last.left;
    const rawDy = first.top - last.top;
    const clampedDy = Math.max(-MAX_VERTICAL_SHIFT_PX, Math.min(MAX_VERTICAL_SHIFT_PX, rawDy));
    const viewportCap = typeof window !== 'undefined' && window.innerHeight > 0
      ? Math.max(last.height * 2.4, window.innerHeight * 0.65)
      : first.height;
    const startHeight = Math.min(first.height, viewportCap);

    const cs = getComputedStyle(document.documentElement);
    const duration = parseCssMs(cs.getPropertyValue('--dur-surface')) ?? FALLBACK_DURATION_MS;
    const easing = cs.getPropertyValue('--ease-soft').trim() || FALLBACK_EASING;
    if (duration <= 0) return undefined;

    // `position: absolute` inside `el` anchors to the padding box; offset by border widths so
    // `ghost`'s border box aligns pixel-for-pixel with `el` across all themes (e.g. Pop 2px / Today 1.5px).
    const elStyle = getComputedStyle(el);
    const borderLeft = Number.parseFloat(elStyle.borderLeftWidth) || 0;
    const borderTop = Number.parseFloat(elStyle.borderTopWidth) || 0;

    const prevOverflow = el.style.overflow;
    const prevZIndex = el.style.zIndex;
    const prevVisibility = el.style.visibility;
    const zIndex = wasExpanded ? '25' : '20';

    ghost.style.position = 'absolute';
    ghost.style.margin = '0';
    ghost.style.pointerEvents = 'none';
    ghost.style.visibility = 'visible';
    ghost.style.overflow = 'hidden';
    ghost.style.boxSizing = 'border-box';
    ghost.style.zIndex = zIndex;

    el.style.overflow = 'visible';
    el.style.zIndex = zIndex;
    el.style.visibility = 'hidden';
    el.appendChild(ghost);

    let finished = false;
    let anim: Animation | null = null;

    const restore = () => {
      if (finished) return;
      finished = true;
      if (anim) {
        anim.onfinish = null;
        anim.oncancel = null;
        anim.cancel();
        anim = null;
      }
      if (ghost.parentNode === el) el.removeChild(ghost);
      el.style.overflow = prevOverflow;
      el.style.zIndex = prevZIndex;
      el.style.visibility = prevVisibility;
    };

    anim = ghost.animate(
      [
        {
          left: `${dx - borderLeft}px`,
          top: `${clampedDy - borderTop}px`,
          width: `${first.width}px`,
          height: `${startHeight}px`,
        },
        {
          left: `${-borderLeft}px`,
          top: `${-borderTop}px`,
          width: `${last.width}px`,
          height: `${last.height}px`,
        },
      ],
      { duration, easing, fill: 'none' },
    );

    anim.onfinish = restore;
    anim.oncancel = restore;
    cleanupRef.current = restore;

    return () => {
      restore();
      if (cleanupRef.current === restore) cleanupRef.current = null;
    };
  }, [ref, isGridCard]);
}
