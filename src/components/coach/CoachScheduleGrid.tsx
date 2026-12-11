import { Clock, GripVertical, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../../types';
import { cn } from '../../utils/cn';
import {
  blockMatchesCoachFilter,
  blockMatchesPlaceFilter,
  formatTimeMinutes,
  getBlockSubgroupLanes,
  isBlockActiveNow,
  nowMinutesOf,
  parseTimeMinutes,
} from '../../utils/coachSchedule';
import { formatMinutes, todayKey } from '../../utils/dates';
import type { UseCoachScheduleDragResult } from '../../utils/useCoachScheduleDrag';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint } from '../common/Tile';

export interface ScheduleGroupEntry {
  group: CoachGroup;
  sessions: CoachPlannedSession[];
}

export interface CoachScheduleGridProps {
  entries: ScheduleGroupEntry[];
  date: string;
  layoutMode?: 'TIMELINE' | 'CARDS';
  placeIds?: string[];
  coachIds?: string[];
  placeFilterId?: string;
  nowMinutes?: number;
  todayDate?: string;
  drag?: UseCoachScheduleDragResult;
  onOpenBlockDetail?: (params: {
    group: CoachGroup;
    session: CoachPlannedSession;
    block: CoachPlannedBlock;
    subgroupId?: string;
  }) => void;
  onOpenShiftSession?: (params: {
    group: CoachGroup;
    session: CoachPlannedSession;
  }) => void;
  onAddBlock?: (groupId: string, sessionId?: string) => void;
  /** When true (Schedule tab active), auto-scrolls once to 1 tile before the current time on today. */
  isTabActive?: boolean;
}

const TIMELINE_PX_PER_MIN = 2.1;
const TIMELINE_MIN_BLOCK_HEIGHT = 40;
const NOOP_DRAG: UseCoachScheduleDragResult = {
  dragging: null,
  dropTarget: null,
  getHandleProps: () => ({
    style: { touchAction: 'none' },
    onPointerDown: () => {},
  }),
  getTileDragProps: () => ({
    onPointerDown: () => {},
    onClickCapture: () => {},
    onContextMenu: () => {},
  }),
  registerGroupDropZone: () => () => {},
  registerBlockEl: () => () => {},
};

