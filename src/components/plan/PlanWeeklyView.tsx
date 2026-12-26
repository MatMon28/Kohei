import { Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { upsertWeekPlanMeta } from '../../context/actions';
import { isGoldAllieveProfile, shouldShowMiniTrampoline } from '../../context/appStorage';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type {
  Apparatus,
  PlannedRoutineTarget,
  PlannedSkillTarget,
  PlannedWeeklyPrepTarget,
  PrepCategory,
  WeekPlanMeta,
} from '../../types';
import { setTileExpanded, toggleTileExpanded, useTileExpanded } from '../../utils/expandedStore';
import { uid } from '../../utils/ids';
import type {
  WeekPlanAggregate,
  WeeklyApparatusRollup,
  WeeklyPrepCategoryRollup,
} from '../../utils/planning';
import { computePrepDurationMinutes } from '../../utils/prep';
import { scheduleScrollToBlockFocus, suppressNextExpandScroll } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { useTileGridSpans } from '../../utils/tileGrid';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Stepper } from '../common/Controls';
import { PrepIcon } from '../common/PrepIcon';
import { SearchPicker } from '../common/SearchPicker';
import { useTargetItems } from '../common/targetItems';
import { Tile } from '../common/Tile';
import { PlanBlockBuilder, type PlanBuilderAddedItem } from './PlanBlockBuilder';

