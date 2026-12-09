import { Archive, ArchiveRestore, ChevronDown, Copy, Crown, Hash, Maximize2, Pencil, Plus, RotateCcw, Trash2, TrendingUp, Trophy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  deleteFocusChallengeLog,
  deleteFocusCounterLog,
  removeById,
  restoreFocusChallengeLog,
  restoreFocusCounterLog,
  restorePrepPlan,
  upsert,
} from '../../context/actions';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type { FocusChallengeLog, FocusCounterLog, PrepCategory, PrepLog, PrepPlan, PrepPlanMode } from '../../types';
import { formatDay, timeOf } from '../../utils/dates';
import { useTileExpanded } from '../../utils/expandedStore';
import { formatTimedSeconds } from '../../utils/focusChallenge';
import { uid } from '../../utils/ids';
import { computePrepCompletionPct, computePrepDurationMinutes, formatPrepDurationSeconds, formatPrepSet, PREP_PLAN_MODES } from '../../utils/prep';
import { fmt, matches } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { ActionDock } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput, Segmented } from '../common/Controls';
import { CoachInfoButton, CoachSpotlightTour, useCoachPageTour } from '../coach/CoachSpotlightTour';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';
import { PrepFullscreenSheet } from './PrepFullscreenSheet';
import { PrepLogCard } from './PrepLogCard';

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
              className="flex w-full items-center justify-between py-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted"
              onClick={() => setHistoryOpen(!historyOpen)}
              aria-expanded={historyOpen}
            >
              <span>{t.common.history} ({historyItems.length})</span>
              <ChevronDown size={14} className={`text-muted/60 transition-transform ${historyOpen ? 'rotate-180' : ''}`} />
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
          <div className="flex items-center gap-0.5">
            <button type="button" className="kh-mini-btn pressable" onClick={() => openModal({ type: 'prepPlan', planId: plan.id })} aria-label={t.common.edit} title={t.common.edit}><Pencil size={15} /></button>
            <button type="button" className="kh-mini-btn pressable" onClick={duplicate} aria-label={t.common.duplicate} title={t.common.duplicate}><Copy size={15} /></button>
            <button type="button" className="kh-mini-btn pressable" onClick={toggleArchive} aria-label={plan.isArchived ? t.common.unarchive : t.common.archive} title={plan.isArchived ? t.common.unarchive : t.common.archive}>
              {plan.isArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
            </button>
            <button type="button" className="kh-mini-btn pressable" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={15} /></button>
          </div>
          <button type="button" className="kh-mini-btn pressable flex-none" onClick={() => setFullscreenOpen(true)} aria-label={t.prep.expandList} title={t.prep.expandList}><Maximize2 size={15} /></button>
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

function PrepCategoryTile({ category, groupFilterId, logsByPlanId }: { category: PrepCategory; groupFilterId?: string; logsByPlanId: Map<string, PrepLog[]> }) {
  const { state, isCoach, t, lang, toggleExpanded, openModal } = useApp();
  const [showArchived, setShowArchived] = useState(false);
  const key = `prep:${category.id}`;
  const expanded = useTileExpanded(key);

  const plans = useMemo(
    () => state.prepPlans
      .filter((p) => p.categoryId === category.id)
      .filter((p) => !isCoach || !groupFilterId || (p.groupIds ?? []).includes(groupFilterId))
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
    [state.prepPlans, category.id, isCoach, groupFilterId],
  );
  const active = plans.filter((p) => !p.isArchived);
  const archived = plans.filter((p) => p.isArchived);
  const countLabel = active.length === 0
    ? t.prep.noPlansYet
    : active.length === 1 ? t.prep.onePlan : fmt(t.prep.plansCount, { n: active.length });

  return (
    <Tile
      tone={category.tone}
      icon={<PrepIcon id={category.icon} size={20} />}
      code={prepCategoryName(category, lang)}
      label={prepCategoryName(category, lang)}
      summary={<span className="opacity-80">{countLabel}</span>}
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
          <button
            type="button"
            className="kh-seg pressable w-full justify-center !rounded-2xl px-3 py-2 text-[0.8125rem] font-bold"
            data-on-tile="true"
            onClick={() => setShowArchived(!showArchived)}
            aria-expanded={showArchived}
          >
            {fmt(t.routinesTab.showArchived, { n: archived.length })}
          </button>
          {showArchived && (
            <div className="mt-1.5 space-y-1.5">
              {archived.map((plan) => (
                <PrepPlanRow key={plan.id} plan={plan} category={category} planLogs={logsByPlanId.get(plan.id) ?? EMPTY_PREP_LOGS} />
              ))}
            </div>
          )}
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

function FocusCounterLogCard({ log }: { log: FocusCounterLog }) {
  const { t, mutate } = useApp();
  const [open, setOpen] = useState(false);
  const remove = () => {
    mutate((s) => deleteFocusCounterLog(s, log.id));
    offerRemovalUndo(() => mutate((s) => restoreFocusCounterLog(s, log)), { label: t.common.deleted });
  };

  if (log.mode === 'SUM' && log.entries?.length) {
    return (
      <ExpandRow open={open} onToggle={() => setOpen(!open)}
        header={(
          <>
            <span className="kh-tag flex-none font-extrabold tabular-nums" data-tone="DAILY"><Hash size={12} /> {log.count}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] font-bold leading-snug">{log.note || t.focus.counterTitle}</span>
              <span className="block text-[0.8125rem] font-semibold leading-snug text-muted tabular-nums">{fmt(t.focus.counterEntriesCount, { n: log.entries.length })}</span>
            </span>
            <span className="text-[0.75rem] font-bold text-muted tabular-nums">{timeOf(log.loggedAt)}</span>
          </>
        )}
        trailing={<button type="button" className="kh-mini-btn pressable" onClick={remove} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={15} /></button>}>
        <div className="flex flex-wrap gap-1.5 border-t border-line pt-2.5">
          {log.entries.map((entry, idx) => <span key={idx} className="kh-tag tabular-nums" data-tone="DAILY">#{idx + 1} {entry}</span>)}
        </div>
      </ExpandRow>
    );
  }

  return (
    <div className="kh-inner flex items-center gap-3 px-3 py-2.5">
      <span className="kh-tag flex-none font-extrabold tabular-nums" data-tone="DAILY"><Hash size={12} /> {log.count}</span>
      <div className="min-w-0 flex-1"><div className="truncate text-[0.9375rem] font-bold leading-snug">{log.note || t.focus.counterTitle}</div></div>
      <span className="text-[0.75rem] font-bold text-muted tabular-nums">{timeOf(log.loggedAt)}</span>
      <button type="button" className="kh-mini-btn pressable" onClick={remove} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={15} /></button>
    </div>
  );
}

function FocusChallengeLogCard({ log }: { log: FocusChallengeLog }) {
  const { t, mutate } = useApp();
  const [open, setOpen] = useState(false);

  const winners = log.results.filter((r) => r.rank === 1 && r.metricValue !== null);
  const formatVal = (val: number | null) => {
    if (val === null) return '—';
    return log.mode === 'TIMED' && log.rankingRule !== 'FEWEST_ATTEMPTS' ? formatTimedSeconds(val) : String(val);
  };
  const winnerSummary = winners.length
    ? `${winners.map((w) => w.name).join(', ')} · ${formatVal(winners[0].metricValue)}`
    : t.focus.noScore;

  const remove = () => {
    mutate((s) => deleteFocusChallengeLog(s, log.id));
    offerRemovalUndo(() => mutate((s) => restoreFocusChallengeLog(s, log)), { label: t.common.deleted });
  };

  return (
    <ExpandRow
      open={open}
      onToggle={() => setOpen(!open)}
      header={(
        <>
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-tone text-tone-ink" data-tone="PB">
            <Trophy size={15} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{log.title}</span>
            <span className="block break-words whitespace-normal text-[0.8125rem] font-semibold leading-snug text-muted tabular-nums">
              {winnerSummary} · {t.focus.rankingRules[log.rankingRule]}
            </span>
          </span>
          <span className="text-[0.75rem] font-bold text-muted tabular-nums">{timeOf(log.loggedAt)}</span>
        </>
      )}
    >
      <div className="space-y-2 border-t border-line pt-2.5">
        <div className="space-y-1.5">
          {log.results.map((r) => (
            <div key={r.participantId} className="flex items-center gap-2 rounded-xl bg-inset px-2.5 py-2">
              <span className="kh-tag flex-none font-extrabold tabular-nums" data-tone={r.rank === 1 && r.metricValue !== null ? 'PB' : undefined}>
                #{r.rank}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  {r.rank === 1 && r.metricValue !== null && <Crown size={13} className="flex-none text-tone-accent" />}
                  <span className="truncate text-sm font-bold">{r.name}</span>
                </div>
                {r.attempts.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {r.attempts.map((a, idx) => (
                      <span key={idx} className="kh-tag tabular-nums">
                        {log.mode === 'TIMED' ? formatTimedSeconds(a) : a}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <span className="text-sm font-extrabold tabular-nums">{formatVal(r.metricValue)}</span>
            </div>
          ))}
        </div>
        {log.note && <p className="break-words whitespace-pre-wrap text-[0.8125rem] font-medium text-muted">{log.note}</p>}
        <div className="flex justify-end">
          <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={remove} aria-label={t.common.delete} title={t.common.delete}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </ExpandRow>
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
  const [seenFilterKey, setSeenFilterKey] = useState(filterKey);
  const [visibleCount, setVisibleCount] = useState(25);
  if (seenFilterKey !== filterKey) {
    setSeenFilterKey(filterKey);
    setVisibleCount(25);
  }

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const hasMore = visibleCount < days.length;
  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === 'undefined') return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => count + 25);
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, visibleCount]);

  const visibleDays = days.slice(0, visibleCount);

  return (
    <div className="space-y-4">
      <div className="kh-card space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <SearchInput type="text" className="flex-1" value={query} onChange={setQuery} onClear={() => setQuery('')} clearLabel={t.common.clear} placeholder={t.prep.historySearch} />
          {hasFilters && (
            <button type="button" className="kh-icon-btn pressable flex-none border border-line bg-card" onClick={reset} aria-label={t.prep.resetFilters} title={t.prep.resetFilters}>
              <RotateCcw size={16} />
            </button>
          )}
          <FilterToggleButton open={filtersOpen} onToggle={() => setFiltersOpen((v) => !v)} activeCount={popoverFilterCount} label={t.common.filters} />
        </div>

        <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label={t.common.filters}>
          {sortedCategories.map((cat) => (
            <button key={cat.id} type="button" className="kh-chip pressable !px-2.5" data-tone={cat.tone} aria-pressed={selectedCategories.has(cat.id)} aria-label={prepCategoryName(cat, lang)} title={prepCategoryName(cat, lang)} data-toggle-hold-label={prepCategoryName(cat, lang)} onClick={() => toggleCategory(cat.id)}>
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

            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="kh-label">{t.common.from}</span><input type="date" className="kh-input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label>
              <label className="block"><span className="kh-label">{t.common.to}</span><input type="date" className="kh-input" value={toDate} onChange={(e) => setToDate(e.target.value)} /></label>
            </div>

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
            <section key={day} className="space-y-1.5">
              <div className="px-1 text-xs font-extrabold uppercase tracking-wider text-muted">{formatDay(day, lang)}</div>
              <div className="space-y-1.5">
                {list.map((entry) => {
                  if (entry.kind === 'prep') return <PrepLogCard key={entry.id} log={entry.log} showCategory />;
                  if (entry.kind === 'counter') return <FocusCounterLogCard key={entry.id} log={entry.log} />;
                  return <FocusChallengeLogCard key={entry.id} log={entry.log} />;
                })}
              </div>
            </section>
          ))}
          {hasMore && <div ref={sentinelRef} aria-hidden="true" />}
        </div>
      ) : selectedCategories.size === 0 && typeFilter !== 'COUNTERS' && typeFilter !== 'CHALLENGES' ? (
        <EmptyHint>
          <div className="flex flex-col items-center gap-2">
            <span>{t.prep.historyEmpty}</span>
            <button
              type="button"
              className="kh-chip pressable"
              onClick={() => setCategoryFilter({ key: categoryListKey, ids: categoryIds, set: new Set(categoryIds) })}
            >
              <RotateCcw size={13} /> {t.prep.resetFilters}
            </button>
          </div>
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
  const { open: tourOpen, startTour, closeTour } = useCoachPageTour('prep', isCoach);
  const [subview, setSubview] = useState<'plans' | 'history'>('plans');
  const [groupFilterId, setGroupFilterId] = useState<string>(() => (isCoach ? readUiState().coachFilters?.prep?.groupFilterId ?? '' : ''));
  const [filtersOpen, setFiltersOpen] = useState(false);

  const updatePrepGroupFilter = (gid: string) => {
    setGroupFilterId(gid);
    if (isCoach) patchCoachFilters('prep', { groupFilterId: gid });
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
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 items-center justify-center gap-2" data-tour-id="coach-prep-header">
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
          {isCoach && subview === 'plans' && state.coachGroups.length > 0 && (
            <FilterToggleButton
              open={filtersOpen}
              onToggle={() => setFiltersOpen((v) => !v)}
              activeCount={groupFilterId ? 1 : 0}
              label={t.common.filters}
            />
          )}
        </div>
        {isCoach && <CoachInfoButton onClick={startTour} label={t.coach.tour.infoBtn} />}
      </div>

      {subview === 'plans' ? (
        <div className="space-y-3">
          {isCoach && filtersOpen && state.coachGroups.length > 0 && (
            <div className="kh-card space-y-2 p-2.5" data-no-swipe>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                  aria-pressed={!groupFilterId}
                  onClick={() => updatePrepGroupFilter('')}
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
                    onClick={() => updatePrepGroupFilter(groupFilterId === g.id ? '' : g.id)}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
              {groupFilterId && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="sm"
                    onClick={() => updatePrepGroupFilter('')}
                  >
                    {t.common.resetFilters}
                  </button>
                </div>
              )}
            </div>
          )}
          {visibleCategories.map((category) => (
            <PrepCategoryTile key={category.id} category={category} groupFilterId={groupFilterId || undefined} logsByPlanId={logsByPlanId} />
          ))}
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
          ]}
        />
      )}
    </div>
  );
}
