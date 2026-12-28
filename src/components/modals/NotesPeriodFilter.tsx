import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { type ReactElement, useMemo, useRef, useState } from 'react';
import { useAppState } from '../../context/AppContext';
import { formatDay, formatMonth, parseDay, shiftDay, todayKey } from '../../utils/dates';
import type { NotesPeriodFilterState, NotesPeriodMode } from '../../utils/notes';
import { Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { ReturnToTodayButton, useFitsSideButton } from '../common/ReturnToTodayButton';

export interface NotesPeriodFilterProps {
  value: NotesPeriodFilterState;
  onChange: (next: NotesPeriodFilterState) => void;
  tone?: string;
}

export function NotesPeriodFilter({
  value,
  onChange,
  tone,
}: NotesPeriodFilterProps): ReactElement {
  const { lang, t } = useAppState();
  const today = todayKey();
  const todayDate = useMemo(() => parseDay(today), [today]);
  const todayYear = todayDate.getFullYear();
  const todayMonth = todayDate.getMonth();
  const monthNavRef = useRef<HTMLDivElement>(null);
  const fitsSide = useFitsSideButton(monthNavRef);
  const [calOpen, setCalOpen] = useState(false);

  const isCurrentMonth = value.monthYear === todayYear && value.monthIndex === todayMonth;

  const stepMonth = (delta: -1 | 1) => {
    const d = new Date(value.monthYear, value.monthIndex + delta, 1);
    onChange({ ...value, monthYear: d.getFullYear(), monthIndex: d.getMonth() });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex justify-center">
        <Segmented<NotesPeriodMode>
          uniform
          variant="pill"
          value={value.mode}
          onChange={(mode) => {
            if (mode !== 'DAY' && calOpen) setCalOpen(false);
            onChange({ ...value, mode });
          }}
          label={t.stats.timeframe}
          options={[
            { value: 'ALL', label: t.common.all },
            { value: 'DAY', label: t.coach.groups.dayView },
            { value: 'MONTH', label: t.coach.groups.monthView },
            { value: 'CUSTOM', label: t.coach.groups.customView },
          ]}
        />
      </div>

      {value.mode === 'DAY' && (
        <>
          <PeriodNavigator
            periodKey={value.dayDate}
            label={formatDay(value.dayDate, lang, 'long')}
            pickLabel={t.training.pickDay}
            prevLabel={t.training.prevDay}
            nextLabel={t.training.nextDay}
            onStep={(delta) => onChange({ ...value, dayDate: shiftDay(value.dayDate, delta) })}
            onPick={() => setCalOpen(true)}
            showReturn={value.dayDate !== today}
            returnLabel={t.training.goToday}
            onReturn={() => onChange({ ...value, dayDate: today })}
            returnTone={tone}
          />
          {calOpen && (
            <MonthCalendarModal
              mode="day"
              title={t.training.pickDay}
              anchorDate={value.dayDate}
              selectedDate={value.dayDate}
              prevLabel={t.training.prevDay}
              nextLabel={t.training.nextDay}
              footerLabel={t.training.goToday}
              onFooterClick={() => onChange({ ...value, dayDate: today })}
              onSelectDay={(d) => onChange({ ...value, dayDate: d })}
              onClose={() => setCalOpen(false)}
            />
          )}
        </>
      )}

      {value.mode === 'MONTH' && (
        <div ref={monthNavRef} className="w-full">
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              className="kh-icon-btn pressable"
              aria-label={t.coach.groups.prevMonth}
              title={t.coach.groups.prevMonth}
              onClick={() => stepMonth(-1)}
            >
              <ChevronLeft size={20} />
            </button>
            <div className="flex h-11 min-w-[12.5rem] items-center justify-center gap-2 rounded-full border border-line bg-card px-4 text-[0.9375rem] font-extrabold capitalize text-ink">
              <CalendarDays size={16} className="shrink-0 text-muted" aria-hidden="true" />
              <span>{formatMonth(value.monthYear, value.monthIndex, lang)}</span>
            </div>
            <button
              type="button"
              className="kh-icon-btn pressable"
              aria-label={t.coach.groups.nextMonth}
              title={t.coach.groups.nextMonth}
              onClick={() => stepMonth(1)}
            >
              <ChevronRight size={20} />
            </button>
            {!isCurrentMonth && fitsSide && (
              <ReturnToTodayButton
                label={t.coach.groups.currentMonth}
                tone={tone}
                onClick={() => onChange({ ...value, monthYear: todayYear, monthIndex: todayMonth })}
              />
            )}
          </div>
          {!isCurrentMonth && !fitsSide && (
            <div className="mt-2 flex justify-center">
              <ReturnToTodayButton
                label={t.coach.groups.currentMonth}
                tone={tone}
                onClick={() => onChange({ ...value, monthYear: todayYear, monthIndex: todayMonth })}
              />
            </div>
          )}
        </div>
      )}

      {value.mode === 'CUSTOM' && (
        <DateRangePills
          from={value.customFrom}
          to={value.customTo}
          max={today}
          fromLabel={t.common.from}
          toLabel={t.common.to}
          onFromChange={(customFrom) => onChange({ ...value, customFrom })}
          onToChange={(customTo) => onChange({ ...value, customTo })}
          clearable
        />
      )}
    </div>
  );
}
