import {
  ArrowRight, ChevronDown, Clock, GripVertical, Pencil, Plus, RotateCcw, Trash2, X,
} from 'lucide-react';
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
  CoachSubgroupBlockDetail,
  PrepCategory,
} from '../../types';
import { cn } from '../../utils/cn';
import {
  addMinutesToTime,
  computeBlockMinutes,
  formatTimeMinutes,
  getBlockSubgroupLanes,
  parseTimeMinutes,
  recalculateCoachSessionBlocks,
  reorderCoachSessionBlocks,
} from '../../utils/coachSchedule';
import { formatMinutes } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Segmented, Stepper } from '../common/Controls';
import { PrepIcon } from '../common/PrepIcon';
import { TimeKeypadModal } from '../common/TimeKeypadModal';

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
  const { state, t, lang, apparatusName, confirm } = useApp();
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

  const removeSession = async (session: CoachPlannedSession) => {
    if (session.blocks.length > 0) {
      const ok = await confirm({
        title: t.confirm.deleteTitle,
        message: fmt(t.plan.deleteSessionMsg, { name: session.name || group.name }),
        danger: true,
      });
      if (!ok) return;
    }
    commitSessions(effectiveSessions.filter((s) => s.id !== session.id));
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
                >
                  <Clock size={14} className="text-muted" />
                  <span>{session.startTime}</span>
                  <span className="text-muted">–</span>
                  <span>{session.endTime}</span>
                </button>
                <span className="kh-tag tabular-nums">{formatMinutes(totalMins)}</span>

                {state.coachPlaces.length > 0 && (
                  <select
                    className="kh-input !min-h-8 w-auto min-w-[7rem] !bg-card !text-xs"
                    data-size="sm"
                    value={session.placeId ?? ''}
                    aria-label={t.coach.groups.defaultPlace}
                    onChange={(e) => patchSession(session.id, { placeId: e.target.value || undefined })}
                  >
                    <option value="">{t.coach.groups.defaultPlace}</option>
                    {state.coachPlaces.map((pl) => (
                      <option key={pl.id} value={pl.id}>{pl.name}</option>
                    ))}
                  </select>
                )}

                {(effectiveSessions.length > 1 || session.blocks.length > 0) && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable ml-auto"
                    onClick={() => void removeSession(session)}
                    aria-label={t.common.delete}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>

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
                onDeleteBlock={async (block, label) => {
                  const ok = await confirm({
                    title: t.confirm.deleteTitle,
                    message: `${label} (${block.startTime}–${block.endTime})`,
                    danger: true,
                  });
                  if (!ok) return;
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

function CoachSessionBlocks({
  group,
  session,
  allBlockIdsInDay,
  expandedBlockId,
  apparatusList,
  prepCategories,
  prepCatMap,
  personMap,
  orderedPrepPlans,
  onToggleBlock,
  onUpdateBlock,
  onDeleteBlock,
  onReorder,
  onOpenBlockModal,
  onNextBlock,
  onFinishDay,
  registerBlockEl,
}: {
  group: CoachGroup;
  session: CoachPlannedSession;
  allBlockIdsInDay: string[];
  expandedBlockId: string | null;
  apparatusList: Apparatus[];
  prepCategories: PrepCategory[];
  prepCatMap: Map<string, PrepCategory>;
  personMap: Map<string, import('../../types').CoachPerson>;
  orderedPrepPlans: import('../../types').PrepPlan[];
  onToggleBlock: (blockId: string) => void;
  onUpdateBlock: (nextBlock: CoachPlannedBlock, recalculate?: boolean) => void;
  onDeleteBlock: (block: CoachPlannedBlock, label: string) => void;
  onReorder: (from: number, to: number) => void;
  onOpenBlockModal: (blockId: string) => void;
  onNextBlock?: (nextBlockId: string) => void;
  onFinishDay?: () => void;
  registerBlockEl?: (blockId: string) => (el: HTMLElement | null) => void;
}) {
  const { state, t, lang, code, apparatusName } = useApp();
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(session.blocks.length, onReorder);

  const blockTone = (block: CoachPlannedBlock): string => {
    if (block.splitBySubgroup) return group.tone;
    if (block.kind === 'APPARATUS') return block.activity;
    return prepCatMap.get(block.activity)?.tone ?? 'COND';
  };

  const blockTitle = (block: CoachPlannedBlock): string => {
    if (block.splitBySubgroup) {
      const lanes = getBlockSubgroupLanes(block, group);
      if (lanes.length > 0) {
        return lanes
          .map((l) => {
            const d = l.detail;
            if (!d) return l.short;
            const act = d.kind === 'APPARATUS'
              ? code(d.activity as Apparatus)
              : (prepCatMap.get(d.activity) ? prepCategoryName(prepCatMap.get(d.activity)!, lang) : d.title || d.activity);
            return `${l.short}: ${act}`;
          })
          .join(' · ');
      }
    }
    if (block.kind === 'APPARATUS') return apparatusName(block.activity as Apparatus);
    const cat = prepCatMap.get(block.activity);
    return block.title || (cat ? prepCategoryName(cat, lang) : t.nav.prep);
  };

  const blockIcon = (block: CoachPlannedBlock) => {
    if (block.splitBySubgroup) {
      const lanes = getBlockSubgroupLanes(block, group);
      const first = lanes[0]?.detail;
      if (first?.kind === 'APPARATUS') return <ApparatusIcon apparatus={first.activity as Apparatus} size={18} />;
      if (first?.kind === 'PREP') {
        return <PrepIcon id={prepCatMap.get(first.activity)?.icon ?? 'DUMBBELL'} size={18} />;
      }
    }
    if (block.kind === 'APPARATUS') return <ApparatusIcon apparatus={block.activity as Apparatus} size={18} />;
    return <PrepIcon id={prepCatMap.get(block.activity)?.icon ?? 'DUMBBELL'} size={18} />;
  };

  const blockSubtitle = (block: CoachPlannedBlock): string => {
    const parts = [`${block.startTime}–${block.endTime} · ${formatMinutes(block.minutes)}`];
    const coach = block.coachIdOverride ? personMap.get(block.coachIdOverride) : undefined;
    if (coach) parts.push(coach.name);
    if (!block.splitBySubgroup && block.notes?.trim()) parts.push(block.notes.trim());
    return parts.join(' · ');
  };

  const toggleSplit = (block: CoachPlannedBlock, nextSplit: boolean) => {
    const nextBySub = { ...(block.bySubgroup ?? {}) };
    if (nextSplit) {
      if (group.subgroups.length > 0) {
        group.subgroups.forEach((sg, idx) => {
          if (!nextBySub[sg.id]) {
            nextBySub[sg.id] = {
              kind: block.kind,
              activity: block.kind === 'APPARATUS' ? (apparatusList[idx % apparatusList.length] ?? 'FX') : block.activity,
              prepPlanId: block.prepPlanId,
            };
          }
        });
      } else if (Object.keys(nextBySub).length === 0) {
        nextBySub['1'] = {
          kind: block.kind,
          activity: block.kind === 'APPARATUS' ? (apparatusList[0] ?? 'FX') : block.activity,
          prepPlanId: block.prepPlanId,
        };
        nextBySub['2'] = {
          kind: block.kind,
          activity: block.kind === 'APPARATUS' ? (apparatusList[1 % apparatusList.length] ?? 'FX') : block.activity,
          prepPlanId: block.prepPlanId,
        };
      }
    }
    onUpdateBlock({
      ...block,
      splitBySubgroup: nextSplit,
      bySubgroup: nextSplit ? nextBySub : block.bySubgroup,
    });
  };

  const updateSubgroupLane = (
    block: CoachPlannedBlock,
    subgroupId: string,
    patch: Partial<CoachSubgroupBlockDetail>,
  ) => {
    const cur = block.bySubgroup?.[subgroupId] ?? { kind: 'APPARATUS' as const, activity: apparatusList[0] ?? 'FX' };
    onUpdateBlock({
      ...block,
      bySubgroup: {
        ...(block.bySubgroup ?? {}),
        [subgroupId]: { ...cur, ...patch },
      },
    });
  };

  const addAdHocLane = (block: CoachPlannedBlock) => {
    const existing = block.bySubgroup ?? {};
    const keys = Object.keys(existing).map((k) => Number.parseInt(k, 10)).filter(Number.isFinite);
    const nextIdx = (keys.length > 0 ? Math.max(...keys) : 0) + 1;
    const nextAp = apparatusList[(nextIdx - 1) % apparatusList.length] ?? 'FX';
    onUpdateBlock({
      ...block,
      splitBySubgroup: true,
      bySubgroup: {
        ...existing,
        [String(nextIdx)]: { kind: 'APPARATUS', activity: nextAp },
      },
    });
  };

  const removeAdHocLane = (block: CoachPlannedBlock, laneId: string) => {
    const nextBySub = { ...(block.bySubgroup ?? {}) };
    delete nextBySub[laneId];
    onUpdateBlock({
      ...block,
      bySubgroup: nextBySub,
    });
  };

  if (!session.blocks.length) {
    return <p className="rounded-2xl bg-inset px-3 py-3 text-center text-xs font-medium text-muted">{t.plan.emptySession}</p>;
  }

  return (
    <div className="space-y-2">
      {session.blocks.map((block, index) => {
        const open = expandedBlockId === block.id;
        const dragging = dragIndex === index;
        const tone = blockTone(block);
        const title = blockTitle(block);
        const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
        const dayIndex = allBlockIdsInDay.indexOf(block.id);
        const nextBlockId = dayIndex >= 0 && dayIndex < allBlockIdsInDay.length - 1 ? allBlockIdsInDay[dayIndex + 1] : undefined;

        const setRefs = (el: HTMLDivElement | null) => {
          registerRow(index)(el);
          registerBlockEl?.(block.id)(el);
        };

        return (
          <div
            key={block.id}
            ref={setRefs}
            data-tone={tone}
            {...getRowDragProps(index)}
            className={cn('kh-tile transition-shadow', dragging && 'shadow-lg ring-2 ring-tone-border')}
          >
            <div className="flex min-h-[3.75rem] items-center gap-1 pl-2 pr-1.5">
              <button
                type="button"
                className="kh-tile-btn !size-8 cursor-grab active:cursor-grabbing"
                aria-label={`${t.common.dragToReorder}: ${title}`}
                title={t.common.dragToReorder}
                {...getHandleProps(index)}
              >
                <GripVertical size={15} />
              </button>
              <button
                type="button"
                onClick={() => onToggleBlock(block.id)}
                aria-expanded={open}
                className="flex min-w-0 flex-1 items-center gap-2.5 py-2 text-left"
              >
                <span className="kh-tile-icon !size-8" data-tone-ink>{blockIcon(block)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words whitespace-normal text-[0.9375rem] font-extrabold leading-tight" data-tone-ink>{title}</span>
                  <span className="mt-0.5 block truncate text-xs font-semibold opacity-80">{blockSubtitle(block)}</span>
                </span>
              </button>
              <button
                type="button"
                className="kh-tile-btn pressable !size-8"
                onClick={() => onToggleBlock(block.id)}
                aria-label={open ? t.common.collapse : t.common.expand}
                aria-expanded={open}
              >
                <ChevronDown size={15} className={cn('opacity-55 transition-transform duration-200', open && 'rotate-180')} />
              </button>
            </div>

            <Collapse open={open}>
              <div className="px-2.5 pb-2.5">
                <div className="kh-inner space-y-3 p-3">
                  {/* Top row: Duration Stepper, Pencil modal escape hatch, Trash2 delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Stepper
                      value={block.minutes}
                      onChange={(minutes) => onUpdateBlock({ ...block, minutes }, true)}
                      step={5}
                      min={5}
                      max={240}
                      suffix={t.common.min}
                      label={`${title} ${t.coach.schedule.durationLabel}`}
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="kh-mini-btn pressable"
                        onClick={() => onOpenBlockModal(block.id)}
                        aria-label={t.common.edit}
                        title={t.common.edit}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="kh-mini-btn pressable"
                        onClick={() => onDeleteBlock(block, title)}
                        aria-label={t.common.remove}
                        title={t.common.remove}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Shared vs Split by subgroup */}
                  <Segmented
                    value={block.splitBySubgroup ? 'SPLIT' : 'SHARED'}
                    onChange={(v) => toggleSplit(block, v === 'SPLIT')}
                    label={t.coach.plan.subgroupMode}
                    options={[
                      { value: 'SHARED', label: t.coach.plan.shared },
                      { value: 'SPLIT', label: t.coach.plan.splitBySubgroup },
                    ]}
                  />

                  {!block.splitBySubgroup ? (
                    <div className="space-y-2.5">
                      {block.kind === 'APPARATUS' ? (
                        <div className="flex flex-wrap gap-1.5">
                          {apparatusList.map((ap) => (
                            <button
                              key={ap}
                              type="button"
                              className="kh-chip pressable"
                              data-tone={ap}
                              aria-pressed={block.activity === ap}
                              aria-label={apparatusName(ap)}
                              title={apparatusName(ap)}
                              onClick={() => onUpdateBlock({ ...block, activity: ap })}
                            >
                              <ApparatusIcon apparatus={ap} size={15} />
                              <span>{code(ap)}</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {prepCategories.map((cat) => (
                              <button
                                key={cat.id}
                                type="button"
                                className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                                data-tone={cat.tone}
                                aria-pressed={block.activity === cat.id}
                                onClick={() => onUpdateBlock({
                                  ...block,
                                  activity: cat.id,
                                  title: prepCategoryName(cat, lang),
                                })}
                              >
                                <PrepIcon id={cat.icon} size={13} /> {prepCategoryName(cat, lang)}
                              </button>
                            ))}
                          </div>
                          {orderedPrepPlans.length > 0 && (
                            <select
                              className="kh-input !min-h-9 !text-xs"
                              value={block.prepPlanId ?? ''}
                              aria-label={t.coach.schedule.linkedPrepPlan}
                              onChange={(e) => {
                                const id = e.target.value;
                                const plan = orderedPrepPlans.find((p) => p.id === id);
                                onUpdateBlock({
                                  ...block,
                                  prepPlanId: id || undefined,
                                  activity: plan ? plan.categoryId : block.activity,
                                  title: plan ? plan.name : block.title,
                                });
                              }}
                            >
                              <option value="">{t.coach.plan.selectPrepPlan}</option>
                              {orderedPrepPlans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.groupIds?.includes(group.id) ? '★ ' : ''}{p.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      <input
                        type="text"
                        className="kh-input !min-h-9 !text-xs"
                        value={block.notes ?? ''}
                        onChange={(e) => onUpdateBlock({ ...block, notes: e.target.value })}
                        placeholder={t.coach.plan.notesPlaceholder}
                      />

                      {(state.coachPeople.length > 0 || state.coachPlaces.length > 0) && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {state.coachPeople.length > 0 && (
                            <select
                              className="kh-input !min-h-8 !text-xs"
                              value={block.coachIdOverride ?? ''}
                              aria-label={t.coach.plan.coachOverride}
                              onChange={(e) => onUpdateBlock({ ...block, coachIdOverride: e.target.value || undefined })}
                            >
                              <option value="">{t.coach.plan.defaultCoach}</option>
                              {state.coachPeople.map((p) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                          )}
                          {state.coachPlaces.length > 0 && (
                            <select
                              className="kh-input !min-h-8 !text-xs"
                              value={block.placeId ?? ''}
                              aria-label={t.coach.groups.defaultPlace}
                              onChange={(e) => onUpdateBlock({ ...block, placeId: e.target.value || undefined })}
                            >
                              <option value="">{t.coach.groups.defaultPlace}</option>
                              {state.coachPlaces.map((pl) => (
                                <option key={pl.id} value={pl.id}>{pl.name}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className={cn('grid gap-2', lanes.length > 1 && 'sm:grid-cols-2')}>
                        {lanes.map((lane) => {
                          const sub = lane.detail ?? { kind: 'APPARATUS' as const, activity: apparatusList[0] ?? 'FX' };
                          const laneTone = sub.kind === 'APPARATUS' ? sub.activity : (prepCatMap.get(sub.activity)?.tone ?? 'COND');
                          return (
                            <div key={lane.id} data-tone={laneTone} className="kh-tile space-y-2 p-2.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-extrabold" data-tone-ink>{lane.label}</span>
                                <div className="flex items-center gap-1">
                                  <Segmented
                                    value={sub.kind}
                                    onTile
                                    onChange={(k) =>
                                      updateSubgroupLane(block, lane.id, {
                                        kind: k,
                                        activity: k === 'APPARATUS' ? (apparatusList[0] ?? 'FX') : (prepCategories[0]?.id ?? 'conditioning'),
                                        prepPlanId: undefined,
                                      })
                                    }
                                    label={lane.label}
                                    className="!w-auto"
                                    options={[
                                      { value: 'APPARATUS', label: t.coach.schedule.apparatusShort },
                                      { value: 'PREP', label: t.coach.nav.prep },
                                    ]}
                                  />
                                  {group.subgroups.length === 0 && lanes.length > 2 && (
                                    <button
                                      type="button"
                                      className="kh-tile-btn pressable !size-7"
                                      aria-label={t.common.remove}
                                      onClick={() => removeAdHocLane(block, lane.id)}
                                    >
                                      <X size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {sub.kind === 'APPARATUS' ? (
                                <div className="flex flex-wrap gap-1">
                                  {apparatusList.map((ap) => (
                                    <button
                                      key={ap}
                                      type="button"
                                      data-tone={ap}
                                      aria-pressed={sub.activity === ap}
                                      onClick={() => updateSubgroupLane(block, lane.id, { activity: ap })}
                                      className="kh-chip pressable !min-h-7 !px-2 !text-xs"
                                    >
                                      {code(ap)}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <select
                                  className="kh-input !min-h-8 !text-xs"
                                  value={sub.prepPlanId ?? ''}
                                  onChange={(e) => {
                                    const id = e.target.value;
                                    const plan = orderedPrepPlans.find((p) => p.id === id);
                                    updateSubgroupLane(block, lane.id, {
                                      prepPlanId: id || undefined,
                                      activity: plan ? plan.categoryId : sub.activity,
                                      title: plan?.name,
                                    });
                                  }}
                                >
                                  <option value="">{t.coach.plan.selectPrepPlan}</option>
                                  {orderedPrepPlans.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.groupIds?.includes(group.id) ? '★ ' : ''}{p.name}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <input
                                type="text"
                                className="kh-input !min-h-8 !text-xs"
                                value={sub.notes ?? ''}
                                onChange={(e) => updateSubgroupLane(block, lane.id, { notes: e.target.value })}
                                placeholder={t.coach.plan.notesPlaceholder}
                              />

                              {state.coachPeople.length > 0 && (
                                <select
                                  className="kh-input !min-h-8 !text-xs"
                                  value={sub.coachIdOverride ?? ''}
                                  onChange={(e) => updateSubgroupLane(block, lane.id, { coachIdOverride: e.target.value || undefined })}
                                >
                                  <option value="">{t.coach.plan.defaultCoach}</option>
                                  {state.coachPeople.map((p) => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                  ))}
                                </select>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {group.subgroups.length === 0 && (
                        <button
                          type="button"
                          className="kh-btn pressable w-full"
                          data-size="sm"
                          onClick={() => addAdHocLane(block)}
                        >
                          <Plus size={14} /> {t.coach.schedule.addParallelLane}
                        </button>
                      )}
                    </div>
                  )}

                  {(nextBlockId && onNextBlock) ? (
                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-variant="tone"
                      data-tone={tone}
                      onClick={() => onNextBlock(nextBlockId)}
                    >
                      {t.common.next} <ArrowRight size={16} />
                    </button>
                  ) : onFinishDay ? (
                    <button
                      type="button"
                      className="kh-btn pressable w-full"
                      data-variant="solid"
                      onClick={onFinishDay}
                    >
                      {t.common.next} <ArrowRight size={16} />
                    </button>
                  ) : null}
                </div>
              </div>
            </Collapse>
          </div>
        );
      })}
    </div>
  );
}
