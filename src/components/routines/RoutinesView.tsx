import { BookOpen, ListOrdered, Lock, Pencil, Plus, RotateCcw, Trash2, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { useTileExpanded } from '../../utils/expandedStore';
import { changeSkillPhase, deleteSkill, restoreSkillBundle, snapshotSkillDelete } from '../../context/actions';
import { LEARNING_STATUSES, STATUS_TONE } from '../../data/apparatus';
import { effectiveDScore } from '../../engine/dscore';
import type { Apparatus, Routine, Skill } from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay, todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { fmt, formatScore, matches } from '../../utils/search';
import { useTileGridSpans } from '../../utils/tileGrid';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useInfiniteSlice } from '../../utils/useInfiniteSlice';
import { SkillStarIcon } from '../common/SkillStarIcon';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { AttemptLine, CollapsibleHistory } from '../common/AttemptParts';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput, Segmented } from '../common/Controls';
import { DateRangePills } from '../common/DateRangePills';
import { Modal } from '../common/Modal';
import { SkillRowCompact } from '../common/SkillRowCompact';
import { SwipeTabs } from '../common/SwipeTabs';
import { VaultGroupLabel } from '../common/targetItems';
import { ArchivedDisclosure, EmptyHint, ExpandRow, Tile } from '../common/Tile';
import { RoutineRow } from './RoutineRow';

const EMPTY_ATTEMPTS: UAttempt[] = [];
const EMPTY_ROUTINES: Routine[] = [];
const EMPTY_SKILLS: Skill[] = [];

const pct = (list: UAttempt[]) => (list.length ? Math.round((list.filter((a) => a.nailed).length / list.length) * 100) : null);

/** One skill. Tapping its field expands quick phase switching and logged training history. */
function SkillRow({ skill, attempts }: { skill: Skill; attempts: UAttempt[] }) {
  const { state, isCoach, t, mutate, skillName, learningSkillById } = useAppState();
  const { openModal, confirm, groupSessionView } = useAppUi();
  const readOnly = Boolean(groupSessionView?.lockApparatusTab);
  const [open, setOpen] = useState(false);
  const learning = learningSkillById.get(skill.id);
  const rate = pct(attempts);
  const name = skillName(skill);

  const remove = async () => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.skillsTab.deleteMsg, { name, n: attempts.length }) })) {
      const snap = snapshotSkillDelete(state, skill.id);
      mutate((s) => deleteSkill(s, skill.id));
      if (snap) {
        offerRemovalUndo(() => mutate((s) => restoreSkillBundle(s, snap)), { label: t.common.deleted });
      }
    }
  };

  const nailedCount = attempts.filter((a) => a.nailed).length;
  const statsLabel = attempts.length > 0 ? `${rate}% (${nailedCount}/${attempts.length})` : undefined;

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} className={cn(learning?.status === 'ARCHIVED' && 'opacity-70')}
      trailing={!isCoach ? (
        <button
          type="button"
          className="kh-mini-btn pressable"
          onClick={() => openModal({ type: 'quickStats', kind: 'skill', targetId: skill.id })}
          aria-label={t.quickStats.buttonLabel}
          title={t.quickStats.buttonLabel}
        >
          <TrendingUp size={15} />
        </button>
      ) : undefined}
      header={(
        <SkillRowCompact
          skill={skill}
          symbolSize={36}
          extraSub={(learning || statsLabel) ? (
            <>
              {learning && <span className="font-bold" data-tone={STATUS_TONE[learning.status]}>{t.status[learning.status]}</span>}
              {learning && statsLabel ? ' · ' : null}
              {statsLabel && <span className="font-bold tabular-nums">{statsLabel}</span>}
            </>
          ) : undefined}
        />
      )}>
      <div className="space-y-3 border-t border-line pt-3">
        {(skill.hasLanding || skill.isDismount) && (
          <div className="flex flex-wrap items-center gap-2">
            {skill.hasLanding && <span className="kh-tag">{t.skillsTab.hasLanding}</span>}
            {skill.isDismount && <span className="kh-tag">{t.skillsTab.isDismount}</span>}
          </div>
        )}
        {!readOnly && (
          <div>
            <div className="kh-label">{t.skillsTab.changePhase}</div>
            <div role="group" aria-label={t.skillsTab.changePhase} className="flex flex-wrap gap-1.5">
              {LEARNING_STATUSES.map((entry) => (
                <button key={entry} type="button" className="kh-chip pressable" data-tone={STATUS_TONE[entry]}
                  aria-pressed={learning?.status === entry}
                  onClick={() => mutate((s) => changeSkillPhase(s, skill.id, entry, uid()))}>
                  {t.status[entry]}
                </button>
              ))}
            </div>
          </div>
        )}
        {learning?.notes && <p className="whitespace-pre-wrap break-words text-[0.875rem] leading-snug text-muted">{learning.notes}</p>}
        <CollapsibleHistory attempts={attempts} />
        {!readOnly && (
          <div className="flex items-center justify-end gap-0.5 border-t border-line pt-2">
            <button type="button" className="kh-mini-btn pressable" onClick={() => openModal({ type: 'skill', skillId: skill.id })} aria-label={t.common.edit} title={t.common.edit}>
              <Pencil size={15} />
            </button>
            <button type="button" className="kh-mini-btn pressable" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}>
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>
    </ExpandRow>
  );
}

