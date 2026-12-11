import { CalendarDays, Clock } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { formatDay, todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { MonthCalendarModal } from './MonthCalendarModal';
import { TimeKeypadModal } from './TimeKeypadModal';

/**
 * App-coherent date picker button backed by `MonthCalendarModal` (`mode="day"` or `mode="week"`).
 */
export function DatePickerField({
  value,
  onChange,
  label,
  mode = 'day',
  min,
  max,
  clearable,
  size,
  compact,
  className,
}: {
  value: string;
  onChange: (date: string) => void;
  label: string;
  mode?: 'day' | 'week';
  min?: string;
  max?: string;
  clearable?: boolean;
  size?: 'sm';
  compact?: boolean;
  className?: string;
}): ReactElement {
  const { state, t, lang } = useApp();
  const [open, setOpen] = useState(false);

  const monday = state.settings.weekStartsOnMonday;
  const today = todayKey();
  const ws = mode === 'week' ? weekStartOf(value || today, monday) : '';
  const days = mode === 'week' ? weekDaysOf(ws) : [];
  const display = mode === 'week'
    ? `${formatDay(days[0], lang, 'short')} – ${formatDay(days[6], lang, 'short')}`
    : (value ? formatDay(value, lang, 'short') : '—');
  const ariaLabel = mode === 'week' || value ? `${label}: ${display}` : label;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ariaLabel}
        className={cn(
          'kh-input pressable flex items-center justify-between gap-2 text-left tabular-nums',
          compact ? '!min-h-8 w-auto !rounded-full !px-3 !py-1 !text-xs' : size === 'sm' ? '!min-h-9 !py-1 !text-sm' : '',
          className,
        )}
      >
        <span className={cn('min-w-0 truncate', mode === 'day' && !value && 'text-muted')}>{display}</span>
        <CalendarDays size={compact ? 13 : 16} className="flex-none text-muted" aria-hidden="true" />
      </button>

      {open && mode === 'day' && (
        <MonthCalendarModal
          mode="day"
          title={label}
          anchorDate={value || today}
          selectedDate={value || undefined}
          minDate={min}
          maxDate={max}
          prevLabel={t.training.prevDay}
          nextLabel={t.training.nextDay}
          footerLabel={t.training.goToday}
          footerDisabled={Boolean((min && today < min) || (max && today > max))}
          onFooterClick={() => onChange(today)}
          clearLabel={clearable && value ? t.common.clear : undefined}
          onClear={clearable && value ? () => onChange('') : undefined}
          onSelectDay={onChange}
          onClose={() => setOpen(false)}
        />
      )}

      {open && mode === 'week' && (
        <MonthCalendarModal
          mode="week"
          title={label}
          anchorDate={value || today}
          selectedWeekStart={ws}
          minDate={min}
          maxDate={max}
          prevLabel={t.training.prevDay}
          nextLabel={t.training.nextDay}
          footerLabel={t.plan.todaysWeek}
          onFooterClick={() => onChange(weekStartOf(today, monday))}
          onSelectDay={(d) => onChange(weekStartOf(d, monday))}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/**
 * App-coherent 24-hour time picker button backed by `TimeKeypadModal`.
 */
export function TimePickerField({
  value,
  onChange,
  label,
  tone,
  size,
  className,
}: {
  value: string;
  onChange: (hhmm: string) => void;
  label: string;
  tone?: string;
  size?: 'sm';
  className?: string;
}): ReactElement {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={value ? `${label}: ${value}` : label}
        className={cn(
          'kh-input pressable flex items-center justify-between gap-2 text-left tabular-nums',
          size === 'sm' && '!min-h-9 !py-1 !text-sm',
          className,
        )}
      >
        <span className={cn('min-w-0 truncate', !value && 'text-muted')}>{value || '--:--'}</span>
        <Clock size={16} className="flex-none text-muted" aria-hidden="true" />
      </button>

      {open && (
        <TimeKeypadModal
          title={label}
          value={value || '00:00'}
          tone={tone}
          onSave={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
