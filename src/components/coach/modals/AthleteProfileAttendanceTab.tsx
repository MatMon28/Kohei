import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { type ReactElement, useMemo, useRef, useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import type { AttendanceStatus, CoachAthlete } from '../../../types';
import { computeAthleteAttendancePeriod } from '../../../utils/coachStats';
import { dayKey, formatDay, formatMonth, parseDay, shiftDay, todayKey } from '../../../utils/dates';
import { orderedWeekdays } from '../../../utils/planning';
import { Segmented } from '../../common/Controls';
import { DateRangePills } from '../../common/DateRangePills';
import { ReturnToTodayButton, useFitsSideButton } from '../../common/ReturnToTodayButton';
import { EmptyHint } from '../../common/Tile';

type AttendancePeriodMode = 'MONTH' | 'CUSTOM';

const ATTENDANCE_STATUS_TONE: Record<AttendanceStatus, 'OK' | 'PB' | 'FAIL'> = {
  PRESENT: 'OK',
  LATE: 'PB',
  ABSENT: 'FAIL',
};

function formatPctSummary(attended: number, total: number): string {
  if (total <= 0) return '—';
  return `${Math.round((attended / total) * 100)}% · ${attended}/${total}`;
}

export function AthleteProfileAttendanceTab({
  athlete,
}: {
  athlete: CoachAthlete;
}): ReactElement {
  const { state, lang, t } = useAppState();
  const today = todayKey();
  const todayDate = parseDay(today);
  const currentYear = todayDate.getFullYear();
  const currentMonth = todayDate.getMonth();

  const [mode, setMode] = useState<AttendancePeriodMode>('MONTH');
  const [monthCursor, setMonthCursor] = useState(() => ({
    year: currentYear,
    month: currentMonth,
  }));
  const [customFrom, setCustomFrom] = useState(() => shiftDay(today, -27));
  const [customTo, setCustomTo] = useState(today);

  const monthNavRef = useRef<HTMLDivElement>(null);
  const fitsSide = useFitsSideButton(monthNavRef);

  const { coachGroups, coachAttendance, coachRecurringPlans, coachDayPlans, settings } = state;
  const weekStartsOnMonday = settings.weekStartsOnMonday;

  const statsSlice = useMemo(
    () => ({ coachGroups, coachAttendance, coachRecurringPlans, coachDayPlans }),
    [coachGroups, coachAttendance, coachRecurringPlans, coachDayPlans],
  );

  const period = useMemo(() => {
    if (mode === 'MONTH') {
      const from = dayKey(new Date(monthCursor.year, monthCursor.month, 1));
      const to = dayKey(new Date(monthCursor.year, monthCursor.month + 1, 0));
      return computeAthleteAttendancePeriod(statsSlice, athlete, from, to, weekStartsOnMonday, today);
    }
    return computeAthleteAttendancePeriod(
      statsSlice,
      athlete,
      customFrom,
      customTo,
      weekStartsOnMonday,
      today,
    );
  }, [mode, monthCursor, customFrom, customTo, statsSlice, athlete, weekStartsOnMonday, today]);

  const weekdays = useMemo(() => orderedWeekdays(weekStartsOnMonday), [weekStartsOnMonday]);
  const isCurrentMonth = monthCursor.year === currentYear && monthCursor.month === currentMonth;

  const stepMonth = (delta: -1 | 1) => {
    setMonthCursor(({ year, month }) => {
      const next = new Date(year, month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const resetToCurrentMonth = () => {
    setMonthCursor({ year: currentYear, month: currentMonth });
  };

  const kpiTiles: Array<{ status: AttendanceStatus; count: number }> = [
    { status: 'PRESENT', count: period.present },
    { status: 'LATE', count: period.late },
    { status: 'ABSENT', count: period.absent },
  ];

  return (
    <div className="space-y-3">
      <div className="flex justify-center">
        <Segmented<AttendancePeriodMode>
          uniform
          variant="pill"
          value={mode}
          onChange={setMode}
          label={t.coach.groups.attendanceSection}
          options={[
            { value: 'MONTH', label: t.coach.groups.monthView },
            { value: 'CUSTOM', label: t.coach.groups.customView },
          ]}
        />
      </div>

      {mode === 'MONTH' ? (
        <div ref={monthNavRef} className="w-full">
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              className="kh-icon-btn pressable"
              onClick={() => stepMonth(-1)}
              aria-label={t.coach.groups.prevMonth}
              title={t.coach.groups.prevMonth}
            >
              <ChevronLeft size={20} />
            </button>
            <div className="flex h-11 min-w-[12.5rem] items-center justify-center gap-2 overflow-hidden rounded-full border border-line bg-card px-4 text-[0.9375rem] font-extrabold">
              <CalendarDays size={16} className="shrink-0 text-muted" aria-hidden="true" />
              <span className="min-w-0 truncate capitalize">
                {formatMonth(monthCursor.year, monthCursor.month, lang)}
              </span>
            </div>
            <button
              type="button"
              className="kh-icon-btn pressable"
              onClick={() => stepMonth(1)}
              aria-label={t.coach.groups.nextMonth}
              title={t.coach.groups.nextMonth}
            >
              <ChevronRight size={20} />
            </button>
            {!isCurrentMonth && fitsSide && (
              <ReturnToTodayButton
                label={t.coach.groups.currentMonth}
                onClick={resetToCurrentMonth}
              />
            )}
          </div>
          {!isCurrentMonth && !fitsSide && (
            <div className="mt-2 flex justify-center">
              <ReturnToTodayButton
                label={t.coach.groups.currentMonth}
                onClick={resetToCurrentMonth}
              />
            </div>
          )}
        </div>
      ) : (
        <DateRangePills
          from={customFrom}
          to={customTo}
          fromLabel={t.common.from}
          toLabel={t.common.to}
          onFromChange={setCustomFrom}
          onToChange={setCustomTo}
        />
      )}

      {period.total === 0 ? (
        <EmptyHint variant="inset">{t.coach.groups.noSessionsInPeriod}</EmptyHint>
      ) : (
        <div className="space-y-2.5">
          <div className="kh-inner space-y-2.5 p-3">
            <div className="grid grid-cols-3 gap-2">
              {kpiTiles.map(({ status, count }) => (
                <div
                  key={status}
                  data-tone={ATTENDANCE_STATUS_TONE[status]}
                  className="rounded-xl bg-tone p-2 text-center"
                >
                  <div className="text-xl font-extrabold leading-tight tabular-nums" data-tone-ink>
                    {count}
                  </div>
                  <div className="mt-0.5 text-[11px] font-bold" data-tone-ink>
                    {t.coach.attendance[status]}
                  </div>
                </div>
              ))}
            </div>
            <div className="text-center text-xs font-bold tabular-nums text-muted">
              {formatPctSummary(period.attended, period.total)}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-card p-2.5">
            <div className="grid grid-cols-[auto_repeat(7,minmax(0,1fr))] items-center gap-1">
              <span aria-hidden="true" />
              {weekdays.map((wd) => (
                <span
                  key={wd}
                  className="pb-1 text-center text-[10px] font-extrabold uppercase tracking-[0.04em] text-muted"
                >
                  {t.plan.weekdaysShort[wd]}
                </span>
              ))}

              {period.weeks.flatMap((week) => [
                <span
                  key={`${week.weekStart}-label`}
                  className="whitespace-nowrap pr-1.5 text-[10px] font-bold tabular-nums text-muted"
                >
                  {formatDay(week.weekStart, lang, 'tiny')}
                </span>,
                ...week.days.map((cell) => {
                  const dayNum = Number(cell.date.slice(8, 10));
                  if (!cell.inRange) {
                    return (
                      <span
                        key={cell.date}
                        aria-hidden="true"
                        className="flex h-7 items-center justify-center rounded-lg text-[11px] font-semibold tabular-nums text-muted opacity-25"
                      >
                        {dayNum}
                      </span>
                    );
                  }
                  if (cell.status) {
                    const details = cell.entries
                      .map((entry) => `${entry.groupName}: ${t.coach.attendance[entry.status]}`)
                      .join(', ');
                    const label = `${formatDay(cell.date, lang, 'short')} · ${details}`;
                    return (
                      <span
                        key={cell.date}
                        data-tone={ATTENDANCE_STATUS_TONE[cell.status]}
                        data-tone-ink
                        role="img"
                        title={label}
                        aria-label={label}
                        className="flex h-7 items-center justify-center rounded-lg bg-tone text-[11px] font-extrabold tabular-nums"
                      >
                        {dayNum}
                      </span>
                    );
                  }
                  return (
                    <span
                      key={cell.date}
                      className="flex h-7 items-center justify-center rounded-lg bg-inset/50 text-[11px] font-semibold tabular-nums text-muted/60"
                    >
                      {dayNum}
                    </span>
                  );
                }),
              ])}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
