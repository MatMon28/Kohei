import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { addAttempt, rememberLog } from '../../context/actions';
import { APPARATUS, getContextualApparatusAlias } from '../../data/apparatus';
import type { Apparatus, PlannedBlock, PlannedRoutineTarget, PlannedSkillTarget } from '../../types';
import { groupAttempts, targetLabel, yesterdaySuggestions, type AttemptGroup, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { nowOn } from '../../utils/dates';
import { useTileExpanded } from '../../utils/expandedStore';
import { uid } from '../../utils/ids';
import { allocateApparatusSessionProgress, countMatchingRoutineAttempts, countMatchingSkillAttempts } from '../../utils/planning';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { AttemptLine, MarkStrip } from '../common/AttemptParts';
import { Collapse } from '../common/Collapse';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SwipeTabs } from '../common/SwipeTabs';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';

/**
 * One grouped row: every attempt of the same routine + length, vault or skill logged that day.
 * Collapsed it hides timestamps and offers the 1-tap ✓ / ✗; expanded it lists each attempt (#1..#N).
 */
function GroupRow({ group, apparatus, date }: { group: AttemptGroup; apparatus: Apparatus; date: string }) {
  const { state, mutate, lang, t } = useApp();
  const { triggerAutoRest } = useFocus();
  const [open, setOpen] = useState(false);
  const name = targetLabel(state, group.kind, group.targetId, lang);

  // Direct 1-tap logging: saves now, inherits the item's last-used environment (never the score or landing).
  const quick = (nailed: boolean) => {
    const id = uid();
    const loggedAt = nowOn(date);
    const environmentTag = state.settings.lastLogPreferences.byTarget[group.targetId]?.environmentTag
      ?? group.attempts[group.attempts.length - 1]?.environmentTag;
    mutate((s) => rememberLog(
      addAttempt(s, { id, kind: group.kind, apparatus, targetId: group.targetId, date, loggedAt, nailed, routineType: group.routineType, environmentTag }),
      apparatus, group.kind === 'skill' ? 'SKILL' : 'ROUTINE', group.targetId,
    ));
    triggerAutoRest();
  };

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)}
      header={(
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{name ?? t.common.deletedItem}</span>
            {group.routineType && <span className="kh-tag flex-none" data-tone={apparatus}>{t.routineType[group.routineType]}</span>}
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="text-[0.8125rem] font-extrabold tabular-nums">{group.nailed}/{group.attempts.length}</span>
            <MarkStrip attempts={group.attempts} max={8} />
          </span>
        </span>
      )}
      trailing={name ? (
        <>
          <button type="button" className="kh-verdict pressable" data-tone="OK" onClick={() => quick(true)} aria-label={`${t.training.quickNailed}: ${name}`} title={t.training.quickNailed}>
            <Check size={20} strokeWidth={3} />
          </button>
          <button type="button" className="kh-verdict pressable" data-tone="FAIL" onClick={() => quick(false)} aria-label={`${t.training.quickMissed}: ${name}`} title={t.training.quickMissed}>
            <X size={20} strokeWidth={3} />
          </button>
        </>
      ) : undefined}>
      <div className="kh-divide border-t border-line">
        {group.attempts.map((a, index) => <AttemptLine key={a.id} attempt={a} index={index + 1} />)}
      </div>
    </ExpandRow>
  );
}

