import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { unifiedAttempts } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { dayKey, formatDay, formatMonth, parseDay, shiftDay, todayKey, weekdayLabels } from '../../utils/dates';
import { Modal } from '../common/Modal';

/** Month grid; days that hold any entry (attempts, conditioning, daily log) are highlighted with a dot. */
function CalendarModal({ onClose }: { onClose: () => void }) {
  const { state, selectedDate, setSelectedDate, lang, t } = useApp();
  const monday = state.settings.weekStartsOnMonday;
  const [cursor, setCursor] = useState(() => { const d = parseDay(selectedDate); return { year: d.getFullYear(), month: d.getMonth() }; });
  const marked = useMemo(() => new Set<string>([
    ...unifiedAttempts(state).map((a) => a.date),
    ...state.conditioningLogs.map((log) => log.date),
    ...state.dayMeta.map((meta) => meta.date),
  ]), [state]);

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
  const pick = (day: string) => { setSelectedDate(day); onClose(); };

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

/** `< Date >` switcher that leads straight into the apparatus rows (no weekly goal bar in v1). */
export function DayNavigator() {
  const { selectedDate, setSelectedDate, lang, t } = useApp();
  const [calendar, setCalendar] = useState(false);
  const isToday = selectedDate === todayKey();
  return (
    <div className="flex items-center justify-center gap-2" data-no-swipe>
      <button type="button" className="kh-icon-btn pressable" onClick={() => setSelectedDate(shiftDay(selectedDate, -1))} aria-label={t.training.prevDay} title={t.training.prevDay}>
        <ChevronLeft size={20} />
      </button>
      <button type="button" onClick={() => setCalendar(true)} aria-label={t.training.pickDay} title={t.training.pickDay}
        className="pressable flex h-11 min-w-[12.5rem] items-center justify-center gap-2 rounded-full border border-line bg-card px-4 text-[0.9375rem] font-extrabold">
        <CalendarDays size={18} className="text-muted" aria-hidden="true" />
        <span className="capitalize">{isToday ? `${t.common.today} · ` : ''}{formatDay(selectedDate, lang)}</span>
      </button>
      <button type="button" className="kh-icon-btn pressable" onClick={() => setSelectedDate(shiftDay(selectedDate, 1))} aria-label={t.training.nextDay} title={t.training.nextDay}>
        <ChevronRight size={20} />
      </button>
      {calendar && <CalendarModal onClose={() => setCalendar(false)} />}
    </div>
  );
}
