import { ChevronLeft, ChevronRight, LayoutGrid, MapPin, Plus, RotateCcw, Rows3, User } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { restoreCoachBlockDelete, snapshotCoachBlockDelete } from '../../context/coachUndoActions';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { prepCategoryName } from '../../data/prepCategories';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import type { Apparatus } from '../../types';
import { cn } from '../../utils/cn';
import {
  deleteCoachBlockFromDay,
  moveCoachBlockBetweenGroups,
  nowMinutesOf,
  resolveEffectiveGroupDay,
} from '../../utils/coachSchedule';
import { formatDay, shiftDay, todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useCoachScheduleDrag } from '../../utils/useCoachScheduleDrag';
import { ActionDock } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, Segmented } from '../common/Controls';
import { ReturnToTodayButton, useFitsSideButton } from '../common/ReturnToTodayButton';
import { EmptyHint } from '../common/Tile';
import { DayNavigator } from '../training/DayNavigator';
import { CoachScheduleGrid, type ScheduleGroupEntry } from './CoachScheduleGrid';
import { CoachScheduleWeekView } from './CoachScheduleWeekView';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';
import { CoachBlockDetailModal } from './modals/CoachBlockDetailModal';
import { CoachShiftSessionModal } from './modals/CoachShiftSessionModal';

interface DetailTarget {
  groupId: string;
  date: string;
  sessionId: string;
  blockId: string;
  subgroupId?: string;
}

interface ShiftTarget {
  groupId: string;
  date: string;
  sessionId: string;
}

