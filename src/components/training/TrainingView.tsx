import {
  ArrowRight, Check, ChevronDown, Columns2, Eye, EyeOff, LayoutList, ListTree, Maximize2, Moon, NotebookPen, Pencil, Plus, Timer, X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { addAttempt, rememberLog, upsert, upsertDayPlan } from '../../context/actions';
import { isWeekdayDefaultRest } from '../../context/appStorage';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type {
  Apparatus, DayPlan, DockButton, PlannedBlock, PlannedRoutineTarget, PlannedSkillTarget, PrepCategory, PrepLog, TrainingTileLayout,
} from '../../types';
import { getAttemptIndex, groupAttempts, targetLabel, yesterdaySuggestions, type AttemptGroup, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatMinutes, nowOn } from '../../utils/dates';
import { uid } from '../../utils/ids';
import {
  aggregateWeekPlan, allocateApparatusSessionProgress, countMatchingRoutineAttempts, countMatchingSkillAttempts, orderPlannedTrainingTiles, summarizeDayPlan, weekDaysOf, weekStartOf,
} from '../../utils/planning';
import { scrollToTileTop } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { AttemptLine, MarkStrip } from '../common/AttemptParts';
import { Collapse } from '../common/Collapse';
import { Segmented } from '../common/Controls';
import { PlanTabIcon } from '../common/Header';
import { PrepIcon } from '../common/PrepIcon';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';
import { PrepLogCard } from '../prep/PrepLogCard';
import { PrepFullscreenSheet } from '../prep/PrepFullscreenSheet';
import { PrepSetRunner } from '../prep/PrepSetRunner';
import type { PrepRunnerItem } from '../../utils/prep';
import { DailyLogEditor } from './DailyLogEditor';
import { DayNavigator } from './DayNavigator';
import { BackupReminderBanner } from '../modals/BackupReminderBanner';

const EMPTY_ATTEMPTS: UAttempt[] = [];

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
    <div className="kh-inner flex min-h-[3.5rem] items-center gap-2 pl-3 pr-2">
      <div className="min-w-0 flex-1 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{target.label}</span>
          {kind === 'ROUTINE' && !isVT && routineTarget?.length && (
            <span className="kh-tag flex-none" data-tone={apparatus}>{t.routineType[routineTarget.length]}</span>
          )}
          {kind === 'SKILL' && skillTarget?.environmentTag && (
            <span className="kh-tag flex-none">{t.env[skillTarget.environmentTag]}</span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span className="kh-tag tabular-nums font-extrabold" data-tone={met ? 'OK' : undefined}>
            {done}/{target.target}
          </span>
          <span className="text-[11px] font-semibold text-muted">
            {target.countMode === 'NAILED' ? t.plan.nailedMode : t.plan.attemptsMode}
          </span>
        </div>
      </div>
      <button type="button" className="kh-verdict pressable" data-tone="OK" onClick={() => quick(true)} aria-label={`${t.training.quickNailed}: ${target.label}`} title={t.training.quickNailed}>
        <Check size={20} strokeWidth={3} />
      </button>
      <button type="button" className="kh-verdict pressable" data-tone="FAIL" onClick={() => quick(false)} aria-label={`${t.training.quickMissed}: ${target.label}`} title={t.training.quickMissed}>
        <X size={20} strokeWidth={3} />
      </button>
    </div>
  );
}

interface PlannedApparatusSessionEntry {
  sessionId: string;
  sessionName: string;
  block: Extract<PlannedBlock, { kind: 'APPARATUS' }>;
}

/** Full-width apparatus row of the diary: full event name and compact nailed / total counts, no scores, no progress bars. */
function ApparatusDayTile({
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
  const { state, t, code, apparatusName, isExpanded, toggleExpanded, openModal, resolveSkill, skillName } = useApp();
  const isVT = apparatus === 'VT';
  const entries = useMemo(() => plannedEntries ?? [], [plannedEntries]);
  const hasPlannedRoutines = entries.some((e) => e.block.routines.length > 0);
  const hasPlannedSkills = entries.some((e) => e.block.skills.length > 0);
  const hasPlannedTargets = hasPlannedRoutines || hasPlannedSkills;

  const routineAttempts = attempts.filter((a) => a.kind !== 'skill');
  const skillAttempts = attempts.filter((a) => a.kind === 'skill');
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
  const groups = groupAttempts(view === 'SKILL' ? skillAttempts : routineAttempts);
  const suggestedGroups = view === 'SKILL' ? suggestions.skills : suggestions.routines;
  const count = (list: UAttempt[]) => `${list.filter((a) => a.nailed).length}/${list.length}`;
  const key = `training:${apparatus}`;

  const routineNames = useMemo(() => new Map(state.routines.map((r) => [r.id, r.name])), [state.routines]);
  const resolveRoutineName = (id: string) => routineNames.get(id);
  const resolveSkillName = (id: string) => {
    const sk = resolveSkill(id);
    if (!sk) return undefined;
    return [skillName(sk), sk.nameEn, sk.nameIt].filter((v): v is string => Boolean(v));
  };

  const sessionProgress = useMemo(
    () => allocateApparatusSessionProgress(entries, attempts, apparatus, date, resolveRoutineName, resolveSkillName),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, attempts, apparatus, date, routineNames],
  );

  const visibleEntries = entries.filter((e) => (view === 'SKILL' ? e.block.skills.length > 0 : e.block.routines.length > 0));
  const sessionNamesSummary = entries.map((e) => e.sessionName).join(' · ');

  return (
    <Tile
      id={`apparatus-tile-${apparatus}`}
      tone={apparatus}
      icon={<ApparatusIcon apparatus={apparatus} />}
      code={apparatusName(apparatus)}
      label={apparatusName(apparatus)}
      compact={compact}
      expanded={expandedOverride ?? isExpanded(key)}
      onToggle={onToggleOverride ?? (() => toggleExpanded(key))}
      onAdd={() => openModal({ type: 'log', apparatus, date })}
      addLabel={fmt(t.training.logFor, { name: `${code(apparatus)} · ${apparatusName(apparatus)}` })}
      compactSummary={(
        <span className="flex items-center gap-1 truncate">
          <span className={routineAttempts.length ? undefined : 'opacity-65'}>{t.short.R} {count(routineAttempts)}</span>
          <span className="opacity-55">·</span>
          <span className={skillAttempts.length ? undefined : 'opacity-65'}>{t.short.S} {count(skillAttempts)}</span>
          {entries.length > 1 && <span className="opacity-65">· {entries.length}</span>}
        </span>
      )}
      summary={(
        <span className="flex flex-wrap gap-x-3 gap-y-0.5">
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
      <Segmented value={view} onChange={setView} onTile label={`${t.terms.routines} / ${t.terms.skills}`} className="mb-2"
        options={[
          { value: 'ROUTINE', label: `${isVT ? t.terms.vaults : t.terms.routines} · ${count(routineAttempts)}` },
          { value: 'SKILL', label: `${t.terms.skills} · ${count(skillAttempts)}` },
        ]} />
      {visibleEntries.length > 0 && (
        <div className="mb-3">
          <div className="kh-label">{t.training.plannedToday}</div>
          <div className="space-y-2.5">
            {visibleEntries.map((entry) => (
              <div key={`${entry.sessionId}:${entry.block.id}`} className="space-y-1.5">
                {entries.length > 1 && (
                  <div className="px-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em] opacity-75">
                    {entry.sessionName}
                  </div>
                )}
                {view === 'ROUTINE'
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
      {groups.length > 0 && (
        <div className="space-y-1.5">
          {groups.map((group) => <GroupRow key={group.key} group={group} apparatus={apparatus} date={date} />)}
        </div>
      )}
      {suggestedGroups.length > 0 && (
        <div className={groups.length || visibleEntries.length ? 'mt-3' : undefined}>
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 py-1 text-left"
            onClick={() => setShowYesterday((v) => !v)}
            aria-expanded={showYesterday}
          >
            <span className="flex items-center gap-1.5">
              <span className="kh-label !mb-0">{t.training.fromYesterday}</span>
              <span className="kh-tag text-[0.6875rem]">{suggestedGroups.length}</span>
            </span>
            <ChevronDown
              size={14}
              className={cn('text-muted transition-transform duration-150', !showYesterday && '-rotate-90')}
            />
          </button>
          <Collapse open={showYesterday}>
            <div className="mt-1 space-y-1.5">
              {suggestedGroups.map((group) => <SuggestedRow key={group.key} group={group} apparatus={apparatus} date={date} />)}
            </div>
          </Collapse>
        </div>
      )}
      {!groups.length && !suggestedGroups.length && !visibleEntries.length && (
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
          {view === 'SKILL' ? t.training.emptySkills : isVT ? t.training.emptyVaults : t.training.emptyRoutines}
        </EmptyHint>
      )}
    </Tile>
  );
}

function PrepCategoryDayTile({
  category,
  date,
  plannedBlocks,
  logs,
  dayPlan,
  compact = false,
  expandedOverride,
  onToggleOverride,
}: {
  category: PrepCategory;
  date: string;
  plannedBlocks: Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'PREP' }> }>;
  logs: PrepLog[];
  dayPlan?: DayPlan;
  compact?: boolean;
  expandedOverride?: boolean;
  onToggleOverride?: () => void;
}) {
  const { state, isCoach, t, lang, isExpanded, toggleExpanded, mutate, openModal } = useApp();
  const { launchTabataInFocus } = useFocus();
  const timerWidgetEnabled = (state.settings.focusMode?.enabledWidgets ?? ['timer', 'counter', 'challenge']).includes('timer');
  const [fullscreenBlockId, setFullscreenBlockId] = useState<string | null>(null);
  const [collapsedBlocks, setCollapsedBlocks] = useState<Record<string, boolean>>({});
  const key = `training:prep:${category.id}`;
  const catName = prepCategoryName(category, lang);

  const updateBlockItems = (sessionId: string, blockId: string, nextItems: PrepRunnerItem[]) => {
    if (!dayPlan) return;
    const allDone = nextItems.length > 0 && nextItems.every((i) => i.done);
    const nextPlan: DayPlan = {
      ...dayPlan,
      sessions: dayPlan.sessions.map((sess) => (sess.id === sessionId
        ? {
            ...sess,
            blocks: sess.blocks.map((b) => (b.id === blockId && b.kind === 'PREP' ? { ...b, items: nextItems, done: allDone } : b)),
          }
        : sess)),
    };
    mutate((s) => upsertDayPlan(s, nextPlan));
  };

  const toggleItemDone = (sessionId: string, block: Extract<PlannedBlock, { kind: 'PREP' }>, itemId: string) => {
    if (!dayPlan) return;
    const nextItems = block.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i));
    updateBlockItems(sessionId, block.id, nextItems);
  };

  const quickLogBlock = (sessionId: string, block: Extract<PlannedBlock, { kind: 'PREP' }>) => {
    const logId = uid();
    const record: PrepLog = {
      id: logId,
      date,
      loggedAt: nowOn(date),
      categoryId: block.categoryId,
      planId: block.planId,
      title: block.title || catName,
      mode: block.mode,
      items: block.items.map((i) => ({ ...i, sets: i.sets?.map((s) => ({ ...s })) })),
      tabata: block.tabata,
      circuit: block.circuit,
      durationMinutes: block.durationMinutes || undefined,
    };
    mutate((s) => {
      let next: typeof s = { ...s, prepLogs: upsert(s.prepLogs, record) };
      if (dayPlan) {
        next = upsertDayPlan(next, {
          ...dayPlan,
          sessions: dayPlan.sessions.map((sess) => (sess.id === sessionId
            ? {
                ...sess,
                blocks: sess.blocks.map((b) => (b.id === block.id && b.kind === 'PREP' ? { ...b, done: true, loggedId: logId } : b)),
              }
            : sess)),
        });
      }
      return next;
    });
  };

  const doneBlocks = plannedBlocks.filter(({ block }) => block.done || Boolean(block.loggedId)).length;
  const summaryParts: string[] = [];
  if (plannedBlocks.length > 0) {
    summaryParts.push(`${doneBlocks}/${plannedBlocks.length}`);
  }
  if (logs.length > 0) {
    summaryParts.push(logs.length === 1 ? t.training.session : fmt(t.training.sessions, { n: logs.length }));
  }
  const compactCount = plannedBlocks.length > 0
    ? `${doneBlocks}/${plannedBlocks.length}`
    : logs.length > 0
      ? String(logs.length)
      : '0';

  return (
    <Tile
      id={`prep-cat-${category.id}`}
      tone={category.tone}
      icon={<PrepIcon id={category.icon} size={20} />}
      code={catName}
      label={catName}
      compact={compact}
      expanded={expandedOverride ?? isExpanded(key)}
      onToggle={onToggleOverride ?? (() => toggleExpanded(key))}
      onAdd={() => openModal({ type: 'prepLog', categoryId: category.id, date })}
      addLabel={`${t.prep.logTitle} · ${catName}`}
      compactSummary={<span className={summaryParts.length ? undefined : 'opacity-65'}>{compactCount}</span>}
      summary={(
        <span className={summaryParts.length ? undefined : 'opacity-55'}>
          {summaryParts.length ? summaryParts.join(' · ') : t.training.noSessions}
        </span>
      )}
    >
      <div className="space-y-2.5">
        {plannedBlocks.map(({ sessionId, block }) => {
          const isLogged = Boolean(block.loggedId) || Boolean(block.done);
          const isListCollapsed = Boolean(collapsedBlocks[block.id]);
          return (
            <div key={block.id} className="kh-inner space-y-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="break-words whitespace-normal text-sm font-extrabold leading-snug">
                    {block.title || catName}
                  </div>
                  <div className="text-xs font-semibold text-muted tabular-nums">
                    {t.prep.modes[block.mode]} · {block.durationMinutes} {t.common.min}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {timerWidgetEnabled && block.mode === 'TABATA' && block.tabata && (
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      data-variant="tone"
                      data-tone="COND"
                      onClick={() =>
                        launchTabataInFocus({
                          workSeconds: block.tabata!.workSeconds,
                          restSeconds: block.tabata!.restSeconds,
                          rounds: block.tabata!.rounds,
                          prepSeconds: 10,
                        })
                      }
                      aria-label={t.focus.launchTabata}
                      title={t.focus.launchTabata}
                    >
                      <Timer size={14} /> {t.focus.launchTabata}
                    </button>
                  )}
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="sm"
                    data-variant={isLogged ? undefined : 'tone'}
                    data-tone={category.tone}
                    onClick={() => quickLogBlock(sessionId, block)}
                  >
                    <Check size={14} /> {isLogged ? t.prep.loggedBadge : t.prep.logAction}
                  </button>
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => setFullscreenBlockId(block.id)}
                    aria-label={t.prep.expandList}
                    title={t.prep.expandList}
                  >
                    <Maximize2 size={14} />
                  </button>
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => openModal({
                      type: 'prepLog',
                      categoryId: block.categoryId,
                      planId: block.planId,
                      date,
                      blockContext: { sessionId, blockId: block.id },
                    })}
                    aria-label={t.common.edit}
                  >
                    <Pencil size={14} />
                  </button>
                  {block.items.length > 0 && (
                    <button
                      type="button"
                      className="kh-mini-btn pressable"
                      onClick={() => setCollapsedBlocks((prev) => ({ ...prev, [block.id]: !prev[block.id] }))}
                      aria-expanded={!isListCollapsed}
                      aria-label={isListCollapsed ? t.common.expand : t.common.collapse}
                      title={isListCollapsed ? t.common.expand : t.common.collapse}
                    >
                      <ChevronDown size={14} className={cn('transition-transform duration-150', isListCollapsed && '-rotate-90')} />
                    </button>
                  )}
                </div>
              </div>

              {block.items.length > 0 && (
                <Collapse open={!isListCollapsed}>
                  {!isCoach && block.mode === 'SETS_REPS' && block.items.some((it) => (it.sets?.length ?? 0) > 0) ? (
                    <PrepSetRunner
                      items={block.items}
                      onChange={(nextItems) => updateBlockItems(sessionId, block.id, nextItems)}
                      tone={category.tone}
                      sourceKey={`block:${date}:${sessionId}:${block.id}`}
                      blockTarget={{ date, sessionId, blockId: block.id }}
                      compact
                    />
                  ) : (
                    <div className="space-y-1">
                      {block.items.map((item) => {
                        const checked = Boolean(item.done || block.done);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleItemDone(sessionId, block, item.id)}
                            aria-pressed={checked}
                            className="flex w-full items-center gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-left hover:bg-hover"
                          >
                            <TaskCheckBox checked={checked} />
                            <span className={cn('min-w-0 flex-1 break-words whitespace-normal text-xs font-bold leading-snug', checked && 'line-through opacity-65')}>
                              {item.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </Collapse>
              )}
            </div>
          );
        })}

        {logs.length > 0 ? (
          <div className="space-y-1.5">
            {logs.map((log) => <PrepLogCard key={log.id} log={log} />)}
          </div>
        ) : plannedBlocks.length === 0 ? (
          <EmptyHint
            action={(
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                onClick={() => openModal({ type: 'prepLog', categoryId: category.id, date })}
              >
                <Plus size={14} strokeWidth={2.8} /> {t.prep.logTitle}
              </button>
            )}
          >
            {t.prep.emptyDay}
          </EmptyHint>
        ) : null}
      </div>
      {(() => {
        const active = fullscreenBlockId ? plannedBlocks.find((entry) => entry.block.id === fullscreenBlockId) : undefined;
        if (!active) return null;
        return (
          <PrepFullscreenSheet
            open
            onClose={() => setFullscreenBlockId(null)}
            title={active.block.title || catName}
            subtitle={`${t.prep.modes[active.block.mode]} · ${active.block.durationMinutes} ${t.common.min}`}
            icon={category.icon}
            tone={category.tone}
            mode={active.block.mode}
            items={active.block.items}
            tabata={active.block.tabata}
            circuit={active.block.circuit}
            allDone={Boolean(active.block.done)}
            onToggleItem={(itemId) => toggleItemDone(active.sessionId, active.block, itemId)}
            onUpdateItems={(nextItems) => updateBlockItems(active.sessionId, active.block.id, nextItems)}
            sourceKey={`block:${date}:${active.sessionId}:${active.block.id}`}
            blockTarget={{ date, sessionId: active.sessionId, blockId: active.block.id }}
          />
        );
      })()}
    </Tile>
  );
}

function TaskCheckBox({ checked }: { checked: boolean }) {
  return (
    <span
      data-tone={checked ? 'OK' : undefined}
      className={cn(
        'grid size-6 flex-none place-items-center rounded-lg border-2 transition-colors',
        checked
          ? 'border-tone-border bg-tone text-tone-ink'
          : 'border-line bg-card',
      )}
    >
      {checked && <Check size={14} strokeWidth={3.5} />}
    </span>
  );
}

/** Collapsible Training plan recap card at the top (expanded by default). */
function TrainingPlanSummaryCard({
  date,
  compact = false,
  onRevealHidden,
  onRequestScroll,
}: {
  date: string;
  compact?: boolean;
  onRevealHidden?: () => void;
  onRequestScroll?: (elementId: string) => void;
}) {
  const { state, mutate, t, lang, apparatusList, openPlanForDate, resolveSkill, skillName, apparatusName, code, setExpanded, dayPlanByDate } = useApp();
  const [open, setOpen] = useState(true);

  const mondayFirst = state.settings.weekStartsOnMonday;
  const weekStart = weekStartOf(date, mondayFirst);
  const dayPlan = dayPlanByDate.get(date);
  const effectiveRest = dayPlan ? dayPlan.isRest : isWeekdayDefaultRest(state.settings, date);
  const weekMeta = state.weekPlans.find((w) => w.weekStart === weekStart);

  const { byDate } = getAttemptIndex(state);
  const dayAttempts = byDate.get(date) ?? EMPTY_ATTEMPTS;
  const weekAttempts = useMemo(
    () => weekDaysOf(weekStart).flatMap((d) => byDate.get(d) ?? EMPTY_ATTEMPTS),
    [byDate, weekStart],
  );
  const routineNames = useMemo(() => new Map(state.routines.map((r) => [r.id, r.name])), [state.routines]);
  const resolveRoutineName = (id: string) => routineNames.get(id);
  const resolveSkillName = (id: string) => {
    const sk = resolveSkill(id);
    if (!sk) return undefined;
    return [skillName(sk), sk.nameEn, sk.nameIt].filter((v): v is string => Boolean(v));
  };

  const daySummary = useMemo(
    () => summarizeDayPlan(effectiveRest ? { date, isRest: true, sessions: [] } : dayPlan, dayAttempts, apparatusList, resolveRoutineName, resolveSkillName),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dayPlan, effectiveRest, date, dayAttempts, apparatusList, routineNames],
  );

  const weekSummary = useMemo(
    () => aggregateWeekPlan(weekStart, dayPlanByDate, weekMeta, weekAttempts, apparatusList, {
      prepLogs: state.prepLogs,
      resolveRoutineName,
      resolveSkillName,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weekStart, dayPlanByDate, weekMeta, weekAttempts, apparatusList, state.prepLogs, routineNames],
  );

  const activeSessions = !effectiveRest && dayPlan
    ? dayPlan.sessions.filter((s) => s.blocks.length > 0)
    : [];

  const dateSet = useMemo(() => new Set([date]), [date]);

  const weeklyAnytimeItems = useMemo(() => {
    const items: Array<{ key: string; apparatus: Apparatus; label: string; left: number; done: boolean }> = [];
    for (const apRollup of weekSummary.byApparatus) {
      for (const r of apRollup.routines) {
        if (r.extra > 0 || r.weeklyOnlyId) {
          const left = Math.max(0, r.weeklyTarget - r.done);
          items.push({ key: `r:${r.key}`, apparatus: apRollup.apparatus, label: r.target.label, left, done: left === 0 });
        }
      }
      for (const s of apRollup.skills) {
        if (s.extra > 0 || s.weeklyOnlyId) {
          const left = Math.max(0, s.weeklyTarget - s.done);
          items.push({ key: `s:${s.key}`, apparatus: apRollup.apparatus, label: s.target.label, left, done: left === 0 });
        }
      }
    }
    return items;
  }, [weekSummary]);

  const patchBlock = (sessionId: string, blockId: string, updater: (b: PlannedBlock) => PlannedBlock) => {
    if (!dayPlan) return;
    const nextPlan: DayPlan = {
      ...dayPlan,
      sessions: dayPlan.sessions.map((sess) => (sess.id === sessionId
        ? { ...sess, blocks: sess.blocks.map((b) => (b.id === blockId ? updater(b) : b)) }
        : sess)),
    };
    mutate((s) => upsertDayPlan(s, nextPlan));
  };

  const jumpToBlock = (block: PlannedBlock) => {
    if (block.kind === 'APPARATUS') {
      if ((state.settings.hiddenApparatus ?? []).includes(block.apparatus)) {
        onRevealHidden?.();
      }
      setExpanded(`training:${block.apparatus}`, true);
      onRequestScroll?.(`apparatus-tile-${block.apparatus}`);
      return;
    }
    const tileKey = `training:prep:${block.categoryId}`;
    setExpanded(tileKey, true);
    onRequestScroll?.(`prep-cat-${block.categoryId}`);
  };

  const jumpToApparatus = (apparatus: Apparatus) => {
    if ((state.settings.hiddenApparatus ?? []).includes(apparatus)) {
      onRevealHidden?.();
    }
    setExpanded(`training:${apparatus}`, true);
    onRequestScroll?.(`apparatus-tile-${apparatus}`);
  };

  if (!effectiveRest && activeSessions.length === 0 && weeklyAnytimeItems.length === 0) {
    return null;
  }

  const isHalf = compact && !open;

  return (
    <section
      className={cn('kh-card overflow-hidden', compact && (open ? 'col-span-2' : 'col-span-1'))}
      data-tone="HB"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn('flex w-full items-center text-left', isHalf ? 'min-h-[3.75rem] gap-2 px-2.5 py-2.5' : 'min-h-[3.5rem] gap-2.5 px-3.5 py-2.5')}
      >
        <span className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" data-tone-ink>
          <PlanTabIcon size={16} />
        </span>
        {isHalf ? (
          <span className="min-w-0 flex-1 truncate text-xs font-extrabold tabular-nums">
            {effectiveRest
              ? t.plan.rest
              : daySummary.tasksTotal > 0
                ? `${daySummary.tasksDone}/${daySummary.tasksTotal}`
                : daySummary.repsTarget > 0
                  ? `${daySummary.repsDone}/${daySummary.repsTarget}`
                  : t.training.planSummaryTitle}
          </span>
        ) : (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-extrabold">{t.training.planSummaryTitle}</span>
            <span className="mt-0.5 flex flex-wrap gap-x-2.5 text-xs font-semibold text-muted tabular-nums">
              {effectiveRest ? (
                <span>{t.plan.restDay}</span>
              ) : (
                <>
                  {daySummary.repsTarget > 0 && (
                    <span>{fmt(t.training.todayReps, { done: daySummary.repsDone, target: daySummary.repsTarget })}</span>
                  )}
                  {daySummary.tasksTotal > 0 && (
                    <span>{fmt(t.training.todayTasks, { done: daySummary.tasksDone, total: daySummary.tasksTotal })}</span>
                  )}
                </>
              )}
              {!effectiveRest && daySummary.repsTarget === 0 && daySummary.tasksTotal === 0 && activeSessions.length === 0 && (
                <span>{t.training.noPlanSet}</span>
              )}
            </span>
          </span>
        )}
        {!isHalf && <ChevronDown size={18} className={cn('flex-none text-muted transition-transform duration-200', open && 'rotate-180')} />}
      </button>

      <Collapse open={open}>
        <div className="space-y-3 border-t border-line px-3.5 pb-3.5 pt-3">
          {effectiveRest ? (
            <div className="rounded-2xl bg-inset px-3 py-2.5 text-xs font-semibold text-muted">{t.training.restDayHint}</div>
          ) : activeSessions.length > 0 ? (
            <div className="space-y-2">
              {activeSessions.map((session) => (
                <div key={session.id} className="space-y-1.5">
                  {activeSessions.length > 1 && (
                    <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-muted">{session.name}</div>
                  )}
                  {session.blocks.map((block) => {
                    if (block.kind === 'APPARATUS') {
                      const rTarget = block.routines.reduce((s, r) => s + r.target, 0);
                      const sTarget = block.skills.reduce((s, sk) => s + sk.target, 0);
                      const rDone = block.routines.reduce((s, r) => s + Math.min(r.target, countMatchingRoutineAttempts(dayAttempts, r, block.apparatus, dateSet, resolveRoutineName)), 0);
                      const sDone = block.skills.reduce((s, sk) => s + Math.min(sk.target, countMatchingSkillAttempts(dayAttempts, sk, block.apparatus, dateSet, resolveSkillName)), 0);
                      const hasTargets = rTarget + sTarget > 0;
                      const allMet = hasTargets && rDone >= rTarget && sDone >= sTarget;
                      const checked = Boolean(block.done) || allMet;
                      const parts: string[] = [];
                      if (rTarget > 0) parts.push(`${t.short.R} ${rDone}/${rTarget}`);
                      if (sTarget > 0) parts.push(`${t.short.S} ${sDone}/${sTarget}`);
                      if (!parts.length) parts.push(`${block.minutes} ${t.common.min}`);

                      return (
                        <div key={block.id} className="flex items-center gap-2 rounded-2xl bg-inset px-2.5 py-2">
                          <button
                            type="button"
                            onClick={() => patchBlock(session.id, block.id, (b) => (b.kind === 'APPARATUS' ? { ...b, done: !checked } : b))}
                            aria-pressed={checked}
                            aria-label={`${apparatusName(block.apparatus)} ${checked ? t.common.done : ''}`}
                            className="flex-none p-0.5"
                          >
                            <TaskCheckBox checked={checked} />
                          </button>
                          <button
                            type="button"
                            onClick={() => jumpToBlock(block)}
                            aria-label={apparatusName(block.apparatus)}
                            className="pressable flex min-w-0 flex-1 items-center gap-2 rounded-xl py-0.5 text-left"
                          >
                            <span data-tone={block.apparatus} className="grid size-7 flex-none place-items-center rounded-full bg-tone text-tone-ink" data-tone-ink>
                              <ApparatusIcon apparatus={block.apparatus} size={15} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={cn('block truncate text-sm font-extrabold', checked && 'line-through opacity-65')}>{apparatusName(block.apparatus)}</span>
                              <span className="block truncate text-xs font-semibold text-muted tabular-nums">{parts.join(' · ')}</span>
                            </span>
                            <ArrowRight size={15} className="flex-none text-muted" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    }

                    const cat = state.prepCategories.find((c) => c.id === block.categoryId);
                    const checked = Boolean(block.done || block.loggedId);
                    const title = block.title || (cat ? prepCategoryName(cat, lang) : t.nav.prep);
                    const tone = cat?.tone ?? 'COND';
                    return (
                      <div key={block.id} className="flex items-center gap-2 rounded-2xl bg-inset px-2.5 py-2">
                        <button
                          type="button"
                          onClick={() => patchBlock(session.id, block.id, (b) => (b.kind === 'PREP' ? { ...b, done: !checked } : b))}
                          aria-pressed={checked}
                          aria-label={`${title} ${checked ? t.common.done : ''}`}
                          className="flex-none p-0.5"
                        >
                          <TaskCheckBox checked={checked} />
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToBlock(block)}
                          aria-label={title}
                          className="pressable flex min-w-0 flex-1 items-center gap-2 rounded-xl py-0.5 text-left"
                        >
                          <span data-tone={tone} className="grid size-7 flex-none place-items-center rounded-full bg-tone text-tone-ink" data-tone-ink>
                            <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={15} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn('block break-words whitespace-normal text-sm font-extrabold leading-snug', checked && 'line-through opacity-65')}>{title}</span>
                            <span className="block break-words whitespace-normal text-xs font-semibold text-muted tabular-nums">
                              {t.prep.modes[block.mode]} · {block.durationMinutes} {t.common.min}
                            </span>
                          </span>
                          <ArrowRight size={15} className="flex-none text-muted" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-inset px-3 py-2.5 text-xs font-semibold text-muted">{t.training.noPlanSet}</div>
          )}

          {weeklyAnytimeItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-muted">{t.training.planThisWeek}</div>
              {weeklyAnytimeItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => jumpToApparatus(item.apparatus)}
                  className="pressable flex w-full items-center gap-2 rounded-2xl bg-inset px-2.5 py-1.5 text-left hover:bg-hover"
                >
                  <TaskCheckBox checked={item.done} />
                  <span className="kh-tag flex-none font-extrabold" data-tone={item.apparatus}>{code(item.apparatus)}</span>
                  <span className={cn('min-w-0 flex-1 truncate text-xs font-bold', item.done && 'line-through opacity-65')}>{item.label}</span>
                  <span className="flex-none text-xs font-extrabold tabular-nums text-muted">
                    {item.done ? t.common.done : fmt(t.training.planLeftCount, { n: item.left })}
                  </span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            className="kh-btn pressable w-full"
            data-size="sm"
            data-variant="tone"
            data-tone="HB"
            onClick={() => openPlanForDate(date)}
          >
            <PlanTabIcon size={15} /> {t.training.openPlan}
          </button>
        </div>
      </Collapse>
    </section>
  );
}

/** Daily log: notes, wellness and training duration. Compact summary, expands to the editor. */
function DailyLogTile({
  date,
  compact = false,
  expandedOverride,
  onToggleOverride,
}: {
  date: string;
  compact?: boolean;
  expandedOverride?: boolean;
  onToggleOverride?: () => void;
}) {
  const { t, isExpanded, toggleExpanded, setExpanded, dayMetaByDate } = useApp();
  const meta = dayMetaByDate.get(date);
  const key = 'training:daily';
  const perApparatus = Object.values(meta?.apparatusDurations ?? {}).reduce((sum, minutes) => sum + (minutes ?? 0), 0);
  const minutes = meta?.totalDurationMinutes ?? (perApparatus || undefined);
  const parts = meta ? [
    meta.energyBefore !== undefined && `${t.daily.energyShort} ${meta.energyBefore}`,
    meta.satisfaction !== undefined && `${t.daily.satisfactionShort} ${meta.satisfaction}`,
    meta.soreness !== undefined && `${t.daily.sorenessShort} ${meta.soreness}`,
    minutes !== undefined && formatMinutes(minutes),
    meta.dayNotes && t.daily.hasNote,
  ].filter(Boolean) as string[] : [];
  return (
    <Tile
      id="daily-log-tile"
      tone="DAILY"
      icon={<NotebookPen size={20} />}
      code={t.daily.title}
      label={t.daily.title}
      compact={compact}
      expanded={expandedOverride ?? isExpanded(key)}
      onToggle={onToggleOverride ?? (() => toggleExpanded(key))}
      onAdd={() => setExpanded(key, true)}
      addLabel={t.daily.open}
      compactSummary={parts.length ? <span>{parts.slice(0, 2).join(' · ')}</span> : <span className="opacity-55">—</span>}
      summary={parts.length ? <span className="flex flex-wrap gap-x-2.5 gap-y-0.5">{parts.map((part) => <span key={part}>{part}</span>)}</span> : <span className="opacity-55">{t.daily.empty}</span>}
    >
      <DailyLogEditor date={date} />
    </Tile>
  );
}

/** Training tab (daily diary): date switcher, collapsible plan summary, planned order or all apparatus, and dock. */
export function TrainingView() {
  const {
    state, mutate, t, lang, apparatusList, selectedDate, openModal,
    isExpanded, setExpanded, setExpandedMany, clearTrainingExpanded, toggleExpanded,
    code, apparatusName, openPlanForDate, resolveSkill, skillName, dayPlanByDate,
  } = useApp();
  const { byDate } = getAttemptIndex(state);
  const dayAttempts = byDate.get(selectedDate) ?? EMPTY_ATTEMPTS;
  const [showAll, setShowAll] = useState(false);
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingScrollId) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const el = document.getElementById(pendingScrollId);
        if (el) scrollToTileTop(el);
        setPendingScrollId(null);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [pendingScrollId, showAll]);

  const layout: TrainingTileLayout =
    state.settings.trainingTileLayout === 'GRID' || state.settings.trainingTileLayout === 'EXPANDED'
      ? state.settings.trainingTileLayout
      : 'LIST';
  const isGrid = layout === 'GRID';
  const isAllExpanded = layout === 'EXPANDED';
  const disabledApparatusSet = useMemo(() => new Set(state.settings.hiddenApparatus ?? []), [state.settings.hiddenApparatus]);
  const showDailyLog = state.settings.showDailyLog ?? true;

  const dayPlan = dayPlanByDate.get(selectedDate);
  const effectiveRest = dayPlan ? dayPlan.isRest : isWeekdayDefaultRest(state.settings, selectedDate);
  const hasActivePlan = Boolean(dayPlan && !effectiveRest && dayPlan.sessions.some((s) => s.blocks.length > 0));

  const routineNames = useMemo(() => new Map(state.routines.map((r) => [r.id, r.name])), [state.routines]);
  const validCategoryIds = useMemo(() => new Set(state.prepCategories.map((c) => c.id)), [state.prepCategories]);
  const categoriesById = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);

  const plannedByApparatus = useMemo(() => {
    const map = new Map<Apparatus, PlannedApparatusSessionEntry[]>();
    if (hasActivePlan && dayPlan) {
      for (const session of dayPlan.sessions) {
        if (session.blocks.length === 0) continue;
        for (const block of session.blocks) {
          if (block.kind !== 'APPARATUS') continue;
          const list = map.get(block.apparatus) ?? [];
          list.push({ sessionId: session.id, sessionName: session.name, block });
          map.set(block.apparatus, list);
        }
      }
    }
    return map;
  }, [hasActivePlan, dayPlan]);

  const orderedPlannedTiles = useMemo(() => {
    if (!hasActivePlan || !dayPlan) return [];
    const resolveRoutineName = (id: string) => routineNames.get(id);
    const resolveSkillName = (id: string) => {
      const sk = resolveSkill(id);
      if (!sk) return undefined;
      return [skillName(sk), sk.nameEn, sk.nameIt].filter((v): v is string => Boolean(v));
    };
    return orderPlannedTrainingTiles(
      dayPlan,
      dayAttempts,
      disabledApparatusSet,
      validCategoryIds,
      resolveRoutineName,
      resolveSkillName,
    );
  }, [hasActivePlan, dayPlan, dayAttempts, disabledApparatusSet, validCategoryIds, routineNames, resolveSkill, skillName]);

  const plannedPrepCategoryIds = useMemo(
    () => new Set(orderedPlannedTiles.filter((item): item is { kind: 'PREP'; categoryId: string } => item.kind === 'PREP').map((item) => item.categoryId)),
    [orderedPlannedTiles],
  );

  const plannedPrepBlocksByCategory = useMemo(() => {
    const map = new Map<string, Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'PREP' }> }>>();
    if (!effectiveRest && dayPlan) {
      for (const sess of dayPlan.sessions) {
        for (const block of sess.blocks) {
          if (block.kind !== 'PREP') continue;
          const list = map.get(block.categoryId) ?? [];
          list.push({ sessionId: sess.id, block });
          map.set(block.categoryId, list);
        }
      }
    }
    return map;
  }, [effectiveRest, dayPlan]);

  const prepLogsByCategory = useMemo(() => {
    const map = new Map<string, PrepLog[]>();
    for (const log of state.prepLogs) {
      if (log.date !== selectedDate) continue;
      const list = map.get(log.categoryId) ?? [];
      list.push(log);
      map.set(log.categoryId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.loggedAt < b.loggedAt ? -1 : 1));
    }
    return map;
  }, [state.prepLogs, selectedDate]);

  const remainingPrepCategories = useMemo(
    () => sortPrepCategories(state.prepCategories).filter((cat) => {
      if (hasActivePlan && plannedPrepCategoryIds.has(cat.id)) return false;
      const logsForCat = prepLogsByCategory.get(cat.id) ?? [];
      const plannedForCat = plannedPrepBlocksByCategory.get(cat.id) ?? [];
      return plannedForCat.length > 0 || logsForCat.length > 0 || state.settings.visiblePrepCategories.includes(cat.id);
    }),
    [state.prepCategories, hasActivePlan, plannedPrepCategoryIds, prepLogsByCategory, plannedPrepBlocksByCategory, state.settings.visiblePrepCategories],
  );

  const plannedApparatusSet = useMemo(() => new Set(plannedByApparatus.keys()), [plannedByApparatus]);

  const loggedApparatusSet = useMemo(() => new Set(dayAttempts.map((a) => a.apparatus)), [dayAttempts]);

  // Auto-surface unplanned apparatus that already have attempts logged today (unless disabled in Settings).
  const unplannedLoggedApparatus = useMemo(
    () => apparatusList.filter((ap) => !disabledApparatusSet.has(ap) && !plannedApparatusSet.has(ap) && loggedApparatusSet.has(ap)),
    [apparatusList, disabledApparatusSet, plannedApparatusSet, loggedApparatusSet],
  );

  const hiddenApparatus = useMemo(() => {
    if (effectiveRest || hasActivePlan) {
      return apparatusList.filter((ap) => disabledApparatusSet.has(ap) || (!plannedApparatusSet.has(ap) && !loggedApparatusSet.has(ap)));
    }
    return apparatusList.filter((ap) => disabledApparatusSet.has(ap));
  }, [apparatusList, disabledApparatusSet, effectiveRest, hasActivePlan, plannedApparatusSet, loggedApparatusSet]);

  const visibleTileKeys = useMemo(() => {
    const keys: string[] = [];
    if (effectiveRest) {
      for (const ap of unplannedLoggedApparatus) keys.push(`training:${ap}`);
    } else if (hasActivePlan && dayPlan) {
      for (const item of orderedPlannedTiles) {
        keys.push(item.kind === 'APPARATUS' ? `training:${item.apparatus}` : `training:prep:${item.categoryId}`);
      }
      for (const ap of unplannedLoggedApparatus) keys.push(`training:${ap}`);
    } else {
      for (const ap of apparatusList) {
        if (!disabledApparatusSet.has(ap)) keys.push(`training:${ap}`);
      }
    }
    for (const cat of remainingPrepCategories) keys.push(`training:prep:${cat.id}`);
    if (showDailyLog) keys.push('training:daily');
    if (showAll) {
      for (const ap of hiddenApparatus) keys.push(`training:${ap}`);
    }
    return keys;
  }, [
    effectiveRest, hasActivePlan, dayPlan, orderedPlannedTiles, unplannedLoggedApparatus,
    apparatusList, disabledApparatusSet, remainingPrepCategories, showDailyLog, showAll, hiddenApparatus,
  ]);

  const tileExpanded = (key: string) => isAllExpanded || isExpanded(key);
  const handleToggleTile = (key: string) => {
    if (isAllExpanded) {
      mutate((s) => ({ ...s, settings: { ...s.settings, trainingTileLayout: 'LIST' } }));
      setExpandedMany(visibleTileKeys.map((k) => [k, k !== key]));
      return;
    }
    toggleExpanded(key);
  };

  const handleLayoutChange = (nextLayout: TrainingTileLayout) => {
    if (nextLayout === layout) return;
    mutate((s) => ({ ...s, settings: { ...s.settings, trainingTileLayout: nextLayout } }));
    if (nextLayout === 'LIST' || nextLayout === 'GRID') {
      clearTrainingExpanded();
    }
  };

  const dockButtons: DockButton[] = state.settings.trainingDockButtons;
  const actions: DockAction[] = dockButtons.flatMap((button): DockAction[] => {
    if (button === 'DAILY_LOG') {
      return [{
        id: button, tone: 'DAILY', label: t.settings.DAILY_LOG, icon: <NotebookPen size={21} />,
        onClick: () => {
          setExpanded('training:daily', true);
          requestAnimationFrame(() => document.getElementById('daily-log-tile')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        },
      }];
    }
    if (button.startsWith('PREP:')) {
      const catId = button.slice(5);
      const cat = state.prepCategories.find((c) => c.id === catId);
      if (!cat) return [];
      return [{
        id: button,
        tone: cat.tone,
        label: prepCategoryName(cat, lang),
        icon: <PrepIcon id={cat.icon} size={21} />,
        onClick: () => openModal({ type: 'prepLog', categoryId: cat.id, date: selectedDate, dockId: button }),
      }];
    }
    if (!apparatusList.includes(button as Apparatus)) return [];
    const ap = button as Apparatus;
    return [{
      id: button, tone: ap, label: fmt(t.training.logFor, { name: `${code(ap)} · ${apparatusName(ap)}` }),
      icon: <ApparatusIcon apparatus={ap} size={21} />, onClick: () => openModal({ type: 'log', apparatus: ap, date: selectedDate, dockId: button }),
    }];
  });

  const renderApparatusTile = (apparatus: Apparatus, entries?: PlannedApparatusSessionEntry[]) => {
    const key = `training:${apparatus}`;
    return (
      <ApparatusDayTile
        key={apparatus}
        apparatus={apparatus}
        date={selectedDate}
        attempts={dayAttempts.filter((a) => a.apparatus === apparatus)}
        plannedEntries={entries}
        compact={isGrid}
        hasActivePlan={hasActivePlan}
        expandedOverride={tileExpanded(key)}
        onToggleOverride={() => handleToggleTile(key)}
      />
    );
  };

  const renderPrepTile = (cat: PrepCategory) => {
    const key = `training:prep:${cat.id}`;
    return (
      <PrepCategoryDayTile
        key={cat.id}
        category={cat}
        date={selectedDate}
        plannedBlocks={plannedPrepBlocksByCategory.get(cat.id) ?? []}
        logs={prepLogsByCategory.get(cat.id) ?? []}
        dayPlan={dayPlan}
        compact={isGrid}
        expandedOverride={tileExpanded(key)}
        onToggleOverride={() => handleToggleTile(key)}
      />
    );
  };

  return (
    <div className="anim-stagger space-y-2.5">
      <DayNavigator />

      <BackupReminderBanner />

      <TrainingPlanSummaryCard
        date={selectedDate}
        onRevealHidden={() => setShowAll(true)}
        onRequestScroll={setPendingScrollId}
      />

      <div className="flex justify-end">
        <div role="radiogroup" aria-label={t.settings.tileLayout} className="kh-seg">
          <button
            type="button"
            role="radio"
            aria-checked={layout === 'GRID'}
            aria-pressed={layout === 'GRID'}
            aria-label={t.settings.tileLayoutTwoCol}
            title={t.settings.tileLayoutTwoCol}
            className="!px-2.5 !py-1.5"
            onClick={() => handleLayoutChange('GRID')}
          >
            <Columns2 size={16} strokeWidth={2} />
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={layout === 'LIST'}
            aria-pressed={layout === 'LIST'}
            aria-label={t.settings.tileLayoutOneCol}
            title={t.settings.tileLayoutOneCol}
            className="!px-2.5 !py-1.5"
            onClick={() => handleLayoutChange('LIST')}
          >
            <LayoutList size={16} strokeWidth={2} />
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={layout === 'EXPANDED'}
            aria-pressed={layout === 'EXPANDED'}
            aria-label={t.settings.tileLayoutExpanded}
            title={t.settings.tileLayoutExpanded}
            className="!px-2.5 !py-1.5"
            onClick={() => handleLayoutChange('EXPANDED')}
          >
            <ListTree size={16} strokeWidth={2} />
          </button>
        </div>
      </div>

      <div className={isGrid ? 'grid grid-cols-2 gap-2.5' : 'space-y-2.5'}>
        {effectiveRest ? (
          <>
            <section className={cn('kh-tile flex items-center gap-3 px-4 py-3.5', isGrid && 'col-span-2')} data-tone="DAILY">
              <span className="kh-tile-icon" data-tone-ink><Moon size={20} /></span>
              <div className="min-w-0 flex-1">
                <div className="text-base font-extrabold" data-tone-ink>{t.plan.restDay}</div>
                <div className="text-xs font-semibold opacity-80">{t.training.restDayHint}</div>
              </div>
              <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => openPlanForDate(selectedDate)}>
                {t.training.openPlan}
              </button>
            </section>
            {unplannedLoggedApparatus.map((apparatus) => renderApparatusTile(apparatus))}
          </>
        ) : hasActivePlan && dayPlan ? (
          <>
            {orderedPlannedTiles.map((item) => {
              if (item.kind === 'APPARATUS') {
                return renderApparatusTile(item.apparatus, plannedByApparatus.get(item.apparatus));
              }
              const cat = categoriesById.get(item.categoryId);
              return cat ? renderPrepTile(cat) : null;
            })}
            {unplannedLoggedApparatus.map((apparatus) => renderApparatusTile(apparatus))}
          </>
        ) : (
          apparatusList
            .filter((ap) => !disabledApparatusSet.has(ap))
            .map((apparatus) => renderApparatusTile(apparatus))
        )}

        {remainingPrepCategories.map((cat) => renderPrepTile(cat))}

        {showDailyLog && (
          <DailyLogTile
            date={selectedDate}
            compact={isGrid}
            expandedOverride={tileExpanded('training:daily')}
            onToggleOverride={() => handleToggleTile('training:daily')}
          />
        )}

        {hiddenApparatus.length > 0 && (
          <>
            {showAll && hiddenApparatus.map((apparatus) => renderApparatusTile(apparatus, plannedByApparatus.get(apparatus)))}
            <button
              type="button"
              className={cn('kh-btn pressable w-full', isGrid && 'col-span-2')}
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? <EyeOff size={16} /> : <Eye size={16} />}
              {showAll ? t.training.hideUnplanned : fmt(t.training.showAllApparatus, { n: hiddenApparatus.length })}
            </button>
          </>
        )}
      </div>

      <ActionDock tab="training" label={t.training.dock} actions={actions} />
    </div>
  );
}
