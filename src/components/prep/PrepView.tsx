import { Archive, ArchiveRestore, ChevronDown, Copy, Hash, Maximize2, Pencil, Plus, RotateCcw, Trash2, TrendingUp, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  removeById,
  restorePrepPlan,
  upsert,
} from '../../context/actions';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type { FocusChallengeLog, FocusCounterLog, PrepCategory, PrepLog, PrepPlan, PrepPlanMode } from '../../types';
import { formatDay, todayKey } from '../../utils/dates';
import { useTileExpanded } from '../../utils/expandedStore';
import { uid } from '../../utils/ids';
import { computePrepCompletionPct, computePrepDurationMinutes, formatPrepDurationSeconds, formatPrepSet, PREP_PLAN_MODES } from '../../utils/prep';
import { fmt, matches } from '../../utils/search';
import { useTileGridSpans } from '../../utils/tileGrid';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useInfiniteSlice } from '../../utils/useInfiniteSlice';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { ActionDock } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput, Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
import { CoachSpotlightTour, useCoachPageTour } from '../coach/CoachSpotlightTour';
import { PrepIcon } from '../common/PrepIcon';
import { ArchivedDisclosure, EmptyHint, ExpandRow, Tile } from '../common/Tile';
import { GymnastPageTour } from '../onboarding/GymnastPageTour';
import { PrepFullscreenSheet } from './PrepFullscreenSheet';
import { FocusChallengeLogCard, FocusCounterLogCard, PrepLogCard } from './PrepLogCard';

const EMPTY_PREP_LOGS: PrepLog[] = [];

