import type { Apparatus, AppState, AttendanceStatus, CoachAthlete, CoachGroup } from '../types';
import { orderGroupAthletes } from './coachGroups';
import { computeCoachRangeHours } from './coachHours';
import {
  computeBlockMinutes,
  resolveEffectiveAthleteDay,
  resolveEffectiveGroupDay,
  type AthleteScheduleStateSlice,
} from './coachSchedule';
import { getBlockSubgroupLanes } from './coachScheduleSplit';
import { parseDay, rangeDays, shiftDay, todayKey } from './dates';
import { weekDaysOf, weekStartOf } from './planning';

export interface CoachAttendanceStats {
  totalSlots: number;
  present: number;
  late: number;
  absent: number;
  pct: number | null;
  byGroup: Array<{ groupId: string; name: string; tone: string; present: number; late: number; absent: number; total: number; pct: number | null }>;
  byAthlete: Array<{ athleteId: string; name: string; present: number; late: number; absent: number; total: number; pct: number | null }>;
  dailyPctSeries: Array<number | null>;
}

export function computeAttendanceStats(
  state: Pick<AppState, 'coachGroups' | 'coachAthletes' | 'coachAttendance' | 'coachRecurringPlans' | 'coachDayPlans'>,
  dates: string[],
  groupIdFilter?: string,
  athleteIdFilter?: string,
): CoachAttendanceStats {
  const attMap = new Map<string, AttendanceStatus>();
  for (const rec of state.coachAttendance) {
    attMap.set(`${rec.date}:${rec.groupId}:${rec.athleteId}`, rec.status);
  }

  const groups = groupIdFilter ? state.coachGroups.filter((g) => g.id === groupIdFilter) : state.coachGroups;
  const athletesByGroupId = new Map<string, CoachAthlete[]>();
  for (const athlete of state.coachAthletes) {
    if (athleteIdFilter && athlete.id !== athleteIdFilter) continue;
    for (const gid of athlete.groupIds) {
      let list = athletesByGroupId.get(gid);
      if (!list) {
        list = [];
        athletesByGroupId.set(gid, list);
      }
      list.push(athlete);
    }
  }
  const groupTotals = new Map<string, { present: number; late: number; absent: number; total: number }>();
  const athleteTotals = new Map<string, { present: number; late: number; absent: number; total: number }>();

  let present = 0;
  let late = 0;
  let absent = 0;
  const dailyPctSeries: Array<number | null> = [];

  for (const date of dates) {
    let dayTotal = 0;
    let dayPresentOrLate = 0;

    for (const group of groups) {
      const athletes = athletesByGroupId.get(group.id);
      if (!athletes || athletes.length === 0) continue;
      const resolved = resolveEffectiveGroupDay(state, group, date);
      if (resolved.isRest || resolved.sessions.length === 0) continue;

      let gStat = groupTotals.get(group.id);
      if (!gStat) {
        gStat = { present: 0, late: 0, absent: 0, total: 0 };
        groupTotals.set(group.id, gStat);
      }

      for (const athlete of athletes) {
        const status = attMap.get(`${date}:${group.id}:${athlete.id}`) ?? 'PRESENT';
        let aStat = athleteTotals.get(athlete.id);
        if (!aStat) {
          aStat = { present: 0, late: 0, absent: 0, total: 0 };
          athleteTotals.set(athlete.id, aStat);
        }

        gStat.total += 1;
        aStat.total += 1;
        dayTotal += 1;

        if (status === 'PRESENT') {
          present += 1;
          gStat.present += 1;
          aStat.present += 1;
          dayPresentOrLate += 1;
        } else if (status === 'LATE') {
          late += 1;
          gStat.late += 1;
          aStat.late += 1;
          dayPresentOrLate += 1;
        } else {
          absent += 1;
          gStat.absent += 1;
          aStat.absent += 1;
        }
      }
    }

    dailyPctSeries.push(dayTotal > 0 ? Math.round((dayPresentOrLate / dayTotal) * 100) : null);
  }

  const totalSlots = present + late + absent;
  const pct = totalSlots > 0 ? Math.round(((present + late) / totalSlots) * 100) : null;

  const byGroup = groups
    .map((g) => {
      const st = groupTotals.get(g.id) ?? { present: 0, late: 0, absent: 0, total: 0 };
      return {
        groupId: g.id,
        name: g.name,
        tone: g.tone,
        ...st,
        pct: st.total > 0 ? Math.round(((st.present + st.late) / st.total) * 100) : null,
      };
    })
    .filter((row) => row.total > 0);

  const byAthlete = state.coachAthletes
    .filter((a) => !athleteIdFilter || a.id === athleteIdFilter)
    .map((a) => {
      const st = athleteTotals.get(a.id) ?? { present: 0, late: 0, absent: 0, total: 0 };
      return {
        athleteId: a.id,
        name: a.name,
        ...st,
        pct: st.total > 0 ? Math.round(((st.present + st.late) / st.total) * 100) : null,
      };
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => (a.pct ?? 100) - (b.pct ?? 100));

  return { totalSlots, present, late, absent, pct, byGroup, byAthlete, dailyPctSeries };
}

export interface GroupAttendanceMatrixRow {
  athleteId: string;
  name: string;
  subgroupId?: string;
  present: number;
  late: number;
  absent: number;
  total: number;
  pct: number | null;
  /** Parallel to `scheduledDates`. */
  statuses: AttendanceStatus[];
}

export interface GroupAttendanceMatrix {
  scheduledDates: string[];
  attended: number;
  present: number;
  late: number;
  absent: number;
  total: number;
  pct: number | null;
  rows: GroupAttendanceMatrixRow[];
}

export function computeGroupAttendanceMatrix(
  state: Pick<AppState, 'coachAthletes' | 'coachAttendance' | 'coachRecurringPlans' | 'coachDayPlans'>,
  group: CoachGroup,
  dates: string[],
): GroupAttendanceMatrix {
  const members = orderGroupAthletes(
    group,
    state.coachAthletes.filter((a) => a.groupIds.includes(group.id)),
  );

  const scheduledDates = dates.filter((date) => {
    const resolved = resolveEffectiveGroupDay(state, group, date);
    return !resolved.isRest && resolved.sessions.length > 0;
  });

  const attMap = new Map<string, AttendanceStatus>();
  for (const rec of state.coachAttendance) {
    if (rec.groupId === group.id) {
      attMap.set(`${rec.date}:${rec.athleteId}`, rec.status);
    }
  }

  let present = 0;
  let late = 0;
  let absent = 0;

  const rows: GroupAttendanceMatrixRow[] = members.map((athlete) => {
    let aPresent = 0;
    let aLate = 0;
    let aAbsent = 0;
    const statuses: AttendanceStatus[] = scheduledDates.map((date) => {
      const status = attMap.get(`${date}:${athlete.id}`) ?? 'PRESENT';
      if (status === 'PRESENT') {
        aPresent += 1;
        present += 1;
      } else if (status === 'LATE') {
        aLate += 1;
        late += 1;
      } else {
        aAbsent += 1;
        absent += 1;
      }
      return status;
    });
    const aTotal = aPresent + aLate + aAbsent;
    return {
      athleteId: athlete.id,
      name: athlete.name,
      subgroupId: athlete.subgroupByGroup[group.id],
      present: aPresent,
      late: aLate,
      absent: aAbsent,
      total: aTotal,
      pct: aTotal > 0 ? Math.round(((aPresent + aLate) / aTotal) * 100) : null,
      statuses,
    };
  });

  const total = present + late + absent;
  const attended = present + late;
  return {
    scheduledDates,
    attended,
    present,
    late,
    absent,
    total,
    pct: total > 0 ? Math.round((attended / total) * 100) : null,
    rows,
  };
}

export interface AthleteAttendanceDayEntry {
  groupId: string;
  groupName: string;
  groupTone: string;
  status: AttendanceStatus;
}

export interface AthleteAttendanceDayCell {
  date: string;
  inRange: boolean;
  isFuture: boolean;
  entries: AthleteAttendanceDayEntry[];
  /** Worst status if multiple groups trained that day: ABSENT > LATE > PRESENT. Undefined if no scheduled sessions. */
  status?: AttendanceStatus;
}

export interface AthleteAttendanceWeekRow {
  weekStart: string;
  /** Always 7 cells ordered by `orderedWeekdays(weekStartsOnMonday)`. */
  days: AthleteAttendanceDayCell[];
}

export interface AthleteAttendancePeriod {
  present: number;
  late: number;
  absent: number;
  attended: number;
  total: number;
  pct: number | null;
  weeks: AthleteAttendanceWeekRow[];
}

function worstAttendanceStatus(entries: AthleteAttendanceDayEntry[]): AttendanceStatus | undefined {
  if (entries.length === 0) return undefined;
  if (entries.some((e) => e.status === 'ABSENT')) return 'ABSENT';
  if (entries.some((e) => e.status === 'LATE')) return 'LATE';
  return 'PRESENT';
}

export function computeAthleteAttendancePeriod(
  state: Pick<AppState, 'coachGroups' | 'coachAttendance' | 'coachRecurringPlans' | 'coachDayPlans'>,
  athlete: Pick<CoachAthlete, 'id' | 'groupIds'>,
  fromDate: string,
  toDate: string,
  weekStartsOnMonday: boolean,
  today?: string,
): AthleteAttendancePeriod {
  const from = fromDate <= toDate ? fromDate : toDate;
  const to = fromDate <= toDate ? toDate : fromDate;
  const todayDate = today ?? todayKey();

  const attMap = new Map<string, AttendanceStatus>();
  for (const rec of state.coachAttendance) {
    if (rec.athleteId === athlete.id) {
      attMap.set(`${rec.date}:${rec.groupId}`, rec.status);
    }
  }

  const groupIdSet = new Set(athlete.groupIds);
  const athleteGroups = state.coachGroups.filter((g) => groupIdSet.has(g.id));

  let present = 0;
  let late = 0;
  let absent = 0;
  const dayDataMap = new Map<string, { entries: AthleteAttendanceDayEntry[]; status?: AttendanceStatus }>();

  for (const date of rangeDays(from, to)) {
    if (date > todayDate) continue;
    const entries: AthleteAttendanceDayEntry[] = [];
    for (const group of athleteGroups) {
      const resolved = resolveEffectiveGroupDay(state, group, date);
      if (resolved.isRest || resolved.sessions.length === 0) continue;
      const status = attMap.get(`${date}:${group.id}`) ?? 'PRESENT';
      entries.push({
        groupId: group.id,
        groupName: group.name,
        groupTone: group.tone,
        status,
      });
      if (status === 'PRESENT') present += 1;
      else if (status === 'LATE') late += 1;
      else absent += 1;
    }
    if (entries.length > 0) {
      dayDataMap.set(date, { entries, status: worstAttendanceStatus(entries) });
    }
  }

  const weeks: AthleteAttendanceWeekRow[] = [];
  let ws = weekStartOf(from, weekStartsOnMonday);
  while (ws <= to) {
    const days: AthleteAttendanceDayCell[] = weekDaysOf(ws).map((d) => {
      const inRange = d >= from && d <= to;
      const isFuture = d > todayDate;
      const data = inRange && !isFuture ? dayDataMap.get(d) : undefined;
      return {
        date: d,
        inRange,
        isFuture,
        entries: data?.entries ?? [],
        status: data?.status,
      };
    });
    weeks.push({ weekStart: ws, days });
    ws = shiftDay(ws, 7);
  }

  const total = present + late + absent;
  const attended = present + late;
  return {
    present,
    late,
    absent,
    attended,
    total,
    pct: total > 0 ? Math.round((attended / total) * 100) : null,
    weeks,
  };
}

export interface CoachInjuryStats {
  activeCount: number;
  archivedCount: number;
  avgRecoveryDays: number | null;
  byApparatus: Array<{ apparatus: Apparatus; count: number }>;
}

export function computeInjuryStats(
  state: Pick<AppState, 'coachInjuries' | 'coachAthletes'>,
  groupIdFilter?: string,
  athleteIdFilter?: string,
): CoachInjuryStats {
  const allowedAthletes = new Set(
    state.coachAthletes
      .filter((a) => (!groupIdFilter || a.groupIds.includes(groupIdFilter)) && (!athleteIdFilter || a.id === athleteIdFilter))
      .map((a) => a.id),
  );
  const injuries = state.coachInjuries.filter((inj) => allowedAthletes.has(inj.athleteId));

  let activeCount = 0;
  let archivedCount = 0;
  let recoverySum = 0;
  let recoveryCount = 0;
  const apCounts = new Map<Apparatus, number>();

  for (const inj of injuries) {
    if (inj.archived) {
      archivedCount += 1;
      if (inj.fromDate && inj.toDate) {
        const diffMs = parseDay(inj.toDate).getTime() - parseDay(inj.fromDate).getTime();
        const days = Math.max(0, Math.round(diffMs / 86_400_000));
        recoverySum += days;
        recoveryCount += 1;
      }
    } else {
      activeCount += 1;
    }
    for (const ap of inj.restrictedApparatus) {
      apCounts.set(ap, (apCounts.get(ap) ?? 0) + 1);
    }
  }

  const byApparatus = [...apCounts.entries()]
    .map(([apparatus, count]) => ({ apparatus, count }))
    .sort((a, b) => b.count - a.count);

  return {
    activeCount,
    archivedCount,
    avgRecoveryDays: recoveryCount > 0 ? Math.round((recoverySum / recoveryCount) * 10) / 10 : null,
    byApparatus,
  };
}

export interface CoachPlannedHoursStats {
  totalHours: number;
  apparatusHours: Array<{ apparatus: Apparatus; hours: number }>;
  prepHours: Array<{ categoryId: string; hours: number }>;
}

export function computePlannedHoursStats(
  state: Pick<AppState, 'coachGroups'> & AthleteScheduleStateSlice,
  dates: string[],
  groupIdFilter?: string,
  athleteIdFilter?: string,
): CoachPlannedHoursStats {
  const targetAthlete = athleteIdFilter
    ? state.coachAthletes?.find((a) => a.id === athleteIdFilter)
    : undefined;
  let groups = groupIdFilter ? state.coachGroups.filter((g) => g.id === groupIdFilter) : state.coachGroups;
  if (athleteIdFilter && targetAthlete) {
    groups = groups.filter((g) => targetAthlete.groupIds.includes(g.id));
  }
  const apMin = new Map<Apparatus, number>();
  const prepMin = new Map<string, number>();
  let totalMin = 0;

  for (const date of dates) {
    for (const group of groups) {
      const resolved = athleteIdFilter
        ? resolveEffectiveAthleteDay(state, group, athleteIdFilter, date)
        : resolveEffectiveGroupDay(state, group, date);
      if (resolved.isRest) continue;
      for (const session of resolved.sessions) {
        if (session.isRest) continue;
        for (const block of session.blocks) {
          const mins = block.minutes || computeBlockMinutes(block.startTime, block.endTime);
          totalMin += mins;
          if (!block.splitBySubgroup) {
            if (block.kind === 'APPARATUS') {
              const ap = block.activity as Apparatus;
              apMin.set(ap, (apMin.get(ap) ?? 0) + mins);
            } else {
              prepMin.set(block.activity, (prepMin.get(block.activity) ?? 0) + mins);
            }
          } else if (athleteIdFilter) {
            const subgroupId = targetAthlete?.subgroupByGroup[group.id];
            const lanes = getBlockSubgroupLanes(block, group);
            const matched = (subgroupId ? lanes.find((l) => l.id === subgroupId) : undefined) ?? lanes[0];
            const kind = matched?.detail?.kind ?? block.kind;
            const activity = matched?.detail?.activity ?? block.activity;
            if (kind === 'APPARATUS') {
              const ap = activity as Apparatus;
              apMin.set(ap, (apMin.get(ap) ?? 0) + mins);
            } else {
              prepMin.set(activity, (prepMin.get(activity) ?? 0) + mins);
            }
          } else {
            const entries = Object.values(block.bySubgroup ?? {});
            const slice = entries.length > 0 ? mins / entries.length : mins;
            for (const sub of entries) {
              if (sub.kind === 'APPARATUS') {
                const ap = sub.activity as Apparatus;
                apMin.set(ap, (apMin.get(ap) ?? 0) + slice);
              } else {
                prepMin.set(sub.activity, (prepMin.get(sub.activity) ?? 0) + slice);
              }
            }
          }
        }
      }
    }
  }

  return {
    totalHours: Math.round((totalMin / 60) * 100) / 100,
    apparatusHours: [...apMin.entries()]
      .map(([apparatus, m]) => ({ apparatus, hours: Math.round((m / 60) * 100) / 100 }))
      .sort((a, b) => b.hours - a.hours),
    prepHours: [...prepMin.entries()]
      .map(([categoryId, m]) => ({ categoryId, hours: Math.round((m / 60) * 100) / 100 }))
      .sort((a, b) => b.hours - a.hours),
  };
}

export function computeCoachedHoursStats(
  state: Pick<AppState, 'coachPeople' | 'coachGroups' | 'coachRecurringPlans' | 'coachDayPlans'>,
  dates: string[],
): Array<{ coachId: string; name: string; tone: string; hours: number; hasManualOverride: boolean }> {
  const sharedResolvedCache = new Map<string, ReturnType<typeof resolveEffectiveGroupDay>>();
  return state.coachPeople
    .map((person) => {
      const res = computeCoachRangeHours(state, person.id, dates, sharedResolvedCache);
      return {
        coachId: person.id,
        name: person.name,
        tone: person.tone,
        hours: res.totalHours,
        hasManualOverride: res.hasManualOverride,
      };
    })
    .sort((a, b) => b.hours - a.hours);
}
