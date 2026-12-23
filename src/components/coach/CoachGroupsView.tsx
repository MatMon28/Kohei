import {
  AlertTriangle,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  UserCheck,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { cycleCoachAttendance, isInjuryActiveOnDate } from '../../context/actions';
import { useAppState, useAppUi } from '../../context/AppContext';
import type { Apparatus, AttendanceStatus, CoachAthlete, CoachGroup } from '../../types';
import { computeCoachRangeHours } from '../../utils/coachHours';
import { resolveEffectiveGroupDay } from '../../utils/coachSchedule';
import { computeGroupAttendanceMatrix, type GroupAttendanceMatrix } from '../../utils/coachStats';
import { dayKey, formatDay, formatMonth, parseDay, rangeDays, shiftDay, todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { matches } from '../../utils/search';
import { ActionDock } from '../common/ActionDock';
import { BodyPartIcon } from '../common/BodyPartIcon';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput, Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { SwipeTabs } from '../common/SwipeTabs';
import { EmptyHint, ExpandRow, StoredTile } from '../common/Tile';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { CoachPlacesManager } from './CoachPlacesManager';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';

type GroupsSubtab = 'groups' | 'athletes' | 'coaches';
type AttendanceMode = 'DAY' | 'MONTH' | 'CUSTOM';

const STATUS_TONE: Record<AttendanceStatus, 'OK' | 'PB' | 'FAIL'> = {
  PRESENT: 'OK',
  LATE: 'PB',
  ABSENT: 'FAIL',
};

function GroupAttendancePanel({ group, members }: { group: CoachGroup; members: CoachAthlete[] }) {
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

export function CoachGroupsView() {
  const { state, lang, code, t } = useAppState();
  const { openModal } = useAppUi();
  const { open: tourOpen, closeTour } = useCoachPageTour('groups');
  const [subtab, setSubtab] = useState<GroupsSubtab>('groups');
  const [athleteQuery, setAthleteQuery] = useState(() => readUiState().coachFilters?.athletes?.query ?? '');
  const [athleteGroupFilter, setAthleteGroupFilter] = useState(() => readUiState().coachFilters?.athletes?.groupFilterId ?? '');
  const [athleteFiltersOpen, setAthleteFiltersOpen] = useState(false);

  const updateAthleteQuery = (q: string) => {
    setAthleteQuery(q);
    patchCoachFilters('athletes', { query: q, groupFilterId: athleteGroupFilter });
  };
  const updateAthleteGroupFilter = (gid: string) => {
    setAthleteGroupFilter(gid);
    patchCoachFilters('athletes', { query: athleteQuery, groupFilterId: gid });
  };

  // Inline place form toggle (driven by Tile header + button)
  const [placeFormOpen, setPlaceFormOpen] = useState(false);

  const savedGroups = useMemo(() => state.coachGroups.filter((g) => !g.isTemporary), [state.coachGroups]);
  const placeMap = useMemo(() => new Map(state.coachPlaces.map((p) => [p.id, p])), [state.coachPlaces]);
  const personMap = useMemo(() => new Map(state.coachPeople.map((p) => [p.id, p])), [state.coachPeople]);
  const categoryMap = useMemo(() => new Map(state.coachCategories.map((c) => [c.id, c])), [state.coachCategories]);
  const groupMap = useMemo(() => new Map(state.coachGroups.map((g) => [g.id, g])), [state.coachGroups]);

  const membersByGroupId = useMemo(() => {
    const map = new Map<string, CoachAthlete[]>();
    for (const a of state.coachAthletes) {
      for (const gid of a.groupIds) {
        let list = map.get(gid);
        if (!list) {
          list = [];
          map.set(gid, list);
        }
        list.push(a);
      }
    }
    return map;
  }, [state.coachAthletes]);

  const groupsByCoachId = useMemo(() => {
    const map = new Map<string, CoachGroup[]>();
    for (const g of state.coachGroups) {
      for (const cid of g.coachIds) {
        let list = map.get(cid);
        if (!list) {
          list = [];
          map.set(cid, list);
        }
        list.push(g);
      }
    }
    return map;
  }, [state.coachGroups]);

  const activeInjuriesByAthlete = useMemo(() => {
    const today = todayKey();
    const map = new Map<string, { count: number; restricted: Apparatus[] }>();
    for (const inj of state.coachInjuries) {
      if (!isInjuryActiveOnDate(inj, today)) continue;
      const entry = map.get(inj.athleteId) ?? { count: 0, restricted: [] };
      entry.count += 1;
      for (const ap of inj.restrictedApparatus) {
        if (!entry.restricted.includes(ap)) entry.restricted.push(ap);
      }
      map.set(inj.athleteId, entry);
    }
    return map;
  }, [state.coachInjuries]);

  const weekDates = useMemo(
    () => weekDaysOf(weekStartOf(todayKey(), state.settings.weekStartsOnMonday)),
    [state.settings.weekStartsOnMonday],
  );

  const { coachPeople, coachGroups, coachRecurringPlans, coachDayPlans } = state;
  const weeklyHoursByCoachId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeCoachRangeHours>>();
    if (subtab !== 'coaches') return map;
    const sharedResolvedCache = new Map<string, ReturnType<typeof resolveEffectiveGroupDay>>();
    const slice = { coachPeople, coachGroups, coachRecurringPlans, coachDayPlans };
    for (const person of coachPeople) {
      map.set(person.id, computeCoachRangeHours(slice, person.id, weekDates, sharedResolvedCache));
    }
    return map;
  }, [subtab, coachPeople, coachGroups, coachRecurringPlans, coachDayPlans, weekDates]);

  const filteredAthletes = useMemo(
    () =>
      state.coachAthletes.filter((a) => {
        if (athleteGroupFilter && !a.groupIds.includes(athleteGroupFilter)) return false;
        return matches(athleteQuery, a.name);
      }),
    [state.coachAthletes, athleteGroupFilter, athleteQuery],
  );

  const dockAction = (() => {
    if (subtab === 'groups') {
      return {
        id: 'add-group',
        icon: <Plus size={20} strokeWidth={2.5} />,
        label: t.coach.groups.createGroup,
        tone: 'PB',
        onClick: () => openModal({ type: 'coachGroup', dockId: 'add-group' }),
      };
    }
    if (subtab === 'athletes') {
      return {
        id: 'add-athlete',
        icon: <Plus size={20} strokeWidth={2.5} />,
        label: t.coach.groups.addAthlete,
        tone: 'FX',
        onClick: () => openModal({ type: 'coachAthlete', defaultGroupId: athleteGroupFilter || undefined, dockId: 'add-athlete' }),
      };
    }
    if (subtab === 'coaches') {
      return {
        id: 'add-coach',
        icon: <Plus size={20} strokeWidth={2.5} />,
        label: t.coach.coaches.addCoach,
        tone: 'SR',
        onClick: () => openModal({ type: 'coachPerson', dockId: 'add-coach' }),
      };
    }
    return undefined;
  })();

  const groupsTourPreview = useMemo(() => (tourOpen && savedGroups.length === 0 ? getCoachTourPreview(lang) : null), [tourOpen, savedGroups.length, lang]);

  return (
    <div className="space-y-3">
      <div data-tour-id="coach-groups-subtabs">
        <SwipeTabs<GroupsSubtab>
          value={subtab}
          onChange={setSubtab}
          label={t.coach.nav.groups}
          pillClassName="mb-3"
            options={[
              { value: 'groups', label: t.coach.nav.groups },
              { value: 'athletes', label: t.coach.groups.athletes },
              { value: 'coaches', label: t.coach.groups.coachesSubtab },
            ]}
            renderPane={(tab) => {
              if (tab === 'groups') {
                return (
                  <div className="space-y-3" data-tour-id="coach-groups-list">
                    {groupsTourPreview && (
                      <section data-tone={groupsTourPreview.group.tone} className="kh-tile p-3 opacity-90 pointer-events-none" aria-hidden="true">
                        <div className="text-sm font-extrabold" data-tone-ink>{groupsTourPreview.group.name}</div>
                        <div className="text-xs opacity-75" data-tone-ink>
                          {groupsTourPreview.group.startTime}–{groupsTourPreview.group.endTime} · {groupsTourPreview.athletes.length} {t.coach.groups.athletes}
                        </div>
                      </section>
                    )}
                    {savedGroups.length > 0 ? (
                      savedGroups.map((group) => {
                        const members = membersByGroupId.get(group.id) ?? [];
                        const place = group.defaultPlaceId ? placeMap.get(group.defaultPlaceId) : undefined;
                        const coaches = group.coachIds.map((id) => personMap.get(id)).filter(Boolean);
                        const cats = group.categoryIds.map((id) => categoryMap.get(id)?.name).filter(Boolean);

                        return (
                          <StoredTile
                            key={group.id}
                            tileKey={`coach-grp:${group.id}`}
                            tone={group.tone}
                            icon={<Users size={20} />}
                            code={group.name}
                            label={group.name}
                            summary={`${members.length} ${t.coach.groups.athletes.toLowerCase()} · ${group.discipline === 'BOTH' ? t.coach.groups.bothDisciplines : t.discipline[group.discipline]}${cats.length ? ` · ${cats.join(', ')}` : ''}`}
                          >
                            <div className="space-y-3">
                              <div className="flex flex-wrap gap-1.5 text-xs">
                                <span className="kh-tag tabular-nums" data-tone={group.tone}>
                                  <Clock size={12} /> {group.trainingDays.map((wd) => t.plan.weekdaysShort[wd]).join(', ')} · {group.startTime}–{group.endTime}
                                </span>
                                {place && (
                                  <span className="kh-tag" data-tone={place.tone ?? 'NEUTRAL'}>
                                    <MapPin size={12} /> {place.name}
                                  </span>
                                )}
                                {coaches.map((c) => c && (
                                  <span key={c.id} className="kh-tag" data-tone={c.tone}>{c.name}</span>
                                ))}
                              </div>

                              {group.subgroups.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.groups.subgroupsTitle}</div>
                                  <div className="grid gap-1.5 sm:grid-cols-2">
                                    {group.subgroups.map((sg) => {
                                      const sgMembers = members.filter((m) => m.subgroupByGroup[group.id] === sg.id);
                                      return (
                                        <div key={sg.id} className="kh-inner p-2.5 text-xs">
                                          <div className="font-extrabold">{sg.name} ({sgMembers.length})</div>
                                          {sgMembers.length > 0 && (
                                            <div className="mt-1 text-muted">{sgMembers.map((m) => m.name).join(', ')}</div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              <GroupAttendancePanel group={group} members={members} />

                              <button
                                type="button"
                                className="kh-btn pressable w-full"
                                data-size="sm"
                                onClick={() => openModal({ type: 'coachGroup', groupId: group.id })}
                              >
                                <Pencil size={14} /> {t.coach.groups.editGroup}
                              </button>
                            </div>
                          </StoredTile>
                        );
                      })
                    ) : (
                      <section className="kh-card p-4">
                        <EmptyHint
                          action={
                            <button type="button" className="kh-btn pressable" data-variant="solid" onClick={() => openModal({ type: 'coachGroup' })}>
                              <Plus size={15} /> {t.coach.groups.createGroup}
                            </button>
                          }
                        >
                          {t.coach.training.noGroupsYet}
                        </EmptyHint>
                      </section>
                    )}

                    {/* Gym Places Tile */}
                    <StoredTile
                      tileKey="coach-grp:places"
                      tone="NEUTRAL"
                      icon={<MapPin size={20} />}
                      code={t.coach.settings.placesTitle}
                      label={t.coach.settings.placesTitle}
                      summary={`${state.coachPlaces.length}`}
                      onAdd={() => setPlaceFormOpen((v) => !v)}
                    >
                      <CoachPlacesManager variant="tile" formOpen={placeFormOpen} onFormOpenChange={setPlaceFormOpen} />
                    </StoredTile>
                  </div>
                );
              }

              if (tab === 'athletes') {
                return (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <SearchInput
                        className="flex-1"
                        value={athleteQuery}
                        onChange={updateAthleteQuery}
                        onClear={() => updateAthleteQuery('')}
                        clearLabel={t.common.clear}
                        placeholder={t.coach.athletes.searchPlaceholder}
                      />
                      {(athleteQuery.trim() || athleteGroupFilter) && (
                        <button
                          type="button"
                          className="kh-icon-btn pressable"
                          aria-label={t.common.resetFilters}
                          title={t.common.resetFilters}
                          onClick={() => {
                            setAthleteQuery('');
                            setAthleteGroupFilter('');
                            patchCoachFilters('athletes', { query: '', groupFilterId: '' });
                          }}
                        >
                          <RotateCcw size={16} />
                        </button>
                      )}
                      {savedGroups.length > 0 && (
                        <FilterToggleButton
                          open={athleteFiltersOpen}
                          onToggle={() => setAthleteFiltersOpen((v) => !v)}
                          label={t.common.filters}
                        />
                      )}
                    </div>

                    {savedGroups.length > 0 && (
                      <Collapse open={athleteFiltersOpen}>
                        <div className="kh-card space-y-2 p-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                              aria-pressed={!athleteGroupFilter}
                              onClick={() => updateAthleteGroupFilter('')}
                            >
                              {t.coach.schedule.allGroupsChip}
                            </button>
                            {savedGroups.map((g) => (
                              <button
                                key={g.id}
                                type="button"
                                data-tone={g.tone}
                                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                                aria-pressed={athleteGroupFilter === g.id}
                                onClick={() => updateAthleteGroupFilter(athleteGroupFilter === g.id ? '' : g.id)}
                              >
                                {g.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      </Collapse>
                    )}

                    {filteredAthletes.length > 0 ? (
                      <div className="space-y-1.5">
                        {filteredAthletes.map((ath) => {
                          const injuryInfo = activeInjuriesByAthlete.get(ath.id);
                          const injuryCount = injuryInfo?.count ?? 0;
                          const restrictedAps = injuryInfo?.restricted ?? [];
                          const cat = ath.categoryId ? categoryMap.get(ath.categoryId) : undefined;
                          return (
                            <button
                              key={ath.id}
                              type="button"
                              onClick={() => openModal({ type: 'coachAthlete', athleteId: ath.id })}
                              className="kh-card pressable flex w-full items-center justify-between gap-2.5 p-3 text-left"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-extrabold text-ink">{ath.name}</div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                  <span>{t.discipline[ath.discipline]}</span>
                                  {cat && <span>· {cat.name}</span>}
                                  {ath.groupIds.map((gid) => {
                                    const g = groupMap.get(gid);
                                    return g ? <span key={gid} className="kh-tag !py-0 text-[10px]" data-tone={g.tone}>{g.name}</span> : null;
                                  })}
                                </div>
                              </div>
                              {injuryCount > 0 && (
                                <div className="flex flex-none flex-wrap items-center justify-end gap-1">
                                  {restrictedAps.map((ap) => (
                                    <span key={ap} className="kh-tag !py-0 text-[10px]" data-tone={ap}>{code(ap)}</span>
                                  ))}
                                  <span className="kh-tag flex-none" data-tone="FAIL">
                                    <AlertTriangle size={12} /> {injuryCount}
                                  </span>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <section className="kh-card p-4">
                        <EmptyHint>{t.coach.athletes.noAthletesFound}</EmptyHint>
                      </section>
                    )}
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {state.coachPeople.length > 0 ? (
                    state.coachPeople.map((person) => {
                      const weekly = weeklyHoursByCoachId.get(person.id);
                      if (!weekly) return null;
                      const assignedGroups = groupsByCoachId.get(person.id) ?? [];
                      return (
                        <StoredTile
                          key={person.id}
                          tileKey={`coach-per:${person.id}`}
                          tone={person.tone}
                          icon={<UserCheck size={20} />}
                          code={person.name}
                          label={person.name}
                          summary={`${person.role} · ${weekly.totalHours}h/${t.coach.coaches.weekShort}`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="kh-tag tabular-nums" data-tone={person.tone}>
                                <Clock size={12} /> {weekly.totalHours}h ({weekly.hasManualOverride ? t.coach.coaches.customTag : t.coach.coaches.autoTag})
                              </span>
                              {assignedGroups.map((g) => (
                                <span key={g.id} className="kh-tag" data-tone={g.tone}>{g.name}</span>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                className="kh-btn pressable flex-1"
                                data-size="sm"
                                onClick={() => openModal({ type: 'coachHours', personId: person.id })}
                              >
                                <Clock size={14} /> {t.coach.coaches.editHours}
                              </button>
                              <button
                                type="button"
                                className="kh-btn pressable flex-1"
                                data-size="sm"
                                onClick={() => openModal({ type: 'coachPerson', personId: person.id })}
                              >
                                <Pencil size={14} /> {t.common.edit}
                              </button>
                            </div>
                          </div>
                        </StoredTile>
                      );
                    })
                  ) : (
                    <section className="kh-card p-4">
                      <EmptyHint>{t.coach.coaches.noCoaches}</EmptyHint>
                    </section>
                  )}
                </div>
              );
            }}
          />
      </div>

      {dockAction && <ActionDock tab="groups" label={t.coach.nav.groups} actions={[dockAction]} />}
      <CoachSpotlightTour
        tab="groups"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-groups-subtabs', title: t.coach.tour.groups.subtabsTitle, body: t.coach.tour.groups.subtabsBody },
          { targetId: 'coach-groups-list', title: t.coach.tour.groups.listTitle, body: t.coach.tour.groups.listBody },
          {
            targetSelector: '[data-dock-action="add-group"]',
            fallbackSelectors: ['[data-dock-action="add-athlete"]', '[data-dock-action="add-coach"]', '[data-dock]'],
            title: t.coach.tour.groups.dockAddTitle,
            body: t.coach.tour.groups.dockAddBody,
          },
        ]}
      />
    </div>
  );
}
