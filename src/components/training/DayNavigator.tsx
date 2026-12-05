import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { getAttemptIndex } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay, shiftDay, todayKey } from '../../utils/dates';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { ReturnToTodayButton, useFitsSideButton } from '../common/ReturnToTodayButton';

/** Month grid; days that hold any entry (attempts, conditioning, daily log, or custom markedDates) are highlighted with a dot. */
function CalendarModal({
  selectedDate,
  onSelectDate,
  markedDates,
  onClose,
}: {
  selectedDate: string;
  onSelectDate: (day: string) => void;
  markedDates?: Set<string>;
  onClose: () => void;
}) {
  const { state, t } = useApp();
  const { loggedDates } = getAttemptIndex(state);
  const marked = useMemo(() => {
    if (markedDates) return markedDates;
    const dates = new Set<string>(loggedDates);
    for (const log of state.prepLogs) dates.add(log.date);
    for (const meta of state.dayMeta) dates.add(meta.date);
    return dates;
  }, [markedDates, loggedDates, state.prepLogs, state.dayMeta]);

  const today = todayKey();
  return (
    <MonthCalendarModal
      mode="day"
      title={t.training.pickDay}
      anchorDate={selectedDate}
      selectedDate={selectedDate}
      markedDates={marked}
      markedAriaSuffix={t.training.hasLogs}
      prevLabel={t.training.prevDay}
      nextLabel={t.training.nextDay}
      footerLabel={t.training.goToday}
      onFooterClick={() => onSelectDate(today)}
      onSelectDay={onSelectDate}
      onClose={onClose}
    />
  );
}

/** `< Date >` switcher that leads straight into the apparatus rows (or Coach views). */
export function DayNavigator({
  date: controlledDate,
  onChange: controlledOnChange,
  markedDates,
  ignoreFocus = false,
}: {
  date?: string;
  onChange?: (day: string) => void;
  markedDates?: Set<string>;
  ignoreFocus?: boolean;
} = {}) {
  const { selectedDate: appDate, setSelectedDate: appSetDate, lang, t } = useApp();
  const selectedDate = controlledDate ?? appDate;
  const setSelectedDate = controlledOnChange ?? appSetDate;
  const { focusActive } = useFocus();
  const [calendar, setCalendar] = useState(false);
  const [dir, setDir] = useState<'next' | 'prev' | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{ pointerId: number | null; startX: number; startY: number; startTime: number; locked: 'h' | 'v' | null }>({
    pointerId: null, startX: 0, startY: 0, startTime: 0, locked: null,
  });
  const suppressClick = useRef(false);
  const navRef = useRef<HTMLDivElement | null>(null);
  const fitsSide = useFitsSideButton(navRef);
  const today = todayKey();
  const isToday = selectedDate === today;

  const stepDay = (delta: 1 | -1) => {
    setDir(delta > 0 ? 'next' : 'prev');
    setSelectedDate(shiftDay(selectedDate, delta));
  };

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressClick.current = false;
    gesture.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, startTime: performance.now(), locked: null };
  };

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (g.pointerId !== e.pointerId || g.locked === 'v') return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.locked === null) {
      if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) {
        g.locked = 'v';
        return;
      }
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.1) {
        g.locked = 'h';
        setDragging(true);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      } else {
        return;
      }
    }
    setDragX(Math.max(-44, Math.min(44, dx * 0.55)));
  };

  const finishGesture = (e: PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const g = gesture.current;
    if (g.pointerId !== e.pointerId) return;
    if (g.locked === 'h') {
      const dx = e.clientX - g.startX;
      const dt = Math.max(1, performance.now() - g.startTime);
      const velocity = Math.abs(dx) / dt;
      if (commit && (Math.abs(dx) > 40 || (velocity > 0.35 && Math.abs(dx) > 16))) {
        stepDay(dx < 0 ? 1 : -1);
      }
      suppressClick.current = true;
    }
    gesture.current.pointerId = null;
    gesture.current.locked = null;
    setDragging(false);
    setDragX(0);
  };

  if (focusActive && !ignoreFocus) return null;

  return (
    <div ref={navRef} className="space-y-1.5" data-no-swipe>
      <div className="flex items-center justify-center gap-2">
        <button type="button" className="kh-icon-btn pressable" onClick={() => stepDay(-1)} aria-label={t.training.prevDay} title={t.training.prevDay}>
          <ChevronLeft size={20} />
        </button>
        <button type="button"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => finishGesture(e, true)}
          onPointerCancel={(e) => finishGesture(e, false)}
          onClick={(e) => {
            if (suppressClick.current) { suppressClick.current = false; e.preventDefault(); return; }
            setDir(null);
            setCalendar(true);
          }}
          aria-label={t.training.pickDay} title={t.training.pickDay}
          style={{
            touchAction: 'pan-y',
            transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
            transition: dragging ? 'none' : 'transform 180ms var(--ease-soft)',
          }}
          className="pressable flex h-11 min-w-[12.5rem] items-center justify-center gap-2 overflow-hidden rounded-full border border-line bg-card px-4 text-[0.9375rem] font-extrabold">
          <CalendarDays size={18} className="text-muted" aria-hidden="true" />
          <span key={selectedDate} className={cn('capitalize', dir === 'next' && 'anim-day-next', dir === 'prev' && 'anim-day-prev')}>
            {isToday ? `${t.common.today} · ` : ''}{formatDay(selectedDate, lang)}
          </span>
        </button>
        <button type="button" className="kh-icon-btn pressable" onClick={() => stepDay(1)} aria-label={t.training.nextDay} title={t.training.nextDay}>
          <ChevronRight size={20} />
        </button>
        {!isToday && fitsSide && (
          <ReturnToTodayButton label={t.training.goToday} onClick={() => setSelectedDate(today)} />
        )}
      </div>
      {!isToday && !fitsSide && (
        <div className="flex justify-center">
          <ReturnToTodayButton label={t.training.goToday} onClick={() => setSelectedDate(today)} />
        </div>
      )}
      {calendar && (
        <CalendarModal
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          markedDates={markedDates}
          onClose={() => setCalendar(false)}
        />
      )}
    </div>
  );
}
