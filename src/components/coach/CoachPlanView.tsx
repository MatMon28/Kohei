import {
  BookmarkCheck, BookmarkPlus, ChevronDown, Copy, Download, Moon, Plus, Share2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedSession, PrepCategory } from '../../types';
import { cn } from '../../utils/cn';
import {
  clearCoachDayOverride,
  type EffectiveGroupDay,
  getBlockSubgroupLanes,
  resolveEffectiveGroupDay,
  saveCoachDayOverride,
  saveCoachRecurringDay,
} from '../../utils/coachSchedule';
import { formatDay, parseDay, shiftDay, todayKey, weekdayKeyOf } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { scheduleScrollToBlockFocus, scrollToTileTop } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { PrepIcon } from '../common/PrepIcon';
import { EmptyHint } from '../common/Tile';
import { CoachPlanDayEditor } from './CoachPlanDayEditor';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';
import { useCoachTour } from './coachTourState';
import { CoachSaveWeekModal } from './modals/CoachSaveWeekModal';

function CoachWeekCalendarModal({
  group,
  weekStart,
  currentWeekStart,
  weekDates,
  onSelectWeek,
  onClose,
}: {
  group: CoachGroup;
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
    return set;
  }, [state, group, weekDates]);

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
  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => state.coachGroups[0]?.id ?? '');
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [expandedBlockByDay, setExpandedBlockByDay] = useState<Record<string, string | null>>({});
  const [seenFocusDate, setSeenFocusDate] = useState<string | null>(null);

  const dayEls = useRef<Record<string, HTMLElement | null>>({});
  const blockEls = useRef<Record<string, HTMLElement | null>>({});
  const cancelScrollRef = useRef<(() => void) | null>(null);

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
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToTileTop(dayEls.current[planFocusDate])));
    clearPlanFocusDate();
  }, [planFocusDate, clearPlanFocusDate]);

  const weekDates = useMemo(() => weekDaysOf(weekStart), [weekStart]);

  const visibleGroups = useMemo(() => {
    const weekDateSet = new Set(weekDates);
    return state.coachGroups.filter((g) => {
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

  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);

  const weekOffsetWeeks = Math.round((parseDay(weekStart).getTime() - parseDay(currentWeekStart).getTime()) / (7 * 86_400_000));
  const weekOffsetLabel = weekOffsetWeeks === 0
    ? null
    : weekOffsetWeeks > 0
      ? fmt(t.plan.weeksAhead, { n: weekOffsetWeeks })
      : fmt(t.plan.weeksAgo, { n: Math.abs(weekOffsetWeeks) });
  const weekRangeLabel = `${formatDay(weekDates[0], lang, 'short')} – ${formatDay(weekDates[6], lang, 'short')}`;

  const weekHasBlocks = useMemo(() => {
    if (!activeGroup) return false;
    return weekDates.some((date) => {
      const resolved = resolveEffectiveGroupDay(state, activeGroup, date);
      return !resolved.isRest && resolved.sessions.some((s) => s.blocks.length > 0);
    });
  }, [activeGroup, weekDates, state]);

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

  const handleSetAsRecurring = (date: string, resolved: EffectiveGroupDay) => {
    const wd = weekdayKeyOf(date);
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
      const resolved = resolveEffectiveGroupDay(state, activeGroup, candidate);
      if (!resolved.isRest) {
        setExpandedDay(candidate);
        const firstBlock = resolved.sessions.find((s) => s.blocks.length > 0)?.blocks[0]?.id ?? null;
        setExpandedBlockByDay((prev) => ({ ...prev, [candidate]: firstBlock }));
        if (firstBlock) {
          focusBlock(firstBlock);
        } else {
          requestAnimationFrame(() => requestAnimationFrame(() => scrollToTileTop(dayEls.current[candidate])));
        }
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

      {/* 2. Centered Action Chips */}
      <div className="flex flex-wrap justify-center gap-1.5" data-tour-id="coach-plan-actions">
        <button
          type="button"
          className="kh-chip pressable"
          onClick={() => openModal({ type: 'coachPlanTemplates', groupId: activeGroup.id, weekStart })}
        >
          <BookmarkCheck size={14} /> {t.plan.reusablePlans}
        </button>
        {weekHasBlocks && (
          <button
            type="button"
            className="kh-chip pressable"
            onClick={() => setSaveWeekOpen(true)}
          >
            <BookmarkPlus size={14} /> {t.coach.plan.savePlan}
          </button>
        )}
        <button
          type="button"
          className="kh-chip pressable"
          onClick={() => openModal({ type: 'coachCopyWeek', groupId: activeGroup.id, toWeekStart: weekStart })}
        >
          <Copy size={14} /> {t.plan.copyPastWeek}
        </button>
        {weekHasBlocks && (
          <button
            type="button"
            className="kh-chip pressable"
            onClick={() => openModal({
              type: 'coachSharePlan',
              groupId: activeGroup.id,
              weekStart,
              date: expandedDay ?? undefined,
              scope: expandedDay ? 'DAY' : 'WEEK',
            })}
          >
            <Share2 size={14} /> {t.coach.share.shareBtn}
          </button>
        )}
        <button
          type="button"
          className="kh-chip pressable"
          onClick={() => openModal({
            type: 'coachImportPlan',
            defaultWeekStart: weekStart,
            onImported: ({ targetGroupId, focusDate }) => {
              setSelectedGroupId(targetGroupId);
              setWeekStart(weekStartOf(focusDate, monday));
              setExpandedDay(focusDate);
            },
          })}
        >
          <Download size={14} /> {t.coach.share.importBtn}
        </button>
      </div>

      {/* 3. Centered Group Selector Chips */}
      <div className="flex flex-wrap justify-center gap-1.5" data-tour-id="coach-plan-groups">
        {visibleGroups.map((g) => (
          <button
            key={g.id}
            type="button"
            data-tone={g.tone}
            aria-pressed={activeGroup.id === g.id}
            onClick={() => {
              setSelectedGroupId(g.id);
              setExpandedDay(null);
            }}
            className="kh-chip pressable"
          >
            {g.isTemporary ? `${g.name} (${t.coach.share.temporarySuffix})` : g.name}
          </button>
        ))}
      </div>

      {/* Day-by-Day Accordion Cards */}
      <div className="space-y-2" data-tour-id="coach-plan-days">
        {weekDates.map((date) => {
          const resolved = resolveEffectiveGroupDay(state, activeGroup, date);
          const isRest = resolved.isRest;
          const isOverride = resolved.source === 'OVERRIDE';
          const open = !isRest && expandedDay === date;
          const isToday = date === today;
          const activeSessions = resolved.sessions.filter((s) => s.blocks.length > 0);
          const activities = !isRest ? collectDayActivities(resolved.sessions) : { apparatus: [], prepCategories: [] };

          return (
            <section
              key={date}
              ref={(el) => { dayEls.current[date] = el; }}
              data-tone={isRest ? 'SR' : undefined}
              className={cn('kh-card overflow-hidden', isRest && 'border-tone-border bg-tone-soft text-tone-ink')}
              aria-label={formatDay(date, lang)}
            >
              <div className="flex min-h-[4rem] items-center gap-2 px-3 py-2">
                {isRest ? (
                  <div className="min-w-0 flex-1 py-1">
                    <div className="truncate text-[0.9375rem] font-extrabold capitalize" data-tone-ink>
                      {isToday ? `${t.common.today} · ` : ''}{formatDay(date, lang)}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="kh-tag" data-tone="SR">{t.plan.restDay}</span>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openDay(date, false)}
                    aria-expanded={open}
                    className="min-w-0 flex-1 py-1 text-left"
                  >
                    <div className="truncate text-[0.9375rem] font-extrabold capitalize">
                      {isToday ? `${t.common.today} · ` : ''}{formatDay(date, lang)}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {activeSessions.length > 0 ? (
                        <span className="kh-tag tabular-nums">
                          {activeSessions.map((s) => `${s.startTime}–${s.endTime}`).join(' · ')}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-muted">{t.plan.unplannedDay}</span>
                      )}
                      {activities.apparatus.map((ap) => (
                        <span
                          key={`ap:${ap}`}
                          className="kh-tag inline-flex items-center justify-center"
                          data-tone={ap}
                          aria-label={apparatusName(ap)}
                          title={apparatusName(ap)}
                        >
                          <ApparatusIcon apparatus={ap} size={13} />
                        </span>
                      ))}
                      {activities.prepCategories.map((cat) => (
                        <span
                          key={`prep:${cat.id}`}
                          className="kh-tag inline-flex items-center justify-center"
                          data-tone={cat.tone}
                          aria-label={prepCategoryName(cat, lang)}
                          title={prepCategoryName(cat, lang)}
                        >
                          <PrepIcon id={cat.icon} size={13} />
                        </span>
                      ))}
                    </div>
                  </button>
                )}

                {!isRest && activeSessions.length > 0 && (
                  <button
                    type="button"
                    className="kh-chip pressable !min-h-9 !px-2.5"
                    aria-label={t.coach.share.shareDay}
                    title={t.coach.share.shareDay}
                    onClick={() => openModal({
                      type: 'coachSharePlan',
                      groupId: activeGroup.id,
                      weekStart,
                      date,
                      scope: 'DAY',
                    })}
                  >
                    <Share2 size={15} />
                  </button>
                )}

                <button
                  type="button"
                  className="kh-chip pressable !min-h-9 !px-2.5"
                  data-tone={isRest ? 'SR' : undefined}
                  aria-pressed={isRest}
                  aria-label={t.plan.toggleRestDay}
                  title={t.plan.toggleRestDay}
                  data-toggle-hold-label={t.plan.toggleRestDay}
                  onClick={() => handleToggleRest(date, isRest, resolved.sessions)}
                >
                  <Moon size={15} />
                </button>

                {!isRest && (
                  <span
                    aria-hidden="true"
                    className="kh-mini-btn pressable cursor-pointer"
                    onClick={() => openDay(date, false)}
                  >
                    <ChevronDown size={16} className={cn('text-muted/60 transition-transform duration-200', open && 'rotate-180')} />
                  </span>
                )}
              </div>

              {!isRest && (
                <Collapse open={open}>
                  <div className="border-t border-line px-3 pb-3 pt-3">
                    <CoachPlanDayEditor
                      key={`${activeGroup.id}:${date}`}
                      group={activeGroup}
                      date={date}
                      sessions={resolved.sessions}
                      daySource={resolved.source}
                      canResetOverride={isOverride}
                      expandedBlockId={expandedBlockByDay[date] ?? null}
                      onToggleBlock={(blockId) => {
                        const prevExpanded = expandedBlockByDay[date] ?? null;
                        const isOpening = prevExpanded !== blockId;
                        setExpandedBlockByDay((prev) => ({
                          ...prev,
                          [date]: prev[date] === blockId ? null : blockId,
                        }));
                        if (isOpening) focusBlock(blockId, Boolean(prevExpanded));
                      }}
                      onExpandBlock={(blockId) => {
                        const prevExpanded = expandedBlockByDay[date] ?? null;
                        setExpandedBlockByDay((prev) => ({ ...prev, [date]: blockId }));
                        focusBlock(blockId, Boolean(prevExpanded && prevExpanded !== blockId));
                      }}
                      onSaveSessions={(nextSessions) => {
                        const shallow = nextSessions.map((sess) => ({ ...sess, blocks: sess.blocks.map((b) => ({ ...b })) }));
                        mutate((s) => saveCoachDayOverride(s, activeGroup.id, date, false, shallow));
                      }}
                      onSetAsRecurring={activeGroup.isTemporary ? undefined : () => handleSetAsRecurring(date, resolved)}
                      onResetToRecurring={() => handleResetToRecurring(date)}
                      onNextBlock={(nextBlockId) => {
                        const prevExpanded = expandedBlockByDay[date] ?? null;
                        setExpandedBlockByDay((prev) => ({ ...prev, [date]: nextBlockId }));
                        focusBlock(nextBlockId, Boolean(prevExpanded && prevExpanded !== nextBlockId));
                      }}
                      onFinishDay={() => finishDay(date)}
                      registerBlockEl={(blockId) => (el) => { blockEls.current[blockId] = el; }}
                    />
                  </div>
                </Collapse>
              )}
            </section>
          );
        })}
      </div>

      {weekCalendar && (
        <CoachWeekCalendarModal
          group={activeGroup}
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
