import { AlertTriangle, Columns2, Eye, EyeOff, LayoutList, ListTree, Moon, NotebookPen } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { isWeekdayDefaultRest } from '../../context/appStorage';
import { prepCategoryName, sortPrepCategories } from '../../data/prepCategories';
import type { Apparatus, DockButton, PlannedBlock, PrepCategory, PrepLog, TrainingTileLayout } from '../../types';
import { getAttemptIndex, type UAttempt } from '../../utils/attempts';
import { cn } from '../../utils/cn';
import { orderPlannedTrainingTiles } from '../../utils/planning';
import { createPlanNameResolvers } from '../../utils/planResolvers';
import { scheduleScrollToBlockFocus, suppressNextExpandScroll } from '../../utils/scrollToTile';
import { fmt } from '../../utils/search';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { BodyPartIcon } from '../common/BodyPartIcon';
import { Segmented } from '../common/Controls';
import { PrepIcon } from '../common/PrepIcon';
import { BackupReminderBanner } from '../modals/BackupReminderBanner';
import { GymnastChecklistCard } from '../onboarding/GymnastChecklistCard';
import { ApparatusDayTile, type PlannedApparatusSessionEntry } from './ApparatusDayTile';
import { DayNavigator } from './DayNavigator';
import { PrepCategoryDayTile } from './PrepCategoryDayTile';
import { DailyLogTile, TrainingPlanSummaryCard } from './TrainingPlanSummaryCard';

const EMPTY_ATTEMPTS: UAttempt[] = [];