function ApparatusWorkTile({
  apparatus, routines, skills, apparatusAttempts, byTargetId, compact = false, spanFull = false, tourId, onOpenAddMenu,
}: {
  apparatus: Apparatus;
  routines: Routine[];
  skills: Skill[];
  apparatusAttempts: UAttempt[];
  byTargetId: Map<string, UAttempt[]>;
  compact?: boolean;
  spanFull?: boolean;
  tourId?: string;
  onOpenAddMenu: (ap: Apparatus) => void;
}) {
  const { t, lang, apparatusName, allSkills, skillName, learningSkillById } = useAppState();
  const { toggleExpanded, openModal, groupSessionView } = useAppUi();
  const readOnly = Boolean(groupSessionView?.lockApparatusTab);
  const isVT = apparatus === 'VT';
  const key = `routines:${apparatus}`;
  const expanded = useTileExpanded(key);
  const [showArchived, setShowArchived] = useState(false);
  const [showArchivedSkills, setShowArchivedSkills] = useState(false);

  const byRecent = useMemo(
    () => [...routines].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
    [routines],
  );
  const active = useMemo(() => byRecent.filter((routine) => !routine.isArchived), [byRecent]);
  const archived = useMemo(() => byRecent.filter((routine) => routine.isArchived), [byRecent]);
  const lead = active[0];
  const leadD = useMemo(
    () => (lead ? effectiveDScore(lead, allSkills, { discipline: lead.discipline, category: lead.category }) : undefined),
    [lead, allSkills],
  );

  const orderedSkills = useMemo(() => {
    const isArchived = (skill: Skill) => learningSkillById.get(skill.id)?.status === 'ARCHIVED';
    return [...skills].sort(
      (a, b) => Number(isArchived(a)) - Number(isArchived(b)) || skillName(a).localeCompare(skillName(b)),
    );
  }, [skills, learningSkillById, skillName]);
  const activeSkills = useMemo(
    () => orderedSkills.filter((skill) => learningSkillById.get(skill.id)?.status !== 'ARCHIVED'),
    [orderedSkills, learningSkillById],
  );
  const archivedSkills = useMemo(
    () => orderedSkills.filter((skill) => learningSkillById.get(skill.id)?.status === 'ARCHIVED'),
    [orderedSkills, learningSkillById],
  );
  const skillAttempts = useMemo(() => apparatusAttempts.filter((a) => a.kind === 'skill'), [apparatusAttempts]);
  const skillRate = pct(skillAttempts);

  const [view, setView] = useState<'ROUTINE' | 'SKILL'>(() => (!active.length && activeSkills.length > 0 ? 'SKILL' : 'ROUTINE'));
  const isEmpty = !lead && activeSkills.length === 0;
  const compactParts: string[] = [];
  if (lead) compactParts.push(leadD !== undefined ? `D ${formatScore(leadD, lang)}` : lead.name);
  if (activeSkills.length > 0) {
    compactParts.push(
      activeSkills.length === 1
        ? t.routinesTab.skillsShortOne
        : fmt(t.routinesTab.skillsShortCount, { n: activeSkills.length }),
    );
  }

  return (
    <Tile tone={apparatus} icon={<ApparatusIcon apparatus={apparatus} />} code={apparatusName(apparatus)} label={apparatusName(apparatus)}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      tourId={tourId}
      expanded={expanded} onToggle={() => toggleExpanded(key)}
      onAdd={readOnly ? undefined : () => onOpenAddMenu(apparatus)}
      addLabel={`${t.common.add} · ${apparatusName(apparatus)}`}
      compactSummary={isEmpty ? t.routinesTab.nothingYet : compactParts.join(' · ')}
      summary={isEmpty ? t.routinesTab.nothingYet : (
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {lead && (
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 break-words whitespace-normal leading-snug">
                <span className="font-bold">{lead.name}</span>
                {isVT && lead.vaultGroup ? <span className="opacity-80"> · <VaultGroupLabel group={lead.vaultGroup} /></span> : null}
              </span>
              {leadD !== undefined && <span className="flex-none font-extrabold">D {formatScore(leadD, lang)}</span>}
              {isVT && active.length > 1 && <span className="flex-none opacity-70">+{active.length - 1}</span>}
            </span>
          )}
          {activeSkills.length > 0 && (
            <span className="flex-none">
              {lead ? '· ' : ''}{activeSkills.length === 1 ? t.skillsTab.one : fmt(t.skillsTab.count, { n: activeSkills.length })}
              {skillRate !== null ? ` · ${skillRate}%` : ''}
            </span>
          )}
        </span>
      )}>
      <SwipeTabs
        value={view}
        onChange={setView}
        onTile
        label={`${t.terms.routines} / ${t.terms.skills}`}
        pillClassName="mb-2"
        options={[
          { value: 'ROUTINE', label: `${isVT ? t.terms.vaults : t.terms.routines} · ${active.length}` },
          { value: 'SKILL', label: `${t.terms.skills} · ${activeSkills.length}` },
        ]}
        renderPane={(tab) => (tab === 'ROUTINE' ? (
          <div>
            {active.length ? (
              <div className="space-y-1.5">
                {active.map((routine) => <RoutineRow key={routine.id} routine={routine} attempts={byTargetId.get(routine.id) ?? EMPTY_ATTEMPTS} />)}
              </div>
            ) : (
              <EmptyHint
                action={readOnly ? undefined : (
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="sm"
                    onClick={() => openModal({ type: 'routine', apparatus })}
                  >
                    <Plus size={14} strokeWidth={2.8} /> {isVT ? t.routinesTab.newVaultFor : t.routinesTab.newRoutineFor}
                  </button>
                )}
              >
                {isVT ? t.routinesTab.emptyVaults : t.routinesTab.emptyRoutines}
              </EmptyHint>
            )}
            {archived.length > 0 && (
              <div className="mt-2">
                <ArchivedDisclosure
                  label={fmt(t.routinesTab.showArchived, { n: archived.length })}
                  open={showArchived}
                  onToggle={() => setShowArchived(!showArchived)}
                >
                  {archived.map((routine) => <RoutineRow key={routine.id} routine={routine} attempts={byTargetId.get(routine.id) ?? EMPTY_ATTEMPTS} />)}
                </ArchivedDisclosure>
              </div>
            )}
          </div>
        ) : (
          <div>
            {!readOnly && activeSkills.length > 0 && (
              <div className="mb-2 flex justify-end">
                <button type="button" className="kh-btn pressable" data-size="sm" data-variant="tone" data-tone={apparatus}
                  onClick={() => openModal({ type: 'copBrowser', apparatus })}>
                  <BookOpen size={14} /> {t.skillsTab.browseCop}
                </button>
              </div>
            )}
            {activeSkills.length ? (
              <div className="space-y-1.5">
                {activeSkills.map((skill) => <SkillRow key={skill.id} skill={skill} attempts={byTargetId.get(skill.id) ?? EMPTY_ATTEMPTS} />)}
              </div>
            ) : (
              <EmptyHint
                action={readOnly ? undefined : (
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      onClick={() => openModal({ type: 'copBrowser', apparatus })}
                    >
                      <BookOpen size={14} /> {t.skillsTab.browseCop}
                    </button>
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      onClick={() => openModal({ type: 'addSkill', apparatus })}
                    >
                      <Plus size={14} strokeWidth={2.8} /> {t.skillsTab.addSkillTitle}
                    </button>
                  </div>
                )}
              >
                {t.skillsTab.empty}
              </EmptyHint>
            )}
            {archivedSkills.length > 0 && (
              <div className="mt-2">
                <ArchivedDisclosure
                  label={fmt(t.routinesTab.showArchived, { n: archivedSkills.length })}
                  open={showArchivedSkills}
                  onToggle={() => setShowArchivedSkills(!showArchivedSkills)}
                >
                  {archivedSkills.map((skill) => <SkillRow key={skill.id} skill={skill} attempts={byTargetId.get(skill.id) ?? EMPTY_ATTEMPTS} />)}
                </ArchivedDisclosure>
              </div>
            )}
          </div>
        ))}
      />
    </Tile>
  );
}

