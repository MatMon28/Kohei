import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type ReactElement, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import {
  prefersReducedMotion,
  SWIPE_COMMIT_MIN,
  SWIPE_FLICK_MIN,
  SWIPE_FLICK_SPEED,
  SWIPE_LOCK_DISTANCE,
  SWIPE_LOCK_RATIO,
} from '../../utils/spring';
import { ReturnToTodayButton, useFitsSideButton } from './ReturnToTodayButton';

export interface PeriodNavigatorProps {
  periodKey: string;
  label: ReactNode;
  sublabel?: ReactNode;
  pickLabel: string;
  prevLabel: string;
  nextLabel: string;
  onStep: (delta: -1 | 1) => void;
  onPick: () => void;
  showReturn?: boolean;
  returnLabel?: string;
  onReturn?: () => void;
  returnTone?: string;
  externalDir?: 'next' | 'prev' | null;
  pillClassName?: string;
  className?: string;
}

/**
 * Shared swipeable `< [CalendarDays + label/sublabel] > [ReturnToTodayButton]` period navigator
 * unifying day and week navigation across views.
 */
export function PeriodNavigator({
  periodKey,
  label,
  sublabel,
  pickLabel,
  prevLabel,
  nextLabel,
  onStep,
  onPick,
  showReturn = false,
  returnLabel,
  onReturn,
  returnTone,
  externalDir,
  pillClassName,
  className,
}: PeriodNavigatorProps): ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const fitsSide = useFitsSideButton(containerRef);
  const [dir, setDir] = useState<'next' | 'prev' | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const gesture = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    locked: 'h' | 'v' | null;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    locked: null,
  });
  const suppressClick = useRef(false);
  const suppressTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (suppressTimer.current !== null) window.clearTimeout(suppressTimer.current);
  }, []);

  const clearSuppressClick = () => {
    suppressClick.current = false;
    if (suppressTimer.current !== null) {
      window.clearTimeout(suppressTimer.current);
      suppressTimer.current = null;
    }
  };

  const step = (delta: -1 | 1) => {
    setDir(delta > 0 ? 'next' : 'prev');
    onStep(delta);
  };

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.isPrimary === false) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearSuppressClick();
    gesture.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: null,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (g.pointerId !== e.pointerId || g.locked === 'v') return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.locked === null) {
      if (Math.abs(dy) > SWIPE_LOCK_DISTANCE && Math.abs(dy) >= Math.abs(dx)) {
        g.locked = 'v';
        return;
      }
      if (Math.abs(dx) >= SWIPE_LOCK_DISTANCE && Math.abs(dx) >= Math.abs(dy) * SWIPE_LOCK_RATIO) {
        g.locked = 'h';
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      } else {
        return;
      }
    }
    if (!prefersReducedMotion()) {
      setDragX(Math.max(-36, Math.min(36, dx * 0.45)));
    }
  };

  const finishGesture = (e: PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const g = gesture.current;
    if (g.pointerId !== e.pointerId) return;
    if (g.locked === 'h') {
      const dx = e.clientX - g.startX;
      const dt = Math.max(1, performance.now() - g.startTime);
      const velocity = Math.abs(dx) / dt;
      if (
        commit &&
        (Math.abs(dx) > SWIPE_COMMIT_MIN || (velocity > SWIPE_FLICK_SPEED && Math.abs(dx) > SWIPE_FLICK_MIN))
      ) {
        step(dx < 0 ? 1 : -1);
      }
      suppressClick.current = true;
      if (suppressTimer.current !== null) window.clearTimeout(suppressTimer.current);
      suppressTimer.current = window.setTimeout(() => {
        suppressClick.current = false;
        suppressTimer.current = null;
      }, 180);
    }
    gesture.current.pointerId = null;
    gesture.current.locked = null;
    setDragging(false);
    setDragX(0);
  };

  const animDir = externalDir ?? dir;
  const reduced = prefersReducedMotion();
  const canShowReturn = Boolean(showReturn && returnLabel && onReturn);

  return (
    <div ref={containerRef} className={cn('w-full', className)}>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          className="kh-icon-btn pressable"
          onClick={() => step(-1)}
          aria-label={prevLabel}
          title={prevLabel}
        >
          <ChevronLeft size={20} />
        </button>

        <button
          type="button"
          data-no-swipe
          onClick={onPick}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => finishGesture(e, true)}
          onPointerCancel={(e) => finishGesture(e, false)}
          onClickCapture={(e) => {
            if (!suppressClick.current) return;
            clearSuppressClick();
            e.preventDefault();
            e.stopPropagation();
          }}
          aria-label={pickLabel}
          title={pickLabel}
          style={{
            touchAction: 'pan-y',
            transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
            transition: reduced ? undefined : dragging ? 'none' : 'transform var(--dur-step) var(--ease-soft)',
          }}
          className={cn(
            'pressable flex h-11 min-w-[12.5rem] items-center justify-center gap-2 overflow-hidden rounded-full border border-line bg-card px-4 text-[0.9375rem] font-extrabold',
            pillClassName,
          )}
        >
          <CalendarDays size={16} className="shrink-0 text-muted" aria-hidden="true" />
          <span
            key={periodKey}
            className={cn(
              'min-w-0 truncate',
              !reduced && animDir === 'next' && 'anim-day-next',
              !reduced && animDir === 'prev' && 'anim-day-prev',
            )}
          >
            {label}
            {sublabel}
          </span>
        </button>

        <button
          type="button"
          className="kh-icon-btn pressable"
          onClick={() => step(1)}
          aria-label={nextLabel}
          title={nextLabel}
        >
          <ChevronRight size={20} />
        </button>

        {canShowReturn && fitsSide && returnLabel && onReturn && (
          <ReturnToTodayButton label={returnLabel} onClick={onReturn} tone={returnTone} />
        )}
      </div>

      {canShowReturn && !fitsSide && returnLabel && onReturn && (
        <div className="mt-2 flex justify-center">
          <ReturnToTodayButton label={returnLabel} onClick={onReturn} tone={returnTone} />
        </div>
      )}
    </div>
  );
}
