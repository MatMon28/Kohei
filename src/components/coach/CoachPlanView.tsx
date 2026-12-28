import {
  BookmarkCheck, BookmarkPlus, ChevronDown, Copy, Download, Plus, RotateCcw, Share2,
} from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { restoreGroupCompetitionsTraining } from '../../context/actions';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, CoachAthlete, CoachGroup, CoachPlannedSession, PrepCategory } from '../../types';
import { cn } from '../../utils/cn';
import { getGroupCompetitionsForDate } from '../../utils/coachCompetitions';
import { getActiveInjuriesForAthlete } from '../../utils/coachGroupMode';
import { isGroupArchived, orderGroupAthletes } from '../../utils/coachGroups';
import {
  athleteHasWeekOverride,
  clearCoachDayOverride,
  type EffectiveAthleteDay,
  type EffectiveGroupDay,
  getBlockSubgroupLanes,
  hasUnderlyingGroupTraining,
  resetCoachAthleteDayToGroup,
  resolveEffectiveAthleteDay,
  resolveEffectiveGroupDay,
  saveCoachAthleteDayOverride,
  saveCoachAthleteRecurringDay,
  saveCoachDayOverride,
  saveCoachRecurringDay,
} from '../../utils/coachSchedule';
import { formatDay, formatWeekRange, parseDay, shiftDay, todayKey, weekdayKeyOf } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { scheduleScrollToBlockFocus, scrollToTileTop, suppressNextExpandScroll } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { computeTileGridSpans } from '../../utils/tileGrid';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint } from '../common/Tile';
import { CoachPlanCompetitionBanner, CoachPlanCompetitionChip } from './CoachCompetitionBanner';
import { CoachPlanDayEditor } from './CoachPlanDayEditor';
import { PlanDayCard } from '../plan/PlanDayCard';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';
import { useCoachTour } from './coachTourState';
import { CoachSaveWeekModal } from './modals/CoachSaveWeekModal';

const LazyCoachSchedulePdfModal = lazy(() =>
  import('./modals/CoachSchedulePdfModal').then((m) => ({ default: m.CoachSchedulePdfModal })),
);

function CoachWeekCalendarModal({
  group,
  athleteId,
  weekStart,
  currentWeekStart,
  weekDates,
  onSelectWeek,
  onClose,
}: {
  group: CoachGroup;
  athleteId?: string;
  weekStart: string;
  currentWeekStart: string;
  weekDates: string[];
  onSelectWeek: (ws: string) => void;
  onClose: () => void;
}) {
  const { state, t } = useApp();
  const monday = state.settings.weekStartsOnMonday;

  const plannedDays = useMemo(() => {
    const set = new Set<string>();
    if (athleteId) {
      for (const dp of state.coachAthleteDayPlans) {
        if (dp.groupId === group.id && dp.athleteId === athleteId && !dp.isRest && dp.sessions.some((s) => s.blocks.length > 0)) {
          set.add(dp.date);
        }
      }
      for (const date of weekDates) {
        const resolved = resolveEffectiveAthleteDay(state, group, athleteId, date);
        if (!resolved.isRest && resolved.sessions.some((s) => s.blocks.length > 0)) {
          set.add(date);
        }
      }
    } else {
      for (const dp of state.coachDayPlans) {
        if (dp.groupId === group.id && !dp.isRest && dp.sessions.some((s) => s.blocks.length > 0)) {
          set.add(dp.date);
        }
      }
      for (const date of weekDates) {
        const resolved = resolveEffectiveGroupDay(state, group, date);
        if (!resolved.isRest && resolved.sessions.some((s) => s.blocks.length > 0)) {
          set.add(date);
        }
      }
    }
    for (const comp of state.coachCompetitions) {
      if (comp.groupId !== group.id) continue;
      if (athleteId && !comp.participants.some((p) => p.athleteId === athleteId)) continue;
      set.add(comp.date);
    }
    return set;
  }, [state, group, athleteId, weekDates]);

  return (
    <MonthCalendarModal
      mode="week"
      title={t.plan.pickWeek}
      anchorDate={weekStart}
      selectedWeekStart={weekStart}
      markedDates={plannedDays}
      prevLabel={t.plan.prevWeek}
      nextLabel={t.plan.nextWeek}
      footerLabel={t.plan.todaysWeek}
      onFooterClick={() => onSelectWeek(currentWeekStart)}
      onSelectDay={(day) => onSelectWeek(weekStartOf(day, monday))}
      onClose={onClose}
    />
  );
}

