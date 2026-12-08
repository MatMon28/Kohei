import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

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
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  velocityX: number;
  lock: 'none' | 'x' | 'y';
}

const DEADZONE_PX = 10;
const LOCK_RATIO = 1.15;
const SWIPE_RATIO = 0.22;
const FLICK_VELOCITY = 0.35;
const FLICK_MIN_PX = 20;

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

  // Keep transforms synced when activeIndex changes from outside (e.g. pill tap or external mode switch).
  useEffect(() => {
    if (!dragRef.current) {
      setDraggingAttrs(false);
      applyProgress(activeIndex);
    }
  }, [activeIndex, applyProgress, setDraggingAttrs]);

  useEffect(() => () => {
    if (blockClickTimerRef.current !== null) window.clearTimeout(blockClickTimerRef.current);
  }, []);

  const armClickBlock = useCallback(() => {
    blockClickRef.current = true;
    if (blockClickTimerRef.current !== null) window.clearTimeout(blockClickTimerRef.current);
    blockClickTimerRef.current = window.setTimeout(() => {
      blockClickRef.current = false;
      blockClickTimerRef.current = null;
    }, 150);
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    blockClickRef.current = false;
    if (blockClickTimerRef.current !== null) {
      window.clearTimeout(blockClickTimerRef.current);
      blockClickTimerRef.current = null;
    }
    if (disabled || options.length <= 1 || e.isPrimary === false) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target;
    if (target instanceof Element && target.closest('input, textarea, select, [data-no-swipe], [data-preset-strip]')) {
      return;
    }
    const now = performance.now();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: now,
      velocityX: 0,
      lock: 'none',
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (drag.lock === 'none') {
      if (Math.abs(dy) >= DEADZONE_PX && Math.abs(dy) >= Math.abs(dx)) {
        drag.lock = 'y';
        dragRef.current = null;
        return;
      }
      if (Math.abs(dx) < DEADZONE_PX || Math.abs(dx) < Math.abs(dy) * LOCK_RATIO) return;
      drag.lock = 'x';
      blockClickRef.current = true;
      setDraggingAttrs(true);
      try {
        viewportRef.current?.setPointerCapture(e.pointerId);
      } catch { /* pointer capture not supported or already released */ }
    }

    if (drag.lock !== 'x') return;

    const now = performance.now();
    const dt = now - drag.lastTime;
    if (dt > 0) {
      drag.velocityX = (e.clientX - drag.lastX) / dt;
      drag.lastX = e.clientX;
      drag.lastTime = now;
    }

    const width = viewportRef.current?.clientWidth || 1;
    const maxIndex = options.length - 1;
    const pull = dx - Math.sign(dx) * DEADZONE_PX;
    let progress = activeIndex - pull / width;
    if (progress < 0) {
      progress *= 0.25;
    } else if (progress > maxIndex) {
      progress = maxIndex + (progress - maxIndex) * 0.25;
    }
    applyProgress(progress);
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (drag.lock !== 'x') return;

    armClickBlock();
    setDraggingAttrs(false);
    try {
      if (viewportRef.current?.hasPointerCapture(e.pointerId)) {
        viewportRef.current.releasePointerCapture(e.pointerId);
      }
    } catch { /* ignore */ }

    let nextIndex = activeIndex;
    if (!cancelled) {
      const dx = e.clientX - drag.startX;
      const width = viewportRef.current?.clientWidth || 1;
      const isFlick = Math.abs(drag.velocityX) >= FLICK_VELOCITY && Math.abs(dx) >= FLICK_MIN_PX;
      const crossedThreshold = Math.abs(dx) >= width * SWIPE_RATIO;

      if ((crossedThreshold || isFlick) && dx < 0 && activeIndex < options.length - 1) {
        nextIndex = activeIndex + 1;
      } else if ((crossedThreshold || isFlick) && dx > 0 && activeIndex > 0) {
        nextIndex = activeIndex - 1;
      }
    }

    applyProgress(nextIndex);
    if (nextIndex !== activeIndex) {
      onChange(options[nextIndex].value);
    }
  };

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
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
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
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
        onLostPointerCapture={(e) => finishDrag(e, true)}
        onClickCapture={(e) => {
          if (blockClickRef.current && e.detail !== 0) {
            e.preventDefault();
            e.stopPropagation();
            blockClickRef.current = false;
          }
        }}
      >
        <div
          ref={railRef}
          className="kh-swipe-rail"
          style={{ transform: `translate3d(${-activeIndex * 100}%, 0, 0)` }}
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
