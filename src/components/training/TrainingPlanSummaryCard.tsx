import { ArrowRight, CalendarDays, ChevronDown, NotebookPen } from 'lucide-react';
import { useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { useTileExpanded } from '../../utils/expandedStore';
import { upsertDayPlan } from '../../context/actions';
import { isWeekdayDefaultRest } from '../../context/appStorage';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, DayPlan, PlannedBlock, PrepIconId } from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { parseNoteLines } from '../../utils/coachScheduleSplit';
import { formatMinutes } from '../../utils/dates';
import {
  aggregateWeekPlan, allocateApparatusSessionProgress, summarizeDayPlan, weekDaysOf, weekStartOf,
} from '../../utils/planning';
import { createPlanNameResolvers } from '../../utils/planResolvers';
import { getVisibleDailyNotesForDate } from '../../utils/notes';
import { scrollToTileTop, suppressNextExpandScroll } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { PrepIcon } from '../common/PrepIcon';
import { Tile } from '../common/Tile';
import { DailyLogEditor } from './DailyLogEditor';
import { TaskCheckBox } from '../common/TaskCheckBox';

const EMPTY_ATTEMPTS: UAttempt[] = [];

/** Collapsible Training plan recap card at the top (expanded by default). */
export function TrainingPlanSummaryCard({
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
  const {
    state, mutate, t, lang, apparatusList, openPlanForDate, resolveSkill, skillName,
    apparatusName, setExpanded, dayPlanByDate, trainingPlanSummaryOpen: open, setTrainingPlanSummaryOpen: setOpen,
    groupSessionView,
  } = useApp();
  const readOnlyPlan = Boolean(groupSessionView?.readOnlyPlan);
  const coachBlockMeta = groupSessionView?.coachBlockMeta;

  const mondayFirst = state.settings.weekStartsOnMonday;
  const weekStart = weekStartOf(date, mondayFirst);
  const dayPlan = dayPlanByDate.get(date);
  const effectiveRest = dayPlan ? dayPlan.isRest : (readOnlyPlan ? false : isWeekdayDefaultRest(state.settings, date));
  const weekMeta = state.weekPlans.find((w) => w.weekStart === weekStart);

  const { byDate } = getAttemptIndex(state);
  const dayAttempts = byDate.get(date) ?? EMPTY_ATTEMPTS;
  const weekAttempts = useMemo(
    () => weekDaysOf(weekStart).flatMap((d) => byDate.get(d) ?? EMPTY_ATTEMPTS),
    [byDate, weekStart],
  );
  const { resolveRoutineName, resolveSkillName } = useMemo(
    () => createPlanNameResolvers(state.routines, resolveSkill, skillName),
    [state.routines, resolveSkill, skillName],
  );

  const daySummary = useMemo(
    () => summarizeDayPlan(effectiveRest ? { date, isRest: true, sessions: [] } : dayPlan, dayAttempts, apparatusList, resolveRoutineName, resolveSkillName),
    [dayPlan, effectiveRest, date, dayAttempts, apparatusList, resolveRoutineName, resolveSkillName],
  );

  const weekSummary = useMemo(
    () => aggregateWeekPlan(weekStart, dayPlanByDate, weekMeta, weekAttempts, apparatusList, {
      prepLogs: state.prepLogs,
      resolveRoutineName,
      resolveSkillName,
    }),
    [weekStart, dayPlanByDate, weekMeta, weekAttempts, apparatusList, state.prepLogs, resolveRoutineName, resolveSkillName],
  );

  const activeSessions = useMemo(
    () => (!effectiveRest && dayPlan ? dayPlan.sessions.filter((s) => s.blocks.length > 0) : []),
    [effectiveRest, dayPlan],
  );

  const sessionProgressByApparatus = useMemo(() => {
    const byAp = new Map<Apparatus, Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'APPARATUS' }> }>>();
    for (const sess of activeSessions) {
      for (const b of sess.blocks) {
        if (b.kind !== 'APPARATUS') continue;
        const list = byAp.get(b.apparatus);
        if (list) list.push({ sessionId: sess.id, block: b });
        else byAp.set(b.apparatus, [{ sessionId: sess.id, block: b }]);
      }
    }
    const progress = new Map<Apparatus, { routines: Map<string, number>; skills: Map<string, number> }>();
    for (const [ap, entries] of byAp) {
      progress.set(ap, allocateApparatusSessionProgress(entries, dayAttempts, ap, date, resolveRoutineName, resolveSkillName));
    }
    return progress;
  }, [activeSessions, dayAttempts, date, resolveRoutineName, resolveSkillName]);

  const weeklyAnytimeItems = useMemo(() => {
    if (readOnlyPlan) return [];
    const items: Array<
      | { kind: 'APPARATUS'; key: string; apparatus: Apparatus; label: string; left: number; done: boolean }
      | { kind: 'PREP'; key: string; categoryId: string; tone: string; icon: PrepIconId; label: string; left: number; done: boolean }
    > = [];
    for (const apRollup of weekSummary.byApparatus) {
      for (const r of apRollup.routines) {
        if (r.extra > 0 || r.weeklyOnlyId) {
          const left = Math.max(0, r.weeklyTarget - r.done);
          items.push({ kind: 'APPARATUS', key: `r:${r.key}`, apparatus: apRollup.apparatus, label: r.target.label, left, done: left === 0 });
        }
      }
      for (const s of apRollup.skills) {
        if (s.extra > 0 || s.weeklyOnlyId) {
          const left = Math.max(0, s.weeklyTarget - s.done);
          items.push({ kind: 'APPARATUS', key: `s:${s.key}`, apparatus: apRollup.apparatus, label: s.target.label, left, done: left === 0 });
        }
      }
    }
    for (const catRollup of weekSummary.byPrepCategory) {
      const cat = state.prepCategories.find((c) => c.id === catRollup.categoryId);
      const tone = cat?.tone ?? 'COND';
      const icon = cat?.icon ?? 'DUMBBELL';
      for (const plan of catRollup.plans) {
        const left = Math.max(0, plan.target - plan.done);
        items.push({
          kind: 'PREP',
          key: `p:${catRollup.categoryId}:${plan.id}`,
          categoryId: catRollup.categoryId,
          tone,
          icon,
          label: plan.label,
          left,
          done: left === 0,
        });
      }
    }
    return items;
  }, [readOnlyPlan, weekSummary, state.prepCategories]);

  const patchBlock = (sessionId: string, blockId: string, updater: (b: PlannedBlock) => PlannedBlock) => {
    if (!dayPlan || readOnlyPlan) return;
    const nextPlan: DayPlan = {
      ...dayPlan,
      sessions: dayPlan.sessions.map((sess) => (sess.id === sessionId
        ? { ...sess, blocks: sess.blocks.map((b) => (b.id === blockId ? updater(b) : b)) }
        : sess)),
    };
    mutate((s) => upsertDayPlan(s, nextPlan));
  };

  const jumpToApparatus = (apparatus: Apparatus) => {
    onRevealHidden?.();
    suppressNextExpandScroll(400);
    setExpanded(`training:${apparatus}`, true);
    onRequestScroll?.(`apparatus-tile-${apparatus}`);
  };

  const jumpToPrepCategory = (categoryId: string) => {
    onRevealHidden?.();
    suppressNextExpandScroll(400);
    setExpanded(`training:prep:${categoryId}`, true);
    onRequestScroll?.(`prep-cat-${categoryId}`);
  };

  const jumpToBlock = (block: PlannedBlock) => {
    if (block.kind === 'APPARATUS') {
      jumpToApparatus(block.apparatus);
      return;
    }
    jumpToPrepCategory(block.categoryId);
  };

  const totalCoachBlocks = useMemo(
    () => activeSessions.reduce((sum, s) => sum + s.blocks.length, 0),
    [activeSessions],
  );

  if (effectiveRest || (activeSessions.length === 0 && weeklyAnytimeItems.length === 0)) {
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
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={cn('flex w-full items-center text-left', isHalf ? 'min-h-[3.75rem] gap-2 px-2.5 py-2.5' : 'min-h-[3.5rem] gap-2.5 px-3.5 py-2.5')}
      >
        <span className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" data-tone-ink>
          <CalendarDays size={16} />
        </span>
        {isHalf ? (
          <span className="min-w-0 flex-1 truncate text-xs font-extrabold tabular-nums">
            {readOnlyPlan
              ? `${totalCoachBlocks}`
              : daySummary.tasksTotal > 0
                ? `${daySummary.tasksDone}/${daySummary.tasksTotal}`
                : daySummary.repsTarget > 0
                  ? `${daySummary.repsDone}/${daySummary.repsTarget}`
                  : t.training.planSummaryTitle}
          </span>
        ) : (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-extrabold">{t.training.planSummaryTitle}</span>
            {readOnlyPlan ? (
              totalCoachBlocks > 0 && (
                <span className="mt-0.5 block text-xs font-semibold text-muted tabular-nums">
                  {totalCoachBlocks} {t.coach.training.blocksCount}
                </span>
              )
            ) : (daySummary.repsTarget > 0 || daySummary.tasksTotal > 0) && (
              <span className="mt-0.5 flex flex-wrap gap-x-2.5 text-xs font-semibold text-muted tabular-nums">
                {daySummary.repsTarget > 0 && (
                  <span>{fmt(t.training.todayReps, { done: daySummary.repsDone, target: daySummary.repsTarget })}</span>
                )}
                {daySummary.tasksTotal > 0 && (
                  <span>{fmt(t.training.todayTasks, { done: daySummary.tasksDone, total: daySummary.tasksTotal })}</span>
                )}
              </span>
            )}
          </span>
        )}
        {!isHalf && <ChevronDown size={15} className={cn('flex-none text-muted/60 transition-transform duration-200', open && 'rotate-180')} />}
      </button>

      <Collapse open={open}>
        <div className="space-y-3 border-t border-line px-3.5 pb-3.5 pt-3">
          {activeSessions.length > 0 && (
            <div className="space-y-2">
              {activeSessions.map((session) => (
                <div key={session.id} className="space-y-1.5">
                  {activeSessions.length > 1 && (
                    <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-muted">{session.name}</div>
                  )}
                  {session.blocks.map((block) => {
                    if (block.kind === 'APPARATUS') {
                      const apProg = sessionProgressByApparatus.get(block.apparatus);
                      const rTarget = block.routines.reduce((s, r) => s + r.target, 0);
                      const sTarget = block.skills.reduce((s, sk) => s + sk.target, 0);
                      const rDone = block.routines.reduce((s, r) => s + Math.min(r.target, apProg?.routines.get(`${session.id}:${block.id}:${r.id}`) ?? 0), 0);
                      const sDone = block.skills.reduce((s, sk) => s + Math.min(sk.target, apProg?.skills.get(`${session.id}:${block.id}:${sk.id}`) ?? 0), 0);
                      const hasTargets = rTarget + sTarget > 0;
                      const allMet = hasTargets && rDone >= rTarget && sDone >= sTarget;
                      const checked = Boolean(block.done) || allMet;
                      const meta = coachBlockMeta?.[block.id];
                      const noteLines = readOnlyPlan ? parseNoteLines(meta?.notes) : [];
                      const parts: string[] = [];
                      if (meta?.startTime && meta?.endTime) parts.push(`${meta.startTime}–${meta.endTime}`);
                      if (rTarget > 0) parts.push(`${t.short.R} ${rDone}/${rTarget}`);
                      if (sTarget > 0) parts.push(`${t.short.S} ${sDone}/${sTarget}`);
                      if (!parts.length || (parts.length === 1 && meta?.startTime)) parts.push(formatMinutes(block.minutes));

                      if (readOnlyPlan) {
                        const customTitle = meta?.title?.trim();
                        const apLabel = apparatusName(block.apparatus);
                        return (
                          <button
                            key={block.id}
                            type="button"
                            onClick={() => jumpToBlock(block)}
                            aria-label={apLabel}
                            className="pressable block w-full rounded-2xl bg-inset px-3 py-2.5 text-left transition-colors hover:bg-hover"
                          >
                            <span className="flex items-center gap-2.5">
                              <span data-tone={block.apparatus} className="grid size-8 flex-none place-items-center rounded-xl bg-tone text-tone-ink" data-tone-ink>
                                <ApparatusIcon apparatus={block.apparatus} size={17} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block break-words whitespace-normal text-sm font-extrabold leading-snug text-ink">
                                  {apLabel}
                                  {customTitle && customTitle !== apLabel ? ` · ${customTitle}` : ''}
                                </span>
                                <span className="block text-xs font-semibold text-muted tabular-nums">
                                  {parts.join(' · ')}
                                </span>
                              </span>
                              <ArrowRight size={15} className="flex-none text-muted" aria-hidden="true" />
                            </span>
                            {noteLines.length > 0 && (
                              <span className="mt-2 block space-y-1 border-t border-line/60 pt-2">
                                {noteLines.map((line, idx) => (
                                  <span key={idx} className="flex items-baseline gap-1.5 text-xs font-semibold leading-snug text-ink/90">
                                    <span className="flex-none font-extrabold text-muted tabular-nums">{idx + 1}.</span>
                                    <span className="min-w-0 flex-1 break-words whitespace-normal">{line}</span>
                                  </span>
                                ))}
                              </span>
                            )}
                          </button>
                        );
                      }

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
                    const meta = coachBlockMeta?.[block.id];
                    const noteLines = readOnlyPlan ? parseNoteLines(meta?.notes) : [];

                    if (readOnlyPlan) {
                      const timeParts = [
                        meta?.startTime && meta?.endTime ? `${meta.startTime}–${meta.endTime}` : null,
                        t.prep.modes[block.mode],
                        formatMinutes(block.durationMinutes),
                      ].filter(Boolean).join(' · ');

                      return (
                        <button
                          key={block.id}
                          type="button"
                          onClick={() => jumpToBlock(block)}
                          aria-label={title}
                          className="pressable block w-full rounded-2xl bg-inset px-3 py-2.5 text-left transition-colors hover:bg-hover"
                        >
                          <span className="flex items-center gap-2.5">
                            <span data-tone={tone} className="grid size-8 flex-none place-items-center rounded-xl bg-tone text-tone-ink" data-tone-ink>
                              <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={17} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block break-words whitespace-normal text-sm font-extrabold leading-snug text-ink">
                                {title}
                              </span>
                              <span className="block break-words whitespace-normal text-xs font-semibold text-muted tabular-nums">
                                {timeParts}
                              </span>
                            </span>
                            <ArrowRight size={15} className="flex-none text-muted" aria-hidden="true" />
                          </span>
                          {noteLines.length > 0 && (
                            <span className="mt-2 block space-y-1 border-t border-line/60 pt-2">
                              {noteLines.map((line, idx) => (
                                <span key={idx} className="flex items-baseline gap-1.5 text-xs font-semibold leading-snug text-ink/90">
                                  <span className="flex-none font-extrabold text-muted tabular-nums">{idx + 1}.</span>
                                  <span className="min-w-0 flex-1 break-words whitespace-normal">{line}</span>
                                </span>
                              ))}
                            </span>
                          )}
                        </button>
                      );
                    }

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
                              {meta?.startTime && meta?.endTime ? `${meta.startTime}–${meta.endTime} · ` : ''}{t.prep.modes[block.mode]} · {block.durationMinutes} {t.common.min}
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
          )}

          {weeklyAnytimeItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-muted">{t.training.planThisWeek}</div>
              {weeklyAnytimeItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => (item.kind === 'APPARATUS' ? jumpToApparatus(item.apparatus) : jumpToPrepCategory(item.categoryId))}
                  className="pressable flex w-full items-center gap-2 rounded-2xl bg-inset px-2.5 py-1.5 text-left hover:bg-hover"
                >
                  <TaskCheckBox checked={item.done} />
                  {item.kind === 'APPARATUS' ? (
                    <span
                      className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                      data-tone={item.apparatus}
                      data-tone-ink
                      aria-label={apparatusName(item.apparatus)}
                      title={apparatusName(item.apparatus)}
                    >
                      <ApparatusIcon apparatus={item.apparatus} size={13} />
                    </span>
                  ) : (
                    <span
                      className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                      data-tone={item.tone}
                      data-tone-ink
                    >
                      <PrepIcon id={item.icon} size={13} />
                    </span>
                  )}
                  <span className={cn('min-w-0 flex-1 truncate text-xs font-bold', item.done && 'line-through opacity-65')}>{item.label}</span>
                  <span className="flex-none text-xs font-extrabold tabular-nums text-muted">
                    {item.done ? t.common.done : fmt(t.training.planLeftCount, { n: item.left })}
                  </span>
                </button>
              ))}
            </div>
          )}

          {!readOnlyPlan && (
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-size="sm"
              data-variant="tone"
              data-tone="HB"
              onClick={() => openPlanForDate(date)}
            >
              <CalendarDays size={15} /> {t.training.openPlan}
            </button>
          )}
        </div>
      </Collapse>
    </section>
  );
}

/** Daily log: notes, wellness and training duration. Compact summary, expands to the editor. */
export function DailyLogTile({
  date,
  compact = false,
  spanFull = false,
  expandedOverride,
  onToggleOverride,
}: {
  date: string;
  compact?: boolean;
  spanFull?: boolean;
  expandedOverride?: boolean;
  onToggleOverride?: () => void;
}) {
  const { state, t, toggleExpanded, setExpanded, dayMetaByDate } = useApp();
  const meta = dayMetaByDate.get(date);
  const key = 'training:daily';
  const tileExpanded = useTileExpanded(key);
  const expanded = expandedOverride ?? tileExpanded;
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const visibleNotes = useMemo(
    () => getVisibleDailyNotesForDate(state.dayMeta, date),
    [state.dayMeta, date],
  );
  const pinnedCount = visibleNotes.filter((n) => n.pinned).length;
  const dayOnlyCount = visibleNotes.filter((n) => !n.pinned && n.date === date).length;
  const noteSummaryParts: string[] = [];
  if (pinnedCount > 0) {
    noteSummaryParts.push(fmt(t.common.pinnedShort, { n: pinnedCount }));
  }
  if (dayOnlyCount > 0) {
    noteSummaryParts.push(
      pinnedCount > 0
        ? fmt(t.common.todayShort, { n: dayOnlyCount })
        : dayOnlyCount === 1
          ? t.coach.training.oneNote
          : fmt(t.coach.training.notesCount, { n: dayOnlyCount }),
    );
  }
  const perApparatus = Object.values(meta?.apparatusDurations ?? {}).reduce((sum, minutes) => sum + (minutes ?? 0), 0);
  const minutes = meta?.totalDurationMinutes ?? (perApparatus || undefined);
  const parts = [
    meta?.energyBefore !== undefined && `${t.daily.energyShort} ${meta.energyBefore}`,
    meta?.satisfaction !== undefined && `${t.daily.satisfactionShort} ${meta.satisfaction}`,
    meta?.soreness !== undefined && `${t.daily.sorenessShort} ${meta.soreness}`,
    minutes !== undefined && formatMinutes(minutes),
    ...noteSummaryParts,
  ].filter(Boolean) as string[];
  const isEmpty = parts.length === 0;
  const handleQuickAddNote = () => {
    if (!expanded) {
      if (onToggleOverride) onToggleOverride();
      else setExpanded(key, true);
    }
    window.setTimeout(() => {
      scrollToTileTop(document.getElementById('daily-log-tile'));
      noteInputRef.current?.focus();
    }, 160);
  };
  return (
    <Tile
      id="daily-log-tile"
      tone="DAILY"
      icon={<NotebookPen size={20} />}
      code={t.daily.title}
      label={t.daily.title}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      expanded={expanded}
      onToggle={onToggleOverride ?? (() => toggleExpanded(key))}
      onAdd={handleQuickAddNote}
      addLabel={t.daily.addNote}
      compactSummary={isEmpty ? t.daily.empty : parts.slice(0, 2).join(' · ')}
      summary={isEmpty ? t.daily.empty : <span className="flex flex-wrap gap-x-2.5 gap-y-0.5">{parts.map((part) => <span key={part}>{part}</span>)}</span>}
    >
      <DailyLogEditor date={date} noteInputRef={noteInputRef} />
    </Tile>
  );
}