export function CoachPlanView() {
  const { state, mutate, openModal, t, lang, apparatusName, planFocusDate, clearPlanFocusDate } = useApp();
  const { open: tourOpen, closeTour } = useCoachPageTour('plan');
  const coachTour = useCoachTour();
  const monday = state.settings.weekStartsOnMonday;
  const today = todayKey();
  const currentWeekStart = weekStartOf(today, monday);

  const [weekStart, setWeekStart] = useState(currentWeekStart);
  const [weekDir, setWeekDir] = useState<'next' | 'prev' | null>(null);

  const [weekCalendar, setWeekCalendar] = useState(false);
  const [saveWeekOpen, setSaveWeekOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    () => state.coachGroups.find((g) => !isGroupArchived(g))?.id ?? '',
  );
  const [selectedAthleteId, setSelectedAthleteId] = useState<string | null>(null);
  const [personPickerOpen, setPersonPickerOpen] = useState(false);
  const [athletePdfTarget, setAthletePdfTarget] = useState<{ mode: 'DAY' | 'WEEK'; date: string } | null>(null);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [expandedBlockByDay, setExpandedBlockByDay] = useState<Record<string, string | null>>({});
  const [seenFocusDate, setSeenFocusDate] = useState<string | null>(null);

  const dayEls = useRef<Record<string, HTMLElement | null>>({});
  const blockEls = useRef<Record<string, HTMLElement | null>>({});
  const cancelScrollRef = useRef<(() => void) | null>(null);
  const pendingFinishFocusRef = useRef<{ date: string; blockId: string | null } | null>(null);

  useEffect(() => () => {
    cancelScrollRef.current?.();
  }, []);

  // Sync view when jumping from an imported plan via openPlanForDate.
  if (planFocusDate !== seenFocusDate) {
    setSeenFocusDate(planFocusDate);
    if (planFocusDate) {
      setWeekStart(weekStartOf(planFocusDate, monday));
      const matching = state.coachDayPlans
        .filter((dp) => dp.date === planFocusDate)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const targetGroupId = matching.find((dp) => state.coachGroups.some((g) => g.id === dp.groupId))?.groupId;
      if (targetGroupId) setSelectedGroupId(targetGroupId);
      setExpandedDay(planFocusDate);
    }
  }

  useEffect(() => {
    if (!planFocusDate) return;
    const targetDate = planFocusDate;
    suppressNextExpandScroll(400);
    cancelScrollRef.current?.();
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        scrollToTileTop(dayEls.current[targetDate]);
      });
    });
    cancelScrollRef.current = () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
    clearPlanFocusDate();
  }, [planFocusDate, clearPlanFocusDate]);

  useEffect(() => {
    const pending = pendingFinishFocusRef.current;
    if (!pending || pending.date !== expandedDay) return;
    pendingFinishFocusRef.current = null;
    suppressNextExpandScroll(400);
    cancelScrollRef.current?.();
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (pending.blockId && blockEls.current[pending.blockId]) {
          cancelScrollRef.current = scheduleScrollToBlockFocus(
            () => blockEls.current[pending.blockId!] ?? dayEls.current[pending.date] ?? null,
            { waitForCollapse: true },
          );
        } else {
          cancelScrollRef.current = scheduleScrollToBlockFocus(
            () => dayEls.current[pending.date] ?? null,
            { waitForCollapse: true, align: 'top' },
          );
        }
      });
    });
    cancelScrollRef.current = () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [expandedDay]);

  const weekDates = useMemo(() => weekDaysOf(weekStart), [weekStart]);

  const visibleGroups = useMemo(() => {
    const weekDateSet = new Set(weekDates);
    return state.coachGroups.filter((g) => {
      if (isGroupArchived(g)) return false;
      if (!g.isTemporary) return true;
      return state.coachDayPlans.some(
        (dp) => dp.groupId === g.id && (weekDateSet.has(dp.date) || g.id === selectedGroupId),
      );
    });
  }, [state.coachGroups, state.coachDayPlans, weekDates, selectedGroupId]);

  const activeGroup: CoachGroup | undefined = useMemo(
    () => visibleGroups.find((g) => g.id === selectedGroupId) ?? visibleGroups[0],
    [visibleGroups, selectedGroupId],
  );

  const groupAthletes: CoachAthlete[] = useMemo(() => {
    if (!activeGroup) return [];
    return orderGroupAthletes(
      activeGroup,
      state.coachAthletes.filter((a) => a.groupIds.includes(activeGroup.id)),
    );
  }, [state.coachAthletes, activeGroup]);

  const selectedAthlete: CoachAthlete | null = useMemo(
    () => (selectedAthleteId ? groupAthletes.find((a) => a.id === selectedAthleteId) ?? null : null),
    [groupAthletes, selectedAthleteId],
  );

  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);

  const weekOffsetWeeks = Math.round((parseDay(weekStart).getTime() - parseDay(currentWeekStart).getTime()) / (7 * 86_400_000));
  const weekOffsetLabel = weekOffsetWeeks === 0
    ? null
    : weekOffsetWeeks > 0
      ? fmt(t.plan.weeksAhead, { n: weekOffsetWeeks })
      : fmt(t.plan.weeksAgo, { n: Math.abs(weekOffsetWeeks) });
  const weekRangeLabel = formatWeekRange(weekDates[0], weekDates[6], lang);

  const weekHasBlocks = useMemo(() => {
    if (!activeGroup) return false;
    return weekDates.some((date) => {
      const resolved = selectedAthlete
        ? resolveEffectiveAthleteDay(state, activeGroup, selectedAthlete.id, date)
        : resolveEffectiveGroupDay(state, activeGroup, date);
      return !resolved.isRest && resolved.sessions.some((s) => s.blocks.length > 0);
    });
  }, [activeGroup, selectedAthlete, weekDates, state]);

  if (!activeGroup) {
    const showPreview = tourOpen || coachTour?.phase === 'INTRO';
    const preview = showPreview ? getCoachTourPreview(lang) : null;
    return (
      <div className="space-y-3">
        <section className="kh-card p-4" data-tour-id="coach-plan-week">
          <EmptyHint
            action={(
              <button type="button" className="kh-btn pressable" data-variant="solid" onClick={() => openModal({ type: 'coachGroup' })}>
                <Plus size={16} /> {t.coach.groups.createGroup}
              </button>
            )}
          >
            {t.coach.training.noGroupsYet}
          </EmptyHint>
        </section>
        {preview && (
          <div data-tour-id="coach-plan-days" className="space-y-2 opacity-90 pointer-events-none" aria-hidden="true">
            <section className="kh-card p-3" data-tone={preview.group.tone}>
              <div className="text-sm font-extrabold" data-tone-ink>{preview.group.name}</div>
              <div className="text-xs opacity-75" data-tone-ink>
                {preview.session.startTime}–{preview.session.endTime} · {preview.session.blocks.length} {t.coach.training.blocksCount}
              </div>
            </section>
          </div>
        )}
        <CoachSpotlightTour
          tab="plan"
          open={tourOpen}
          onClose={closeTour}
          steps={[
            { targetId: 'coach-plan-week', title: t.coach.tour.plan.weekTitle, body: t.coach.tour.plan.weekBody },
            { targetId: 'coach-plan-days', title: t.coach.tour.plan.daysTitle, body: t.coach.tour.plan.daysBody },
          ]}
        />
      </div>
    );
  }

  const focusBlock = (blockId: string, waitForCollapse = true) => {
    cancelScrollRef.current?.();
    cancelScrollRef.current = scheduleScrollToBlockFocus(() => blockEls.current[blockId] ?? null, { waitForCollapse });
  };

  const changeWeek = (next: string, dir: 'next' | 'prev' | null = null) => {
    setWeekDir(dir);
    if (next !== weekStart) setExpandedDay(null);
    setWeekStart(next);
  };
  const stepWeek = (delta: 1 | -1) => changeWeek(shiftDay(weekStart, delta * 7), delta > 0 ? 'next' : 'prev');

  const openDay = (date: string, isRest: boolean) => {
    if (isRest) return;
    if (expandedDay === date) {
      setExpandedDay(null);
      return;
    }
    setExpandedDay(date);
    setExpandedBlockByDay((prev) => ({ ...prev, [date]: null }));
  };

  const handleToggleRest = (date: string, currentlyRest: boolean, sessions: CoachPlannedSession[]) => {
    if (!currentlyRest && expandedDay === date) setExpandedDay(null);
    if (selectedAthlete) {
      mutate((s) => saveCoachAthleteDayOverride(s, activeGroup.id, selectedAthlete.id, date, !currentlyRest, sessions));
      return;
    }
    mutate((s) => saveCoachDayOverride(s, activeGroup.id, date, !currentlyRest, sessions));
  };

  const handleResetToRecurring = (date: string) => {
    const prevOverride = state.coachDayPlans.find((dp) => dp.date === date && dp.groupId === activeGroup.id);
    mutate((s) => clearCoachDayOverride(s, activeGroup.id, date));
    if (prevOverride) {
      offerRemovalUndo(
        () => mutate((s) => ({
          ...s,
          coachDayPlans: [
            ...s.coachDayPlans.filter((dp) => dp.id !== prevOverride.id && !(dp.date === date && dp.groupId === activeGroup.id)),
            prevOverride,
          ],
        })),
        { label: t.coach.plan.resetToRecurring },
      );
    }
  };

  const handleResetToGroup = (date: string) => {
    if (!selectedAthlete) return;
    const athId = selectedAthlete.id;
    const wd = weekdayKeyOf(date);
    const prevDay = state.coachAthleteDayPlans.find(
      (dp) => dp.date === date && dp.groupId === activeGroup.id && dp.athleteId === athId,
    );
    const prevRec = state.coachAthleteRecurringPlans.find(
      (rp) => rp.groupId === activeGroup.id && rp.athleteId === athId && rp.weekday === wd,
    );
    mutate((s) => resetCoachAthleteDayToGroup(s, activeGroup.id, athId, date));
    if (prevDay || prevRec) {
      offerRemovalUndo(
        () => mutate((s) => {
          const dayId = `${date}:${activeGroup.id}:${athId}`;
          const recId = `${activeGroup.id}:${athId}:${wd}`;
          const nextDays = s.coachAthleteDayPlans.filter(
            (dp) => dp.id !== dayId && !(dp.date === date && dp.groupId === activeGroup.id && dp.athleteId === athId),
          );
          if (prevDay) nextDays.push(prevDay);
          const nextRecs = s.coachAthleteRecurringPlans.filter(
            (rp) => rp.id !== recId && !(rp.groupId === activeGroup.id && rp.athleteId === athId && rp.weekday === wd),
          );
          if (prevRec) nextRecs.push(prevRec);
          return { ...s, coachAthleteDayPlans: nextDays, coachAthleteRecurringPlans: nextRecs };
        }),
        { label: t.coach.plan.resetToGroup },
      );
    }
  };

  const handleSetAsRecurring = (date: string, resolved: EffectiveGroupDay | EffectiveAthleteDay) => {
    const wd = weekdayKeyOf(date);
    if (selectedAthlete) {
      const athId = selectedAthlete.id;
      const prevOverride = state.coachAthleteDayPlans.find(
        (dp) => dp.date === date && dp.groupId === activeGroup.id && dp.athleteId === athId,
      );
      const prevRecurring = state.coachAthleteRecurringPlans.find(
        (rp) => rp.groupId === activeGroup.id && rp.athleteId === athId && rp.weekday === wd,
      );
      mutate((s) => saveCoachAthleteRecurringDay(s, activeGroup.id, athId, wd, resolved.isRest, resolved.sessions, date));
      offerRemovalUndo(
        () => mutate((s) => {
          const recId = `${activeGroup.id}:${athId}:${wd}`;
          const nextRec = s.coachAthleteRecurringPlans.filter(
            (rp) => rp.id !== recId && !(rp.groupId === activeGroup.id && rp.athleteId === athId && rp.weekday === wd),
          );
          if (prevRecurring) nextRec.push(prevRecurring);
          const ovId = `${date}:${activeGroup.id}:${athId}`;
          const nextDay = s.coachAthleteDayPlans.filter(
            (dp) => dp.id !== ovId && !(dp.date === date && dp.groupId === activeGroup.id && dp.athleteId === athId),
          );
          if (prevOverride) nextDay.push(prevOverride);
          return { ...s, coachAthleteRecurringPlans: nextRec, coachAthleteDayPlans: nextDay };
        }),
        { label: t.coach.plan.setAsRecurring },
      );
      return;
    }

    const prevOverride = state.coachDayPlans.find((dp) => dp.date === date && dp.groupId === activeGroup.id);
    const prevRecurring = state.coachRecurringPlans.find((rp) => rp.groupId === activeGroup.id && rp.weekday === wd);
    mutate((s) => saveCoachRecurringDay(s, activeGroup.id, wd, resolved.isRest, resolved.sessions, date));
    offerRemovalUndo(
      () => mutate((s) => {
        const recId = `${activeGroup.id}:${wd}`;
        const nextRec = s.coachRecurringPlans.filter((rp) => rp.id !== recId && !(rp.groupId === activeGroup.id && rp.weekday === wd));
        if (prevRecurring) nextRec.push(prevRecurring);
        const ovId = `${date}:${activeGroup.id}`;
        const nextDay = s.coachDayPlans.filter((dp) => dp.id !== ovId && !(dp.date === date && dp.groupId === activeGroup.id));
        if (prevOverride) nextDay.push(prevOverride);
        return { ...s, coachRecurringPlans: nextRec, coachDayPlans: nextDay };
      }),
      { label: t.coach.plan.setAsRecurring },
    );
  };

  const finishDay = (currentDate: string) => {
    const idx = weekDates.indexOf(currentDate);
    for (let i = idx + 1; i < weekDates.length; i += 1) {
      const candidate = weekDates[i];
      const resolved = selectedAthlete
        ? resolveEffectiveAthleteDay(state, activeGroup, selectedAthlete.id, candidate)
        : resolveEffectiveGroupDay(state, activeGroup, candidate);
      if (!resolved.isRest) {
        const firstBlock = resolved.sessions.find((s) => s.blocks.length > 0)?.blocks[0]?.id ?? null;
        suppressNextExpandScroll(400);
        pendingFinishFocusRef.current = { date: candidate, blockId: firstBlock };
        setExpandedDay(candidate);
        setExpandedBlockByDay((prev) => ({ ...prev, [candidate]: firstBlock }));
        return;
      }
    }
    setExpandedDay(null);
  };

  const collectDayActivities = (sessions: CoachPlannedSession[]) => {
    const apparatusSet = new Set<Apparatus>();
    const prepList: PrepCategory[] = [];
    const seenPrep = new Set<string>();
    for (const s of sessions) {
      if (s.isRest) continue;
      for (const b of s.blocks) {
        if (b.splitBySubgroup) {
          for (const lane of getBlockSubgroupLanes(b, activeGroup)) {
            if (!lane.detail) continue;
            if (lane.detail.kind === 'APPARATUS') {
              apparatusSet.add(lane.detail.activity as Apparatus);
            } else if (!seenPrep.has(lane.detail.activity)) {
              const cat = prepCatMap.get(lane.detail.activity);
              if (cat) {
                seenPrep.add(cat.id);
                prepList.push(cat);
              }
            }
          }
        } else if (b.kind === 'APPARATUS') {
          apparatusSet.add(b.activity as Apparatus);
        } else if (!seenPrep.has(b.activity)) {
          const cat = prepCatMap.get(b.activity);
          if (cat) {
            seenPrep.add(cat.id);
            prepList.push(cat);
          }
        }
      }
    }
    return { apparatus: [...apparatusSet], prepCategories: prepList };
  };

  return (
    <div className="anim-stagger space-y-2.5">
      {/* 1. Canvas-floating Week Navigator */}
      <div className="space-y-1.5" data-tour-id="coach-plan-week">
        <PeriodNavigator
          periodKey={weekStart}
          label={<span className="block truncate leading-tight">{weekRangeLabel}</span>}
          sublabel={weekOffsetLabel ? <span className="block text-[11px] font-bold leading-tight text-muted">{weekOffsetLabel}</span> : undefined}
          pickLabel={t.plan.pickWeek}
          prevLabel={t.plan.prevWeek}
          nextLabel={t.plan.nextWeek}
          onStep={stepWeek}
          onPick={() => { setWeekDir(null); setWeekCalendar(true); }}
          showReturn={weekStart !== currentWeekStart}
          returnLabel={t.plan.todaysWeek}
          onReturn={() => changeWeek(currentWeekStart, weekStart < currentWeekStart ? 'next' : 'prev')}
          externalDir={weekDir}
        />
      </div>

      {/* 2. Centered Icon-Only Action Circles (hold to peek label) */}
      <div className="flex items-center justify-center gap-1.5" data-tour-id="coach-plan-actions">
        <button
          type="button"
          className="kh-icon-btn pressable !size-[2.375rem]"
          aria-label={t.plan.reusablePlans}
          title={t.plan.reusablePlans}
          data-toggle-hold-label={t.plan.reusablePlans}
          onClick={() => openModal({ type: 'coachPlanTemplates', groupId: activeGroup.id, weekStart })}
        >
          <BookmarkCheck size={16} />
        </button>
        {weekHasBlocks && (
          <button
            type="button"
            className="kh-icon-btn pressable !size-[2.375rem]"
            aria-label={t.coach.plan.savePlan}
            title={t.coach.plan.savePlan}
            data-toggle-hold-label={t.coach.plan.savePlan}
            onClick={() => setSaveWeekOpen(true)}
          >
            <BookmarkPlus size={16} />
          </button>
        )}
        <button
          type="button"
          className="kh-icon-btn pressable !size-[2.375rem]"
          aria-label={t.plan.copyPastWeek}
          title={t.plan.copyPastWeek}
          data-toggle-hold-label={t.plan.copyPastWeek}
          onClick={() => openModal({
            type: 'coachCopyWeek',
            groupId: activeGroup.id,
            toWeekStart: weekStart,
            athleteId: selectedAthlete?.id,
          })}
        >
          <Copy size={16} />
        </button>
        {weekHasBlocks && (
          <button
            type="button"
            className="kh-icon-btn pressable !size-[2.375rem]"
            aria-label={t.coach.share.shareBtn}
            title={t.coach.share.shareBtn}
            data-toggle-hold-label={t.coach.share.shareBtn}
            onClick={() => {
              if (selectedAthlete) {
                setAthletePdfTarget({
                  mode: expandedDay ? 'DAY' : 'WEEK',
                  date: expandedDay ?? weekStart,
                });
                return;
              }
              openModal({
                type: 'coachSharePlan',
                groupId: activeGroup.id,
                weekStart,
                date: expandedDay ?? undefined,
                scope: expandedDay ? 'DAY' : 'WEEK',
              });
            }}
          >
            <Share2 size={16} />
          </button>
        )}
        <button
          type="button"
          className="kh-icon-btn pressable !size-[2.375rem]"
          aria-label={t.coach.share.importBtn}
          title={t.coach.share.importBtn}
          data-toggle-hold-label={t.coach.share.importBtn}
          onClick={() => openModal({
            type: 'coachImportPlan',
            defaultWeekStart: weekStart,
            onImported: ({ targetGroupId, focusDate }) => {
              setSelectedGroupId(targetGroupId);
              setSelectedAthleteId(null);
              setPersonPickerOpen(false);
              setWeekStart(weekStartOf(focusDate, monday));
              setExpandedDay(focusDate);
            },
          })}
        >
          <Download size={16} />
        </button>
      </div>

      {/* 3. Centered Group Selector Chips (+ inline per-person picker on active chip re-click) */}
      <div className="space-y-1.5" data-tour-id="coach-plan-groups">
        <div className="flex flex-wrap justify-center gap-1.5">
          {visibleGroups.map((g) => {
            const isSelected = activeGroup.id === g.id;
            const baseLabel = g.isTemporary ? `${g.name} (${t.coach.share.temporarySuffix})` : g.name;
            const label = isSelected && selectedAthlete ? `${g.name} · ${selectedAthlete.name}` : baseLabel;
            return (
              <button
                key={g.id}
                type="button"
                data-tone={g.tone}
                aria-pressed={isSelected}
                aria-expanded={isSelected && groupAthletes.length > 0 ? personPickerOpen : undefined}
                onClick={() => {
                  if (isSelected) {
                    if (groupAthletes.length > 0) setPersonPickerOpen((v) => !v);
                    return;
                  }
                  setSelectedGroupId(g.id);
                  setSelectedAthleteId(null);
                  setPersonPickerOpen(false);
                  setExpandedDay(null);
                }}
                className="kh-chip pressable"
              >
                <span>{label}</span>
                {isSelected && groupAthletes.length > 0 && (
                  <ChevronDown
                    size={13}
                    className={cn('opacity-75 transition-transform duration-200', personPickerOpen && 'rotate-180')}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        <Collapse open={personPickerOpen && groupAthletes.length > 0}>
          <div
            role="group"
            aria-label={t.coach.groups.athletes}
            data-plan-person-picker
            className="flex flex-wrap justify-center gap-1.5 pt-1"
          >
            <button
              type="button"
              data-tone={!selectedAthlete ? activeGroup.tone : undefined}
              aria-pressed={!selectedAthlete}
              onClick={() => {
                setSelectedAthleteId(null);
                setPersonPickerOpen(false);
                setExpandedDay(null);
              }}
              className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
            >
              {t.coach.training.wholeGroup}
            </button>
            {groupAthletes.map((ath) => {
              const isAthSelected = selectedAthlete?.id === ath.id;
              const hasOverride = athleteHasWeekOverride(state, activeGroup.id, ath.id, weekDates);
              return (
                <button
                  key={ath.id}
                  type="button"
                  data-tone={isAthSelected ? activeGroup.tone : undefined}
                  aria-pressed={isAthSelected}
                  onClick={() => {
                    setSelectedAthleteId(ath.id);
                    setPersonPickerOpen(false);
                    setExpandedDay(null);
                  }}
                  className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                >
                  <span>{ath.name}</span>
                  {hasOverride && (
                    <span
                      data-override-dot
                      className="inline-block size-1.5 rounded-full bg-current opacity-80"
                      aria-label={t.coach.plan.customPlanDot}
                      title={t.coach.plan.customPlanDot}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </Collapse>
      </div>

      {/* Day-by-Day Accordion Cards */}
      <div className="grid grid-cols-2 gap-2.5" data-tour-id="coach-plan-days">
        {(() => {
          const resolvedByDate = weekDates.map((date) => {
            const athleteResolved = selectedAthlete
              ? resolveEffectiveAthleteDay(state, activeGroup, selectedAthlete.id, date)
              : null;
            const groupResolved = athleteResolved ? null : resolveEffectiveGroupDay(state, activeGroup, date);
            const resolved = athleteResolved ?? groupResolved!;
            const rawDayComps = getGroupCompetitionsForDate(state.coachCompetitions, activeGroup.id, date);
            const dayCompetitions = selectedAthlete
              ? rawDayComps.filter((c) => c.participants.some((p) => p.athleteId === selectedAthlete.id))
              : rawDayComps;
            const hasDayComps = dayCompetitions.length > 0;
            const cardIsRest = resolved.isRest && !hasDayComps;
            return { date, athleteResolved, groupResolved, resolved, dayCompetitions, hasDayComps, cardIsRest };
          });
          const daySpans = computeTileGridSpans(
            weekDates,
            (d) => {
              const entry = resolvedByDate.find((item) => item.date === d);
              return Boolean(entry && !entry.cardIsRest && expandedDay === d);
            },
          );
          return resolvedByDate.map(({ date, athleteResolved, groupResolved, resolved, dayCompetitions, hasDayComps, cardIsRest }) => {
            const isRest = resolved.isRest;
            const underlyingTraining = !selectedAthlete && hasDayComps && hasUnderlyingGroupTraining(state, activeGroup, date);
            const isOverride = groupResolved ? groupResolved.source === 'OVERRIDE' : false;
            const hasAthleteOverride = Boolean(
              athleteResolved &&
                (athleteResolved.source === 'ATHLETE_OVERRIDE' || athleteResolved.source === 'ATHLETE_RECURRING'),
            );
            const dayInjuries = selectedAthlete
              ? getActiveInjuriesForAthlete(state.coachInjuries, selectedAthlete.id, date)
              : undefined;
            const open = !cardIsRest && expandedDay === date;
            const isToday = date === today;
            const activeSessions = resolved.sessions.filter((s) => s.blocks.length > 0);
            const hasPlan = activeSessions.length > 0;
            const hasCardContent = hasPlan || hasDayComps;
            const activities = !isRest ? collectDayActivities(resolved.sessions) : { apparatus: [], prepCategories: [] };
            const timeRangeLabel = hasPlan
              ? activeSessions.map((s) => `${s.startTime}–${s.endTime}`).join(' · ')
              : undefined;

            return (
              <PlanDayCard
                key={date}
                date={date}
                lang={lang}
                ariaLabel={formatDay(date, lang)}
                isToday={isToday}
                todayLabel={t.common.today}
                isRest={cardIsRest}
                open={open}
                spanFull={daySpans[date] === 2}
                sectionRef={(el) => { dayEls.current[date] = el; }}
                hasPlan={hasCardContent}
                subtitle={timeRangeLabel}
                unplannedLabel={t.plan.unplannedDay}
                restLabel={t.plan.restDay}
                toggleRestLabel={t.plan.toggleRestDay}
                onToggleRest={() => handleToggleRest(date, cardIsRest, resolved.sessions)}
                onToggleOpen={() => openDay(date, false)}
                restExtra={selectedAthlete && hasAthleteOverride ? (
                  <button
                    type="button"
                    className="kh-btn pressable !min-h-6 !px-2 !py-0.5 text-[11px]"
                    data-size="sm"
                    onClick={() => handleResetToGroup(date)}
                  >
                    <RotateCcw size={11} /> {t.coach.plan.resetToGroup}
                  </button>
                ) : undefined}
                secondaryAction={!cardIsRest && hasPlan ? {
                  icon: <Share2 size={15} />,
                  label: t.coach.share.shareDay,
                  onClick: () => {
                    if (selectedAthlete) {
                      setAthletePdfTarget({ mode: 'DAY', date });
                      return;
                    }
                    openModal({
                      type: 'coachSharePlan',
                      groupId: activeGroup.id,
                      weekStart,
                      date,
                      scope: 'DAY',
                    });
                  },
                } : undefined}
                activityChips={(
                  <>
                    {dayCompetitions.map((comp) => (
                      <CoachPlanCompetitionChip key={comp.id} competition={comp} />
                    ))}
                    {activities.apparatus.map((ap) => (
                      <span
                        key={`ap:${ap}`}
                        className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                        data-tone={ap}
                        data-tone-ink
                        aria-label={apparatusName(ap)}
                        title={apparatusName(ap)}
                      >
                        <ApparatusIcon apparatus={ap} size={13} />
                      </span>
                    ))}
                    {activities.prepCategories.map((cat) => (
                      <span
                        key={`prep:${cat.id}`}
                        className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                        data-tone={cat.tone}
                        data-tone-ink
                        aria-label={prepCategoryName(cat, lang)}
                        title={prepCategoryName(cat, lang)}
                      >
                        <PrepIcon id={cat.icon} size={13} />
                      </span>
                    ))}
                  </>
                )}
              >
                <div className="border-t border-line px-3 pb-3 pt-3">
                  {hasDayComps && (
                    <div className="mb-3 space-y-2">
                      {dayCompetitions.map((comp) => (
                        <CoachPlanCompetitionBanner
                          key={comp.id}
                          competition={comp}
                          canRestoreTraining={Boolean(!selectedAthlete && comp.cancelGroupTraining && underlyingTraining)}
                          onEdit={() => openModal({
                            type: 'coachCompetition',
                            groupId: activeGroup.id,
                            competitionId: comp.id,
                          })}
                          onRestoreTraining={() => mutate((s) => restoreGroupCompetitionsTraining(s, activeGroup.id, date))}
                        />
                      ))}
                    </div>
                  )}
                  <CoachPlanDayEditor
                    key={`${activeGroup.id}:${selectedAthlete?.id ?? 'group'}:${date}`}
                    group={activeGroup}
                    athlete={selectedAthlete ?? undefined}
                    date={date}
                    sessions={resolved.sessions}
                    daySource={groupResolved?.source}
                    athleteSource={athleteResolved?.source}
                    activeInjuries={dayInjuries}
                    canResetOverride={isOverride}
                    expandedBlockId={expandedBlockByDay[date] ?? null}
                    onToggleBlock={(blockId) => {
                      const prevExpanded = expandedBlockByDay[date] ?? null;
                      const isOpening = prevExpanded !== blockId;
                      if (isOpening) suppressNextExpandScroll(400);
                      setExpandedBlockByDay((prev) => ({
                        ...prev,
                        [date]: prev[date] === blockId ? null : blockId,
                      }));
                      if (isOpening) focusBlock(blockId, true);
                    }}
                    onExpandBlock={(blockId) => {
                      suppressNextExpandScroll(400);
                      setExpandedBlockByDay((prev) => ({ ...prev, [date]: blockId }));
                      focusBlock(blockId, true);
                    }}
                    onSaveSessions={(nextSessions) => {
                      const shallow = nextSessions.map((sess) => ({ ...sess, blocks: sess.blocks.map((b) => ({ ...b })) }));
                      if (selectedAthlete) {
                        mutate((s) => saveCoachAthleteDayOverride(s, activeGroup.id, selectedAthlete.id, date, false, shallow));
                      } else {
                        const shouldRestore = shallow.some((s) => s.blocks.length > 0)
                          && dayCompetitions.some((c) => c.cancelGroupTraining);
                        mutate((s) => {
                          const saved = saveCoachDayOverride(s, activeGroup.id, date, false, shallow);
                          return shouldRestore ? restoreGroupCompetitionsTraining(saved, activeGroup.id, date) : saved;
                        });
                      }
                    }}
                    onSetAsRecurring={activeGroup.isTemporary ? undefined : () => handleSetAsRecurring(date, resolved)}
                    onResetToRecurring={() => handleResetToRecurring(date)}
                    onResetToGroup={selectedAthlete ? () => handleResetToGroup(date) : undefined}
                    onNextBlock={(nextBlockId) => {
                      suppressNextExpandScroll(400);
                      setExpandedBlockByDay((prev) => ({ ...prev, [date]: nextBlockId }));
                      focusBlock(nextBlockId, true);
                    }}
                    onFinishDay={() => finishDay(date)}
                    registerBlockEl={(blockId) => (el) => { blockEls.current[blockId] = el; }}
                  />
                </div>
              </PlanDayCard>
            );
          });
        })()}
      </div>

      {weekCalendar && (
        <CoachWeekCalendarModal
          group={activeGroup}
          athleteId={selectedAthlete?.id}
          weekStart={weekStart}
          currentWeekStart={currentWeekStart}
          weekDates={weekDates}
          onSelectWeek={(ws) => changeWeek(ws, ws > weekStart ? 'next' : ws < weekStart ? 'prev' : null)}
          onClose={() => setWeekCalendar(false)}
        />
      )}

      {saveWeekOpen && (
        <CoachSaveWeekModal
          group={activeGroup}
          weekStart={weekStart}
          onClose={() => setSaveWeekOpen(false)}
        />
      )}

      {athletePdfTarget && selectedAthlete && (
        <Suspense fallback={null}>
          <LazyCoachSchedulePdfModal
            initialMode={athletePdfTarget.mode}
            initialDate={athletePdfTarget.date}
            initialGroupIds={[activeGroup.id]}
            athleteId={selectedAthlete.id}
            onClose={() => setAthletePdfTarget(null)}
          />
        </Suspense>
      )}

      <CoachSpotlightTour
        tab="plan"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-plan-groups', title: t.coach.tour.plan.groupsTitle, body: t.coach.tour.plan.groupsBody },
          { targetId: 'coach-plan-week', title: t.coach.tour.plan.weekTitle, body: t.coach.tour.plan.weekBody },
          { targetId: 'coach-plan-actions', title: t.coach.tour.plan.actionsTitle, body: t.coach.tour.plan.actionsBody },
          { targetId: 'coach-plan-days', title: t.coach.tour.plan.daysTitle, body: t.coach.tour.plan.daysBody },
        ]}
      />
    </div>
  );
}