/** One suggested target from yesterday with 1-tap ✓ / ✗ quick-log buttons. */
function SuggestedRow({ group, apparatus, date }: { group: AttemptGroup; apparatus: Apparatus; date: string }) {
  const { state, mutate, lang, t, resolveSkill } = useApp();
  const { triggerAutoRest } = useFocus();
  const name = targetLabel(state, group.kind, group.targetId, lang);
  const skill = group.kind === 'skill' ? resolveSkill(group.targetId) : undefined;
  if (!name) return null;

  const quick = (nailed: boolean) => {
    const id = uid();
    const loggedAt = nowOn(date);
    const environmentTag = state.settings.lastLogPreferences.byTarget[group.targetId]?.environmentTag
      ?? group.attempts[group.attempts.length - 1]?.environmentTag;
    mutate((s) => rememberLog(
      addAttempt(s, { id, kind: group.kind, apparatus, targetId: group.targetId, date, loggedAt, nailed, routineType: group.routineType, environmentTag }),
      apparatus, group.kind === 'skill' ? 'SKILL' : 'ROUTINE', group.targetId,
    ));
    triggerAutoRest();
  };

  return (
    <div className="kh-inner flex min-h-[3.5rem] items-center gap-2 pl-3 pr-2">
      {skill && <ShorthandSymbol skill={skill} size={32} />}
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{name}</span>
        {group.routineType && <span className="kh-tag flex-none" data-tone={apparatus}>{t.routineType[group.routineType]}</span>}
      </span>
      <button type="button" className="kh-verdict pressable" data-tone="OK" onClick={() => quick(true)} aria-label={`${t.training.quickNailed}: ${name}`} title={t.training.quickNailed}>
        <Check size={20} strokeWidth={3} />
      </button>
      <button type="button" className="kh-verdict pressable" data-tone="FAIL" onClick={() => quick(false)} aria-label={`${t.training.quickMissed}: ${name}`} title={t.training.quickMissed}>
        <X size={20} strokeWidth={3} />
      </button>
    </div>
  );
}