interface HistoryTargetGroup {
  key: string; label: string; apparatus: Apparatus; kind: UAttempt['kind'];
  routineType?: UAttempt['routineType']; items: UAttempt[]; nailed: number;
}

function HistoryTargetGroupRow({ group }: { group: HistoryTargetGroup }) {
  const { t } = useAppState();
  const [open, setOpen] = useState(false);
  const total = group.items.length;
  const rate = total > 0 ? Math.round((group.nailed / total) * 100) : 0;

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} header={(
      <>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="break-words whitespace-normal text-sm font-bold leading-snug">{group.label}</span>
            {group.kind === 'routine' && group.routineType && (
              <span className="kh-tag flex-none" data-tone={group.apparatus}>{t.routineType[group.routineType]}</span>
            )}
          </span>
        </span>
        <span className="flex flex-none items-center gap-1.5 text-xs font-bold tabular-nums">
          <span>{rate}%</span>
          <span className="text-muted">{group.nailed}/{total}</span>
        </span>
      </>
    )}>
      <div className="divide-y divide-line border-t border-line pt-1">
        {group.items.map((a, i) => <AttemptLine key={a.id} attempt={a} index={i + 1} showLength={a.kind === 'routine'} />)}
      </div>
    </ExpandRow>
  );
}

function HistoryDaySection({ day, attempts, resolveTargetName }: {
  day: string; attempts: UAttempt[]; resolveTargetName: (a: UAttempt) => string;
}) {
  const { lang, apparatusList, apparatusName } = useAppState();

  const apparatusGroups = useMemo(() => {
    const byAp = new Map<Apparatus, UAttempt[]>();
    for (const a of attempts) {
      const list = byAp.get(a.apparatus);
      if (list) list.push(a);
      else byAp.set(a.apparatus, [a]);
    }
    const orderedAps = apparatusList.filter((ap) => byAp.has(ap));
    return orderedAps.map((ap) => {
      const apAttempts = byAp.get(ap)!;
      const map = new Map<string, HistoryTargetGroup>();
      let nailed = 0;
      for (const a of apAttempts) {
        if (a.nailed) nailed += 1;
        const targetKey = a.targetId || a.id;
        const key = a.kind === 'routine' ? `${a.apparatus}:routine:${targetKey}:${a.routineType ?? ''}` : `${a.apparatus}:${a.kind}:${targetKey}`;
        let existing = map.get(key);
        if (!existing) {
          existing = { key, label: resolveTargetName(a), apparatus: a.apparatus, kind: a.kind, routineType: a.routineType, items: [], nailed: 0 };
          map.set(key, existing);
        }
        existing.items.push(a);
        if (a.nailed) existing.nailed += 1;
      }
      return { apparatus: ap, nailed, total: apAttempts.length, groups: [...map.values()] };
    });
  }, [attempts, apparatusList, resolveTargetName]);

  return (
    <section className="space-y-2">
      <div className="px-1 text-xs font-extrabold uppercase tracking-wider text-muted">{formatDay(day, lang)}</div>
      <div className="space-y-2">
        {apparatusGroups.map((apGroup) => (
          <div key={apGroup.apparatus} data-tone={apGroup.apparatus} className="kh-tile space-y-1.5 p-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="flex-none text-tone-ink" data-tone-ink>
                  <ApparatusIcon apparatus={apGroup.apparatus} size={16} />
                </span>
                <span className="truncate text-xs font-extrabold uppercase tracking-wider text-tone-ink" data-tone-ink>
                  {apparatusName(apGroup.apparatus)}
                </span>
              </span>
              <span className="flex-none text-xs font-extrabold tabular-nums text-tone-ink" data-tone-ink>
                {apGroup.nailed}/{apGroup.total}
              </span>
            </div>
            <div className="space-y-1.5">
              {apGroup.groups.map((g) => <HistoryTargetGroupRow key={g.key} group={g} />)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function RoutinesHistorySubview({ allAttempts }: { allAttempts: UAttempt[] }) {
  const { state, t, apparatusList, apparatusName, skillName, resolveSkill } = useAppState();
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [kindFilter, setKindFilter] = useState<'ALL' | 'routine' | 'skill'>('ALL');
  const apparatusListKey = apparatusList.join(',');
  const [apparatusFilter, setApparatusFilter] = useState(() => ({ key: apparatusListKey, set: new Set(apparatusList) }));
  const selectedApparatus = useMemo(() => (apparatusFilter.key === apparatusListKey ? apparatusFilter.set : new Set(apparatusList)), [apparatusFilter, apparatusListKey, apparatusList]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const routineById = useMemo(() => new Map(state.routines.map((r) => [r.id, r])), [state.routines]);

  const vaultById = useMemo(() => new Map(state.vaultAttempts.map((v) => [v.id, v])), [state.vaultAttempts]);

  const resolveTargetName = useMemo(() => (a: UAttempt): string => {
    if (a.kind === 'skill') {
      const sk = a.targetId ? resolveSkill(a.targetId) : undefined;
      return sk ? skillName(sk) : t.common.deletedItem;
    }
    const r = a.targetId ? routineById.get(a.targetId) : undefined;
    return r?.name ?? vaultById.get(a.id)?.vaultName ?? t.common.deletedItem;
  }, [resolveSkill, skillName, routineById, vaultById, t.common.deletedItem]);

  const allApparatusSelected = apparatusList.every((ap) => selectedApparatus.has(ap));
  const popoverFilterCount = Number(Boolean(fromDate)) + Number(Boolean(toDate)) + Number(kindFilter !== 'ALL');
  const hasFilters = Boolean(query.trim() || popoverFilterCount > 0 || !allApparatusSelected);
  const reset = () => { setQuery(''); setFromDate(''); setToDate(''); setKindFilter('ALL'); setApparatusFilter({ key: apparatusListKey, set: new Set(apparatusList) }); };
  const toggleApparatus = (ap: Apparatus) => setApparatusFilter((prev) => {
    const next = new Set(prev.key === apparatusListKey ? prev.set : apparatusList);
    if (next.has(ap)) next.delete(ap); else next.add(ap);
    return { key: apparatusListKey, set: next };
  });

  const days = useMemo(() => {
    if (selectedApparatus.size === 0) return [];
    const filtered = allAttempts.filter((a) => {
      if (kindFilter === 'routine' && a.kind !== 'routine' && a.kind !== 'vault') return false;
      if (kindFilter === 'skill' && a.kind !== 'skill') return false;
      if (!selectedApparatus.has(a.apparatus)) return false;
      if (fromDate && a.date < fromDate) return false;
      if (toDate && a.date > toDate) return false;
      if (query.trim()) {
        const target = resolveTargetName(a);
        if (!matches(query, target, a.notes ?? '')) return false;
      }
      return true;
    });
    const map = new Map<string, UAttempt[]>();
    for (const a of filtered) (map.get(a.date) ?? map.set(a.date, []).get(a.date)!).push(a);
    return [...map.entries()]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([day, list]) => [day, [...list].sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))] as const);
  }, [allAttempts, kindFilter, selectedApparatus, fromDate, toDate, query, resolveTargetName]);

  const apparatusKey = [...selectedApparatus].sort().join(',');
  const filterKey = `${query}\u0000${fromDate}\u0000${toDate}\u0000${kindFilter}\u0000${apparatusKey}`;
  const { visibleItems: visibleDays, hasMore, sentinelRef } = useInfiniteSlice(days, filterKey, 25);

  return (
    <div className="space-y-4">
      <div className="kh-card space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <SearchInput
            type="text"
            className="flex-1"
            value={query}
            onChange={setQuery}
            onClear={() => setQuery('')}
            clearLabel={t.common.clear}
            placeholder={t.routinesTab.historySearch}
          />
          {hasFilters && (
            <button
              type="button"
              className="kh-icon-btn pressable flex-none border border-line bg-card"
              onClick={reset}
              aria-label={t.common.resetFilters}
              title={t.common.resetFilters}
            >
              <RotateCcw size={16} />
            </button>
          )}
          <FilterToggleButton
            open={filtersOpen}
            onToggle={() => setFiltersOpen((v) => !v)}
            activeCount={popoverFilterCount}
            label={t.common.filters}
          />
        </div>

        <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label={t.common.filters}>
          {apparatusList.map((ap) => (
            <button
              key={ap}
              type="button"
              className="kh-ap-circle pressable"
              data-tone={ap}
              data-toggle-hold-label={apparatusName(ap)}
              aria-pressed={selectedApparatus.has(ap)}
              aria-label={apparatusName(ap)}
              title={apparatusName(ap)}
              onClick={() => toggleApparatus(ap)}
            >
              <ApparatusIcon apparatus={ap} size={17} />
            </button>
          ))}
        </div>

        <Collapse open={filtersOpen}>
          <div className="space-y-3 pt-1">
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

            <div className="flex flex-wrap gap-1.5">
              {([
                { value: 'ALL', label: t.common.all },
                { value: 'routine', label: t.terms.routines },
                { value: 'skill', label: t.terms.skills },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className="kh-chip pressable"
                  aria-pressed={kindFilter === opt.value}
                  onClick={() => setKindFilter(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </Collapse>
      </div>

      {days.length ? (
        <div className="space-y-4">
          {visibleDays.map(([day, list]) => (
            <HistoryDaySection key={day} day={day} attempts={list} resolveTargetName={resolveTargetName} />
          ))}
          {hasMore && <div ref={sentinelRef} aria-hidden="true" />}
        </div>
      ) : selectedApparatus.size === 0 ? (
        <EmptyHint
          action={(
            <button
              type="button"
              className="kh-chip pressable"
              onClick={() => setApparatusFilter({ key: apparatusListKey, set: new Set(apparatusList) })}
            >
              <RotateCcw size={13} /> {t.common.resetFilters}
            </button>
          )}
        >
          {t.routinesTab.historyEmpty}
        </EmptyHint>
      ) : (
        <EmptyHint>{allAttempts.length === 0 ? t.common.noHistory : t.routinesTab.historyEmpty}</EmptyHint>
      )}
    </div>
  );
}

/** Unified Routines & Skills tab: Routines & Skills | History switcher. */
export function RoutinesView() {
  const { state, t, apparatusList, apparatusName, code, resolveSkill } = useAppState();
  const { openModal, groupSessionView } = useAppUi();
  const readOnly = Boolean(groupSessionView?.lockApparatusTab);
  const [subview, setSubview] = useState<'routines' | 'history'>('routines');
  const [shownHiddenApparatus, setShownHiddenApparatus] = useState<Partial<Record<Apparatus, boolean>>>({});
  const [addMenuApparatus, setAddMenuApparatus] = useState<Apparatus | null>(null);
  const discipline = state.profile?.discipline ?? 'MAG';
  const { all: allAttempts, byApparatus, byTargetId } = getAttemptIndex(state);
  const workingIds = useMemo(() => {
    const ids = new Set<string>();
    for (const ls of state.learningSkills) ids.add(ls.skillId);
    for (const a of state.skillAttempts) ids.add(a.skillId);
    return ids;
  }, [state.learningSkills, state.skillAttempts]);

  const routinesByApparatus = useMemo(() => {
    const map = new Map<Apparatus, Routine[]>();
    for (const routine of state.routines) {
      if (routine.discipline !== discipline) continue;
      let bucket = map.get(routine.apparatus);
      if (!bucket) {
        bucket = [];
        map.set(routine.apparatus, bucket);
      }
      bucket.push(routine);
    }
    return map;
  }, [state.routines, discipline]);

  const workingSkillsByApparatus = useMemo(() => {
    const map = new Map<Apparatus, Skill[]>();
    for (const id of workingIds) {
      const skill = resolveSkill(id);
      if (!skill || skill.discipline !== discipline) continue;
      let bucket = map.get(skill.apparatus);
      if (!bucket) {
        bucket = [];
        map.set(skill.apparatus, bucket);
      }
      bucket.push(skill);
    }
    return map;
  }, [workingIds, resolveSkill, discipline]);

  const hiddenSet = new Set(state.settings.hiddenApparatus ?? []);
  const toggleableHidden = (['SB', 'MT'] as const).filter((ap) => {
    if (ap === 'MT' && discipline !== 'MAG') return false;
    if (!hiddenSet.has(ap)) return false;
    const hasContent =
      (routinesByApparatus.get(ap)?.length ?? 0) > 0 ||
      (workingSkillsByApparatus.get(ap)?.length ?? 0) > 0 ||
      (byApparatus.get(ap)?.length ?? 0) > 0;
    return !hasContent;
  });
  const toggleableSet = new Set<Apparatus>(toggleableHidden);
  const visibleApparatusList = apparatusList.filter(
    (ap) => !toggleableSet.has(ap) || Boolean(shownHiddenApparatus[ap]),
  );
  const tileKeys = useMemo(
    () => visibleApparatusList.map((ap) => `routines:${ap}`),
    [visibleApparatusList],
  );
  const tileSpans = useTileGridSpans(tileKeys);

  return (
    <div className="space-y-4">
      {readOnly && (
        <div
          className="kh-card flex items-center gap-2 px-3 py-2 text-xs font-bold text-muted"
          data-tone="NEUTRAL"
          role="status"
        >
          <Lock size={14} className="flex-none text-muted" aria-hidden="true" />
          <span>{t.coach.groupMode.readOnlyBanner}</span>
        </div>
      )}
      <div className="flex justify-center">
        <Segmented
          value={subview}
          onChange={setSubview}
          label={t.nav.routines}
          uniform
          variant="pill"
          options={[
            { value: 'routines', label: t.routinesTab.subRoutines },
            { value: 'history', label: t.routinesTab.subHistory },
          ]}
        />
      </div>

      {subview === 'routines' ? (
        <div className="anim-stagger grid grid-cols-2 gap-2.5">
          {visibleApparatusList.map((apparatus, idx) => (
            <ApparatusWorkTile key={apparatus} apparatus={apparatus}
              routines={routinesByApparatus.get(apparatus) ?? EMPTY_ROUTINES}
              skills={workingSkillsByApparatus.get(apparatus) ?? EMPTY_SKILLS}
              apparatusAttempts={byApparatus.get(apparatus) ?? EMPTY_ATTEMPTS}
              byTargetId={byTargetId}
              compact
              spanFull={tileSpans[`routines:${apparatus}`] === 2}
              tourId={idx === 0 ? 'routines-first-tile' : undefined}
              onOpenAddMenu={setAddMenuApparatus} />
          ))}
          {toggleableHidden.length > 0 && (
            <div className="col-span-2 flex flex-wrap justify-center gap-1.5 pt-1">
              {toggleableHidden.map((ap) => {
                const isShown = Boolean(shownHiddenApparatus[ap]);
                return (
                  <button
                    key={ap}
                    type="button"
                    className="kh-chip pressable !min-h-8 !text-xs"
                    data-tone={ap}
                    aria-pressed={isShown}
                    onClick={() => setShownHiddenApparatus((prev) => ({ ...prev, [ap]: !prev[ap] }))}
                  >
                    <ApparatusIcon apparatus={ap} size={15} />
                    <span>{fmt(isShown ? t.routinesTab.hideHiddenApparatus : t.routinesTab.showHiddenApparatus, { code: code(ap) })}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <RoutinesHistorySubview allAttempts={allAttempts} />
      )}

      {!readOnly && addMenuApparatus && (
        <Modal
          title={`${t.common.add} · ${apparatusName(addMenuApparatus)}`}
          headerLeading={<ApparatusIcon apparatus={addMenuApparatus} size={22} />}
          tone={addMenuApparatus}
          onClose={() => setAddMenuApparatus(null)}
        >
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-tone="SR"
              data-size="sm"
              className="kh-tile pressable flex min-h-[6.25rem] flex-col items-center justify-center gap-2 p-3.5 text-center"
              onClick={() => {
                const ap = addMenuApparatus;
                setAddMenuApparatus(null);
                openModal({ type: 'routine', apparatus: ap });
              }}
            >
              <span className="flex flex-none items-center justify-center" data-tone-ink>
                <ListOrdered size={24} strokeWidth={2.2} />
              </span>
              <span className="text-sm font-extrabold leading-tight" data-tone-ink>
                {addMenuApparatus === 'VT' ? t.routinesTab.newVaultFor : t.routinesTab.newRoutineFor}
              </span>
            </button>
            <button
              type="button"
              data-tone="HB"
              data-size="sm"
              className="kh-tile pressable flex min-h-[6.25rem] flex-col items-center justify-center gap-2 p-3.5 text-center"
              onClick={() => {
                const ap = addMenuApparatus;
                setAddMenuApparatus(null);
                openModal({ type: 'addSkill', apparatus: ap });
              }}
            >
              <span className="flex flex-none items-center justify-center" data-tone-ink>
                <SkillStarIcon size={24} strokeWidth={2.2} />
              </span>
              <span className="text-sm font-extrabold leading-tight" data-tone-ink>
                {t.skillsTab.newSkill}
              </span>
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
