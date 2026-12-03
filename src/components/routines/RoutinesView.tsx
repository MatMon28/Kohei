import { Archive, ArchiveRestore, BookOpen, Copy, Pencil, Plus, RotateCcw, Search, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  changeSkillPhase, deleteRoutine, deleteSkill, restoreRoutineBundle, restoreSkillBundle,
  snapshotRoutineDelete, snapshotSkillDelete, upsert,
} from '../../context/actions';
import { LEARNING_STATUSES, STATUS_TONE } from '../../data/apparatus';
import { calculateDScore, effectiveDScore } from '../../engine/dscore';
import type { Apparatus, Routine, Skill } from '../../types';
import { getAttemptIndex, type AttemptKind, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { fmt, formatScore, matches } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { AttemptLine, CollapsibleHistory, MarkStrip } from '../common/AttemptParts';
import { Segmented } from '../common/Controls';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SkillRowCompact } from '../common/SkillRowCompact';
import { VaultGroupLabel } from '../common/targetItems';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';

const EMPTY_ATTEMPTS: UAttempt[] = [];

const pct = (list: UAttempt[]) => (list.length ? Math.round((list.filter((a) => a.nailed).length / list.length) * 100) : null);

/** A saved routine or saved vault: compressed name + D-score, expanded elements / notes / actions / history. */
function RoutineRow({ routine, attempts }: { routine: Routine; attempts: UAttempt[] }) {
  const { state, t, lang, mutate, openModal, confirm, skillName, resolveSkill, allSkills } = useApp();
  const [open, setOpen] = useState(false);
  const context = { discipline: routine.discipline, category: routine.category };
  const d = effectiveDScore(routine, allSkills, context);
  const engine = calculateDScore(routine, allSkills, context);
  const slots = [...routine.slots].sort((a, b) => a.order - b.order);

  const edit = () => openModal(routine.isVault ? { type: 'vault', routineId: routine.id } : { type: 'routine', routineId: routine.id });
  const duplicate = () => {
    const copy: Routine = {
      ...routine, id: uid(), name: `${routine.name} (${t.common.copySuffix})`, isArchived: false, updatedAt: new Date().toISOString(),
      slots: routine.slots.map((slot) => ({ ...slot, slotId: uid() })),
    };
    mutate((s) => ({ ...s, routines: [...s.routines, copy] }));
  };
  const toggleArchive = () => {
    const now = new Date().toISOString();
    mutate((s) => ({ ...s, routines: upsert(s.routines, { ...routine, isArchived: !routine.isArchived, updatedAt: now }) }));
  };
  const remove = async () => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.routinesTab.deleteRoutineMsg, { name: routine.name, n: attempts.length }) })) {
      const snap = snapshotRoutineDelete(state, routine.id);
      mutate((s) => deleteRoutine(s, routine.id));
      if (snap) {
        offerRemovalUndo(() => mutate((s) => restoreRoutineBundle(s, snap)), { label: t.common.deleted });
      }
    }
  };

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} className={routine.isArchived ? 'opacity-75' : undefined}
      header={(
        <>
          <span className="min-w-0 flex-1">
            <span className="block break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{routine.name}</span>
            <span className="block break-words whitespace-normal text-[0.8125rem] font-semibold leading-snug text-muted">
              {routine.isVault
                ? (routine.vaultGroup ? <>{t.routinesTab.group} <VaultGroupLabel group={routine.vaultGroup} /></> : t.terms.vault)
                : fmt(t.routinesTab.elementCount, { n: slots.length })}
              {routine.isArchived ? ` · ${t.status.ARCHIVED}` : ''}
            </span>
          </span>
          {d !== undefined && (
            <span className="kh-tag !h-7 flex-none !px-2.5 !text-[0.8125rem] font-extrabold tabular-nums" data-tone={routine.apparatus}>D {formatScore(d, lang)}</span>
          )}
        </>
      )}>
      <div className="space-y-3 border-t border-line pt-3">
        {!routine.isVault && (
          <div>
            <div className="kh-label">{t.routinesTab.elements}</div>
            {slots.length ? (
              <ol className="space-y-1">
                {slots.map((slot, index) => {
                  const skill = resolveSkill(slot.skillId);
                  return (
                    <li key={slot.slotId} className="flex items-center gap-2.5 rounded-xl bg-inset p-1.5 pr-3" data-tone={routine.apparatus}>
                      <span className="w-5 flex-none text-center text-xs font-extrabold tabular-nums text-muted">{index + 1}</span>
                      <ShorthandSymbol skill={skill} size={32} />
                      <span className="min-w-0 flex-1 break-words text-[0.875rem] font-bold leading-snug">{skill ? skillName(skill) : t.common.deletedItem}</span>
                      {skill?.difficultyLetter && <span className="kh-tag" data-tone={routine.apparatus}>{skill.difficultyLetter}</span>}
                      {slot.connectedToNext && <span className="kh-tag" data-tone="PB">{t.dscore.cv}</span>}
                      {slot.manualConnectionOverride?.enabled && <span className="kh-tag" data-tone="PB">{t.routinesTab.cv} +{formatScore(slot.manualConnectionOverride.value, lang)}</span>}
                    </li>
                  );
                })}
              </ol>
            ) : <p className="rounded-2xl bg-inset px-3 py-3 text-center text-[0.8125rem] font-medium text-muted">{t.routinesTab.noElements}</p>}
          </div>
        )}

        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem]">
          {routine.isVault ? (
            <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.routinesTab.dValue}</dt><dd className="font-extrabold tabular-nums">{formatScore(d, lang, 2)}</dd></div>
          ) : engine.components ? (
            <>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.dv}</dt><dd className="font-extrabold tabular-nums">{formatScore(engine.components.difficultyValueTotal, lang, 2)}</dd></div>
              <div className="flex gap-1.5"><dt className="font-bold text-muted">{routine.discipline === 'MAG' ? t.dscore.eg : t.dscore.cr}</dt><dd className="font-extrabold tabular-nums">{formatScore(engine.components.elementGroupTotal, lang, 2)}</dd></div>
              {engine.components.dismountBonus > 0 && <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.dmt}</dt><dd className="font-extrabold tabular-nums">+{formatScore(engine.components.dismountBonus, lang, 2)}</dd></div>}
              {(engine.components.connectionTotal > 0 || engine.components.seriesBonusTotal > 0) && (
                <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.dscore.cv}</dt><dd className="font-extrabold tabular-nums">+{formatScore(engine.components.connectionTotal + engine.components.seriesBonusTotal, lang, 2)}</dd></div>
              )}
            </>
          ) : null}
          {routine.isVault && routine.vaultGroup && (
            <div className="flex gap-1.5"><dt className="font-bold text-muted">{t.routinesTab.vaultGroup}</dt><dd className="font-extrabold"><VaultGroupLabel group={routine.vaultGroup} full /></dd></div>
          )}
        </dl>
        {routine.notes && <p className="whitespace-pre-wrap break-words rounded-2xl bg-inset px-3 py-2.5 text-[0.875rem] leading-snug">{routine.notes}</p>}

        <CollapsibleHistory attempts={attempts} showLength={!routine.isVault} />

        <div className="flex flex-wrap gap-2">
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={edit}><Pencil size={14} /> {t.common.edit}</button>
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={duplicate}><Copy size={14} /> {t.common.duplicate}</button>
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={toggleArchive}>
            {routine.isArchived ? <><ArchiveRestore size={14} /> {t.common.unarchive}</> : <><Archive size={14} /> {t.common.archive}</>}
          </button>
          <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={() => void remove()}><Trash2 size={14} /> {t.common.delete}</button>
        </div>
      </div>
    </ExpandRow>
  );
}

