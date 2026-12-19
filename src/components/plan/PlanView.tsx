import {
  BookmarkCheck, BookmarkPlus, ChevronDown, Copy, Moon, Plus, X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { toggleRestDay, upsertDayPlan, upsertWeekPlanMeta } from '../../context/actions';
import { isGoldAllieveProfile, isWeekdayDefaultRest, shouldShowMiniTrampoline, weekdayDefaultMinutes } from '../../context/appStorage';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type {
  Apparatus,
  PlannedRoutineTarget,
  PlannedSkillTarget,
  PlannedWeeklyPrepTarget,
  PrepCategory,
  WeekPlanMeta,
} from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { formatDay, formatMinutes, parseDay, shiftDay, todayKey } from '../../utils/dates';
import { setTileExpanded, toggleTileExpanded, useTileExpanded } from '../../utils/expandedStore';
import { uid } from '../../utils/ids';
import {
  aggregateWeekPlan,
  computeSessionCalculatedMinutes,
  summarizeDayPlan,
  weekDaysOf,
  weekStartOf,
  type WeeklyApparatusRollup,
  type WeeklyPrepCategoryRollup,
} from '../../utils/planning';
import { createPlanNameResolvers } from '../../utils/planResolvers';
import { computePrepDurationMinutes } from '../../utils/prep';
import { scheduleScrollToBlockFocus, scrollToTileTop } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Segmented, Stepper } from '../common/Controls';
import { MonthCalendarModal } from '../common/MonthCalendarModal';
import { PeriodNavigator } from '../common/PeriodNavigator';
import { PrepIcon } from '../common/PrepIcon';
import { SearchPicker } from '../common/SearchPicker';
import { useTargetItems } from '../common/targetItems';
import { Tile } from '../common/Tile';
import { GymnastPageTour } from '../onboarding/GymnastPageTour';
import { PlanBlockBuilder, type PlanBuilderAddedItem } from './PlanBlockBuilder';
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

