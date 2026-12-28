import { LayoutGrid, MapPin, Plus, RotateCcw, Rows3, Share2, User } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { restoreCoachBlockDelete, snapshotCoachBlockDelete } from '../../context/coachUndoActions';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { prepCategoryName } from '../../data/prepCategories';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import type { Apparatus } from '../../types';
import { useNowMinutes } from '../../utils/coachClock';
import { getGroupCompetitionsForDate } from '../../utils/coachCompetitions';
import { isGroupArchived } from '../../utils/coachGroups';
import {
  deleteCoachAthleteBlockFromDay,
  deleteCoachBlockFromDay,
  moveCoachBlockBetweenGroups,
  resolveEffectiveAthleteDay,
  resolveEffectiveGroupDay,
  resolveScheduleDayForGroup,
} from '../../utils/coachSchedule';
import { formatWeekRange, shiftDay, todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useCoachScheduleDrag } from '../../utils/useCoachScheduleDrag';
import { ActionDock } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { ChipMulti, FilterToggleButton, Segmented } from '../common/Controls';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { EmptyHint } from '../common/Tile';
import { DayNavigator } from '../training/DayNavigator';
import { CoachScheduleGrid, type ScheduleGroupEntry } from './CoachScheduleGrid';
import { CoachScheduleWeekView } from './CoachScheduleWeekView';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';
import { CoachBlockDetailModal } from './modals/CoachBlockDetailModal';
import { CoachShiftSessionModal } from './modals/CoachShiftSessionModal';

const LazyCoachSchedulePdfModal = lazy(() =>
  import('./modals/CoachSchedulePdfModal').then((m) => ({ default: m.CoachSchedulePdfModal })),
);
const LazyCoachShareChooserModal = lazy(() =>
  import('./modals/CoachShareChooserModal').then((m) => ({ default: m.CoachShareChooserModal })),
);

interface DetailTarget {
  groupId: string;
  date: string;
  sessionId: string;
  blockId: string;
  subgroupId?: string;
  athleteId?: string;
  athleteName?: string;
}

interface ShiftTarget {
  groupId: string;
  date: string;
  sessionId: string;
}

