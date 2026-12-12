import {
  BookmarkCheck, BookmarkPlus, ChevronDown, Copy, Moon, Plus, X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { toggleRestDay, upsertDayPlan, upsertWeekPlanMeta } from '../../context/actions';
import { isWeekdayDefaultRest, weekdayDefaultMinutes } from '../../context/appStorage';
import { APPARATUS, getContextualApparatusAlias } from '../../data/apparatus';
import type { PlannedRoutineTarget, PlannedSkillTarget, WeekPlanMeta } from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay, formatMinutes, parseDay, shiftDay, todayKey } from '../../utils/dates';
import { toggleTileExpanded, useTileExpanded } from '../../utils/expandedStore';
import { uid } from '../../utils/ids';
import { aggregateWeekPlan, computeSessionCalculatedMinutes, summarizeDayPlan, weekDaysOf, weekStartOf, type WeeklyApparatusRollup } from '../../utils/planning';
import { createPlanNameResolvers } from '../../utils/planResolvers';
import { scheduleScrollToBlockFocus, scrollToTileTop } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Segmented, Stepper } from '../common/Controls';
import { PrepTabIcon } from '../common/Header';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { SearchPicker } from '../common/SearchPicker';
import { useTargetItems } from '../common/targetItems';
import { StoredTile, Tile } from '../common/Tile';
import { PlanDayEditor } from './PlanDayEditor';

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
  const { state, t } = useApp();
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