function WeeklyApparatusTile({
  rollup,
  compact = false,
  spanFull = false,
  onUpdateWeekMeta,
}: {
  rollup: WeeklyApparatusRollup;
  compact?: boolean;
  spanFull?: boolean;
  onUpdateWeekMeta: (updater: (current: WeekPlanMeta) => WeekPlanMeta) => void;
}) {
  const { state, t, apparatusName, resolveSkill, skillName } = useAppState();
  const ap = rollup.apparatus;
  const expanded = useTileExpanded(`plan-week:${ap}`);
  const isVT = ap === 'VT';
  const items = useTargetItems(ap);
  const [addingKind, setAddingKind] = useState<'ROUTINE' | 'SKILL' | null>(null);

  const setDailyExtra = (kind: 'ROUTINE' | 'SKILL', key: string, scheduled: number, nextTotal: number) => {
    const extra = Math.max(0, nextTotal - scheduled);
    onUpdateWeekMeta((current) => {
      if (kind === 'ROUTINE') {
        const nextMap = { ...(current.extraTargetByRoutineKey ?? {}) };
        if (extra > 0) nextMap[key] = extra; else delete nextMap[key];
        return { ...current, extraTargetByRoutineKey: Object.keys(nextMap).length ? nextMap : undefined };
      }
      const nextMap = { ...(current.extraTargetBySkillKey ?? {}) };
      if (extra > 0) nextMap[key] = extra; else delete nextMap[key];
      return { ...current, extraTargetBySkillKey: Object.keys(nextMap).length ? nextMap : undefined };
    });
  };

  const updateWeeklyOnlyTarget = (kind: 'ROUTINE' | 'SKILL', id: string, target: number) => {
    onUpdateWeekMeta((current) => {
      if (kind === 'ROUTINE') {
        const list = (current.weeklyOnlyRoutines?.[ap] ?? []).map((item) => (item.id === id ? { ...item, target } : item));
        return { ...current, weeklyOnlyRoutines: { ...(current.weeklyOnlyRoutines ?? {}), [ap]: list } };
      }
      const list = (current.weeklyOnlySkills?.[ap] ?? []).map((item) => (item.id === id ? { ...item, target } : item));
      return { ...current, weeklyOnlySkills: { ...(current.weeklyOnlySkills ?? {}), [ap]: list } };
    });
  };

  const removeWeeklyOnly = (kind: 'ROUTINE' | 'SKILL', id: string) => {
    onUpdateWeekMeta((current) => {
      if (kind === 'ROUTINE') {
        const list = (current.weeklyOnlyRoutines?.[ap] ?? []).filter((item) => item.id !== id);
        const nextMap = { ...(current.weeklyOnlyRoutines ?? {}) };
        if (list.length) nextMap[ap] = list; else delete nextMap[ap];
        return { ...current, weeklyOnlyRoutines: Object.keys(nextMap).length ? nextMap : undefined };
      }
      const list = (current.weeklyOnlySkills?.[ap] ?? []).filter((item) => item.id !== id);
      const nextMap = { ...(current.weeklyOnlySkills ?? {}) };
      if (list.length) nextMap[ap] = list; else delete nextMap[ap];
      return { ...current, weeklyOnlySkills: Object.keys(nextMap).length ? nextMap : undefined };
    });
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
    onUpdateWeekMeta((current) => {
      const prev = current.weeklyOnlyRoutines?.[ap] ?? [];
      return { ...current, weeklyOnlyRoutines: { ...(current.weeklyOnlyRoutines ?? {}), [ap]: [...prev, target] } };
    });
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
    onUpdateWeekMeta((current) => {
      const prev = current.weeklyOnlySkills?.[ap] ?? [];
      return { ...current, weeklyOnlySkills: { ...(current.weeklyOnlySkills ?? {}), [ap]: [...prev, target] } };
    });
    setAddingKind(null);
  };

  const itemCount = rollup.routines.length + rollup.skills.length;
  const isEmpty = itemCount === 0;
  const summaryLabel = isEmpty
    ? t.plan.noTargetsYet
    : fmt(t.plan.weeklySummary, { done: rollup.repsDone, target: rollup.repsTarget });

  return (
    <Tile
      id={`plan-week-tile-${ap}`}
      tone={ap}
      icon={<ApparatusIcon apparatus={ap} />}
      code={apparatusName(ap)}
      label={apparatusName(ap)}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      expanded={expanded}
      onToggle={() => toggleTileExpanded(`plan-week:${ap}`)}
      compactSummary={summaryLabel}
      summary={summaryLabel}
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
  compact = false,
  spanFull = false,
}: {
  category: PrepCategory;
  rollup?: WeeklyPrepCategoryRollup;
  weekMeta: WeekPlanMeta;
  onUpdateWeekMeta: (updater: (current: WeekPlanMeta) => WeekPlanMeta) => void;
  compact?: boolean;
  spanFull?: boolean;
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
  const isEmpty = entries.length === 0;
  const summaryLabel = isEmpty
    ? t.plan.noTargetsYet
    : fmt(t.plan.weeklyCondSummary, { done: sessionsDone, target: sessionsTarget });

  return (
    <Tile
      id={`plan-week-prep-${category.id}`}
      tone={category.tone}
      icon={<PrepIcon id={category.icon} />}
      code={catName}
      label={catName}
      compact={compact}
      spanFull={spanFull}
      empty={isEmpty}
      expanded={expanded}
      onToggle={() => toggleTileExpanded(`plan-week:prep:${category.id}`)}
      compactSummary={summaryLabel}
      summary={summaryLabel}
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

/** Weekly roll-up subview for PlanView (session target, block picker, apparatus & prep rollup tiles). */
export function PlanWeeklyView({
  weekStart,
  weekMeta,
  weekAggregate,
  pickerOpenOverride,
  onSetPickerOpen,
}: {
  weekStart: string;
  weekMeta: WeekPlanMeta;
  weekAggregate: WeekPlanAggregate;
  pickerOpenOverride: boolean | undefined;
  onSetPickerOpen: (open: boolean) => void;
}) {
  const { state, mutate, lang, t, apparatusList, apparatusName } = useAppState();
  const { confirm } = useAppUi();
  const cancelScrollRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelScrollRef.current?.(), []);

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
  const dailyScheduledApparatus = useMemo(() => {
    const set = new Set<Apparatus>();
    for (const r of weekAggregate.byApparatus) {
      if (r.routines.some((item) => item.scheduled > 0) || r.skills.some((item) => item.scheduled > 0)) {
        set.add(r.apparatus);
      }
    }
    return set;
  }, [weekAggregate.byApparatus]);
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
      if (r.plans.length > 0) selected.add(r.categoryId);
    }
    return sortedCategories.filter((cat) => selected.has(cat.id)).map((cat) => cat.id);
  }, [sortedCategories, weekMeta.selectedPrepCategories, weekMeta.weeklyPrepPlans, weekAggregate.byPrepCategory]);

  const weeklySelectionCount = effectiveSelectedApparatus.length + effectiveSelectedPrepIds.length;
  const weeklyPickerOpen = pickerOpenOverride ?? (weeklySelectionCount === 0);
  const weeklyTileKeys = useMemo(
    () => [
      ...effectiveSelectedApparatus.map((ap) => `plan-week:${ap}`),
      ...effectiveSelectedPrepIds
        .filter((catId) => sortedCategories.some((c) => c.id === catId))
        .map((catId) => `plan-week:prep:${catId}`),
    ],
    [effectiveSelectedApparatus, effectiveSelectedPrepIds, sortedCategories],
  );
  const weeklyTileSpans = useTileGridSpans(weeklyTileKeys);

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
      if (dailyScheduledApparatus.has(ap) && !hasWeeklyOnly) {
        return;
      }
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
    onSetPickerOpen(true);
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
    onSetPickerOpen(true);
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
    ...effectiveSelectedApparatus.map((ap) => {
      const hasWeeklyOnly = (weekMeta.weeklyOnlyRoutines?.[ap]?.length ?? 0) > 0
        || (weekMeta.weeklyOnlySkills?.[ap]?.length ?? 0) > 0;
      return {
        id: `ap:${ap}`,
        label: apparatusName(ap),
        tone: ap,
        icon: <ApparatusIcon apparatus={ap} size={15} />,
        removable: !(dailyScheduledApparatus.has(ap) && !hasWeeklyOnly),
      };
    }),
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

  return (
    <div data-tour-id="gymnast-plan-weekly-builder" className="space-y-2.5">
      {/* Planned sessions card (replaces planned time) */}
      <section className="kh-card flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold text-ink">{t.plan.plannedSessions}</div>
        </div>
        <Stepper
          value={weekAggregate.targetSessions}
          min={0}
          max={28}
          label={t.plan.plannedSessions}
          onChange={(targetSessions) => updateWeekMeta((current) => ({
            ...current,
            targetSessions,
          }))}
        />
      </section>

      <PlanBlockBuilder
        surface="card"
        open={weeklyPickerOpen}
        onToggleOpen={() => onSetPickerOpen(!weeklyPickerOpen)}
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
          onSetPickerOpen(false);
          const isAp = effectiveSelectedApparatus.length > 0;
          const firstKey = isAp
            ? `plan-week:${effectiveSelectedApparatus[0]}`
            : `plan-week:prep:${effectiveSelectedPrepIds[0]}`;
          const firstId = isAp
            ? `plan-week-tile-${effectiveSelectedApparatus[0]}`
            : `plan-week-prep-${effectiveSelectedPrepIds[0]}`;
          suppressNextExpandScroll(400);
          setTileExpanded(firstKey, true);
          cancelScrollRef.current?.();
          cancelScrollRef.current = scheduleScrollToBlockFocus(
            () => document.getElementById(firstId),
            { waitForCollapse: true },
          );
        } : undefined}
      />

      {/* Selected per-apparatus & per-category Prep rollups */}
      {weeklyTileKeys.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5">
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
                onUpdateWeekMeta={updateWeekMeta}
                compact
                spanFull={weeklyTileSpans[`plan-week:${ap}`] === 2}
              />
            );
          })}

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
                compact
                spanFull={weeklyTileSpans[`plan-week:prep:${cat.id}`] === 2}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