export function CoachScheduleGrid({
  entries,
  date,
  layoutMode = 'TIMELINE',
  placeIds,
  coachIds = [],
  placeFilterId,
  nowMinutes = nowMinutesOf(),
  todayDate = todayKey(),
  drag = NOOP_DRAG,
  onOpenBlockDetail,
  onOpenShiftSession,
  onAddBlock,
  isTabActive,
}: CoachScheduleGridProps) {
  const { state, openModal, code, lang, t } = useApp();

  const effectivePlaceIds = useMemo(
    () => placeIds ?? (placeFilterId ? [placeFilterId] : []),
    [placeIds, placeFilterId],
  );

  const handleOpenBlockDetail = (params: {
    group: CoachGroup;
    session: CoachPlannedSession;
    block: CoachPlannedBlock;
    subgroupId?: string;
  }) => {
    if (onOpenBlockDetail) {
      onOpenBlockDetail(params);
      return;
    }
    openModal({
      type: 'coachBlock',
      groupId: params.group.id,
      date,
      sessionId: params.session.id,
      blockId: params.block.id,
    });
  };

  const handleAddBlock = (groupId: string, sessionId?: string) => {
    if (onAddBlock) {
      onAddBlock(groupId, sessionId);
      return;
    }
    openModal({ type: 'coachBlock', groupId, date, sessionId });
  };

  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);

  const filteredEntries = useMemo(
    () =>
      entries
        .map((e) => ({
          group: e.group,
          sessions: e.sessions
            .filter((s) => !s.isRest)
            .map((s) => ({
              ...s,
              blocks: s.blocks.filter(
                (b) =>
                  blockMatchesPlaceFilter(b, s, e.group, effectivePlaceIds) &&
                  blockMatchesCoachFilter(b, e.group, coachIds),
              ),
            })),
        }))
        .filter((e) => e.sessions.length > 0),
    [entries, effectivePlaceIds, coachIds],
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const blockElMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const lastAutoScrollKeyRef = useRef<string | null>(null);

  const registerBlockRef = (groupId: string, blockId: string) => {
    const dragRef = drag.registerBlockEl(groupId, blockId);
    return (el: HTMLDivElement | null) => {
      dragRef(el);
      if (el) {
        blockElMapRef.current.set(blockId, el);
      } else {
        blockElMapRef.current.delete(blockId);
      }
    };
  };

  const timelineBounds = useMemo(() => {
    let minMin = 24 * 60;
    let maxMin = 0;
    for (const { sessions } of filteredEntries) {
      for (const s of sessions) {
        minMin = Math.min(minMin, parseTimeMinutes(s.startTime));
        maxMin = Math.max(maxMin, parseTimeMinutes(s.endTime));
        for (const b of s.blocks) {
          minMin = Math.min(minMin, parseTimeMinutes(b.startTime));
          maxMin = Math.max(maxMin, parseTimeMinutes(b.endTime));
        }
      }
    }
    if (!Number.isFinite(minMin) || minMin >= maxMin) {
      minMin = 8 * 60;
      maxMin = 20 * 60;
    }
    minMin = Math.floor(minMin / 30) * 30;
    maxMin = Math.max(minMin + 60, Math.ceil(maxMin / 30) * 30);
    const totalHeight = (maxMin - minMin) * TIMELINE_PX_PER_MIN;
    const ticks: number[] = [];
    for (let m = minMin; m <= maxMin; m += 30) ticks.push(m);
    return { minMin, maxMin, totalHeight, ticks };
  }, [filteredEntries]);

  useEffect(() => {
    if (isTabActive === false) {
      lastAutoScrollKeyRef.current = null;
      return;
    }
    if (date !== todayDate || filteredEntries.length === 0) return;

    const scrollKey = `${date}:${layoutMode}`;
    if (lastAutoScrollKeyRef.current === scrollKey) return;

    const allBlocks = filteredEntries
      .flatMap((e) => e.sessions.flatMap((s) => s.blocks))
      .sort((a, b) => parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime));
    if (allBlocks.length === 0) return;

    let currentIdx = allBlocks.findIndex((b) => {
      const start = parseTimeMinutes(b.startTime);
      const end = parseTimeMinutes(b.endTime);
      return nowMinutes >= start && nowMinutes < end;
    });
    if (currentIdx === -1) {
      currentIdx = allBlocks.findIndex((b) => parseTimeMinutes(b.startTime) >= nowMinutes);
    }
    if (currentIdx === -1) {
      currentIdx = allBlocks.length - 1;
    }

    const anchorIdx = Math.max(0, currentIdx - 1);
    const anchorBlock = allBlocks[anchorIdx];
    if (!anchorBlock) return;

    lastAutoScrollKeyRef.current = scrollKey;

    const rafId = window.requestAnimationFrame(() => {
      if (layoutMode === 'TIMELINE') {
        const container = scrollContainerRef.current;
        if (!container) return;
        const anchorTop = (parseTimeMinutes(anchorBlock.startTime) - timelineBounds.minMin) * TIMELINE_PX_PER_MIN;
        container.scrollTop = Math.max(0, anchorTop - 8);
      } else {
        const el = blockElMapRef.current.get(anchorBlock.id);
        if (!el) return;
        const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
        const headerOffset = (nav ? nav.getBoundingClientRect().bottom : 0) + 12;
        const elTop = el.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: Math.max(0, elTop - headerOffset), behavior: 'auto' });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [isTabActive, date, todayDate, layoutMode, filteredEntries, nowMinutes, timelineBounds.minMin]);

  const resolveActivity = (kind: 'APPARATUS' | 'PREP', activity: string, title?: string) => {
    if (kind === 'APPARATUS') {
      return {
        tone: activity,
        label: code(activity as Apparatus),
        cat: undefined,
      };
    }
    const cat = prepCatMap.get(activity);
    return {
      tone: cat?.tone ?? 'COND',
      label: cat ? prepCategoryName(cat, lang) : title || activity,
      cat,
    };
  };

  const renderGroupActions = (group: CoachGroup, sessions: CoachPlannedSession[]) => {
    const primarySession = sessions[0];
    const shiftSession = sessions.find((s) => s.blocks.length > 0);
    return (
      <div className="flex flex-none items-center gap-1">
        {shiftSession && onOpenShiftSession && (
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            aria-label={t.coach.schedule.shiftSession}
            title={t.coach.schedule.shiftSession}
            onClick={() => onOpenShiftSession({ group, session: shiftSession })}
          >
            <Clock size={14} />
          </button>
        )}
        <button
          type="button"
          className="kh-mini-btn pressable !size-7"
          aria-label={t.coach.schedule.addSlot}
          title={t.coach.schedule.addSlot}
          onClick={() => handleAddBlock(group.id, primarySession?.id)}
        >
          <Plus size={15} />
        </button>
      </div>
    );
  };

  const renderBlockTile = (
    group: CoachGroup,
    session: CoachPlannedSession,
    block: CoachPlannedBlock,
    index: number,
    heightPx?: number,
  ) => {
    const isTimeline = heightPx !== undefined;
    const isShort = isTimeline && (heightPx < 54 || block.minutes <= 25);
    const activeNow = isBlockActiveNow(block, date, nowMinutes, todayDate);
    const lanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
    const timeRange = `${block.startTime}–${block.endTime}`;

    const dragSource = {
      groupId: group.id,
      sessionId: session.id,
      blockId: block.id,
      index,
    };
    const handleProps = drag.getHandleProps(dragSource);
    const tileDragProps = drag.getTileDragProps?.(dragSource) ?? {};

    const gripHandle = (toneForHandle: string) => (
      <button
        type="button"
        data-no-swipe
        data-drag-handle="true"
        data-tone={toneForHandle}
        data-tone-ink
        aria-label={t.coach.schedule.dragBlock}
        {...handleProps}
        onClick={(e) => e.stopPropagation()}
        className="kh-tile-btn absolute left-1 top-1 z-10 !size-6 cursor-grab active:cursor-grabbing opacity-75 hover:opacity-100"
      >
        <GripVertical size={13} />
      </button>
    );

    if (!block.splitBySubgroup || lanes.length === 0) {
      const { tone, label, cat } = resolveActivity(block.kind, block.activity, block.title);
      const iconSize = isShort ? 16 : isTimeline ? 22 : 24;

      return (
        <div
          key={block.id}
          ref={registerBlockRef(group.id, block.id)}
          {...tileDragProps}
          className={cn('relative', isTimeline && 'h-full')}
        >
          {gripHandle(tone)}
          <button
            type="button"
            data-tone={tone}
            aria-label={`${label} ${timeRange}`}
            onClick={() => handleOpenBlockDetail({ group, session, block })}
            className={cn(
              'kh-tile pressable relative flex w-full text-center transition-transform',
              isTimeline ? 'h-full' : 'min-h-[64px]',
              isShort
                ? 'flex-row items-center justify-center gap-1.5 px-6'
                : 'flex-col items-center justify-center gap-1 px-2 py-2.5',
              activeNow && 'kh-schedule-block-now',
            )}
          >
            <span
              className="pointer-events-none absolute right-1.5 top-1 text-[10px] font-extrabold tabular-nums leading-none opacity-75"
              data-tone-ink
            >
              {formatMinutes(block.minutes)}
            </span>
            <span className="flex flex-none items-center justify-center" data-tone-ink>
              {block.kind === 'APPARATUS' ? (
                <ApparatusIcon apparatus={block.activity as Apparatus} size={iconSize} />
              ) : (
                <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={iconSize} />
              )}
            </span>
            <span
              className={cn(
                'font-extrabold tabular-nums leading-none opacity-85',
                isShort ? 'text-[11px]' : 'text-xs',
              )}
              data-tone-ink
            >
              {timeRange}
            </span>
          </button>
        </div>
      );
    }

    const firstLaneTone = lanes[0]?.detail
      ? resolveActivity(lanes[0].detail.kind, lanes[0].detail.activity, lanes[0].detail.title).tone
      : group.tone;
    const splitIconSize = isShort ? 14 : 20;

    return (
      <div
        key={block.id}
        ref={registerBlockRef(group.id, block.id)}
        {...tileDragProps}
        className={cn('relative grid gap-1.5', isTimeline && 'h-full')}
        style={{ gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))` }}
      >
        {gripHandle(firstLaneTone)}
        {lanes.map((lane) => {
          const sub = lane.detail;
          const durationBadge = (
            <span
              className={cn(
                'pointer-events-none absolute right-1.5 top-1 font-extrabold tabular-nums leading-none opacity-75',
                isShort ? 'text-[9px]' : 'text-[10px]',
              )}
              data-tone-ink
            >
              {formatMinutes(block.minutes)}
            </span>
          );

          if (!sub) {
            return (
              <button
                key={lane.id}
                type="button"
                data-tone="NEUTRAL"
                aria-label={`${lane.label} ${timeRange}`}
                onClick={() => handleOpenBlockDetail({ group, session, block, subgroupId: lane.id })}
                className={cn(
                  'kh-tile pressable relative flex w-full text-center',
                  isTimeline ? 'h-full' : 'min-h-[64px]',
                  isShort
                    ? 'flex-row items-center justify-center gap-1 px-4'
                    : 'flex-col items-center justify-center gap-1 px-1.5 py-2',
                  activeNow && 'kh-schedule-block-now',
                )}
              >
                {durationBadge}
                <span className="text-xs font-extrabold opacity-60" data-tone-ink>—</span>
                <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-80" data-tone-ink>
                  {timeRange}
                </span>
              </button>
            );
          }

          const { tone, label, cat } = resolveActivity(sub.kind, sub.activity, sub.title);
          return (
            <button
              key={lane.id}
              type="button"
              data-tone={tone}
              aria-label={`${label} ${timeRange}`}
              onClick={() => handleOpenBlockDetail({ group, session, block, subgroupId: lane.id })}
              className={cn(
                'kh-tile pressable relative flex w-full text-center',
                isTimeline ? 'h-full' : 'min-h-[64px]',
                isShort
                  ? 'flex-row items-center justify-center gap-1 px-4'
                  : 'flex-col items-center justify-center gap-1 px-1.5 py-2',
                activeNow && 'kh-schedule-block-now',
              )}
            >
              {durationBadge}
              <span className="flex flex-none items-center justify-center" data-tone-ink>
                {sub.kind === 'APPARATUS' ? (
                  <ApparatusIcon apparatus={sub.activity as Apparatus} size={splitIconSize} />
                ) : (
                  <PrepIcon id={cat?.icon ?? 'DUMBBELL'} size={splitIconSize} />
                )}
              </span>
              <span className="text-[10px] font-extrabold tabular-nums leading-none opacity-85" data-tone-ink>
                {timeRange}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  if (filteredEntries.length === 0) {
    return (
      <section className="kh-card p-4">
        <EmptyHint>{t.coach.schedule.noSessionsForDay}</EmptyHint>
      </section>
    );
  }

  if (layoutMode === 'CARDS') {
    return (
      <div className={cn('grid gap-3', filteredEntries.length > 1 && 'md:grid-cols-2 lg:grid-cols-3')}>
        {filteredEntries.map(({ group, sessions }) => {
          const primarySession = sessions[0];
          const isDropGroup = drag.dropTarget?.groupId === group.id;

          return (
            <section
              key={group.id}
              ref={drag.registerGroupDropZone(group.id, primarySession?.id)}
              data-tone={group.tone}
              className="kh-card space-y-2.5 p-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="truncate text-sm font-extrabold text-ink">{group.name}</div>
                  {renderGroupActions(group, sessions)}
                </div>
                {group.subgroups.length > 0 && (
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${group.subgroups.length}, minmax(0, 1fr))` }}
                  >
                    {group.subgroups.map((sg) => (
                      <div
                        key={sg.id}
                        className="rounded-lg bg-inset px-2 py-0.5 text-center text-[11px] font-extrabold text-muted"
                      >
                        {sg.name}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {sessions.map((session) => {
                  const isTargetSession =
                    isDropGroup && (!drag.dropTarget?.sessionId || drag.dropTarget.sessionId === session.id);

                  if (session.blocks.length === 0) {
                    return (
                      <div key={session.id} className="space-y-1.5">
                        {isTargetSession && <div className="kh-schedule-drop-indicator" />}
                        <button
                          type="button"
                          onClick={() => handleAddBlock(group.id, session.id)}
                          className="kh-inner pressable flex w-full items-center justify-center gap-1.5 py-4 text-xs font-extrabold text-muted"
                        >
                          <Plus size={14} /> {t.coach.schedule.addSlot} ({session.startTime}–{session.endTime})
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div key={session.id} className="space-y-1.5">
                      {session.blocks.map((block, idx) => (
                        <div key={block.id} className="space-y-1.5">
                          {isTargetSession && drag.dropTarget?.index === idx && (
                            <div className="kh-schedule-drop-indicator" />
                          )}
                          {renderBlockTile(group, session, block, idx)}
                        </div>
                      ))}
                      {isTargetSession && (drag.dropTarget?.index ?? -1) >= session.blocks.length && (
                        <div className="kh-schedule-drop-indicator" />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  // TIMELINE: Sticky Side-by-Side Matrix
  const { minMin, maxMin, totalHeight, ticks } = timelineBounds;

  const gridTemplateColumns = `3.5rem repeat(${filteredEntries.length}, minmax(8.5rem, 1fr))`;
  const minMatrixWidth = `calc(3.5rem + ${filteredEntries.length * 8.5}rem)`;
  const showNowPill = date === todayDate && nowMinutes >= minMin && nowMinutes <= maxMin;

  return (
    <div ref={scrollContainerRef} className="kh-card overflow-auto max-h-[75dvh] px-3 pb-3 pt-0" data-no-swipe>
      <div className="min-w-full" style={{ minWidth: minMatrixWidth }}>
        {/* Sticky Top Header Row */}
        <div
          className="kh-schedule-sticky-head -mx-3 grid gap-2 border-b border-line px-3 pb-2 pt-3"
          style={{ gridTemplateColumns }}
        >
          <div className="kh-schedule-sticky-corner self-end pb-1 text-[11px] font-extrabold uppercase text-muted">
            {t.coach.schedule.timeCol}
          </div>
          {filteredEntries.map(({ group, sessions }) => (
            <div key={group.id} className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-extrabold text-ink">{group.name}</span>
                {renderGroupActions(group, sessions)}
              </div>
              {group.subgroups.length > 0 && (
                <div
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${group.subgroups.length}, minmax(0, 1fr))` }}
                >
                  {group.subgroups.map((sg) => (
                    <div
                      key={sg.id}
                      className="rounded-md bg-inset px-1.5 py-0.5 text-center text-[10px] font-extrabold text-muted"
                    >
                      {sg.short}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Proportional Time Grid */}
        <div
          className="relative mt-2 grid gap-2"
          style={{
            height: `${totalHeight}px`,
            gridTemplateColumns,
          }}
        >
          {/* Sticky Left Time Ruler */}
          <div className="kh-schedule-sticky-time relative -ml-3 h-full pl-3">
            {ticks.map((m) => (
              <div
                key={m}
                className="absolute left-3 right-1 -translate-y-1/2 text-[10px] font-bold tabular-nums text-muted"
                style={{ top: `${(m - minMin) * TIMELINE_PX_PER_MIN}px` }}
              >
                {formatTimeMinutes(m)}
              </div>
            ))}
            {showNowPill && (
              <div
                className="kh-schedule-now-time absolute left-3 z-10 -translate-y-1/2 text-[10px] tabular-nums"
                style={{ top: `${(nowMinutes - minMin) * TIMELINE_PX_PER_MIN}px` }}
              >
                {formatTimeMinutes(nowMinutes)}
              </div>
            )}
          </div>

          {/* Group Columns */}
          {filteredEntries.map(({ group, sessions }) => {
            const primarySession = sessions[0];
            const columnBlocks = sessions.flatMap((s) =>
              s.blocks.map((block, idx) => ({ session: s, block, idx })),
            );
            const isDropGroup = drag.dropTarget?.groupId === group.id;

            let dropIndicatorTop: number | null = null;
            if (isDropGroup) {
              const targetIdx = drag.dropTarget?.index ?? 0;
              if (columnBlocks.length === 0) {
                const startBase = primarySession ? parseTimeMinutes(primarySession.startTime) : minMin;
                dropIndicatorTop = Math.max(4, (startBase - minMin) * TIMELINE_PX_PER_MIN);
              } else if (targetIdx <= 0) {
                dropIndicatorTop = Math.max(
                  0,
                  (parseTimeMinutes(columnBlocks[0].block.startTime) - minMin) * TIMELINE_PX_PER_MIN - 2,
                );
              } else if (targetIdx >= columnBlocks.length) {
                const last = columnBlocks[columnBlocks.length - 1].block;
                dropIndicatorTop =
                  (parseTimeMinutes(last.endTime) - minMin) * TIMELINE_PX_PER_MIN + 2;
              } else {
                const targetBlock = columnBlocks[targetIdx].block;
                dropIndicatorTop =
                  (parseTimeMinutes(targetBlock.startTime) - minMin) * TIMELINE_PX_PER_MIN - 1;
              }
            }

            return (
              <div
                key={group.id}
                ref={drag.registerGroupDropZone(group.id, primarySession?.id)}
                className="relative h-full rounded-xl bg-inset"
              >
                {ticks.map((m) => (
                  <div
                    key={m}
                    className="pointer-events-none absolute left-0 right-0 border-t border-line"
                    style={{ top: `${(m - minMin) * TIMELINE_PX_PER_MIN}px` }}
                  />
                ))}

                {dropIndicatorTop !== null && (
                  <div
                    className="kh-schedule-drop-indicator absolute left-1 right-1 z-30"
                    style={{ top: `${dropIndicatorTop}px` }}
                  />
                )}

                {columnBlocks.map(({ session, block, idx }) => {
                  const top = (parseTimeMinutes(block.startTime) - minMin) * TIMELINE_PX_PER_MIN;
                  const height = Math.max(
                    TIMELINE_MIN_BLOCK_HEIGHT,
                    (parseTimeMinutes(block.endTime) - parseTimeMinutes(block.startTime)) *
                      TIMELINE_PX_PER_MIN -
                      3,
                  );
                  return (
                    <div
                      key={block.id}
                      className="absolute left-1 right-1"
                      style={{ top: `${top}px`, height: `${height}px` }}
                    >
                      {renderBlockTile(group, session, block, idx, height)}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