function WeeklyApparatusTile({
  rollup,
  weekStart,
  weekMeta,
}: {
  rollup: WeeklyApparatusRollup;
  weekStart: string;
  weekMeta: WeekPlanMeta;
}) {
  const { state, mutate, t, apparatusName, resolveSkill, skillName } = useAppState();
  const ap = rollup.apparatus;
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
      code={apparatusName(ap)}
      label={apparatusName(ap)}
      expanded={expanded}
      onToggle={() => toggleTileExpanded(`plan-week:${ap}`)}
      summary={itemCount > 0 ? (
        <span>{fmt(t.plan.weeklySummary, { done: rollup.repsDone, target: rollup.repsTarget })}</span>
      ) : (
        <span className="opacity-55">{t.plan.noTargetsYet}</span>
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

function WeeklyPrepCategoryTile({
  category,
  rollup,
  weekMeta,
  onUpdateWeekMeta,
}: {
  category: PrepCategory;
  rollup?: WeeklyPrepCategoryRollup;
  weekMeta: WeekPlanMeta;
  onUpdateWeekMeta: (updater: (current: WeekPlanMeta) => WeekPlanMeta) => void;
}) {
  const { state, lang, t } = useAppState();
  const expanded = useTileExpanded(`plan-week:prep:${category.id}`);
  const [adding, setAdding] = useState(false);

  const entries = weekMeta.weeklyPrepPlans?.[category.id] ?? [];
  const rollupById = new Map((rollup?.plans ?? []).map((p) => [p.id, p]));
  const pickerItems = state.prepPlans
    .filter((p) => !p.isArchived && p.categoryId === category.id)
    .map((p) => ({
      id: p.id,
      label: p.name,
      sub: `${t.prep.modes[p.mode]} · ${computePrepDurationMinutes(p)} ${t.common.min}`,
      recency: p.updatedAt,
    }));

  const patchWeeklyPlans = (nextList: PlannedWeeklyPrepTarget[]) => {
    onUpdateWeekMeta((current) => {
      const nextMap = { ...(current.weeklyPrepPlans ?? {}) };
      if (nextList.length > 0) nextMap[category.id] = nextList;
      else delete nextMap[category.id];
      return { ...current, weeklyPrepPlans: Object.keys(nextMap).length > 0 ? nextMap : undefined };
    });
  };

  const addPrepTarget = (planId: string | undefined, genericLabel?: string) => {
    const plan = planId ? state.prepPlans.find((p) => p.id === planId) : undefined;
    const label = plan ? plan.name : (genericLabel?.trim() ?? '');
    if (!label) return;
    patchWeeklyPlans([...entries, { id: uid(), categoryId: category.id, planId: plan?.id, label, target: 1 }]);
    setAdding(false);
  };

  const catName = prepCategoryName(category, lang);
  const sessionsDone = rollup?.sessionsDone ?? 0;
  const sessionsTarget = rollup?.sessionsTarget ?? entries.reduce((sum, e) => sum + e.target, 0);

  return (
    <Tile
      tone={category.tone}
      icon={<PrepIcon id={category.icon} />}
      code={catName}
      label={catName}
      expanded={expanded}
      onToggle={() => toggleTileExpanded(`plan-week:prep:${category.id}`)}
      summary={entries.length > 0
        ? <span>{fmt(t.plan.weeklyCondSummary, { done: sessionsDone, target: sessionsTarget })}</span>
        : <span className="opacity-55">{t.plan.noTargetsYet}</span>}
    >
      <div className="kh-inner space-y-3 p-3">
        {entries.length > 0 && (
          <div className="space-y-1.5">
            {entries.map((entry) => {
              const planStats = rollupById.get(entry.id);
              const scheduled = planStats?.scheduled ?? 0;
              const done = planStats?.done ?? 0;
              return (
                <div key={entry.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-inset p-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold">{entry.label}</div>
                    <div className="mt-0.5 text-xs font-semibold text-muted tabular-nums">
                      {scheduled > 0
                        ? fmt(t.plan.weeklyPrepScheduledDone, { scheduled, done })
                        : fmt(t.plan.weeklyPrepDone, { done })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Stepper
                      value={entry.target}
                      min={1}
                      max={28}
                      label={entry.label}
                      onChange={(target) => patchWeeklyPlans(entries.map((e) => (e.id === entry.id ? { ...e, target } : e)))}
                    />
                    <button
                      type="button"
                      className="kh-mini-btn pressable"
                      onClick={() => patchWeeklyPlans(entries.filter((e) => e.id !== entry.id))}
                      aria-label={t.common.remove}
                      title={t.common.remove}
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {adding && (
          <div className="space-y-2 rounded-2xl bg-inset p-2.5">
            <div className="flex items-center justify-between">
              <span className="kh-label !mb-0">{t.plan.addWeeklyPrepPlan}</span>
              <button
                type="button"
                className="kh-mini-btn pressable !size-7"
                onClick={() => setAdding(false)}
                aria-label={t.common.close}
                title={t.common.close}
              >
                <X size={14} />
              </button>
            </div>
            <SearchPicker
              items={pickerItems}
              onPick={(id) => addPrepTarget(id)}
              onCreate={(name) => addPrepTarget(undefined, name)}
              placeholder={t.plan.pickWeeklyPrepPlan}
              alwaysOpen
              autoFocus
            />
          </div>
        )}

        <button
          type="button"
          className="kh-btn pressable w-full"
          data-size="sm"
          data-variant="tone"
          data-tone={category.tone}
          onClick={() => setAdding((v) => !v)}
        >
          <Plus size={14} /> {t.plan.addWeeklyPrepPlan}
        </button>
      </div>
    </Tile>
  );
}

const EMPTY_ATTEMPTS: UAttempt[] = [];

/** Plan tab (Version B: stacked Mon–Sun day tiles + Weekly roll-up view). */
export function PlanView() {
  const {
    state, mutate, lang, t, apparatusList, apparatusName, resolveSkill, skillName, dayPlanByDate,
  } = useAppState();
  const {
    openModal, confirm, planFocusDate, clearPlanFocusDate,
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
        const firstBlock = dp?.sessions.find((s) => s.blocks.length > 0)?.blocks[0]?.id ?? null;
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

  const sortedCategories = useMemo(() => sortPrepCategories(state.prepCategories), [state.prepCategories]);
  const hiddenSet = useMemo(() => new Set(state.settings.hiddenApparatus ?? []), [state.settings.hiddenApparatus]);
  const weeklyApparatusChoices = useMemo(
    () => apparatusList.filter((ap) => {
      if (ap === 'SB') return isGoldAllieveProfile(state.profile) || !hiddenSet.has('SB');
      if (ap === 'MT') return shouldShowMiniTrampoline(state.profile) || !hiddenSet.has('MT');
      return true;
    }),
    [apparatusList, state.profile, hiddenSet],
  );

  const rollupByApparatus = useMemo(
    () => new Map(weekAggregate.byApparatus.map((r) => [r.apparatus, r])),
    [weekAggregate.byApparatus],
  );
  const effectiveSelectedApparatus = useMemo(() => {
    const selected = new Set<Apparatus>(weekMeta.selectedApparatus ?? []);
    for (const r of weekAggregate.byApparatus) {
      if (r.routines.length > 0 || r.skills.length > 0) selected.add(r.apparatus);
    }
    return apparatusList.filter((ap) => selected.has(ap));
  }, [apparatusList, weekMeta.selectedApparatus, weekAggregate.byApparatus]);

  const prepRollupByCatId = useMemo(
    () => new Map(weekAggregate.byPrepCategory.map((r) => [r.categoryId, r])),
    [weekAggregate.byPrepCategory],
  );
  const effectiveSelectedPrepIds = useMemo(() => {
    const selected = new Set<string>(weekMeta.selectedPrepCategories ?? []);
    for (const [catId, list] of Object.entries(weekMeta.weeklyPrepPlans ?? {})) {
      if (list.length > 0) selected.add(catId);
    }
    for (const r of weekAggregate.byPrepCategory) {
      selected.add(r.categoryId);
    }
    return sortedCategories.filter((cat) => selected.has(cat.id)).map((cat) => cat.id);
  }, [sortedCategories, weekMeta.selectedPrepCategories, weekMeta.weeklyPrepPlans, weekAggregate.byPrepCategory]);

  const weeklySelectionCount = effectiveSelectedApparatus.length + effectiveSelectedPrepIds.length;
  const weeklyPickerOpen = weeklyPickerOpenByWeek[weekStart] ?? (weeklySelectionCount === 0);

  const updateWeekMeta = (updater: (current: WeekPlanMeta) => WeekPlanMeta) => {
    mutate((s) => {
      const current = s.weekPlans.find((w) => w.weekStart === weekStart) ?? { weekStart };
      return upsertWeekPlanMeta(s, { ...updater(current), weekStart });
    });
  };

  const toggleWeeklyApparatus = async (ap: Apparatus) => {
    if (effectiveSelectedApparatus.includes(ap)) {
      const hasWeeklyOnly = (weekMeta.weeklyOnlyRoutines?.[ap]?.length ?? 0) > 0
        || (weekMeta.weeklyOnlySkills?.[ap]?.length ?? 0) > 0;
      if (hasWeeklyOnly) {
        const ok = await confirm({
          title: t.confirm.deleteTitle,
          message: fmt(t.plan.removeBlockMsg, { name: apparatusName(ap) }),
        });
        if (!ok) return;
      }
      updateWeekMeta((current) => {
        const nextSelected = (current.selectedApparatus ?? []).filter((a) => a !== ap);
        const nextWeeklyRoutines = { ...(current.weeklyOnlyRoutines ?? {}) };
        delete nextWeeklyRoutines[ap];
        const nextWeeklySkills = { ...(current.weeklyOnlySkills ?? {}) };
        delete nextWeeklySkills[ap];
        return {
          ...current,
          selectedApparatus: nextSelected.length > 0 ? nextSelected : undefined,
          weeklyOnlyRoutines: Object.keys(nextWeeklyRoutines).length > 0 ? nextWeeklyRoutines : undefined,
          weeklyOnlySkills: Object.keys(nextWeeklySkills).length > 0 ? nextWeeklySkills : undefined,
        };
      });
      return;
    }
    setWeeklyPickerOpenByWeek((prev) => ({ ...prev, [weekStart]: true }));
    updateWeekMeta((current) => ({
      ...current,
      selectedApparatus: [...new Set([...(current.selectedApparatus ?? []), ap])],
    }));
  };

  const toggleWeeklyPrepCategory = async (cat: PrepCategory) => {
    if (effectiveSelectedPrepIds.includes(cat.id)) {
      if ((weekMeta.weeklyPrepPlans?.[cat.id]?.length ?? 0) > 0) {
        const ok = await confirm({
          title: t.confirm.deleteTitle,
          message: fmt(t.plan.removeBlockMsg, { name: prepCategoryName(cat, lang) }),
        });
        if (!ok) return;
      }
      updateWeekMeta((current) => {
        const nextSelected = (current.selectedPrepCategories ?? []).filter((id) => id !== cat.id);
        const nextPlans = { ...(current.weeklyPrepPlans ?? {}) };
        delete nextPlans[cat.id];
        return {
          ...current,
          selectedPrepCategories: nextSelected.length > 0 ? nextSelected : undefined,
          weeklyPrepPlans: Object.keys(nextPlans).length > 0 ? nextPlans : undefined,
        };
      });
      return;
    }
    setWeeklyPickerOpenByWeek((prev) => ({ ...prev, [weekStart]: true }));
    updateWeekMeta((current) => ({
      ...current,
      selectedPrepCategories: [...new Set([...(current.selectedPrepCategories ?? []), cat.id])],
    }));
  };

  const weeklyApparatusCounts: Partial<Record<Apparatus, number>> = {};
  for (const ap of effectiveSelectedApparatus) weeklyApparatusCounts[ap] = 1;
  const weeklyPrepCounts: Record<string, number> = {};
  for (const id of effectiveSelectedPrepIds) weeklyPrepCounts[id] = 1;
  const weeklyAddedItems: PlanBuilderAddedItem[] = [
    ...effectiveSelectedApparatus.map((ap) => ({
      id: `ap:${ap}`,
      label: apparatusName(ap),
      tone: ap,
      icon: <ApparatusIcon apparatus={ap} size={15} />,
    })),
    ...effectiveSelectedPrepIds
      .map((id) => sortedCategories.find((c) => c.id === id))
      .filter((cat): cat is PrepCategory => Boolean(cat))
      .map((cat) => ({
        id: `prep:${cat.id}`,
        label: prepCategoryName(cat, lang),
        tone: cat.tone,
        icon: <PrepIcon id={cat.icon} size={15} />,
      })),
  ];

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
        <div data-tour-id="gymnast-plan-weekly-builder" className="space-y-2.5">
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

          <PlanBlockBuilder
            open={weeklyPickerOpen}
            onToggleOpen={() => setWeeklyPickerOpenByWeek((prev) => ({ ...prev, [weekStart]: !weeklyPickerOpen }))}
            title={t.plan.weeklySelectBlocksTitle}
            showCountBadge={false}
            apparatusList={weeklyApparatusChoices}
            prepCategories={sortedCategories}
            apparatusCounts={weeklyApparatusCounts}
            prepCounts={weeklyPrepCounts}
            totalBlocksCount={weeklySelectionCount}
            tapBehavior="TOGGLE"
            onTapApparatus={(ap) => void toggleWeeklyApparatus(ap)}
            onTapPrep={(cat) => void toggleWeeklyPrepCategory(cat)}
            addedItems={weeklyAddedItems}
            onRemoveItem={(itemId) => {
              if (itemId.startsWith('ap:')) {
                void toggleWeeklyApparatus(itemId.slice(3) as Apparatus);
              } else if (itemId.startsWith('prep:')) {
                const cat = sortedCategories.find((c) => c.id === itemId.slice(5));
                if (cat) void toggleWeeklyPrepCategory(cat);
              }
            }}
            onNext={weeklySelectionCount > 0 ? () => {
              setWeeklyPickerOpenByWeek((prev) => ({ ...prev, [weekStart]: false }));
              const firstKey = effectiveSelectedApparatus.length > 0
                ? `plan-week:${effectiveSelectedApparatus[0]}`
                : `plan-week:prep:${effectiveSelectedPrepIds[0]}`;
              setTileExpanded(firstKey, true);
            } : undefined}
          />

          {/* Selected per-apparatus rollups */}
          {effectiveSelectedApparatus.map((ap) => {
            const rollup = rollupByApparatus.get(ap) ?? {
              apparatus: ap,
              routines: [],
              skills: [],
              repsTarget: 0,
              repsDone: 0,
            };
            return (
              <WeeklyApparatusTile
                key={ap}
                rollup={rollup}
                weekStart={weekStart}
                weekMeta={weekMeta}
              />
            );
          })}

          {/* Selected per-category Prep tiles */}
          {effectiveSelectedPrepIds.map((catId) => {
            const cat = sortedCategories.find((c) => c.id === catId);
            if (!cat) return null;
            return (
              <WeeklyPrepCategoryTile
                key={cat.id}
                category={cat}
                rollup={prepRollupByCatId.get(cat.id)}
                weekMeta={weekMeta}
                onUpdateWeekMeta={updateWeekMeta}
              />
            );
          })}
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
      <GymnastPageTour tab="plan" onActiveStepChange={handlePlanTourStep} />
    </div>
  );
}