/** One skill. Tapping its field expands quick phase switching and logged training history. */
function SkillRow({ skill, attempts }: { skill: Skill; attempts: UAttempt[] }) {
  const { state, t, mutate, openModal, confirm, skillName, learningSkillById } = useApp();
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

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} className={cn(learning?.status === 'ARCHIVED' && 'opacity-70')}
      header={(
        <>
          <SkillRowCompact
            skill={skill}
            symbolSize={36}
            extraSub={learning ? <span className="font-bold" data-tone={STATUS_TONE[learning.status]}>{t.status[learning.status]}</span> : undefined}
          />
          <span className="flex-none text-right leading-tight">
            <span className="block text-[0.9375rem] font-extrabold tabular-nums">{rate === null ? '–' : `${rate}%`}</span>
            <span className="block text-[0.6875rem] font-bold tabular-nums text-muted">{attempts.filter((a) => a.nailed).length}/{attempts.length}</span>
          </span>
        </>
      )}>
      <div className="space-y-3 border-t border-line pt-3">
        <CollapsibleHistory attempts={attempts} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => openModal({ type: 'skill', skillId: skill.id })}><Pencil size={14} /> {t.common.edit}</button>
          <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={() => void remove()}><Trash2 size={14} /> {t.common.delete}</button>
          {skill.hasLanding && <span className="kh-tag">{t.skillsTab.hasLanding}</span>}
          {skill.isDismount && <span className="kh-tag">{t.skillsTab.isDismount}</span>}
        </div>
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
        {learning?.notes && <p className="whitespace-pre-wrap break-words text-[0.875rem] leading-snug text-muted">{learning.notes}</p>}
      </div>
    </ExpandRow>
  );
}

