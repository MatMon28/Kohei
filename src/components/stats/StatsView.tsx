import { Activity, ChevronDown, Clock, HeartPulse, ListOrdered, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { ROUTINE_TYPES } from '../../data/apparatus';
import { prepCategoryName } from '../../data/prepCategories';
import { patchUiState, readUiState } from '../../storage/uiState';
import type { Apparatus, TrainingDayMeta } from '../../types';
import { filterFromRule, getAttemptIndex, groupAttempts, targetLabel, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay, formatMinutes, shiftDay, todayKey } from '../../utils/dates';
import { fmt, formatScore } from '../../utils/search';
import {
  dailyRates, prepStats, previousRange, rate, resolveRange, splitAttempts, trainingTime, wellness, type Rate, type StatsFilters, type Timeframe,
} from '../../utils/stats';
import { ActionDock } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { ChipMulti, Field, Segmented, SwitchRow } from '../common/Controls';
import { PrepTabIcon } from '../common/Header';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';
import { SearchPicker } from '../common/SearchPicker';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { BarRow, LineChart } from './charts';

/** Compressed-first stats card: headline and compact visual always visible, breakdown on expand. */
function StatCard({ id, title, icon, tone, summary, children }: { id: string; title: string; icon: ReactNode; tone: string; summary: ReactNode; children: ReactNode }) {
  const { isExpanded, toggleExpanded, t } = useApp();
  const key = `stats:${id}`;
  const open = isExpanded(key);
  return (
    <section className="kh-card" data-tone={tone} aria-label={title}>
      <button type="button" className="flex w-full items-center gap-3 px-4 pb-2 pt-3.5 text-left" onClick={() => toggleExpanded(key)} aria-expanded={open}>
        <span data-tone-ink className="grid size-9 flex-none place-items-center rounded-full bg-tone text-tone-ink">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-base font-extrabold tracking-tight">{title}</span>
        <span className="flex-none text-xs font-bold text-muted">{open ? t.common.hide : t.common.show}</span>
        <ChevronDown size={18} className={cn('flex-none text-muted transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <div className="px-4 pb-4 text-ink">{summary}</div>
      <Collapse open={open}>
        <div className="border-t border-line px-4 py-4 text-ink">{children}</div>
      </Collapse>
    </section>
  );
}

function Kpi({ value, caption, delta }: { value: string; caption: string; delta?: number | null }) {
  const { t } = useApp();
  return (
    <div className="mb-3 flex flex-wrap items-end gap-x-3 gap-y-1">
      <span className="text-[2.5rem] font-extrabold leading-none tracking-tight tabular-nums text-tone-accent">{value}</span>
      <span className="pb-1 text-[0.8125rem] font-semibold text-muted">{caption}</span>
      {delta !== undefined && delta !== null && delta !== 0 && (
        <span className="kh-tag mb-1" data-tone={delta > 0 ? 'OK' : 'FAIL'} title={t.stats.vsPrev}>{delta > 0 ? '+' : '−'}{Math.abs(delta)} pt · {t.stats.vsPrev}</span>
      )}
    </div>
  );
}

function NamedBar({ tone, name, tag, r }: { tone: string; name: string; tag?: string; r: Rate }) {
  return (
    <div data-tone={tone}>
      <div className="flex items-baseline justify-between gap-2 text-[0.8125rem]">
        <span className="flex min-w-0 items-center gap-1.5"><span className="truncate font-bold">{name}</span>{tag && <span className="kh-tag flex-none">{tag}</span>}</span>
        <span className="flex-none font-extrabold tabular-nums">{r.pct ?? 0}% <span className="font-bold text-muted">{r.nailed}/{r.total}</span></span>
      </div>
      <div className="kh-bar-track mt-1"><div className="kh-bar-fill" style={{ width: `${r.pct ?? 0}%` }} /></div>
    </div>
  );
}

const delta = (now: Rate, before: Rate): number | null => (now.pct !== null && before.pct !== null ? now.pct - before.pct : null);
const pctText = (r: Rate) => (r.pct === null ? '–' : `${r.pct}%`);

/** Combinable filters: stricter nailed conditions, routine lengths, specific skills, competition context. */
function FilterModal({ filters, onChange, onReset, apparatus, onClose }: {
  filters: StatsFilters; onChange: (filters: StatsFilters) => void; onReset: () => void; apparatus: Apparatus | 'ALL'; onClose: () => void;
}) {
  const { state, t, apparatusList, code, skillName, allSkills, resolveSkill } = useApp();
  const discipline = state.profile?.discipline ?? 'MAG';
  const skills = allSkills.filter((skill) => skill.discipline === discipline && apparatusList.includes(skill.apparatus) && (apparatus === 'ALL' || skill.apparatus === apparatus));
  return (
    <Modal title={t.stats.filters} onClose={onClose} dockId="filter"
      footer={(
        <div className="flex gap-2">
          <button type="button" className="kh-btn pressable" onClick={onReset}>{t.stats.reset}</button>
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" onClick={onClose}>{t.common.done}</button>
        </div>
      )}>
      <div className="space-y-5">
        <Field label={t.stats.nailedTitle} hint={t.stats.nailedHint}>
          <div className="space-y-3 rounded-2xl bg-inset p-3.5">
            <SwitchRow label={t.stats.scoreMin4} checked={filters.scoreMin4} onChange={(scoreMin4) => onChange({ ...filters, scoreMin4 })} />
            <SwitchRow label={t.stats.stuckOnly} checked={filters.stuckOnly} onChange={(stuckOnly) => onChange({ ...filters, stuckOnly })} />
          </div>
        </Field>
        <Field label={t.stats.lengths}>
          <ChipMulti values={filters.lengths} onChange={(lengths) => onChange({ ...filters, lengths })} label={t.stats.lengths}
            options={ROUTINE_TYPES.map((value) => ({ value, label: t.routineType[value] }))} />
        </Field>
        <Field label={t.stats.skillsFilter} hint={t.stats.skillsFilterHint}>
          {filters.skillIds.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {filters.skillIds.map((id) => {
                const skill = resolveSkill(id);
                return (
                  <button key={id} type="button" className="kh-chip pressable" data-tone={skill?.apparatus} aria-pressed="true"
                    onClick={() => onChange({ ...filters, skillIds: filters.skillIds.filter((entry) => entry !== id) })}>
                    {skill ? skillName(skill) : t.common.deletedItem} <X size={13} strokeWidth={3} aria-label={t.common.remove} />
                  </button>
                );
              })}
            </div>
          )}
          <SearchPicker placeholder={t.stats.searchSkill} excludeIds={filters.skillIds} onPick={(id) => onChange({ ...filters, skillIds: [...filters.skillIds, id] })}
            items={skills.map((skill) => ({
              id: skill.id, label: skillName(skill), alt: [skill.nameEn, skill.nameIt].filter(Boolean).join(' '), sub: code(skill.apparatus), recency: skill.createdAt,
              leading: <span data-tone={skill.apparatus}><ShorthandSymbol skill={skill} size={32} /></span>,
            }))} />
        </Field>
        <Field label={t.stats.context}>
          <Segmented value={filters.context} onChange={(context) => onChange({ ...filters, context })} label={t.stats.context}
            options={[{ value: 'ALL', label: t.common.all }, { value: 'INDIVIDUAL', label: t.comp.INDIVIDUAL }, { value: 'TEAM', label: t.comp.TEAM }]} />
        </Field>
      </div>
    </Modal>
  );
}

/** Stats tab: timeframe + apparatus selectors on top, then the five cards in their fixed order. */
export function StatsView() {
  const { state, t, lang, apparatusList, code, apparatusName, dayMetaByDate } = useApp();
  const today = todayKey();
  const savedStats = useMemo(() => readUiState().stats, []);
  const defaults = (): StatsFilters => ({ ...filterFromRule(state.profile?.defaultNailedRule ?? 'NO_FALL'), lengths: [], skillIds: [], context: 'ALL' });

  const [timeframe, setTimeframe] = useState<Timeframe>(() => savedStats?.timeframe ?? 'week');
  const [custom, setCustom] = useState(() => savedStats?.custom ?? { from: shiftDay(today, -13), to: today });
  const [apparatus, setApparatus] = useState<Apparatus | 'ALL'>(() => {
    const ap = savedStats?.apparatus;
    return ap && (ap === 'ALL' || apparatusList.includes(ap)) ? ap : 'ALL';
  });
  const [filters, setFilters] = useState<StatsFilters>(() => savedStats?.filters ?? defaults());
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    patchUiState({ stats: { timeframe, custom, apparatus, filters } });
  }, [timeframe, custom, apparatus, filters]);

  const range = useMemo(() => resolveRange(timeframe, custom, today), [timeframe, custom, today]);
  const prev = useMemo(() => previousRange(range), [range]);
  const shown = useMemo(
    () => (apparatus === 'ALL' ? apparatusList : apparatusList.filter((entry) => entry === apparatus)),
    [apparatus, apparatusList],
  );

  const prep = useMemo(
    () => prepStats(state.prepLogs, state.prepCategories, range, prev),
    [state.prepLogs, state.prepCategories, range, prev],
  );

  const { byDate } = getAttemptIndex(state);
  const data = useMemo(() => {
    const shownSet = new Set(shown);
    const nowAttempts: UAttempt[] = [];
    for (const day of range.days) {
      for (const a of byDate.get(day) ?? []) {
        if (shownSet.has(a.apparatus)) nowAttempts.push(a);
      }
    }
    const prevAttempts: UAttempt[] = [];
    for (const day of prev.days) {
      for (const a of byDate.get(day) ?? []) {
        if (shownSet.has(a.apparatus)) prevAttempts.push(a);
      }
    }
    const now = splitAttempts(nowAttempts, filters);
    const before = splitAttempts(prevAttempts, filters);
    const both = (part: { routines: UAttempt[]; skills: UAttempt[] }) => [...part.routines, ...part.skills];
    const daySet = new Set(both(now).map((a) => a.date));
    if (apparatus === 'ALL') {
      for (const d of prep.dates) daySet.add(d);
    }
    return {
      now, before,
      progression: dailyRates(both(now), range.days, filters),
      progressionBefore: dailyRates(both(before), prev.days, filters),
      trainingDays: daySet.size,
    };
  }, [byDate, shown, range, prev, filters, apparatus, prep.dates]);

  const metas = useMemo(
    () => range.days.map((day) => dayMetaByDate.get(day)).filter((meta): meta is TrainingDayMeta => Boolean(meta)),
    [range.days, dayMetaByDate],
  );
  const time = trainingTime(metas, apparatusList, apparatus);
  const well = useMemo(() => wellness(state, range, dayMetaByDate), [state, range, dayMetaByDate]);
  const maxMinutes = Math.max(1, ...time.perApparatus.map((entry) => entry.minutes), time.unassigned);

  const discipline = state.profile?.discipline ?? 'MAG';
  const meets = state.competitions
    .filter((meet) => meet.discipline === discipline && meet.date <= range.to && (filters.context === 'ALL' || meet.competitionContext === filters.context))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((meet) => ({ meet, score: apparatus === 'ALL' ? meet.allAroundTotal : meet.events.find((event) => event.apparatus === apparatus)?.finalScore }))
    .filter((entry): entry is { meet: typeof entry.meet; score: number } => entry.score !== undefined && entry.score > 0)
    .slice(-8);
  const scores = meets.map((entry) => entry.score);

  const routineRate = rate(data.now.routines, filters);
  const skillRate = rate(data.now.skills, filters);
  const activeFilters = Number(filters.scoreMin4) + Number(filters.stuckOnly) + Number(filters.lengths.length > 0) + Number(filters.skillIds.length > 0) + Number(filters.context !== 'ALL');
  const tag = (entry: Apparatus) => <span className="kh-tag !h-7 w-11 flex-none justify-center !text-[0.8125rem] font-extrabold" data-tone={entry} title={apparatusName(entry)}>{code(entry)}</span>;
  const empty = <p className="rounded-2xl bg-inset px-3 py-4 text-center text-[0.8125rem] font-medium text-muted">{t.stats.noData}</p>;
  const rangeLabels: [string, string] = [formatDay(range.from, lang, 'tiny'), formatDay(range.to, lang, 'tiny')];

  return (
    <div className="anim-stagger space-y-2.5">
      {/* Top controls */}
      <div className="kh-card space-y-3 p-3">
        <Segmented value={timeframe} onChange={setTimeframe} label={t.stats.timeframe}
          options={[{ value: 'week', label: t.stats.week }, { value: 'month', label: t.stats.month }, { value: 'custom', label: t.stats.custom }]} />
        {timeframe === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="kh-label">{t.common.from}</span>
              <input type="date" className="kh-input" data-size="sm" value={custom.from} max={today} onChange={(event) => { if (event.target.value) setCustom({ ...custom, from: event.target.value }); }} />
            </label>
            <label className="block"><span className="kh-label">{t.common.to}</span>
              <input type="date" className="kh-input" data-size="sm" value={custom.to} max={today} onChange={(event) => { if (event.target.value) setCustom({ ...custom, to: event.target.value }); }} />
            </label>
          </div>
        )}
        <div role="group" aria-label={t.common.apparatus} className="grid auto-cols-fr grid-flow-col gap-1">
          <button type="button" className="kh-chip pressable justify-center !px-0" aria-pressed={apparatus === 'ALL'} onClick={() => setApparatus('ALL')}>{t.common.all}</button>
          {apparatusList.map((entry) => (
            <button key={entry} type="button" className="kh-chip pressable justify-center !px-0" data-tone={entry} aria-pressed={apparatus === entry} aria-label={`${code(entry)} · ${apparatusName(entry)}`} title={apparatusName(entry)}
              onClick={() => setApparatus(apparatus === entry ? 'ALL' : entry)}>{code(entry)}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-muted">
          <span className="tabular-nums">{formatDay(range.from, lang, 'short')} – {formatDay(range.to, lang, 'short')}</span>
          {filters.scoreMin4 && <span className="kh-tag" data-tone="PB">{t.stats.scoreMin4}</span>}
          {filters.stuckOnly && <span className="kh-tag" data-tone="PB">{t.stats.stuckOnly}</span>}
          {filters.lengths.map((value) => <span key={value} className="kh-tag" data-tone="SR">{t.routineType[value]}</span>)}
          {filters.skillIds.length > 0 && <span className="kh-tag" data-tone="HB">{filters.skillIds.length} {t.terms.skills.toLowerCase()}</span>}
          {filters.context !== 'ALL' && <span className="kh-tag" data-tone="VT">{t.comp[filters.context]}</span>}
          {(activeFilters > 0 || apparatus !== 'ALL' || timeframe !== 'week') && (
            <button
              type="button"
              onClick={() => { setTimeframe('week'); setApparatus('ALL'); setFilters(defaults()); }}
              className="kh-chip pressable ml-auto !min-h-7 !px-2.5 !text-[11px]"
            >
              <X size={12} strokeWidth={3} aria-hidden="true" /> {t.stats.reset}
            </button>
          )}
        </div>
      </div>

      {/* 1. Per-apparatus routines % */}
      <StatCard id="routines" tone="SR" icon={<ListOrdered size={18} />} title={apparatusList.includes('VT') && apparatus === 'ALL' ? t.stats.routinesTitleVT : apparatus === 'VT' ? `${t.terms.vaults} %` : t.stats.routinesTitle}
        summary={(
          <>
            <Kpi value={pctText(routineRate)} caption={fmt(t.stats.nailedOf, { a: routineRate.nailed, b: routineRate.total })} delta={delta(routineRate, rate(data.before.routines, filters))} />
            <div className="space-y-2">
              {shown.map((entry) => {
                const r = rate(data.now.routines.filter((a) => a.apparatus === entry), filters);
                return <BarRow key={entry} tone={entry} lead={tag(entry)} pct={r.pct} value={pctText(r)} sub={`${r.nailed}/${r.total}`} />;
              })}
            </div>
          </>
        )}>
        <div className="kh-label">{t.stats.perRoutine}</div>
        {data.now.routines.length ? (
          <div className="space-y-3">
            {groupAttempts(data.now.routines).sort((a, b) => b.attempts.length - a.attempts.length).map((group) => (
              <NamedBar key={group.key} tone={group.attempts[0].apparatus} r={rate(group.attempts, filters)}
                name={`${code(group.attempts[0].apparatus)} · ${targetLabel(state, group.kind, group.targetId, lang) ?? t.common.deletedItem}`}
                tag={group.routineType ? t.routineType[group.routineType] : undefined} />
            ))}
          </div>
        ) : empty}
      </StatCard>

      {/* 2. Skills % */}
      <StatCard id="skills" tone="HB" icon={<Sparkles size={18} />} title={t.stats.skillsTitle}
        summary={(
          <>
            <Kpi value={pctText(skillRate)} caption={fmt(t.stats.nailedOf, { a: skillRate.nailed, b: skillRate.total })} delta={delta(skillRate, rate(data.before.skills, filters))} />
            <div className="space-y-2">
              {shown.map((entry) => {
                const r = rate(data.now.skills.filter((a) => a.apparatus === entry), filters);
                return <BarRow key={entry} tone={entry} lead={tag(entry)} pct={r.pct} value={pctText(r)} sub={`${r.nailed}/${r.total}`} />;
              })}
            </div>
          </>
        )}>
        <div className="kh-label">{t.stats.perSkill}</div>
        {data.now.skills.length ? (
          <div className="space-y-3">
            {groupAttempts(data.now.skills).sort((a, b) => b.attempts.length - a.attempts.length).map((group) => (
              <NamedBar key={group.key} tone={group.attempts[0].apparatus} r={rate(group.attempts, filters)}
                name={`${code(group.attempts[0].apparatus)} · ${targetLabel(state, 'skill', group.targetId, lang) ?? t.common.deletedItem}`} />
            ))}
          </div>
        ) : empty}
      </StatCard>

      {/* 3. Training time per event */}
      <StatCard id="time" tone="DAILY" icon={<Clock size={18} />} title={t.stats.timeTitle}
        summary={<Kpi value={time.total ? formatMinutes(time.total) : '–'} caption={`${fmt(t.stats.sessionsLogged, { n: time.daysLogged })}${time.daysLogged ? ` · ${formatMinutes(Math.round(time.total / time.daysLogged))} ${t.stats.avgPerDay}` : ''}`} />}>
        {time.total ? (
          <div className="space-y-2">
            {time.perApparatus.map((entry) => (
              <BarRow key={entry.apparatus} tone={entry.apparatus} lead={tag(entry.apparatus)} pct={entry.minutes ? (entry.minutes / maxMinutes) * 100 : null}
                value={entry.minutes ? formatMinutes(entry.minutes) : '–'} sub={entry.minutes && time.total ? `${Math.round((entry.minutes / time.total) * 100)}%` : undefined} />
            ))}
            {apparatus === 'ALL' && time.unassigned > 0 && (
              <BarRow tone="NEUTRAL" lead={<span className="kh-tag !h-7 w-11 flex-none justify-center !text-[0.8125rem] font-extrabold" title={t.stats.unassigned}>···</span>}
                pct={(time.unassigned / maxMinutes) * 100} value={formatMinutes(time.unassigned)} sub={t.stats.unassigned} />
            )}
          </div>
        ) : empty}
      </StatCard>

      {/* 4. Wellness trends */}
      <StatCard id="wellness" tone="PH" icon={<HeartPulse size={18} />} title={t.stats.wellnessTitle}
        summary={(
          <div className="grid grid-cols-3 gap-2">
            {([['energy', t.stats.energy, 'PB'], ['satisfaction', t.stats.satisfaction, 'FX'], ['soreness', t.stats.soreness, 'PH']] as const).map(([key, label, tone]) => (
              <div key={key} data-tone={tone} className="rounded-2xl bg-tone-soft px-3 py-2.5 text-tone-ink">
                <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.04em] opacity-80">{label}</div>
                <div className="text-2xl font-extrabold leading-tight tabular-nums">{well.averages[key] === null ? '–' : formatScore(well.averages[key]!, lang)}<span className="ml-1 text-xs font-bold opacity-70">/ 5</span></div>
              </div>
            ))}
          </div>
        )}>
        <div className="space-y-4">
          {([['energy', t.stats.energy, 'PB'], ['satisfaction', t.stats.satisfaction, 'FX'], ['soreness', t.stats.soreness, 'PH']] as const).map(([key, label, tone]) => (
            <div key={key}>
              <div className="mb-1 flex items-baseline justify-between text-[0.8125rem]"><span className="font-bold">{label}</span><span className="font-bold tabular-nums text-muted">{t.stats.avg} {well.averages[key] === null ? '–' : formatScore(well.averages[key]!, lang)}</span></div>
              <LineChart label={label} height={64} min={1} max={5} yLabels={['5', '1']} series={[{ values: well[key], tone, dots: true }]} />
            </div>
          ))}
          <div className="flex justify-between pl-5 text-[0.625rem] font-bold tabular-nums text-muted"><span>{rangeLabels[0]}</span><span>{rangeLabels[1]}</span></div>
          <div>
            <div className="kh-label">{t.stats.soreAreas}</div>
            {well.areas.length ? (
              <div className="flex flex-wrap gap-1.5">
                {well.areas.slice(0, 6).map((entry) => <span key={entry.area} className="kh-tag !h-7 !px-2.5 !text-[0.8125rem]" data-tone="PH">{t.areas[entry.area]} <span className="font-extrabold tabular-nums">×{entry.count}</span></span>)}
              </div>
            ) : <p className="text-[0.8125rem] font-medium text-muted">{t.stats.noData}</p>}
          </div>
        </div>
      </StatCard>

      {/* 5. Additional analytics */}
      <StatCard id="more" tone="FX" icon={<Activity size={18} />} title={t.stats.moreTitle}
        summary={(
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-inset px-3 py-2.5">
              <div className="text-[0.6875rem] font-extrabold uppercase leading-tight tracking-[0.04em] text-muted">{t.stats.daysTrained}</div>
              <div className="text-2xl font-extrabold leading-tight tabular-nums">{data.trainingDays}<span className="ml-1 text-xs font-bold text-muted">/ {range.days.length}</span></div>
            </div>
            <div className="rounded-2xl bg-inset px-3 py-2.5">
              <div className="text-[0.6875rem] font-extrabold uppercase leading-tight tracking-[0.04em] text-muted">{t.stats.latestMeet}</div>
              <div className="text-2xl font-extrabold leading-tight tabular-nums">{scores.length ? formatScore(scores[scores.length - 1], lang, 3) : '–'}</div>
            </div>
          </div>
        )}>
        <div className="space-y-5">
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="kh-label !mb-0">{t.stats.progression}</span>
              <span className="flex items-center gap-3 text-[0.6875rem] font-bold text-muted">
                <span className="flex items-center gap-1.5" data-tone="FX"><span className="h-0.5 w-4 rounded bg-tone-accent" />{t.stats.current}</span>
                <span className="flex items-center gap-1.5" data-tone="NEUTRAL"><span className="w-4 border-t-2 border-dashed border-muted" />{t.stats.previous}</span>
              </span>
            </div>
            {data.progression.some((value) => value !== null) ? (
              <LineChart label={t.stats.progression} min={0} max={100} yLabels={['100%', '50%', '0%']} xLabels={rangeLabels}
                series={[{ values: data.progressionBefore, tone: 'NEUTRAL', dashed: true, faded: true }, { values: data.progression, tone: 'FX', dots: true }]} />
            ) : empty}
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="kh-label !mb-0">{t.stats.compTrend} · {apparatus === 'ALL' ? t.comp.aa : code(apparatus)}</span>
              <span className="text-[0.6875rem] font-bold text-muted">{fmt(t.stats.meets, { n: meets.length })}</span>
            </div>
            {meets.length ? (
              <>
                {meets.length > 1 && (
                  <LineChart label={t.stats.compTrend} min={Math.min(...scores) - 0.3} max={Math.max(...scores) + 0.3} height={110}
                    yLabels={[formatScore(Math.max(...scores), lang, 3), formatScore(Math.min(...scores), lang, 3)]}
                    xLabels={[formatDay(meets[0].meet.date, lang, 'tiny'), formatDay(meets[meets.length - 1].meet.date, lang, 'tiny')]}
                    series={[{ values: scores, tone: apparatus === 'ALL' ? 'PB' : apparatus, dots: true }]} />
                )}
                <ul className="kh-divide mt-2">
                  {[...meets].reverse().slice(0, 4).map(({ meet, score }) => (
                    <li key={meet.id} className="flex items-center gap-2 py-1.5 text-[0.8125rem]">
                      <span className="w-16 flex-none font-bold tabular-nums text-muted">{formatDay(meet.date, lang, 'tiny')}</span>
                      <span className="min-w-0 flex-1 truncate font-bold">{meet.name}</span>
                      <span className="kh-tag flex-none" data-tone={meet.competitionContext === 'TEAM' ? 'SR' : 'HB'}>{t.comp[meet.competitionContext]}</span>
                      <span className="w-14 flex-none text-right font-extrabold tabular-nums">{formatScore(score, lang, 3)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="rounded-2xl bg-inset px-3 py-4 text-center text-[0.8125rem] font-medium text-muted">{t.stats.noMeets}</p>}
          </div>
        </div>
      </StatCard>

      {/* Physical Prep */}
      {apparatus === 'ALL' && (
        <StatCard
          id="prep"
          tone="COND"
          icon={<PrepTabIcon size={18} />}
          title={t.stats.prepTitle}
          summary={(
            <>
              <div className="mb-3 flex flex-wrap items-end gap-x-3 gap-y-1">
                <span className="text-[2.5rem] font-extrabold leading-none tracking-tight tabular-nums text-tone-accent">
                  {prep.totalSessions}
                </span>
                <span className="pb-1 text-[0.8125rem] font-semibold text-muted">
                  {fmt(t.stats.prepSessionsLogged, { n: prep.totalSessions, time: formatMinutes(prep.totalMinutes) })}
                </span>
                {prep.deltaSessions !== null && prep.deltaSessions !== 0 && (
                  <span className="kh-tag mb-1" data-tone={prep.deltaSessions > 0 ? 'OK' : 'FAIL'} title={t.stats.vsPrev}>
                    {prep.deltaSessions > 0 ? '+' : '−'}{Math.abs(prep.deltaSessions)} · {t.stats.vsPrev}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {prep.byCategory.map(({ category, count, minutes }) => {
                  const pct = prep.totalSessions > 0 && count > 0 ? Math.round((count / prep.totalSessions) * 100) : null;
                  return (
                    <BarRow
                      key={category.id}
                      tone={category.tone}
                      lead={(
                        <span
                          className="kh-tag !h-7 w-11 flex-none justify-center"
                          data-tone={category.tone}
                          title={prepCategoryName(category, lang)}
                        >
                          <PrepIcon id={category.icon} size={15} />
                        </span>
                      )}
                      pct={pct}
                      value={String(count)}
                      sub={minutes > 0 ? formatMinutes(minutes) : undefined}
                    />
                  );
                })}
              </div>
            </>
          )}
        >
          {prep.totalSessions > 0 ? (
            <div className="space-y-3">
              {prep.byCategory.filter((c) => c.count > 0).map(({ category, count, minutes, logs }) => (
                <div key={category.id} data-tone={category.tone} className="rounded-2xl bg-inset px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 font-extrabold text-[0.875rem]">
                      <span data-tone-ink className="flex-none text-tone-accent"><PrepIcon id={category.icon} size={16} /></span>
                      <span className="truncate">{prepCategoryName(category, lang)}</span>
                    </span>
                    <span className="flex-none text-xs font-bold tabular-nums text-muted">
                      {fmt(t.stats.prepCategorySummary, { n: count })}
                      {minutes > 0 ? ` · ${formatMinutes(minutes)}` : ''}
                    </span>
                  </div>
                  <ul className="kh-divide mt-1.5">
                    {logs.map((log) => (
                      <li key={log.id} className="flex items-center justify-between gap-2 py-1 text-[0.8125rem]">
                        <span className="w-16 flex-none font-bold tabular-nums text-muted">{formatDay(log.date, lang, 'tiny')}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold">{log.title}</span>
                        {log.durationMinutes ? (
                          <span className="flex-none font-bold tabular-nums text-muted">{formatMinutes(log.durationMinutes)}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : empty}
        </StatCard>
      )}

      <ActionDock tab="stats" label={t.nav.stats}
        actions={[{
          id: 'filter', tone: 'VT', label: activeFilters ? `${t.stats.filters} · ${activeFilters}` : t.stats.filters,
          icon: <SlidersHorizontal size={21} strokeWidth={2.4} />, onClick: () => setFilterOpen(true),
        }]} />
      {filterOpen && <FilterModal filters={filters} onChange={setFilters} onReset={() => setFilters(defaults())} apparatus={apparatus} onClose={() => setFilterOpen(false)} />}
    </div>
  );
}
