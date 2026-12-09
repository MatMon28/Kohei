import { TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ENVIRONMENTS, ROUTINE_TYPES } from '../../data/apparatus';
import { prepCategoryName } from '../../data/prepCategories';
import type { EnvironmentTag, Language, RoutineType } from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay, formatMinutes, formatMonth, parseDay, shiftDay, todayKey } from '../../utils/dates';
import {
  computeAttemptQuickStats, computePrepPlanQuickStats,
  type AttemptChartMetric, type PrepChartMetric, type PrepMetricSeries,
} from '../../utils/itemStats';
import { fmt, formatScore } from '../../utils/search';
import {
  buildTimeBuckets, previousRange, resolveRange, shiftedRange,
  type BucketGranularity, type TimeBucket, type Timeframe,
} from '../../utils/stats';
import { Collapse } from '../common/Collapse';
import { DateRangePills, FilterToggleButton, Segmented, Switch } from '../common/Controls';
import { Modal } from '../common/Modal';
import { BarRow, InteractiveLineChart, type InteractiveChartBucket, type InteractiveChartSeries } from '../stats/charts';

const EMPTY_ATTEMPTS: UAttempt[] = [];

function formatBucketLabels(bucket: TimeBucket, granularity: BucketGranularity, lang: Language): InteractiveChartBucket {
  if (granularity === 'daily') {
    return { key: bucket.key, label: formatDay(bucket.from, lang, 'long'), shortLabel: formatDay(bucket.from, lang, 'tiny') };
  }
  if (granularity === 'weekly') {
    const shortFrom = formatDay(bucket.from, lang, 'tiny');
    return { key: bucket.key, label: `${shortFrom} – ${formatDay(bucket.to, lang, 'tiny')}`, shortLabel: shortFrom };
  }
  const [y, m] = bucket.key.split('-').map(Number);
  const shortMonth = new Intl.DateTimeFormat(lang === 'it' ? 'it-IT' : 'en-GB', { month: 'short' }).format(parseDay(bucket.from));
  return { key: bucket.key, label: formatMonth(y || 2026, (m || 1) - 1, lang), shortLabel: shortMonth };
}

function DeltaTag({ delta, suffix = '', decimals, lang }: { delta: number | null; suffix?: string; decimals?: number; lang: Language }) {
  if (delta === null) return null;
  const positive = delta >= 0;
  const absText = decimals !== undefined ? formatScore(Math.abs(delta), lang, decimals) : String(Math.abs(delta));
  const text = `${positive ? '+' : '-'}${absText}${suffix}`;
  return (
    <span className="kh-tag border border-line/40 tabular-nums" data-tone={positive ? 'OK' : 'FAIL'}>
      {text}
    </span>
  );
}

function formatWeightTag(kg: number): string {
  return `${kg > 0 ? `+${kg}` : kg}kg`;
}

