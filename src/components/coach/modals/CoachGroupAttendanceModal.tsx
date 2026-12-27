import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { type ReactElement, useMemo, useRef, useState } from 'react';
import { cycleCoachAttendance, isInjuryActiveOnDate } from '../../../context/actions';
import { useAppState, useAppUi } from '../../../context/AppContext';
import type { AttendanceStatus } from '../../../types';
import { cn } from '../../../utils/cn';
import { groupMembersBySubgroup } from '../../../utils/coachGroups';
import {
  computeGroupAttendanceMatrix,
  type GroupAttendanceMatrix,
  type GroupAttendanceMatrixRow,
} from '../../../utils/coachStats';
import {
  dayKey,
  formatDay,
  formatMonth,
  parseDay,
  rangeDays,
  shiftDay,
  todayKey,
  weekdayKeyOf,
} from '../../../utils/dates';
import { fmt } from '../../../utils/search';
import { BodyPartIcon } from '../../common/BodyPartIcon';
import { Segmented } from '../../common/Controls';
import { DateRangePills } from '../../common/DateRangePills';
import { Modal } from '../../common/Modal';
import { MonthCalendarModal } from '../../common/MonthCalendarModal';
import { PeriodNavigator } from '../../common/PeriodNavigator';
import { ReturnToTodayButton, useFitsSideButton } from '../../common/ReturnToTodayButton';
import { EmptyHint } from '../../common/Tile';

type AttendanceMode = 'DAY' | 'MONTH' | 'CUSTOM';

interface MatrixSubgroupBucket {
  id: string;
  label: string;
  rows: GroupAttendanceMatrixRow[];
  attended: number;
  total: number;
}

const STATUS_TONE: Record<AttendanceStatus, 'OK' | 'PB' | 'FAIL'> = {
  PRESENT: 'OK',
  LATE: 'PB',
  ABSENT: 'FAIL',
};

function formatPctSummary(attended: number, total: number): string {
  if (total <= 0) return '—';
  return `${Math.round((attended / total) * 100)}% · ${attended}/${total}`;
}

function AttendanceKpiCard({
  present,
  late,
  absent,
  labels,
}: {
  present: number;
  late: number;
  absent: number;
  labels: Record<AttendanceStatus, string>;
}): ReactElement {
  const attended = present + late;
  const total = attended + absent;
  const tiles: Array<{ status: AttendanceStatus; count: number }> = [
    { status: 'PRESENT', count: present },
    { status: 'LATE', count: late },
    { status: 'ABSENT', count: absent },
  ];

  return (
    <div className="kh-inner space-y-2.5 p-3">
      <div className="grid grid-cols-3 gap-2">
        {tiles.map(({ status, count }) => (
          <div
            key={status}
            data-tone={STATUS_TONE[status]}
            className="rounded-xl bg-tone p-2 text-center"
          >
            <div className="text-xl font-extrabold leading-tight tabular-nums" data-tone-ink>
              {count}
            </div>
            <div className="mt-0.5 text-[11px] font-bold" data-tone-ink>
              {labels[status]}
            </div>
          </div>
        ))}
      </div>
      <div className="text-center text-xs font-bold tabular-nums text-muted">
        {formatPctSummary(attended, total)}
      </div>
    </div>
  );
}