function ApparatusWorkTile({
  apparatus, routines, skills, apparatusAttempts, byTargetId,
}: {
  apparatus: Apparatus;
  routines: Routine[];
  skills: Skill[];
  apparatusAttempts: UAttempt[];
  byTargetId: Map<string, UAttempt[]>;
}) {
  const { t, lang, apparatusName, isExpanded, toggleExpanded, openModal, allSkills, skillName, learningSkillById } = useApp();
  const isVT = apparatus === 'VT';
  const key = `routines:${apparatus}`;
  const [showArchived, setShowArchived] = useState(false);
  const [showArchivedSkills, setShowArchivedSkills] = useState(false);

  const byRecent = [...routines].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const active = byRecent.filter((routine) => !routine.isArchived);
  const archived = byRecent.filter((routine) => routine.isArchived);
  const lead = active[0];
  const leadD = lead ? effectiveDScore(lead, allSkills, { discipline: lead.discipline, category: lead.category }) : undefined;

  const archivedSkill = (skill: Skill) => learningSkillById.get(skill.id)?.status === 'ARCHIVED';
  const orderedSkills = [...skills].sort((a, b) => Number(archivedSkill(a)) - Number(archivedSkill(b)) || skillName(a).localeCompare(skillName(b)));
  const activeSkills = orderedSkills.filter((skill) => !archivedSkill(skill));
  const archivedSkills = orderedSkills.filter((skill) => archivedSkill(skill));
  const skillAttempts = useMemo(() => apparatusAttempts.filter((a) => a.kind === 'skill'), [apparatusAttempts]);
  const skillRate = pct(skillAttempts);

  const [view, setView] = useState<'ROUTINE' | 'SKILL'>(() => (!active.length && activeSkills.length > 0 ? 'SKILL' : 'ROUTINE'));

  return (
    <Tile tone={apparatus} icon={<ApparatusIcon apparatus={apparatus} />} code={apparatusName(apparatus)} label={apparatusName(apparatus)}
      expanded={isExpanded(key)} onToggle={() => toggleExpanded(key)}
      onAdd={() => openModal(view === 'SKILL' ? { type: 'addSkill', apparatus } : { type: 'routine', apparatus })}
      addLabel={view === 'SKILL'
        ? `${t.skillsTab.addSkillTitle} · ${apparatusName(apparatus)}`
        : `${isVT ? t.routinesTab.newVaultFor : t.routinesTab.newRoutineFor} · ${apparatusName(apparatus)}`}
      summary={(
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {lead ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 break-words whitespace-normal leading-snug">
                <span className="font-bold">{lead.name}</span>
                {isVT && lead.vaultGroup ? <span className="opacity-80"> · <VaultGroupLabel group={lead.vaultGroup} /></span> : null}
              </span>
              {leadD !== undefined && <span className="flex-none font-extrabold">D {formatScore(leadD, lang)}</span>}
              {isVT && active.length > 1 && <span className="flex-none opacity-70">+{active.length - 1}</span>}
            </span>
          ) : (
            <span className="opacity-55">{isVT ? t.routinesTab.noVault : t.routinesTab.noRoutine}</span>
          )}
          <span className={cn('flex-none', !activeSkills.length && 'opacity-55')}>
            · {activeSkills.length === 1 ? t.skillsTab.one : fmt(t.skillsTab.count, { n: activeSkills.length })}
            {skillRate !== null ? ` · ${skillRate}%` : ''}
          </span>
        </span>
      )}>
      <Segmented value={view} onChange={setView} onTile label={`${t.terms.routines} / ${t.terms.skills}`} className="mb-2"
        options={[
          { value: 'ROUTINE', label: `${isVT ? t.terms.vaults : t.terms.routines} · ${active.length}` },
          { value: 'SKILL', label: `${t.terms.skills} · ${activeSkills.length}` },
        ]} />

      {view === 'ROUTINE' ? (
        <>
          {active.length ? (
            <div className="space-y-1.5">
              {active.map((routine) => <RoutineRow key={routine.id} routine={routine} attempts={byTargetId.get(routine.id) ?? EMPTY_ATTEMPTS} />)}
            </div>
          ) : (
            <EmptyHint
              action={(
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
              <button type="button" className="kh-seg pressable w-full justify-center !rounded-2xl px-3 py-2 text-[0.8125rem] font-bold" data-on-tile="true"
                onClick={() => setShowArchived(!showArchived)} aria-expanded={showArchived}>
                {fmt(t.routinesTab.showArchived, { n: archived.length })}
              </button>
              {showArchived && (
                <div className="mt-1.5 space-y-1.5">
                  {archived.map((routine) => <RoutineRow key={routine.id} routine={routine} attempts={byTargetId.get(routine.id) ?? EMPTY_ATTEMPTS} />)}
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          {activeSkills.length > 0 && (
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
              action={(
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
              <button type="button" className="kh-seg pressable w-full justify-center !rounded-2xl px-3 py-2 text-[0.8125rem] font-bold" data-on-tile="true"
                onClick={() => setShowArchivedSkills(!showArchivedSkills)} aria-expanded={showArchivedSkills}>
                {fmt(t.routinesTab.showArchived, { n: archivedSkills.length })}
              </button>
              {showArchivedSkills && (
                <div className="mt-1.5 space-y-1.5">
                  {archivedSkills.map((skill) => <SkillRow key={skill.id} skill={skill} attempts={byTargetId.get(skill.id) ?? EMPTY_ATTEMPTS} />)}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Tile>
  );
}

function HistoryDayRow({ day, attempts, resolveTargetName }: {
  day: string;
  attempts: UAttempt[];
  resolveTargetName: (a: UAttempt) => string;
}) {
  const { lang, code } = useApp();
  const [open, setOpen] = useState(false);

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; apparatus: Apparatus; items: UAttempt[] }>();
    for (const a of attempts) {
      const key = `${a.apparatus}:${a.kind}:${a.targetId ?? a.id}`;
      const existing = map.get(key);
      if (existing) existing.items.push(a);
      else map.set(key, { label: resolveTargetName(a), apparatus: a.apparatus, items: [a] });
    }
    return [...map.values()];
  }, [attempts, resolveTargetName]);

  return (
    <ExpandRow
      open={open}
      onToggle={() => setOpen(!open)}
      header={(
        <>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold">{formatDay(day, lang)}</span>
            <span className="block text-xs font-semibold text-muted tabular-nums">{attempts.length}</span>
          </span>
          <MarkStrip attempts={attempts} />
        </>
      )}
    >
      <div className="space-y-3 border-t border-line pt-2.5">
        {grouped.map((g, idx) => (
          <div key={idx} className="space-y-0.5">
            <div className="flex items-center gap-1.5 pb-1">
              <span className="kh-tag flex-none" data-tone={g.apparatus}>{code(g.apparatus)}</span>
              <span className="min-w-0 flex-1 break-words whitespace-normal text-sm font-bold leading-snug">{g.label}</span>
            </div>
            <div className="divide-y divide-line rounded-xl bg-inset px-2.5">
              {g.items.map((a, i) => (
                <AttemptLine key={a.id} attempt={a} index={i + 1} showLength={a.kind === 'routine'} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </ExpandRow>
  );
}

function RoutinesHistorySubview({ allAttempts }: { allAttempts: UAttempt[] }) {
  const { state, t, apparatusList, code, skillName, resolveSkill } = useApp();
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [kindFilter, setKindFilter] = useState<AttemptKind | 'ALL'>('ALL');
  const [apparatusFilter, setApparatusFilter] = useState<Apparatus | 'ALL'>('ALL');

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

  const hasFilters = Boolean(query.trim() || fromDate || toDate || kindFilter !== 'ALL' || apparatusFilter !== 'ALL');
  const reset = () => { setQuery(''); setFromDate(''); setToDate(''); setKindFilter('ALL'); setApparatusFilter('ALL'); };

  const days = useMemo(() => {
    const filtered = allAttempts.filter((a) => {
      if (kindFilter !== 'ALL' && a.kind !== kindFilter) return false;
      if (apparatusFilter !== 'ALL' && a.apparatus !== apparatusFilter) return false;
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
  }, [allAttempts, kindFilter, apparatusFilter, fromDate, toDate, query, resolveTargetName]);

  const filterKey = `${query}\u0000${fromDate}\u0000${toDate}\u0000${kindFilter}\u0000${apparatusFilter}`;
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
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              className="kh-input !pl-8 !pr-8"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.routinesTab.historySearch}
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
          {([
            { value: 'ALL', label: t.common.all },
            { value: 'routine', label: t.terms.routines },
            { value: 'vault', label: t.terms.vaults },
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

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className="kh-chip pressable"
            aria-pressed={apparatusFilter === 'ALL'}
            onClick={() => setApparatusFilter('ALL')}
          >
            {t.common.all}
          </button>
          {apparatusList.map((ap) => (
            <button
              key={ap}
              type="button"
              className="kh-chip pressable"
              data-tone={ap}
              aria-pressed={apparatusFilter === ap}
              onClick={() => setApparatusFilter(apparatusFilter === ap ? 'ALL' : ap)}
            >
              {code(ap)}
            </button>
          ))}
        </div>
      </div>

      {days.length ? (
        <div className="space-y-2">
          {visibleDays.map(([day, list]) => (
            <HistoryDayRow key={day} day={day} attempts={list} resolveTargetName={resolveTargetName} />
          ))}
          {hasMore && <div ref={sentinelRef} aria-hidden="true" />}
        </div>
      ) : (
        <EmptyHint>{allAttempts.length === 0 ? t.common.noHistory : t.routinesTab.historyEmpty}</EmptyHint>
      )}
    </div>
  );
}

/** Unified Routines & Skills tab: Routines & Skills | History switcher. */
export function RoutinesView() {
  const { state, t, apparatusList, openModal, allSkills } = useApp();
  const [subview, setSubview] = useState<'routines' | 'history'>('routines');
  const discipline = state.profile?.discipline ?? 'MAG';
  const { all: allAttempts, byApparatus, byTargetId } = getAttemptIndex(state);
  const workingIds = useMemo(() => {
    const ids = new Set<string>();
    for (const ls of state.learningSkills) ids.add(ls.skillId);
    for (const a of state.skillAttempts) ids.add(a.skillId);
    return ids;
  }, [state.learningSkills, state.skillAttempts]);

  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        <Segmented
          value={subview}
          onChange={setSubview}
          label={t.nav.routines}
          uniform
          options={[
            { value: 'routines', label: t.routinesTab.subRoutines },
            { value: 'history', label: t.routinesTab.subHistory },
          ]}
        />
      </div>

      {subview === 'routines' ? (
        <div className="anim-stagger space-y-2.5">
          {apparatusList.map((apparatus) => (
            <ApparatusWorkTile key={apparatus} apparatus={apparatus}
              routines={state.routines.filter((routine) => routine.apparatus === apparatus && routine.discipline === discipline)}
              skills={allSkills.filter((skill) => skill.apparatus === apparatus && skill.discipline === discipline && workingIds.has(skill.id))}
              apparatusAttempts={byApparatus.get(apparatus) ?? EMPTY_ATTEMPTS}
              byTargetId={byTargetId} />
          ))}
        </div>
      ) : (
        <RoutinesHistorySubview allAttempts={allAttempts} />
      )}

      <ActionDock tab="routines" label={t.nav.routines}
        actions={[
          { id: 'new-routine', tone: 'SR', label: t.routinesTab.newRoutineFor, icon: <Plus size={22} strokeWidth={2.8} />, onClick: () => openModal({ type: 'routine', dockId: 'new-routine' }) },
          { id: 'new-skill', tone: 'HB', label: t.skillsTab.addSkillTitle, icon: <Sparkles size={21} strokeWidth={2.2} />, onClick: () => openModal({ type: 'addSkill', dockId: 'new-skill' }) },
        ]} />
    </div>
  );
}