/** Planned target row inside an ApparatusDayTile with live done/target badge and 1-tap ✓ / ✗ quick-log. */
function PlannedTargetRow({
  kind,
  apparatus,
  date,
  attempts,
  routineTarget,
  skillTarget,
  doneOverride,
  resolveRoutineName,
  resolveSkillName,
}: {
  kind: 'ROUTINE' | 'SKILL';
  apparatus: Apparatus;
  date: string;
  attempts: UAttempt[];
  routineTarget?: PlannedRoutineTarget;
  skillTarget?: PlannedSkillTarget;
  doneOverride?: number;
  resolveRoutineName: (id: string) => string | undefined;
  resolveSkillName: (id: string) => string[] | undefined;
}) {
  const { state, mutate, t, openModal, allSkills, skillName } = useApp();
  const { triggerAutoRest } = useFocus();
  const isVT = apparatus === 'VT';
  const dateSet = useMemo(() => new Set([date]), [date]);

  const target = kind === 'ROUTINE' ? routineTarget! : skillTarget!;
  const done = doneOverride ?? (kind === 'ROUTINE'
    ? countMatchingRoutineAttempts(attempts, routineTarget!, apparatus, dateSet, resolveRoutineName)
    : countMatchingSkillAttempts(attempts, skillTarget!, apparatus, dateSet, resolveSkillName));

  const [open, setOpen] = useState(false);

  // Resolve target id: explicit id, or case-insensitive match to an existing routine/skill.
  const resolvedId = useMemo(() => {
    if (kind === 'ROUTINE') {
      if (routineTarget?.routineId) return routineTarget.routineId;
      const needle = target.label.trim().toLowerCase();
      return state.routines.find((r) => r.apparatus === apparatus && !r.isArchived && r.name.trim().toLowerCase() === needle)?.id;
    }
    if (skillTarget?.skillId) return skillTarget.skillId;
    const needle = target.label.trim().toLowerCase();
    const discipline = state.profile?.discipline ?? 'MAG';
    return allSkills.find((sk) =>
      sk.apparatus === apparatus &&
      sk.discipline === discipline &&
      (skillName(sk).trim().toLowerCase() === needle || sk.nameEn.trim().toLowerCase() === needle || (sk.nameIt?.trim().toLowerCase() === needle)))?.id;
  }, [kind, routineTarget, skillTarget, target.label, state.routines, state.profile?.discipline, apparatus, allSkills, skillName]);

  const matchedAttempts = useMemo(() => {
    const needle = target.label.trim().toLowerCase();
    return attempts.filter((a) => {
      if (a.date !== date || a.apparatus !== apparatus) return false;
      if (kind === 'ROUTINE') {
        if (a.kind === 'skill') return false;
        if (!isVT && routineTarget?.length && a.routineType !== routineTarget.length) return false;
        if (routineTarget?.routineId) return a.targetId === routineTarget.routineId;
        if (resolvedId && a.targetId === resolvedId) return true;
        return resolveRoutineName(a.targetId)?.trim().toLowerCase() === needle;
      }
      if (a.kind !== 'skill') return false;
      if (skillTarget?.environmentTag && a.environmentTag !== skillTarget.environmentTag) return false;
      if (skillTarget?.skillId) return a.targetId === skillTarget.skillId;
      if (resolvedId && a.targetId === resolvedId) return true;
      return (resolveSkillName(a.targetId) ?? []).some((n) => n.trim().toLowerCase() === needle);
    });
  }, [attempts, date, apparatus, kind, isVT, routineTarget, skillTarget, resolvedId, target.label, resolveRoutineName, resolveSkillName]);

  const quick = (nailed: boolean) => {
    if (!resolvedId) {
      openModal({ type: 'log', apparatus, date });
      return;
    }
    const id = uid();
    const loggedAt = nowOn(date);
    const attemptKind = kind === 'SKILL' ? 'skill' : isVT ? 'vault' : 'routine';
    const env = skillTarget?.environmentTag ?? state.settings.lastLogPreferences.byTarget[resolvedId]?.environmentTag;
    mutate((s) => rememberLog(
      addAttempt(s, {
        id,
        kind: attemptKind,
        apparatus,
        targetId: resolvedId,
        date,
        loggedAt,
        nailed,
        routineType: kind === 'ROUTINE' && !isVT ? (routineTarget?.length ?? 'FULL') : undefined,
        environmentTag: env,
      }),
      apparatus,
      kind,
      resolvedId,
    ));
    triggerAutoRest();
  };

  const met = done >= target.target;

  return (
    <ExpandRow
      open={open}
      onToggle={() => setOpen(!open)}
      header={(
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{target.label}</span>
            {kind === 'ROUTINE' && !isVT && routineTarget?.length && (
              <span className="kh-tag flex-none" data-tone={apparatus}>{t.routineType[routineTarget.length]}</span>
            )}
            {kind === 'SKILL' && skillTarget?.environmentTag && (
              <span className="kh-tag flex-none">{t.env[skillTarget.environmentTag]}</span>
            )}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="kh-tag tabular-nums font-extrabold" data-tone={met ? 'OK' : undefined}>
              {done}/{target.target}
            </span>
            <span className="text-[11px] font-semibold text-muted">
              {target.countMode === 'NAILED' ? t.plan.nailedMode : t.plan.attemptsMode}
            </span>
            {matchedAttempts.length > 0 && <MarkStrip attempts={matchedAttempts} max={8} />}
          </span>
        </span>
      )}
      trailing={(
        <>
          <button type="button" className="kh-verdict pressable" data-tone="OK" onClick={() => quick(true)} aria-label={`${t.training.quickNailed}: ${target.label}`} title={t.training.quickNailed}>
            <Check size={20} strokeWidth={3} />
          </button>
          <button type="button" className="kh-verdict pressable" data-tone="FAIL" onClick={() => quick(false)} aria-label={`${t.training.quickMissed}: ${target.label}`} title={t.training.quickMissed}>
            <X size={20} strokeWidth={3} />
          </button>
        </>
      )}
    >
      {matchedAttempts.length > 0 && (
        <div className="kh-divide border-t border-line">
          {matchedAttempts.map((a, index) => <AttemptLine key={a.id} attempt={a} index={index + 1} />)}
        </div>
      )}
    </ExpandRow>
  );
}