function PrepPlanRow({ plan, category, planLogs }: { plan: PrepPlan; category: PrepCategory; planLogs: PrepLog[] }) {
  const { state, isCoach, t, lang, mutate, openModal, confirm } = useApp();
  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const duration = computePrepDurationMinutes(plan);

  const duplicate = () => {
    const copy: PrepPlan = {
      ...plan,
      id: uid(),
      name: `${plan.name} (${t.common.copySuffix})`,
      isArchived: false,
      updatedAt: new Date().toISOString(),
      items: plan.items.map((item) => ({ ...item, id: uid(), sets: item.sets?.map((s) => ({ ...s })) })),
    };
    mutate((s) => ({ ...s, prepPlans: [...s.prepPlans, copy] }));
  };

  const toggleArchive = () => {
    mutate((s) => ({
      ...s,
      prepPlans: upsert(s.prepPlans, { ...plan, isArchived: !plan.isArchived, updatedAt: new Date().toISOString() }),
    }));
  };

  const remove = async () => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.prep.deletePlanMsg, { name: plan.name }) })) {
      mutate((s) => ({ ...s, prepPlans: removeById(s.prepPlans, plan.id) }));
      offerRemovalUndo(() => mutate((s) => restorePrepPlan(s, plan)), { label: t.common.deleted });
    }
  };

  const historyItems = useMemo(() => {
    if (!open || planLogs.length === 0) return [];
    return [...planLogs]
      .sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))
      .map((l) => {
        const pct = computePrepCompletionPct(l.items);
        const base = l.durationMinutes ? `${l.durationMinutes} ${t.common.min}` : t.prep.modes[l.mode];
        return {
          id: l.id,
          date: l.date,
          label: pct !== undefined ? `${base} · ${pct}%` : base,
          notes: l.notes,
          onOpen: () => openModal({ type: 'prepLog', logId: l.id }),
        };
      });
  }, [open, planLogs, t, openModal]);

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} className={plan.isArchived ? 'opacity-75' : undefined}
      trailing={!isCoach ? (
        <button
          type="button"
          className="kh-mini-btn pressable"
          onClick={() => openModal({ type: 'quickStats', kind: 'prep', targetId: plan.id })}
          aria-label={t.quickStats.buttonLabel}
          title={t.quickStats.buttonLabel}
        >
          <TrendingUp size={15} />
        </button>
      ) : undefined}
      header={(
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{plan.name}</span>
            <span className="kh-tag flex-none" data-tone={category.tone}>{t.prep.modes[plan.mode]}</span>
          </span>
          <span className="mt-0.5 block break-words whitespace-normal text-[0.8125rem] font-semibold leading-snug text-muted tabular-nums">
            {[
              duration > 0 ? `${duration} ${t.common.min}` : null,
              plan.items.length > 0 && plan.mode !== 'DURATION_FOCUS'
                ? (plan.items.length === 1 ? t.prep.oneItem : fmt(t.prep.itemsCount, { n: plan.items.length }))
                : null,
              plan.isArchived ? t.status.ARCHIVED : null,
            ].filter(Boolean).join(' · ')}
          </span>
        </span>
      )}>
      <div className="space-y-3 border-t border-line pt-3">
        {((isCoach && (plan.groupIds?.length ?? 0) > 0) || (plan.mode === 'TABATA' && plan.tabata) || (plan.mode === 'CIRCUIT' && plan.circuit)) && (
          <div className="flex flex-wrap gap-1.5 text-xs font-bold tabular-nums">
            {isCoach && (plan.groupIds?.length ?? 0) > 0 && plan.groupIds!.map((gid) => {
              const grp = state.coachGroups.find((g) => g.id === gid);
              return grp ? <span key={gid} className="kh-tag" data-tone={grp.tone}>{grp.name}</span> : null;
            })}
            {plan.mode === 'TABATA' && plan.tabata && (
              <>
                <span className="kh-tag" data-tone={category.tone}>{plan.tabata.workSeconds}s / {plan.tabata.restSeconds}s</span>
                <span className="kh-tag" data-tone={category.tone}>{plan.tabata.rounds} {t.prep.rounds}</span>
                {plan.tabata.restBetweenRoundsSeconds ? <span className="kh-tag" data-tone="NEUTRAL">{plan.tabata.restBetweenRoundsSeconds}s</span> : null}
              </>
            )}
            {plan.mode === 'CIRCUIT' && plan.circuit && (
              <>
                <span className="kh-tag" data-tone={category.tone}>{plan.circuit.rounds} {t.prep.rounds}</span>
                {plan.circuit.restBetweenRoundsSeconds ? <span className="kh-tag" data-tone="NEUTRAL">{plan.circuit.restBetweenRoundsSeconds}s</span> : null}
              </>
            )}
          </div>
        )}
        {plan.items.length > 0 && (
          <ul className="space-y-1.5">
            {plan.items.map((item, idx) => (
              <li key={item.id} className="rounded-xl bg-inset px-2.5 py-2 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="min-w-0 flex-1 break-words whitespace-normal font-bold leading-snug">
                    <span className="mr-1.5 text-xs font-extrabold text-muted tabular-nums">{idx + 1}.</span>
                    {item.name}
                  </span>
                  <span className="text-xs font-semibold text-muted tabular-nums">
                    {[
                      item.reps ? `${item.reps} ${t.prep.repsShort}` : null,
                      item.durationSeconds ? formatPrepDurationSeconds(item.durationSeconds) : null,
                      item.restSeconds ? `${t.prep.rest} ${item.restSeconds}s` : null,
                    ].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {item.sets && item.sets.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {item.sets.map((set, i) => (
                      <span key={i} className="kh-tag tabular-nums" data-tone={category.tone}>{formatPrepSet(set)}</span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {plan.notes && <p className="break-words whitespace-pre-wrap text-[0.8125rem] font-medium text-muted">{plan.notes}</p>}
        {historyItems.length > 0 && (
          <div>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 py-1 text-left"
              onClick={() => setHistoryOpen(!historyOpen)}
              aria-expanded={historyOpen}
            >
              <span className="flex items-center gap-2">
                <span className="kh-label !mb-0">{t.common.history}</span>
                <span className="kh-tag tabular-nums">{historyItems.length}</span>
              </span>
              <ChevronDown size={14} className={`text-muted/60 transition-transform duration-200 ${historyOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <Collapse open={historyOpen}>
              <div className="mt-1 space-y-1">
                {historyItems.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={h.onOpen}
                    className="flex w-full items-center justify-between gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-left text-xs hover:bg-hover"
                  >
                    <span className="font-bold">{formatDay(h.date, lang, 'short')}</span>
                    <span className="font-semibold text-muted tabular-nums">{h.label}</span>
                  </button>
                ))}
              </div>
            </Collapse>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-line pt-2">
          <button type="button" className="kh-mini-btn pressable flex-none" onClick={() => setFullscreenOpen(true)} aria-label={t.prep.expandList} title={t.prep.expandList}><Maximize2 size={15} /></button>
          <div className="flex items-center gap-0.5">
            <button type="button" className="kh-mini-btn pressable" onClick={() => openModal({ type: 'prepPlan', planId: plan.id })} aria-label={t.common.edit} title={t.common.edit}><Pencil size={15} /></button>
            <button type="button" className="kh-mini-btn pressable" onClick={duplicate} aria-label={t.common.duplicate} title={t.common.duplicate}><Copy size={15} /></button>
            <button type="button" className="kh-mini-btn pressable" onClick={toggleArchive} aria-label={plan.isArchived ? t.common.unarchive : t.common.archive} title={plan.isArchived ? t.common.unarchive : t.common.archive}>
              {plan.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
            </button>
            <button type="button" className="kh-mini-btn pressable" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={15} /></button>
          </div>
        </div>
      </div>
      <PrepFullscreenSheet
        open={fullscreenOpen}
        onClose={() => setFullscreenOpen(false)}
        title={plan.name}
        subtitle={[
          t.prep.modes[plan.mode],
          duration > 0 ? `${duration} ${t.common.min}` : null,
        ].filter(Boolean).join(' · ')}
        icon={category.icon}
        tone={category.tone}
        mode={plan.mode}
        items={plan.items}
        tabata={plan.tabata}
        circuit={plan.circuit}
        notes={plan.notes}
      />
    </ExpandRow>
  );
}

function PrepCategoryTile({
  category,
  selectedGroupIds,
  logsByPlanId,
  forceExpanded,
  compact = false,
  spanFull = false,
  tourId,
}: {
  category: PrepCategory;
  selectedGroupIds?: string[];
  logsByPlanId: Map<string, PrepLog[]>;
  forceExpanded?: boolean;
  compact?: boolean;
  spanFull?: boolean;
  tourId?: string;
}) {
  const { state, isCoach, t, lang, toggleExpanded, openModal } = useApp();
  const [showArchived, setShowArchived] = useState(false);
  const key = `prep:${category.id}`;
  const storedExpanded = useTileExpanded(key);
  const expanded = forceExpanded || storedExpanded;

  const plans = useMemo(
    () => state.prepPlans
      .filter((p) => p.categoryId === category.id)
      .filter((p) => !isCoach || !selectedGroupIds || selectedGroupIds.length === 0 || (p.groupIds ?? []).some((gid) => selectedGroupIds.includes(gid)))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
    [state.prepPlans, category.id, isCoach, selectedGroupIds],
  );
  const active = plans.filter((p) => !p.isArchived);
  const archived = plans.filter((p) => p.isArchived);
  const isEmpty = active.length === 0;
  const countLabel = isEmpty
    ? t.prep.noPlansYet
    : active.length === 1 ? t.prep.onePlan : fmt(t.prep.plansCount, { n: active.length });

  return (
    <Tile
      tone={category.tone}
      icon={<PrepIcon id={category.icon} size={20} />}
      code={prepCategoryName(category, lang)}
      label={prepCategoryName(category, lang)}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      tourId={tourId}
      compactSummary={countLabel}
      summary={countLabel}
      expanded={expanded}
      onToggle={() => toggleExpanded(key)}
      onAdd={() => openModal({ type: 'prepPlan', categoryId: category.id })}
      addLabel={`${t.common.add} · ${prepCategoryName(category, lang)}`}
    >
      {active.length > 0 ? (
        <div className="space-y-1.5">
          {active.map((plan) => (
            <PrepPlanRow key={plan.id} plan={plan} category={category} planLogs={logsByPlanId.get(plan.id) ?? EMPTY_PREP_LOGS} />
          ))}
        </div>
      ) : (
        <EmptyHint
          action={(
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              onClick={() => openModal({ type: 'prepPlan', categoryId: category.id })}
            >
              <Plus size={14} strokeWidth={2.8} /> {t.prep.newPlan}
            </button>
          )}
        >
          {t.prep.emptyCategory}
        </EmptyHint>
      )}
      {archived.length > 0 && (
        <div className="mt-2">
          <ArchivedDisclosure
            label={fmt(t.routinesTab.showArchived, { n: archived.length })}
            open={showArchived}
            onToggle={() => setShowArchived(!showArchived)}
          >
            {archived.map((plan) => (
              <PrepPlanRow key={plan.id} plan={plan} category={category} planLogs={logsByPlanId.get(plan.id) ?? EMPTY_PREP_LOGS} />
            ))}
          </ArchivedDisclosure>
        </div>
      )}
    </Tile>
  );
}

type HistoryTypeFilter = 'ALL' | 'PREP' | 'COUNTERS' | 'CHALLENGES';

type HistoryEntry =
  | { kind: 'prep'; id: string; date: string; loggedAt: string; log: PrepLog }
  | { kind: 'counter'; id: string; date: string; loggedAt: string; log: FocusCounterLog }
  | { kind: 'challenge'; id: string; date: string; loggedAt: string; log: FocusChallengeLog };

function PrepHistoryDaySection({
  day,
  list,
  sortedCategories,
}: {
  day: string;
  list: HistoryEntry[];
  sortedCategories: PrepCategory[];
}) {
  const { t, lang } = useApp();

  const { prepGroups, counterLogs, challengeLogs } = useMemo(() => {
    const byCat = new Map<string, PrepLog[]>();
    const counters: FocusCounterLog[] = [];
    const challenges: FocusChallengeLog[] = [];
    for (const entry of list) {
      if (entry.kind === 'prep') {
        const bucket = byCat.get(entry.log.categoryId);
        if (bucket) bucket.push(entry.log);
        else byCat.set(entry.log.categoryId, [entry.log]);
      } else if (entry.kind === 'counter') {
        counters.push(entry.log);
      } else {
        challenges.push(entry.log);
      }
    }
    const groups: { key: string; category?: PrepCategory; logs: PrepLog[] }[] = [];
    const seenCatIds = new Set<string>();
    for (const cat of sortedCategories) {
      const logs = byCat.get(cat.id);
      if (logs?.length) {
        groups.push({ key: cat.id, category: cat, logs });
        seenCatIds.add(cat.id);
      }
    }
    for (const [catId, logs] of byCat) {
      if (!seenCatIds.has(catId)) {
        groups.push({ key: catId, logs });
      }
    }
    return { prepGroups: groups, counterLogs: counters, challengeLogs: challenges };
  }, [list, sortedCategories]);

  return (
    <section className="space-y-2">
      <div className="px-1 text-xs font-extrabold uppercase tracking-wider text-muted">{formatDay(day, lang)}</div>
      <div className="space-y-2">
        {prepGroups.map(({ key, category, logs }) => {
          const tone = category?.tone ?? 'COND';
          const icon = category?.icon ?? 'DUMBBELL';
          const label = category ? prepCategoryName(category, lang) : t.common.deletedItem;
          return (
            <div key={key} data-tone={tone} className="kh-tile space-y-1.5 p-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="flex-none text-tone-ink" data-tone-ink>
                    <PrepIcon id={icon} size={16} />
                  </span>
                  <span className="truncate text-xs font-extrabold uppercase tracking-wider text-tone-ink" data-tone-ink>
                    {label}
                  </span>
                </span>
                <span className="flex-none text-xs font-extrabold tabular-nums text-tone-ink" data-tone-ink>
                  {logs.length}
                </span>
              </div>
              <div className="space-y-1.5">
                {logs.map((log) => <PrepLogCard key={log.id} log={log} showCategory={false} />)}
              </div>
            </div>
          );
        })}

        {counterLogs.length > 0 && (
          <div data-tone="DAILY" className="kh-tile space-y-1.5 p-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="flex-none text-tone-ink" data-tone-ink>
                  <Hash size={15} />
                </span>
                <span className="truncate text-xs font-extrabold uppercase tracking-wider text-tone-ink" data-tone-ink>
                  {t.focus.historyCounters}
                </span>
              </span>
              <span className="flex-none text-xs font-extrabold tabular-nums text-tone-ink" data-tone-ink>
                {counterLogs.length}
              </span>
            </div>
            <div className="space-y-1.5">
              {counterLogs.map((log) => <FocusCounterLogCard key={log.id} log={log} />)}
            </div>
          </div>
        )}

        {challengeLogs.length > 0 && (
          <div data-tone="PB" className="kh-tile space-y-1.5 p-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="flex-none text-tone-ink" data-tone-ink>
                  <Trophy size={15} />
                </span>
                <span className="truncate text-xs font-extrabold uppercase tracking-wider text-tone-ink" data-tone-ink>
                  {t.focus.historyChallenges}
                </span>
              </span>
              <span className="flex-none text-xs font-extrabold tabular-nums text-tone-ink" data-tone-ink>
                {challengeLogs.length}
              </span>
            </div>
            <div className="space-y-1.5">
              {challengeLogs.map((log) => <FocusChallengeLogCard key={log.id} log={log} />)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function PrepHistorySubview() {
  const { state, t, lang } = useApp();
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [typeFilter, setTypeFilter] = useState<HistoryTypeFilter>('ALL');
  const categoryIds = useMemo(() => state.prepCategories.map((c) => c.id), [state.prepCategories]);
  const categoryListKey = categoryIds.join(',');
  const [categoryFilter, setCategoryFilter] = useState(() => ({ key: categoryListKey, ids: categoryIds, set: new Set(categoryIds) }));
  const selectedCategories = useMemo(() => {
    if (categoryFilter.key === categoryListKey) return categoryFilter.set;
    const prevSet = new Set(categoryFilter.ids);
    const allPrev = categoryFilter.ids.every((id) => categoryFilter.set.has(id));
    return new Set(categoryIds.filter((id) => categoryFilter.set.has(id) || !prevSet.has(id) || allPrev));
  }, [categoryFilter, categoryListKey, categoryIds]);
  const [mode, setMode] = useState<PrepPlanMode | 'ALL'>('ALL');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const sortedCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);
  const allCategoriesSelected = state.prepCategories.every((c) => selectedCategories.has(c.id));
  const popoverFilterCount = Number(typeFilter !== 'ALL') + Number(Boolean(fromDate)) + Number(Boolean(toDate)) + Number(mode !== 'ALL');
  const hasFilters = Boolean(query.trim() || popoverFilterCount > 0 || !allCategoriesSelected);
  const reset = () => {
    setQuery(''); setFromDate(''); setToDate(''); setTypeFilter('ALL');
    setCategoryFilter({ key: categoryListKey, ids: categoryIds, set: new Set(categoryIds) }); setMode('ALL');
  };
  const toggleCategory = (id: string) => setCategoryFilter((prev) => {
    const next = new Set(prev.key === categoryListKey ? prev.set : selectedCategories);
    if (next.has(id)) next.delete(id); else next.add(id);
    return { key: categoryListKey, ids: categoryIds, set: next };
  });

  const days = useMemo(() => {
    const entries: HistoryEntry[] = [];

    if ((typeFilter === 'ALL' || typeFilter === 'PREP') && selectedCategories.size > 0) {
      for (const log of state.prepLogs) {
        if (!selectedCategories.has(log.categoryId)) continue;
        if (mode !== 'ALL' && log.mode !== mode) continue;
        if (fromDate && log.date < fromDate) continue;
        if (toDate && log.date > toDate) continue;
        if (query.trim()) {
          const hay = [log.title, log.notes ?? '', ...log.items.map((i) => i.name)];
          if (!matches(query, ...hay)) continue;
        }
        entries.push({ kind: 'prep', id: `prep:${log.id}`, date: log.date, loggedAt: log.loggedAt, log });
      }
    }

    if ((typeFilter === 'ALL' && allCategoriesSelected && mode === 'ALL') || typeFilter === 'COUNTERS') {
      for (const log of state.focusCounterLogs) {
        if (fromDate && log.date < fromDate) continue;
        if (toDate && log.date > toDate) continue;
        if (query.trim()) {
          const hay = [t.focus.counterTitle, String(log.count), log.note ?? ''];
          if (!matches(query, ...hay)) continue;
        }
        entries.push({ kind: 'counter', id: `counter:${log.id}`, date: log.date, loggedAt: log.loggedAt, log });
      }
    }

    if ((typeFilter === 'ALL' && allCategoriesSelected && mode === 'ALL') || typeFilter === 'CHALLENGES') {
      for (const log of state.focusChallengeLogs) {
        if (fromDate && log.date < fromDate) continue;
        if (toDate && log.date > toDate) continue;
        if (query.trim()) {
          const hay = [log.title, log.note ?? '', t.focus.rankingRules[log.rankingRule], ...log.results.map((r) => r.name)];
          if (!matches(query, ...hay)) continue;
        }
        entries.push({ kind: 'challenge', id: `challenge:${log.id}`, date: log.date, loggedAt: log.loggedAt, log });
      }
    }

    const map = new Map<string, HistoryEntry[]>();
    for (const entry of entries) {
      (map.get(entry.date) ?? map.set(entry.date, []).get(entry.date)!).push(entry);
    }
    return [...map.entries()]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([day, list]) => [day, [...list].sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))] as const);
  }, [state.prepLogs, state.focusCounterLogs, state.focusChallengeLogs, typeFilter, selectedCategories, allCategoriesSelected, mode, fromDate, toDate, query, t]);

  const totalAnyLogs = state.prepLogs.length + state.focusCounterLogs.length + state.focusChallengeLogs.length;

  const categoryKey = [...selectedCategories].sort().join(',');
  const filterKey = `${query}\u0000${fromDate}\u0000${toDate}\u0000${typeFilter}\u0000${categoryKey}\u0000${mode}`;
  const { visibleItems: visibleDays, hasMore, sentinelRef } = useInfiniteSlice(days, filterKey, 25);

  return (
    <div className="space-y-4">
      <div data-tour-id="gymnast-prep-history-filters" className="kh-card space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <SearchInput type="text" className="flex-1" value={query} onChange={setQuery} onClear={() => setQuery('')} clearLabel={t.common.clear} placeholder={t.prep.historySearch} />
          {hasFilters && (
            <button type="button" className="kh-icon-btn pressable flex-none border border-line bg-card" onClick={reset} aria-label={t.common.resetFilters} title={t.common.resetFilters}>
              <RotateCcw size={16} />
            </button>
          )}
          <FilterToggleButton open={filtersOpen} onToggle={() => setFiltersOpen((v) => !v)} activeCount={popoverFilterCount} label={t.common.filters} />
        </div>

        <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label={t.common.filters}>
          {sortedCategories.map((cat) => (
            <button key={cat.id} type="button" className="kh-ap-circle pressable" data-tone={cat.tone} aria-pressed={selectedCategories.has(cat.id)} aria-label={prepCategoryName(cat, lang)} title={prepCategoryName(cat, lang)} data-toggle-hold-label={prepCategoryName(cat, lang)} onClick={() => toggleCategory(cat.id)}>
              <PrepIcon id={cat.icon} size={16} />
            </button>
          ))}
        </div>

        <Collapse open={filtersOpen}>
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.focus.historyTypesLabel}>
              {([
                { id: 'ALL', label: t.common.all, tone: undefined },
                { id: 'PREP', label: t.nav.prep, tone: 'COND' },
                { id: 'COUNTERS', label: t.focus.historyCounters, tone: 'DAILY' },
                { id: 'CHALLENGES', label: t.focus.historyChallenges, tone: 'PB' },
              ] as const).map((item) => (
                <button key={item.id} type="button" className="kh-chip pressable" data-tone={item.tone} aria-pressed={typeFilter === item.id} onClick={() => setTypeFilter(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>

            <DateRangePills
              from={fromDate}
              to={toDate}
              max={todayKey()}
              fromLabel={t.common.from}
              toLabel={t.common.to}
              onFromChange={setFromDate}
              onToChange={setToDate}
              clearable
            />

            {(typeFilter === 'ALL' || typeFilter === 'PREP') && (
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className="kh-chip pressable" aria-pressed={mode === 'ALL'} onClick={() => setMode('ALL')}>{t.common.all}</button>
                {PREP_PLAN_MODES.map((m) => (
                  <button key={m} type="button" className="kh-chip pressable" aria-pressed={mode === m} onClick={() => setMode(mode === m ? 'ALL' : m)}>{t.prep.modes[m]}</button>
                ))}
              </div>
            )}
          </div>
        </Collapse>
      </div>

      {days.length ? (
        <div className="space-y-4">
          {visibleDays.map(([day, list]) => (
            <PrepHistoryDaySection key={day} day={day} list={list} sortedCategories={sortedCategories} />
          ))}
          {hasMore && <div ref={sentinelRef} aria-hidden="true" />}
        </div>
      ) : selectedCategories.size === 0 && typeFilter !== 'COUNTERS' && typeFilter !== 'CHALLENGES' ? (
        <EmptyHint
          action={(
            <button
              type="button"
              className="kh-chip pressable"
              onClick={() => setCategoryFilter({ key: categoryListKey, ids: categoryIds, set: new Set(categoryIds) })}
            >
              <RotateCcw size={13} /> {t.common.resetFilters}
            </button>
          )}
        >
          {t.prep.historyEmpty}
        </EmptyHint>
      ) : (
        <EmptyHint>{totalAnyLogs === 0 ? t.prep.noLogsYet : t.prep.historyEmpty}</EmptyHint>
      )}
    </div>
  );
}

/** Dedicated Prep tab: Plans (grouped by category) and History (filterable chronological logs). */
export function PrepView() {
  const { state, isCoach, t, lang, openModal } = useApp();
  const { open: tourOpen, closeTour } = useCoachPageTour('prep', isCoach);
  const [subview, setSubview] = useState<'plans' | 'history'>('plans');
  const [gymnastTourStep, setGymnastTourStep] = useState<number | null>(null);
  const prepTourSavedRef = useRef<'plans' | 'history' | null>(null);
  const prepSubviewRef = useRef(subview);
  useEffect(() => { prepSubviewRef.current = subview; }, [subview]);
  const handlePrepTourStep = useCallback((step: number | null) => {
    setGymnastTourStep(step);
    if (step === null) {
      if (prepTourSavedRef.current !== null) {
        setSubview(prepTourSavedRef.current);
        prepTourSavedRef.current = null;
      }
      return;
    }
    if (prepTourSavedRef.current === null) prepTourSavedRef.current = prepSubviewRef.current;
    setSubview(step === 4 ? 'history' : 'plans');
  }, []);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>(() => {
    if (!isCoach) return [];
    const saved = readUiState().coachFilters?.prep;
    if (saved?.selectedGroupIds) {
      const validIds = new Set(state.coachGroups.map((g) => g.id));
      return saved.selectedGroupIds.filter((id) => validIds.has(id));
    }
    return saved?.groupFilterId ? [saved.groupFilterId] : [];
  });

  const selectAllPrepGroups = () => {
    setSelectedGroupIds([]);
    if (isCoach) patchCoachFilters('prep', { selectedGroupIds: [] });
  };

  const togglePrepGroup = (gid: string) => {
    const next = selectedGroupIds.includes(gid)
      ? selectedGroupIds.filter((id) => id !== gid)
      : [...selectedGroupIds, gid];
    setSelectedGroupIds(next);
    if (isCoach) patchCoachFilters('prep', { selectedGroupIds: next });
  };
  const logsByPlanId = useMemo(() => {
    const map = new Map<string, PrepLog[]>();
    for (const log of state.prepLogs) {
      if (!log.planId) continue;
      const list = map.get(log.planId);
      if (list) list.push(log);
      else map.set(log.planId, [log]);
    }
    return map;
  }, [state.prepLogs]);

  const sortedCategories = useMemo(
    () => sortPrepCategories(state.prepCategories),
    [state.prepCategories],
  );
  const visibleCategories = useMemo(() => {
    const hiddenSet = new Set(state.settings.hiddenPrepCategories ?? []);
    return sortedCategories.filter((cat) => !hiddenSet.has(cat.id));
  }, [sortedCategories, state.settings.hiddenPrepCategories]);
  const prepTileKeys = useMemo(() => visibleCategories.map((c) => `prep:${c.id}`), [visibleCategories]);
  const forceExpandedPrepKeys = useMemo(
    () => (gymnastTourStep === 2 && visibleCategories[0] ? new Set([`prep:${visibleCategories[0].id}`]) : undefined),
    [gymnastTourStep, visibleCategories],
  );
  const prepTileSpans = useTileGridSpans(prepTileKeys, forceExpandedPrepKeys);
  const dockActions = useMemo(() => {
    const dockIds = (state.settings.prepDockButtons && state.settings.prepDockButtons.length > 0
      ? state.settings.prepDockButtons
      : sortedCategories.slice(0, 6).map((c) => c.id));
    return dockIds.flatMap((catId) => {
      const cat = state.prepCategories.find((c) => c.id === catId);
      if (!cat) return [];
      const dockId = `prep-dock:${cat.id}`;
      return [{
        id: dockId,
        tone: cat.tone,
        label: prepCategoryName(cat, lang),
        icon: <PrepIcon id={cat.icon} size={20} />,
        onClick: () => openModal({ type: 'prepPlan', categoryId: cat.id, dockId }),
      }];
    });
  }, [state.settings.prepDockButtons, sortedCategories, state.prepCategories, lang, openModal]);

  return (
    <div className="space-y-4">
      <div className="flex justify-center" data-tour-id="coach-prep-header">
        <div data-tour-id="gymnast-prep-header">
          <Segmented
            value={subview}
            onChange={setSubview}
            label={t.nav.prep}
            uniform
            variant="pill"
            options={[
              { value: 'plans', label: t.prep.subPlans },
              { value: 'history', label: t.prep.subHistory },
            ]}
          />
        </div>
      </div>

      {subview === 'plans' ? (
        <div data-tour-id="gymnast-prep-categories" className="anim-stagger space-y-3">
          {isCoach && state.coachGroups.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                aria-pressed={selectedGroupIds.length === 0}
                onClick={selectAllPrepGroups}
              >
                {t.common.all}
              </button>
              {state.coachGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  data-tone={g.tone}
                  className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                  aria-pressed={selectedGroupIds.includes(g.id)}
                  onClick={() => togglePrepGroup(g.id)}
                >
                  {g.name}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            {visibleCategories.map((category, idx) => (
              <PrepCategoryTile
                key={category.id}
                category={category}
                selectedGroupIds={selectedGroupIds}
                logsByPlanId={logsByPlanId}
                compact
                spanFull={prepTileSpans[`prep:${category.id}`] === 2}
                tourId={idx === 0 ? 'gymnast-prep-first-category' : undefined}
                forceExpanded={idx === 0 && gymnastTourStep === 2}
              />
            ))}
          </div>
        </div>
      ) : (
        <PrepHistorySubview />
      )}

      <ActionDock
        tab="prep"
        label={t.nav.prep}
        actions={dockActions}
      />
      {isCoach && (
        <CoachSpotlightTour
          tab="prep"
          open={tourOpen}
          onClose={closeTour}
          steps={[
            { targetId: 'coach-prep-header', title: t.coach.tour.prep.headerTitle, body: t.coach.tour.prep.headerBody },
            {
              targetSelector: '[data-dock]',
              title: t.coach.tour.prep.dockTitle,
              body: t.coach.tour.prep.dockBody,
            },
          ]}
        />
      )}
      {!isCoach && <GymnastPageTour tab="prep" onActiveStepChange={handlePrepTourStep} />}
    </div>
  );
}
