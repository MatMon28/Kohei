import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

export interface SwipeModeOption<T extends string> {
  value: T;
  label: string;
}

export interface SwipeModePagerProps<T extends string> {
  options: SwipeModeOption<T>[];
  value: T;
  onChange: (next: T) => void;
  label: string;
  disabled?: boolean;
  hidePill?: boolean;
  pillHiddenVisual?: boolean;
  renderPane: (mode: T, isActive: boolean) => ReactNode;
  className?: string;
}

interface DragState {
  id: number;
  startX: number;
  startY: number;
  startTime: number;
  width: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  locked: boolean;
}

/**
 * Swipe tuning matching PageSwiper: starts following the finger after 6 px, follows 0.9x,
 * and a short drag (~14 % of width, 44–72 px) or light flick switches the mode.
 */
const LOCK_DISTANCE = 6;
const LOCK_RATIO = 1.1;
const FOLLOW = 0.9;
const COMMIT_MIN = 44;
const COMMIT_MAX = 72;
const COMMIT_RATIO = 0.14;
const FLICK_SPEED = 0.22; // px / ms
const FLICK_MIN = 24;

const commitDistance = (width: number) => Math.min(COMMIT_MAX, Math.max(COMMIT_MIN, width * COMMIT_RATIO));

export function SwipeModePager<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled = false,
  hidePill = false,
  pillHiddenVisual = false,
  renderPane,
  className = '',
}: SwipeModePagerProps<T>) {
  const activeIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const viewportRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const blockClickRef = useRef(false);
  const blockClickTimerRef = useRef<number | null>(null);

  const latestRef = useRef({ options, activeIndex, disabled, onChange });
  useLayoutEffect(() => {
    latestRef.current = { options, activeIndex, disabled, onChange };
  });

  const setDraggingAttrs = useCallback((dragging: boolean) => {
    const val = dragging ? 'true' : null;
    if (railRef.current) {
      if (val) railRef.current.setAttribute('data-dragging', val);
      else railRef.current.removeAttribute('data-dragging');
    }
    if (pillRef.current) {
      if (val) pillRef.current.setAttribute('data-dragging', val);
      else pillRef.current.removeAttribute('data-dragging');
    }
  }, []);

  const applyProgress = useCallback((progress: number) => {
    if (railRef.current) {
      railRef.current.style.transform = `translate3d(${-progress * 100}%, 0, 0)`;
    }
    if (indicatorRef.current) {
      indicatorRef.current.style.transform = `translate3d(${progress * 100}%, 0, 0)`;
    }
  }, []);

  // Keep transforms synced synchronously when activeIndex or pill visibility changes outside a drag.
  useLayoutEffect(() => {
    if (!dragRef.current) {
      setDraggingAttrs(false);
      applyProgress(activeIndex);
    }
  }, [activeIndex, hidePill, applyProgress, setDraggingAttrs]);

  useEffect(() => () => {
    if (blockClickTimerRef.current !== null) window.clearTimeout(blockClickTimerRef.current);
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const armClickBlock = () => {
      blockClickRef.current = true;
      if (blockClickTimerRef.current !== null) window.clearTimeout(blockClickTimerRef.current);
      blockClickTimerRef.current = window.setTimeout(() => {
        blockClickRef.current = false;
        blockClickTimerRef.current = null;
      }, 150);
    };

    const cancelDrag = () => {
      const g = dragRef.current;
      dragRef.current = null;
      setDraggingAttrs(false);
      if (g?.locked) applyProgress(latestRef.current.activeIndex);
    };

    const down = (event: PointerEvent) => {
      blockClickRef.current = false;
      if (blockClickTimerRef.current !== null) {
        window.clearTimeout(blockClickTimerRef.current);
        blockClickTimerRef.current = null;
      }
      const { disabled: isDisabled, options: opts } = latestRef.current;
      if (isDisabled || opts.length <= 1 || event.isPrimary === false) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const target = event.target;
      if (target instanceof Element) {
        const blocker = target.closest('input, textarea, select, [data-no-swipe], [data-preset-strip]');
        if (blocker && viewport.contains(blocker)) return;
      }
      dragRef.current = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: event.timeStamp,
        width: viewport.clientWidth || 1,
        lastX: event.clientX,
        lastTime: event.timeStamp,
        velocity: 0,
        locked: false,
      };
    };

    const move = (event: PointerEvent) => {
      const g = dragRef.current;
      if (!g || g.id !== event.pointerId) return;
      const dx = event.clientX - g.startX;
      const dy = event.clientY - g.startY;
      if (!g.locked) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
          dragRef.current = null;
          return;
        }
        if (Math.abs(dx) < LOCK_DISTANCE || Math.abs(dx) < Math.abs(dy) * LOCK_RATIO) return;
        g.locked = true;
        blockClickRef.current = true;
        setDraggingAttrs(true);
        try {
          viewport.setPointerCapture(event.pointerId);
        } catch { /* pointer capture not supported or already released */ }
      }
      if (event.cancelable) event.preventDefault();

      const dt = event.timeStamp - g.lastTime;
      if (dt > 0) g.velocity = (event.clientX - g.lastX) / dt;
      g.lastX = event.clientX;
      g.lastTime = event.timeStamp;

      const { activeIndex: curIdx, options: opts } = latestRef.current;
      const maxIndex = opts.length - 1;
      const pull = dx - Math.sign(dx) * LOCK_DISTANCE;
      let progress = curIdx - (pull * FOLLOW) / g.width;
      if (progress < 0) progress *= 0.25;
      else if (progress > maxIndex) progress = maxIndex + (progress - maxIndex) * 0.25;
      applyProgress(progress);
    };

    const up = (event: PointerEvent) => {
      const g = dragRef.current;
      if (!g || g.id !== event.pointerId) return;
      dragRef.current = null;
      if (!g.locked) return;

      armClickBlock();
      setDraggingAttrs(false);
      try {
        if (viewport.hasPointerCapture(event.pointerId)) {
          viewport.releasePointerCapture(event.pointerId);
        }
      } catch { /* ignore */ }

      const { activeIndex: curIdx, options: opts, onChange: notifyChange } = latestRef.current;
      const dx = event.clientX - g.startX;
      const distance = Math.abs(dx);
      const averageSpeed = distance / Math.max(1, event.timeStamp - g.startTime);
      const velocity = event.timeStamp - g.lastTime < 120 ? Math.abs(g.velocity) : 0;
      const cross =
        distance > commitDistance(g.width) ||
        (distance > Math.max(FLICK_MIN, g.width * 0.06) && (velocity > FLICK_SPEED || averageSpeed > FLICK_SPEED));

      let nextIndex = curIdx;
      if (cross && dx < 0 && curIdx < opts.length - 1) nextIndex = curIdx + 1;
      else if (cross && dx > 0 && curIdx > 0) nextIndex = curIdx - 1;

      applyProgress(nextIndex);
      if (nextIndex !== curIdx) {
        notifyChange(opts[nextIndex].value);
      }
    };

    const lost = (event: PointerEvent) => {
      if (event.type === 'lostpointercapture' && event.target !== viewport) return;
      if (dragRef.current?.id === event.pointerId) cancelDrag();
    };

    const click = (event: MouseEvent) => {
      if (blockClickRef.current && event.detail !== 0) {
        event.preventDefault();
        event.stopPropagation();
        blockClickRef.current = false;
      }
    };

    const consumePan = (event: TouchEvent) => {
      if (dragRef.current?.locked && event.touches.length === 1 && event.cancelable) {
        event.preventDefault();
      }
    };

    viewport.addEventListener('pointerdown', down);
    viewport.addEventListener('touchmove', consumePan, { passive: false });
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', lost);
    viewport.addEventListener('lostpointercapture', lost);
    window.addEventListener('blur', cancelDrag);
    viewport.addEventListener('click', click, true);

    return () => {
      viewport.removeEventListener('pointerdown', down);
      viewport.removeEventListener('touchmove', consumePan);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', lost);
      viewport.removeEventListener('lostpointercapture', lost);
      window.removeEventListener('blur', cancelDrag);
      viewport.removeEventListener('click', click, true);
      dragRef.current = null;
    };
  }, [applyProgress, setDraggingAttrs]);

  const count = Math.max(1, options.length);

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      {!hidePill && (
        <div
          ref={pillRef}
          role="group"
          aria-label={label}
          className={`kh-mode-pill ${pillHiddenVisual ? 'pointer-events-none opacity-0' : ''}`}
        >
          <div
            ref={indicatorRef}
            className="kh-mode-pill-indicator"
            aria-hidden="true"
            style={{
              width: `calc((100% - 0.5rem) / ${count})`,
            }}
          />
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => {
                  if (!disabled && opt.value !== value) onChange(opt.value);
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      <div
        ref={viewportRef}
        className="min-h-0 flex-1 overflow-x-hidden touch-pan-y select-none"
      >
        <div
          ref={railRef}
          className="kh-swipe-rail"
        >
          {options.map((opt) => {
            const isActive = opt.value === value;
            return (
              <div
                key={opt.value}
                className="kh-swipe-pane"
                aria-hidden={!isActive}
              >
                {renderPane(opt.value, isActive)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
