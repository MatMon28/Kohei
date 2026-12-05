import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { dayKey, formatDay, formatMonth, parseDay, shiftDay, todayKey, weekdayLabels } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { Modal } from './Modal';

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
  markedDates,
  markedAriaSuffix,
  prevLabel,
  nextLabel,
  footerLabel,
  onFooterClick,
  onSelectDay,
  onClose,
}: {
  mode?: 'day' | 'week';
  title: string;
  anchorDate: string;
  selectedDate?: string;
  selectedWeekStart?: string;
  markedDates: Set<string>;
  markedAriaSuffix?: string;
  prevLabel: string;
  nextLabel: string;
  footerLabel: string;
  onFooterClick: () => void;
  onSelectDay: (day: string) => void;
  onClose: () => void;
}) {
  const { state, lang } = useApp();
  const monday = state.settings.weekStartsOnMonday;
  const [cursor, setCursor] = useState(() => {
    const d = parseDay(anchorDate);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const today = todayKey();
  const step = (delta: number) =>
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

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
      footer={(
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="solid"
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
        <button type="button" className="kh-icon-btn pressable" onClick={() => step(-1)} aria-label={prevLabel}>
          <ChevronLeft size={20} />
        </button>
        <div className="text-base font-extrabold capitalize">{formatMonth(cursor.year, cursor.month, lang)}</div>
        <button type="button" className="kh-icon-btn pressable" onClick={() => step(1)} aria-label={nextLabel}>
          <ChevronRight size={20} />
        </button>
      </div>

      {mode === 'day' ? (
        <div className="grid grid-cols-7 gap-1 text-center">
          {weekdayLabels(lang, monday).map((label, i) => (
            <div key={i} className="pb-1 text-[0.6875rem] font-extrabold uppercase text-muted">{label}</div>
          ))}
          {dayCells.map((day, i) =>
            day ? (
              <button
                key={day}
                type="button"
                onClick={() => pick(day)}
                aria-pressed={day === selectedDate}
                aria-label={`${formatDay(day, lang)}${markedDates.has(day) && markedAriaSuffix ? ` · ${markedAriaSuffix}` : ''}`}
                className={cn(
                  'pressable relative mx-auto grid aspect-square w-full max-w-12 place-items-center rounded-full text-[0.9375rem] font-bold tabular-nums',
                  day === selectedDate ? 'bg-ink text-on-ink' : markedDates.has(day) ? 'bg-ok text-ok-ink' : 'hover:bg-inset',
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
            ) : (
              <span key={`blank-${i}`} />
            ),
          )}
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
                      aria-label={formatDay(day, lang)}
                      className={cn(
                        'pressable relative mx-auto grid aspect-square w-full max-w-11 place-items-center rounded-full text-[0.9375rem] font-bold tabular-nums',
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
    </Modal>
  );
}