/** Training tab (daily diary): date switcher, collapsible plan summary, planned order or all apparatus, and dock. */
export function TrainingView() {
  const {
    state, mutate, t, lang, apparatusList,
    code, apparatusName, resolveSkill, skillName, dayPlanByDate,
  } = useAppState();
  const {
    selectedDate: uiSelectedDate, openModal,
    setExpanded, setExpandedMany, clearTrainingExpanded, toggleExpanded,
    openPlanForDate, groupSessionView,
  } = useAppUi();
  const selectedDate = groupSessionView?.lockedDate ?? uiSelectedDate;
  const activeInjuries = groupSessionView?.activeInjuries ?? [];
  const { byDate } = getAttemptIndex(state);
  const dayAttempts = byDate.get(selectedDate) ?? EMPTY_ATTEMPTS;
  const attemptsByApparatus = useMemo(() => {
    const map = new Map<Apparatus, UAttempt[]>();
    for (const attempt of dayAttempts) {
      const list = map.get(attempt.apparatus);
      if (list) list.push(attempt);
      else map.set(attempt.apparatus, [attempt]);
    }
    return map;
  }, [dayAttempts]);
  const [showAll, setShowAll] = useState(false);
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const cancelScrollRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cancelScrollRef.current?.(), []);

  useEffect(() => {
    if (!pendingScrollId) return;
    const targetId = pendingScrollId;
    const findTarget = () =>
      rootRef.current?.querySelector<HTMLElement>(`[id="${targetId}"]`) ?? document.getElementById(targetId);
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (findTarget()) {
          cancelScrollRef.current?.();
          cancelScrollRef.current = scheduleScrollToBlockFocus(findTarget, {
            align: 'top',
            waitForCollapse: true,
          });
        }
        setPendingScrollId(null);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [pendingScrollId, showAll]);

  const layout: TrainingTileLayout =
    state.settings.trainingTileLayout === 'GRID' || state.settings.trainingTileLayout === 'EXPANDED'
      ? state.settings.trainingTileLayout
      : 'LIST';
  const isGrid = layout === 'GRID';
  const isAllExpanded = layout === 'EXPANDED';
  const disabledApparatusSet = useMemo(() => new Set(state.settings.hiddenApparatus ?? []), [state.settings.hiddenApparatus]);
  const showDailyLog = state.settings.showDailyLog ?? true;

  const dayPlan = dayPlanByDate.get(selectedDate);
  const effectiveRest = dayPlan
    ? dayPlan.isRest
    : (groupSessionView?.readOnlyPlan ? false : isWeekdayDefaultRest(state.settings, selectedDate));
  const hasActivePlan = Boolean(dayPlan && !effectiveRest && dayPlan.sessions.some((s) => s.blocks.length > 0));

  const validCategoryIds = useMemo(() => new Set(state.prepCategories.map((c) => c.id)), [state.prepCategories]);
  const categoriesById = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);

  const plannedByApparatus = useMemo(() => {
    const map = new Map<Apparatus, PlannedApparatusSessionEntry[]>();
    if (hasActivePlan && dayPlan) {
      for (const session of dayPlan.sessions) {
        if (session.blocks.length === 0) continue;
        for (const block of session.blocks) {
          if (block.kind !== 'APPARATUS') continue;
          const list = map.get(block.apparatus) ?? [];
          list.push({ sessionId: session.id, sessionName: session.name, block });
          map.set(block.apparatus, list);
        }
      }
    }
    return map;
  }, [hasActivePlan, dayPlan]);

  const orderedPlannedTiles = useMemo(() => {
    if (!hasActivePlan || !dayPlan) return [];
    const { resolveRoutineName, resolveSkillName } = createPlanNameResolvers(state.routines, resolveSkill, skillName);
    return orderPlannedTrainingTiles(
      dayPlan,
      dayAttempts,
      disabledApparatusSet,
      validCategoryIds,
      resolveRoutineName,
      resolveSkillName,
    );
  }, [hasActivePlan, dayPlan, dayAttempts, disabledApparatusSet, validCategoryIds, state.routines, resolveSkill, skillName]);

  const plannedPrepCategoryIds = useMemo(
    () => new Set(orderedPlannedTiles.filter((item): item is { kind: 'PREP'; categoryId: string } => item.kind === 'PREP').map((item) => item.categoryId)),
    [orderedPlannedTiles],
  );

  const plannedPrepBlocksByCategory = useMemo(() => {
    const map = new Map<string, Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'PREP' }> }>>();
    if (!effectiveRest && dayPlan) {
      for (const sess of dayPlan.sessions) {
        for (const block of sess.blocks) {
          if (block.kind !== 'PREP') continue;
          const list = map.get(block.categoryId) ?? [];
          list.push({ sessionId: sess.id, block });
          map.set(block.categoryId, list);
        }
      }
    }
    return map;
  }, [effectiveRest, dayPlan]);

  const prepLogsByCategory = useMemo(() => {
    const map = new Map<string, PrepLog[]>();
    for (const log of state.prepLogs) {
      if (log.date !== selectedDate) continue;
      const list = map.get(log.categoryId) ?? [];
      list.push(log);
      map.set(log.categoryId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.loggedAt < b.loggedAt ? -1 : 1));
    }
    return map;
  }, [state.prepLogs, selectedDate]);

  const remainingPrepCategories = useMemo(
    () => sortPrepCategories(state.prepCategories).filter((cat) => {
      if (hasActivePlan && plannedPrepCategoryIds.has(cat.id)) return false;
      const logsForCat = prepLogsByCategory.get(cat.id) ?? [];
      const plannedForCat = plannedPrepBlocksByCategory.get(cat.id) ?? [];
      return plannedForCat.length > 0 || logsForCat.length > 0 || state.settings.visiblePrepCategories.includes(cat.id);
    }),
    [state.prepCategories, hasActivePlan, plannedPrepCategoryIds, prepLogsByCategory, plannedPrepBlocksByCategory, state.settings.visiblePrepCategories],
  );

  const plannedApparatusSet = useMemo(() => new Set(plannedByApparatus.keys()), [plannedByApparatus]);

  const loggedApparatusSet = useMemo(() => new Set(dayAttempts.map((a) => a.apparatus)), [dayAttempts]);

  // Auto-surface unplanned apparatus that already have attempts logged today (unless disabled in Settings).
  const unplannedLoggedApparatus = useMemo(
    () => apparatusList.filter((ap) => !disabledApparatusSet.has(ap) && !plannedApparatusSet.has(ap) && loggedApparatusSet.has(ap)),
    [apparatusList, disabledApparatusSet, plannedApparatusSet, loggedApparatusSet],
  );

  const hiddenApparatus = useMemo(() => {
    if (effectiveRest || hasActivePlan) {
      return apparatusList.filter((ap) => disabledApparatusSet.has(ap) || (!plannedApparatusSet.has(ap) && !loggedApparatusSet.has(ap)));
    }
    return apparatusList.filter((ap) => disabledApparatusSet.has(ap));
  }, [apparatusList, disabledApparatusSet, effectiveRest, hasActivePlan, plannedApparatusSet, loggedApparatusSet]);

  const shownPrepCategories = useMemo(
    () => (effectiveRest
      ? remainingPrepCategories.filter((cat) => (prepLogsByCategory.get(cat.id)?.length ?? 0) > 0)
      : remainingPrepCategories),
    [effectiveRest, remainingPrepCategories, prepLogsByCategory],
  );

  const hiddenPrepCategories = useMemo(
    () => (effectiveRest
      ? remainingPrepCategories.filter((cat) => (prepLogsByCategory.get(cat.id)?.length ?? 0) === 0)
      : []),
    [effectiveRest, remainingPrepCategories, prepLogsByCategory],
  );

  const hiddenCount = hiddenApparatus.length + hiddenPrepCategories.length;

  const visibleTileKeys = useMemo(() => {
    const keys: string[] = [];
    if (effectiveRest) {
      for (const ap of unplannedLoggedApparatus) keys.push(`training:${ap}`);
    } else if (hasActivePlan && dayPlan) {
      for (const item of orderedPlannedTiles) {
        keys.push(item.kind === 'APPARATUS' ? `training:${item.apparatus}` : `training:prep:${item.categoryId}`);
      }
      for (const ap of unplannedLoggedApparatus) keys.push(`training:${ap}`);
    } else {
      for (const ap of apparatusList) {
        if (!disabledApparatusSet.has(ap)) keys.push(`training:${ap}`);
      }
    }
    for (const cat of shownPrepCategories) keys.push(`training:prep:${cat.id}`);
    if (showDailyLog) keys.push('training:daily');
    if (showAll) {
      for (const ap of hiddenApparatus) keys.push(`training:${ap}`);
      for (const cat of hiddenPrepCategories) keys.push(`training:prep:${cat.id}`);
    }
    return keys;
  }, [
    effectiveRest, hasActivePlan, dayPlan, orderedPlannedTiles, unplannedLoggedApparatus,
    apparatusList, disabledApparatusSet, shownPrepCategories, showDailyLog, showAll, hiddenApparatus, hiddenPrepCategories,
  ]);

  const handleToggleTile = useCallback((key: string) => {
    if (isAllExpanded) {
      mutate((s) => ({ ...s, settings: { ...s.settings, trainingTileLayout: 'LIST' } }));
      setExpandedMany(visibleTileKeys.map((k) => [k, k !== key]));
      return;
    }
    toggleExpanded(key);
  }, [isAllExpanded, mutate, setExpandedMany, toggleExpanded, visibleTileKeys]);

  const handleLayoutChange = (nextLayout: TrainingTileLayout) => {
    if (nextLayout === layout) return;
    mutate((s) => ({ ...s, settings: { ...s.settings, trainingTileLayout: nextLayout } }));
    if (nextLayout === 'LIST' || nextLayout === 'GRID') {
      clearTrainingExpanded();
    }
  };

  const dockButtons: DockButton[] = state.settings.trainingDockButtons;
  const actions: DockAction[] = dockButtons.flatMap((button): DockAction[] => {
    if (button === 'DAILY_LOG') {
      return [{
        id: button, tone: 'DAILY', label: t.settings.DAILY_LOG, icon: <NotebookPen size={21} />,
        onClick: () => {
          suppressNextExpandScroll(400);
          setExpanded('training:daily', true);
          setPendingScrollId('daily-log-tile');
        },
      }];
    }
    if (button.startsWith('PREP:')) {
      const catId = button.slice(5);
      const cat = state.prepCategories.find((c) => c.id === catId);
      if (!cat) return [];
      return [{
        id: button,
        tone: cat.tone,
        label: prepCategoryName(cat, lang),
        icon: <PrepIcon id={cat.icon} size={21} />,
        onClick: () => openModal({ type: 'prepLog', categoryId: cat.id, date: selectedDate, dockId: button }),
      }];
    }
    if (!apparatusList.includes(button as Apparatus)) return [];
    const ap = button as Apparatus;
    return [{
      id: button, tone: ap, label: fmt(t.training.logFor, { name: `${code(ap)} · ${apparatusName(ap)}` }),
      icon: <ApparatusIcon apparatus={ap} size={21} />, onClick: () => openModal({ type: 'log', apparatus: ap, date: selectedDate, dockId: button }),
    }];
  });

  const renderApparatusTile = (apparatus: Apparatus, entries?: PlannedApparatusSessionEntry[]) => {
    return (
      <ApparatusDayTile
        key={apparatus}
        apparatus={apparatus}
        date={selectedDate}
        attempts={attemptsByApparatus.get(apparatus) ?? EMPTY_ATTEMPTS}
        plannedEntries={entries}
        compact={isGrid}
        hasActivePlan={hasActivePlan}
        expandedOverride={isAllExpanded ? true : undefined}
        onToggleOverride={isAllExpanded ? handleToggleTile : undefined}
      />
    );
  };

  const renderPrepTile = (cat: PrepCategory) => {
    const key = `training:prep:${cat.id}`;
    return (
      <PrepCategoryDayTile
        key={cat.id}
        category={cat}
        date={selectedDate}
        plannedBlocks={plannedPrepBlocksByCategory.get(cat.id) ?? []}
        logs={prepLogsByCategory.get(cat.id) ?? []}
        compact={isGrid}
        expandedOverride={isAllExpanded ? true : undefined}
        onToggleOverride={() => handleToggleTile(key)}
      />
    );
  };

  return (
    <div ref={rootRef} className="anim-stagger space-y-2.5">
      {!groupSessionView && <DayNavigator />}

      {!groupSessionView?.hidePersonalChrome && <GymnastChecklistCard />}

      {!groupSessionView?.hidePersonalChrome && <BackupReminderBanner />}

      {activeInjuries.length > 0 && (
        <div
          className="kh-card flex flex-wrap items-center gap-1.5 px-3 py-2"
          data-tone="FAIL"
          role="note"
          aria-label={t.coach.groupMode.injuryReminderLabel}
        >
          {activeInjuries.map((inj) => {
            const label =
              inj.title.trim() ||
              (inj.bodyParts ?? []).map((p) => t.areas[p as keyof typeof t.areas] ?? p).join(', ');
            const firstPart = inj.bodyParts?.[0];
            return (
              <span key={inj.id} className="kh-tag inline-flex items-center gap-1 text-xs" data-tone="FAIL">
                {firstPart ? <BodyPartIcon area={firstPart} size={12} /> : <AlertTriangle size={12} />}
                <span data-tone-ink className="font-bold">{label}</span>
                {inj.restrictedApparatus.length > 0 && (
                  <span className="inline-flex items-center gap-0.5 opacity-80">
                    ({inj.restrictedApparatus.map((ap) => code(ap)).join(', ')})
                  </span>
                )}
              </span>
            );
          })}
        </div>
      )}

      <TrainingPlanSummaryCard
        date={selectedDate}
        onRevealHidden={() => setShowAll(true)}
        onRequestScroll={setPendingScrollId}
      />

      <div className="flex justify-end">
        <Segmented<TrainingTileLayout>
          role="radiogroup"
          value={layout}
          label={t.settings.tileLayout}
          onChange={handleLayoutChange}
          className="!p-0.5 [&>button]:!min-h-8 [&>button]:!px-2 [&>button]:!py-1"
          options={[
            { value: 'GRID', label: <Columns2 size={14} strokeWidth={2} />, ariaLabel: t.settings.tileLayoutTwoCol, title: t.settings.tileLayoutTwoCol, holdLabel: t.settings.tileLayoutTwoCol },
            { value: 'LIST', label: <LayoutList size={14} strokeWidth={2} />, ariaLabel: t.settings.tileLayoutOneCol, title: t.settings.tileLayoutOneCol, holdLabel: t.settings.tileLayoutOneCol },
            { value: 'EXPANDED', label: <ListTree size={14} strokeWidth={2} />, ariaLabel: t.settings.tileLayoutExpanded, title: t.settings.tileLayoutExpanded, holdLabel: t.settings.tileLayoutExpanded },
          ]}
        />
      </div>

      <div data-tour-id="training-apparatus-list" className={isGrid ? 'grid grid-cols-2 gap-2.5' : 'space-y-2.5'}>
        {effectiveRest ? (
          <>
            <section className={cn('kh-tile flex items-center gap-3 px-4 py-3.5', isGrid && 'col-span-2')} data-tone="DAILY">
              <span className="kh-tile-icon" data-tone-ink><Moon size={20} /></span>
              <div className="min-w-0 flex-1">
                <div className="text-base font-extrabold" data-tone-ink>{t.plan.restDay}</div>
              </div>
              {!groupSessionView?.readOnlyPlan && (
                <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => openPlanForDate(selectedDate)}>
                  {t.training.openPlan}
                </button>
              )}
            </section>
            {unplannedLoggedApparatus.map((apparatus) => renderApparatusTile(apparatus))}
          </>
        ) : hasActivePlan && dayPlan ? (
          <>
            {orderedPlannedTiles.map((item) => {
              if (item.kind === 'APPARATUS') {
                return renderApparatusTile(item.apparatus, plannedByApparatus.get(item.apparatus));
              }
              const cat = categoriesById.get(item.categoryId);
              return cat ? renderPrepTile(cat) : null;
            })}
            {unplannedLoggedApparatus.map((apparatus) => renderApparatusTile(apparatus))}
          </>
        ) : (
          apparatusList
            .filter((ap) => !disabledApparatusSet.has(ap))
            .map((apparatus) => renderApparatusTile(apparatus))
        )}

        {shownPrepCategories.map((cat) => renderPrepTile(cat))}

        {showDailyLog && (
          <DailyLogTile
            date={selectedDate}
            compact={isGrid}
            expandedOverride={isAllExpanded ? true : undefined}
            onToggleOverride={() => handleToggleTile('training:daily')}
          />
        )}

        {hiddenCount > 0 && (
          <>
            {showAll && (
              <>
                {hiddenApparatus.map((apparatus) => renderApparatusTile(apparatus, plannedByApparatus.get(apparatus)))}
                {hiddenPrepCategories.map((cat) => renderPrepTile(cat))}
              </>
            )}
            <button
              type="button"
              className={cn('kh-btn pressable w-full', isGrid && 'col-span-2')}
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? <EyeOff size={16} /> : <Eye size={16} />}
              {showAll
                ? t.training.hideUnplanned
                : fmt(hiddenPrepCategories.length > 0 ? t.training.showAllTiles : t.training.showAllApparatus, { n: hiddenCount })}
            </button>
          </>
        )}
      </div>

      <ActionDock tab="training" label={t.training.dock} actions={actions} />
    </div>
  );
}
