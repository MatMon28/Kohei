import { AlertTriangle, CalendarCheck2, Clock, RotateCcw, UserCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState } from '../../context/AppContext';
import { normalizeCoachGroupModeSettings } from '../../context/appStorage';
import { useCoachGroupModeOptional } from '../../context/CoachGroupModeContext';
import { prepCategoryName } from '../../data/prepCategories';
import { hasGroupRecapActivity } from '../../utils/coachGroupMode';
import { isGroupArchived } from '../../utils/coachGroups';
import {
  computeAttendanceStats,
  computeCoachedHoursStats,
  computeInjuryStats,
  computePlannedHoursStats,
} from '../../utils/coachStats';
import { formatDay, rangeDays, shiftDay, todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
import { SearchSelectField } from '../common/SearchSelectField';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { EmptyHint } from '../common/Tile';
import { BarRow, InteractiveLineChart, type InteractiveChartBucket } from '../stats/charts';
import { StatCard } from '../stats/StatCard';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';
import { GroupRecapCard } from './GroupRecapCard';

type CoachTimeframe = 'WEEK' | 'MONTH' | 'CUSTOM';

export function CoachStatsView() {
  const { state, lang, code, t } = useAppState();
  const groupModeCtx = useCoachGroupModeOptional();
  const groupModeActive = groupModeCtx?.groupModeActive ?? false;
  const groupModeSettings = useMemo(
    () => groupModeCtx?.groupModeSettings ?? normalizeCoachGroupModeSettings(state.settings.coach?.groupMode),
    [groupModeCtx?.groupModeSettings, state.settings.coach?.groupMode],
  );
  const { open: tourOpen, closeTour } = useCoachPageTour('stats');
  const today = todayKey();
  const [timeframe, setTimeframe] = useState<CoachTimeframe>(() => (readUiState().coachFilters?.stats?.timeframe as CoachTimeframe) ?? 'WEEK');
  const [customFrom, setCustomFrom] = useState(() => shiftDay(today, -13));
  const [customTo, setCustomTo] = useState(today);
  const [groupFilterId, setGroupFilterId] = useState(() => readUiState().coachFilters?.stats?.groupFilterId ?? '');
  const [athleteFilterId, setAthleteFilterId] = useState(() => readUiState().coachFilters?.stats?.athleteFilterId ?? '');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const persistStatsFilters = (next: { timeframe?: CoachTimeframe; groupFilterId?: string; athleteFilterId?: string }) => {
    patchCoachFilters('stats', {
      timeframe: next.timeframe ?? timeframe,
      groupFilterId: next.groupFilterId ?? groupFilterId,
      athleteFilterId: next.athleteFilterId ?? athleteFilterId,
    });
  };

  const dates = useMemo(() => {
    if (timeframe === 'WEEK') {
      return weekDaysOf(weekStartOf(today, state.settings.weekStartsOnMonday));
    }
    if (timeframe === 'MONTH') {
      return rangeDays(shiftDay(today, -29), today);
    }
    const from = customFrom <= customTo ? customFrom : customTo;
    const to = customFrom <= customTo ? customTo : customFrom;
    return rangeDays(from, to);
  }, [timeframe, today, state.settings.weekStartsOnMonday, customFrom, customTo]);

  const {
    coachGroups,
    coachAthletes,
    coachAttendance,
    coachInjuries,
    coachPeople,
    coachRecurringPlans,
    coachDayPlans,
    coachAthleteRecurringPlans,
    coachAthleteDayPlans,
  } = state;

  const att = useMemo(
    () => computeAttendanceStats(
      { coachGroups, coachAthletes, coachAttendance, coachRecurringPlans, coachDayPlans },
      dates,
      groupFilterId || undefined,
      athleteFilterId || undefined,
    ),
    [coachGroups, coachAthletes, coachAttendance, coachRecurringPlans, coachDayPlans, dates, groupFilterId, athleteFilterId],
  );
  const inj = useMemo(
    () => computeInjuryStats({ coachInjuries, coachAthletes }, groupFilterId || undefined, athleteFilterId || undefined),
    [coachInjuries, coachAthletes, groupFilterId, athleteFilterId],
  );
  const planned = useMemo(
    () =>
      computePlannedHoursStats(
        {
          coachGroups,
          coachAthletes,
          coachRecurringPlans,
          coachDayPlans,
          coachAthleteRecurringPlans,
          coachAthleteDayPlans,
        },
        dates,
        groupFilterId || undefined,
        athleteFilterId || undefined,
      ),
    [
      coachGroups,
      coachAthletes,
      coachRecurringPlans,
      coachDayPlans,
      coachAthleteRecurringPlans,
      coachAthleteDayPlans,
      dates,
      groupFilterId,
      athleteFilterId,
    ],
  );
  const coached = useMemo(
    () => computeCoachedHoursStats({ coachPeople, coachGroups, coachRecurringPlans, coachDayPlans }, dates),
    [coachPeople, coachGroups, coachRecurringPlans, coachDayPlans, dates],
  );

  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const filterAthletes = useMemo(
    () =>
      groupFilterId
        ? state.coachAthletes.filter((a) => a.groupIds.includes(groupFilterId))
        : state.coachAthletes,
    [state.coachAthletes, groupFilterId],
  );

  const attendanceBuckets: InteractiveChartBucket[] = useMemo(
    () =>
      dates.map((d) => ({
        key: d,
        label: formatDay(d, lang, 'long'),
        shortLabel: formatDay(d, lang, 'tiny'),
      })),
    [dates, lang],
  );

  const isDirty = timeframe !== 'WEEK' || Boolean(groupFilterId) || Boolean(athleteFilterId);
  const handleReset = () => {
    setTimeframe('WEEK');
    setGroupFilterId('');
    setAthleteFilterId('');
    persistStatsFilters({ timeframe: 'WEEK', groupFilterId: '', athleteFilterId: '' });
  };

  const maxCoachedHours = Math.max(1, ...coached.map((c) => c.hours));
  const maxApHours = Math.max(1, ...planned.apparatusHours.map((a) => a.hours), ...planned.prepHours.map((p) => p.hours));
  const maxInjAp = Math.max(1, ...inj.byApparatus.map((a) => a.count));

  const hasRecapForFilter = useMemo(
    () => hasGroupRecapActivity(state, groupFilterId || undefined),
    [state, groupFilterId],
  );
  const lastGroupId = groupModeSettings.lastGroupId;
  const showGroupRecap =
    state.coachGroups.length > 0 &&
    (groupModeActive ||
      hasRecapForFilter ||
      Boolean(lastGroupId && (!groupFilterId || groupFilterId === lastGroupId)));
  const filterGroups = useMemo(
    () =>
      coachGroups.filter((g) => {
        if (g.isTemporary) return false;
        if (!isGroupArchived(g)) return true;
        return g.id === groupFilterId || att.byGroup.some((r) => r.groupId === g.id);
      }),
    [coachGroups, groupFilterId, att.byGroup],
  );
  const defaultRecapGroupId = useMemo(() => {
    if (groupFilterId) return groupFilterId;
    const pool = filterGroups.length > 0 ? filterGroups : coachGroups;
    if (lastGroupId && pool.some((g) => g.id === lastGroupId)) return lastGroupId;
    const withLogs = pool.find((g) => hasGroupRecapActivity(state, g.id));
    return withLogs?.id ?? pool[0]?.id;
  }, [groupFilterId, filterGroups, coachGroups, lastGroupId, state]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" data-tour-id="coach-stats-controls">
        <div className="hidden sm:block" />
        <Segmented
          uniform
          value={timeframe}
          onChange={(val) => { setTimeframe(val); persistStatsFilters({ timeframe: val }); }}
          label={t.stats.timeframe}
          variant="pill"
          options={[
            { value: 'WEEK', label: t.stats.week },
            { value: 'MONTH', label: t.stats.month },
            { value: 'CUSTOM', label: t.stats.custom },
          ]}
        />
        <div className="flex shrink-0 items-center justify-end gap-1.5">
          {isDirty && (
            <button
              type="button"
              className="kh-icon-btn pressable border border-line bg-card"
              aria-label={t.stats.reset}
              title={t.stats.reset}
              onClick={handleReset}
            >
              <RotateCcw size={15} />
            </button>
          )}
          {state.coachGroups.length > 0 && (
            <FilterToggleButton
              open={filtersOpen}
              onToggle={() => setFiltersOpen((v) => !v)}
              label={t.common.filters}
            />
          )}
        </div>
      </div>

      {timeframe === 'CUSTOM' && (
        <DateRangePills
          from={customFrom}
          to={customTo}
          fromLabel={t.common.from}
          toLabel={t.common.to}
          onFromChange={setCustomFrom}
          onToChange={setCustomTo}
        />
      )}

      {/* Group & Athlete Filter Panel */}
      {state.coachGroups.length > 0 && (
        <Collapse open={filtersOpen}>
          <div className="kh-card space-y-2 p-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                aria-pressed={!groupFilterId}
                onClick={() => { setGroupFilterId(''); setAthleteFilterId(''); persistStatsFilters({ groupFilterId: '', athleteFilterId: '' }); }}
              >
                {t.coach.schedule.allGroupsChip}
              </button>
              {filterGroups.map((g) => {
                const archived = isGroupArchived(g);
                return (
                  <button
                    key={g.id}
                    type="button"
                    data-tone={g.tone}
                    className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                    aria-pressed={groupFilterId === g.id}
                    onClick={() => {
                      const next = groupFilterId === g.id ? '' : g.id;
                      setGroupFilterId(next);
                      setAthleteFilterId('');
                      persistStatsFilters({ groupFilterId: next, athleteFilterId: '' });
                    }}
                  >
                    <span>
                      {g.name}
                      {archived && <span className="opacity-70"> ({t.common.archived})</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            {filterAthletes.length > 0 && (
              <SearchSelectField
                size="sm"
                value={athleteFilterId || undefined}
                onChange={(id) => {
                  const next = id ?? '';
                  setAthleteFilterId(next);
                  persistStatsFilters({ athleteFilterId: next });
                }}
                placeholder={t.coach.stats.allAthletes}
                emptyOptionLabel={t.coach.stats.allAthletes}
                ariaLabel={t.coach.groups.athletes}
                options={filterAthletes.map((a) => ({ id: a.id, label: a.name }))}
              />
            )}
          </div>
        </Collapse>
      )}

      {/* 0. Multi-Gymnast Group Recap Matrix (shown when active or logs exist for selected group) */}
      {showGroupRecap && (
        <GroupRecapCard
          forcedGroupId={groupFilterId || undefined}
          defaultGroupId={defaultRecapGroupId}
        />
      )}

      {/* 1. Attendance % */}
      <div data-tour-id="coach-stats-cards">
      <StatCard
        id="attendance"
        keyPrefix="coach-stats:"
        title={t.coach.stats.attendanceTitle}
        icon={<CalendarCheck2 size={18} />}
        tone="FX"
        defaultOpen
        headerMeta={att.pct !== null ? `${att.pct}%` : '—'}
        summary={
          <div>
            <div className="mb-2 flex items-baseline gap-2.5">
              <span className="text-[2.25rem] font-extrabold leading-none tabular-nums text-tone-accent">
                {att.pct !== null ? `${att.pct}%` : '—'}
              </span>
              <span className="text-xs font-semibold text-muted tabular-nums">
                {att.present} {t.coach.attendance.PRESENT} · {att.late} {t.coach.attendance.LATE} · {att.absent} {t.coach.attendance.ABSENT}
              </span>
            </div>
            {dates.length > 1 && (
              <InteractiveLineChart
                series={[
                  {
                    id: 'attendance',
                    name: t.coach.stats.attendanceTitle,
                    tone: 'FX',
                    values: att.dailyPctSeries,
                  },
                ]}
                buckets={attendanceBuckets}
                min={0}
                max={100}
                height={96}
                yLabels={['100%', '50%', '0%']}
                unit="%"
                label={t.coach.stats.attendanceTitle}
              />
            )}
          </div>
        }
      >
        <div className="space-y-3">
          {att.byGroup.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.nav.groups}</div>
              {att.byGroup.map((row) => (
                <BarRow
                  key={row.groupId}
                  tone={row.tone}
                  lead={<span className="w-24 truncate text-xs font-extrabold">{row.name}</span>}
                  pct={row.pct}
                  value={row.pct !== null ? `${row.pct}%` : '—'}
                  sub={`${row.present + row.late}/${row.total}`}
                />
              ))}
            </div>
          )}
          {att.byAthlete.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.groups.athletes}</div>
              {att.byAthlete.map((row) => (
                <BarRow
                  key={row.athleteId}
                  tone="FX"
                  lead={<span className="w-24 truncate text-xs font-extrabold">{row.name}</span>}
                  pct={row.pct}
                  value={row.pct !== null ? `${row.pct}%` : '—'}
                  sub={`${row.absent} ${t.coach.training.absentShort}`}
                />
              ))}
            </div>
          )}
          {att.totalSlots === 0 && <EmptyHint>{t.coach.stats.noAttendanceData}</EmptyHint>}
        </div>
      </StatCard>
      </div>

      {/* 2. Injuries & Limitations */}
      <StatCard
        id="injuries"
        keyPrefix="coach-stats:"
        title={t.coach.stats.injuriesTitle}
        icon={<AlertTriangle size={18} />}
        tone="FAIL"
        defaultOpen
        headerMeta={`${inj.activeCount}`}
        summary={
          <div className="flex flex-wrap items-baseline gap-4">
            <div>
              <span className="text-[2.25rem] font-extrabold leading-none tabular-nums text-tone-accent">{inj.activeCount}</span>
              <span className="ml-1.5 text-xs font-semibold text-muted">{t.coach.stats.activeInjuries}</span>
            </div>
            <div>
              <span className="text-xl font-extrabold tabular-nums">{inj.archivedCount}</span>
              <span className="ml-1.5 text-xs font-semibold text-muted">{t.coach.stats.archivedInjuries}</span>
            </div>
            {inj.avgRecoveryDays !== null && (
              <span className="kh-tag tabular-nums" data-tone="NEUTRAL">
                ~{inj.avgRecoveryDays}d {t.coach.stats.avgRecovery}
              </span>
            )}
          </div>
        }
      >
        {inj.byApparatus.length > 0 ? (
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.stats.affectedApparatus}</div>
            {inj.byApparatus.map((row) => (
              <BarRow
                key={row.apparatus}
                tone={row.apparatus}
                lead={<span className="flex w-16 items-center gap-1.5 text-xs font-extrabold"><ApparatusIcon apparatus={row.apparatus} size={14} />{code(row.apparatus)}</span>}
                pct={Math.round((row.count / maxInjAp) * 100)}
                value={String(row.count)}
              />
            ))}
          </div>
        ) : (
          <EmptyHint>{t.coach.injuries.noActive}</EmptyHint>
        )}
      </StatCard>

      {/* 3. Apparatus & Prep Hours */}
      <StatCard
        id="planned-hours"
        keyPrefix="coach-stats:"
        title={t.coach.stats.plannedHoursTitle}
        icon={<Clock size={18} />}
        tone="HB"
        defaultOpen
        headerMeta={`${planned.totalHours}h`}
        summary={
          <div className="flex items-baseline gap-2.5">
            <span className="text-[2.25rem] font-extrabold leading-none tabular-nums text-tone-accent">
              {planned.totalHours}h
            </span>
            <span className="text-xs font-semibold text-muted">{t.coach.stats.totalPlanned}</span>
          </div>
        }
      >
        <div className="space-y-3">
          {planned.apparatusHours.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.schedule.apparatus}</div>
              {planned.apparatusHours.map((row) => (
                <BarRow
                  key={row.apparatus}
                  tone={row.apparatus}
                  lead={<span className="flex w-16 items-center gap-1.5 text-xs font-extrabold"><ApparatusIcon apparatus={row.apparatus} size={14} />{code(row.apparatus)}</span>}
                  pct={Math.round((row.hours / maxApHours) * 100)}
                  value={`${row.hours}h`}
                />
              ))}
            </div>
          )}
          {planned.prepHours.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.coach.nav.prep}</div>
              {planned.prepHours.map((row) => {
                const cat = prepCatMap.get(row.categoryId);
                return (
                  <BarRow
                    key={row.categoryId}
                    tone={cat?.tone ?? 'COND'}
                    lead={<span className="w-24 truncate text-xs font-extrabold">{cat ? prepCategoryName(cat, lang) : row.categoryId}</span>}
                    pct={Math.round((row.hours / maxApHours) * 100)}
                    value={`${row.hours}h`}
                  />
                );
              })}
            </div>
          )}
          {planned.totalHours === 0 && <EmptyHint>{t.coach.training.noBlocksToday}</EmptyHint>}
        </div>
      </StatCard>

      {/* 4. Coached Hours */}
      <StatCard
        id="coached-hours"
        keyPrefix="coach-stats:"
        title={t.coach.stats.coachedHoursTitle}
        icon={<UserCheck size={18} />}
        tone="SR"
        defaultOpen
        headerMeta={`${coached.length}`}
        summary={
          <div className="flex flex-wrap gap-2">
            {coached.map((c) => (
              <span key={c.coachId} className="kh-tag tabular-nums" data-tone={c.tone}>
                {c.name}: {c.hours}h
              </span>
            ))}
          </div>
        }
      >
        {coached.length > 0 ? (
          <div className="space-y-2">
            {coached.map((c) => (
              <BarRow
                key={c.coachId}
                tone={c.tone}
                lead={<span className="w-24 truncate text-xs font-extrabold">{c.name}</span>}
                pct={Math.round((c.hours / maxCoachedHours) * 100)}
                value={`${c.hours}h`}
                sub={c.hasManualOverride ? t.coach.coaches.customTag : t.coach.coaches.autoTag}
              />
            ))}
          </div>
        ) : (
          <EmptyHint>{t.coach.coaches.noCoaches}</EmptyHint>
        )}
      </StatCard>
      <CoachSpotlightTour
        tab="stats"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-stats-controls', title: t.coach.tour.stats.controlsTitle, body: t.coach.tour.stats.controlsBody },
          ...(showGroupRecap
            ? [{ targetId: 'coach-stats-group-recap', fallbackSelectors: ['[data-tour-id="coach-stats-cards"]'], title: t.coach.tour.stats.groupRecapTitle, body: t.coach.tour.stats.groupRecapBody }]
            : []),
          { targetId: 'coach-stats-cards', title: t.coach.tour.stats.cardsTitle, body: t.coach.tour.stats.cardsBody },
        ]}
      />
    </div>
  );
}
