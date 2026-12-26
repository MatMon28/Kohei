import { AlertTriangle, Check, ChevronDown, Plus, X } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { addAttempt, rememberLog } from '../../context/actions';
import type { Apparatus, PlannedBlock, PlannedRoutineTarget, PlannedSkillTarget } from '../../types';
import { groupAttempts, targetLabel, yesterdaySuggestions, type AttemptGroup, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { parseNoteLines } from '../../utils/coachScheduleSplit';
import { nowOn } from '../../utils/dates';
import { useTileExpanded } from '../../utils/expandedStore';
import { uid } from '../../utils/ids';
import { allocateApparatusSessionProgress, countMatchingRoutineAttempts, countMatchingSkillAttempts } from '../../utils/planning';
import { createPlanNameResolvers } from '../../utils/planResolvers';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { BodyPartIcon } from '../common/BodyPartIcon';
import { AttemptLine, MarkStrip } from '../common/AttemptParts';
import { Collapse } from '../common/Collapse';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { SwipeTabs } from '../common/SwipeTabs';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';

/** Shared 1-tap ✓ / ✗ quick-log verdict buttons for apparatus rows. */
function QuickVerdictButtons({ label, onQuick }: { label: string; onQuick: (nailed: boolean) => void }) {
  const { t } = useAppState();
  return (
    <>
      <button
        type="button"
        className="kh-verdict pressable"
        data-tone="OK"
        onClick={() => onQuick(true)}
        aria-label={`${t.training.quickNailed}: ${label}`}
        title={t.training.quickNailed}
      >
        <Check size={20} strokeWidth={3} />
      </button>
      <button
        type="button"
        className="kh-verdict pressable"
        data-tone="FAIL"
        onClick={() => onQuick(false)}
        aria-label={`${t.training.quickMissed}: ${label}`}
        title={t.training.quickMissed}
      >
        <X size={20} strokeWidth={3} />
      </button>
    </>
  );
}

/** Direct 1-tap logging for an AttemptGroup, inheriting the item's last-used environment. */
function useQuickLogGroupAttempt(group: AttemptGroup, apparatus: Apparatus, date: string) {
  const { state, mutate } = useAppState();
  const { triggerAutoRest } = useFocus();
  return (nailed: boolean) => {
    const id = uid();
    const loggedAt = nowOn(date);
    const environmentTag = state.settings.lastLogPreferences.byTarget[group.targetId]?.environmentTag
      ?? group.attempts[group.attempts.length - 1]?.environmentTag;
    mutate((s) => rememberLog(
      addAttempt(s, {
        id,
        kind: group.kind,
        apparatus,
        targetId: group.targetId,
        date,
        loggedAt,
        nailed,
        routineType: group.routineType,
        environmentTag,
      }),
      apparatus,
      group.kind === 'skill' ? 'SKILL' : 'ROUTINE',
      group.targetId,
    ));
    triggerAutoRest();
  };
}

/**
 * One grouped row: every attempt of the same routine + length, vault or skill logged that day.
 * Collapsed it hides timestamps and offers the 1-tap ✓ / ✗; expanded it lists each attempt (#1..#N).
 */
function GroupRow({ group, apparatus, date }: { group: AttemptGroup; apparatus: Apparatus; date: string }) {
  const { state, lang, t } = useAppState();
  const [open, setOpen] = useState(false);
  const name = targetLabel(state, group.kind, group.targetId, lang);
  const quick = useQuickLogGroupAttempt(group, apparatus, date);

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
      trailing={name ? <QuickVerdictButtons label={name} onQuick={quick} /> : undefined}>
      <div className="kh-divide border-t border-line">
        {group.attempts.map((a, index) => <AttemptLine key={a.id} attempt={a} index={index + 1} />)}
      </div>
    </ExpandRow>
  );
}

