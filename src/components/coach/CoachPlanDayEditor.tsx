import { Clock, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { normalizeCoachSettings } from '../../context/appStorage';
import { apparatusForCoachDiscipline } from '../../data/apparatus';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type {
  Apparatus,
  CoachGroup,
  CoachPlannedBlock,
  CoachPlannedSession,
  PrepCategory,
} from '../../types';
import {
  addMinutesToTime,
  computeBlockMinutes,
  formatTimeMinutes,
  parseTimeMinutes,
  recalculateCoachSessionBlocks,
  reorderCoachSessionBlocks,
} from '../../utils/coachSchedule';
import { formatMinutes } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { ChipChoice } from '../common/Controls';
import { PrepIcon } from '../common/PrepIcon';
import { TimeKeypadModal } from '../common/TimeKeypadModal';
import { CoachSessionBlocks } from './CoachPlanBlockList';

export interface CoachPlanDayEditorProps {
  group: CoachGroup;
  date: string;
  sessions: CoachPlannedSession[];
  isOverride: boolean;
  expandedBlockId: string | null;
  onToggleBlock: (blockId: string) => void;
  onExpandBlock: (blockId: string) => void;
  onSaveSessions: (nextSessions: CoachPlannedSession[]) => void;
  onResetToRecurring: () => void;
  onApplyToRecurring: () => void;
  onOpenBlockModal: (sessionId: string, blockId: string) => void;
  onNextBlock?: (nextBlockId: string) => void;
  onFinishDay?: () => void;
  registerBlockEl?: (blockId: string) => (el: HTMLElement | null) => void;
}

export function CoachPlanDayEditor({
  group,
  sessions,
  isOverride,
  expandedBlockId,
  onToggleBlock,
  onExpandBlock,
  onSaveSessions,
  onResetToRecurring,
  onApplyToRecurring,
  onOpenBlockModal,
  onNextBlock,
  onFinishDay,
  registerBlockEl,
}: CoachPlanDayEditorProps) {
  const { state, t, lang, apparatusName } = useApp();
  const [draftSessions, setDraftSessions] = useState<CoachPlannedSession[]>(() => [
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
  ]);
  const [editingTimeSessionId, setEditingTimeSessionId] = useState<string | null>(null);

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

  const apparatusList = useMemo(() => apparatusForCoachDiscipline(group.discipline), [group.discipline]);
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
  const allBlockIdsInDay = effectiveSessions.flatMap((s) => s.blocks.map((b) => b.id));

  const addSession = () => {
    commitSessions([
      ...effectiveSessions,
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

  const updateSessionStartTime = (session: CoachPlannedSession, newStartTime: string) => {
    const anchorStart = parseTimeMinutes(newStartTime);
    if (session.blocks.length > 0) {
      const nextBlocks = recalculateCoachSessionBlocks(session.blocks, anchorStart);
      patchSession(session.id, {
        startTime: newStartTime,
        endTime: nextBlocks[nextBlocks.length - 1].endTime,
        blocks: nextBlocks,
      });
    } else {
      const dur = Math.max(5, computeBlockMinutes(session.startTime, session.endTime));
      patchSession(session.id, {
        startTime: newStartTime,
        endTime: addMinutesToTime(newStartTime, dur),
      });
    }
  };

  const appendApparatusBlock = (session: CoachPlannedSession, ap: Apparatus) => {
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
      endTime: nextBlocks[nextBlocks.length - 1].endTime,
    });
    onExpandBlock(created.id);
  };

  const addPrepBlock = (session: CoachPlannedSession, cat: PrepCategory) => {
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
      endTime: nextBlocks[nextBlocks.length - 1].endTime,
    });
    onExpandBlock(created.id);
  };

  const updateBlockInSession = (session: CoachPlannedSession, nextBlock: CoachPlannedBlock, recalculate = false) => {
    const mapped = session.blocks.map((b) => (b.id === nextBlock.id ? nextBlock : b));
    const nextBlocks = recalculate
      ? recalculateCoachSessionBlocks(mapped, parseTimeMinutes(session.startTime))
      : mapped;
    patchSession(session.id, {
      blocks: nextBlocks,
      ...(nextBlocks.length > 0 ? { endTime: nextBlocks[nextBlocks.length - 1].endTime } : {}),
    });
  };

  const editingTimeSession = editingTimeSessionId
    ? effectiveSessions.find((s) => s.id === editingTimeSessionId)
    : undefined;

  return (
    <div className="space-y-3">
      {/* Top bar inside expanded day */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="kh-tag" data-tone={isOverride ? group.tone : undefined}>
          {isOverride ? t.coach.plan.customDayTag : t.coach.plan.recurringTag}
        </span>
        {isOverride && (
          <>
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={onResetToRecurring}>
              <RotateCcw size={13} /> {t.coach.plan.resetToRecurring}
            </button>
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={onApplyToRecurring}>
              {t.coach.plan.applyToRecurring}
            </button>
          </>
        )}
        <button
          type="button"
          className="kh-btn pressable ml-auto"
          data-size="sm"
          data-variant="solid"
          onClick={addSession}
        >
          <Plus size={15} strokeWidth={2.8} /> {t.plan.addSession}
        </button>
      </div>

      {/* Per-session containers */}
      <div className="space-y-3">
        {effectiveSessions.map((session) => {
          const totalMins = session.blocks.length > 0
            ? session.blocks.reduce((sum, b) => sum + b.minutes, 0)
            : computeBlockMinutes(session.startTime, session.endTime);

          return (
            <div key={session.id} className="space-y-3 rounded-2xl border border-line bg-inset/45 p-3">
              {/* Session header row */}
              <div className="flex flex-wrap items-center gap-2">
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
                <span className="kh-tag tabular-nums">{formatMinutes(totalMins)}</span>

                {(effectiveSessions.length > 1 || session.blocks.length > 0) && (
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

              {state.coachPlaces.length > 0 && (
                <ChipChoice
                  compact
                  value={session.placeId}
                  onChange={(pid) => patchSession(session.id, { placeId: pid })}
                  label={t.coach.groups.defaultPlace}
                  options={state.coachPlaces.map((pl) => ({ value: pl.id, label: pl.name, tone: pl.tone ?? 'NEUTRAL' }))}
                />
              )}

              {/* Quick-add "Choose events & blocks" chip bar */}
              <div className="space-y-1.5">
                <div className="kh-label !mb-0">{t.plan.chooseEventsAndBlocks}</div>
                <div className="flex flex-wrap gap-1.5">
                  {apparatusList.map((ap) => {
                    const count = session.blocks.filter((b) => !b.splitBySubgroup && b.kind === 'APPARATUS' && b.activity === ap).length;
                    return (
                      <button
                        key={ap}
                        type="button"
                        className="kh-chip pressable"
                        data-tone={ap}
                        aria-pressed={count > 0}
                        aria-label={apparatusName(ap)}
                        title={apparatusName(ap)}
                        data-toggle-hold-label={apparatusName(ap)}
                        onClick={() => appendApparatusBlock(session, ap)}
                      >
                        <ApparatusIcon apparatus={ap} size={15} />
                        {count > 0 && <span className="ml-0.5 opacity-80 tabular-nums">· {count}</span>}
                      </button>
                    );
                  })}
                  {prepCategories.map((cat) => {
                    const count = session.blocks.filter((b) => !b.splitBySubgroup && b.kind === 'PREP' && b.activity === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className="kh-chip pressable"
                        data-tone={cat.tone}
                        aria-pressed={count > 0}
                        onClick={() => addPrepBlock(session, cat)}
                      >
                        <PrepIcon id={cat.icon} size={14} /> {prepCategoryName(cat, lang)}
                        {count > 0 && <span className="ml-0.5 opacity-80 tabular-nums">· {count}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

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
                onToggleBlock={onToggleBlock}
                onUpdateBlock={(nextBlock, recalc) => updateBlockInSession(session, nextBlock, recalc)}
                onDeleteBlock={(block) => {
                  const prevSessions = effectiveSessions;
                  const remaining = session.blocks.filter((b) => b.id !== block.id);
                  const nextBlocks = remaining.length > 0
                    ? recalculateCoachSessionBlocks(remaining, parseTimeMinutes(session.startTime))
                    : [];
                  patchSession(session.id, {
                    blocks: nextBlocks,
                    ...(nextBlocks.length > 0 ? { endTime: nextBlocks[nextBlocks.length - 1].endTime } : {}),
                  });
                  offerRemovalUndo(() => onSaveSessions(prevSessions), { label: t.common.deleted });
                }}
                onReorder={(from, to) => {
                  const nextBlocks = reorderCoachSessionBlocks(session.blocks, from, to);
                  patchSession(session.id, {
                    blocks: nextBlocks,
                    ...(nextBlocks.length > 0 ? { endTime: nextBlocks[nextBlocks.length - 1].endTime } : {}),
                  });
                }}
                onOpenBlockModal={(blockId) => onOpenBlockModal(session.id, blockId)}
                onNextBlock={onNextBlock}
                onFinishDay={onFinishDay}
                registerBlockEl={registerBlockEl}
              />
            </div>
          );
        })}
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
    </div>
  );
}
