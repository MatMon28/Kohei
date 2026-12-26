import { Clock, HeartPulse, ListOrdered, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { ROUTINE_TYPES } from '../../data/apparatus';
import { prepCategoryName } from '../../data/prepCategories';
import { patchUiState, readUiState, type StatsSectionId } from '../../storage/uiState';
import type { Apparatus, PrepCategory, PrepLog, TrainingDayMeta } from '../../types';
import { getAttemptIndex, groupAttempts, targetLabel, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay, formatMinutes, shiftDay, todayKey } from '../../utils/dates';
import { computePrepCompletionPct } from '../../utils/prep';
import { fmt, formatScore } from '../../utils/search';
import {
  bucketRates, buildTimeBuckets, prepBucketSeries, prepStats, previousRange, rate, resolveRange,
  shiftedRange, sorenessAreaLabel, splitAttempts, trainingTimeBars, wellnessBucketed,
  type Rate, type StatsFilters, type TimeDisplayMode, type Timeframe,
} from '../../utils/stats';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
import { PrepTabIcon } from '../common/Header';
import { PrepIcon } from '../common/PrepIcon';
import { SkillStarIcon } from '../common/SkillStarIcon';
import { SwipeTabs } from '../common/SwipeTabs';
import { EmptyHint } from '../common/Tile';
import {
  formatBucketLabels, InteractiveLineChart, type InteractiveChartBucket, type InteractiveChartSeries,
} from './charts';
import {
  EvolutionChartBlock, ExpandableBreakdownRow, VerticalTimeBarChart,
  type EvolutionSpecificItem, type VerticalTimeBarItem,
} from './statsChartBlocks';
import { SorenessHeatmap } from './SorenessHeatmap';
import { StatCard } from './StatCard';

const MAX_COMPARE_SERIES = 6;
const DEFAULT_SECTIONS: Record<StatsSectionId, boolean> = {
  routines: true, skills: true, prep: true, wellness: true, time: true,
};
const pctText = (r: Rate) => (r.pct === null ? '–' : `${r.pct}%`);

function AttemptStatCard({
  id, tone, icon, title, kind, attempts, hasSelectedApparatus, granularityPctLabel, chartBuckets,
  shownApsWithData, effectiveAps, grouped, resolvedTargetKey, series, compEndLabel, openAps, onToggleAp,
  onToggleChartAp, onSelectAllChart, onSelectTarget, compareOn, onToggleCompare, compareStart, onChangeCompareStart, prevFrom, today,
}: {
  id: string; tone: string; icon: ReactNode; title: string; kind: 'routine' | 'skill';
  attempts: UAttempt[]; hasSelectedApparatus: boolean; granularityPctLabel: string;
  chartBuckets: InteractiveChartBucket[]; shownApsWithData: Apparatus[]; effectiveAps: Apparatus[];
  grouped: ReturnType<typeof groupAttempts>; resolvedTargetKey: string | null;
  series: InteractiveChartSeries[]; compEndLabel: string; openAps: Record<string, boolean>;
  onToggleAp: (ap: Apparatus) => void; onToggleChartAp: (ap: Apparatus) => void;
  onSelectAllChart: () => void; onSelectTarget: (key: string | null) => void;
  compareOn: boolean; onToggleCompare: (on: boolean) => void;
  compareStart: string; onChangeCompareStart: (date: string) => void; prevFrom: string; today: string;
}) {
  const { state, t, lang, apparatusName } = useAppState();
  const totalRate = rate(attempts);
  return (
    <StatCard
      id={id} tone={tone} icon={icon} title={title} defaultOpen
      headerMeta={totalRate.total > 0 ? `${pctText(totalRate)} · ${totalRate.nailed}/${totalRate.total}` : '–'}
    >
      {!hasSelectedApparatus ? <EmptyHint variant="inset">{t.stats.noApparatusSelected}</EmptyHint> : attempts.length === 0 ? <EmptyHint variant="inset">{t.stats.noData}</EmptyHint> : (
        <div>
          <div className="divide-y divide-line">
            {shownApsWithData.map((ap) => {
              const apAttempts = attempts.filter((a) => a.apparatus === ap);
              const r = rate(apAttempts);
              const groups = groupAttempts(apAttempts).sort((a, b) => b.attempts.length - a.attempts.length);
              return (
                <ExpandableBreakdownRow
                  key={ap} tone={ap} icon={<ApparatusIcon apparatus={ap} size={16} />} title={apparatusName(ap)}
                  pct={r.pct} valueLabel={pctText(r)} subLabel={`${r.nailed}/${r.total}`}
                  open={Boolean(openAps[ap])} onToggle={() => onToggleAp(ap)}
                >
                  {groups.map((group) => {
                    const gr = rate(group.attempts);
                    return (
                      <div key={group.key} data-tone={ap} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-bold text-ink">
                              {targetLabel(state, kind === 'skill' ? 'skill' : group.kind, group.targetId, lang) ?? t.common.deletedItem}
                            </span>
                            {kind === 'routine' && group.routineType && <span className="kh-tag flex-none">{t.routineType[group.routineType]}</span>}
                          </span>
                          <span className="flex-none font-extrabold tabular-nums text-ink">
                            {gr.pct ?? 0}% <span className="font-bold text-muted">{gr.nailed}/{gr.total}</span>
                          </span>
                        </div>
                        <div className="kh-bar-track !h-1.5"><div className="kh-bar-fill" style={{ width: `${gr.pct ?? 0}%` }} /></div>
                      </div>
                    );
                  })}
                </ExpandableBreakdownRow>
              );
            })}
          </div>
          <EvolutionChartBlock
            label={title} granularityLabel={granularityPctLabel} series={series} buckets={chartBuckets}
            min={0} max={100} yLabels={['100%', '50%', '0%']} unit="%"
            items={shownApsWithData.map((ap) => ({ id: ap, tone: ap, label: apparatusName(ap), icon: <ApparatusIcon apparatus={ap} size={16} /> }))}
            selectedIds={effectiveAps} onToggleId={(itemId) => onToggleChartAp(itemId as Apparatus)} onSelectAll={onSelectAllChart}
            specificItems={grouped.map((g) => ({
              id: g.key,
              label: `${targetLabel(state, kind === 'skill' ? 'skill' : g.kind, g.targetId, lang) ?? t.common.deletedItem}${kind === 'routine' && g.routineType ? ` (${t.routineType[g.routineType]})` : ''}`,
            }))}
            selectedSpecificId={resolvedTargetKey} onSelectSpecificId={onSelectTarget}
            compareEnabled={compareOn} onToggleCompare={onToggleCompare} compareSingleNote={t.stats.compareSingleOnly}
            compareStart={compareStart} compareEndLabel={compEndLabel} prevStart={prevFrom} maxDate={today} onChangeCompareStart={onChangeCompareStart}
          />
        </div>
      )}
    </StatCard>
  );
}

/** Stats tab: pill timeframe, multi-select apparatus circles, inline filter drawer, and 5 Option-1 StatCards. */
export function StatsView() {
  const { state, t, lang, apparatusList, code, apparatusName, dayMetaByDate } = useAppState();
  const { groupSessionView } = useAppUi();
  const persistUi = !groupSessionView?.hidePersonalChrome;
  const today = todayKey();
  const savedStats = useMemo(() => (persistUi ? readUiState().stats : undefined), [persistUi]);
  const hiddenSet = useMemo(() => new Set(state.settings.hiddenApparatus ?? []), [state.settings.hiddenApparatus]);
  const hiddenApparatusList = useMemo(() => apparatusList.filter((ap) => hiddenSet.has(ap)), [apparatusList, hiddenSet]);
  const defaultVisibleApparatus = useMemo(() => apparatusList.filter((ap) => !hiddenSet.has(ap)), [apparatusList, hiddenSet]);

  const [timeframe, setTimeframe] = useState<Timeframe>(() => savedStats?.timeframe ?? 'week');
  const [custom, setCustom] = useState(() => savedStats?.custom ?? { from: shiftDay(today, -13), to: today });
  const [includedHiddenApparatus, setIncludedHiddenApparatus] = useState<Apparatus[]>(() =>
    (savedStats?.includedHiddenApparatus ?? []).filter((ap) => hiddenSet.has(ap)),
  );
  const [selectedApparatus, setSelectedApparatus] = useState<Apparatus[]>(() => {
    const allowed = new Set(apparatusList.filter((ap) => !hiddenSet.has(ap) || (savedStats?.includedHiddenApparatus ?? []).includes(ap)));
    if (savedStats?.selectedApparatus !== undefined) return savedStats.selectedApparatus.filter((ap) => allowed.has(ap));
    if (savedStats?.apparatus && savedStats.apparatus !== 'ALL' && allowed.has(savedStats.apparatus)) return [savedStats.apparatus];
    return apparatusList.filter((ap) => !hiddenSet.has(ap));
  });
  const [visibleSections, setVisibleSections] = useState<Record<StatsSectionId, boolean>>(() => ({
    ...DEFAULT_SECTIONS, ...(savedStats?.visibleSections ?? {}),
  }));
  const [filters, setFilters] = useState<StatsFilters>(() => savedStats?.filters ?? { lengths: [], skillIds: [], context: 'ALL' });
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    if (!persistUi) return;
    patchUiState({ stats: { timeframe, custom, selectedApparatus, includedHiddenApparatus, visibleSections, filters } });
  }, [persistUi, timeframe, custom, selectedApparatus, includedHiddenApparatus, visibleSections, filters]);

  const availableApparatus = useMemo(
    () => apparatusList.filter((ap) => !hiddenSet.has(ap) || includedHiddenApparatus.includes(ap)),
    [apparatusList, hiddenSet, includedHiddenApparatus],
  );
  const selectedSet = useMemo(() => new Set(selectedApparatus), [selectedApparatus]);
  const shown = useMemo(() => availableApparatus.filter((ap) => selectedSet.has(ap)), [availableApparatus, selectedSet]);
  const shownSet = useMemo(() => new Set(shown), [shown]);

  const range = useMemo(() => resolveRange(timeframe, custom, today), [timeframe, custom, today]);
  const prev = useMemo(() => previousRange(range), [range]);
  const { granularity, buckets } = useMemo(() => buildTimeBuckets(range.days), [range.days]);
  const chartBuckets = useMemo(() => buckets.map((b) => formatBucketLabels(b, granularity, lang)), [buckets, granularity, lang]);
  const granularityPctLabel = granularity === 'daily' ? t.stats.dailyPct : granularity === 'weekly' ? t.stats.weeklyPct : t.stats.monthlyPct;
  const granularityPlainLabel = granularity === 'daily' ? t.stats.daily : granularity === 'weekly' ? t.stats.weekly : t.stats.monthly;

  const { byDate } = getAttemptIndex(state);
  const attemptsData = useMemo(() => {
    const nowAttempts: UAttempt[] = [];
    for (const day of range.days) {
      for (const a of byDate.get(day) ?? []) if (shownSet.has(a.apparatus)) nowAttempts.push(a);
    }
    return splitAttempts(nowAttempts, filters);
  }, [byDate, shownSet, range.days, filters]);

  const prep = useMemo(() => prepStats(state.prepLogs, state.prepCategories, range, prev), [state.prepLogs, state.prepCategories, range, prev]);

  const [openRoutineAps, setOpenRoutineAps] = useState<Record<string, boolean>>({});
  const [openSkillAps, setOpenSkillAps] = useState<Record<string, boolean>>({});
  const [openPrepCats, setOpenPrepCats] = useState<Record<string, boolean>>({});

  const [rChartAps, setRChartAps] = useState<Apparatus[]>([]);
  const [rChartTarget, setRChartTarget] = useState<string | null>(null);
  const [rCompareOn, setRCompareOn] = useState(false);
  const [rCompareStart, setRCompareStart] = useState(() => prev.from);

  const [sChartAps, setSChartAps] = useState<Apparatus[]>([]);
  const [sChartTarget, setSChartTarget] = useState<string | null>(null);
  const [sCompareOn, setSCompareOn] = useState(false);
  const [sCompareStart, setSCompareStart] = useState(() => prev.from);

  const [pChartCats, setPChartCats] = useState<string[]>([]);
  const [pChartPlanKey, setPChartPlanKey] = useState<string | null>(null);
  const [pCompareOn, setPCompareOn] = useState(false);
  const [pCompareStart, setPCompareStart] = useState(() => prev.from);

  const [lastPrevFrom, setLastPrevFrom] = useState(prev.from);
  if (lastPrevFrom !== prev.from) {
    setLastPrevFrom(prev.from);
    setRCompareStart(prev.from);
    setSCompareStart(prev.from);
    setPCompareStart(prev.from);
  }

  const [wellnessOn, setWellnessOn] = useState({ energy: true, satisfaction: true, soreness: true });
  const dayMeta = state.dayMeta;
  const wellBucketed = useMemo(
    () => wellnessBucketed({ dayMeta }, range, buckets, dayMetaByDate),
    [dayMeta, range, buckets, dayMetaByDate],
  );

  const [timeMode, setTimeMode] = useState<TimeDisplayMode>('total');
  const effectiveTimeMode: TimeDisplayMode = range.days.length <= 14 && timeMode === 'avgWeek' ? 'total' : timeMode;
  const metas = useMemo(
    () => range.days.map((day) => dayMetaByDate.get(day)).filter((meta): meta is TrainingDayMeta => Boolean(meta)),
    [range.days, dayMetaByDate],
  );
  const timeBarsByMode = useMemo(() => ({
    total: trainingTimeBars(metas, shown, range.days.length, 'total'),
    avgDay: trainingTimeBars(metas, shown, range.days.length, 'avgDay'),
    avgWeek: range.days.length > 14 ? trainingTimeBars(metas, shown, range.days.length, 'avgWeek') : null,
  }), [metas, shown, range.days.length]);
  const timeBarsData = timeBarsByMode[effectiveTimeMode] ?? timeBarsByMode.total;

  const toggleApparatus = (ap: Apparatus) => setSelectedApparatus((curr) => (curr.includes(ap) ? curr.filter((x) => x !== ap) : [...curr, ap]));
  const toggleHiddenIncluded = (ap: Apparatus) => {
    if (includedHiddenApparatus.includes(ap)) {
      setIncludedHiddenApparatus((curr) => curr.filter((x) => x !== ap));
      setSelectedApparatus((curr) => curr.filter((x) => x !== ap));
    } else {
      setIncludedHiddenApparatus((curr) => [...curr, ap]);
      setSelectedApparatus((curr) => (curr.includes(ap) ? curr : [...curr, ap]));
    }
  };
  const toggleIdInList = <T extends string>(setter: React.Dispatch<React.SetStateAction<T[]>>, id: T) => {
    setter((curr) => (curr.includes(id) ? curr.filter((x) => x !== id) : curr.length < MAX_COMPARE_SERIES ? [...curr, id] : curr));
  };

  const isDirty =
    timeframe !== 'week' || filters.lengths.length > 0 || includedHiddenApparatus.length > 0 ||
    Object.values(visibleSections).some((v) => !v) ||
    selectedApparatus.length !== defaultVisibleApparatus.length ||
    defaultVisibleApparatus.some((ap) => !selectedApparatus.includes(ap));

  const handleReset = () => {
    setTimeframe('week');
    setIncludedHiddenApparatus([]);
    setSelectedApparatus(defaultVisibleApparatus);
    setVisibleSections({ ...DEFAULT_SECTIONS });
    setFilters({ lengths: [], skillIds: [], context: 'ALL' });
  };

  const buildAttemptChartData = useCallback((
    kind: 'routine' | 'skill', list: UAttempt[], rawSelectedAps: Apparatus[], rawTargetKey: string | null, compareOn: boolean, compareStart: string,
  ) => {
    const shownApsWithData = shown.filter((ap) => list.some((a) => a.apparatus === ap));
    const effectiveAps = rawSelectedAps.filter((ap) => shownSet.has(ap));
    const grouped = effectiveAps.length === 1
      ? groupAttempts(list.filter((a) => a.apparatus === effectiveAps[0])).sort((a, b) => b.attempts.length - a.attempts.length)
      : [];
    const resolvedTargetKey = effectiveAps.length === 1 && rawTargetKey && grouped.some((g) => g.key === rawTargetKey) ? rawTargetKey : null;
    const matchTarget = (a: UAttempt) => !resolvedTargetKey || `${a.kind}:${a.targetId}${a.kind === 'routine' ? `:${a.routineType ?? 'FULL'}` : ''}` === resolvedTargetKey;

    const series: InteractiveChartSeries[] = effectiveAps.length === 0
      ? [{ id: 'combined', name: t.stats.combined, tone: kind === 'routine' ? 'SR' : 'HB', values: bucketRates(list, buckets) }]
      : effectiveAps.slice(0, MAX_COMPARE_SERIES).map((ap) => {
          const targetGroup = resolvedTargetKey ? grouped.find((g) => g.key === resolvedTargetKey) : null;
          return {
            id: ap,
            name: targetGroup ? (targetLabel(state, targetGroup.kind, targetGroup.targetId, lang) ?? apparatusName(ap)) : apparatusName(ap),
            tone: ap,
            icon: <ApparatusIcon apparatus={ap} size={13} />,
            iconOnlyTag: !targetGroup,
            values: bucketRates(list.filter((a) => a.apparatus === ap && matchTarget(a)), buckets),
          };
        });

    const compRange = shiftedRange(compareStart, range.days.length);
    if (compareOn && effectiveAps.length <= 1) {
      const compRaw: UAttempt[] = [];
      for (const day of compRange.days) {
        for (const a of byDate.get(day) ?? []) {
          if (shownSet.has(a.apparatus) && (effectiveAps.length !== 1 || a.apparatus === effectiveAps[0])) compRaw.push(a);
        }
      }
      const splitComp = splitAttempts(compRaw, filters);
      const compList = (kind === 'routine' ? splitComp.routines : splitComp.skills).filter(matchTarget);
      const compVals = bucketRates(compList, buildTimeBuckets(compRange.days).buckets);
      series.push({
        id: 'compare', name: `${formatDay(compRange.from, lang, 'tiny')}–${formatDay(compRange.to, lang, 'tiny')}`,
        tone: effectiveAps.length === 1 ? effectiveAps[0] : 'NEUTRAL', values: buckets.map((_, i) => compVals[i] ?? null), dashed: true,
      });
    }
    return { shownApsWithData, effectiveAps, grouped, resolvedTargetKey, series, compEndLabel: formatDay(compRange.to, lang, 'short') };
  }, [shown, shownSet, t.stats.combined, state, lang, apparatusName, buckets, range.days.length, byDate, filters]);

  const routineChart = useMemo(
    () => buildAttemptChartData('routine', attemptsData.routines, rChartAps, rChartTarget, rCompareOn, rCompareStart),
    [buildAttemptChartData, attemptsData.routines, rChartAps, rChartTarget, rCompareOn, rCompareStart],
  );
  const skillChart = useMemo(
    () => buildAttemptChartData('skill', attemptsData.skills, sChartAps, sChartTarget, sCompareOn, sCompareStart),
    [buildAttemptChartData, attemptsData.skills, sChartAps, sChartTarget, sCompareOn, sCompareStart],
  );

  const prepChartData = useMemo(() => {
    const activeCats = prep.byCategory.filter((c) => c.count > 0);
    const activeCatSet = new Set(activeCats.map((c) => c.category.id));
    const effectiveCats = pChartCats.filter((id) => activeCatSet.has(id));
    const singleCatStat = effectiveCats.length === 1 ? activeCats.find((c) => c.category.id === effectiveCats[0]) ?? null : null;

    const specificPlans: EvolutionSpecificItem[] = [];
    if (singleCatStat) {
      const seen = new Set<string>();
      for (const log of singleCatStat.logs) {
        const key = log.planId ?? `title:${log.title}`;
        if (!seen.has(key)) { seen.add(key); specificPlans.push({ id: key, label: log.title }); }
      }
    }
    const resolvedPlanKey = pChartPlanKey && specificPlans.some((p) => p.id === pChartPlanKey) ? pChartPlanKey : null;
    const matchPlan = (log: PrepLog) => !resolvedPlanKey || (log.planId ?? `title:${log.title}`) === resolvedPlanKey;

    const seriesDescriptors = effectiveCats.length === 0
      ? [{ id: 'combined', name: t.stats.combined, tone: 'COND', logs: activeCats.flatMap((c) => c.logs) }]
      : effectiveCats.slice(0, MAX_COMPARE_SERIES).flatMap((catId) => {
          const stat = activeCats.find((c) => c.category.id === catId);
          if (!stat) return [];
          const planTitle = resolvedPlanKey ? specificPlans.find((p) => p.id === resolvedPlanKey)?.label : null;
          return [{ id: catId, name: planTitle ?? prepCategoryName(stat.category, lang), tone: stat.category.tone, logs: stat.logs.filter(matchPlan) }];
        });

    const baseResults = seriesDescriptors.map((desc) => ({ ...desc, trend: prepBucketSeries(desc.logs, buckets) }));
    const useCompletion = baseResults.some((r) => r.trend.mode === 'completion');
    const compRange = shiftedRange(pCompareStart, range.days.length);
    const series: InteractiveChartSeries[] = baseResults.map((r) => ({ id: r.id, name: r.name, tone: r.tone, values: r.trend.values }));

    if (pCompareOn && effectiveCats.length <= 1) {
      const compLogs = state.prepLogs.filter((l) => l.date >= compRange.from && l.date <= compRange.to && (effectiveCats.length !== 1 || l.categoryId === effectiveCats[0]) && matchPlan(l));
      const compTrend = prepBucketSeries(compLogs, buildTimeBuckets(compRange.days).buckets);
      series.push({
        id: 'compare', name: `${formatDay(compRange.from, lang, 'tiny')}–${formatDay(compRange.to, lang, 'tiny')}`,
        tone: singleCatStat ? singleCatStat.category.tone : 'NEUTRAL', values: buckets.map((_, i) => compTrend.values[i] ?? null), dashed: true,
      });
    }

    const maxSessions = useCompletion ? 100 : Math.max(2, ...series.flatMap((s) => s.values.filter((v): v is number => v !== null)));
    return {
      activeCats, effectiveCats, specificPlans, resolvedPlanKey, series, useCompletion,
      maxY: useCompletion ? 100 : maxSessions,
      yLabels: useCompletion ? ['100%', '50%', '0%'] : [String(maxSessions), String(Math.round(maxSessions / 2)), '0'],
      unit: useCompletion ? '%' : '', compEndLabel: formatDay(compRange.to, lang, 'short'),
    };
  }, [prep.byCategory, pChartCats, pChartPlanKey, pCompareOn, pCompareStart, range.days.length, state.prepLogs, buckets, lang, t.stats.combined]);

  const wellnessSeries = useMemo<InteractiveChartSeries[]>(() => [
    ...(wellnessOn.energy ? [{ id: 'energy', name: t.stats.energy, tone: 'PB', values: wellBucketed.energy }] : []),
    ...(wellnessOn.satisfaction ? [{ id: 'satisfaction', name: t.stats.satisfaction, tone: 'FX', values: wellBucketed.satisfaction }] : []),
    ...(wellnessOn.soreness ? [{ id: 'soreness', name: t.stats.soreness, tone: 'PH', values: wellBucketed.soreness }] : []),
  ], [wellnessOn, wellBucketed, t.stats.energy, t.stats.satisfaction, t.stats.soreness]);

  const heatmapRows = useMemo(() => wellBucketed.sorenessRows.map((row) => ({
    area: row.area, label: sorenessAreaLabel(row.area, t.areas), count: row.count, values: row.cells.map((c) => (c > 0 ? c : null)),
  })), [wellBucketed.sorenessRows, t.areas]);

  const timeChartItemsByMode = useMemo(() => {
    const buildItems = (mode: TimeDisplayMode): VerticalTimeBarItem[] => (timeBarsByMode[mode]?.bars ?? []).map((bar) => ({
      apparatus: bar.apparatus, name: apparatusName(bar.apparatus),
      valueLabel: bar.displayMinutes > 0 ? formatMinutes(bar.displayMinutes) : formatMinutes(0, t.common.min), minutes: bar.displayMinutes,
      detailText: mode === 'total'
        ? fmt(t.stats.trainingDaysCount, { n: bar.daysLoggedOnApparatus })
        : `${t.stats.timeTotalMode}: ${bar.totalMinutes > 0 ? formatMinutes(bar.totalMinutes) : formatMinutes(0, t.common.min)} · ${fmt(t.stats.trainingDaysCount, { n: bar.daysLoggedOnApparatus })}`,
    }));
    return {
      total: buildItems('total'),
      avgDay: buildItems('avgDay'),
      avgWeek: buildItems('avgWeek'),
    };
  }, [timeBarsByMode, apparatusName, t.common.min, t.stats.trainingDaysCount, t.stats.timeTotalMode]);

  const prepMeta = prep.totalSessions === 0 ? '–' : prep.avgCompletionPct !== null
    ? `${prep.avgCompletionPct}% · ${fmt(t.stats.prepCategorySummary, { n: prep.totalSessions })}`
    : fmt(t.stats.prepSessionsLogged, { n: prep.totalSessions, time: formatMinutes(prep.totalMinutes) });

  return (
    <div data-tour-id="stats-overview" className="anim-stagger space-y-3">
      <div data-tour-id="stats-filters" className="space-y-2.5">
        <div className="flex justify-center">
          <Segmented
            variant="pill" uniform value={timeframe} onChange={setTimeframe} label={t.stats.timeframe}
            options={[{ value: 'week', label: t.stats.week }, { value: 'month', label: t.stats.month }, { value: 'custom', label: t.stats.custom }]}
          />
        </div>
        {timeframe === 'custom' && (
          <DateRangePills
            from={custom.from} to={custom.to} max={today} fromLabel={t.common.from} toLabel={t.common.to}
            onFromChange={(from) => { if (from) setCustom((c) => ({ ...c, from })); }}
            onToChange={(to) => { if (to) setCustom((c) => ({ ...c, to })); }}
          />
        )}
        <div className="flex items-center gap-2 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="hidden sm:block" />
          <div role="group" aria-label={t.common.apparatus} className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-1.5">
            {availableApparatus.map((ap) => (
              <button
                key={ap} type="button" className="kh-ap-circle pressable" data-tone={ap}
                data-toggle-hold-label={apparatusName(ap)}
                aria-pressed={selectedSet.has(ap)} aria-label={`${code(ap)} · ${apparatusName(ap)}`} title={apparatusName(ap)}
                onClick={() => toggleApparatus(ap)}
              ><ApparatusIcon apparatus={ap} size={18} /></button>
            ))}
          </div>
          <div className="flex shrink-0 items-center justify-end gap-1.5">
            {isDirty && (
              <button type="button" className="kh-icon-btn pressable border border-line bg-card" aria-label={t.stats.reset} title={t.stats.reset} onClick={handleReset}>
                <RotateCcw size={15} />
              </button>
            )}
            <FilterToggleButton open={filterOpen} onToggle={() => setFilterOpen((v) => !v)} label={t.stats.filters} />
          </div>
        </div>
      </div>

      <Collapse open={filterOpen}>
        <div className="kh-card space-y-3.5 p-3.5">
          <div>
            <span className="kh-label">{t.stats.visibleSections}</span>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['routines', t.terms.routines], ['skills', t.terms.skills], ['prep', t.stats.prepTitle],
                ['wellness', t.stats.wellnessTitle], ['time', t.stats.timeTitle],
              ] as Array<[StatsSectionId, string]>).map(([secId, secLabel]) => (
                <button
                  key={secId} type="button" className="kh-chip pressable !min-h-8 !px-3 !text-xs" aria-pressed={visibleSections[secId]}
                  onClick={() => setVisibleSections((p) => ({ ...p, [secId]: !p[secId] }))}
                >{secLabel}</button>
              ))}
            </div>
          </div>
          {hiddenApparatusList.length > 0 && (
            <div>
              <span className="kh-label">{t.stats.hiddenOnTraining}</span>
              <div className="flex flex-wrap gap-1.5">
                {hiddenApparatusList.map((ap) => (
                  <button
                    key={ap} type="button" data-tone={ap} className="kh-chip pressable !min-h-8 !px-3 !text-xs"
                    aria-pressed={includedHiddenApparatus.includes(ap)} onClick={() => toggleHiddenIncluded(ap)}
                  ><ApparatusIcon apparatus={ap} size={14} /><span>{code(ap)}</span></button>
                ))}
              </div>
            </div>
          )}
          <div>
            <span className="kh-label">{t.stats.lengths}</span>
            <div className="flex flex-wrap gap-1.5">
              {ROUTINE_TYPES.map((len) => {
                const active = filters.lengths.includes(len);
                return (
                  <button
                    key={len} type="button" className="kh-chip pressable !min-h-8 !px-3 !text-xs" aria-pressed={active}
                    onClick={() => setFilters((f) => ({ ...f, lengths: active ? f.lengths.filter((x) => x !== len) : [...f.lengths, len] }))}
                  >{t.routineType[len]}</button>
                );
              })}
            </div>
          </div>
          <p className="text-[11px] font-medium text-muted">{t.stats.filtersRemembered}</p>
        </div>
      </Collapse>

      {visibleSections.routines && (
        <div data-tour-id={attemptsData.skills.length > 0 && attemptsData.routines.length === 0 ? undefined : 'stats-primary-card'}>
          <AttemptStatCard
            id="routines" tone="SR" icon={<ListOrdered size={18} />} title={t.stats.routinesTitle} kind="routine"
            attempts={attemptsData.routines} hasSelectedApparatus={selectedApparatus.length > 0}
            granularityPctLabel={granularityPctLabel} chartBuckets={chartBuckets}
            shownApsWithData={routineChart.shownApsWithData} effectiveAps={routineChart.effectiveAps}
            grouped={routineChart.grouped} resolvedTargetKey={routineChart.resolvedTargetKey}
            series={routineChart.series} compEndLabel={routineChart.compEndLabel}
            openAps={openRoutineAps} onToggleAp={(ap) => setOpenRoutineAps((c) => ({ ...c, [ap]: !c[ap] }))}
            onToggleChartAp={(ap) => toggleIdInList(setRChartAps, ap)}
            onSelectAllChart={() => { setRChartAps([]); setRChartTarget(null); }}
            onSelectTarget={setRChartTarget} compareOn={rCompareOn} onToggleCompare={setRCompareOn}
            compareStart={rCompareStart} onChangeCompareStart={setRCompareStart} prevFrom={prev.from} today={today}
          />
        </div>
      )}

      {visibleSections.skills && (
        <div data-tour-id={attemptsData.skills.length > 0 && attemptsData.routines.length === 0 ? 'stats-primary-card' : undefined}>
        <AttemptStatCard
          id="skills" tone="HB" icon={<SkillStarIcon size={18} strokeWidth={2} />} title={t.stats.skillsTitle} kind="skill"
          attempts={attemptsData.skills} hasSelectedApparatus={selectedApparatus.length > 0}
          granularityPctLabel={granularityPctLabel} chartBuckets={chartBuckets}
          shownApsWithData={skillChart.shownApsWithData} effectiveAps={skillChart.effectiveAps}
          grouped={skillChart.grouped} resolvedTargetKey={skillChart.resolvedTargetKey}
          series={skillChart.series} compEndLabel={skillChart.compEndLabel}
          openAps={openSkillAps} onToggleAp={(ap) => setOpenSkillAps((c) => ({ ...c, [ap]: !c[ap] }))}
          onToggleChartAp={(ap) => toggleIdInList(setSChartAps, ap)}
          onSelectAllChart={() => { setSChartAps([]); setSChartTarget(null); }}
          onSelectTarget={setSChartTarget} compareOn={sCompareOn} onToggleCompare={setSCompareOn}
          compareStart={sCompareStart} onChangeCompareStart={setSCompareStart} prevFrom={prev.from} today={today}
        />
        </div>
      )}

      {visibleSections.prep && (
        <StatCard id="prep" tone="COND" icon={<PrepTabIcon size={18} />} title={t.stats.prepTitle} headerMeta={prepMeta} defaultOpen>
          {prep.totalSessions === 0 ? <EmptyHint variant="inset">{t.stats.noData}</EmptyHint> : (
            <div>
              <div className="divide-y divide-line">
                {prepChartData.activeCats.map(({ category, count, minutes, logs }) => {
                  const pctValues = logs.map((l) => computePrepCompletionPct(l.items)).filter((v): v is number => v !== undefined);
                  const catAvg = pctValues.length > 0 ? Math.round(pctValues.reduce((s, v) => s + v, 0) / pctValues.length) : null;
                  const barPct = catAvg ?? (prep.totalSessions > 0 ? Math.round((count / prep.totalSessions) * 100) : 0);
                  return (
                    <ExpandableBreakdownRow
                      key={category.id} tone={category.tone} icon={<PrepIcon id={category.icon} size={16} />}
                      title={prepCategoryName(category, lang)} pct={barPct} valueLabel={catAvg !== null ? `${catAvg}%` : String(count)}
                      subLabel={catAvg !== null
                        ? `${fmt(t.stats.prepCategorySummary, { n: count })}${minutes > 0 ? ` · ${formatMinutes(minutes)}` : ''}`
                        : (minutes > 0 ? formatMinutes(minutes) : fmt(t.stats.prepCategorySummary, { n: count }))}
                      open={Boolean(openPrepCats[category.id])} onToggle={() => setOpenPrepCats((curr) => ({ ...curr, [category.id]: !curr[category.id] }))}
                    >
                      <ul className="kh-divide">
                        {logs.map((log) => {
                          const pct = computePrepCompletionPct(log.items);
                          return (
                            <li key={log.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                              <span className="w-14 flex-none font-bold tabular-nums text-muted">{formatDay(log.date, lang, 'tiny')}</span>
                              <span className="min-w-0 flex-1 truncate font-semibold text-ink">{log.title}</span>
                              {pct !== undefined && <span className="kh-tag flex-none tabular-nums" data-tone={pct >= 80 ? 'OK' : undefined}>{pct}%</span>}
                              {log.durationMinutes ? <span className="flex-none font-bold tabular-nums text-muted">{formatMinutes(log.durationMinutes)}</span> : null}
                            </li>
                          );
                        })}
                      </ul>
                    </ExpandableBreakdownRow>
                  );
                })}
              </div>
              <EvolutionChartBlock
                label={t.stats.prepTitle} granularityLabel={prepChartData.useCompletion ? granularityPctLabel : granularityPlainLabel}
                series={prepChartData.series} buckets={chartBuckets} min={0} max={prepChartData.maxY} yLabels={prepChartData.yLabels} unit={prepChartData.unit}
                items={prepChartData.activeCats.map(({ category }: { category: PrepCategory }) => ({
                  id: category.id, tone: category.tone, label: prepCategoryName(category, lang), icon: <PrepIcon id={category.icon} size={16} />,
                }))}
                selectedIds={prepChartData.effectiveCats} onToggleId={(id) => toggleIdInList(setPChartCats, id)}
                onSelectAll={() => { setPChartCats([]); setPChartPlanKey(null); }}
                specificItems={prepChartData.specificPlans} selectedSpecificId={prepChartData.resolvedPlanKey} onSelectSpecificId={setPChartPlanKey}
                compareEnabled={pCompareOn} onToggleCompare={setPCompareOn} compareSingleNote={t.stats.compareSingleCatOnly}
                compareStart={pCompareStart} compareEndLabel={prepChartData.compEndLabel} prevStart={prev.from} maxDate={today} onChangeCompareStart={setPCompareStart}
              />
            </div>
          )}
        </StatCard>
      )}

      {visibleSections.wellness && (
        <StatCard id="wellness" tone="PH" icon={<HeartPulse size={18} />} title={t.stats.wellnessTitle} headerMeta={t.stats.periodAverages} defaultOpen>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {([['energy', t.stats.energy, 'PB'], ['satisfaction', t.stats.satisfaction, 'FX'], ['soreness', t.stats.soreness, 'PH']] as const).map(([key, label, tone]) => {
                const on = wellnessOn[key];
                const avg = wellBucketed.averages[key];
                return (
                  <button
                    key={key} type="button" data-tone={tone} aria-pressed={on}
                    onClick={() => setWellnessOn((curr) => ({ ...curr, [key]: !curr[key] }))}
                    className={cn(
                      'pressable rounded-2xl px-3 py-2.5 text-left transition-all',
                      on ? 'bg-tone-soft text-tone-ink ring-1 ring-tone-border/35' : 'bg-inset text-muted opacity-60',
                    )}
                  >
                    <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] opacity-85" data-tone-ink={on || undefined}>{label}</div>
                    <div className="text-2xl font-extrabold leading-tight tabular-nums" data-tone-ink={on || undefined}>
                      {avg === null ? '–' : formatScore(avg, lang)}<span className="ml-1 text-xs font-bold opacity-70">/ 5</span>
                    </div>
                  </button>
                );
              })}
            </div>
            {wellnessSeries.length > 0 ? (
              <div className="space-y-2">
                <span className="kh-tag">{granularityPlainLabel}</span>
                <InteractiveLineChart label={t.stats.wellnessTitle} series={wellnessSeries} buckets={chartBuckets} min={1} max={5} yLabels={['5', '3', '1']} unit="" height={170} />
              </div>
            ) : <EmptyHint variant="inset">{t.stats.toggleWellnessHint}</EmptyHint>}
            <div className="border-t border-line pt-3.5">
              <SorenessHeatmap
                title={t.stats.sorenessMap} buckets={chartBuckets} rows={heatmapRows}
                showAllLabel={fmt(t.stats.showAllAreas, { n: heatmapRows.length })} showLessLabel={t.stats.showLessAreas}
                alsoLoggedLabel={`${t.stats.alsoLogged}:`} emptyLabel={t.stats.noData}
              />
            </div>
          </div>
        </StatCard>
      )}

      {visibleSections.time && (
        <StatCard
          id="time" tone="DAILY" icon={<Clock size={18} />} title={t.stats.timeTitle}
          headerMeta={fmt(t.stats.trainingDaysCount, { n: timeBarsData.trainingDaysCount })} defaultOpen
        >
          {selectedApparatus.length === 0 ? <EmptyHint variant="inset">{t.stats.noApparatusSelected}</EmptyHint> : (
            <SwipeTabs
              value={effectiveTimeMode}
              onChange={setTimeMode}
              label={t.stats.timeTitle}
              pillClassName="mx-auto mb-3.5 w-full max-w-xs"
              options={[
                { value: 'total', label: t.stats.timeTotalMode },
                { value: 'avgDay', label: t.stats.timeAvgDayMode },
                ...(range.days.length > 14 ? [{ value: 'avgWeek' as const, label: t.stats.timeAvgWeekMode }] : []),
              ]}
              renderPane={(paneMode) => {
                const paneData = timeBarsByMode[paneMode] ?? timeBarsByMode.total;
                return (
                  <div className="space-y-3.5">
                    {paneMode === 'avgDay' && (
                      <p className="text-center text-[11px] font-semibold text-muted">{fmt(t.stats.avgOverTrainingDays, { n: paneData.trainingDaysCount })}</p>
                    )}
                    {paneMode === 'avgWeek' && (
                      <p className="text-center text-[11px] font-semibold text-muted">{fmt(t.stats.avgPerWeekCaption, { n: paneData.weeksCount })}</p>
                    )}
                    {paneData.bars.some((b) => b.totalMinutes > 0)
                      ? <VerticalTimeBarChart items={timeChartItemsByMode[paneMode]} label={t.stats.timeTitle} />
                      : <EmptyHint variant="inset">{t.stats.noData}</EmptyHint>}
                  </div>
                );
              }}
            />
          )}
        </StatCard>
      )}
    </div>
  );
}
