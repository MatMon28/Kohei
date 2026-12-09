import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
  getToggleHoldTooltip,
  installToggleIconHold,
  subscribeToggleHoldTooltip,
} from '../../utils/toggleIconHold';

const VIEWPORT_EDGE_PAD = 12;
const TOP_FLIP_THRESHOLD = 56;
const TOOLTIP_GAP = 10;

const getServerSnapshot = () => null;

/**
 * Floating pill tooltip shown after holding a `[data-toggle-hold-label]` icon toggle for ~350 ms.
 * Positioned above the control (flipping below near the top edge) and styled via `.kh-hold-tooltip`.
 */
export function ToggleIconTooltip() {
  const tooltip = useSyncExternalStore(
    subscribeToggleHoldTooltip,
    getToggleHoldTooltip,
    getServerSnapshot,
  );
  const wrapperRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);

  useEffect(() => installToggleIconHold(), []);

  const centerX = tooltip ? tooltip.rect.left + tooltip.rect.width / 2 : 0;

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const pill = pillRef.current;
    if (!tooltip || !wrapper || !pill) return;

    const viewportWidth = window.innerWidth;
    if (viewportWidth <= 0) return;

    const halfWidth = pill.getBoundingClientRect().width / 2;
    const minLeft = Math.min(viewportWidth / 2, VIEWPORT_EDGE_PAD + halfWidth);
    const maxLeft = Math.max(viewportWidth / 2, viewportWidth - VIEWPORT_EDGE_PAD - halfWidth);
    const clamped = Math.min(Math.max(centerX, minLeft), maxLeft);
    wrapper.style.left = `${clamped}px`;
  }, [tooltip, centerX]);

  if (!tooltip || typeof document === 'undefined') return null;

  const flipBelow = tooltip.rect.top < TOP_FLIP_THRESHOLD;
  const top = flipBelow ? tooltip.rect.bottom + TOOLTIP_GAP : tooltip.rect.top - TOOLTIP_GAP;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0;
  const initialLeft =
    viewportWidth > 0
      ? Math.min(Math.max(centerX, VIEWPORT_EDGE_PAD), Math.max(VIEWPORT_EDGE_PAD, viewportWidth - VIEWPORT_EDGE_PAD))
      : centerX;

  return createPortal(
    <div
      ref={wrapperRef}
      role="tooltip"
      className="fixed z-[80] pointer-events-none"
      style={{
        left: `${initialLeft}px`,
        top: `${top}px`,
        transform: flipBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
      }}
    >
      <div
        ref={pillRef}
        data-tone={tooltip.tone}
        className="kh-hold-tooltip anim-pop max-w-[calc(100vw-24px)] truncate"
      >
        {tooltip.label}
      </div>
    </div>,
    document.body,
  );
}