export interface PlannedApparatusSessionEntry {
  sessionId: string;
  sessionName: string;
  block: Extract<PlannedBlock, { kind: 'APPARATUS' }>;
}

/** Full-width apparatus row of the diary: full event name and compact nailed / total counts, no scores, no progress bars. */
export function ApparatusDayTile({
  apparatus,
  attempts,
  date,
  plannedEntries,
  compact = false,
  hasActivePlan = false,
  expandedOverride,
  onToggleOverride,
}: {
  apparatus: Apparatus;
  attempts: UAttempt[];
  date: string;
  plannedEntries?: PlannedApparatusSessionEntry[];
  compact?: boolean;
  hasActivePlan?: boolean;
  expandedOverride?: boolean;
  onToggleOverride?: () => void;
}) {
  const { state, t, lang, code, apparatusName, toggleExpanded, openModal, resolveSkill, skillName } = useApp();
  const isVT = apparatus === 'VT';
  const alias = getContextualApparatusAlias(apparatus, state.profile, lang);
  const officialName = APPARATUS[apparatus].name[lang];
  const entries = useMemo(() => plannedEntries ?? [], [plannedEntries]);
  const hasPlannedRoutines = entries.some((e) => e.block.routines.length > 0);
  const hasPlannedSkills = entries.some((e) => e.block.skills.length > 0);
  const hasPlannedTargets = hasPlannedRoutines || hasPlannedSkills;

  const routineAttempts = useMemo(() => attempts.filter((a) => a.kind !== 'skill'), [attempts]);
  const skillAttempts = useMemo(() => attempts.filter((a) => a.kind === 'skill'), [attempts]);
  const suggestions = useMemo(() => yesterdaySuggestions(state, apparatus, date), [state, apparatus, date]);
  const suggestedTotal = suggestions.routines.length + suggestions.skills.length;
  const preferredView = (): 'ROUTINE' | 'SKILL' => {
    if (routineAttempts.length && !skillAttempts.length) return 'ROUTINE';
    if (skillAttempts.length && !routineAttempts.length) return 'SKILL';
    if (entries.length > 0 && !attempts.length && hasPlannedSkills && !hasPlannedRoutines) return 'SKILL';
    if (!attempts.length && suggestions.skills.length && !suggestions.routines.length) return 'SKILL';
    return state.settings.lastLogPreferences.byApparatus[apparatus]?.kind ?? 'ROUTINE';
  };
  const [view, setView] = useState<'ROUTINE' | 'SKILL'>(preferredView);
  const [seenDate, setSeenDate] = useState(date);
  if (seenDate !== date) {
    setSeenDate(date);
    setView(preferredView());
  }
  const yesterdayResetKey = `${date}:${Boolean(hasActivePlan)}`;
  const [seenYesterdayKey, setSeenYesterdayKey] = useState(yesterdayResetKey);
  const [showYesterday, setShowYesterday] = useState(() => !hasActivePlan);
  if (seenYesterdayKey !== yesterdayResetKey) {
    setSeenYesterdayKey(yesterdayResetKey);
    setShowYesterday(!hasActivePlan);
  }
  const routineGroups = useMemo(() => groupAttempts(routineAttempts), [routineAttempts]);
  const skillGroups = useMemo(() => groupAttempts(skillAttempts), [skillAttempts]);
  const count = (list: UAttempt[]) => `${list.filter((a) => a.nailed).length}/${list.length}`;
  const key = `training:${apparatus}`;
  const tileExpanded = useTileExpanded(key);

  const routineNames = useMemo(() => new Map(state.routines.map((r) => [r.id, r.name])), [state.routines]);
  const resolveRoutineName = useCallback((id: string) => routineNames.get(id), [routineNames]);
  const resolveSkillName = useCallback((id: string) => {
    const sk = resolveSkill(id);
    if (!sk) return undefined;
    return [skillName(sk), sk.nameEn, sk.nameIt].filter((v): v is string => Boolean(v));
  }, [resolveSkill, skillName]);

  const sessionProgress = useMemo(
    () => allocateApparatusSessionProgress(entries, attempts, apparatus, date, resolveRoutineName, resolveSkillName),
    [entries, attempts, apparatus, date, resolveRoutineName, resolveSkillName],
  );

  const visibleRoutineEntries = useMemo(() => entries.filter((e) => e.block.routines.length > 0), [entries]);
  const visibleSkillEntries = useMemo(() => entries.filter((e) => e.block.skills.length > 0), [entries]);
  const extraRoutineGroups = useMemo(() => {
    if (!visibleRoutineEntries.length) return routineGroups;
    return routineGroups.filter((g) => !visibleRoutineEntries.some((entry) =>
      entry.block.routines.some((rt) => {
        if (!isVT && rt.length && rt.length !== g.routineType) return false;
        if (rt.routineId) return rt.routineId === g.targetId;
        return resolveRoutineName(g.targetId)?.trim().toLowerCase() === rt.label.trim().toLowerCase();
      }),
    ));
  }, [routineGroups, visibleRoutineEntries, isVT, resolveRoutineName]);
  const extraSkillGroups = useMemo(() => {
    if (!visibleSkillEntries.length) return skillGroups;
    return skillGroups.filter((g) => !visibleSkillEntries.some((entry) =>
      entry.block.skills.some((st) => {
        if (st.environmentTag && !g.attempts.every((a) => a.environmentTag === st.environmentTag)) return false;
        if (st.skillId) return st.skillId === g.targetId;
        const needle = st.label.trim().toLowerCase();
        return (resolveSkillName(g.targetId) ?? []).some((n) => n.trim().toLowerCase() === needle);
      }),
    ));
  }, [skillGroups, visibleSkillEntries, resolveSkillName]);
  const sessionNamesSummary = entries.map((e) => e.sessionName).join(' · ');

  return (
    <Tile
      id={`apparatus-tile-${apparatus}`}
      tone={apparatus}
      icon={<ApparatusIcon apparatus={apparatus} />}
      code={alias ? officialName : apparatusName(apparatus)}
      label={apparatusName(apparatus)}
      compact={compact}
      expanded={expandedOverride ?? tileExpanded}
      onToggle={onToggleOverride ?? (() => toggleExpanded(key))}
      onAdd={() => openModal({ type: 'log', apparatus, date })}
      addLabel={fmt(t.training.logFor, { name: `${code(apparatus)} · ${apparatusName(apparatus)}` })}
      compactSummary={(
        <span className="flex items-center gap-1 truncate">
          {alias && <span className="opacity-80">{alias.badge} ·</span>}
          <span className={routineAttempts.length ? undefined : 'opacity-65'}>{t.short.R} {count(routineAttempts)}</span>
          <span className="opacity-55">·</span>
          <span className={skillAttempts.length ? undefined : 'opacity-65'}>{t.short.S} {count(skillAttempts)}</span>
          {entries.length > 1 && <span className="opacity-65">· {entries.length}</span>}
        </span>
      )}
      summary={(
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          {alias && (
            <span className="kh-tag !h-5 !px-1.5 !text-[10px] font-extrabold">{alias.name}</span>
          )}
          <span className={routineAttempts.length ? undefined : 'opacity-55'}><span className="font-extrabold">{t.short.R}</span> {count(routineAttempts)}</span>
          <span className={skillAttempts.length ? undefined : 'opacity-55'}><span className="font-extrabold">{t.short.S}</span> {count(skillAttempts)}</span>
          {entries.length > 1 ? (
            <span className="opacity-75">· {sessionNamesSummary}</span>
          ) : hasPlannedTargets ? (
            <span className="opacity-75">· {t.plan.plannedTag}</span>
          ) : null}
          {!attempts.length && !entries.length && suggestedTotal > 0 && (
            <span className="opacity-65">· {fmt(t.training.suggested, { n: suggestedTotal })}</span>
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
          { value: 'ROUTINE', label: `${isVT ? t.terms.vaults : t.terms.routines} · ${count(routineAttempts)}` },
          { value: 'SKILL', label: `${t.terms.skills} · ${count(skillAttempts)}` },
        ]}
        renderPane={(tab) => {
          const paneEntries = tab === 'SKILL' ? visibleSkillEntries : visibleRoutineEntries;
          const paneExtraGroups = tab === 'SKILL' ? extraSkillGroups : extraRoutineGroups;
          const paneSuggested = tab === 'SKILL' ? suggestions.skills : suggestions.routines;
          return (
            <div>
              {paneEntries.length > 0 && (
                <div className="mb-3">
                  <div className="kh-label">{t.training.plannedToday}</div>
                  <div className="space-y-2.5">
                    {paneEntries.map((entry) => (
                      <div key={`${entry.sessionId}:${entry.block.id}`} className="space-y-1.5">
                        {entries.length > 1 && (
                          <div className="px-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em] opacity-75">
                            {entry.sessionName}
                          </div>
                        )}
                        {tab === 'ROUTINE'
                          ? entry.block.routines.map((rt) => (
                            <PlannedTargetRow
                              key={rt.id}
                              kind="ROUTINE"
                              apparatus={apparatus}
                              date={date}
                              attempts={attempts}
                              routineTarget={rt}
                              doneOverride={sessionProgress.routines.get(`${entry.sessionId}:${entry.block.id}:${rt.id}`)}
                              resolveRoutineName={resolveRoutineName}
                              resolveSkillName={resolveSkillName}
                            />
                          ))
                          : entry.block.skills.map((st) => (
                            <PlannedTargetRow
                              key={st.id}
                              kind="SKILL"
                              apparatus={apparatus}
                              date={date}
                              attempts={attempts}
                              skillTarget={st}
                              doneOverride={sessionProgress.skills.get(`${entry.sessionId}:${entry.block.id}:${st.id}`)}
                              resolveRoutineName={resolveRoutineName}
                              resolveSkillName={resolveSkillName}
                            />
                          ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {paneExtraGroups.length > 0 && (
                <div>
                  {paneEntries.length > 0 && <div className="kh-label">{t.training.extraToday}</div>}
                  <div className="space-y-1.5">
                    {paneExtraGroups.map((group) => <GroupRow key={group.key} group={group} apparatus={apparatus} date={date} />)}
                  </div>
                </div>
              )}
              {paneSuggested.length > 0 && (
                <div className={paneExtraGroups.length || paneEntries.length ? 'mt-3' : undefined}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 py-1 text-left"
                    onClick={() => setShowYesterday((v) => !v)}
                    aria-expanded={showYesterday}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="kh-label !mb-0">{t.training.fromYesterday}</span>
                      <span className="kh-tag text-[0.6875rem]">{paneSuggested.length}</span>
                    </span>
                    <ChevronDown
                      size={14}
                      className={cn('text-muted/60 transition-transform duration-150', !showYesterday && '-rotate-90')}
                    />
                  </button>
                  <Collapse open={showYesterday}>
                    <div className="mt-1 space-y-1.5">
                      {paneSuggested.map((group) => <SuggestedRow key={group.key} group={group} apparatus={apparatus} date={date} />)}
                    </div>
                  </Collapse>
                </div>
              )}
              {!paneExtraGroups.length && !paneSuggested.length && !paneEntries.length && (
                <EmptyHint
                  action={(
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      onClick={() => openModal({ type: 'log', apparatus, date })}
                    >
                      <Plus size={14} strokeWidth={2.8} /> {fmt(t.training.logFor, { name: code(apparatus) })}
                    </button>
                  )}
                >
                  {tab === 'SKILL' ? t.training.emptySkills : isVT ? t.training.emptyVaults : t.training.emptyRoutines}
                </EmptyHint>
              )}
            </div>
          );
        }}
      />
    </Tile>
  );
}
