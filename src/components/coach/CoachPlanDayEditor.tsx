import { Clock, Plus, Repeat, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { normalizeCoachSettings } from '../../context/appStorage';
import { apparatusForCoachDiscipline } from '../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type {
  Apparatus,
  CoachAthlete,
  CoachGroup,
  CoachInjury,
  CoachPlannedBlock,
  CoachPlannedSession,
  PrepCategory,
} from '../../types';
import { resolveGroupDefaultSessions } from '../../utils/coachGroups';
import {
  addMinutesToTime,
  computeBlockMinutes,
  formatTimeMinutes,
  parseTimeMinutes,
  recalculateCoachSessionBlocks,
  reorderCoachSessionBlocks,
  type EffectiveAthleteDay,
  type EffectiveGroupDay,
} from '../../utils/coachSchedule';
import { getBlockSubgroupLanes } from '../../utils/coachScheduleSplit';
import { formatMinutes, weekdayKeyOf } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { PrepIcon } from '../common/PrepIcon';
import { DurationKeypadModal, TimeKeypadModal } from '../common/TimeKeypadModal';
import { PlanBlockBuilder, type PlanBuilderAddedItem } from '../plan/PlanBlockBuilder';
import { CoachSessionBlocks } from './CoachPlanBlockList';

export interface CoachPlanDayEditorProps {
  group: CoachGroup;
  athlete?: CoachAthlete;
  date: string;
  sessions: CoachPlannedSession[];
  daySource?: EffectiveGroupDay['source'];
  athleteSource?: EffectiveAthleteDay['source'];
  activeInjuries?: CoachInjury[];
  canResetOverride?: boolean;
  /** @deprecated Use `canResetOverride` + `daySource`. Kept for backward compatibility. */
  isOverride?: boolean;
  expandedBlockId: string | null;
  onToggleBlock: (blockId: string) => void;
  onExpandBlock: (blockId: string) => void;
  onSaveSessions: (nextSessions: CoachPlannedSession[]) => void;
  onSetAsRecurring?: () => void;
  onResetToRecurring: () => void;
  onResetToGroup?: () => void;
  /** @deprecated Unused after override-only redesign. */
  onApplyToRecurring?: () => void;
  /** @deprecated Unused after inline Split A redesign. */
  onOpenBlockModal?: (sessionId: string, blockId: string) => void;
  onNextBlock?: (nextBlockId: string) => void;
  onFinishDay?: () => void;
  registerBlockEl?: (blockId: string) => (el: HTMLElement | null) => void;
}