export function CoachScheduleView() {
  const { state, mutate, confirm, activeTab, selectedDate, setSelectedDate, openModal, lang, code, t } = useApp();
  const { open: tourOpen, closeTour } = useCoachPageTour('schedule');

  const [scope, setScope] = useState<'MY' | 'ALL'>(() => readUiState().coachFilters?.schedule?.scope ?? 'MY');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[] | undefined>(
    () => readUiState().coachFilters?.schedule?.selectedGroupIds,
  );
  const [placeIds, setPlaceIds] = useState<string[]>(() => {
    const saved = readUiState().coachFilters?.schedule;
    if (saved?.placeIds) return saved.placeIds;
    return saved?.placeFilterId ? [saved.placeFilterId] : [];
  });
  const [coachIds, setCoachIds] = useState<string[]>(() => readUiState().coachFilters?.schedule?.coachIds ?? []);
  const [viewMode, setViewMode] = useState<'DAY' | 'WEEK'>(() => readUiState().coachFilters?.schedule?.viewMode ?? 'DAY');
  const [layoutMode, setLayoutMode] = useState<'TIMELINE' | 'CARDS'>(
    () => readUiState().coachFilters?.schedule?.layoutMode ?? 'TIMELINE',
  );
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [detailTarget, setDetailTarget] = useState<DetailTarget | null>(null);
  const [shiftTarget, setShiftTarget] = useState<ShiftTarget | null>(null);

  const today = todayKey();
  const [nowMinutes, setNowMinutes] = useState(() => nowMinutesOf());
  useEffect(() => {
    if (selectedDate !== today) return;
    const tid = window.setTimeout(() => {
      setNowMinutes(nowMinutesOf());
    }, 0);
    const id = window.setInterval(() => {
      setNowMinutes(nowMinutesOf());
    }, 30_000);
    return () => {
      window.clearTimeout(tid);
      window.clearInterval(id);
    };
  }, [selectedDate, today]);

  const monday = state.settings.weekStartsOnMonday;
  const weekStart = weekStartOf(selectedDate, monday);
  const currentWeekStart = weekStartOf(today, monday);
  const weekNavRef = useRef<HTMLDivElement>(null);
  const fitsSide = useFitsSideButton(weekNavRef);
  const [weekDir, setWeekDir] = useState<'next' | 'prev' | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const weekGesture = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    startTime: number;
    locked: 'h' | 'v' | null;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    locked: null,
  });

  const stepWeek = (delta: 1 | -1) => {
    setWeekDir(delta > 0 ? 'next' : 'prev');
    setSelectedDate(shiftDay(selectedDate, delta * 7));
  };
  const onWeekPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    weekGesture.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      locked: null,
    };
  };
  const onWeekPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = weekGesture.current;
    if (g.pointerId !== e.pointerId || g.locked === 'v') return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.locked === null) {
      if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) {
        g.locked = 'v';
        return;
      }
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.1) {
        g.locked = 'h';
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      } else {
        return;
      }
    }
    setDragX(Math.max(-44, Math.min(44, dx * 0.55)));
  };
  const finishWeekGesture = (e: PointerEvent<HTMLDivElement>, commit: boolean) => {
    const g = weekGesture.current;
    if (g.pointerId !== e.pointerId) return;
    if (g.locked === 'h') {
      const dx = e.clientX - g.startX;
      if (
        commit &&
        (Math.abs(dx) > 40 || (Math.abs(dx) / Math.max(1, performance.now() - g.startTime) > 0.35 && Math.abs(dx) > 16))
      ) {
        stepWeek(dx < 0 ? 1 : -1);
      }
    }
    weekGesture.current.pointerId = null;
    weekGesture.current.locked = null;
    setDragging(false);
    setDragX(0);
  };

  const persistScheduleFilters = useCallback(
    (next: {
      scope?: 'MY' | 'ALL';
      selectedGroupIds?: string[] | undefined;
      placeIds?: string[];
      coachIds?: string[];
      viewMode?: 'DAY' | 'WEEK';
      layoutMode?: 'TIMELINE' | 'CARDS';
    }) => {
      patchCoachFilters('schedule', {
        scope: next.scope ?? scope,
        selectedGroupIds: 'selectedGroupIds' in next ? next.selectedGroupIds : selectedGroupIds,
        placeIds: next.placeIds ?? placeIds,
        coachIds: next.coachIds ?? coachIds,
        viewMode: next.viewMode ?? viewMode,
        layoutMode: next.layoutMode ?? layoutMode,
      });
    },
    [scope, selectedGroupIds, placeIds, coachIds, viewMode, layoutMode],
  );

  const updateViewMode = (next: 'DAY' | 'WEEK') => {
    setViewMode(next);
    persistScheduleFilters({ viewMode: next });
  };

  const updateLayoutMode = (next: 'TIMELINE' | 'CARDS') => {
    setLayoutMode(next);
    persistScheduleFilters({ layoutMode: next });
  };

  const updateScope = (next: 'MY' | 'ALL') => {
    setScope(next);
    setSelectedGroupIds(undefined);
    persistScheduleFilters({ scope: next, selectedGroupIds: undefined });
  };

  const togglePlace = (id: string) => {
    const next = placeIds.includes(id) ? placeIds.filter((p) => p !== id) : [...placeIds, id];
    setPlaceIds(next);
    persistScheduleFilters({ placeIds: next });
  };

  const toggleCoach = (id: string) => {
    const next = coachIds.includes(id) ? coachIds.filter((c) => c !== id) : [...coachIds, id];
    setCoachIds(next);
    persistScheduleFilters({ coachIds: next });
  };

  const preview = useMemo(
    () => (tourOpen && state.coachGroups.length === 0 ? getCoachTourPreview(lang) : null),
    [tourOpen, state.coachGroups.length, lang],
  );

  const sourceGroups = useMemo(
    () => (preview ? [preview.group] : state.coachGroups),
    [preview, state.coachGroups],
  );

  const myCoachId = useMemo(() => state.coachPeople.find((p) => p.isMe)?.id, [state.coachPeople]);

  const scopedGroups = useMemo(() => {
    if (scope === 'MY' && myCoachId) {
      const mine = sourceGroups.filter((g) => g.coachIds.includes(myCoachId));
      return mine.length > 0 ? mine : sourceGroups;
    }
    return sourceGroups;
  }, [scope, myCoachId, sourceGroups]);

  const selectedGroupIdSet = useMemo(() => {
    if (selectedGroupIds === undefined) {
      return new Set(scopedGroups.map((g) => g.id));
    }
    return new Set(selectedGroupIds);
  }, [selectedGroupIds, scopedGroups]);

  const toggleGroupChip = (groupId: string) => {
    const current = selectedGroupIds === undefined ? scopedGroups.map((g) => g.id) : selectedGroupIds;
    const next = current.includes(groupId) ? current.filter((id) => id !== groupId) : [...current, groupId];
    setSelectedGroupIds(next);
    persistScheduleFilters({ selectedGroupIds: next });
  };

  const hasCustomGroupSelection = useMemo(
    () => selectedGroupIds !== undefined && scopedGroups.some((g) => !selectedGroupIdSet.has(g.id)),
    [selectedGroupIds, scopedGroups, selectedGroupIdSet],
  );

  const hasActiveFilters = scope !== 'MY' || placeIds.length > 0 || coachIds.length > 0 || hasCustomGroupSelection;

  const resetFilters = () => {
    setScope('MY');
    setSelectedGroupIds(undefined);
    setPlaceIds([]);
    setCoachIds([]);
    persistScheduleFilters({
      scope: 'MY',
      selectedGroupIds: undefined,
      placeIds: [],
      coachIds: [],
    });
  };

  const visibleGroups = useMemo(
    () => scopedGroups.filter((g) => selectedGroupIdSet.has(g.id)),
    [scopedGroups, selectedGroupIdSet],
  );

  const dayEntries: ScheduleGroupEntry[] = useMemo(
    () =>
      visibleGroups.map((group) => {
        if (preview && group.id === preview.group.id) {
          return { group, sessions: [preview.session] };
        }
        return {
          group,
          sessions: resolveEffectiveGroupDay(state, group, selectedDate).sessions,
        };
      }),
    [visibleGroups, preview, state, selectedDate],
  );

  // Dynamic fade edges on the horizontal group chip strip
  const chipStripRef = useRef<HTMLDivElement>(null);
  const [chipFade, setChipFade] = useState<{ left: boolean; right: boolean }>({ left: false, right: false });

  const updateChipFade = useCallback(() => {
    const el = chipStripRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setChipFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const el = chipStripRef.current;
    if (!el) return;
    updateChipFade();
    el.addEventListener('scroll', updateChipFade, { passive: true });
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateChipFade);
      ro.observe(el);
    }
    return () => {
      el.removeEventListener('scroll', updateChipFade);
      ro?.disconnect();
    };
  }, [updateChipFade, scopedGroups]);

  const drag = useCoachScheduleDrag((source, target) => {
    const fromGroup = state.coachGroups.find((g) => g.id === source.groupId);
    const toGroup = state.coachGroups.find((g) => g.id === target.groupId);
    if (!fromGroup || !toGroup) return;
    mutate((s) =>
      moveCoachBlockBetweenGroups(s, {
        date: selectedDate,
        fromGroup,
        fromSessionId: source.sessionId,
        blockId: source.blockId,
        toGroup,
        toSessionId: target.sessionId,
        toIndex: target.index,
        scope: 'DAY',
      }),
    );
  });

  // Resolve live entities for local modals
  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);

  const resolvedDetail = useMemo(() => {
    if (!detailTarget) return null;
    if (preview && detailTarget.groupId === preview.group.id) {
      const block = preview.session.blocks.find((b) => b.id === detailTarget.blockId);
      if (!block) return null;
      return { group: preview.group, session: preview.session, block };
    }
    const group = state.coachGroups.find((g) => g.id === detailTarget.groupId);
    if (!group) return null;
    const resolved = resolveEffectiveGroupDay(state, group, detailTarget.date);
    const session =
      resolved.sessions.find((s) => s.id === detailTarget.sessionId) ??
      resolved.sessions.find((s) => s.blocks.some((b) => b.id === detailTarget.blockId));
    if (!session) return null;
    const block = session.blocks.find((b) => b.id === detailTarget.blockId);
    if (!block) return null;
    return { group, session, block };
  }, [detailTarget, preview, state]);

  const resolvedShift = useMemo(() => {
    if (!shiftTarget) return null;
    const group = state.coachGroups.find((g) => g.id === shiftTarget.groupId);
    if (!group) return null;
    const resolved = resolveEffectiveGroupDay(state, group, shiftTarget.date);
    const session = resolved.sessions.find((s) => s.id === shiftTarget.sessionId);
    if (!session) return null;
    return { group, session };
  }, [shiftTarget, state]);

  const handleDeleteDetailBlock = async () => {
    if (!detailTarget || !resolvedDetail) return;
    const { group, session, block } = resolvedDetail;
    const actLabel =
      block.kind === 'APPARATUS'
        ? code(block.activity as Apparatus)
        : prepCatMap.get(block.activity)
          ? prepCategoryName(prepCatMap.get(block.activity)!, lang)
          : block.title || block.activity;
    const confirmed = await confirm({
      title: t.confirm.deleteTitle,
      message: `${actLabel} (${block.startTime}–${block.endTime})`,
      danger: true,
    });
    if (!confirmed) return;

    const snap = snapshotCoachBlockDelete(state, group.id, detailTarget.date, 'DAY');
    mutate((s) => deleteCoachBlockFromDay(s, group, detailTarget.date, session.id, block.id, 'DAY'));
    setDetailTarget(null);
    offerRemovalUndo(() => mutate((s) => restoreCoachBlockDelete(s, snap)), { label: t.common.deleted });
  };

  return (
    <div className="space-y-3">
      {/* 1. Date / Week Navigator */}
      <div data-tour-id="coach-schedule-day">
        {viewMode === 'DAY' ? (
          <DayNavigator ignoreFocus />
        ) : (
          <div ref={weekNavRef} className="space-y-1.5" data-no-swipe>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                className="kh-icon-btn pressable"
                onClick={() => stepWeek(-1)}
                aria-label={t.plan.prevWeek}
              >
                <ChevronLeft size={20} />
              </button>
              <div
                onPointerDown={onWeekPointerDown}
                onPointerMove={onWeekPointerMove}
                onPointerUp={(e) => finishWeekGesture(e, true)}
                onPointerCancel={(e) => finishWeekGesture(e, false)}
                style={{
                  touchAction: 'pan-y',
                  transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
                  transition: dragging ? 'none' : 'transform 180ms var(--ease-soft)',
                }}
                className="flex h-11 min-w-[12.5rem] items-center justify-center overflow-hidden rounded-full border border-line bg-card px-4 text-sm font-extrabold capitalize"
              >
                <span
                  key={weekStart}
                  className={cn(weekDir === 'next' && 'anim-day-next', weekDir === 'prev' && 'anim-day-prev')}
                >
                  {formatDay(weekStart, lang, 'short')} – {formatDay(shiftDay(weekStart, 6), lang, 'short')}
                </span>
              </div>
              <button
                type="button"
                className="kh-icon-btn pressable"
                onClick={() => stepWeek(1)}
                aria-label={t.plan.nextWeek}
              >
                <ChevronRight size={20} />
              </button>
              {weekStart !== currentWeekStart && fitsSide && (
                <ReturnToTodayButton
                  label={t.plan.todaysWeek}
                  onClick={() => {
                    setWeekDir(weekStart < currentWeekStart ? 'next' : 'prev');
                    setSelectedDate(today);
                  }}
                />
              )}
            </div>
            {weekStart !== currentWeekStart && !fitsSide && (
              <div className="flex justify-center">
                <ReturnToTodayButton
                  label={t.plan.todaysWeek}
                  onClick={() => {
                    setWeekDir(weekStart < currentWeekStart ? 'next' : 'prev');
                    setSelectedDate(today);
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Centered Day | Week + Neutral Filter Icon + Icon-Only Reset */}
      <div
        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"
        data-no-swipe
        data-tour-id="coach-schedule-controls"
      >
        <div />
        <Segmented
          value={viewMode}
          onChange={updateViewMode}
          label={t.coach.schedule.viewMode}
          variant="pill"
          className="!w-auto"
          options={[
            { value: 'DAY', label: t.coach.schedule.dayView },
            { value: 'WEEK', label: t.coach.schedule.weekView },
          ]}
        />
        <div className="flex items-center justify-end gap-1.5">
          {hasActiveFilters && (
            <button
              type="button"
              className="kh-icon-btn pressable"
              onClick={resetFilters}
              aria-label={t.common.resetFilters}
              title={t.common.resetFilters}
            >
              <RotateCcw size={16} />
            </button>
          )}
          <FilterToggleButton
            open={filtersOpen}
            onToggle={() => setFiltersOpen((v) => !v)}
            label={t.common.filters}
          />
        </div>
      </div>

      {/* 3. Collapsible Filter Drawer */}
      <Collapse open={filtersOpen}>
        <div className="kh-card space-y-3 p-3" data-no-swipe>
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">
              {t.coach.schedule.scopeFilter}
            </div>
            <Segmented
              value={scope}
              onChange={updateScope}
              label={t.coach.schedule.scopeFilter}
              className="!w-auto"
              options={[
                { value: 'MY', label: t.coach.schedule.myGroups },
                { value: 'ALL', label: t.coach.schedule.allGym },
              ]}
            />
          </div>

          {state.coachPlaces.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">
                {t.coach.schedule.placesFilter}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {state.coachPlaces.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-tone={p.tone ?? 'NEUTRAL'}
                    className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                    aria-pressed={placeIds.includes(p.id)}
                    onClick={() => togglePlace(p.id)}
                  >
                    <MapPin size={12} /> {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {state.coachPeople.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">
                {t.coach.schedule.coachesFilter}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {state.coachPeople.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    data-tone={c.tone}
                    className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                    aria-pressed={coachIds.includes(c.id)}
                    onClick={() => toggleCoach(c.id)}
                  >
                    <User size={12} /> {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Collapse>

      {/* 4. Group Selection Strip + Persistent Double-Button Layout Toggle */}
      <div className="flex items-center gap-2" data-no-swipe>
        <div
          ref={chipStripRef}
          className="kh-chip-scroll-fade flex-1 min-w-0"
          data-fade-left={chipFade.left ? 'true' : undefined}
          data-fade-right={chipFade.right ? 'true' : undefined}
        >
          {scopedGroups.map((g) => (
            <button
              key={g.id}
              type="button"
              data-tone={g.tone}
              className="kh-chip pressable !min-h-8 !px-2.5 !text-xs flex-none"
              aria-pressed={selectedGroupIdSet.has(g.id)}
              onClick={() => toggleGroupChip(g.id)}
            >
              {g.name}
            </button>
          ))}
        </div>

        <div className="flex-none">
          <Segmented
            value={layoutMode}
            onChange={updateLayoutMode}
            label={t.coach.schedule.viewMode}
            variant="pill"
            className="!w-auto"
            options={[
              {
                value: 'TIMELINE',
                label: <LayoutGrid size={16} />,
                ariaLabel: viewMode === 'DAY' ? t.coach.schedule.timelineView : t.coach.schedule.weekGridView,
                holdLabel: viewMode === 'DAY' ? t.coach.schedule.timelineView : t.coach.schedule.weekGridView,
                title: viewMode === 'DAY' ? t.coach.schedule.timelineView : t.coach.schedule.weekGridView,
              },
              {
                value: 'CARDS',
                label: <Rows3 size={16} />,
                ariaLabel: viewMode === 'DAY' ? t.coach.schedule.cardsView : t.coach.schedule.weekCardsView,
                holdLabel: viewMode === 'DAY' ? t.coach.schedule.cardsView : t.coach.schedule.weekCardsView,
                title: viewMode === 'DAY' ? t.coach.schedule.cardsView : t.coach.schedule.weekCardsView,
              },
            ]}
          />
        </div>
      </div>

      {/* 5. Schedule Body */}
      <div data-tour-id="coach-schedule-grid">
        {visibleGroups.length === 0 ? (
          <section className="kh-card p-4">
            <EmptyHint>{t.coach.schedule.noGroupsSelected}</EmptyHint>
          </section>
        ) : viewMode === 'DAY' ? (
          <CoachScheduleGrid
            entries={dayEntries}
            date={selectedDate}
            layoutMode={layoutMode}
            placeIds={placeIds}
            coachIds={coachIds}
            nowMinutes={nowMinutes}
            todayDate={today}
            drag={drag}
            isTabActive={activeTab === 'schedule'}
            onOpenBlockDetail={({ group, session, block, subgroupId }) => {
              const matchedDate =
                weekDaysOf(weekStart).find((d) =>
                  resolveEffectiveGroupDay(state, group, d).sessions.some(
                    (s) => s.id === session.id && s.blocks.some((b) => b.id === block.id),
                  ),
                ) ?? selectedDate;
              setDetailTarget({
                groupId: group.id,
                date: matchedDate,
                sessionId: session.id,
                blockId: block.id,
                subgroupId,
              });
            }}
            onOpenShiftSession={({ group, session }) =>
              setShiftTarget({
                groupId: group.id,
                date: selectedDate,
                sessionId: session.id,
              })
            }
            onAddBlock={(groupId, sessionId) =>
              openModal({
                type: 'coachBlock',
                groupId,
                date: selectedDate,
                sessionId,
                defaultScope: 'DAY',
              })
            }
          />
        ) : (
          <CoachScheduleWeekView
            weekStart={weekStart}
            groups={visibleGroups}
            layoutMode={layoutMode}
            placeIds={placeIds}
            coachIds={coachIds}
            nowMinutes={nowMinutes}
            todayDate={today}
            onSelectDay={(d) => {
              setSelectedDate(d);
              updateViewMode('DAY');
            }}
            onOpenBlockDetail={({ group, session, block, subgroupId }) => {
              const matchedDate =
                weekDaysOf(weekStart).find((d) =>
                  resolveEffectiveGroupDay(state, group, d).sessions.some(
                    (s) => s.id === session.id && s.blocks.some((b) => b.id === block.id),
                  ),
                ) ?? selectedDate;
              setDetailTarget({
                groupId: group.id,
                date: matchedDate,
                sessionId: session.id,
                blockId: block.id,
                subgroupId,
              });
            }}
            onAddBlock={(date, groupId) =>
              openModal({
                type: 'coachBlock',
                groupId,
                date,
                defaultScope: 'DAY',
              })
            }
          />
        )}
      </div>

      {/* 6. Local Modals */}
      {detailTarget && resolvedDetail && (
        <CoachBlockDetailModal
          group={resolvedDetail.group}
          date={detailTarget.date}
          session={resolvedDetail.session}
          block={resolvedDetail.block}
          subgroupId={detailTarget.subgroupId}
          onEdit={() => {
            const target = detailTarget;
            setDetailTarget(null);
            openModal({
              type: 'coachBlock',
              groupId: target.groupId,
              date: target.date,
              sessionId: target.sessionId,
              blockId: target.blockId,
              defaultScope: 'DAY',
            });
          }}
          onDelete={handleDeleteDetailBlock}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {shiftTarget && resolvedShift && (
        <CoachShiftSessionModal
          group={resolvedShift.group}
          date={shiftTarget.date}
          session={resolvedShift.session}
          onClose={() => setShiftTarget(null)}
        />
      )}

      {/* 7. ActionDock & Spotlight Tour */}
      <ActionDock
        tab="schedule"
        label={t.coach.nav.schedule}
        actions={[
          {
            id: 'add-slot',
            icon: <Plus size={20} strokeWidth={2.5} />,
            label: t.coach.schedule.addSlot,
            tone: 'SR',
            onClick: () =>
              openModal({
                type: 'coachBlock',
                date: selectedDate,
                groupId: visibleGroups.length === 1 ? visibleGroups[0].id : undefined,
                defaultScope: 'DAY',
                dockId: 'add-slot',
              }),
          },
        ]}
      />

      <CoachSpotlightTour
        tab="schedule"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-schedule-day', title: t.coach.tour.schedule.dayTitle, body: t.coach.tour.schedule.dayBody },
          {
            targetId: 'coach-schedule-controls',
            title: t.coach.tour.schedule.controlsTitle,
            body: t.coach.tour.schedule.controlsBody,
          },
          { targetId: 'coach-schedule-grid', title: t.coach.tour.schedule.gridTitle, body: t.coach.tour.schedule.gridBody },
        ]}
      />
    </div>
  );
}