function WeeklyApparatusTile({
  rollup,
  weekStart,
  weekMeta,
}: {
  rollup: WeeklyApparatusRollup;
  weekStart: string;
  weekMeta: WeekPlanMeta;
}) {
  const { state, mutate, lang, t, apparatusName, resolveSkill, skillName } = useApp();
  const ap = rollup.apparatus;
  const alias = getContextualApparatusAlias(ap, state.profile, lang);
  const officialName = APPARATUS[ap].name[lang];
  const expanded = useTileExpanded(`plan-week:${ap}`);
  const isVT = ap === 'VT';
  const items = useTargetItems(ap);
  const [addingKind, setAddingKind] = useState<'ROUTINE' | 'SKILL' | null>(null);

  const patchMeta = (next: WeekPlanMeta) => mutate((s) => upsertWeekPlanMeta(s, next));

  const setDailyExtra = (kind: 'ROUTINE' | 'SKILL', key: string, scheduled: number, nextTotal: number) => {
    const extra = Math.max(0, nextTotal - scheduled);
    if (kind === 'ROUTINE') {
      const nextMap = { ...(weekMeta.extraTargetByRoutineKey ?? {}) };
      if (extra > 0) nextMap[key] = extra; else delete nextMap[key];
      patchMeta({ ...weekMeta, weekStart, extraTargetByRoutineKey: Object.keys(nextMap).length ? nextMap : undefined });
    } else {
      const nextMap = { ...(weekMeta.extraTargetBySkillKey ?? {}) };
      if (extra > 0) nextMap[key] = extra; else delete nextMap[key];
      patchMeta({ ...weekMeta, weekStart, extraTargetBySkillKey: Object.keys(nextMap).length ? nextMap : undefined });
    }
  };

  const updateWeeklyOnlyTarget = (kind: 'ROUTINE' | 'SKILL', id: string, target: number) => {
    if (kind === 'ROUTINE') {
      const list = (weekMeta.weeklyOnlyRoutines?.[ap] ?? []).map((item) => (item.id === id ? { ...item, target } : item));
      patchMeta({ ...weekMeta, weekStart, weeklyOnlyRoutines: { ...(weekMeta.weeklyOnlyRoutines ?? {}), [ap]: list } });
    } else {
      const list = (weekMeta.weeklyOnlySkills?.[ap] ?? []).map((item) => (item.id === id ? { ...item, target } : item));
      patchMeta({ ...weekMeta, weekStart, weeklyOnlySkills: { ...(weekMeta.weeklyOnlySkills ?? {}), [ap]: list } });
    }
  };

  const removeWeeklyOnly = (kind: 'ROUTINE' | 'SKILL', id: string) => {
    if (kind === 'ROUTINE') {
      const list = (weekMeta.weeklyOnlyRoutines?.[ap] ?? []).filter((item) => item.id !== id);
      const nextMap = { ...(weekMeta.weeklyOnlyRoutines ?? {}) };
      if (list.length) nextMap[ap] = list; else delete nextMap[ap];
      patchMeta({ ...weekMeta, weekStart, weeklyOnlyRoutines: Object.keys(nextMap).length ? nextMap : undefined });
    } else {
      const list = (weekMeta.weeklyOnlySkills?.[ap] ?? []).filter((item) => item.id !== id);
      const nextMap = { ...(weekMeta.weeklyOnlySkills ?? {}) };
      if (list.length) nextMap[ap] = list; else delete nextMap[ap];
      patchMeta({ ...weekMeta, weekStart, weeklyOnlySkills: Object.keys(nextMap).length ? nextMap : undefined });
    }
  };

  const addWeeklyRoutine = (routineId: string | undefined, genericLabel?: string) => {
    const routine = routineId ? state.routines.find((r) => r.id === routineId) : undefined;
    const label = routine ? routine.name : (genericLabel?.trim() ?? '');
    if (!label) return;
    const target: PlannedRoutineTarget = {
      id: uid(),
      routineId: routine?.id,
      label,
      length: isVT ? undefined : 'FULL',
      target: 1,
      countMode: 'ATTEMPTS',
      isGeneric: !routine,
    };
    const prev = weekMeta.weeklyOnlyRoutines?.[ap] ?? [];
    patchMeta({ ...weekMeta, weekStart, weeklyOnlyRoutines: { ...(weekMeta.weeklyOnlyRoutines ?? {}), [ap]: [...prev, target] } });
    setAddingKind(null);
  };

  const addWeeklySkill = (skillId: string | undefined, genericLabel?: string) => {
    const skill = skillId ? resolveSkill(skillId) : undefined;
    const label = skill ? skillName(skill) : (genericLabel?.trim() ?? '');
    if (!label) return;
    const target: PlannedSkillTarget = {
      id: uid(),
      skillId: skill?.id,
      label,
      target: 3,
      countMode: 'ATTEMPTS',
      isGeneric: !skill,
    };
    const prev = weekMeta.weeklyOnlySkills?.[ap] ?? [];
    patchMeta({ ...weekMeta, weekStart, weeklyOnlySkills: { ...(weekMeta.weeklyOnlySkills ?? {}), [ap]: [...prev, target] } });
    setAddingKind(null);
  };

  const itemCount = rollup.routines.length + rollup.skills.length;

  return (
    <Tile
      tone={ap}
      icon={<ApparatusIcon apparatus={ap} />}
      code={alias ? officialName : apparatusName(ap)}
      label={apparatusName(ap)}
      expanded={expanded}
      onToggle={() => toggleTileExpanded(`plan-week:${ap}`)}
      summary={(
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {alias && (
            <span className="kh-tag !h-5 !px-1.5 !text-[10px] font-extrabold">{alias.name}</span>
          )}
          {itemCount > 0 ? (
            <span>{fmt(t.plan.weeklySummary, { done: rollup.repsDone, target: rollup.repsTarget })}</span>
          ) : (
            <span className="opacity-55">{t.plan.noTargetsYet}</span>
          )}
        </span>
      )}
    >
      <div className="kh-inner space-y-3 p-3">
        {rollup.routines.length > 0 && (
          <div className="space-y-1.5">
            <div className="kh-label !mb-0">{isVT ? t.terms.vaults : t.terms.routines}</div>
            {rollup.routines.map((item) => (
              <div key={item.key} className="flex flex-wrap items-center gap-2 rounded-2xl bg-inset p-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-extrabold">{item.target.label}</span>
                    {!isVT && item.target.length && (
                      <span className="kh-tag" data-tone={ap}>{t.routineType[item.target.length]}</span>
                    )}
                    <span className="kh-tag" data-tone={item.target.countMode === 'NAILED' ? 'OK' : undefined}>
                      {item.target.countMode === 'NAILED' ? t.plan.nailedMode : t.plan.attemptsMode}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-muted tabular-nums">
                    {item.scheduled > 0
                      ? fmt(t.plan.scheduledAcrossWeekDone, { scheduled: item.scheduled, done: item.done })
                      : fmt(t.plan.anytimeWeekDone, { done: item.done })}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Stepper
                    value={item.weeklyTarget}
                    min={item.scheduled > 0 ? item.scheduled : 1}
                    max={99}
                    label={item.target.label}
                    onChange={(next) => (item.weeklyOnlyId && item.scheduled === 0 ? updateWeeklyOnlyTarget('ROUTINE', item.weeklyOnlyId, next) : setDailyExtra('ROUTINE', item.key, item.scheduled, next))}
                  />
                  {item.weeklyOnlyId && item.scheduled === 0 && (
                    <button type="button" className="kh-mini-btn pressable" onClick={() => removeWeeklyOnly('ROUTINE', item.weeklyOnlyId!)} aria-label={t.common.remove} title={t.common.remove}><X size={15} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {rollup.skills.length > 0 && (
          <div className="space-y-1.5">
            <div className="kh-label !mb-0">{t.terms.skills}</div>
            {rollup.skills.map((item) => (
              <div key={item.key} className="flex flex-wrap items-center gap-2 rounded-2xl bg-inset p-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-extrabold">{item.target.label}</span>
                    {item.target.environmentTag && <span className="kh-tag">{t.env[item.target.environmentTag]}</span>}
                    <span className="kh-tag" data-tone={item.target.countMode === 'NAILED' ? 'OK' : undefined}>
                      {item.target.countMode === 'NAILED' ? t.plan.nailedMode : t.plan.attemptsMode}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-muted tabular-nums">
                    {item.scheduled > 0
                      ? fmt(t.plan.scheduledAcrossWeekDone, { scheduled: item.scheduled, done: item.done })
                      : fmt(t.plan.anytimeWeekDone, { done: item.done })}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Stepper
                    value={item.weeklyTarget}
                    min={item.scheduled > 0 ? item.scheduled : 1}
                    max={99}
                    label={item.target.label}
                    onChange={(next) => (item.weeklyOnlyId && item.scheduled === 0 ? updateWeeklyOnlyTarget('SKILL', item.weeklyOnlyId, next) : setDailyExtra('SKILL', item.key, item.scheduled, next))}
                  />
                  {item.weeklyOnlyId && item.scheduled === 0 && (
                    <button type="button" className="kh-mini-btn pressable" onClick={() => removeWeeklyOnly('SKILL', item.weeklyOnlyId!)} aria-label={t.common.remove} title={t.common.remove}><X size={15} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {addingKind && (
          <div className="space-y-2 rounded-2xl bg-inset p-2.5">
            <div className="flex items-center justify-between">
              <span className="kh-label !mb-0">
                {addingKind === 'ROUTINE' ? (isVT ? t.plan.addWeeklyVault : t.plan.addWeeklyRoutine) : t.plan.addWeeklySkill}
              </span>
              <button type="button" className="kh-mini-btn pressable !size-7" onClick={() => setAddingKind(null)} aria-label={t.common.close} title={t.common.close}><X size={14} /></button>
            </div>
            <SearchPicker
              items={addingKind === 'ROUTINE' ? (isVT ? items.vaults : items.routines) : items.skills}
              typicalDV={addingKind === 'SKILL' ? items.typicalDV : undefined}
              onPick={(id) => (addingKind === 'ROUTINE' ? addWeeklyRoutine(id) : addWeeklySkill(id))}
              onCreate={(name) => (addingKind === 'ROUTINE' ? addWeeklyRoutine(undefined, name) : addWeeklySkill(undefined, name))}
              placeholder={addingKind === 'ROUTINE' ? (isVT ? t.plan.addVaultOrGeneric : t.plan.addRoutineOrGeneric) : t.plan.addSkillOrGeneric}
              alwaysOpen
              autoFocus
            />
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" className="kh-btn pressable flex-1" data-size="sm" data-variant="tone" data-tone={ap}
            onClick={() => setAddingKind(addingKind === 'ROUTINE' ? null : 'ROUTINE')}>
            <Plus size={14} /> {isVT ? t.plan.addWeeklyVault : t.plan.addWeeklyRoutine}
          </button>
          <button type="button" className="kh-btn pressable flex-1" data-size="sm" data-variant="tone" data-tone={ap}
            onClick={() => setAddingKind(addingKind === 'SKILL' ? null : 'SKILL')}>
            <Plus size={14} /> {t.plan.addWeeklySkill}
          </button>
        </div>
      </div>
    </Tile>
  );
}

const EMPTY_ATTEMPTS: UAttempt[] = [];

/** Plan tab (Version B: stacked Mon–Sun day tiles + Weekly roll-up view). */
export function PlanView() {
  const {
    state, mutate, lang, t, apparatusList, apparatusName, openModal, resolveSkill, skillName,
    planFocusDate, clearPlanFocusDate, dayPlanByDate,
  } = useApp();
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

  const dayEls = useRef<Record<string, HTMLElement | null>>({});
  const blockEls = useRef<Record<string, HTMLElement | null>>({});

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
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToTileTop(dayEls.current[planFocusDate])));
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

  const cancelScrollRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelScrollRef.current?.(), []);

  const scrollBlockIntoFocus = (blockId: string) => {
    cancelScrollRef.current?.();
    cancelScrollRef.current = scheduleScrollToBlockFocus(() => blockEls.current[blockId] ?? null);
  };

  const expandBlock = (date: string, blockId: string) => {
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
        setExpandedDay(candidate);
        const firstBlock = dp?.sessions.find((s) => s.blocks.length > 0)?.blocks[0]?.id ?? null;
        if (firstBlock) {
          expandBlock(candidate, firstBlock);
        } else {
          setExpandedBlockByDay((prev) => ({ ...prev, [candidate]: null }));
          requestAnimationFrame(() => requestAnimationFrame(() => scrollToTileTop(dayEls.current[candidate])));
        }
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

  return (
    <div className="anim-stagger space-y-2.5">
      <div className="space-y-1.5" data-no-swipe>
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

      <div className="flex justify-center">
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

      <div className="flex flex-wrap justify-center gap-1.5">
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
        <div className="space-y-2">
          {weekDates.map((date) => {
            const dp = dayPlanByDate.get(date);
            const isRest = dp ? dp.isRest : isWeekdayDefaultRest(state.settings, date);
            const open = !isRest && expandedDay === date;
            const summary = daySummariesByDate.get(date) ?? summarizeDayPlan(dp, byDate.get(date) ?? EMPTY_ATTEMPTS, apparatusList, resolveRoutineName, resolveSkillName);
            const isToday = date === today;
            const sessions = dp?.sessions ?? [];
            const activeSessions = sessions.filter((s) => s.blocks.length > 0);

            return (
              <section key={date} ref={(el) => { dayEls.current[date] = el; }} data-tone={isRest ? 'SR' : undefined} className={cn('kh-card overflow-hidden', isRest && 'border-tone-border bg-tone-soft text-tone-ink')} aria-label={formatDay(date, lang)}>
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
                    <button type="button" tabIndex={-1} className="kh-mini-btn pressable" onClick={() => openDay(date, false)} aria-label={open ? t.common.collapse : t.common.expand} title={open ? t.common.collapse : t.common.expand} aria-expanded={open}>
                      <ChevronDown size={16} className={cn('text-muted/60 transition-transform duration-200', open && 'rotate-180')} />
                    </button>
                  )}
                </div>

                {!isRest && (
                  <Collapse open={open}>
                    <div className="border-t border-line px-3 pb-3 pt-3">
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
        <div className="space-y-2.5">
          {/* Planned sessions card (replaces planned time) */}
          <section className="kh-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="text-base font-extrabold">{t.plan.plannedSessions}</div>
            </div>
            <Stepper
              value={weekAggregate.targetSessions}
              min={0}
              max={28}
              label={t.plan.plannedSessions}
              onChange={(targetSessions) => mutate((s) => upsertWeekPlanMeta(s, {
                ...weekMeta,
                weekStart,
                targetSessions,
              }))}
            />
          </section>

          {/* Per-apparatus rollups */}
          {weekAggregate.byApparatus.map((rollup) => (
            <WeeklyApparatusTile
              key={rollup.apparatus}
              rollup={rollup}
              weekStart={weekStart}
              weekMeta={weekMeta}
            />
          ))}

          {/* Weekly Conditioning tile */}
          <StoredTile
            tileKey="plan-week:COND"
            tone="COND"
            icon={<PrepTabIcon size={21} />}
            code={t.nav.prep}
            label={t.nav.prep}
            summary={(
              <span>
                {fmt(t.plan.weeklyCondSummary, {
                  done: weekAggregate.doneConditioningSessions,
                  target: weekAggregate.targetConditioningSessions,
                })}
              </span>
            )}
          >
            <div className="kh-inner flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold">{t.plan.conditioningSessions}</div>
              </div>
              <Stepper
                value={weekAggregate.targetConditioningSessions}
                min={0}
                max={28}
                label={t.plan.conditioningSessions}
                onChange={(targetConditioningSessions) => mutate((s) => upsertWeekPlanMeta(s, {
                  ...weekMeta,
                  weekStart,
                  targetConditioningSessions,
                }))}
              />
            </div>
          </StoredTile>
        </div>
      )}
      {weekCalendar && (
        <WeekCalendarModal
          weekStart={weekStart}
          currentWeekStart={currentWeekStart}
          onSelectWeek={(ws) => changeWeek(ws, ws > weekStart ? 'next' : ws < weekStart ? 'prev' : null)}
          onClose={() => setWeekCalendar(false)}
        />
      )}
    </div>
  );
}
