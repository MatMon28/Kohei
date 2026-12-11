import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { dayKey, formatDay, formatMonth, parseDay, shiftDay, todayKey, weekdayLabels } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import {
  prefersReducedMotion,
  SWIPE_COMMIT_MIN,
  SWIPE_FLICK_MIN,
  SWIPE_FLICK_SPEED,
  SWIPE_LOCK_DISTANCE,
  SWIPE_LOCK_RATIO,
} from '../../utils/spring';
import { Modal } from './Modal';

const EMPTY_MARKED = new Set<string>();

/**
 * Shared 7-column month grid modal supporting both single-day selection (`mode="day"`)
 * and whole-week selection (`mode="week"`).
 */
export function MonthCalendarModal({
  mode = 'day',
  title,
  anchorDate,
  selectedDate,
  selectedWeekStart,
  markedDates = EMPTY_MARKED,
  markedAriaSuffix,
  minDate,
  maxDate,
  prevLabel,
  nextLabel,
  footerLabel,
  footerDisabled,
  onFooterClick,
  clearLabel,
  onClear,
  onSelectDay,
  onClose,
}: {
  mode?: 'day' | 'week';
  title: string;
  anchorDate: string;
  selectedDate?: string;
  selectedWeekStart?: string;
  markedDates?: Set<string>;
  markedAriaSuffix?: string;
  minDate?: string;
  maxDate?: string;
  prevLabel: string;
  nextLabel: string;
  footerLabel: string;
  footerDisabled?: boolean;
  onFooterClick: () => void;
  clearLabel?: string;
  onClear?: () => void;
  onSelectDay: (day: string) => void;
  onClose: () => void;
}): ReactElement {
  const { state, lang } = useApp();
  const monday = state.settings.weekStartsOnMonday;
  const [cursor, setCursor] = useState(() => {
    const d = parseDay(anchorDate);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [dir, setDir] = useState<'next' | 'prev' | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{ pointerId: number | null; startX: number; startY: number; startTime: number; locked: 'h' | 'v' | null }>({
    pointerId: null, startX: 0, startY: 0, startTime: 0, locked: null,
  });
  const suppressClick = useRef(false);
  const suppressTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (suppressTimer.current !== null) window.clearTimeout(suppressTimer.current);
  }, []);

  const today = todayKey();
  const step = (delta: number) => {
    setDir(delta > 0 ? 'next' : 'prev');
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const clearSuppressClick = () => {
    suppressClick.current = false;
    if (suppressTimer.current !== null) {
      window.clearTimeout(suppressTimer.current);
      suppressTimer.current = null;
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.isPrimary === false) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearSuppressClick();
    gesture.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, startTime: performance.now(), locked: null };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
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
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      } else {
        return;
      }
    }
    if (!prefersReducedMotion()) {
      setDragX(Math.max(-48, Math.min(48, dx * 0.55)));
    }
  };

  const finishGesture = (e: PointerEvent<HTMLDivElement>, commit: boolean) => {
    const g = gesture.current;
    if (g.pointerId !== e.pointerId) return;
    if (g.locked === 'h') {
      const dx = e.clientX - g.startX;
      const dt = Math.max(1, performance.now() - g.startTime);
      const velocity = Math.abs(dx) / dt;
      if (commit && (Math.abs(dx) > SWIPE_COMMIT_MIN || (velocity > SWIPE_FLICK_SPEED && Math.abs(dx) > SWIPE_FLICK_MIN))) {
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

  const dayCells = useMemo(() => {
    if (mode !== 'day') return [];
    const first = new Date(cursor.year, cursor.month, 1);
    const offset = (first.getDay() - (monday ? 1 : 0) + 7) % 7;
    const count = new Date(cursor.year, cursor.month + 1, 0).getDate();
    return [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: count }, (_, i) => dayKey(new Date(cursor.year, cursor.month, i + 1))),
    ];
  }, [mode, cursor.year, cursor.month, monday]);

  const weekRows = useMemo(() => {
    if (mode !== 'week') return [];
    const first = dayKey(new Date(cursor.year, cursor.month, 1));
    const last = dayKey(new Date(cursor.year, cursor.month + 1, 0));
    const start = weekStartOf(first, monday);
    const end = weekStartOf(last, monday);
    const rows: Array<{ weekStart: string; days: string[] }> = [];
    let ws = start;
    while (ws <= end) {
      rows.push({ weekStart: ws, days: weekDaysOf(ws) });
      ws = shiftDay(ws, 7);
    }
    return rows;
  }, [mode, cursor.year, cursor.month, monday]);

  const pick = (day: string) => {
    onSelectDay(day);
    onClose();
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={onClear && clearLabel ? (
        <div className="flex gap-2">
          <button
            type="button"
            className="kh-btn pressable flex-1"
            onClick={() => {
              onClear();
              onClose();
            }}
          >
            {clearLabel}
          </button>
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="solid"
            disabled={footerDisabled}
            onClick={() => {
              onFooterClick();
              onClose();
            }}
          >
            {footerLabel}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="solid"
          disabled={footerDisabled}
          onClick={() => {
            onFooterClick();
            onClose();
          }}
        >
          {footerLabel}
        </button>
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className="kh-icon-btn pressable" onClick={() => step(-1)} aria-label={prevLabel} title={prevLabel}>
          <ChevronLeft size={20} />
        </button>
        <div className="text-base font-extrabold capitalize">{formatMonth(cursor.year, cursor.month, lang)}</div>
        <button type="button" className="kh-icon-btn pressable" onClick={() => step(1)} aria-label={nextLabel} title={nextLabel}>
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="overflow-x-clip">
        <div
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
          style={{
            touchAction: 'pan-y',
            transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
            transition: prefersReducedMotion() ? undefined : dragging ? 'none' : 'transform 180ms var(--ease-soft)',
          }}
        >
          <div
            key={`${cursor.year}-${cursor.month}`}
            className={cn(
              !prefersReducedMotion() && dir === 'next' && 'anim-day-next',
              !prefersReducedMotion() && dir === 'prev' && 'anim-day-prev',
            )}
          >
            {mode === 'day' ? (
              <div className="grid grid-cols-7 gap-1 text-center">
                {weekdayLabels(lang, monday).map((label, i) => (
                  <div key={i} className="pb-1 text-[0.6875rem] font-extrabold uppercase text-muted">{label}</div>
                ))}
                {dayCells.map((day, i) => {
                  if (!day) return <span key={`blank-${i}`} />;
                  const isDisabled = Boolean((minDate && day < minDate) || (maxDate && day > maxDate));
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => pick(day)}
                      aria-pressed={day === selectedDate}
                      aria-label={`${formatDay(day, lang)}${markedDates.has(day) && markedAriaSuffix ? ` · ${markedAriaSuffix}` : ''}`}
                      className={cn(
                        'relative mx-auto grid aspect-square w-full max-w-12 place-items-center rounded-full text-[0.9375rem] font-bold tabular-nums',
                        isDisabled
                          ? 'opacity-35 cursor-not-allowed pointer-events-none'
                          : cn(
                              'pressable',
                              day === selectedDate ? 'bg-ink text-on-ink' : markedDates.has(day) ? 'bg-ok text-ok-ink' : 'hover:bg-inset',
                            ),
                        day === today && day !== selectedDate && 'ring-2 ring-ink ring-inset',
                      )}
                    >
                      {Number(day.slice(8))}
                      {markedDates.has(day) && (
                        <span
                          className={cn('absolute bottom-1.5 size-1 rounded-full', day === selectedDate ? 'bg-on-ink' : 'bg-ok-accent')}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1 text-center">
                <div className="grid grid-cols-7 gap-1 pb-1">
                  {weekdayLabels(lang, monday).map((label, i) => (
                    <div key={i} className="text-[0.6875rem] font-extrabold uppercase text-muted">{label}</div>
                  ))}
                </div>
                {weekRows.map((row) => {
                  const isSelectedWeek = row.weekStart === selectedWeekStart;
                  return (
                    <div
                      key={row.weekStart}
                      className={cn(
                        'grid grid-cols-7 gap-1 rounded-full p-0.5 transition-colors',
                        isSelectedWeek && 'bg-ink text-on-ink',
                      )}
                    >
                      {row.days.map((day) => {
                        const inMonth = Number(day.slice(5, 7)) - 1 === cursor.month;
                        const hasPlan = markedDates.has(day);
                        const isToday = day === today;
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => pick(day)}
                            aria-pressed={isSelectedWeek}
                            aria-label={`${formatDay(day, lang)}${hasPlan && markedAriaSuffix ? ` · ${markedAriaSuffix}` : ''}`}
                            className={cn(
                              'pressable relative mx-auto grid aspect-square w-full max-w-12 place-items-center rounded-full text-[0.9375rem] font-bold tabular-nums',
                              !isSelectedWeek && 'hover:bg-inset',
                              !inMonth && !isSelectedWeek && 'opacity-40',
                              !inMonth && isSelectedWeek && 'opacity-75',
                              isToday && (isSelectedWeek ? 'ring-2 ring-on-ink/70 ring-inset' : 'ring-2 ring-ink ring-inset'),
                            )}
                          >
                            {Number(day.slice(8))}
                            {hasPlan && (
                              <span
                                className={cn(
                                  'absolute bottom-1 size-1 rounded-full',
                                  isSelectedWeek ? 'bg-on-ink' : 'bg-ok-accent',
                                )}
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
