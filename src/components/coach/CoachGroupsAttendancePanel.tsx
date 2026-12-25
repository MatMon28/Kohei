import {
  AlertTriangle,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { cycleCoachAttendance, isInjuryActiveOnDate } from '../../context/actions';
import { useAppState } from '../../context/AppContext';
import type { AttendanceStatus, CoachAthlete, CoachGroup } from '../../types';
import { computeGroupAttendanceMatrix, type GroupAttendanceMatrix } from '../../utils/coachStats';
import { dayKey, formatDay, formatMonth, parseDay, rangeDays, shiftDay, todayKey } from '../../utils/dates';
import { BodyPartIcon } from '../common/BodyPartIcon';
import { Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { EmptyHint, ExpandRow } from '../common/Tile';

type AttendanceMode = 'DAY' | 'MONTH' | 'CUSTOM';

const STATUS_TONE: Record<AttendanceStatus, 'OK' | 'PB' | 'FAIL'> = {
  PRESENT: 'OK',
  LATE: 'PB',
  ABSENT: 'FAIL',
};

export function CoachGroupsAttendancePanel({ group, members }: { group: CoachGroup; members: CoachAthlete[] }) {
  const { state, mutate, lang, t } = useAppState();
  const today = todayKey();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AttendanceMode>('DAY');
  const [dayDate, setDayDate] = useState(today);
  const [calOpen, setCalOpen] = useState(false);
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = parseDay(today);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [customFrom, setCustomFrom] = useState(() => shiftDay(today, -13));
  const [customTo, setCustomTo] = useState(today);

  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => a.name.localeCompare(b.name)),
    [members],
  );

  const { coachAthletes, coachAttendance, coachRecurringPlans, coachDayPlans, coachInjuries } = state;
  const statsSlice = useMemo(
    () => ({ coachAthletes, coachAttendance, coachRecurringPlans, coachDayPlans }),
    [coachAthletes, coachAttendance, coachRecurringPlans, coachDayPlans],
  );

  const todayMatrix = useMemo(
    () => computeGroupAttendanceMatrix(statsSlice, group, [today]),
    [statsSlice, group, today],
  );

  const dayStatusMap = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    for (const rec of coachAttendance) {
      if (rec.groupId === group.id && rec.date === dayDate) {
        map.set(rec.athleteId, rec.status);
      }
    }
    return map;
  }, [coachAttendance, group.id, dayDate]);

  const dayAttended = useMemo(
    () => sortedMembers.filter((m) => (dayStatusMap.get(m.id) ?? 'PRESENT') !== 'ABSENT').length,
    [sortedMembers, dayStatusMap],
  );
  const dayPct = sortedMembers.length > 0 ? Math.round((dayAttended / sortedMembers.length) * 100) : null;

  const dayInjuriesByAthlete = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!open || mode !== 'DAY') return map;
    for (const inj of coachInjuries) {
      if (!isInjuryActiveOnDate(inj, dayDate)) continue;
      const parts = map.get(inj.athleteId) ?? [];
      if (inj.bodyParts && inj.bodyParts.length > 0) {
        for (const p of inj.bodyParts) {
          if (!parts.includes(p)) parts.push(p);
        }
      }
      map.set(inj.athleteId, parts);
    }
    return map;
  }, [open, mode, coachInjuries, dayDate]);

  const periodMatrix = useMemo<GroupAttendanceMatrix | null>(() => {
    if (!open || mode === 'DAY') return null;
    if (mode === 'MONTH') {
      const first = dayKey(new Date(monthCursor.year, monthCursor.month, 1));
      const last = dayKey(new Date(monthCursor.year, monthCursor.month + 1, 0));
      const end = last > today ? today : last;
      const dates = first <= today ? rangeDays(first, end) : [];
      return computeGroupAttendanceMatrix(statsSlice, group, dates);
    }
    const from = customFrom <= customTo ? customFrom : customTo;
    const to = customFrom <= customTo ? customTo : customFrom;
    return computeGroupAttendanceMatrix(statsSlice, group, rangeDays(from, to));
  }, [open, mode, monthCursor, today, customFrom, customTo, statsSlice, group]);

  const stepMonth = (delta: -1 | 1) => {
    setMonthCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const renderMatrix = (matrix: GroupAttendanceMatrix) => {
    if (matrix.scheduledDates.length === 0) {
      return <EmptyHint variant="inset">{t.coach.groups.noSessionsInPeriod}</EmptyHint>;
    }
    if (matrix.rows.length === 0) {
      return <EmptyHint variant="inset">{t.coach.athletes.noAthletesFound}</EmptyHint>;
    }
    return (
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xl font-extrabold tabular-nums text-ink">
            {matrix.pct !== null ? `${matrix.pct}%` : '—'}
          </span>
          <span className="kh-tag tabular-nums" data-tone={group.tone}>
            {matrix.attended}/{matrix.total}
          </span>
        </div>
        <div className="no-scrollbar overflow-x-auto rounded-xl border border-line bg-card p-2">
          <table className="w-full border-separate border-spacing-y-1">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-card pr-2.5 text-left text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                  {t.coach.groups.athletes}
                </th>
                {matrix.scheduledDates.map((d) => (
                  <th
                    key={d}
                    title={formatDay(d, lang, 'long')}
                    className="min-w-6 px-0.5 text-center text-[10px] font-bold tabular-nums text-muted"
                  >
                    {d.slice(8, 10)}
                  </th>
                ))}
                <th className="pl-2 text-right text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                  %
                </th>
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((row) => (
                <tr key={row.athleteId}>
                  <td className="sticky left-0 z-10 max-w-[7.5rem] truncate bg-card pr-2.5 text-xs font-bold text-ink" title={row.name}>
                    {row.name}
                  </td>
                  {row.statuses.map((st, idx) => {
                    const d = matrix.scheduledDates[idx];
                    const dateLabel = formatDay(d, lang, 'short');
                    const statusLabel = t.coach.attendance[st];
                    return (
                      <td key={d} className="px-0.5 text-center">
                        <span
                          className="mx-auto block size-5 rounded-md bg-tone"
                          data-tone={STATUS_TONE[st]}
                          role="img"
                          title={`${row.name} · ${dateLabel}: ${statusLabel}`}
                          aria-label={`${row.name}, ${dateLabel}: ${statusLabel}`}
                        />
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap pl-2 text-right text-[11px] font-extrabold tabular-nums text-ink">
                    {row.pct !== null ? `${row.pct}%` : '—'}
                    <span className="ml-1 font-semibold text-muted">{row.present + row.late}/{row.total}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <ExpandRow
      open={open}
      onToggle={() => setOpen((v) => !v)}
      header={
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <CalendarCheck2 size={16} className="flex-none text-muted" aria-hidden="true" />
          <span className="truncate text-sm font-extrabold text-ink">{t.coach.groups.attendanceSection}</span>
        </div>
      }
      trailing={
        todayMatrix.total > 0 ? (
          <span className="kh-tag flex-none tabular-nums" data-tone={group.tone}>
            {todayMatrix.attended}/{todayMatrix.total}
          </span>
        ) : undefined
      }
    >
      <div className="space-y-3 pt-1">
        <Segmented<AttendanceMode>
          uniform
          value={mode}
          onChange={setMode}
          label={t.coach.groups.attendanceSection}
          options={[
            { value: 'DAY', label: t.coach.groups.dayView },
            { value: 'MONTH', label: t.coach.groups.monthView },
            { value: 'CUSTOM', label: t.coach.groups.customView },
          ]}
        />

        {mode === 'DAY' && (
          <div className="space-y-2.5">
            <PeriodNavigator
              periodKey={dayDate}
              label={formatDay(dayDate, lang, 'long')}
              pickLabel={t.training.pickDay}
              prevLabel={t.training.prevDay}
              nextLabel={t.training.nextDay}
              onStep={(delta) => setDayDate((d) => shiftDay(d, delta))}
              onPick={() => setCalOpen(true)}
              showReturn={dayDate !== today}
              returnLabel={t.training.goToday}
              onReturn={() => setDayDate(today)}
              returnTone={group.tone}
            />
            {sortedMembers.length > 0 ? (
              <>
                <div className="flex items-center justify-between text-xs font-extrabold tabular-nums">
                  <span className="text-muted">{t.coach.groups.attendanceSection}</span>
                  <span>{dayAttended}/{sortedMembers.length} ({dayPct}%)</span>
                </div>
                <div className="space-y-1.5">
                  {sortedMembers.map((athlete) => {
                    const status = dayStatusMap.get(athlete.id) ?? 'PRESENT';
                    const injuryParts = dayInjuriesByAthlete.get(athlete.id);
                    return (
                      <div key={athlete.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-card px-2.5 py-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-ink">{athlete.name}</span>
                          {injuryParts && (
                            <span
                              className="flex flex-none items-center gap-0.5 text-tone-accent"
                              data-tone="FAIL"
                              role="img"
                              title={t.coach.groups.injuries}
                              aria-label={t.coach.groups.injuries}
                            >
                              {injuryParts.length > 0 ? (
                                injuryParts.slice(0, 2).map((part) => (
                                  <BodyPartIcon key={part} area={part} size={13} />
                                ))
                              ) : (
                                <AlertTriangle size={13} aria-hidden="true" />
                              )}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="kh-tag pressable flex-none"
                          data-tone={STATUS_TONE[status]}
                          aria-label={`${athlete.name}: ${t.coach.attendance[status]}`}
                          onClick={() => mutate((s) => cycleCoachAttendance(s, dayDate, group.id, athlete.id))}
                        >
                          {t.coach.attendance[status]}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <EmptyHint variant="inset">{t.coach.athletes.noAthletesFound}</EmptyHint>
            )}
            {calOpen && (
              <MonthCalendarModal
                mode="day"
                title={t.training.pickDay}
                anchorDate={dayDate}
                selectedDate={dayDate}
                prevLabel={t.training.prevDay}
                nextLabel={t.training.nextDay}
                footerLabel={t.training.goToday}
                onFooterClick={() => setDayDate(today)}
                onSelectDay={setDayDate}
                onClose={() => setCalOpen(false)}
              />
            )}
          </div>
        )}

        {mode === 'MONTH' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                className="kh-mini-btn pressable"
                aria-label={t.coach.groups.prevMonth}
                title={t.coach.groups.prevMonth}
                onClick={() => stepMonth(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm font-extrabold capitalize text-ink">
                {formatMonth(monthCursor.year, monthCursor.month, lang)}
              </span>
              <button
                type="button"
                className="kh-mini-btn pressable"
                aria-label={t.coach.groups.nextMonth}
                title={t.coach.groups.nextMonth}
                onClick={() => stepMonth(1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
            {periodMatrix && renderMatrix(periodMatrix)}
          </div>
        )}

        {mode === 'CUSTOM' && (
          <div className="space-y-2.5">
            <DateRangePills
              from={customFrom}
              to={customTo}
              fromLabel={t.common.from}
              toLabel={t.common.to}
              onFromChange={setCustomFrom}
              onToChange={setCustomTo}
            />
            {periodMatrix && renderMatrix(periodMatrix)}
          </div>
        )}
      </div>
    </ExpandRow>
  );
}
