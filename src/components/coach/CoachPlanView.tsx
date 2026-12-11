import {
  BookmarkCheck, BookmarkPlus, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Copy, Moon,
} from 'lucide-react';
import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, CoachGroup, CoachPlannedSession, PrepCategory } from '../../types';
import { cn } from '../../utils/cn';
import {
  clearCoachDayOverride,
  getBlockSubgroupLanes,
  resolveEffectiveGroupDay,
  saveCoachDayOverride,
  saveCoachRecurringDay,
} from '../../utils/coachSchedule';
import { formatDay, formatMinutes, parseDay, shiftDay, todayKey } from '../../utils/dates';
import { weekDaysOf, weekStartOf, weekdayKeyOf } from '../../utils/planning';
import { scrollToTileTop } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PrepIcon } from '../common/PrepIcon';
import { ReturnToTodayButton, useFitsSideButton } from '../common/ReturnToTodayButton';
import { EmptyHint } from '../common/Tile';
import { CoachPlanDayEditor } from './CoachPlanDayEditor';
import { CoachInfoButton, CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';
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
  const { state, mutate, openModal, t, lang, apparatusName } = useApp();
  const { open: tourOpen, startTour, closeTour } = useCoachPageTour('plan');
  const monday = state.settings.weekStartsOnMonday;
  const today = todayKey();
  const currentWeekStart = weekStartOf(today, monday);

  const [weekStart, setWeekStart] = useState(currentWeekStart);
  const [weekDir, setWeekDir] = useState<'next' | 'prev' | null>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const weekGesture = useRef<{ pointerId: number | null; startX: number; startY: number; startTime: number; locked: 'h' | 'v' | null }>({
    pointerId: null, startX: 0, startY: 0, startTime: 0, locked: null,
  });
  const suppressClick = useRef(false);

  const [weekCalendar, setWeekCalendar] = useState(false);
  const [saveWeekOpen, setSaveWeekOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => state.coachGroups[0]?.id ?? '');
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [expandedBlockByDay, setExpandedBlockByDay] = useState<Record<string, string | null>>({});

  const weekNavRef = useRef<HTMLDivElement>(null);
  const fitsSide = useFitsSideButton(weekNavRef);
  const dayEls = useRef<Record<string, HTMLElement | null>>({});
  const blockEls = useRef<Record<string, HTMLElement | null>>({});

  const activeGroup: CoachGroup | undefined = useMemo(
    () => state.coachGroups.find((g) => g.id === selectedGroupId) ?? state.coachGroups[0],
    [state.coachGroups, selectedGroupId],
  );

  const weekDates = useMemo(() => weekDaysOf(weekStart), [weekStart]);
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
    return (
      <section className="kh-card p-4">
        <EmptyHint>{t.coach.training.noGroupsYet}</EmptyHint>
      </section>
    );
  }

  const changeWeek = (next: string, dir: 'next' | 'prev' | null = null) => {
    setWeekDir(dir);
    if (next !== weekStart) setExpandedDay(null);
    setWeekStart(next);
  };
  const stepWeek = (delta: 1 | -1) => changeWeek(shiftDay(weekStart, delta * 7), delta > 0 ? 'next' : 'prev');

  const onWeekPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressClick.current = false;
    weekGesture.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, startTime: performance.now(), locked: null };
  };
  const onWeekPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const g = weekGesture.current;
    if (g.pointerId !== e.pointerId || g.locked === 'v') return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.locked === null) {
      if (Math.abs(dy) > 6 && Math.abs(dy) >= Math.abs(dx)) { g.locked = 'v'; return; }
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.1) {
        g.locked = 'h';
        setDragging(true);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      } else { return; }
    }
    setDragX(Math.max(-44, Math.min(44, dx * 0.55)));
  };
  const finishWeekGesture = (e: PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const g = weekGesture.current;
    if (g.pointerId !== e.pointerId) return;
    if (g.locked === 'h') {
      const dx = e.clientX - g.startX;
      const velocity = Math.abs(dx) / Math.max(1, performance.now() - g.startTime);
      if (commit && (Math.abs(dx) > 40 || (velocity > 0.35 && Math.abs(dx) > 16))) stepWeek(dx < 0 ? 1 : -1);
      suppressClick.current = true;
    }
    weekGesture.current.pointerId = null;
    weekGesture.current.locked = null;
    setDragging(false);
    setDragX(0);
  };

  const openDay = (date: string, sessions: CoachPlannedSession[], isRest: boolean) => {
    if (isRest) return;
    if (expandedDay === date) {
      setExpandedDay(null);
      return;
    }
    setExpandedDay(date);
    const firstBlock = sessions.find((s) => s.blocks.length > 0)?.blocks[0]?.id ?? null;
    setExpandedBlockByDay((prev) => ({ ...prev, [date]: firstBlock }));
  };

  const handleToggleRest = (date: string, currentlyRest: boolean, sessions: CoachPlannedSession[], isOverride: boolean) => {
    if (!currentlyRest && expandedDay === date) setExpandedDay(null);
    if (isOverride) {
      mutate((s) => saveCoachDayOverride(s, activeGroup.id, date, !currentlyRest, sessions));
    } else {
      mutate((s) => saveCoachRecurringDay(s, activeGroup.id, weekdayKeyOf(date), !currentlyRest, sessions));
    }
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
        requestAnimationFrame(() => requestAnimationFrame(() => scrollToTileTop(dayEls.current[candidate])));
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
      {/* Header Card */}
      <section className="kh-card space-y-3 p-3.5">
        {/* 1. Week Navigator */}
        <div ref={weekNavRef} className="space-y-1.5" data-no-swipe data-tour-id="coach-plan-week">
          <div className="flex items-center justify-center gap-2">
            <button type="button" className="kh-icon-btn pressable" onClick={() => stepWeek(-1)} aria-label={t.plan.prevWeek}>
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onPointerDown={onWeekPointerDown}
              onPointerMove={onWeekPointerMove}
              onPointerUp={(e) => finishWeekGesture(e, true)}
              onPointerCancel={(e) => finishWeekGesture(e, false)}
              onClick={(e) => {
                if (suppressClick.current) { suppressClick.current = false; e.preventDefault(); return; }
                setWeekDir(null);
                setWeekCalendar(true);
              }}
              aria-label={t.plan.pickWeek}
              title={t.plan.pickWeek}
              style={{
                touchAction: 'pan-y',
                transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
                transition: dragging ? 'none' : 'transform 180ms var(--ease-soft)',
              }}
              className="pressable flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 overflow-hidden rounded-full border border-line bg-inset px-3.5 py-1.5 text-center hover:bg-hover"
            >
              <CalendarDays size={16} className="shrink-0 text-muted" aria-hidden="true" />
              <div key={weekStart} className={cn('min-w-0', weekDir === 'next' && 'anim-day-next', weekDir === 'prev' && 'anim-day-prev')}>
                <div className="truncate text-[0.9375rem] font-extrabold leading-tight">{weekRangeLabel}</div>
                {weekOffsetLabel && <div className="text-[11px] font-bold leading-tight text-muted">{weekOffsetLabel}</div>}
              </div>
            </button>
            <button type="button" className="kh-icon-btn pressable" onClick={() => stepWeek(1)} aria-label={t.plan.nextWeek}>
              <ChevronRight size={20} />
            </button>
            {weekStart !== currentWeekStart && fitsSide && (
              <ReturnToTodayButton label={t.plan.todaysWeek} onClick={() => changeWeek(currentWeekStart, weekStart < currentWeekStart ? 'next' : 'prev')} />
            )}
            <CoachInfoButton onClick={startTour} label={t.coach.tour.infoBtn} />
          </div>
          {weekStart !== currentWeekStart && !fitsSide && (
            <div className="flex justify-center">
              <ReturnToTodayButton label={t.plan.todaysWeek} onClick={() => changeWeek(currentWeekStart, weekStart < currentWeekStart ? 'next' : 'prev')} />
            </div>
          )}
        </div>

        {/* 2. Plan Action Chips row */}
        <div className="flex flex-wrap gap-1.5" data-no-swipe data-tour-id="coach-plan-actions">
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
              <BookmarkPlus size={14} /> {t.plan.saveWeekAsPlan}
            </button>
          )}
          <button
            type="button"
            className="kh-chip pressable"
            onClick={() => openModal({ type: 'coachCopyWeek', groupId: activeGroup.id, toWeekStart: weekStart })}
          >
            <Copy size={14} /> {t.plan.copyPastWeek}
          </button>
        </div>

        {/* 3. Group Selector Chips row (below action chips) */}
        <div className="flex flex-wrap gap-1.5" data-no-swipe data-tour-id="coach-plan-groups">
          {state.coachGroups.map((g) => (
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
              {g.name}
            </button>
          ))}
        </div>
      </section>

      {/* Day-by-Day Accordion Cards */}
      <div className="space-y-2">
        {weekDates.map((date) => {
          const resolved = resolveEffectiveGroupDay(state, activeGroup, date);
          const isRest = resolved.isRest;
          const isOverride = resolved.source === 'OVERRIDE';
          const open = !isRest && expandedDay === date;
          const isToday = date === today;
          const wd = weekdayKeyOf(date);
          const blocksCount = resolved.sessions.reduce((sum, s) => sum + s.blocks.length, 0);
          const totalMins = resolved.sessions.reduce(
            (sum, s) => sum + s.blocks.reduce((bs, b) => bs + b.minutes, 0),
            0,
          );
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
                    onClick={() => openDay(date, resolved.sessions, false)}
                    aria-expanded={open}
                    className="min-w-0 flex-1 py-1 text-left"
                  >
                    <div className="truncate text-[0.9375rem] font-extrabold capitalize">
                      {isToday ? `${t.common.today} · ` : ''}{formatDay(date, lang)}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {blocksCount > 0 ? (
                        <span className="kh-tag tabular-nums">
                          {blocksCount} {t.coach.training.blocksCount}{totalMins > 0 ? ` · ${formatMinutes(totalMins)}` : ''}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-muted">{t.plan.unplannedDay}</span>
                      )}
                      <span className="kh-tag" data-tone={isOverride ? activeGroup.tone : undefined}>
                        {isOverride ? t.coach.plan.customDayTag : t.coach.plan.recurringTag}
                      </span>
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

                <button
                  type="button"
                  className="kh-chip pressable !min-h-9 !px-2.5"
                  data-tone={isRest ? 'SR' : undefined}
                  aria-pressed={isRest}
                  aria-label={t.plan.toggleRestDay}
                  title={t.plan.toggleRestDay}
                  data-toggle-hold-label={t.plan.toggleRestDay}
                  onClick={() => handleToggleRest(date, isRest, resolved.sessions, isOverride)}
                >
                  <Moon size={15} />
                </button>

                {!isRest && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => openDay(date, resolved.sessions, false)}
                    aria-label={open ? t.common.collapse : t.common.expand}
                    aria-expanded={open}
                  >
                    <ChevronDown size={16} className={cn('text-muted/60 transition-transform duration-200', open && 'rotate-180')} />
                  </button>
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
                      isOverride={isOverride}
                      expandedBlockId={expandedBlockByDay[date] ?? null}
                      onToggleBlock={(blockId) => setExpandedBlockByDay((prev) => ({
                        ...prev,
                        [date]: prev[date] === blockId ? null : blockId,
                      }))}
                      onExpandBlock={(blockId) => setExpandedBlockByDay((prev) => ({ ...prev, [date]: blockId }))}
                      onSaveSessions={(nextSessions) => {
                        mutate((s) =>
                          isOverride
                            ? saveCoachDayOverride(s, activeGroup.id, date, false, nextSessions)
                            : saveCoachRecurringDay(s, activeGroup.id, wd, false, nextSessions),
                        );
                      }}
                      onResetToRecurring={() => mutate((s) => clearCoachDayOverride(s, activeGroup.id, date))}
                      onApplyToRecurring={() =>
                        mutate((s) => saveCoachRecurringDay(s, activeGroup.id, wd, resolved.isRest, resolved.sessions, date))
                      }
                      onOpenBlockModal={(sessionId, blockId) =>
                        openModal({
                          type: 'coachBlock',
                          groupId: activeGroup.id,
                          date,
                          sessionId,
                          blockId,
                          defaultScope: isOverride ? 'DAY' : 'RECURRING',
                        })
                      }
                      onNextBlock={(nextBlockId) => {
                        setExpandedBlockByDay((prev) => ({ ...prev, [date]: nextBlockId }));
                        requestAnimationFrame(() => requestAnimationFrame(() => scrollToTileTop(blockEls.current[nextBlockId])));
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
        ]}
      />
    </div>
  );
}
