import { Clock, GripVertical, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import type { CoachCompetition, CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../../types';
import { cn } from '../../utils/cn';
import {
  blockMatchesCoachFilter,
  blockMatchesPlaceFilter,
  formatTimeMinutes,
  getBlockSubgroupLanes,
  isBlockActiveNow,
  nowMinutesOf,
  parseTimeMinutes,
  type ScheduleDisplaySession,
} from '../../utils/coachSchedule';
import { todayKey } from '../../utils/dates';
import type { ScheduleDragSource, UseCoachScheduleDragResult } from '../../utils/useCoachScheduleDrag';
import { EmptyHint } from '../common/Tile';
import { CoachBlockTile, SubgroupHeaderStrip } from './CoachBlockTile';
import { CoachScheduleCompetitionTile } from './CoachCompetitionBanner';

export interface ScheduleGroupEntry {
  group: CoachGroup;
  sessions: CoachPlannedSession[];
  displaySessions?: ScheduleDisplaySession[];
  competitions?: CoachCompetition[];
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
    athleteId?: string;
    athleteName?: string;
  }) => void;
  onOpenShiftSession?: (params: {
    group: CoachGroup;
    session: CoachPlannedSession;
  }) => void;
  onOpenCompetition?: (comp: CoachCompetition) => void;
  onAddBlock?: (groupId: string, sessionId?: string) => void;
  onMoveBlockByKeyboard?: (source: ScheduleDragSource, delta: -1 | 1) => void;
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
  onOpenCompetition,
  onAddBlock,
  onMoveBlockByKeyboard,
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
    athleteId?: string;
    athleteName?: string;
  }) => {
    if (onOpenBlockDetail) {
      onOpenBlockDetail(params);
      return;
    }
    openModal({
      type: 'coachBlock',
      groupId: params.group.id,
      athleteId: params.athleteId,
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
        .map((e) => {
          const sourceDisplay: ScheduleDisplaySession[] =
            e.displaySessions ?? e.sessions.map((session) => ({ session }));
          const displaySessions = sourceDisplay
            .filter((ds) => !ds.session.isRest)
            .map((ds) => ({
              ...ds,
              session: {
                ...ds.session,
                blocks: ds.session.blocks.filter(
                  (b) =>
                    blockMatchesPlaceFilter(b, ds.session, e.group, effectivePlaceIds) &&
                    blockMatchesCoachFilter(b, e.group, coachIds),
                ),
              },
            }))
            .filter((ds) => !ds.athleteId || ds.session.blocks.length > 0);
          const competitions = e.competitions ?? [];
          return {
            group: e.group,
            displaySessions,
            sessions: displaySessions.map((ds) => ds.session),
            competitions,
          };
        })
        .filter((e) => e.displaySessions.length > 0 || e.competitions.length > 0),
    [entries, effectivePlaceIds, coachIds],
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastAutoScrollKeyRef = useRef<string | null>(null);
  const nowMinutesRef = useRef(nowMinutes);
  useEffect(() => {
    nowMinutesRef.current = nowMinutes;
  }, [nowMinutes]);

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

    const activeNowMin = nowMinutesRef.current;
    let currentIdx = allBlocks.findIndex((b) => {
      const start = parseTimeMinutes(b.startTime);
      const end = parseTimeMinutes(b.endTime);
      return activeNowMin >= start && activeNowMin < end;
    });
    if (currentIdx === -1) {
      currentIdx = allBlocks.findIndex((b) => parseTimeMinutes(b.startTime) >= activeNowMin);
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
        const el = document.querySelector<HTMLElement>(`[data-schedule-block="${CSS.escape(anchorBlock.id)}"]`);
        if (!el) return;
        const nav = document.querySelector<HTMLElement>('.kh-nav-wrap');
        const headerOffset = (nav ? nav.getBoundingClientRect().bottom : 0) + 12;
        const elTop = el.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: Math.max(0, elTop - headerOffset), behavior: 'auto' });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [isTabActive, date, todayDate, layoutMode, filteredEntries, timelineBounds.minMin]);

  const isEntryCompOnly = (displaySessions: ScheduleDisplaySession[], competitions: CoachCompetition[]) =>
    competitions.length > 0 && displaySessions.reduce((sum, ds) => sum + ds.session.blocks.length, 0) === 0;

  const renderGroupActions = (group: CoachGroup, displaySessions: ScheduleDisplaySession[], isCompOnly = false) => {
    if (isCompOnly) return null;
    const groupSessions = displaySessions.filter((ds) => !ds.athleteId).map((ds) => ds.session);
    const primarySession = groupSessions[0];
    const shiftSession = groupSessions.find((s) => s.blocks.length > 0);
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
    athleteMeta?: { athleteId?: string; athleteName?: string },
  ) => {
    const isIndividual = Boolean(athleteMeta?.athleteId);
    const dragSource = {
      groupId: group.id,
      sessionId: session.id,
      blockId: block.id,
      index,
    };
    const handleProps = drag.getHandleProps(dragSource);
    const tileDragProps = isIndividual ? {} : (drag.getTileDragProps?.(dragSource) ?? {});

    return (
      <CoachBlockTile
        key={`${athleteMeta?.athleteId ?? 'group'}:${block.id}`}
        group={group}
        block={block}
        prepCatMap={prepCatMap}
        code={code}
        lang={lang}
        activeNow={isBlockActiveNow(block, date, nowMinutes, todayDate)}
        heightPx={heightPx}
        athleteBadge={athleteMeta?.athleteName}
        wrapperRef={isIndividual ? undefined : drag.registerBlockEl(group.id, block.id)}
        wrapperProps={{ ...tileDragProps, 'data-schedule-block': block.id } as typeof tileDragProps}
        renderDragHandle={
          isIndividual
            ? undefined
            : (toneForHandle) => (
                <button
                  type="button"
                  data-no-swipe
                  data-drag-handle="true"
                  data-tone={toneForHandle}
                  data-tone-ink
                  aria-label={t.coach.schedule.dragBlock}
                  title={t.coach.schedule.dragBlock}
                  {...handleProps}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (!onMoveBlockByKeyboard) return;
                    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                    e.preventDefault();
                    e.stopPropagation();
                    onMoveBlockByKeyboard(dragSource, e.key === 'ArrowUp' ? -1 : 1);
                    window.requestAnimationFrame(() => {
                      document
                        .querySelector<HTMLElement>(`[data-schedule-block="${CSS.escape(block.id)}"] [data-drag-handle="true"]`)
                        ?.focus();
                    });
                  }}
                  className="kh-tile-btn absolute left-1 top-1 z-10 !size-7 cursor-grab active:cursor-grabbing opacity-75 hover:opacity-100"
                >
                  <GripVertical size={13} />
                </button>
              )
        }
        onSelect={(subgroupId) =>
          handleOpenBlockDetail({
            group,
            session,
            block,
            subgroupId,
            athleteId: athleteMeta?.athleteId,
            athleteName: athleteMeta?.athleteName,
          })
        }
      />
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
        {filteredEntries.map(({ group, displaySessions, competitions }) => {
          const isCompOnly = isEntryCompOnly(displaySessions, competitions);
          const primarySession = displaySessions.find((ds) => !ds.athleteId)?.session;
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
                  {renderGroupActions(group, displaySessions, isCompOnly)}
                </div>
                <SubgroupHeaderStrip subgroups={group.subgroups} />
              </div>

              {competitions.length > 0 && (
                <div className="space-y-1.5">
                  {competitions.map((comp) => (
                    <CoachScheduleCompetitionTile
                      key={comp.id}
                      competition={comp}
                      onSelect={() => onOpenCompetition?.(comp)}
                    />
                  ))}
                </div>
              )}

              {!isCompOnly && (
                <div className="space-y-2">
                  {displaySessions.map(({ session, athleteId, athleteName }) => {
                    const isTargetSession =
                      !athleteId &&
                      isDropGroup &&
                      (!drag.dropTarget?.sessionId || drag.dropTarget.sessionId === session.id);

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
                      <div key={`${athleteId ?? 'group'}:${session.id}`} className="space-y-1.5">
                        {session.blocks.map((block, idx) => (
                          <div key={`${athleteId ?? 'group'}:${block.id}`} className="space-y-1.5">
                            {isTargetSession && drag.dropTarget?.index === idx && (
                              <div className="kh-schedule-drop-indicator" />
                            )}
                            {renderBlockTile(group, session, block, idx, undefined, { athleteId, athleteName })}
                          </div>
                        ))}
                        {isTargetSession && (drag.dropTarget?.index ?? -1) >= session.blocks.length && (
                          <div className="kh-schedule-drop-indicator" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  // TIMELINE: Pure competition-only day fallback (no empty 08:00–20:00 grid)
  const anyTimelineBlocks = filteredEntries.some((e) => e.sessions.some((s) => s.blocks.length > 0));
  if (!anyTimelineBlocks && filteredEntries.some((e) => e.competitions.length > 0)) {
    const compEntries = filteredEntries.filter((e) => e.competitions.length > 0);
    return (
      <div className={cn('grid gap-3', compEntries.length > 1 && 'md:grid-cols-2 lg:grid-cols-3')}>
        {compEntries.map(({ group, competitions }) => (
          <section key={group.id} data-tone={group.tone} className="kh-card space-y-2.5 p-3">
            <div className="truncate text-sm font-extrabold text-ink">{group.name}</div>
            <div className="space-y-1.5">
              {competitions.map((comp) => (
                <CoachScheduleCompetitionTile key={comp.id} competition={comp} onSelect={() => onOpenCompetition?.(comp)} />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  // TIMELINE: Sticky Side-by-Side Matrix
  const { minMin, maxMin, totalHeight, ticks } = timelineBounds;

  const columnWidthsRem = filteredEntries.map(({ group, sessions }) => {
    let maxLanes = 1;
    for (const s of sessions) {
      for (const b of s.blocks) {
        if (b.splitBySubgroup) {
          maxLanes = Math.max(maxLanes, getBlockSubgroupLanes(b, group).length);
        }
      }
    }
    return maxLanes > 1 ? maxLanes * 7 : 8.5;
  });
  const gridTemplateColumns = `3.5rem ${columnWidthsRem.map((w) => `minmax(${w}rem, ${w}fr)`).join(' ')}`;
  const totalColsRem = columnWidthsRem.reduce((sum, w) => sum + w, 0);
  const minMatrixWidth = `calc(3.5rem + ${totalColsRem}rem + ${filteredEntries.length * 0.5}rem)`;
  const showNowPill = date === todayDate && nowMinutes >= minMin && nowMinutes <= maxMin;

  return (
    <div ref={scrollContainerRef} className="kh-card overflow-auto max-h-[75dvh] pb-3 pt-0">
      <div className="min-w-full pr-3" style={{ minWidth: `max(100%, ${minMatrixWidth})` }}>
        {/* Sticky Top Header Row */}
        <div
          className="kh-schedule-sticky-head -mr-3 grid gap-2 border-b border-line pr-3"
          style={{ gridTemplateColumns }}
        >
          <div className="kh-schedule-sticky-corner flex items-end pl-2.5 pt-3 pb-3 text-[11px] font-extrabold uppercase text-muted">
            {t.coach.schedule.timeCol}
          </div>
          {filteredEntries.map(({ group, displaySessions, competitions }) => {
            const isCompOnly = isEntryCompOnly(displaySessions, competitions);
            return (
              <div key={group.id} className="space-y-1 pt-3 pb-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-extrabold text-ink">{group.name}</span>
                  {renderGroupActions(group, displaySessions, isCompOnly)}
                </div>
                <SubgroupHeaderStrip subgroups={group.subgroups} useShort compact />
                {competitions.length > 0 && !isCompOnly && (
                  <div className="space-y-1">
                    {competitions.map((comp) => (
                      <CoachScheduleCompetitionTile key={comp.id} competition={comp} compact onSelect={() => onOpenCompetition?.(comp)} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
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
          <div className="kh-schedule-sticky-time h-full pl-2.5">
            {ticks.map((m) => (
              <div
                key={m}
                className="absolute left-2.5 right-1 -translate-y-1/2 text-[10px] font-bold tabular-nums text-muted"
                style={{ top: `${(m - minMin) * TIMELINE_PX_PER_MIN}px` }}
              >
                {formatTimeMinutes(m)}
              </div>
            ))}
            {showNowPill && (
              <div
                className="kh-schedule-now-time absolute left-2.5 z-10 -translate-y-1/2 text-[10px] tabular-nums"
                style={{ top: `${(nowMinutes - minMin) * TIMELINE_PX_PER_MIN}px` }}
              >
                {formatTimeMinutes(nowMinutes)}
              </div>
            )}
          </div>

          {/* Group Columns */}
          {filteredEntries.map(({ group, displaySessions, competitions }) => {
            const isCompOnly = isEntryCompOnly(displaySessions, competitions);
            const primarySession = displaySessions.find((ds) => !ds.athleteId)?.session;
            const columnBlocks = displaySessions.flatMap(({ session, athleteId, athleteName }) =>
              session.blocks.map((block, idx) => ({ session, block, idx, athleteId, athleteName })),
            );
            const groupColumnBlocks = columnBlocks.filter((cb) => !cb.athleteId);
            const isDropGroup = drag.dropTarget?.groupId === group.id;

            let dropIndicatorTop: number | null = null;
            if (isDropGroup) {
              const targetIdx = drag.dropTarget?.index ?? 0;
              if (groupColumnBlocks.length === 0) {
                const startBase = primarySession ? parseTimeMinutes(primarySession.startTime) : minMin;
                dropIndicatorTop = Math.max(4, (startBase - minMin) * TIMELINE_PX_PER_MIN);
              } else if (targetIdx <= 0) {
                dropIndicatorTop = Math.max(
                  0,
                  (parseTimeMinutes(groupColumnBlocks[0].block.startTime) - minMin) * TIMELINE_PX_PER_MIN - 2,
                );
              } else if (targetIdx >= groupColumnBlocks.length) {
                const last = groupColumnBlocks[groupColumnBlocks.length - 1].block;
                dropIndicatorTop =
                  (parseTimeMinutes(last.endTime) - minMin) * TIMELINE_PX_PER_MIN + 2;
              } else {
                const targetBlock = groupColumnBlocks[targetIdx].block;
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

                {isCompOnly && (
                  <div className="sticky top-2 z-10 space-y-1.5 p-1.5">
                    {competitions.map((comp) => (
                      <CoachScheduleCompetitionTile key={comp.id} competition={comp} onSelect={() => onOpenCompetition?.(comp)} />
                    ))}
                  </div>
                )}

                {dropIndicatorTop !== null && (
                  <div
                    className="kh-schedule-drop-indicator absolute left-1 right-1 z-30"
                    style={{ top: `${dropIndicatorTop}px` }}
                  />
                )}

                {columnBlocks.map(({ session, block, idx, athleteId, athleteName }) => {
                  const top = (parseTimeMinutes(block.startTime) - minMin) * TIMELINE_PX_PER_MIN;
                  const height = Math.max(
                    TIMELINE_MIN_BLOCK_HEIGHT,
                    (parseTimeMinutes(block.endTime) - parseTimeMinutes(block.startTime)) *
                      TIMELINE_PX_PER_MIN -
                      3,
                  );
                  return (
                    <div
                      key={`${athleteId ?? 'group'}:${block.id}`}
                      className="absolute left-1 right-1"
                      style={{ top: `${top}px`, height: `${height}px` }}
                    >
                      {renderBlockTile(group, session, block, idx, height, { athleteId, athleteName })}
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
