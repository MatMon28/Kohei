import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { getAttemptIndex } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { dayKey, formatDay, formatMonth, parseDay, shiftDay, todayKey, weekdayLabels } from '../../utils/dates';
import { Modal } from '../common/Modal';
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
  const { state, lang, t } = useApp();
  const monday = state.settings.weekStartsOnMonday;
  const [cursor, setCursor] = useState(() => { const d = parseDay(selectedDate); return { year: d.getFullYear(), month: d.getMonth() }; });
  const { loggedDates } = getAttemptIndex(state);
  const marked = useMemo(() => {
    if (markedDates) return markedDates;
    const dates = new Set<string>(loggedDates);
    for (const log of state.prepLogs) dates.add(log.date);
    for (const meta of state.dayMeta) dates.add(meta.date);
    return dates;
  }, [markedDates, loggedDates, state.prepLogs, state.dayMeta]);

  const first = new Date(cursor.year, cursor.month, 1);
  const offset = (first.getDay() - (monday ? 1 : 0) + 7) % 7;
  const count = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: count }, (_, i) => dayKey(new Date(cursor.year, cursor.month, i + 1))),
  ];
  const today = todayKey();
  const step = (delta: number) => setCursor(({ year, month }) => {
    const d = new Date(year, month + delta, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const pick = (day: string) => { onSelectDate(day); onClose(); };

  return (
    <Modal title={t.training.pickDay} onClose={onClose}
      footer={<button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={() => pick(today)}>{t.training.goToday}</button>}>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className="kh-icon-btn pressable" onClick={() => step(-1)} aria-label={t.training.prevDay}><ChevronLeft size={20} /></button>
        <div className="text-base font-extrabold capitalize">{formatMonth(cursor.year, cursor.month, lang)}</div>
        <button type="button" className="kh-icon-btn pressable" onClick={() => step(1)} aria-label={t.training.nextDay}><ChevronRight size={20} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekdayLabels(lang, monday).map((label, i) => <div key={i} className="pb-1 text-[0.6875rem] font-extrabold uppercase text-muted">{label}</div>)}
        {cells.map((day, i) => (day ? (
          <button key={day} type="button" onClick={() => pick(day)} aria-pressed={day === selectedDate}
            aria-label={`${formatDay(day, lang)}${marked.has(day) ? ` · ${t.training.hasLogs}` : ''}`}
            className={cn('pressable relative mx-auto grid aspect-square w-full max-w-12 place-items-center rounded-full text-[0.9375rem] font-bold tabular-nums',
              day === selectedDate ? 'bg-ink text-on-ink' : marked.has(day) ? 'bg-ok text-ok-ink' : 'hover:bg-inset',
              day === today && day !== selectedDate && 'ring-2 ring-ink ring-inset')}>
            {Number(day.slice(8))}
            {marked.has(day) && <span className={cn('absolute bottom-1.5 size-1 rounded-full', day === selectedDate ? 'bg-on-ink' : 'bg-ok-accent')} aria-hidden="true" />}
          </button>
        ) : <span key={`blank-${i}`} />))}
      </div>
    </Modal>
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
