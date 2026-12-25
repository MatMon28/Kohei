import {
  BookmarkCheck, BookmarkPlus, ChevronDown, Copy, Moon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { toggleRestDay, upsertDayPlan } from '../../context/actions';
import { isWeekdayDefaultRest, weekdayDefaultMinutes } from '../../context/appStorage';
import type { WeekPlanMeta } from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay, formatMinutes, parseDay, shiftDay, todayKey } from '../../utils/dates';
import {
  aggregateWeekPlan,
  computeSessionCalculatedMinutes,
  summarizeDayPlan,
  weekDaysOf,
  weekStartOf,
} from '../../utils/planning';
import { createPlanNameResolvers } from '../../utils/planResolvers';
import { scheduleScrollToBlockFocus, scrollToTileTop, suppressNextExpandScroll } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Segmented } from '../common/Controls';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { GymnastPageTour } from '../onboarding/GymnastPageTour';
import { PlanDayEditor } from './PlanDayEditor';
import { PlanWeeklyView } from './PlanWeeklyView';

function WeekCalendarModal({
  weekStart,
  currentWeekStart,
  onSelectWeek,
  onClose,
}: {
  weekStart: string;
  currentWeekStart: string;
  onSelectWeek: (ws: string) => void;
  onClose: () => void;
}) {
  const { state, t } = useAppState();
  const monday = state.settings.weekStartsOnMonday;

  const plannedDays = useMemo(() => {
    const set = new Set<string>();
    for (const dp of state.dayPlans) {
      if (!dp.isRest && dp.sessions.some((s) => s.blocks.length > 0)) {
        set.add(dp.date);
      }
    }
    return set;
  }, [state.dayPlans]);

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

const EMPTY_ATTEMPTS: UAttempt[] = [];

/** Plan tab (Version B: stacked Mon–Sun day tiles + Weekly roll-up view). */
export function PlanView() {
  const {
    state, mutate, lang, t, apparatusList, apparatusName, resolveSkill, skillName, dayPlanByDate,
  } = useAppState();
  const {
    openModal, planFocusDate, clearPlanFocusDate,
  } = useAppUi();
  const mondayFirst = state.settings.weekStartsOnMonday;
  const today = todayKey();
  const currentWeekStart = weekStartOf(today, mondayFirst);

  const [weekStart, setWeekStart] = useState<string>(() => currentWeekStart);
  const [externalWeekDir, setExternalWeekDir] = useState<'next' | 'prev' | null>(null);
  const [weekCalendar, setWeekCalendar] = useState(false);
  const [subview, setSubview] = useState<'DAY' | 'WEEKLY'>('DAY');
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [expandedBlockByDay, setExpandedBlockByDay] = useState<Record<string, string | null>>({});
  const [seenFocusDate, setSeenFocusDate] = useState<string | null>(null);
  const [weeklyPickerOpenByWeek, setWeeklyPickerOpenByWeek] = useState<Record<string, boolean>>({});

  const dayEls = useRef<Record<string, HTMLElement | null>>({});
  const blockEls = useRef<Record<string, HTMLElement | null>>({});
  const cancelScrollRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelScrollRef.current?.(), []);

  // Sync view when jumping from Training -> Plan on a specific week/day.
  if (planFocusDate !== seenFocusDate) {
    setSeenFocusDate(planFocusDate);
    if (planFocusDate) {
      const targetWeek = weekStartOf(planFocusDate, mondayFirst);
      setWeekStart(targetWeek);
      setSubview('DAY');
      const dp = dayPlanByDate.get(planFocusDate);
      const effectiveRest = dp ? dp.isRest : isWeekdayDefaultRest(state.settings, planFocusDate);
      if (!effectiveRest) {
        setExpandedDay(planFocusDate);
        const firstBlock = dp?.sessions.find((s) => s.blocks.length > 0)?.blocks[0]?.id ?? null;
        setExpandedBlockByDay((prev) => ({ ...prev, [planFocusDate]: firstBlock }));
      } else {
        setExpandedDay(null);
      }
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

  const weekDates = useMemo(() => weekDaysOf(weekStart), [weekStart]);
  const { byDate } = getAttemptIndex(state);
  const weekAttempts = useMemo(
    () => weekDates.flatMap((d) => byDate.get(d) ?? EMPTY_ATTEMPTS),
    [byDate, weekDates],
  );
  const { resolveRoutineName, resolveSkillName } = useMemo(
    () => createPlanNameResolvers(state.routines, resolveSkill, skillName),
    [state.routines, resolveSkill, skillName],
  );

  const weekOffsetWeeks = Math.round((parseDay(weekStart).getTime() - parseDay(currentWeekStart).getTime()) / (7 * 86_400_000));
  const weekOffsetLabel = weekOffsetWeeks === 0
    ? null
    : weekOffsetWeeks > 0
      ? fmt(t.plan.weeksAhead, { n: weekOffsetWeeks })
      : fmt(t.plan.weeksAgo, { n: Math.abs(weekOffsetWeeks) });

  const weekRangeLabel = `${formatDay(weekDates[0], lang, 'short')} – ${formatDay(weekDates[6], lang, 'short')}`;

  const weekMeta: WeekPlanMeta = useMemo(
    () => state.weekPlans.find((w) => w.weekStart === weekStart) ?? { weekStart },
    [state.weekPlans, weekStart],
  );
  const weekAggregate = useMemo(
    () => aggregateWeekPlan(weekStart, dayPlanByDate, weekMeta, weekAttempts, apparatusList, {
      prepLogs: state.prepLogs,
      resolveRoutineName,
      resolveSkillName,
    }),
    [weekStart, dayPlanByDate, weekMeta, weekAttempts, apparatusList, state.prepLogs, resolveRoutineName, resolveSkillName],
  );

  const daySummariesByDate = useMemo(() => {
    const map = new Map<string, ReturnType<typeof summarizeDayPlan>>();
    for (const date of weekDates) {
      map.set(
        date,
        summarizeDayPlan(dayPlanByDate.get(date), byDate.get(date) ?? EMPTY_ATTEMPTS, apparatusList, resolveRoutineName, resolveSkillName),
      );
    }
    return map;
  }, [weekDates, dayPlanByDate, byDate, apparatusList, resolveRoutineName, resolveSkillName]);

  const scrollBlockIntoFocus = (blockId: string) => {
    cancelScrollRef.current?.();
    cancelScrollRef.current = scheduleScrollToBlockFocus(
      () => blockEls.current[blockId] ?? null,
      { waitForCollapse: true },
    );
  };

  const expandBlock = (date: string, blockId: string) => {
    suppressNextExpandScroll(400);
    setExpandedBlockByDay((prev) => ({ ...prev, [date]: blockId }));
    scrollBlockIntoFocus(blockId);
  };

  const openDay = (date: string, isRest: boolean) => {
    if (isRest) return;
    if (expandedDay === date) {
      setExpandedDay(null);
      return;
    }
    setExpandedDay(date);
    setExpandedBlockByDay((prev) => ({ ...prev, [date]: null }));
  };

  const handleToggleRest = (date: string) => {
    const dp = dayPlanByDate.get(date);
    const currentRest = dp ? dp.isRest : isWeekdayDefaultRest(state.settings, date);
    if (!currentRest && expandedDay === date) setExpandedDay(null);
    mutate((s) => toggleRestDay(s, date));
  };

  const finishDay = (currentDate: string) => {
    const idx = weekDates.indexOf(currentDate);
    for (let i = idx + 1; i < weekDates.length; i += 1) {
      const candidate = weekDates[i];
      const dp = dayPlanByDate.get(candidate);
      const isRest = dp ? dp.isRest : isWeekdayDefaultRest(state.settings, candidate);
      if (!isRest) {
        const firstBlock = dp?.sessions.find((s) => s.blocks.length > 0)?.blocks[0]?.id ?? null;
        suppressNextExpandScroll(400);
        setExpandedDay(candidate);
        setExpandedBlockByDay((prev) => ({ ...prev, [candidate]: firstBlock }));
        cancelScrollRef.current?.();
        cancelScrollRef.current = scheduleScrollToBlockFocus(
          () => dayEls.current[candidate] ?? null,
          { waitForCollapse: true },
        );
        return;
      }
    }
    setExpandedDay(null);
  };

  const changeWeek = (nextWeekStart: string, dir: 'next' | 'prev' | null = null) => {
    setExternalWeekDir(dir);
    if (nextWeekStart !== weekStart) setExpandedDay(null);
    setWeekStart(nextWeekStart);
  };
  const stepWeek = (deltaWeeks: 1 | -1) => changeWeek(shiftDay(weekStart, deltaWeeks * 7), deltaWeeks > 0 ? 'next' : 'prev');
  const firstNonRestDate = weekDates.find((d) => !(dayPlanByDate.get(d)?.isRest ?? isWeekdayDefaultRest(state.settings, d))) ?? weekDates[0];
  const tourSavedRef = useRef<{ subview: 'DAY' | 'WEEKLY'; expandedDay: string | null } | null>(null);
  const planStateRef = useRef({ subview, expandedDay, firstNonRestDate });
  useEffect(() => { planStateRef.current = { subview, expandedDay, firstNonRestDate }; });
  const handlePlanTourStep = useCallback((step: number | null) => {
    if (step === null) {
      if (tourSavedRef.current) { setSubview(tourSavedRef.current.subview); setExpandedDay(tourSavedRef.current.expandedDay); tourSavedRef.current = null; }
      return;
    }
    if (!tourSavedRef.current) tourSavedRef.current = { subview: planStateRef.current.subview, expandedDay: planStateRef.current.expandedDay };
    if (step <= 2) { setSubview('DAY'); setExpandedDay(null); }
    else if (step === 3) { setSubview('DAY'); setExpandedDay(planStateRef.current.firstNonRestDate); }
    else setSubview('WEEKLY');
  }, []);

  return (
    <div className="anim-stagger space-y-2.5">
      <div className="space-y-1.5" data-tour-id="gymnast-plan-header">
        <PeriodNavigator
          periodKey={weekStart}
          label={weekRangeLabel}
          sublabel={weekOffsetLabel ? <span className="block text-[11px] font-bold leading-tight text-muted">{weekOffsetLabel}</span> : undefined}
          pickLabel={t.plan.pickWeek}
          prevLabel={t.plan.prevWeek}
          nextLabel={t.plan.nextWeek}
          onStep={stepWeek}
          onPick={() => {
            setExternalWeekDir(null);
            setWeekCalendar(true);
          }}
          showReturn={weekStart !== currentWeekStart}
          returnLabel={t.plan.todaysWeek}
          onReturn={() => changeWeek(currentWeekStart, weekStart < currentWeekStart ? 'next' : 'prev')}
          externalDir={externalWeekDir}
        />
      </div>

      <div data-tour-id="gymnast-plan-mode" className="flex justify-center">
        <Segmented
          value={subview}
          onChange={setSubview}
          label={t.nav.plan}
          uniform
          variant="pill"
          options={[
            { value: 'DAY', label: t.plan.dayByDay },
            { value: 'WEEKLY', label: t.plan.weekly },
          ]}
        />
      </div>

      <div data-tour-id="gymnast-plan-templates" className="flex flex-wrap justify-center gap-1.5">
        <button type="button" className="kh-chip pressable" onClick={() => openModal({ type: 'planTemplates' })}>
          <BookmarkCheck size={14} /> {t.plan.reusablePlans}
        </button>
        {weekAggregate.scheduledSessions > 0 && (
          <button type="button" className="kh-chip pressable" onClick={() => openModal({ type: 'saveWeekAsPlan', weekStart })}>
            <BookmarkPlus size={14} /> {t.plan.saveWeekAsPlan}
          </button>
        )}
        <button type="button" className="kh-chip pressable" onClick={() => openModal({ type: 'copyFromPast', targetType: 'week', toWeekStart: weekStart })}>
          <Copy size={14} /> {t.plan.copyPastWeek}
        </button>
      </div>

      {subview === 'DAY' ? (
        <div data-tour-id="gymnast-plan-days" className="space-y-2">
          {weekDates.map((date) => {
            const dp = dayPlanByDate.get(date);
            const isRest = dp ? dp.isRest : isWeekdayDefaultRest(state.settings, date);
            const open = !isRest && expandedDay === date;
            const summary = daySummariesByDate.get(date) ?? summarizeDayPlan(dp, byDate.get(date) ?? EMPTY_ATTEMPTS, apparatusList, resolveRoutineName, resolveSkillName);
            const isToday = date === today;
            const sessions = dp?.sessions ?? [];
            const activeSessions = sessions.filter((s) => s.blocks.length > 0);

            return (
              <section key={date} ref={(el) => { dayEls.current[date] = el; }} data-tour-id={date === firstNonRestDate ? 'gymnast-plan-first-day' : undefined} data-tone={isRest ? 'SR' : undefined} className={cn('kh-card overflow-hidden', isRest && 'border-tone-border bg-tone-soft text-tone-ink')} aria-label={formatDay(date, lang)}>
                <div className="flex min-h-[4rem] items-center gap-2 px-3 py-2">
                  {isRest ? (
                    <div className="min-w-0 flex-1 py-1">
                      <div className="truncate text-[0.9375rem] font-extrabold capitalize" data-tone-ink>{isToday ? `${t.common.today} · ` : ''}{formatDay(date, lang)}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5"><span className="kh-tag" data-tone="SR">{t.plan.restDay}</span></div>
                    </div>
                  ) : (
                    <button type="button" onClick={() => openDay(date, false)} aria-expanded={open} className="min-w-0 flex-1 py-1 text-left">
                      <div className="truncate text-[0.9375rem] font-extrabold capitalize">{isToday ? `${t.common.today} · ` : ''}{formatDay(date, lang)}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {activeSessions.length > 0 ? (
                          <span className="kh-tag tabular-nums">
                            {activeSessions.map((s) => {
                              const calc = computeSessionCalculatedMinutes(s);
                              const mins = s.isDurationManual ? s.durationMinutes : (calc || s.durationMinutes);
                              return formatMinutes(mins, t.common.min);
                            }).join(' · ')}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-muted">{t.plan.unplannedDay}</span>
                        )}
                        {summary.activeApparatus.map((ap) => (
                          <span key={ap} className="kh-tag inline-flex items-center justify-center" data-tone={ap} aria-label={apparatusName(ap)} title={apparatusName(ap)}><ApparatusIcon apparatus={ap} size={13} /></span>
                        ))}
                      </div>
                    </button>
                  )}

                  {!isRest && summary.sessionCount > 0 && (
                    <button
                      type="button"
                      className="kh-chip pressable !min-h-9 !px-2.5"
                      aria-label={t.plan.saveDayAsPlan}
                      title={t.plan.saveDayAsPlan}
                      onClick={() => openModal({ type: 'saveDayAsPlan', date })}
                    >
                      <BookmarkPlus size={15} />
                    </button>
                  )}

                  <button type="button" className="kh-chip pressable !min-h-9 !px-2.5" data-tone={isRest ? 'SR' : undefined} aria-pressed={isRest} aria-label={t.plan.toggleRestDay} title={t.plan.toggleRestDay} data-toggle-hold-label={t.plan.toggleRestDay} onClick={() => handleToggleRest(date)}>
                    <Moon size={15} />
                  </button>

                  {!isRest && (
                    <span aria-hidden="true" className="kh-mini-btn pressable cursor-pointer" onClick={() => openDay(date, false)}>
                      <ChevronDown size={16} className={cn('text-muted/60 transition-transform duration-200', open && 'rotate-180')} />
                    </span>
                  )}
                </div>

                {!isRest && (
                  <Collapse open={open}>
                    <div data-tour-id={date === firstNonRestDate ? 'gymnast-plan-day-builder' : undefined} className="border-t border-line px-3 pb-3 pt-3">
                      <PlanDayEditor
                        sessions={sessions}
                        defaultSessionMinutes={weekdayDefaultMinutes(state.settings, date)}
                        onChange={(nextSessions) => mutate((s) => upsertDayPlan(s, { date, isRest: false, sessions: nextSessions }))}
                        expandedBlockId={expandedBlockByDay[date] ?? null}
                        onToggleBlock={(blockId) => {
                          if ((expandedBlockByDay[date] ?? null) === blockId) {
                            setExpandedBlockByDay((prev) => ({ ...prev, [date]: null }));
                          } else {
                            expandBlock(date, blockId);
                          }
                        }}
                        onExpandBlock={(blockId) => expandBlock(date, blockId)}
                        onCopyPastDay={() => openModal({ type: 'copyFromPast', targetType: 'day', toDate: date })}
                        onCopyPastApparatus={(apparatus, sessionId, blockId) => openModal({
                          type: 'copyFromPast',
                          targetType: 'apparatus',
                          toDate: date,
                          apparatus,
                          targetSessionId: sessionId,
                          replaceBlockId: blockId,
                        })}
                        onNextBlock={(nextBlockId) => expandBlock(date, nextBlockId)}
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
      ) : (
        <PlanWeeklyView
          weekStart={weekStart}
          weekMeta={weekMeta}
          weekAggregate={weekAggregate}
          pickerOpenOverride={weeklyPickerOpenByWeek[weekStart]}
          onSetPickerOpen={(open) => setWeeklyPickerOpenByWeek((prev) => ({ ...prev, [weekStart]: open }))}
        />
      )}
      {weekCalendar && (
        <WeekCalendarModal
          weekStart={weekStart}
          currentWeekStart={currentWeekStart}
          onSelectWeek={(ws) => changeWeek(ws, ws > weekStart ? 'next' : ws < weekStart ? 'prev' : null)}
          onClose={() => setWeekCalendar(false)}
        />
      )}
      <GymnastPageTour tab="plan" onActiveStepChange={handlePlanTourStep} />
    </div>
  );
}