export function CoachPlanDayEditor({
  group,
  athlete,
  date,
  sessions,
  daySource,
  athleteSource,
  activeInjuries,
  canResetOverride,
  isOverride,
  expandedBlockId,
  onToggleBlock,
  onExpandBlock,
  onSaveSessions,
  onSetAsRecurring,
  onResetToRecurring,
  onResetToGroup,
  onNextBlock,
  onFinishDay,
  registerBlockEl,
}: CoachPlanDayEditorProps) {
  const { state, t, lang, code } = useApp();
  const [draftSessions, setDraftSessions] = useState<CoachPlannedSession[]>(() => {
    const defaults = resolveGroupDefaultSessions(group, weekdayKeyOf(date));
    if (defaults.length > 0) {
      return defaults.map((s) => ({ ...s, id: uid() }));
    }
    return [
      {
        id: uid(),
        groupId: group.id,
        placeId: group.defaultPlaceId,
        startTime: group.startTime,
        endTime: group.endTime,
        name: group.name,
        isRest: false,
        blocks: [],
      },
    ];
  });
  const [editingTimeSessionId, setEditingTimeSessionId] = useState<string | null>(null);
  const [editingDurationSessionId, setEditingDurationSessionId] = useState<string | null>(null);
  const [builderOpenMap, setBuilderOpenMap] = useState<Record<string, boolean>>({});

  const effectiveCanReset = canResetOverride ?? Boolean(isOverride);
  const isDraft = sessions.length === 0;
  const effectiveSessions: CoachPlannedSession[] = isDraft ? draftSessions : sessions;

  const commitSessions = (nextSessions: CoachPlannedSession[]) => {
    const hasAnyBlocks = nextSessions.some((s) => s.blocks.length > 0);
    if (isDraft && !hasAnyBlocks && nextSessions.length <= 1) {
      setDraftSessions(nextSessions);
      return;
    }
    onSaveSessions(nextSessions);
  };

  const apparatusList = useMemo(
    () => apparatusForCoachDiscipline(athlete ? athlete.discipline : group.discipline),
    [athlete, group.discipline],
  );
  const prepCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);
  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const personMap = useMemo(() => new Map(state.coachPeople.map((p) => [p.id, p])), [state.coachPeople]);
  const orderedPrepPlans = useMemo(() => {
    const active = state.prepPlans.filter((p) => !p.isArchived);
    return [...active].sort((a, b) => {
      const aMatch = a.groupIds?.includes(group.id) ? 0 : 1;
      const bMatch = b.groupIds?.includes(group.id) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.name.localeCompare(b.name);
    });
  }, [state.prepPlans, group.id]);

  const defaultBlockMinutes = normalizeCoachSettings(state.settings.coach).defaultBlockMinutes;
  const tapBehavior = state.settings.planBlockTapBehavior ?? 'ADD';
  const allBlockIdsInDay = effectiveSessions.flatMap((s) => s.blocks.map((b) => b.id));

  const addSession = () => {
    const baseSessions = effectiveSessions.length === 1 && (!effectiveSessions[0].name || effectiveSessions[0].name === group.name)
      ? [{ ...effectiveSessions[0], name: fmt(t.plan.trainingSessionN, { n: 1 }) }]
      : effectiveSessions;
    commitSessions([
      ...baseSessions,
      {
        id: uid(),
        groupId: group.id,
        placeId: group.defaultPlaceId,
        startTime: group.startTime,
        endTime: group.endTime,
        name: fmt(t.plan.trainingSessionN, { n: baseSessions.length + 1 }),
        isRest: false,
        blocks: [],
      },
    ]);
  };

  const removeSession = (session: CoachPlannedSession) => {
    const prevSessions = effectiveSessions;
    commitSessions(effectiveSessions.filter((s) => s.id !== session.id));
    offerRemovalUndo(() => onSaveSessions(prevSessions), { label: t.common.deleted });
  };

  const patchSession = (sessionId: string, patch: Partial<CoachPlannedSession>) => {
    commitSessions(effectiveSessions.map((s) => (s.id === sessionId ? { ...s, ...patch } : s)));
  };

  const nextEndTimeForBlocks = (session: CoachPlannedSession, nextBlocks: CoachPlannedBlock[]): string =>
    session.isDurationManual
      ? session.endTime
      : (nextBlocks.length > 0 ? nextBlocks[nextBlocks.length - 1].endTime : session.endTime);

  const updateSessionStartTime = (session: CoachPlannedSession, newStartTime: string) => {
    const anchorStart = parseTimeMinutes(newStartTime);
    const prevSessionMinutes = Math.max(5, computeBlockMinutes(session.startTime, session.endTime));
    if (session.blocks.length > 0) {
      const nextBlocks = recalculateCoachSessionBlocks(session.blocks, anchorStart);
      const nextEnd = session.isDurationManual
        ? addMinutesToTime(newStartTime, prevSessionMinutes)
        : nextBlocks[nextBlocks.length - 1].endTime;
      patchSession(session.id, {
        startTime: newStartTime,
        endTime: nextEnd,
        blocks: nextBlocks,
      });
    } else {
      patchSession(session.id, {
        startTime: newStartTime,
        endTime: addMinutesToTime(newStartTime, prevSessionMinutes),
      });
    }
  };

  const removeLastMatchingBlock = (
    session: CoachPlannedSession,
    predicate: (b: CoachPlannedBlock) => boolean,
  ): boolean => {
    let idx = -1;
    for (let i = session.blocks.length - 1; i >= 0; i -= 1) {
      if (predicate(session.blocks[i])) {
        idx = i;
        break;
      }
    }
    if (idx < 0) return false;
    const prevSessions = effectiveSessions;
    const remaining = session.blocks.filter((_, i) => i !== idx);
    const nextBlocks = remaining.length > 0
      ? recalculateCoachSessionBlocks(remaining, parseTimeMinutes(session.startTime))
      : [];
    patchSession(session.id, {
      blocks: nextBlocks,
      endTime: nextEndTimeForBlocks(session, nextBlocks),
    });
    offerRemovalUndo(() => onSaveSessions(prevSessions), { label: t.common.deleted });
    return true;
  };

  const handleTapApparatus = (session: CoachPlannedSession, ap: Apparatus) => {
    setBuilderOpenMap((prev) => ({ ...prev, [session.id]: true }));
    if (tapBehavior === 'TOGGLE') {
      const removed = removeLastMatchingBlock(
        session,
        (b) => !b.splitBySubgroup && b.kind === 'APPARATUS' && b.activity === ap,
      );
      if (removed) return;
    }
    const lastEnd = session.blocks.length > 0 ? session.blocks[session.blocks.length - 1].endTime : session.startTime;
    const endTime = formatTimeMinutes(parseTimeMinutes(lastEnd) + defaultBlockMinutes);
    const created: CoachPlannedBlock = {
      id: uid(),
      kind: 'APPARATUS',
      startTime: lastEnd,
      endTime,
      minutes: defaultBlockMinutes,
      splitBySubgroup: false,
      activity: ap,
    };
    const nextBlocks = [...session.blocks, created];
    patchSession(session.id, {
      blocks: nextBlocks,
      endTime: nextEndTimeForBlocks(session, nextBlocks),
    });
  };

  const handleTapPrep = (session: CoachPlannedSession, cat: PrepCategory) => {
    setBuilderOpenMap((prev) => ({ ...prev, [session.id]: true }));
    if (tapBehavior === 'TOGGLE') {
      const removed = removeLastMatchingBlock(
        session,
        (b) => !b.splitBySubgroup && b.kind === 'PREP' && b.activity === cat.id,
      );
      if (removed) return;
    }
    const created: CoachPlannedBlock = {
      id: uid(),
      kind: 'PREP',
      startTime: session.startTime,
      endTime: formatTimeMinutes(parseTimeMinutes(session.startTime) + defaultBlockMinutes),
      minutes: defaultBlockMinutes,
      splitBySubgroup: false,
      activity: cat.id,
      title: prepCategoryName(cat, lang),
    };
    const rawBlocks = cat.id === 'warmup' ? [created, ...session.blocks] : [...session.blocks, created];
    const nextBlocks = recalculateCoachSessionBlocks(rawBlocks, parseTimeMinutes(session.startTime));
    patchSession(session.id, {
      blocks: nextBlocks,
      endTime: nextEndTimeForBlocks(session, nextBlocks),
    });
  };

  const deleteBlockById = (session: CoachPlannedSession, blockId: string) => {
    const prevSessions = effectiveSessions;
    const remaining = session.blocks.filter((b) => b.id !== blockId);
    const nextBlocks = remaining.length > 0
      ? recalculateCoachSessionBlocks(remaining, parseTimeMinutes(session.startTime))
      : [];
    patchSession(session.id, {
      blocks: nextBlocks,
      endTime: nextEndTimeForBlocks(session, nextBlocks),
    });
    offerRemovalUndo(() => onSaveSessions(prevSessions), { label: t.common.deleted });
  };

  const updateBlockInSession = (session: CoachPlannedSession, nextBlock: CoachPlannedBlock, recalculate = false) => {
    const mapped = session.blocks.map((b) => (b.id === nextBlock.id ? nextBlock : b));
    const nextBlocks = recalculate
      ? recalculateCoachSessionBlocks(mapped, parseTimeMinutes(session.startTime))
      : mapped;
    patchSession(session.id, {
      blocks: nextBlocks,
      endTime: nextEndTimeForBlocks(session, nextBlocks),
    });
  };

  const editingTimeSession = editingTimeSessionId
    ? effectiveSessions.find((s) => s.id === editingTimeSessionId)
    : undefined;
  const editingDurationSession = editingDurationSessionId
    ? effectiveSessions.find((s) => s.id === editingDurationSessionId)
    : undefined;
  const isMultiSession = effectiveSessions.length >= 2;
  const scopeTag = athlete
    ? athleteSource === 'ATHLETE_OVERRIDE'
      ? { label: t.coach.plan.thisWeekTag, tone: group.tone as string | undefined }
      : athleteSource === 'ATHLETE_RECURRING'
        ? { label: t.coach.plan.recurringTag, tone: undefined }
        : { label: fmt(t.coach.plan.fromGroupTag, { name: group.name }), tone: undefined }
    : daySource === 'OVERRIDE'
      ? { label: t.coach.plan.thisWeekTag, tone: group.tone as string | undefined }
      : daySource === 'RECURRING'
        ? { label: t.coach.plan.recurringTag, tone: undefined }
        : daySource === 'PREVIOUS_WEEK'
          ? { label: t.coach.plan.fromPrevWeekTag, tone: undefined }
          : null;

  const canShowSetAsRecurring = athlete
    ? !group.isTemporary && athleteSource !== 'ATHLETE_RECURRING' && Boolean(onSetAsRecurring)
    : !group.isTemporary && Boolean(scopeTag) && daySource !== 'RECURRING' && Boolean(onSetAsRecurring);
  const canShowResetToGroup = Boolean(
    athlete &&
      (athleteSource === 'ATHLETE_OVERRIDE' || athleteSource === 'ATHLETE_RECURRING') &&
      onResetToGroup,
  );
  const canShowResetToRecurring = !athlete && Boolean(scopeTag) && effectiveCanReset;

  return (
    <div className="space-y-3">
      {/* Expanded day scope bar */}
      {scopeTag && (
        <div className="flex flex-wrap items-center gap-2">
          {scopeTag && (
            <span className="kh-tag" data-tone={scopeTag.tone}>{scopeTag.label}</span>
          )}
          {canShowSetAsRecurring && onSetAsRecurring && (
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={onSetAsRecurring}>
              <Repeat size={13} /> {t.coach.plan.setAsRecurring}
            </button>
          )}
          {canShowResetToGroup && onResetToGroup && (
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={onResetToGroup}>
              <RotateCcw size={13} /> {t.coach.plan.resetToGroup}
            </button>
          )}
          {canShowResetToRecurring && (
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={onResetToRecurring}>
              <RotateCcw size={13} /> {t.coach.plan.resetToRecurring}
            </button>
          )}
        </div>
      )}

      {/* Per-session containers: flat for single session, carded for multi-session */}
      <div className="space-y-3">
        {effectiveSessions.map((session) => {
          const sessionMinutes = Math.max(5, computeBlockMinutes(session.startTime, session.endTime));
          const blocksSum = session.blocks.reduce((sum, b) => sum + b.minutes, 0);
          const showDurationSync = Boolean(
            session.isDurationManual && session.blocks.length > 0 && sessionMinutes !== blocksSum,
          );
          const builderOpen = builderOpenMap[session.id] ?? (session.blocks.length === 0);

          const apparatusCounts: Partial<Record<Apparatus, number>> = {};
          const prepCounts: Record<string, number> = {};
          const addedItems: PlanBuilderAddedItem[] = session.blocks.map((b) => {
            if (b.splitBySubgroup) {
              const lanes = getBlockSubgroupLanes(b, group);
              return {
                id: b.id,
                label: lanes
                  .map((l) => (l.detail?.kind === 'APPARATUS'
                    ? code(l.detail.activity as Apparatus)
                    : (prepCatMap.get(l.detail?.activity ?? '')
                      ? prepCategoryName(prepCatMap.get(l.detail!.activity)!, lang)
                      : l.short)))
                  .join(' / '),
                tone: group.tone,
                icon: (
                  <span className="inline-flex items-center gap-0.5">
                    {lanes.length > 0 ? lanes.map((l) => {
                      const kind = l.detail?.kind ?? b.kind;
                      const activity = l.detail?.activity ?? b.activity;
                      return kind === 'APPARATUS'
                        ? <ApparatusIcon key={l.id} apparatus={activity as Apparatus} size={14} />
                        : <PrepIcon key={l.id} id={prepCatMap.get(activity)?.icon ?? 'DUMBBELL'} size={14} />;
                    }) : (
                      b.kind === 'APPARATUS'
                        ? <ApparatusIcon apparatus={b.activity as Apparatus} size={15} />
                        : <PrepIcon id={prepCatMap.get(b.activity)?.icon ?? 'DUMBBELL'} size={15} />
                    )}
                  </span>
                ),
              };
            }
            if (b.kind === 'APPARATUS') {
              const ap = b.activity as Apparatus;
              apparatusCounts[ap] = (apparatusCounts[ap] ?? 0) + 1;
              return {
                id: b.id,
                label: code(ap),
                tone: b.activity,
                icon: <ApparatusIcon apparatus={ap} size={15} />,
              };
            }
            prepCounts[b.activity] = (prepCounts[b.activity] ?? 0) + 1;
            const cat = prepCatMap.get(b.activity);
            return {
              id: b.id,
              label: b.title || (cat ? prepCategoryName(cat, lang) : t.nav.prep),
              tone: cat?.tone ?? 'COND',
              icon: <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={15} />,
            };
          });

          return (
            <div
              key={session.id}
              className={isMultiSession ? 'space-y-3 rounded-2xl border border-line bg-inset/45 p-3' : 'space-y-3'}
            >
              {/* Session header row */}
              <div className="flex flex-wrap items-center gap-2">
                {isMultiSession && (
                  <input
                    className="kh-input min-w-[8rem] flex-1 !bg-card"
                    data-size="sm"
                    value={session.name ?? ''}
                    onChange={(e) => patchSession(session.id, { name: e.target.value })}
                    placeholder={t.coach.plan.sessionNamePlaceholder}
                    aria-label={t.plan.sessionName}
                    maxLength={50}
                  />
                )}
                <button
                  type="button"
                  className="kh-chip pressable !bg-card tabular-nums"
                  onClick={() => setEditingTimeSessionId(session.id)}
                  aria-label={t.coach.schedule.startTime}
                  title={t.coach.schedule.startTime}
                >
                  <Clock size={14} className="text-muted" />
                  <span>{session.startTime}</span>
                  <span className="text-muted">–</span>
                  <span>{session.endTime}</span>
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    className="kh-btn pressable tabular-nums"
                    data-size="sm"
                    onClick={() => setEditingDurationSessionId(session.id)}
                    aria-label={t.plan.sessionDuration}
                    title={t.plan.sessionDuration}
                  >
                    <Clock size={14} /> {formatMinutes(sessionMinutes, t.common.min)}
                  </button>
                  {showDurationSync && (
                    <div className="flex items-center gap-1.5 text-[0.6875rem] font-bold text-muted tabular-nums">
                      <span>{fmt(t.plan.calculatedDuration, { n: blocksSum })}</span>
                      <button
                        type="button"
                        className="inline-flex items-center gap-0.5 text-ink underline-offset-2 hover:underline"
                        onClick={() =>
                          patchSession(session.id, {
                            isDurationManual: false,
                            endTime: session.blocks[session.blocks.length - 1].endTime,
                          })
                        }
                      >
                        <RotateCcw size={11} /> {t.plan.resetDuration}
                      </button>
                    </div>
                  )}
                </div>

                {(isMultiSession || session.blocks.length > 0) && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable ml-auto"
                    onClick={() => removeSession(session)}
                    aria-label={t.common.delete}
                    title={t.common.delete}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>

              <PlanBlockBuilder
                open={builderOpen}
                onToggleOpen={() => setBuilderOpenMap((prev) => ({ ...prev, [session.id]: !builderOpen }))}
                apparatusList={apparatusList}
                prepCategories={prepCategories}
                apparatusCounts={apparatusCounts}
                prepCounts={prepCounts}
                totalBlocksCount={session.blocks.length}
                tapBehavior={tapBehavior}
                onTapApparatus={(ap) => handleTapApparatus(session, ap)}
                onTapPrep={(cat) => handleTapPrep(session, cat)}
                addedItems={builderOpen ? addedItems : undefined}
                onRemoveItem={(blockId) => deleteBlockById(session, blockId)}
                onNext={
                  session.blocks.length > 0
                    ? () => {
                        setBuilderOpenMap((prev) => ({ ...prev, [session.id]: false }));
                        onExpandBlock(session.blocks[0].id);
                      }
                    : undefined
                }
                accentTone={group.tone}
              />

              <CoachSessionBlocks
                group={group}
                session={session}
                allBlockIdsInDay={allBlockIdsInDay}
                expandedBlockId={expandedBlockId}
                apparatusList={apparatusList}
                prepCategories={prepCategories}
                prepCatMap={prepCatMap}
                personMap={personMap}
                orderedPrepPlans={orderedPrepPlans}
                disableSplit={Boolean(athlete)}
                activeInjuries={activeInjuries}
                onToggleBlock={onToggleBlock}
                onUpdateBlock={(nextBlock, recalc) => updateBlockInSession(session, nextBlock, recalc)}
                onDeleteBlock={(block) => deleteBlockById(session, block.id)}
                onReorder={(from, to) => {
                  const nextBlocks = reorderCoachSessionBlocks(session.blocks, from, to);
                  patchSession(session.id, {
                    blocks: nextBlocks,
                    endTime: nextEndTimeForBlocks(session, nextBlocks),
                  });
                }}
                onNextBlock={onNextBlock}
                onFinishDay={onFinishDay}
                registerBlockEl={registerBlockEl}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          className="kh-btn pressable"
          data-variant="solid"
          data-size="sm"
          onClick={addSession}
        >
          <Plus size={14} strokeWidth={2.6} /> {t.plan.newSession}
        </button>
      </div>

      {editingTimeSession && (
        <TimeKeypadModal
          title={t.coach.schedule.startTime}
          value={editingTimeSession.startTime}
          tone={group.tone}
          onSave={(hhmm) => {
            updateSessionStartTime(editingTimeSession, hhmm);
            setEditingTimeSessionId(null);
          }}
          onClose={() => setEditingTimeSessionId(null)}
        />
      )}

      {editingDurationSession && (
        <DurationKeypadModal
          title={t.plan.sessionDuration}
          initialMinutes={Math.max(5, computeBlockMinutes(editingDurationSession.startTime, editingDurationSession.endTime))}
          min={5}
          max={480}
          tone={group.tone}
          onSave={(mins) => {
            patchSession(editingDurationSession.id, {
              endTime: addMinutesToTime(editingDurationSession.startTime, mins),
              isDurationManual: true,
            });
            setEditingDurationSessionId(null);
          }}
          onClose={() => setEditingDurationSessionId(null)}
        />
      )}
    </div>
  );
}
