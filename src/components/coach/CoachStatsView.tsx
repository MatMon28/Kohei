import { AlertTriangle, CalendarCheck2, Clock, UserCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import {
  computeAttendanceStats,
  computeCoachedHoursStats,
  computeInjuryStats,
  computePlannedHoursStats,
} from '../../utils/coachStats';
import { formatDay, rangeDays, shiftDay, todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Segmented } from '../common/Controls';
import { EmptyHint } from '../common/Tile';
import { BarRow, LineChart } from '../stats/charts';
import { StatCard } from '../stats/StatCard';

type CoachTimeframe = 'WEEK' | 'MONTH' | 'CUSTOM';

export function CoachStatsView() {
  const { state, lang, code, t } = useApp();
  const today = todayKey();
  const [timeframe, setTimeframe] = useState<CoachTimeframe>('WEEK');
  const [customFrom, setCustomFrom] = useState(() => shiftDay(today, -13));
  const [customTo, setCustomTo] = useState(today);
  const [groupFilterId, setGroupFilterId] = useState('');
  const [athleteFilterId, setAthleteFilterId] = useState('');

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

  const att = useMemo(
    () => computeAttendanceStats(state, dates, groupFilterId || undefined, athleteFilterId || undefined),
    [state, dates, groupFilterId, athleteFilterId],
  );
  const inj = useMemo(
    () => computeInjuryStats(state, groupFilterId || undefined, athleteFilterId || undefined),
    [state, groupFilterId, athleteFilterId],
  );
  const planned = useMemo(
    () => computePlannedHoursStats(state, dates, groupFilterId || undefined),
    [state, dates, groupFilterId],
  );
  const coached = useMemo(
    () => computeCoachedHoursStats(state, dates),
    [state, dates],
  );

  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const filterAthletes = useMemo(
    () =>
      groupFilterId
        ? state.coachAthletes.filter((a) => a.groupIds.includes(groupFilterId))
        : state.coachAthletes,
    [state.coachAthletes, groupFilterId],
  );

  const maxCoachedHours = Math.max(1, ...coached.map((c) => c.hours));
  const maxApHours = Math.max(1, ...planned.apparatusHours.map((a) => a.hours), ...planned.prepHours.map((p) => p.hours));
  const maxInjAp = Math.max(1, ...inj.byApparatus.map((a) => a.count));

  return (
    <div className="space-y-3">
      <div className="flex justify-center" data-no-swipe>
        <Segmented
          value={timeframe}
          onChange={setTimeframe}
          label={t.stats.timeframe}
          options={[
            { value: 'WEEK', label: t.stats.week },
            { value: 'MONTH', label: t.stats.month },
            { value: 'CUSTOM', label: t.stats.custom },
          ]}
        />
      </div>

      {timeframe === 'CUSTOM' && (
        <div className="kh-card grid grid-cols-2 gap-2 p-3">
          <input type="date" className="kh-input !min-h-9 !text-xs tabular-nums" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
          <input type="date" className="kh-input !min-h-9 !text-xs tabular-nums" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
        </div>
      )}

      {/* Group & Athlete Filter Chips */}
      {state.coachGroups.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-no-swipe>
          <button
            type="button"
            className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
            aria-pressed={!groupFilterId}
            onClick={() => { setGroupFilterId(''); setAthleteFilterId(''); }}
          >
            {t.coach.schedule.allGroupsChip}
          </button>
          {state.coachGroups.map((g) => (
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
              }}
            >
              {g.name}
            </button>
          ))}
          {filterAthletes.length > 0 && (
            <select
              className="kh-input !min-h-7 w-auto !px-2.5 !py-0 !text-xs"
              value={athleteFilterId}
              onChange={(e) => setAthleteFilterId(e.target.value)}
              aria-label={t.coach.groups.athletes}
            >
              <option value="">{t.coach.stats.allAthletes}</option>
              {filterAthletes.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* 1. Attendance % */}
      <StatCard
        id="attendance"
        keyPrefix="coach-stats:"
        title={t.coach.stats.attendanceTitle}
        icon={<CalendarCheck2 size={18} />}
        tone="FX"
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
              <LineChart
                series={[{ values: att.dailyPctSeries, tone: 'FX', dots: true }]}
                min={0}
                max={100}
                height={96}
                yLabels={['100%', '50%', '0%']}
                xLabels={[formatDay(dates[0], lang, 'tiny'), formatDay(dates[dates.length - 1], lang, 'tiny')]}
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

      {/* 2. Injuries & Limitations */}
      <StatCard
        id="injuries"
        keyPrefix="coach-stats:"
        title={t.coach.stats.injuriesTitle}
        icon={<AlertTriangle size={18} />}
        tone="FAIL"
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
    </div>
  );
}
