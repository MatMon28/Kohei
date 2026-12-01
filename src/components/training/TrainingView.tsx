import {
  CalendarRange, Check, ChevronDown, Dumbbell, Eye, EyeOff, Flame, HeartPulse, ListTodo, Moon, NotebookPen, X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { addAttempt, rememberLog, upsert, upsertDayPlan } from '../../context/actions';
import { isWeekdayDefaultRest } from '../../context/appStorage';
import type {
  Apparatus, ConditioningLog, DayPlan, DockButton, PlannedBlock, PlannedRoutineTarget, PlannedSkillTarget,
} from '../../types';
import { groupAttempts, targetLabel, unifiedAttempts, yesterdaySuggestions, type AttemptGroup, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatMinutes, nowOn } from '../../utils/dates';
import { uid } from '../../utils/ids';
import {
  aggregateWeekPlan, countMatchingRoutineAttempts, countMatchingSkillAttempts, summarizeDayPlan, weekStartOf,
} from '../../utils/planning';
import { fmt } from '../../utils/search';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { AttemptLine, MarkStrip } from '../common/AttemptParts';
import { Collapse } from '../common/Collapse';
import { Segmented } from '../common/Controls';
import { ShorthandSymbol } from '../common/ShorthandSymbol';
import { EmptyHint, ExpandRow, Tile } from '../common/Tile';
import { ConditioningCard } from '../conditioning/ConditioningCard';
import { DailyLogEditor } from './DailyLogEditor';
import { DayNavigator } from './DayNavigator';

/**
 * One grouped row: every attempt of the same routine + length, vault or skill logged that day.
 * Collapsed it hides timestamps and offers the 1-tap ✓ / ✗; expanded it lists each attempt (#1..#N).
 */
function GroupRow({ group, apparatus, date }: { group: AttemptGroup; apparatus: Apparatus; date: string }) {
  const { state, mutate, lang, t } = useApp();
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
  };

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)}
      header={(
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[0.9375rem] font-bold">{name ?? t.common.deletedItem}</span>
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
  };

  return (
    <div className="kh-inner flex min-h-[3.5rem] items-center gap-2 pl-3 pr-2">
      {skill && <ShorthandSymbol skill={skill} size={32} />}
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="truncate text-[0.9375rem] font-bold">{name}</span>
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
  resolveRoutineName,
  resolveSkillName,
}: {
  kind: 'ROUTINE' | 'SKILL';
  apparatus: Apparatus;
  date: string;
  attempts: UAttempt[];
  routineTarget?: PlannedRoutineTarget;
  skillTarget?: PlannedSkillTarget;
  resolveRoutineName: (id: string) => string | undefined;
  resolveSkillName: (id: string) => string[] | undefined;
}) {
  const { state, mutate, t, openModal, allSkills, skillName } = useApp();
  const isVT = apparatus === 'VT';
  const dateSet = useMemo(() => new Set([date]), [date]);

  const target = kind === 'ROUTINE' ? routineTarget! : skillTarget!;
  const done = kind === 'ROUTINE'
    ? countMatchingRoutineAttempts(attempts, routineTarget!, apparatus, dateSet, resolveRoutineName)
    : countMatchingSkillAttempts(attempts, skillTarget!, apparatus, dateSet, resolveSkillName);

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
  };

  const met = done >= target.target;

  return (
    <div className="kh-inner flex min-h-[3.5rem] items-center gap-2 pl-3 pr-2">
      <div className="min-w-0 flex-1 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-[0.9375rem] font-bold">{target.label}</span>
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

/** Full-width apparatus row of the diary: full event name and compact nailed / total counts, no scores, no progress bars. */
function ApparatusDayTile({
  apparatus,
  attempts,
  date,
  plannedBlock,
  tileKey,
}: {
  apparatus: Apparatus;
  attempts: UAttempt[];
  date: string;
  plannedBlock?: Extract<PlannedBlock, { kind: 'APPARATUS' }>;
  tileKey?: string;
}) {
  const { state, t, code, apparatusName, isExpanded, toggleExpanded, openModal, resolveSkill, skillName } = useApp();
  const isVT = apparatus === 'VT';
  const routineAttempts = attempts.filter((a) => a.kind !== 'skill');
  const skillAttempts = attempts.filter((a) => a.kind === 'skill');
  const suggestions = useMemo(() => yesterdaySuggestions(state, apparatus, date), [state, apparatus, date]);
  const suggestedTotal = suggestions.routines.length + suggestions.skills.length;
  const preferredView = (): 'ROUTINE' | 'SKILL' => {
    if (routineAttempts.length && !skillAttempts.length) return 'ROUTINE';
    if (skillAttempts.length && !routineAttempts.length) return 'SKILL';
    if (plannedBlock && !attempts.length && plannedBlock.skills.length && !plannedBlock.routines.length) return 'SKILL';
    if (!attempts.length && suggestions.skills.length && !suggestions.routines.length) return 'SKILL';
    return state.settings.lastLogPreferences.byApparatus[apparatus]?.kind ?? 'ROUTINE';
  };
  const [view, setView] = useState<'ROUTINE' | 'SKILL'>(preferredView);
  const [seenDate, setSeenDate] = useState(date);
  if (seenDate !== date) {
    setSeenDate(date);
    setView(preferredView());
  }
  const groups = groupAttempts(view === 'SKILL' ? skillAttempts : routineAttempts);
  const suggestedGroups = view === 'SKILL' ? suggestions.skills : suggestions.routines;
  const count = (list: UAttempt[]) => `${list.filter((a) => a.nailed).length}/${list.length}`;
  const key = tileKey ?? `training:${apparatus}`;

  const routineNames = useMemo(() => new Map(state.routines.map((r) => [r.id, r.name])), [state.routines]);
  const resolveRoutineName = (id: string) => routineNames.get(id);
  const resolveSkillName = (id: string) => {
    const sk = resolveSkill(id);
    if (!sk) return undefined;
    return [skillName(sk), sk.nameEn, sk.nameIt].filter((v): v is string => Boolean(v));
  };

  const plannedItems = plannedBlock
    ? (view === 'SKILL' ? plannedBlock.skills : plannedBlock.routines)
    : [];

  return (
    <Tile tone={apparatus} icon={<ApparatusIcon apparatus={apparatus} />} code={apparatusName(apparatus)} label={apparatusName(apparatus)}
      expanded={isExpanded(key)} onToggle={() => toggleExpanded(key)}
      onAdd={() => openModal({ type: 'log', apparatus, date })} addLabel={fmt(t.training.logFor, { name: `${code(apparatus)} · ${apparatusName(apparatus)}` })}
      summary={(
        <span className="flex flex-wrap gap-x-3 gap-y-0.5">
          <span className={routineAttempts.length ? undefined : 'opacity-55'}><span className="font-extrabold">{t.short.R}</span> {count(routineAttempts)}</span>
          <span className={skillAttempts.length ? undefined : 'opacity-55'}><span className="font-extrabold">{t.short.S}</span> {count(skillAttempts)}</span>
          {plannedBlock && (plannedBlock.routines.length > 0 || plannedBlock.skills.length > 0) && (
            <span className="opacity-75">· {t.plan.plannedTag}</span>
          )}
          {!attempts.length && !plannedBlock && suggestedTotal > 0 && (
            <span className="opacity-65">· {fmt(t.training.suggested, { n: suggestedTotal })}</span>
          )}
        </span>
      )}>
      <Segmented value={view} onChange={setView} onTile label={`${t.terms.routines} / ${t.terms.skills}`} className="mb-2"
        options={[
          { value: 'ROUTINE', label: `${isVT ? t.terms.vaults : t.terms.routines} · ${count(routineAttempts)}` },
          { value: 'SKILL', label: `${t.terms.skills} · ${count(skillAttempts)}` },
        ]} />
      {plannedItems.length > 0 && (
        <div className="mb-3">
          <div className="kh-label">{t.training.plannedToday}</div>
          <div className="space-y-1.5">
            {view === 'ROUTINE'
              ? plannedBlock!.routines.map((rt) => (
                <PlannedTargetRow
                  key={rt.id}
                  kind="ROUTINE"
                  apparatus={apparatus}
                  date={date}
                  attempts={attempts}
                  routineTarget={rt}
                  resolveRoutineName={resolveRoutineName}
                  resolveSkillName={resolveSkillName}
                />
              ))
              : plannedBlock!.skills.map((st) => (
                <PlannedTargetRow
                  key={st.id}
                  kind="SKILL"
                  apparatus={apparatus}
                  date={date}
                  attempts={attempts}
                  skillTarget={st}
                  resolveRoutineName={resolveRoutineName}
                  resolveSkillName={resolveSkillName}
                />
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
        <div className={groups.length || plannedItems.length ? 'mt-3' : undefined}>
          <div className="kh-label">{t.training.fromYesterday}</div>
          <div className="space-y-1.5">
            {suggestedGroups.map((group) => <SuggestedRow key={group.key} group={group} apparatus={apparatus} date={date} />)}
          </div>
        </div>
      )}
      {!groups.length && !suggestedGroups.length && !plannedItems.length && (
        <EmptyHint>{view === 'SKILL' ? t.training.emptySkills : isVT ? t.training.emptyVaults : t.training.emptyRoutines}</EmptyHint>
      )}
    </Tile>
  );
}

function PlannedConditioningTile({
  date,
  sessionId,
  block,
  dayPlan,
}: {
  date: string;
  sessionId: string;
  block: Extract<PlannedBlock, { kind: 'CONDITIONING' }>;
  dayPlan: DayPlan;
}) {
  const { mutate, t, isExpanded, toggleExpanded, openModal } = useApp();
  const key = `training:plan-cond:${block.id}`;

  const logSessionNow = () => {
    const record: ConditioningLog = {
      id: uid(),
      date,
      loggedAt: nowOn(date),
      mode: block.mode,
      exerciseName: block.entries[0]?.text || t.cond[block.mode],
      sets: [],
      durationMinutes: block.durationMinutes,
      notes: block.entries.length > 1 ? block.entries.map((e) => e.text).join('\n') : undefined,
    };
    const nextPlan: DayPlan = {
      ...dayPlan,
      sessions: dayPlan.sessions.map((sess) => (sess.id === sessionId
        ? { ...sess, blocks: sess.blocks.map((b) => (b.id === block.id && b.kind === 'CONDITIONING' ? { ...b, logged: true } : b)) }
        : sess)),
    };
    mutate((s) => upsertDayPlan({ ...s, conditioningLogs: upsert(s.conditioningLogs, record) }, nextPlan));
  };

  return (
    <Tile
      tone="COND"
      icon={<Dumbbell size={20} />}
      code={`${t.nav.conditioning} · ${t.cond[block.mode]}`}
      label={t.nav.conditioning}
      expanded={isExpanded(key)}
      onToggle={() => toggleExpanded(key)}
      onAdd={() => openModal({ type: 'conditioning', date })}
      addLabel={t.cond.newTitle}
      summary={(
        <span className="flex items-center gap-2">
          <span>{formatMinutes(block.durationMinutes)}</span>
          {block.logged && <span className="kh-tag" data-tone="OK">{t.common.done}</span>}
        </span>
      )}
    >
      <div className="kh-inner space-y-2.5 p-3">
        {block.entries.length > 0 && (
          <ul className="space-y-1 text-sm font-semibold">
            {block.entries.map((entry) => (
              <li key={entry.id} className="rounded-xl bg-inset px-2.5 py-1.5">{entry.text}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-size="sm"
            data-variant={block.logged ? undefined : 'tone'}
            data-tone="COND"
            onClick={logSessionNow}
          >
            <Check size={15} /> {block.logged ? t.training.loggedAgain : t.training.logPlannedCond}
          </button>
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            onClick={() => openModal({ type: 'conditioning', date })}
          >
            {t.common.add}
          </button>
        </div>
      </div>
    </Tile>
  );
}

function PlannedChecklistTile({
  sessionId,
  block,
  dayPlan,
}: {
  sessionId: string;
  block: Extract<PlannedBlock, { kind: 'WARMUP' | 'REHAB' | 'OTHER' }>;
  dayPlan: DayPlan;
}) {
  const { mutate, t, isExpanded, toggleExpanded } = useApp();
  const key = `training:plan-check:${block.id}`;
  const tone = block.kind === 'WARMUP' ? 'DAILY' : block.kind === 'REHAB' ? 'OK' : 'NEUTRAL';
  const icon = block.kind === 'WARMUP' ? <Flame size={20} /> : block.kind === 'REHAB' ? <HeartPulse size={20} /> : <ListTodo size={20} />;

  const updateBlock = (nextBlock: Extract<PlannedBlock, { kind: 'WARMUP' | 'REHAB' | 'OTHER' }>) => {
    const nextPlan: DayPlan = {
      ...dayPlan,
      sessions: dayPlan.sessions.map((sess) => (sess.id === sessionId
        ? { ...sess, blocks: sess.blocks.map((b) => (b.id === block.id ? nextBlock : b)) }
        : sess)),
    };
    mutate((s) => upsertDayPlan(s, nextPlan));
  };

  const toggleWhole = () => {
    const nextDone = !block.done;
    updateBlock({
      ...block,
      done: nextDone,
      items: block.items.map((item) => ({ ...item, done: nextDone })),
    });
  };

  const toggleItem = (itemId: string) => {
    const items = block.items.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item));
    const allDone = items.length > 0 && items.every((item) => item.done);
    updateBlock({ ...block, done: allDone, items });
  };

  const doneCount = block.items.filter((i) => i.done || block.done).length;
  const totalCount = block.items.length;

  return (
    <Tile
      tone={tone}
      icon={icon}
      code={block.title || t.plan[block.kind]}
      label={block.title || t.plan[block.kind]}
      expanded={isExpanded(key)}
      onToggle={() => toggleExpanded(key)}
      summary={(
        <span className="flex items-center gap-2">
          {totalCount > 0 ? (
            <span>{doneCount}/{totalCount}</span>
          ) : (
            <span>{block.done ? t.common.done : t.plan[block.kind]}</span>
          )}
        </span>
      )}
    >
      <div className="kh-inner space-y-2 p-3">
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-size="sm"
          data-variant={block.done ? 'tone' : undefined}
          data-tone="OK"
          onClick={toggleWhole}
        >
          <Check size={15} strokeWidth={3} /> {t.plan.tickWholeBlock}
        </button>
        {block.items.length > 0 && (
          <div className="space-y-1.5">
            {block.items.map((item) => {
              const checked = item.done || block.done;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  aria-pressed={checked}
                  className="flex w-full items-center gap-2.5 rounded-2xl bg-inset px-3 py-2 text-left hover:bg-hover"
                >
                  <span className="kh-mark" data-tone={checked ? 'OK' : 'NEUTRAL'}>
                    {checked && <Check size={13} strokeWidth={3.5} />}
                  </span>
                  <span className={cn('min-w-0 flex-1 truncate text-sm font-bold', checked && 'line-through opacity-65')}>
                    {item.label}
                  </span>
                  {item.minutes !== undefined && (
                    <span className="text-xs font-semibold tabular-nums text-muted">{item.minutes} {t.common.min}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Tile>
  );
}

/** Collapsible Training plan summary card at the top (collapsed by default). */
function TrainingPlanSummaryCard({ date }: { date: string }) {
  const { state, t, apparatusList, openPlanForDate, resolveSkill, skillName } = useApp();
  const [open, setOpen] = useState(false);

  const mondayFirst = state.settings.weekStartsOnMonday;
  const weekStart = weekStartOf(date, mondayFirst);
  const dayPlan = state.dayPlans.find((d) => d.date === date);
  const effectiveRest = dayPlan ? dayPlan.isRest : isWeekdayDefaultRest(state.settings, date);
  const weekMeta = state.weekPlans.find((w) => w.weekStart === weekStart);

  const allAttempts = useMemo(() => unifiedAttempts(state), [state]);
  const routineNames = useMemo(() => new Map(state.routines.map((r) => [r.id, r.name])), [state.routines]);
  const resolveRoutineName = (id: string) => routineNames.get(id);
  const resolveSkillName = (id: string) => {
    const sk = resolveSkill(id);
    if (!sk) return undefined;
    return [skillName(sk), sk.nameEn, sk.nameIt].filter((v): v is string => Boolean(v));
  };

  const daySummary = useMemo(
    () => summarizeDayPlan(effectiveRest ? { date, isRest: true, sessions: [] } : dayPlan, allAttempts, apparatusList, resolveRoutineName, resolveSkillName),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dayPlan, effectiveRest, date, allAttempts, apparatusList, routineNames],
  );

  const weekSummary = useMemo(
    () => aggregateWeekPlan(weekStart, state.dayPlans, weekMeta, allAttempts, apparatusList, {
      conditioningLogs: state.conditioningLogs,
      resolveRoutineName,
      resolveSkillName,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weekStart, state.dayPlans, weekMeta, allAttempts, apparatusList, state.conditioningLogs, routineNames],
  );

  const weekPct = weekSummary.totalRepsTarget > 0
    ? Math.min(100, Math.round((weekSummary.totalRepsDone / weekSummary.totalRepsTarget) * 100))
    : 0;

  return (
    <section className="kh-card overflow-hidden" data-tone="HB" data-no-swipe>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[3.5rem] w-full items-center gap-2.5 px-3.5 py-2.5 text-left"
      >
        <span className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" data-tone-ink>
          <CalendarRange size={16} />
        </span>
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
            {weekSummary.totalRepsTarget > 0 ? (
              <span>{fmt(t.training.weekReps, { done: weekSummary.totalRepsDone, target: weekSummary.totalRepsTarget })}</span>
            ) : !effectiveRest && daySummary.repsTarget === 0 && daySummary.tasksTotal === 0 ? (
              <span>{t.training.noPlanSet}</span>
            ) : null}
          </span>
        </span>
        <ChevronDown size={18} className={cn('flex-none text-muted transition-transform duration-200', open && 'rotate-180')} />
      </button>

      <Collapse open={open}>
        <div className="space-y-3 border-t border-line px-3.5 pb-3.5 pt-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-inset p-2.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted">{t.common.today}</div>
              <div className="mt-1 text-base font-extrabold tabular-nums">
                {effectiveRest ? t.plan.restDay : `${daySummary.repsDone}/${daySummary.repsTarget}`}
              </div>
              {!effectiveRest && daySummary.tasksTotal > 0 && (
                <div className="text-xs font-semibold text-muted tabular-nums">
                  {fmt(t.training.todayTasks, { done: daySummary.tasksDone, total: daySummary.tasksTotal })}
                </div>
              )}
            </div>
            <div className="rounded-2xl bg-inset p-2.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-muted">{t.stats.week}</div>
              <div className="mt-1 text-base font-extrabold tabular-nums">
                {weekSummary.totalRepsDone}/{weekSummary.totalRepsTarget}
              </div>
              <div className="text-xs font-semibold text-muted tabular-nums">
                {fmt(t.plan.scheduledSessionsCount, { n: weekSummary.scheduledSessions })}
              </div>
            </div>
          </div>

          {weekSummary.totalRepsTarget > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold text-muted tabular-nums">
                <span>{t.training.weeklyProgress}</span>
                <span>{weekPct}%</span>
              </div>
              <div className="kh-bar-track" data-tone="HB">
                <div className="kh-bar-fill" data-tone="HB" style={{ width: `${weekPct}%` }} />
              </div>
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
            <CalendarRange size={15} /> {t.training.openPlan}
          </button>
        </div>
      </Collapse>
    </section>
  );
}

/** Conditioning summary of the day (the dedicated Conditioning tab holds the full chronological list). */
function ConditioningDayTile({ date }: { date: string }) {
  const { state, t, isExpanded, toggleExpanded, openModal } = useApp();
  const logs = state.conditioningLogs.filter((log) => log.date === date).sort((a, b) => (a.loggedAt < b.loggedAt ? -1 : 1));
  const key = 'training:conditioning';
  return (
    <Tile tone="COND" icon={<Dumbbell size={21} />} code={t.nav.conditioning} label={t.nav.conditioning}
      expanded={isExpanded(key)} onToggle={() => toggleExpanded(key)} onAdd={() => openModal({ type: 'conditioning', date })} addLabel={t.cond.newTitle}
      summary={<span className={logs.length ? undefined : 'opacity-55'}>{logs.length === 1 ? t.training.session : logs.length ? fmt(t.training.sessions, { n: logs.length }) : t.training.noSessions}</span>}>
      {logs.length ? (
        <div className="space-y-1.5">{logs.map((log) => <ConditioningCard key={log.id} log={log} inner />)}</div>
      ) : <EmptyHint>{t.training.conditioningEmpty}</EmptyHint>}
    </Tile>
  );
}

/** Daily log: notes, wellness and training duration. Compact summary, expands to the editor. */
function DailyLogTile({ date }: { date: string }) {
  const { state, t, isExpanded, toggleExpanded, setExpanded } = useApp();
  const meta = state.dayMeta.find((entry) => entry.date === date);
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
    <Tile id="daily-log-tile" tone="DAILY" icon={<NotebookPen size={20} />} code={t.daily.title} label={t.daily.title}
      expanded={isExpanded(key)} onToggle={() => toggleExpanded(key)} onAdd={() => setExpanded(key, true)} addLabel={t.daily.open}
      summary={parts.length ? <span className="flex flex-wrap gap-x-2.5 gap-y-0.5">{parts.map((part) => <span key={part}>{part}</span>)}</span> : <span className="opacity-55">{t.daily.empty}</span>}>
      <DailyLogEditor date={date} />
    </Tile>
  );
}

/** Training tab (daily diary): date switcher, collapsible plan summary, planned order or all apparatus, and dock. */
export function TrainingView() {
  const { state, t, apparatusList, selectedDate, openModal, setExpanded, code, apparatusName, openPlanForDate } = useApp();
  const dayAttempts = useMemo(() => unifiedAttempts(state).filter((a) => a.date === selectedDate), [state, selectedDate]);
  const [showAll, setShowAll] = useState(false);

  const dayPlan = state.dayPlans.find((d) => d.date === selectedDate);
  const effectiveRest = dayPlan ? dayPlan.isRest : isWeekdayDefaultRest(state.settings, selectedDate);
  const hasActivePlan = Boolean(dayPlan && !effectiveRest && dayPlan.sessions.length > 0);

  const plannedApparatusSet = useMemo(() => {
    const set = new Set<Apparatus>();
    if (hasActivePlan && dayPlan) {
      for (const session of dayPlan.sessions) {
        for (const block of session.blocks) {
          if (block.kind === 'APPARATUS') set.add(block.apparatus);
        }
      }
    }
    return set;
  }, [hasActivePlan, dayPlan]);

  const loggedApparatusSet = useMemo(() => new Set(dayAttempts.map((a) => a.apparatus)), [dayAttempts]);

  // Auto-surface unplanned apparatus that already have attempts logged today.
  const unplannedLoggedApparatus = useMemo(
    () => apparatusList.filter((ap) => !plannedApparatusSet.has(ap) && loggedApparatusSet.has(ap)),
    [apparatusList, plannedApparatusSet, loggedApparatusSet],
  );

  const hiddenApparatus = useMemo(
    () => apparatusList.filter((ap) => !plannedApparatusSet.has(ap) && !loggedApparatusSet.has(ap)),
    [apparatusList, plannedApparatusSet, loggedApparatusSet],
  );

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
    if (button === 'CONDITIONING') {
      return [{ id: button, tone: 'COND', label: t.settings.CONDITIONING, icon: <Dumbbell size={21} />, onClick: () => openModal({ type: 'conditioning', date: selectedDate, dockId: button }) }];
    }
    if (!apparatusList.includes(button)) return [];
    return [{
      id: button, tone: button, label: fmt(t.training.logFor, { name: `${code(button)} · ${apparatusName(button)}` }),
      icon: <ApparatusIcon apparatus={button} size={21} />, onClick: () => openModal({ type: 'log', apparatus: button, date: selectedDate, dockId: button }),
    }];
  });

  return (
    <div className="anim-stagger space-y-2.5">
      <DayNavigator />
      <TrainingPlanSummaryCard date={selectedDate} />

      {effectiveRest ? (
        <>
          <section className="kh-tile flex items-center gap-3 px-4 py-3.5" data-tone="DAILY">
            <span className="kh-tile-icon" data-tone-ink><Moon size={20} /></span>
            <div className="min-w-0 flex-1">
              <div className="text-base font-extrabold" data-tone-ink>{t.plan.restDay}</div>
              <div className="text-xs font-semibold opacity-80">{t.training.restDayHint}</div>
            </div>
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => openPlanForDate(selectedDate)}>
              {t.training.openPlan}
            </button>
          </section>
          {unplannedLoggedApparatus.map((apparatus) => (
            <ApparatusDayTile key={apparatus} apparatus={apparatus} date={selectedDate} attempts={dayAttempts.filter((a) => a.apparatus === apparatus)} />
          ))}
        </>
      ) : hasActivePlan && dayPlan ? (
        <>
          {dayPlan.sessions.map((session) => (
            <div key={session.id} className="space-y-2">
              <div className="flex items-center justify-between px-1 pt-1">
                <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
                  {session.name} · {formatMinutes(session.durationMinutes)}
                </span>
              </div>
              {session.blocks.map((block) => {
                if (block.kind === 'APPARATUS') {
                  return (
                    <ApparatusDayTile
                      key={block.id}
                      apparatus={block.apparatus}
                      date={selectedDate}
                      attempts={dayAttempts.filter((a) => a.apparatus === block.apparatus)}
                      plannedBlock={block}
                      tileKey={`training:block:${block.id}`}
                    />
                  );
                }
                if (block.kind === 'CONDITIONING') {
                  return (
                    <PlannedConditioningTile
                      key={block.id}
                      date={selectedDate}
                      sessionId={session.id}
                      block={block}
                      dayPlan={dayPlan}
                    />
                  );
                }
                return (
                  <PlannedChecklistTile
                    key={block.id}
                    sessionId={session.id}
                    block={block}
                    dayPlan={dayPlan}
                  />
                );
              })}
            </div>
          ))}
          {unplannedLoggedApparatus.map((apparatus) => (
            <ApparatusDayTile key={apparatus} apparatus={apparatus} date={selectedDate} attempts={dayAttempts.filter((a) => a.apparatus === apparatus)} />
          ))}
        </>
      ) : (
        apparatusList.map((apparatus) => (
          <ApparatusDayTile key={apparatus} apparatus={apparatus} date={selectedDate} attempts={dayAttempts.filter((a) => a.apparatus === apparatus)} />
        ))
      )}

      <ConditioningDayTile date={selectedDate} />
      <DailyLogTile date={selectedDate} />

      {(effectiveRest || hasActivePlan) && hiddenApparatus.length > 0 && (
        <div className="space-y-2.5">
          {showAll && hiddenApparatus.map((apparatus) => (
            <ApparatusDayTile key={apparatus} apparatus={apparatus} date={selectedDate} attempts={dayAttempts.filter((a) => a.apparatus === apparatus)} />
          ))}
          <button
            type="button"
            className="kh-btn pressable w-full"
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? <EyeOff size={16} /> : <Eye size={16} />}
            {showAll ? t.training.hideUnplanned : fmt(t.training.showAllApparatus, { n: hiddenApparatus.length })}
          </button>
        </div>
      )}

      <ActionDock tab="training" label={t.training.dock} actions={actions} />
    </div>
  );
}
