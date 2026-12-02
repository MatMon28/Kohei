import { Archive, ArchiveRestore, ChevronDown, Copy, FolderCog, Maximize2, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { removeById, restorePrepPlan, upsert } from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { PrepCategory, PrepLog, PrepPlan, PrepPlanMode } from '../../types';
import { formatDay } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { computePrepDurationMinutes, formatPrepDurationSeconds, formatPrepSet, PREP_PLAN_MODES } from '../../utils/prep';
import { fmt, matches } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { Segmented } from '../common/Controls';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';
import { PrepFullscreenSheet } from './PrepFullscreenSheet';
import { PrepLogCard } from './PrepLogCard';

function PrepPlanRow({ plan, category, logs }: { plan: PrepPlan; category: PrepCategory; logs: PrepLog[] }) {
  const { t, lang, mutate, openModal, confirm } = useApp();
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

  const historyItems = useMemo(
    () => logs
      .filter((l) => l.planId === plan.id)
      .sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))
      .map((l) => ({
        id: l.id,
        date: l.date,
        label: l.durationMinutes ? `${l.durationMinutes} ${t.common.min}` : t.prep.modes[l.mode],
        notes: l.notes,
        onOpen: () => openModal({ type: 'prepLog', logId: l.id }),
      })),
    [logs, plan.id, t, openModal],
  );

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} className={plan.isArchived ? 'opacity-75' : undefined}
      header={(
        <>
          <span className="min-w-0 flex-1">
            <span className="block break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{plan.name}</span>
            <span className="block break-words whitespace-normal text-[0.8125rem] font-semibold leading-snug text-muted tabular-nums">
              {[
                duration > 0 ? `${duration} ${t.common.min}` : null,
                plan.items.length > 0 && plan.mode !== 'DURATION_FOCUS'
                  ? (plan.items.length === 1 ? t.prep.oneItem : fmt(t.prep.itemsCount, { n: plan.items.length }))
                  : null,
                plan.isArchived ? t.status.ARCHIVED : null,
              ].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span className="kh-tag flex-none" data-tone={category.tone}>{t.prep.modes[plan.mode]}</span>
        </>
      )}>
      <div className="space-y-3 border-t border-line pt-3">
        {plan.mode === 'TABATA' && plan.tabata && (
          <div className="flex flex-wrap gap-1.5 text-xs font-bold tabular-nums">
            <span className="kh-tag" data-tone={category.tone}>{plan.tabata.workSeconds}s / {plan.tabata.restSeconds}s</span>
            <span className="kh-tag" data-tone={category.tone}>{plan.tabata.rounds} {t.prep.rounds}</span>
            {plan.tabata.restBetweenRoundsSeconds ? (
              <span className="kh-tag" data-tone="NEUTRAL">{plan.tabata.restBetweenRoundsSeconds}s</span>
            ) : null}
          </div>
        )}
        {plan.mode === 'CIRCUIT' && plan.circuit && (
          <div className="flex flex-wrap gap-1.5 text-xs font-bold tabular-nums">
            <span className="kh-tag" data-tone={category.tone}>{plan.circuit.rounds} {t.prep.rounds}</span>
            {plan.circuit.restBetweenRoundsSeconds ? (
              <span className="kh-tag" data-tone="NEUTRAL">{plan.circuit.restBetweenRoundsSeconds}s</span>
            ) : null}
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
        <div className="flex flex-wrap gap-2">
          <button type="button" className="kh-mini-btn pressable" onClick={() => setFullscreenOpen(true)} aria-label={t.prep.expandList} title={t.prep.expandList}>
            <Maximize2 size={14} />
          </button>
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => openModal({ type: 'prepPlan', planId: plan.id })}>
            <Pencil size={14} /> {t.common.edit}
          </button>
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={duplicate}>
            <Copy size={14} /> {t.common.duplicate}
          </button>
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={toggleArchive}>
            {plan.isArchived ? <><ArchiveRestore size={14} /> {t.common.unarchive}</> : <><Archive size={14} /> {t.common.archive}</>}
          </button>
          <button type="button" className="kh-btn pressable ml-auto" data-size="sm" data-variant="danger" onClick={() => void remove()} aria-label={t.common.delete}>
            <Trash2 size={14} />
          </button>
        </div>
        {historyItems.length > 0 && (
          <div>
            <button
              type="button"
              className="flex w-full items-center justify-between py-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted"
              onClick={() => setHistoryOpen(!historyOpen)}
              aria-expanded={historyOpen}
            >
              <span>{t.common.history} ({historyItems.length})</span>
              <ChevronDown size={14} className={historyOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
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

function PrepCategoryTile({ category }: { category: PrepCategory }) {
  const { state, t, lang, isExpanded, toggleExpanded, openModal } = useApp();
  const [showArchived, setShowArchived] = useState(false);

  const plans = useMemo(
    () => state.prepPlans
      .filter((p) => p.categoryId === category.id)
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
    [state.prepPlans, category.id],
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
      summary={<span className="font-semibold text-muted">{countLabel}</span>}
      expanded={isExpanded(`prep:${category.id}`)}
      onToggle={() => toggleExpanded(`prep:${category.id}`)}
      onAdd={() => openModal({ type: 'prepPlan', categoryId: category.id })}
      addLabel={`${t.common.add} · ${prepCategoryName(category, lang)}`}
    >
      {active.length > 0 ? (
        <div className="space-y-1.5">
          {active.map((plan) => (
            <PrepPlanRow key={plan.id} plan={plan} category={category} logs={state.prepLogs} />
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
        <div className="pt-1">
          <button
            type="button"
            className="text-xs font-bold text-muted underline-offset-2 hover:underline"
            onClick={() => setShowArchived(!showArchived)}
          >
            {fmt(t.routinesTab.showArchived, { n: archived.length })}
          </button>
          {showArchived && (
            <div className="mt-2 space-y-1.5">
              {archived.map((plan) => (
                <PrepPlanRow key={plan.id} plan={plan} category={category} logs={state.prepLogs} />
              ))}
            </div>
          )}
        </div>
      )}
    </Tile>
  );
}

function PrepHistorySubview() {
  const { state, t, lang } = useApp();
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [categoryId, setCategoryId] = useState<string>('ALL');
  const [mode, setMode] = useState<PrepPlanMode | 'ALL'>('ALL');

  const hasFilters = Boolean(query.trim() || fromDate || toDate || categoryId !== 'ALL' || mode !== 'ALL');
  const reset = () => { setQuery(''); setFromDate(''); setToDate(''); setCategoryId('ALL'); setMode('ALL'); };

  const days = useMemo(() => {
    const filtered = state.prepLogs.filter((log) => {
      if (categoryId !== 'ALL' && log.categoryId !== categoryId) return false;
      if (mode !== 'ALL' && log.mode !== mode) return false;
      if (fromDate && log.date < fromDate) return false;
      if (toDate && log.date > toDate) return false;
      if (query.trim()) {
        const hay = [log.title, log.notes ?? '', ...log.items.map((i) => i.name)];
        if (!matches(query, ...hay)) return false;
      }
      return true;
    });
    const map = new Map<string, PrepLog[]>();
    for (const log of filtered) (map.get(log.date) ?? map.set(log.date, []).get(log.date)!).push(log);
    return [...map.entries()]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([day, list]) => [day, [...list].sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))] as const);
  }, [state.prepLogs, categoryId, mode, fromDate, toDate, query]);

  return (
    <div className="space-y-4">
      <div className="kh-card space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              className="kh-input !pl-8 !pr-8"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.prep.historySearch}
            />
            {query && (
              <button
                type="button"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                onClick={() => setQuery('')}
                aria-label={t.common.clear}
              >
                <X size={14} />
              </button>
            )}
          </div>
          {hasFilters && (
            <button type="button" className="kh-chip pressable flex-none" onClick={reset}>
              <RotateCcw size={13} /> {t.prep.resetFilters}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="kh-label">{t.common.from}</span>
            <input type="date" className="kh-input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label className="block">
            <span className="kh-label">{t.common.to}</span>
            <input type="date" className="kh-input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="kh-chip pressable" aria-pressed={categoryId === 'ALL'} onClick={() => setCategoryId('ALL')}>
            {t.common.all}
          </button>
          {state.prepCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className="kh-chip pressable"
              data-tone={cat.tone}
              aria-pressed={categoryId === cat.id}
              onClick={() => setCategoryId(categoryId === cat.id ? 'ALL' : cat.id)}
            >
              <PrepIcon id={cat.icon} size={13} /> {prepCategoryName(cat, lang)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="kh-chip pressable" aria-pressed={mode === 'ALL'} onClick={() => setMode('ALL')}>
            {t.common.all}
          </button>
          {PREP_PLAN_MODES.map((m) => (
            <button
              key={m}
              type="button"
              className="kh-chip pressable"
              aria-pressed={mode === m}
              onClick={() => setMode(mode === m ? 'ALL' : m)}
            >
              {t.prep.modes[m]}
            </button>
          ))}
        </div>
      </div>

      {days.length ? (
        <div className="space-y-4">
          {days.map(([day, list]) => (
            <section key={day} className="space-y-1.5">
              <div className="px-1 text-xs font-extrabold uppercase tracking-wider text-muted">{formatDay(day, lang)}</div>
              <div className="space-y-1.5">
                {list.map((log) => <PrepLogCard key={log.id} log={log} showCategory />)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <EmptyHint>{state.prepLogs.length === 0 ? t.prep.noLogsYet : t.prep.historyEmpty}</EmptyHint>
      )}
    </div>
  );
}

/** Dedicated Prep tab: Plans (grouped by category) and History (filterable chronological logs). */
export function PrepView() {
  const { state, t, openModal } = useApp();
  const [subview, setSubview] = useState<'plans' | 'history'>('plans');

  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        <Segmented
          value={subview}
          onChange={setSubview}
          label={t.nav.prep}
          uniform
          options={[
            { value: 'plans', label: t.prep.subPlans },
            { value: 'history', label: t.prep.subHistory },
          ]}
        />
      </div>

      {subview === 'plans' ? (
        <div className="space-y-3">
          {state.prepCategories.map((category) => (
            <PrepCategoryTile key={category.id} category={category} />
          ))}
        </div>
      ) : (
        <PrepHistorySubview />
      )}

      <ActionDock
        tab="prep"
        label={t.nav.prep}
        actions={[
          {
            id: 'prep-new-plan',
            tone: 'COND',
            label: t.prep.newPlan,
            icon: <Plus size={20} strokeWidth={2.5} />,
            onClick: () => openModal({ type: 'prepPlan', dockId: 'prep-new-plan' }),
          },
          {
            id: 'prep-categories',
            tone: 'NEUTRAL',
            label: t.prep.manageCategories,
            icon: <FolderCog size={19} />,
            onClick: () => openModal({ type: 'prepCategories', dockId: 'prep-categories' }),
          },
        ]}
      />
    </div>
  );
}
