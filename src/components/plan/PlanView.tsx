import {
  BookmarkCheck, BookmarkPlus, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Copy, Moon, Plus, X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { toggleRestDay, upsertDayPlan, upsertWeekPlanMeta } from '../../context/actions';
import { isWeekdayDefaultRest, weekdayDefaultMinutes } from '../../context/appStorage';
import type { DayPlan, PlannedRoutineTarget, PlannedSkillTarget, WeekPlanMeta } from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { dayKey, formatDay, formatMonth, parseDay, shiftDay, todayKey, weekdayLabels } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { aggregateWeekPlan, summarizeDayPlan, weekDaysOf, weekStartOf, type WeeklyApparatusRollup } from '../../utils/planning';
import { scrollToTileTop } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Segmented, Stepper } from '../common/Controls';
import { PrepTabIcon } from '../common/Header';
import { Modal } from '../common/Modal';
import { ReturnToTodayButton, useFitsSideButton } from '../common/ReturnToTodayButton';
import { SearchPicker } from '../common/SearchPicker';
import { useTargetItems } from '../common/targetItems';
import { Tile } from '../common/Tile';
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
  const { state, lang, t } = useApp();
  const monday = state.settings.weekStartsOnMonday;
  const [cursor, setCursor] = useState(() => {
    const d = parseDay(weekStart);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const plannedDays = useMemo(() => {
    const set = new Set<string>();
    for (const dp of state.dayPlans) {
      if (!dp.isRest && dp.sessions.some((s) => s.blocks.length > 0)) {
        set.add(dp.date);
      }
    }
    return set;
  }, [state.dayPlans]);

  const weeks = useMemo(() => {
    const first = dayKey(new Date(cursor.year, cursor.month, 1));
    const last = dayKey(new Date(cursor.year, cursor.month + 1, 0));
    const start = weekStartOf(first, monday);
    const end = weekStartOf(last, monday);
    const rows: Array<{ weekStart: string; days: string[] }> = [];
    let ws = start;
    while (ws <= end) {
      rows.push({ weekStart: ws, days: weekDaysOf(ws) });
      ws = shiftDay(ws, 7);
    }
    return rows;
  }, [cursor.year, cursor.month, monday]);

  const today = todayKey();
  const step = (delta: number) => setCursor(({ year, month }) => {
    const d = new Date(year, month + delta, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const pick = (day: string) => {
    onSelectWeek(weekStartOf(day, monday));
    onClose();
  };

  return (
    <Modal
      title={t.plan.pickWeek}
      onClose={onClose}
      footer={(
        <button
          type="button"
          className="kh-btn pressable w-full"
          data-variant="solid"
          onClick={() => {
            onSelectWeek(currentWeekStart);
            onClose();
          }}
        >
          {t.plan.todaysWeek}
        </button>
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className="kh-icon-btn pressable" onClick={() => step(-1)} aria-label={t.plan.prevWeek}>
          <ChevronLeft size={20} />
        </button>
        <div className="text-base font-extrabold capitalize">{formatMonth(cursor.year, cursor.month, lang)}</div>
        <button type="button" className="kh-icon-btn pressable" onClick={() => step(1)} aria-label={t.plan.nextWeek}>
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="space-y-1 text-center">
        <div className="grid grid-cols-7 gap-1 pb-1">
          {weekdayLabels(lang, monday).map((label, i) => (
            <div key={i} className="text-[0.6875rem] font-extrabold uppercase text-muted">{label}</div>
          ))}
        </div>
        {weeks.map((row) => {
          const isSelectedWeek = row.weekStart === weekStart;
          return (
            <div
              key={row.weekStart}
              className={cn(
                'grid grid-cols-7 gap-1 rounded-full p-0.5 transition-colors',
                isSelectedWeek && 'bg-ink text-on-ink',
              )}
            >
              {row.days.map((day) => {
                const inMonth = Number(day.slice(5, 7)) - 1 === cursor.month;
                const hasPlan = plannedDays.has(day);
                const isToday = day === today;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => pick(day)}
                    aria-pressed={isSelectedWeek}
                    aria-label={formatDay(day, lang)}
                    className={cn(
                      'pressable relative mx-auto grid aspect-square w-full max-w-11 place-items-center rounded-full text-[0.9375rem] font-bold tabular-nums',
                      !isSelectedWeek && 'hover:bg-inset',
                      !inMonth && !isSelectedWeek && 'opacity-40',
                      !inMonth && isSelectedWeek && 'opacity-75',
                      isToday && (isSelectedWeek ? 'ring-2 ring-on-ink/70 ring-inset' : 'ring-2 ring-ink ring-inset'),
                    )}
                  >
                    {Number(day.slice(8))}
                    {hasPlan && (
                      <span
                        className={cn(
                          'absolute bottom-1 size-1 rounded-full',
                          isSelectedWeek ? 'bg-on-ink' : 'bg-ok-accent',
                        )}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

function WeeklyApparatusTile({
  rollup,
  weekStart,
  weekMeta,
  expanded,
  onToggle,
}: {
  rollup: WeeklyApparatusRollup;
  weekStart: string;
  weekMeta: WeekPlanMeta;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { state, mutate, t, apparatusName, resolveSkill, skillName } = useApp();
  const ap = rollup.apparatus;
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
      onToggle={onToggle}
      summary={
        itemCount > 0 ? (
          <span>{fmt(t.plan.weeklySummary, { done: rollup.repsDone, target: rollup.repsTarget })}</span>
        ) : (
          <span className="opacity-55">{t.plan.noTargetsYet}</span>
        )
      }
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
                    onChange={(next) => {
                      if (item.weeklyOnlyId && item.scheduled === 0) {
                        updateWeeklyOnlyTarget('ROUTINE', item.weeklyOnlyId, next);
                      } else {
                        setDailyExtra('ROUTINE', item.key, item.scheduled, next);
                      }
                    }}
                  />
                  {item.weeklyOnlyId && item.scheduled === 0 && (
                    <button type="button" className="kh-mini-btn pressable" onClick={() => removeWeeklyOnly('ROUTINE', item.weeklyOnlyId!)} aria-label={t.common.remove}>
                      <X size={15} />
                    </button>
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
                    onChange={(next) => {
                      if (item.weeklyOnlyId && item.scheduled === 0) {
                        updateWeeklyOnlyTarget('SKILL', item.weeklyOnlyId, next);
                      } else {
                        setDailyExtra('SKILL', item.key, item.scheduled, next);
                      }
                    }}
                  />
                  {item.weeklyOnlyId && item.scheduled === 0 && (
                    <button type="button" className="kh-mini-btn pressable" onClick={() => removeWeeklyOnly('SKILL', item.weeklyOnlyId!)} aria-label={t.common.remove}>
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {addingKind === 'ROUTINE' && (
          <div className="space-y-2 rounded-2xl bg-inset p-2.5">
            <div className="flex items-center justify-between">
              <span className="kh-label !mb-0">{isVT ? t.plan.addWeeklyVault : t.plan.addWeeklyRoutine}</span>
              <button type="button" className="kh-mini-btn pressable !size-7" onClick={() => setAddingKind(null)} aria-label={t.common.close}><X size={14} /></button>
            </div>
            <SearchPicker
              items={isVT ? items.vaults : items.routines}
              onPick={(id) => addWeeklyRoutine(id)}
              onCreate={(name) => addWeeklyRoutine(undefined, name)}
              placeholder={isVT ? t.plan.addVaultOrGeneric : t.plan.addRoutineOrGeneric}
              alwaysOpen
              autoFocus
            />
          </div>
        )}

        {addingKind === 'SKILL' && (
          <div className="space-y-2 rounded-2xl bg-inset p-2.5">
            <div className="flex items-center justify-between">
              <span className="kh-label !mb-0">{t.plan.addWeeklySkill}</span>
              <button type="button" className="kh-mini-btn pressable !size-7" onClick={() => setAddingKind(null)} aria-label={t.common.close}><X size={14} /></button>
            </div>
            <SearchPicker
              items={items.skills}
              typicalDV={items.typicalDV}
              onPick={(id) => addWeeklySkill(id)}
              onCreate={(name) => addWeeklySkill(undefined, name)}
              placeholder={t.plan.addSkillOrGeneric}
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
    planFocusDate, clearPlanFocusDate, isExpanded, toggleExpanded, dayPlanByDate,
  } = useApp();
  const mondayFirst = state.settings.weekStartsOnMonday;
  const today = todayKey();
  const currentWeekStart = weekStartOf(today, mondayFirst);

  const [weekStart, setWeekStart] = useState<string>(() => currentWeekStart);
  const [weekCalendar, setWeekCalendar] = useState(false);
  const [subview, setSubview] = useState<'DAY' | 'WEEKLY'>('DAY');
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [expandedBlockByDay, setExpandedBlockByDay] = useState<Record<string, string | null>>({});
  const [seenFocusDate, setSeenFocusDate] = useState<string | null>(null);

  const weekNavRef = useRef<HTMLDivElement | null>(null);
  const fitsSide = useFitsSideButton(weekNavRef);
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
  const routineNames = useMemo(() => new Map(state.routines.map((r) => [r.id, r.name])), [state.routines]);
  const resolveRoutineName = (id: string) => routineNames.get(id);
  const resolveSkillName = (id: string) => {
    const sk = resolveSkill(id);
    if (!sk) return undefined;
    return [skillName(sk), sk.nameEn, sk.nameIt].filter((v): v is string => Boolean(v));
  };

  const weekOffsetWeeks = Math.round((parseDay(weekStart).getTime() - parseDay(currentWeekStart).getTime()) / (7 * 86_400_000));
  const weekOffsetLabel = weekOffsetWeeks === 0
    ? null
    : weekOffsetWeeks > 0
      ? fmt(t.plan.weeksAhead, { n: weekOffsetWeeks })
      : fmt(t.plan.weeksAgo, { n: Math.abs(weekOffsetWeeks) });

  const weekRangeLabel = `${formatDay(weekDates[0], lang, 'short')} – ${formatDay(weekDates[6], lang, 'short')}`;

  const weekMeta: WeekPlanMeta = state.weekPlans.find((w) => w.weekStart === weekStart) ?? { weekStart };
  const weekAggregate = useMemo(
    () => aggregateWeekPlan(weekStart, dayPlanByDate, weekMeta, weekAttempts, apparatusList, {
      prepLogs: state.prepLogs,
      resolveRoutineName,
      resolveSkillName,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weekStart, dayPlanByDate, weekMeta, weekAttempts, apparatusList, state.prepLogs, routineNames],
  );

  const openDay = (date: string, dp: DayPlan | undefined, isRest: boolean) => {
    if (isRest) return;
    if (expandedDay === date) {
      setExpandedDay(null);
      return;
    }
    setExpandedDay(date);
    const firstBlock = dp?.sessions.find((s) => s.blocks.length > 0)?.blocks[0]?.id ?? null;
    setExpandedBlockByDay((prev) => ({ ...prev, [date]: firstBlock }));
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
        setExpandedBlockByDay((prev) => ({ ...prev, [candidate]: firstBlock }));
        requestAnimationFrame(() => requestAnimationFrame(() => scrollToTileTop(dayEls.current[candidate])));
        return;
      }
    }
    setExpandedDay(null);
  };

  return (
    <div className="anim-stagger space-y-2.5">
      {/* Header Card (no top stats strip) */}
      <section className="kh-card space-y-3 p-3.5">
        <div ref={weekNavRef} className="space-y-1.5">
          <div className="flex items-center justify-center gap-2">
            {weekStart !== currentWeekStart && fitsSide && (
              <ReturnToTodayButton label={t.plan.todaysWeek} onClick={() => setWeekStart(currentWeekStart)} />
            )}
            <button type="button" className="kh-icon-btn pressable" onClick={() => setWeekStart(shiftDay(weekStart, -7))} aria-label={t.plan.prevWeek}>
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={() => setWeekCalendar(true)}
              aria-label={t.plan.pickWeek}
              title={t.plan.pickWeek}
              className="pressable flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full border border-line bg-inset px-3.5 py-1.5 text-center hover:bg-hover"
            >
              <CalendarDays size={16} className="shrink-0 text-muted" aria-hidden="true" />
              <div className="min-w-0">
                <div className="truncate text-[0.9375rem] font-extrabold leading-tight">{weekRangeLabel}</div>
                {weekOffsetLabel && <div className="text-[11px] font-bold leading-tight text-muted">{weekOffsetLabel}</div>}
              </div>
            </button>
            <button type="button" className="kh-icon-btn pressable" onClick={() => setWeekStart(shiftDay(weekStart, 7))} aria-label={t.plan.nextWeek}>
              <ChevronRight size={20} />
            </button>
          </div>
          {weekStart !== currentWeekStart && !fitsSide && (
            <div className="flex justify-center">
              <ReturnToTodayButton label={t.plan.todaysWeek} onClick={() => setWeekStart(currentWeekStart)} />
            </div>
          )}
        </div>

        <Segmented
          value={subview}
          onChange={setSubview}
          label={t.nav.plan}
          options={[
            { value: 'DAY', label: t.plan.dayByDay },
            { value: 'WEEKLY', label: t.plan.weekly },
          ]}
        />

        <div className="flex flex-wrap gap-1.5">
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
      </section>

      {subview === 'DAY' ? (
        <div className="space-y-2">
          {weekDates.map((date) => {
            const dp = dayPlanByDate.get(date);
            const isRest = dp ? dp.isRest : isWeekdayDefaultRest(state.settings, date);
            const open = !isRest && expandedDay === date;
            const summary = summarizeDayPlan(dp, byDate.get(date) ?? EMPTY_ATTEMPTS, apparatusList, resolveRoutineName, resolveSkillName);
            const isToday = date === today;
            const sessions = dp?.sessions ?? [];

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
                      onClick={() => openDay(date, dp, false)}
                      aria-expanded={open}
                      className="min-w-0 flex-1 py-1 text-left"
                    >
                      <div className="truncate text-[0.9375rem] font-extrabold capitalize">
                        {isToday ? `${t.common.today} · ` : ''}{formatDay(date, lang)}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {summary.sessionCount > 0 ? (
                          <span className="kh-tag">
                            {summary.sessionCount === 1 ? t.training.session : fmt(t.training.sessions, { n: summary.sessionCount })}
                          </span>
                        ) : (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-medium text-muted">{t.plan.unplannedDay}</span>
                            {!open && (
                              <span className="kh-tag font-extrabold" data-tone="HB">
                                <Plus size={11} strokeWidth={3} aria-hidden="true" /> {t.plan.addSession}
                              </span>
                            )}
                          </span>
                        )}
                        {summary.activeApparatus.map((ap) => (
                          <span
                            key={ap}
                            className="kh-tag inline-flex items-center justify-center"
                            data-tone={ap}
                            aria-label={apparatusName(ap)}
                            title={apparatusName(ap)}
                          >
                            <ApparatusIcon apparatus={ap} size={13} />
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
                    onClick={() => handleToggleRest(date)}
                  >
                    <Moon size={15} />
                  </button>

                  {!isRest && (
                    <button
                      type="button"
                      className="kh-mini-btn pressable"
                      onClick={() => openDay(date, dp, false)}
                      aria-label={open ? t.common.collapse : t.common.expand}
                      aria-expanded={open}
                    >
                      <ChevronDown size={20} className={cn('transition-transform duration-200', open && 'rotate-180')} />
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
                        onToggleBlock={(blockId) => setExpandedBlockByDay((prev) => ({
                          ...prev,
                          [date]: prev[date] === blockId ? null : blockId,
                        }))}
                        onExpandBlock={(blockId) => setExpandedBlockByDay((prev) => ({ ...prev, [date]: blockId }))}
                        onCopyPastDay={() => openModal({ type: 'copyFromPast', targetType: 'day', toDate: date })}
                        onCopyPastApparatus={(apparatus, sessionId, blockId) => openModal({
                          type: 'copyFromPast',
                          targetType: 'apparatus',
                          toDate: date,
                          apparatus,
                          targetSessionId: sessionId,
                          replaceBlockId: blockId,
                        })}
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
      ) : (
        <div className="space-y-2.5">
          {/* Planned sessions card (replaces planned time) */}
          <section className="kh-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="text-base font-extrabold">{t.plan.plannedSessions}</div>
              <div className="mt-0.5 text-xs font-semibold text-muted tabular-nums">
                {fmt(t.plan.scheduledSessionsCount, { n: weekAggregate.scheduledSessions })}
              </div>
            </div>
            <Stepper
              value={weekAggregate.targetSessions}
              min={weekAggregate.scheduledSessions}
              max={28}
              label={t.plan.plannedSessions}
              onChange={(targetSessions) => mutate((s) => upsertWeekPlanMeta(s, {
                ...weekMeta,
                weekStart,
                targetSessions: targetSessions > weekAggregate.scheduledSessions ? targetSessions : undefined,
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
              expanded={isExpanded(`plan-week:${rollup.apparatus}`)}
              onToggle={() => toggleExpanded(`plan-week:${rollup.apparatus}`)}
            />
          ))}

          {/* Weekly Conditioning tile */}
          <Tile
            tone="COND"
            icon={<PrepTabIcon size={21} />}
            code={t.nav.prep}
            label={t.nav.prep}
            expanded={isExpanded('plan-week:COND')}
            onToggle={() => toggleExpanded('plan-week:COND')}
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
                <div className="mt-0.5 text-xs font-semibold text-muted tabular-nums">
                  {fmt(t.plan.scheduledCondCount, {
                    scheduled: weekAggregate.scheduledConditioningSessions,
                    done: weekAggregate.doneConditioningSessions,
                  })}
                </div>
              </div>
              <Stepper
                value={weekAggregate.targetConditioningSessions}
                min={weekAggregate.scheduledConditioningSessions}
                max={28}
                label={t.plan.conditioningSessions}
                onChange={(targetConditioningSessions) => mutate((s) => upsertWeekPlanMeta(s, {
                  ...weekMeta,
                  weekStart,
                  targetConditioningSessions: targetConditioningSessions > weekAggregate.scheduledConditioningSessions
                    ? targetConditioningSessions
                    : undefined,
                }))}
              />
            </div>
          </Tile>
        </div>
      )}
      {weekCalendar && (
        <WeekCalendarModal
          weekStart={weekStart}
          currentWeekStart={currentWeekStart}
          onSelectWeek={setWeekStart}
          onClose={() => setWeekCalendar(false)}
        />
      )}
    </div>
  );
}