/** One suggested target from yesterday with 1-tap ✓ / ✗ quick-log buttons. */
function SuggestedRow({ group, apparatus, date }: { group: AttemptGroup; apparatus: Apparatus; date: string }) {
  const { state, lang, t, resolveSkill } = useAppState();
  const name = targetLabel(state, group.kind, group.targetId, lang);
  const skill = group.kind === 'skill' ? resolveSkill(group.targetId) : undefined;
  const quick = useQuickLogGroupAttempt(group, apparatus, date);
  if (!name) return null;

  return (
    <div className="kh-inner flex min-h-[3.5rem] items-center gap-2 pl-3 pr-2">
      {skill && <ShorthandSymbol skill={skill} size={32} />}
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{name}</span>
        {group.routineType && <span className="kh-tag flex-none" data-tone={apparatus}>{t.routineType[group.routineType]}</span>}
      </span>
      <QuickVerdictButtons label={name} onQuick={quick} />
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
  const { state, mutate, t, allSkills, skillName } = useAppState();
  const { openModal } = useAppUi();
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
      trailing={<QuickVerdictButtons label={target.label} onQuick={quick} />}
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
export const ApparatusDayTile = memo(function ApparatusDayTile({
  apparatus,
  attempts,
  date,
  plannedEntries,
  compact = false,
  spanFull = false,
  hasActivePlan = false,
  expandedOverride,
  onToggleOverride,
}: {
  apparatus: Apparatus;
  attempts: UAttempt[];
  date: string;
  plannedEntries?: PlannedApparatusSessionEntry[];
  compact?: boolean;
  spanFull?: boolean;
  hasActivePlan?: boolean;
  expandedOverride?: boolean;
  onToggleOverride?: (key: string) => void;
}) {
  const { state, t, code, apparatusName, resolveSkill, skillName } = useAppState();
  const { toggleExpanded, openModal, groupSessionView } = useAppUi();
  const activeInjuries = groupSessionView?.activeInjuries;
  const coachBlockMeta = groupSessionView?.coachBlockMeta;
  const apInjuries = useMemo(
    () => (activeInjuries ?? []).filter((inj) => inj.restrictedApparatus.includes(apparatus)),
    [activeInjuries, apparatus],
  );
  const plannedNoteGroups = useMemo(() => {
    if (!plannedEntries?.length) return [];
    const out: Array<{ key: string; timeLabel?: string; lines: string[] }> = [];
    for (const entry of plannedEntries) {
      const meta = coachBlockMeta?.[entry.block.id];
      const coachLines = parseNoteLines(meta?.notes);
      const personalLines = (entry.block.notes ?? []).map((line) => line.trim()).filter((line) => line.length > 0);
      const seen = new Set<string>();
      const lines: string[] = [];
      for (const line of [...coachLines, ...personalLines]) {
        const norm = line.toLowerCase();
        if (seen.has(norm)) continue;
        seen.add(norm);
        lines.push(line);
      }
      if (lines.length === 0) continue;
      out.push({
        key: `${entry.sessionId}:${entry.block.id}`,
        timeLabel: meta?.startTime && meta?.endTime ? `${meta.startTime}–${meta.endTime}` : undefined,
        lines,
      });
    }
    return out;
  }, [coachBlockMeta, plannedEntries]);
  const isVT = apparatus === 'VT';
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
  const handleToggle = useCallback(() => {
    if (onToggleOverride) onToggleOverride(key);
    else toggleExpanded(key);
  }, [onToggleOverride, toggleExpanded, key]);

  const { resolveRoutineName, resolveSkillName } = useMemo(
    () => createPlanNameResolvers(state.routines, resolveSkill, skillName),
    [state.routines, resolveSkill, skillName],
  );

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

  const isEmpty = attempts.length === 0;
  const loggedParts: string[] = [];
  if (routineAttempts.length > 0) loggedParts.push(`${t.short.R} ${count(routineAttempts)}`);
  if (skillAttempts.length > 0) loggedParts.push(`${t.short.S} ${count(skillAttempts)}`);

  return (
    <Tile
      id={`apparatus-tile-${apparatus}`}
      tone={apparatus}
      icon={<ApparatusIcon apparatus={apparatus} />}
      code={apparatusName(apparatus)}
      label={apparatusName(apparatus)}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      expanded={expandedOverride ?? tileExpanded}
      onToggle={handleToggle}
      onAdd={() => openModal({ type: 'log', apparatus, date })}
      addLabel={fmt(t.training.logFor, { name: `${code(apparatus)} · ${apparatusName(apparatus)}` })}
      compactSummary={isEmpty ? t.training.noAttemptsTodayShort : (
        <>
          {loggedParts.join(' · ')}
          {entries.length > 1 ? ` · ${entries.length}` : ''}
        </>
      )}
      summary={(
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          {isEmpty ? (
            <span>{t.training.noAttemptsToday}</span>
          ) : (
            <>
              {routineAttempts.length > 0 && (
                <span><span className="font-bold">{t.short.R}</span> {count(routineAttempts)}</span>
              )}
              {routineAttempts.length > 0 && skillAttempts.length > 0 && (
                <span className="opacity-55">·</span>
              )}
              {skillAttempts.length > 0 && (
                <span><span className="font-bold">{t.short.S}</span> {count(skillAttempts)}</span>
              )}
            </>
          )}
          {entries.length > 1 ? (
            <span className="opacity-75">· {sessionNamesSummary}</span>
          ) : hasPlannedTargets ? (
            <span className="opacity-75">· {t.plan.plannedTag}</span>
          ) : null}
          {!attempts.length && !entries.length && suggestedTotal > 0 && (
            <span className="opacity-75">· {fmt(t.training.suggested, { n: suggestedTotal })}</span>
          )}
          {apInjuries.length > 0 && (
            <span className="kh-tag inline-flex items-center gap-1 !py-0.5 text-[11px]" data-tone="FAIL">
              <AlertTriangle size={11} />
              <span data-tone-ink className="truncate font-bold">
                {apInjuries[0].title.trim() || (apInjuries[0].bodyParts ?? []).map((p) => t.areas[p as keyof typeof t.areas] ?? p).join(', ')}
              </span>
            </span>
          )}
        </span>
      )}>
      {apInjuries.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5" role="note" aria-label={t.coach.groupMode.injuryReminderLabel}>
          {apInjuries.map((inj) => {
            const label =
              inj.title.trim() ||
              (inj.bodyParts ?? []).map((p) => t.areas[p as keyof typeof t.areas] ?? p).join(', ');
            const firstPart = inj.bodyParts?.[0];
            return (
              <span key={inj.id} className="kh-tag inline-flex items-center gap-1 text-xs" data-tone="FAIL">
                {firstPart ? <BodyPartIcon area={firstPart} size={12} /> : <AlertTriangle size={12} />}
                <span data-tone-ink className="font-bold">{label}</span>
              </span>
            );
          })}
        </div>
      )}
      {plannedNoteGroups.length > 0 && (
        <div className="kh-inner mb-2 space-y-2 p-2.5">
          {plannedNoteGroups.map((group) => (
            <div key={group.key} className="space-y-1.5">
              {group.timeLabel && (
                <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] tabular-nums text-muted">
                  {group.timeLabel}
                </div>
              )}
              <ul className="space-y-1.5">
                {group.lines.map((line, lineIdx) => (
                  <li
                    key={lineIdx}
                    className="flex items-baseline gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-xs font-semibold leading-snug text-ink"
                  >
                    <span className="flex-none font-extrabold text-muted tabular-nums">{lineIdx + 1}.</span>
                    <span className="min-w-0 flex-1 break-words whitespace-normal">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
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
                      className={cn('text-muted/60 transition-transform duration-200', showYesterday && 'rotate-180')}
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
});