export function CoachGroupAttendanceModal({
  groupId,
  onClose,
}: {
  groupId: string;
  onClose: () => void;
}): ReactElement | null {
  const { state, mutate, lang, t } = useAppState();
  const { openModal } = useAppUi();
  const today = todayKey();
  const todayDate = useMemo(() => parseDay(today), [today]);
  const todayYear = todayDate.getFullYear();
  const todayMonth = todayDate.getMonth();
  const monthNavRef = useRef<HTMLDivElement>(null);
  const fitsSide = useFitsSideButton(monthNavRef);
  const [mode, setMode] = useState<AttendanceMode>('DAY');
  const [dayDate, setDayDate] = useState(today);
  const [calOpen, setCalOpen] = useState(false);
  const [monthCursor, setMonthCursor] = useState(() => ({
    year: todayYear,
    month: todayMonth,
  }));
  const [customFrom, setCustomFrom] = useState(() => shiftDay(today, -13));
  const [customTo, setCustomTo] = useState(today);

  const {
    coachGroups,
    coachAthletes,
    coachAttendance,
    coachRecurringPlans,
    coachDayPlans,
    coachInjuries,
  } = state;

  const group = useMemo(
    () => coachGroups.find((g) => g.id === groupId),
    [coachGroups, groupId],
  );

  const members = useMemo(
    () => (group ? coachAthletes.filter((a) => a.groupIds.includes(group.id)) : []),
    [coachAthletes, group],
  );

  const dayBuckets = useMemo(
    () => (group ? groupMembersBySubgroup(group, members, false) : []),
    [group, members],
  );

  const dayStatusMap = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    if (!group) return map;
    for (const rec of coachAttendance) {
      if (rec.groupId === group.id && rec.date === dayDate) {
        map.set(rec.athleteId, rec.status);
      }
    }
    return map;
  }, [coachAttendance, group, dayDate]);

  const dayCounts = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const athlete of members) {
      const status = dayStatusMap.get(athlete.id) ?? 'PRESENT';
      if (status === 'PRESENT') present += 1;
      else if (status === 'LATE') late += 1;
      else absent += 1;
    }
    return { present, late, absent };
  }, [members, dayStatusMap]);

  const dayInjuriesByAthlete = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!group || mode !== 'DAY') return map;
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
  }, [group, mode, coachInjuries, dayDate]);

  const statsSlice = useMemo(
    () => ({ coachAthletes, coachAttendance, coachRecurringPlans, coachDayPlans }),
    [coachAthletes, coachAttendance, coachRecurringPlans, coachDayPlans],
  );

  const periodMatrix = useMemo<GroupAttendanceMatrix | null>(() => {
    if (!group || mode === 'DAY') return null;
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
  }, [group, mode, monthCursor, today, customFrom, customTo, statsSlice]);

  const matrixBuckets = useMemo<MatrixSubgroupBucket[]>(() => {
    if (!group || !periodMatrix || group.subgroups.length === 0) return [];
    const subgroupIds = new Set(group.subgroups.map((sg) => sg.id));
    const bySubgroup = new Map<string, GroupAttendanceMatrixRow[]>();
    const unassigned: GroupAttendanceMatrixRow[] = [];

    for (const row of periodMatrix.rows) {
      if (row.subgroupId && subgroupIds.has(row.subgroupId)) {
        const list = bySubgroup.get(row.subgroupId);
        if (list) list.push(row);
        else bySubgroup.set(row.subgroupId, [row]);
      } else {
        unassigned.push(row);
      }
    }

    const toBucket = (id: string, label: string, rows: GroupAttendanceMatrixRow[]): MatrixSubgroupBucket => {
      let attended = 0;
      let total = 0;
      for (const r of rows) {
        attended += r.present + r.late;
        total += r.total;
      }
      return { id, label, rows, attended, total };
    };

    const buckets: MatrixSubgroupBucket[] = [];
    for (const sg of group.subgroups) {
      const rows = bySubgroup.get(sg.id) ?? [];
      if (rows.length > 0) {
        buckets.push(toBucket(sg.id, sg.name, rows));
      }
    }
    if (unassigned.length > 0) {
      buckets.push(toBucket('__unassigned__', t.coach.groups.unassignedSubgroup, unassigned));
    }
    return buckets;
  }, [group, periodMatrix, t.coach.groups.unassignedSubgroup]);

  if (!group) return null;

  const hasSubgroups = group.subgroups.length > 0;

  const stepMonth = (delta: -1 | 1) => {
    setMonthCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const renderMatrixRow = (matrix: GroupAttendanceMatrix, row: GroupAttendanceMatrixRow) => {
    const lastDateIdx = matrix.scheduledDates.length - 1;
    return (
      <tr key={row.athleteId}>
        <td
          className="kh-attendance-sticky max-w-[8.5rem] truncate border-r border-line/60 pl-3 pr-2.5 text-xs font-bold text-ink"
          title={row.name}
        >
          {row.name}
        </td>
        <td className="whitespace-nowrap px-2 text-right text-[11px] font-extrabold tabular-nums text-ink">
          {row.pct !== null ? `${row.pct}%` : '—'}
          <span className="ml-1 font-semibold text-muted">
            {row.present + row.late}/{row.total}
          </span>
        </td>
        {row.statuses.map((st, idx) => {
          const d = matrix.scheduledDates[idx];
          const dateLabel = formatDay(d, lang, 'short');
          const statusLabel = t.coach.attendance[st];
          return (
            <td key={d} className={cn('px-0.5 text-center', idx === lastDateIdx && 'pr-3')}>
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
      </tr>
    );
  };

  const renderMatrix = (matrix: GroupAttendanceMatrix) => {
    if (matrix.scheduledDates.length === 0) {
      return <EmptyHint variant="inset">{t.coach.groups.noSessionsInPeriod}</EmptyHint>;
    }
    if (matrix.rows.length === 0) {
      return <EmptyHint variant="inset">{t.coach.athletes.noAthletesFound}</EmptyHint>;
    }

    const colSpan = matrix.scheduledDates.length + 2;
    const lastDateIdx = matrix.scheduledDates.length - 1;

    return (
      <div className="space-y-2.5">
        <AttendanceKpiCard
          present={matrix.present}
          late={matrix.late}
          absent={matrix.absent}
          labels={t.coach.attendance}
        />
        <div className="no-scrollbar overflow-x-auto rounded-2xl border border-line bg-card py-2.5">
          <table className="w-full border-separate border-spacing-x-0 border-spacing-y-1">
            <thead>
              <tr>
                <th className="kh-attendance-sticky max-w-[8.5rem] truncate border-r border-line/60 pl-3 pr-2.5 text-left text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                  {t.coach.groups.athletes}
                </th>
                <th className="whitespace-nowrap px-2 text-right text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                  %
                </th>
                {matrix.scheduledDates.map((d, idx) => {
                  const dateAria = fmt(t.coach.groups.openDayAttendance, {
                    date: formatDay(d, lang, 'long'),
                  });
                  return (
                    <th
                      key={d}
                      className={cn('px-0.5 text-center align-bottom', idx === lastDateIdx && 'pr-3')}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setDayDate(d);
                          setMode('DAY');
                        }}
                        className="pressable mx-auto flex min-w-7 flex-col items-center rounded-lg px-1 py-0.5 text-[10px] font-extrabold tabular-nums text-muted hover:bg-inset hover:text-ink"
                        aria-label={dateAria}
                        title={dateAria}
                      >
                        <span>{t.plan.weekdaysShort[weekdayKeyOf(d)]}</span>
                        <span>{d.slice(8, 10)}</span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {hasSubgroups
                ? matrixBuckets.flatMap((bucket) => [
                    <tr key={`sg-${bucket.id}`}>
                      <td colSpan={colSpan} className="bg-inset p-0">
                        <div className="sticky left-0 inline-flex items-center gap-2 bg-inset px-3 py-1">
                          <span className="whitespace-nowrap text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted">
                            {bucket.label}
                          </span>
                          <span className="whitespace-nowrap text-[10px] font-bold tabular-nums text-muted">
                            {formatPctSummary(bucket.attended, bucket.total)}
                          </span>
                        </div>
                      </td>
                    </tr>,
                    ...bucket.rows.map((row) => renderMatrixRow(matrix, row)),
                  ])
                : matrix.rows.map((row) => renderMatrixRow(matrix, row))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <Modal
      title={group.name}
      eyebrow={t.coach.groups.attendanceSection}
      tone={group.tone}
      wide
      tall
      onClose={onClose}
      footer={
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="solid"
          onClick={onClose}
        >
          {t.common.done}
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex justify-center">
          <Segmented<AttendanceMode>
            uniform
            variant="pill"
            value={mode}
            onChange={setMode}
            label={t.coach.groups.attendanceSection}
            options={[
              { value: 'DAY', label: t.coach.groups.dayView },
              { value: 'MONTH', label: t.coach.groups.monthView },
              { value: 'CUSTOM', label: t.coach.groups.customView },
            ]}
          />
        </div>

        {mode === 'DAY' && (
          <div className="space-y-3">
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

            {members.length > 0 ? (
              <>
                <AttendanceKpiCard
                  present={dayCounts.present}
                  late={dayCounts.late}
                  absent={dayCounts.absent}
                  labels={t.coach.attendance}
                />
                <div className="space-y-3">
                  {dayBuckets.map((bucket) => {
                    const subAttended = bucket.athletes.filter(
                      (a) => (dayStatusMap.get(a.id) ?? 'PRESENT') !== 'ABSENT',
                    ).length;
                    const subTotal = bucket.athletes.length;
                    return (
                      <div key={bucket.id} className="space-y-1.5">
                        {hasSubgroups && (
                          <div className="flex items-center justify-between gap-2 px-1">
                            <span className="truncate text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
                              {bucket.subgroup?.name ?? t.coach.groups.unassignedSubgroup}
                            </span>
                            <span className="flex-none text-[11px] font-bold tabular-nums text-muted">
                              {formatPctSummary(subAttended, subTotal)}
                            </span>
                          </div>
                        )}
                        <div className="space-y-1.5">
                          {bucket.athletes.map((athlete) => {
                            const status = dayStatusMap.get(athlete.id) ?? 'PRESENT';
                            const injuryParts = dayInjuriesByAthlete.get(athlete.id);
                            return (
                              <div
                                key={athlete.id}
                                className="flex items-center justify-between gap-2.5 rounded-2xl border border-line bg-card px-3 py-2.5"
                              >
                                <button
                                  type="button"
                                  className="pressable flex min-w-0 flex-1 items-center gap-2 text-left"
                                  onClick={() => openModal({ type: 'coachAthlete', athleteId: athlete.id })}
                                >
                                  <span className="truncate text-sm font-extrabold text-ink">
                                    {athlete.name}
                                  </span>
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
                                </button>
                                <button
                                  type="button"
                                  className="kh-tag pressable flex-none"
                                  data-tone={STATUS_TONE[status]}
                                  aria-label={`${athlete.name}: ${t.coach.attendance[status]}`}
                                  onClick={() =>
                                    mutate((s) => cycleCoachAttendance(s, dayDate, group.id, athlete.id))
                                  }
                                >
                                  {t.coach.attendance[status]}
                                </button>
                              </div>
                            );
                          })}
                        </div>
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
          <div className="space-y-3">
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
                  <span>{formatMonth(monthCursor.year, monthCursor.month, lang)}</span>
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
                {(monthCursor.year !== todayYear || monthCursor.month !== todayMonth) && fitsSide && (
                  <ReturnToTodayButton
                    label={t.coach.groups.currentMonth}
                    tone={group.tone}
                    onClick={() => setMonthCursor({ year: todayYear, month: todayMonth })}
                  />
                )}
              </div>
              {(monthCursor.year !== todayYear || monthCursor.month !== todayMonth) && !fitsSide && (
                <div className="mt-2 flex justify-center">
                  <ReturnToTodayButton
                    label={t.coach.groups.currentMonth}
                    tone={group.tone}
                    onClick={() => setMonthCursor({ year: todayYear, month: todayMonth })}
                  />
                </div>
              )}
            </div>
            {periodMatrix && renderMatrix(periodMatrix)}
          </div>
        )}

        {mode === 'CUSTOM' && (
          <div className="space-y-3">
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
    </Modal>
  );
}