export function CoachScheduleView() {
  const { state, mutate, lang, code, t } = useAppState();
  const { confirm, activeTab, selectedDate, setSelectedDate, openModal } = useAppUi();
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
  const nowMinutes = useNowMinutes(activeTab === 'schedule' && selectedDate === today);

  const monday = state.settings.weekStartsOnMonday;
  const weekStart = weekStartOf(selectedDate, monday);
  const currentWeekStart = weekStartOf(today, monday);
  const [weekCalendarOpen, setWeekCalendarOpen] = useState(false);
  const [shareChooserOpen, setShareChooserOpen] = useState(false);
  const [pdfExportOpen, setPdfExportOpen] = useState(false);
  const [externalWeekDir, setExternalWeekDir] = useState<'next' | 'prev' | null>(null);

  const stepWeek = (delta: 1 | -1) => {
    setExternalWeekDir(null);
    setSelectedDate(shiftDay(selectedDate, delta * 7));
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

  const updatePlaceIds = (next: string[]) => {
    setPlaceIds(next);
    persistScheduleFilters({ placeIds: next });
  };

  const updateCoachIds = (next: string[]) => {
    setCoachIds(next);
    persistScheduleFilters({ coachIds: next });
  };

  const preview = useMemo(
    () => (tourOpen && state.coachGroups.length === 0 ? getCoachTourPreview(lang) : null),
    [tourOpen, state.coachGroups.length, lang],
  );

  const sourceGroups = useMemo(() => {
    if (preview) return [preview.group];
    const dateSet = viewMode === 'DAY' ? new Set([selectedDate]) : new Set(weekDaysOf(weekStart));
    return state.coachGroups.filter((g) => {
      if (isGroupArchived(g)) return false;
      if (!g.isTemporary) return true;
      return state.coachDayPlans.some(
        (dp) => dp.groupId === g.id && !dp.isRest && dateSet.has(dp.date),
      );
    });
  }, [preview, state.coachGroups, state.coachDayPlans, viewMode, selectedDate, weekStart]);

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

  const {
    coachGroups,
    coachAthletes,
    coachRecurringPlans,
    coachDayPlans,
    coachAthleteRecurringPlans,
    coachAthleteDayPlans,
    coachCompetitions,
  } = state;

  const dayEntries: ScheduleGroupEntry[] = useMemo(
    () =>
      visibleGroups.map((group) => {
        if (preview && group.id === preview.group.id) {
          return {
            group,
            sessions: [preview.session],
            displaySessions: [{ session: preview.session }],
            competitions: [],
          };
        }
        const displaySessions = resolveScheduleDayForGroup(
          {
            coachAthletes,
            coachRecurringPlans,
            coachDayPlans,
            coachAthleteRecurringPlans,
            coachAthleteDayPlans,
            coachCompetitions,
          },
          group,
          selectedDate,
        );
        return {
          group,
          sessions: displaySessions.filter((ds) => !ds.athleteId).map((ds) => ds.session),
          displaySessions,
          competitions: getGroupCompetitionsForDate(coachCompetitions, group.id, selectedDate),
        };
      }),
    [
      visibleGroups,
      preview,
      coachAthletes,
      coachRecurringPlans,
      coachDayPlans,
      coachAthleteRecurringPlans,
      coachAthleteDayPlans,
      coachCompetitions,
      selectedDate,
    ],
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
    const group = coachGroups.find((g) => g.id === detailTarget.groupId);
    if (!group) return null;
    const resolved = detailTarget.athleteId
      ? resolveEffectiveAthleteDay(
          {
            coachAthletes,
            coachRecurringPlans,
            coachDayPlans,
            coachAthleteRecurringPlans,
            coachAthleteDayPlans,
            coachCompetitions,
          },
          group,
          detailTarget.athleteId,
          detailTarget.date,
        )
      : resolveEffectiveGroupDay({ coachRecurringPlans, coachDayPlans, coachCompetitions }, group, detailTarget.date);
    const session =
      resolved.sessions.find((s) => s.id === detailTarget.sessionId) ??
      resolved.sessions.find((s) => s.blocks.some((b) => b.id === detailTarget.blockId));
    if (!session) return null;
    const block = session.blocks.find((b) => b.id === detailTarget.blockId);
    if (!block) return null;
    return { group, session, block };
  }, [
    detailTarget,
    preview,
    coachGroups,
    coachAthletes,
    coachRecurringPlans,
    coachDayPlans,
    coachAthleteRecurringPlans,
    coachAthleteDayPlans,
    coachCompetitions,
  ]);

  const resolvedShift = useMemo(() => {
    if (!shiftTarget) return null;
    const group = coachGroups.find((g) => g.id === shiftTarget.groupId);
    if (!group) return null;
    const resolved = resolveEffectiveGroupDay({ coachRecurringPlans, coachDayPlans, coachCompetitions }, group, shiftTarget.date);
    const session = resolved.sessions.find((s) => s.id === shiftTarget.sessionId);
    if (!session) return null;
    return { group, session };
  }, [shiftTarget, coachGroups, coachRecurringPlans, coachDayPlans, coachCompetitions]);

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

    if (detailTarget.athleteId) {
      const athId = detailTarget.athleteId;
      const targetDate = detailTarget.date;
      const prevDay = state.coachAthleteDayPlans.find(
        (dp) => dp.date === targetDate && dp.groupId === group.id && dp.athleteId === athId,
      );
      mutate((s) => deleteCoachAthleteBlockFromDay(s, group, athId, targetDate, session.id, block.id, 'DAY'));
      setDetailTarget(null);
      offerRemovalUndo(
        () =>
          mutate((s) => {
            const dayId = `${targetDate}:${group.id}:${athId}`;
            const restDays = s.coachAthleteDayPlans.filter(
              (dp) => dp.id !== dayId && !(dp.date === targetDate && dp.groupId === group.id && dp.athleteId === athId),
            );
            return { ...s, coachAthleteDayPlans: prevDay ? [...restDays, prevDay] : restDays };
          }),
        { label: t.common.deleted },
      );
      return;
    }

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
          <div className="space-y-1.5">
            <PeriodNavigator
              periodKey={weekStart}
              label={
                <span className="capitalize">
                  {formatWeekRange(weekStart, shiftDay(weekStart, 6), lang)}
                </span>
              }
              pickLabel={t.plan.pickWeek}
              prevLabel={t.plan.prevWeek}
              nextLabel={t.plan.nextWeek}
              onStep={stepWeek}
              onPick={() => {
                setExternalWeekDir(null);
                setWeekCalendarOpen(true);
              }}
              showReturn={weekStart !== currentWeekStart}
              returnLabel={t.plan.todaysWeek}
              onReturn={() => {
                setExternalWeekDir(weekStart < currentWeekStart ? 'next' : 'prev');
                setSelectedDate(today);
              }}
              externalDir={externalWeekDir}
            />
          </div>
        )}
      </div>

      {/* 2. Centered Day | Week + Neutral Filter Icon + Icon-Only Reset */}
      <div
        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"
        data-tour-id="coach-schedule-controls"
      >
        <div />
        <Segmented
          value={viewMode}
          onChange={updateViewMode}
          label={t.coach.schedule.viewMode}
          uniform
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
        <div className="kh-card space-y-3 p-3">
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
              <ChipMulti
                values={placeIds}
                onChange={updatePlaceIds}
                label={t.coach.schedule.placesFilter}
                options={state.coachPlaces.map((p) => ({
                  value: p.id,
                  tone: p.tone ?? 'NEUTRAL',
                  label: (
                    <>
                      <MapPin size={12} /> {p.name}
                    </>
                  ),
                }))}
              />
            </div>
          )}

          {state.coachPeople.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">
                {t.coach.schedule.coachesFilter}
              </div>
              <ChipMulti
                values={coachIds}
                onChange={updateCoachIds}
                label={t.coach.schedule.coachesFilter}
                options={state.coachPeople.map((c) => ({
                  value: c.id,
                  tone: c.tone,
                  label: (
                    <>
                      <User size={12} /> {c.name}
                    </>
                  ),
                }))}
              />
            </div>
          )}
        </div>
      </Collapse>

      {/* 4. Group Selection Strip + Persistent Double-Button Layout Toggle */}
      <div className="flex items-center gap-1.5">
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
            className="!w-auto !p-0.5 !gap-0.5 [&>button]:!min-h-7 [&>button]:!px-2.5"
            options={[
              {
                value: 'TIMELINE',
                label: <LayoutGrid size={14} />,
                ariaLabel: viewMode === 'DAY' ? t.coach.schedule.timelineView : t.coach.schedule.weekGridView,
                holdLabel: viewMode === 'DAY' ? t.coach.schedule.timelineView : t.coach.schedule.weekGridView,
                title: viewMode === 'DAY' ? t.coach.schedule.timelineView : t.coach.schedule.weekGridView,
              },
              {
                value: 'CARDS',
                label: <Rows3 size={14} />,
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
            onOpenBlockDetail={({ group, session, block, subgroupId, athleteId, athleteName }) =>
              setDetailTarget({
                groupId: group.id,
                date: selectedDate,
                sessionId: session.id,
                blockId: block.id,
                subgroupId,
                athleteId,
                athleteName,
              })
            }
            onOpenShiftSession={({ group, session }) =>
              setShiftTarget({
                groupId: group.id,
                date: selectedDate,
                sessionId: session.id,
              })
            }
            onOpenCompetition={(comp) =>
              openModal({
                type: 'coachCompetition',
                groupId: comp.groupId,
                competitionId: comp.id,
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
            onMoveBlockByKeyboard={(source, delta) => {
              const group = coachGroups.find((g) => g.id === source.groupId);
              const sessionBlocks = dayEntries
                .find((e) => e.group.id === source.groupId)
                ?.sessions.find((s) => s.id === source.sessionId)?.blocks;
              const toIndex = source.index + delta;
              if (!group || !sessionBlocks || toIndex < 0 || toIndex >= sessionBlocks.length) return;
              mutate((s) =>
                moveCoachBlockBetweenGroups(s, {
                  date: selectedDate,
                  fromGroup: group,
                  fromSessionId: source.sessionId,
                  blockId: source.blockId,
                  toGroup: group,
                  toSessionId: source.sessionId,
                  toIndex,
                  scope: 'DAY',
                }),
              );
            }}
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
            onOpenBlockDetail={({ date, group, session, block, subgroupId, athleteId, athleteName }) =>
              setDetailTarget({
                groupId: group.id,
                date,
                sessionId: session.id,
                blockId: block.id,
                subgroupId,
                athleteId,
                athleteName,
              })
            }
            onOpenCompetition={(comp) =>
              openModal({
                type: 'coachCompetition',
                groupId: comp.groupId,
                competitionId: comp.id,
              })
            }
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
          athleteName={detailTarget.athleteName}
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
              athleteId: target.athleteId,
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

      {weekCalendarOpen && (
        <MonthCalendarModal
          mode="week"
          title={t.plan.pickWeek}
          anchorDate={weekStart}
          selectedWeekStart={weekStart}
          prevLabel={t.plan.prevWeek}
          nextLabel={t.plan.nextWeek}
          footerLabel={t.plan.todaysWeek}
          onFooterClick={() => {
            setExternalWeekDir(weekStart < currentWeekStart ? 'next' : 'prev');
            setSelectedDate(today);
          }}
          onSelectDay={(day) => {
            const pickedWeekStart = weekStartOf(day, monday);
            setExternalWeekDir(pickedWeekStart === weekStart ? null : pickedWeekStart > weekStart ? 'next' : 'prev');
            setSelectedDate(day);
          }}
          onClose={() => setWeekCalendarOpen(false)}
        />
      )}

      {shareChooserOpen && (
        <Suspense fallback={null}>
          <LazyCoachShareChooserModal
            onShareLink={() => {
              setShareChooserOpen(false);
              openModal({
                type: 'coachSharePlan',
                groupId: visibleGroups[0]?.id,
                weekStart,
                date: viewMode === 'DAY' ? selectedDate : undefined,
                scope: viewMode === 'DAY' ? 'DAY' : 'WEEK',
                dockId: 'share-schedule',
              });
            }}
            onSharePdf={() => {
              setShareChooserOpen(false);
              setPdfExportOpen(true);
            }}
            onClose={() => setShareChooserOpen(false)}
          />
        </Suspense>
      )}

      {pdfExportOpen && (
        <Suspense fallback={null}>
          <LazyCoachSchedulePdfModal
            initialMode={viewMode}
            initialDate={selectedDate}
            initialGroupIds={visibleGroups.map((g) => g.id)}
            dockId="share-schedule"
            onClose={() => setPdfExportOpen(false)}
          />
        </Suspense>
      )}

      {/* 7. ActionDock & Spotlight Tour */}
      <ActionDock
        tab="schedule"
        label={t.coach.nav.schedule}
        actions={[
          {
            id: 'share-schedule',
            icon: <Share2 size={20} strokeWidth={2.2} />,
            label: t.coach.share.shareBtn,
            tone: 'COND',
            onClick: () => setShareChooserOpen(true),
          },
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
          {
            targetSelector: '[data-dock-action="add-slot"]',
            fallbackSelectors: ['[data-dock]'],
            title: t.coach.tour.schedule.dockAddTitle,
            body: t.coach.tour.schedule.dockAddBody,
          },
          {
            targetSelector: '[data-dock-action="share-schedule"]',
            fallbackSelectors: ['[data-dock]'],
            title: t.coach.tour.schedule.dockPdfTitle,
            body: t.coach.tour.schedule.dockPdfBody,
          },
        ]}
      />
    </div>
  );
}
