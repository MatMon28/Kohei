import { CalendarDays } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { formatDay, todayKey } from '../../utils/dates';
import { MonthCalendarModal } from './MonthCalendarModal';

/**
 * Shared From / To date-range pill pair backed by `MonthCalendarModal` (`mode="day"`).
 */
export function DateRangePills({
  from,
  to,
  min,
  max,
  fromLabel,
  toLabel,
  onFromChange,
  onToChange,
  clearable,
  className,
}: {
  from: string;
  to: string;
  min?: string;
  max?: string;
  fromLabel: string;
  toLabel: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  clearable?: boolean;
  className?: string;
}): ReactElement {
  const { t, lang } = useApp();
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

  const today = todayKey();
  const fromMax = to && (!max || to < max) ? to : max;
  const toMin = from && (!min || from > min) ? from : min;

  const renderTile = (kind: 'from' | 'to', val: string, label: string) => (
    <button
      type="button"
      onClick={() => setPicking(kind)}
      aria-label={val ? `${label}: ${formatDay(val, lang, 'short')}` : label}
      className="kh-input pressable flex min-w-0 items-center justify-between gap-2 !min-h-11 !rounded-2xl !px-3 !py-1.5 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-extrabold uppercase leading-none tracking-[0.06em] text-muted">
          {label}
        </span>
        <span className={cn('mt-0.5 block truncate text-xs font-extrabold leading-tight tabular-nums', !val && 'text-muted')}>
          {val ? formatDay(val, lang, 'short') : '—'}
        </span>
      </span>
      <CalendarDays size={15} className="flex-none text-muted" aria-hidden="true" />
    </button>
  );

  return (
    <>
      <div className={cn('grid w-full grid-cols-2 gap-2', className)}>
        {renderTile('from', from, fromLabel)}
        {renderTile('to', to, toLabel)}
      </div>

      {picking === 'from' && (
        <MonthCalendarModal
          mode="day"
          title={fromLabel}
          anchorDate={from || to || today}
          selectedDate={from || undefined}
          minDate={min}
          maxDate={fromMax}
          prevLabel={t.training.prevDay}
          nextLabel={t.training.nextDay}
          footerLabel={t.training.goToday}
          footerDisabled={Boolean((min && today < min) || (fromMax && today > fromMax))}
          onFooterClick={() => onFromChange(today)}
          clearLabel={clearable && from ? t.common.clear : undefined}
          onClear={clearable && from ? () => onFromChange('') : undefined}
          onSelectDay={onFromChange}
          onClose={() => setPicking(null)}
        />
      )}

      {picking === 'to' && (
        <MonthCalendarModal
          mode="day"
          title={toLabel}
          anchorDate={to || from || today}
          selectedDate={to || undefined}
          minDate={toMin}
          maxDate={max}
          prevLabel={t.training.prevDay}
          nextLabel={t.training.nextDay}
          footerLabel={t.training.goToday}
          footerDisabled={Boolean((toMin && today < toMin) || (max && today > max))}
          onFooterClick={() => onToChange(today)}
          clearLabel={clearable && to ? t.common.clear : undefined}
          onClear={clearable && to ? () => onToChange('') : undefined}
          onSelectDay={onToChange}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}