export function QuickStatsModal({
  kind,
  targetId,
  onClose,
}: {
  kind: 'routine' | 'skill' | 'prep';
  targetId: string;
  onClose: () => void;
}) {
  const { state, t, lang, code, apparatusName, skillName, resolveSkill } = useApp();
  const today = todayKey();

  const [timeframe, setTimeframe] = useState<Timeframe>('week');
  const [custom, setCustom] = useState(() => ({ from: shiftDay(today, -13), to: today }));
  const [filterOpen, setFilterOpen] = useState(false);
  const [lengths, setLengths] = useState<RoutineType[]>([]);
  const [environments, setEnvironments] = useState<EnvironmentTag[]>([]);
  const [compareOn, setCompareOn] = useState(false);

  const range = useMemo(() => resolveRange(timeframe, custom, today), [timeframe, custom, today]);
  const prev = useMemo(() => previousRange(range), [range]);
  const [compareStart, setCompareStart] = useState(() => prev.from);
  const [lastPrevFrom, setLastPrevFrom] = useState(prev.from);
  if (lastPrevFrom !== prev.from) {
    setLastPrevFrom(prev.from);
    setCompareStart(prev.from);
  }

  const [attemptMetric, setAttemptMetric] = useState<AttemptChartMetric>('hit');
  const [prepMetric, setPrepMetric] = useState<PrepChartMetric>('completion');

  const meta = useMemo(() => {
    if (kind === 'routine') {
      const routine = state.routines.find((r) => r.id === targetId);
      const isVault = Boolean(routine?.isVault);
      return {
        tone: routine?.apparatus ?? 'SR',
        eyebrow: routine ? `${code(routine.apparatus)} · ${apparatusName(routine.apparatus)}` : t.terms.routine,
        title: routine?.name ?? t.common.deletedItem,
        isVault,
        isSetsReps: false,
      };
    }
    if (kind === 'skill') {
      const skill = resolveSkill(targetId);
      return {
        tone: skill?.apparatus ?? 'HB',
        eyebrow: skill ? `${code(skill.apparatus)} · ${apparatusName(skill.apparatus)}` : t.terms.skill,
        title: skill ? skillName(skill) : t.common.deletedItem,
        isVault: false,
        isSetsReps: false,
      };
    }
    const plan = state.prepPlans.find((p) => p.id === targetId);
    const category = plan ? state.prepCategories.find((c) => c.id === plan.categoryId) : undefined;
    return {
      tone: category?.tone ?? 'COND',
      eyebrow: category ? prepCategoryName(category, lang) : t.nav.prep,
      title: plan?.name ?? t.common.deletedItem,
      isVault: false,
      isSetsReps: plan?.mode === 'SETS_REPS',
    };
  }, [kind, targetId, state.routines, state.prepPlans, state.prepCategories, code, apparatusName, resolveSkill, skillName, lang, t.terms.routine, t.terms.skill, t.nav.prep, t.common.deletedItem]);

  const { allAttempts, allPlanLogs } = useMemo(() => {
    if (kind === 'prep') {
      return {
        allAttempts: EMPTY_ATTEMPTS,
        allPlanLogs: state.prepLogs.filter((l) => l.planId === targetId),
      };
    }
    const indexed = getAttemptIndex(state).byTargetId.get(targetId) ?? EMPTY_ATTEMPTS;
    const filtered = indexed.filter((a) => (kind === 'skill' ? a.kind === 'skill' : a.kind !== 'skill'));
    return { allAttempts: filtered, allPlanLogs: [] };
  }, [kind, targetId, state]);

  const { granularity, buckets } = useMemo(() => buildTimeBuckets(range.days), [range.days]);
  const chartBuckets = useMemo(() => buckets.map((b) => formatBucketLabels(b, granularity, lang)), [buckets, granularity, lang]);
  const granularityPctLabel = granularity === 'daily' ? t.stats.dailyPct : granularity === 'weekly' ? t.stats.weeklyPct : t.stats.monthlyPct;
  const granularityPlainLabel = granularity === 'daily' ? t.stats.daily : granularity === 'weekly' ? t.stats.weekly : t.stats.monthly;

  const compRange = useMemo(() => (compareOn ? shiftedRange(compareStart, range.days.length) : null), [compareOn, compareStart, range.days.length]);
  const compBuckets = useMemo(() => (compRange ? buildTimeBuckets(compRange.days).buckets : null), [compRange]);
  const compEndLabel = compRange ? formatDay(compRange.to, lang, 'short') : '';

  const attemptStats = useMemo(
    () => (kind === 'prep'
      ? null
      : computeAttemptQuickStats(allAttempts, range, compRange, buckets, compBuckets, {
          lengths: kind === 'routine' && !meta.isVault ? lengths : undefined,
          environments,
        })),
    [kind, allAttempts, range, compRange, buckets, compBuckets, meta.isVault, lengths, environments],
  );

  const prepStats = useMemo(
    () => (kind === 'prep'
      ? computePrepPlanQuickStats(allPlanLogs, range, compRange, buckets, compBuckets)
      : null),
    [kind, allPlanLogs, range, compRange, buckets, compBuckets],
  );

  const hasAnyEver = kind === 'prep' ? allPlanLogs.length > 0 : allAttempts.length > 0;
  const hasDataInRange = kind === 'prep' ? (prepStats?.sessionsCount ?? 0) > 0 : (attemptStats?.total ?? 0) > 0;

  const showLengthsFilter = kind === 'routine' && !meta.isVault;
  const showEnvFilter = kind === 'routine' || kind === 'skill';
  const activeFilterCount = (showLengthsFilter ? lengths.length : 0) + (showEnvFilter ? environments.length : 0) + (compareOn ? 1 : 0);

  const toggleLength = (len: RoutineType) => {
    setLengths((curr) => (curr.includes(len) ? curr.filter((x) => x !== len) : [...curr, len]));
  };
  const toggleEnv = (env: EnvironmentTag) => {
    setEnvironments((curr) => (curr.includes(env) ? curr.filter((x) => x !== env) : [...curr, env]));
  };

  const attemptChartConfig = useMemo(() => {
    if (!attemptStats) return null;
    const options: Array<{
      id: AttemptChartMetric;
      label: string;
      min: number;
      max: number;
      unit: string;
      yLabels: string[];
      isPct: boolean;
      data: { values: Array<number | null>; compareValues: Array<number | null> | null };
    }> = [
      {
        id: 'hit',
        label: t.quickStats.metricHit,
        min: 0,
        max: 100,
        unit: '%',
        yLabels: ['100%', '50%', '0%'],
        isPct: true,
        data: attemptStats.chartSeriesByMetric.hit,
      },
    ];
    if (attemptStats.chartSeriesByMetric.rating) {
      options.push({
        id: 'rating',
        label: t.quickStats.metricRating,
        min: 1,
        max: 5,
        unit: '',
        yLabels: ['5', '3', '1'],
        isPct: false,
        data: attemptStats.chartSeriesByMetric.rating,
      });
    }
    if (attemptStats.chartSeriesByMetric.stuck) {
      options.push({
        id: 'stuck',
        label: t.quickStats.metricStuck,
        min: 0,
        max: 100,
        unit: '%',
        yLabels: ['100%', '50%', '0%'],
        isPct: true,
        data: attemptStats.chartSeriesByMetric.stuck,
      });
    }
    const active = options.find((o) => o.id === attemptMetric) ?? options[0];
    const series: InteractiveChartSeries[] = [
      { id: active.id, name: active.label, tone: meta.tone, values: active.data.values },
    ];
    if (compareOn && compRange && active.data.compareValues) {
      series.push({
        id: 'compare',
        name: `${formatDay(compRange.from, lang, 'tiny')}–${formatDay(compRange.to, lang, 'tiny')}`,
        tone: 'NEUTRAL',
        values: active.data.compareValues,
        dashed: true,
      });
    }
    return { options, active, series };
  }, [attemptStats, attemptMetric, meta.tone, compareOn, compRange, lang, t.quickStats.metricHit, t.quickStats.metricRating, t.quickStats.metricStuck]);

  const prepChartConfig = useMemo(() => {
    if (!prepStats) return null;
    const options: Array<{
      id: PrepChartMetric;
      label: string;
      isPct: boolean;
      data: PrepMetricSeries;
    }> = [];
    if (prepStats.chartSeriesByMetric.completion) {
      options.push({
        id: 'completion',
        label: t.quickStats.metricCompletion,
        isPct: true,
        data: prepStats.chartSeriesByMetric.completion,
      });
    }
    options.push({
      id: 'sessions',
      label: t.quickStats.metricSessions,
      isPct: false,
      data: prepStats.chartSeriesByMetric.sessions,
    });
    const active = options.find((o) => o.id === prepMetric) ?? options[0];
    const series: InteractiveChartSeries[] = [
      { id: active.id, name: active.label, tone: meta.tone, values: active.data.values },
    ];
    if (compareOn && compRange && active.data.compareValues) {
      series.push({
        id: 'compare',
        name: `${formatDay(compRange.from, lang, 'tiny')}–${formatDay(compRange.to, lang, 'tiny')}`,
        tone: 'NEUTRAL',
        values: active.data.compareValues,
        dashed: true,
      });
    }
    const maxSessions = active.isPct
      ? 100
      : Math.max(2, ...series.flatMap((s) => s.values.filter((v): v is number => v !== null)));
    return {
      options,
      active,
      series,
      min: 0,
      max: maxSessions,
      unit: active.isPct ? '%' : '',
      yLabels: active.isPct ? ['100%', '50%', '0%'] : [String(maxSessions), String(Math.round(maxSessions / 2)), '0'],
    };
  }, [prepStats, prepMetric, meta.tone, compareOn, compRange, lang, t.quickStats.metricCompletion, t.quickStats.metricSessions]);

  const attemptKpiCount = attemptStats
    ? 1 + (attemptStats.avgRating !== null ? 1 : 0) + (attemptStats.stuckPct !== null ? 1 : 0)
    : 0;
  const prepKpiCount = prepStats
    ? (prepStats.hasTrackedSets ? (prepStats.totalMinutes > 0 ? 3 : 2) : 2)
    : 0;
  const kpiGridClass = (kind === 'prep' ? prepKpiCount : attemptKpiCount) === 3
    ? 'grid grid-cols-3 gap-2'
    : (kind === 'prep' ? prepKpiCount : attemptKpiCount) === 2
      ? 'grid grid-cols-2 gap-2'
      : 'grid grid-cols-1 gap-2';

  return (
    <Modal title={meta.title} eyebrow={meta.eyebrow} tone={meta.tone} wide onClose={onClose}>
      <div className="space-y-3.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <Segmented
                variant="pill"
                value={timeframe}
                onChange={setTimeframe}
                label={t.stats.timeframe}
                options={[
                  { value: 'week', label: t.stats.week },
                  { value: 'month', label: t.stats.month },
                  { value: 'custom', label: t.stats.custom },
                ]}
              />
            </div>
            <div className="relative flex-none">
              <FilterToggleButton
                open={filterOpen}
                onToggle={() => setFilterOpen((v) => !v)}
                activeCount={activeFilterCount}
                label={t.stats.filters}
              />
              {activeFilterCount > 0 && (
                <span className="pointer-events-none absolute right-1.5 top-1.5 size-1.5 rounded-full bg-tone-accent" aria-hidden="true" />
              )}
            </div>
          </div>

          {timeframe === 'custom' && (
            <DateRangePills
              from={custom.from}
              to={custom.to}
              max={today}
              fromLabel={t.common.from}
              toLabel={t.common.to}
              onFromChange={(from) => { if (from) setCustom((c) => ({ ...c, from })); }}
              onToChange={(to) => { if (to) setCustom((c) => ({ ...c, to })); }}
            />
          )}

          <Collapse open={filterOpen}>
            <div className="space-y-3 rounded-2xl bg-inset p-3">
              {showLengthsFilter && (
                <div>
                  <span className="kh-label">{t.stats.lengths}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {ROUTINE_TYPES.map((len) => (
                      <button
                        key={len}
                        type="button"
                        data-tone={meta.tone}
                        className="kh-chip pressable !min-h-8 !px-3 !text-xs"
                        aria-pressed={lengths.includes(len)}
                        onClick={() => toggleLength(len)}
                      >
                        {t.routineType[len]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {showEnvFilter && (
                <div>
                  <span className="kh-label">{t.env.title}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {ENVIRONMENTS.map((env) => (
                      <button
                        key={env}
                        type="button"
                        data-tone={meta.tone}
                        className="kh-chip pressable !min-h-8 !px-3 !text-xs"
                        aria-pressed={environments.includes(env)}
                        onClick={() => toggleEnv(env)}
                      >
                        {t.env[env]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className={cn('space-y-2', (showLengthsFilter || showEnvFilter) && 'border-t border-line/70 pt-2.5')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">{t.stats.comparePeriod}</span>
                  <Switch checked={compareOn} onChange={setCompareOn} label={t.stats.comparePeriod} />
                </div>
                {compareOn && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                      aria-pressed={compareStart === prev.from}
                      onClick={() => setCompareStart(prev.from)}
                    >
                      {t.stats.previous}
                    </button>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-muted">
                      <span>{t.stats.compareStart}</span>
                      <span className="kh-date-pill">
                        <input
                          type="date"
                          value={compareStart}
                          max={today}
                          onChange={(e) => { if (e.target.value) setCompareStart(e.target.value); }}
                          aria-label={t.stats.compareStart}
                        />
                      </span>
                    </label>
                    <span className="text-[11px] font-bold tabular-nums text-muted">→ {compEndLabel}</span>
                  </div>
                )}
              </div>
            </div>
          </Collapse>
        </div>

        {!hasAnyEver ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl bg-inset px-4 py-8 text-center">
            <span data-tone={meta.tone} className="grid size-11 place-items-center rounded-full bg-tone text-tone-ink">
              <TrendingUp size={20} data-tone-ink />
            </span>
            <p className="text-sm font-bold text-muted">{t.quickStats.nothingLogged}</p>
          </div>
        ) : !hasDataInRange ? (
          <p className="rounded-2xl bg-inset px-3 py-6 text-center text-[0.8125rem] font-medium text-muted">
            {t.stats.noData}
          </p>
        ) : attemptStats && attemptChartConfig ? (
          <>
            <div className={kpiGridClass}>
              <div className="kh-soft p-2.5 sm:p-3" data-tone={meta.tone}>
                <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] opacity-80" data-tone-ink>
                  {t.quickStats.hitRate}
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                  <span className="text-xl sm:text-2xl font-extrabold leading-tight tabular-nums" data-tone-ink>
                    {attemptStats.pct ?? 0}%
                  </span>
                  <DeltaTag delta={attemptStats.deltas.pct} suffix="%" lang={lang} />
                </div>
                <div className="mt-0.5 truncate text-[0.6875rem] font-bold tabular-nums opacity-75">
                  {attemptStats.nailed}/{attemptStats.total}
                </div>
              </div>

              {attemptStats.avgRating !== null && (
                <div className="rounded-2xl bg-inset p-2.5 sm:p-3">
                  <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                    {t.quickStats.avgRating}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                    <span className="text-xl sm:text-2xl font-extrabold leading-tight tabular-nums text-ink">
                      {formatScore(attemptStats.avgRating, lang)}
                      <span className="ml-0.5 text-xs font-bold text-muted">/ 5</span>
                    </span>
                    <DeltaTag delta={attemptStats.deltas.avgRating} decimals={1} lang={lang} />
                  </div>
                </div>
              )}

              {attemptStats.stuckPct !== null && (
                <div className="rounded-2xl bg-inset p-2.5 sm:p-3">
                  <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                    {t.quickStats.stuck}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                    <span className="text-xl sm:text-2xl font-extrabold leading-tight tabular-nums text-ink">
                      {attemptStats.stuckPct}%
                    </span>
                    <DeltaTag delta={attemptStats.deltas.stuckPct} suffix="%" lang={lang} />
                  </div>
                  <div className="mt-0.5 truncate text-[0.6875rem] font-bold tabular-nums text-muted">
                    {attemptStats.stuckCount}/{attemptStats.landedCount}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5 rounded-2xl border border-line bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="kh-tag">{attemptChartConfig.active.isPct ? granularityPctLabel : granularityPlainLabel}</span>
                {attemptChartConfig.options.length > 1 && (
                  <div role="group" aria-label={t.stats.timeframe} className="flex flex-wrap gap-1">
                    {attemptChartConfig.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-tone={meta.tone}
                        aria-pressed={attemptChartConfig.active.id === opt.id}
                        onClick={() => setAttemptMetric(opt.id)}
                        className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <InteractiveLineChart
                label={meta.title}
                series={attemptChartConfig.series}
                buckets={chartBuckets}
                min={attemptChartConfig.active.min}
                max={attemptChartConfig.active.max}
                yLabels={attemptChartConfig.active.yLabels}
                unit={attemptChartConfig.active.unit}
                height={152}
              />
            </div>

            {attemptStats.byEnvironment.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-line bg-card p-3">
                <div className="kh-label !mb-1">{t.quickStats.byEnvironment}</div>
                <div className="space-y-2">
                  {attemptStats.byEnvironment.map((row) => (
                    <BarRow
                      key={row.env}
                      tone={meta.tone}
                      lead={<span className="w-28 flex-none truncate text-xs font-bold text-ink">{t.env[row.env]}</span>}
                      pct={row.pct}
                      value={`${row.pct}%`}
                      sub={`${row.nailed}/${row.total}`}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        ) : prepStats && prepChartConfig ? (
          <>
            <div className={kpiGridClass}>
              {prepStats.hasTrackedSets ? (
                <>
                  <div className="kh-soft p-2.5 sm:p-3" data-tone={meta.tone}>
                    <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] opacity-80" data-tone-ink>
                      {t.quickStats.avgCompletion}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                      <span className="text-xl sm:text-2xl font-extrabold leading-tight tabular-nums" data-tone-ink>
                        {prepStats.avgCompletionPct ?? 0}%
                      </span>
                      <DeltaTag delta={prepStats.deltas.completionPct} suffix="%" lang={lang} />
                    </div>
                  </div>

                  <div className="rounded-2xl bg-inset p-2.5 sm:p-3">
                    <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                      {t.quickStats.sessions}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                      <span className="text-xl sm:text-2xl font-extrabold leading-tight tabular-nums text-ink">
                        {prepStats.sessionsCount}
                      </span>
                      <DeltaTag delta={prepStats.deltas.sessions} lang={lang} />
                    </div>
                  </div>

                  {prepStats.totalMinutes > 0 && (
                    <div className="rounded-2xl bg-inset p-2.5 sm:p-3">
                      <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                        {t.quickStats.avgDuration}
                      </div>
                      <div className="mt-0.5 text-xl sm:text-2xl font-extrabold leading-tight tabular-nums text-ink">
                        {formatMinutes(prepStats.totalMinutes)}
                      </div>
                      <div className="mt-0.5 truncate text-[0.6875rem] font-bold tabular-nums text-muted">
                        {fmt(t.quickStats.perSession, { time: formatMinutes(prepStats.avgMinutes) })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="kh-soft p-2.5 sm:p-3" data-tone={meta.tone}>
                    <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] opacity-80" data-tone-ink>
                      {t.quickStats.sessions}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                      <span className="text-xl sm:text-2xl font-extrabold leading-tight tabular-nums" data-tone-ink>
                        {prepStats.sessionsCount}
                      </span>
                      <DeltaTag delta={prepStats.deltas.sessions} lang={lang} />
                    </div>
                  </div>

                  <div className="rounded-2xl bg-inset p-2.5 sm:p-3">
                    <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] text-muted">
                      {t.quickStats.avgDuration}
                    </div>
                    <div className="mt-0.5 text-xl sm:text-2xl font-extrabold leading-tight tabular-nums text-ink">
                      {prepStats.totalMinutes > 0 ? formatMinutes(prepStats.totalMinutes) : '–'}
                    </div>
                    {prepStats.totalMinutes > 0 && (
                      <div className="mt-0.5 truncate text-[0.6875rem] font-bold tabular-nums text-muted">
                        {fmt(t.quickStats.perSession, { time: formatMinutes(prepStats.avgMinutes) })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2.5 rounded-2xl border border-line bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="kh-tag">{prepChartConfig.active.isPct ? granularityPctLabel : granularityPlainLabel}</span>
                {prepChartConfig.options.length > 1 && (
                  <div role="group" aria-label={t.stats.timeframe} className="flex flex-wrap gap-1">
                    {prepChartConfig.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-tone={meta.tone}
                        aria-pressed={prepChartConfig.active.id === opt.id}
                        onClick={() => setPrepMetric(opt.id)}
                        className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <InteractiveLineChart
                label={meta.title}
                series={prepChartConfig.series}
                buckets={chartBuckets}
                min={prepChartConfig.min}
                max={prepChartConfig.max}
                yLabels={prepChartConfig.yLabels}
                unit={prepChartConfig.unit}
                height={152}
              />
            </div>

            {meta.isSetsReps && prepStats.byExercise.length > 0 && (
              <div className="space-y-2.5 rounded-2xl border border-line bg-card p-3">
                <div className="kh-label !mb-1">{t.quickStats.byExercise}</div>
                <div className="space-y-2.5">
                  {prepStats.byExercise.map((ex) => {
                    const fmtAmt = (v: number) => (ex.achievedUnit === 's' ? `${v}${t.prep.secShort}` : `${v} ${t.prep.repsShort}`);
                    return (
                      <div key={ex.key} data-tone={meta.tone} className="space-y-1.5 rounded-xl bg-inset p-2.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="min-w-0 flex-1 truncate font-extrabold text-ink">{ex.name}</span>
                          {ex.completionPct !== null && (
                            <span className="flex-none font-extrabold tabular-nums text-ink">{ex.completionPct}%</span>
                          )}
                        </div>
                        {ex.completionPct !== null && (
                          <div className="kh-bar-track !h-1.5">
                            <div className="kh-bar-fill" style={{ width: `${ex.completionPct}%` }} />
                          </div>
                        )}
                        {(ex.maxWeightKg !== null || ex.bestAchieved !== null) && (
                          <div className="flex flex-wrap gap-1.5">
                            {ex.maxWeightKg !== null && (
                              ex.latestWeightKg !== null && ex.latestWeightKg !== ex.maxWeightKg ? (
                                <>
                                  <span className="kh-tag tabular-nums" data-tone={meta.tone}>
                                    {t.quickStats.best} {formatWeightTag(ex.maxWeightKg)}
                                  </span>
                                  <span className="kh-tag tabular-nums">
                                    {t.quickStats.latest} {formatWeightTag(ex.latestWeightKg)}
                                  </span>
                                </>
                              ) : (
                                <span className="kh-tag tabular-nums" data-tone={meta.tone}>
                                  {formatWeightTag(ex.maxWeightKg)}
                                </span>
                              )
                            )}
                            {ex.bestAchieved !== null && (
                              <>
                                <span className="kh-tag tabular-nums" data-tone={meta.tone}>
                                  {t.quickStats.best} {fmtAmt(ex.bestAchieved)}
                                </span>
                                {ex.latestAchieved !== null && ex.latestAchieved !== ex.bestAchieved && (
                                  <span className="kh-tag tabular-nums">
                                    {t.quickStats.latest} {fmtAmt(ex.latestAchieved)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </Modal>
  );
}
