import { Check, ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, SkipForward, Timer, Trash2, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus, useFocusClock } from '../../context/FocusContext';
import {
  deleteLivePrepLog,
  recordPrepMru,
  rememberPrepLog,
  restorePrepLog,
  upsertLivePrepLog,
} from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { PlannedBlock, PrepExerciseItem, PrepLog, PrepPlan, PrepPlanMode, PrepSet } from '../../types';
import { cn } from '../../utils/cn';
import { formatDay, isoAt, nowOn, timeOf, todayKey } from '../../utils/dates';
import { formatCountdownMs, getFlexTabataRemainingMs } from '../../utils/focusTimers';
import { uid } from '../../utils/ids';
import {
  applyPrepSetPatch,
  buildUnifiedPrepDayEntries,
  clearPrepSetResult,
  computePrepCompletionPct,
  computePrepDurationMinutes,
  formatPrepDurationSeconds,
  formatPrepSet,
  formatPrepSetOutcome,
  hasPendingTimeOnlySets,
  isPrepPlanCompleted,
  isPrepSetMarked,
  isTimeOnlySet,
  markAllPrepItemsDone,
  markPrepSet,
  nextPendingPrepSet,
  prepPlanToLog,
  prepRestAfterSet,
  prepSetAchieved,
  prepSetTarget,
  setPrepSetAchieved,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Collapse } from '../common/Collapse';
import { Field, NumField, Stepper } from '../common/Controls';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';
import { PrepCategoryPicker, PrepModePicker } from '../prep/PrepCompactPickers';
import { PrepSetRunner } from '../prep/PrepSetRunner';
import { KeypadNumField } from './NumericKeypadModal';

export function PrepLogModal({
  logId,
  categoryId: initialCategoryId,
  planId: initialPlanId,
  date,
  blockContext,
  dockId,
  onClose,
}: {
  logId?: string;
  categoryId?: string;
  planId?: string;
  date?: string;
  blockContext?: { sessionId: string; blockId: string };
  dockId?: string;
  onClose: () => void;
}) {
  const { state, isCoach, t, lang, mutate, confirm, dayPlanByDate } = useApp();
  const {
    focusActive,
    session,
    lastStopEarly,
    triggerAutoRest,
    startFlexibleTabata,
    stopEarlyFlexibleTabata,
    clearFlexibleTabata,
    launchTabataInFocus,
  } = useFocus();

  const runnerId = useId();
  const runnerSourceKey = `modal:${runnerId}`;
  const hasOpenTools = Object.values(session.toolOpen).some(Boolean);
  const focusCoexist = focusActive && !isCoach && hasOpenTools;
  const timerEnabled = (state.settings.focusMode?.enabledWidgets ?? ['timer', 'counter', 'challenge']).includes('timer');
  const inTrainingFocus = focusActive && !isCoach && timerEnabled;

  const existingExplicit = logId ? state.prepLogs.find((l) => l.id === logId) : undefined;
  const targetDay = existingExplicit?.date ?? date ?? todayKey();
  const initialCategory = existingExplicit?.categoryId ?? initialCategoryId ?? state.prepCategories[0]?.id ?? 'conditioning';

  // Full form vs Gymnast quick-log mode
  const [fullForm, setFullForm] = useState<boolean>(() => Boolean(existingExplicit || isCoach));

  // Quick-log resolution state
  const dayPlan = dayPlanByDate.get(targetDay);
  const categoryPlans = useMemo(
    () => state.prepPlans.filter((p) => !p.isArchived && p.categoryId === initialCategory),
    [state.prepPlans, initialCategory],
  );

  // Resolve initial live log / block / plan for Gymnast quick-log mode
  const initialResolved = useMemo(() => {
    if (existingExplicit || isCoach) return null;

    const plannedBlocks: Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'PREP' }> }> = [];
    if (dayPlan) {
      for (const sess of dayPlan.sessions) {
        for (const b of sess.blocks) {
          if (b.kind === 'PREP' && b.categoryId === initialCategory) {
            plannedBlocks.push({ sessionId: sess.id, block: b });
          }
        }
      }
    }
    const dayLogs = state.prepLogs.filter((l) => l.date === targetDay && l.categoryId === initialCategory);
    const cat = state.prepCategories.find((c) => c.id === initialCategory);
    const fallbackTitle = cat ? prepCategoryName(cat, lang) : t.prep.logTitle;
    const unified = buildUnifiedPrepDayEntries(plannedBlocks, dayLogs, fallbackTitle);

    // 1. Explicit blockContext
    if (blockContext) {
      const match = unified.find(
        (u) => u.blockRef?.sessionId === blockContext.sessionId && u.blockRef?.block.id === blockContext.blockId,
      );
      if (match) return { entry: match, plan: match.planId ? categoryPlans.find((p) => p.id === match.planId) : undefined };
    }

    // 2. Explicit initialPlanId
    if (initialPlanId) {
      const liveMatch = unified.find((u) => u.planId === initialPlanId && !u.done) ?? unified.find((u) => u.planId === initialPlanId);
      const plan = state.prepPlans.find((p) => p.id === initialPlanId && !p.isArchived);
      if (liveMatch) return { entry: liveMatch, plan };
      if (plan) return { plan };
    }

    // 3. Today's in-progress (incomplete) entry in this category
    const inProgress = unified.find((u) => !u.done);
    if (inProgress) {
      return {
        entry: inProgress,
        plan: inProgress.planId ? categoryPlans.find((p) => p.id === inProgress.planId) : undefined,
      };
    }

    // 4. Remembered plan for this category
    const rememberedPlanId = state.settings.lastLogPreferences.byPrepCategory?.[initialCategory]?.planId;
    if (rememberedPlanId) {
      const rememberedPlan = categoryPlans.find((p) => p.id === rememberedPlanId);
      if (rememberedPlan) return { plan: rememberedPlan };
    }

    return null;
  }, [existingExplicit, isCoach, dayPlan, state.prepLogs, state.prepCategories, state.prepPlans, state.settings.lastLogPreferences.byPrepCategory, initialCategory, targetDay, lang, t.prep.logTitle, blockContext, initialPlanId, categoryPlans]);

  const [quickLogId, setQuickLogId] = useState<string | undefined>(() => initialResolved?.entry?.loggedId);
  const [quickPlanId, setQuickPlanId] = useState<string | undefined>(() => initialResolved?.entry?.planId ?? initialResolved?.plan?.id);
  const [quickBlockTarget, setQuickBlockTarget] = useState<{ sessionId: string; blockId: string } | undefined>(
    () => blockContext ?? (initialResolved?.entry?.blockRef ? { sessionId: initialResolved.entry.blockRef.sessionId, blockId: initialResolved.entry.blockRef.block.id } : undefined),
  );
  const [quickTitle, setQuickTitle] = useState<string>(
    () => initialResolved?.entry?.title ?? initialResolved?.plan?.name ?? '',
  );
  const [quickMode, setQuickMode] = useState<PrepPlanMode>(
    () => initialResolved?.entry?.mode ?? initialResolved?.plan?.mode ?? 'SIMPLE',
  );
  const [quickDraftItems, setQuickDraftItems] = useState<Array<PrepExerciseItem & { done?: boolean }>>(() => {
    const src = initialResolved?.entry?.items ?? initialResolved?.plan?.items;
    return src ? src.map((i) => ({ ...i, sets: i.sets?.map((s) => ({ ...s })) })) : [];
  });
  const [quickTabata, setQuickTabata] = useState(() => initialResolved?.entry?.tabata ?? initialResolved?.plan?.tabata);
  const [quickCircuit, setQuickCircuit] = useState(() => initialResolved?.entry?.circuit ?? initialResolved?.plan?.circuit);
  const [quickDuration, setQuickDuration] = useState<number | undefined>(() =>
    initialResolved?.entry?.durationMinutes
    ?? (initialResolved?.plan ? (initialResolved.plan.durationMinutes ?? (computePrepDurationMinutes(initialResolved.plan) || undefined)) : undefined),
  );
  const [quickNotes, setQuickNotes] = useState<string | undefined>(() => initialResolved?.entry?.notes ?? initialResolved?.plan?.notes);

  const [showPicker, setShowPicker] = useState<boolean>(() => !existingExplicit && !isCoach && !initialResolved);
  const [pickerQuery, setPickerQuery] = useState('');

  // Live items: if quickLogId points to an existing PrepLog in state, read from state so Flexible Tabata & Training sync seamlessly
  const liveQuickLog = quickLogId ? state.prepLogs.find((l) => l.id === quickLogId) : undefined;
  const quickItems = liveQuickLog ? liveQuickLog.items : quickDraftItems;
  const quickDone = liveQuickLog
    ? isPrepPlanCompleted({ mode: liveQuickLog.mode, items: liveQuickLog.items, isLogged: true })
    : isPrepPlanCompleted({ mode: quickMode, items: quickItems, isLogged: false });

  // Active exercise & selected set in SETS_REPS quick-log mode
  const [activeExIdx, setActiveExIdx] = useState<number>(() => {
    const firstPending = nextPendingPrepSet(quickItems);
    return firstPending ? firstPending.exerciseIndex : 0;
  });
  const [selectedSetIdx, setSelectedSetIdx] = useState<number | null>(null);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [seenStopSeq, setSeenStopSeq] = useState<number | null>(null);

  // Clamp activeExIdx if items change
  const safeExIdx = quickItems.length > 0 ? Math.min(activeExIdx, quickItems.length - 1) : 0;
  const activeExercise = quickItems[safeExIdx];
  const activeSets = activeExercise?.sets ?? [];

  // Auto-select & expand on Flexible Tabata Smart Stop-Early
  if (lastStopEarly && lastStopEarly.sourceKey === runnerSourceKey && lastStopEarly.seq !== seenStopSeq) {
    setSeenStopSeq(lastStopEarly.seq);
    setActiveExIdx(lastStopEarly.exerciseIndex);
    setSelectedSetIdx(lastStopEarly.setIndex);
  }

  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selectedSetIdx !== null) {
      stripRef.current?.scrollTo({ left: stripRef.current.scrollWidth, behavior: 'smooth' });
    }
  }, [selectedSetIdx, safeExIdx]);

  const category = state.prepCategories.find((c) => c.id === initialCategory) ?? state.prepCategories[0];
  const catName = category ? prepCategoryName(category, lang) : t.prep.logTitle;
  const tone = category?.tone ?? 'COND';

  const handleClose = () => {
    if (session.timer.flexTabata?.sourceKey === runnerSourceKey) {
      clearFlexibleTabata();
    }
    onClose();
  };

  const commitQuickItems = (
    nextItems: Array<PrepExerciseItem & { done?: boolean }>,
    options?: { markAllDone?: boolean },
  ): string => {
    const id = liveQuickLog?.id ?? quickLogId ?? uid();
    const record: PrepLog = {
      id,
      date: targetDay,
      loggedAt: liveQuickLog?.loggedAt ?? nowOn(targetDay),
      categoryId: initialCategory,
      planId: quickPlanId,
      title: quickTitle || catName,
      mode: quickMode,
      items: nextItems,
      tabata: quickTabata,
      circuit: quickCircuit,
      durationMinutes: quickDuration,
      notes: quickNotes,
    };
    setQuickLogId(id);
    setQuickDraftItems(nextItems);
    mutate((s) => {
      let next = upsertLivePrepLog(s, record, {
        blockTarget: quickBlockTarget,
        done: options?.markAllDone,
      });
      next = { ...next, settings: recordPrepMru(next.settings, initialCategory, quickMode) };
      return rememberPrepLog(next, initialCategory, quickPlanId);
    });
    return id;
  };

  const pickPlanInQuickMode = (plan: PrepPlan) => {
    const dayLogs = state.prepLogs.filter((l) => l.date === targetDay && l.categoryId === initialCategory);
    const plannedBlocks: Array<{ sessionId: string; block: Extract<PlannedBlock, { kind: 'PREP' }> }> = [];
    if (dayPlan) {
      for (const sess of dayPlan.sessions) {
        for (const b of sess.blocks) {
          if (b.kind === 'PREP' && b.categoryId === initialCategory) {
            plannedBlocks.push({ sessionId: sess.id, block: b });
          }
        }
      }
    }
    const unified = buildUnifiedPrepDayEntries(plannedBlocks, dayLogs, catName);
    const existingEntry = unified.find((u) => u.planId === plan.id && !u.done);

    if (existingEntry) {
      setQuickLogId(existingEntry.loggedId);
      setQuickPlanId(plan.id);
      setQuickBlockTarget(
        existingEntry.blockRef ? { sessionId: existingEntry.blockRef.sessionId, blockId: existingEntry.blockRef.block.id } : undefined,
      );
      setQuickTitle(existingEntry.title);
      setQuickMode(existingEntry.mode);
      setQuickDraftItems(existingEntry.items);
      setQuickTabata(existingEntry.tabata);
      setQuickCircuit(existingEntry.circuit);
      setQuickDuration(existingEntry.durationMinutes);
      setQuickNotes(existingEntry.notes);
      const firstPending = nextPendingPrepSet(existingEntry.items);
      setActiveExIdx(firstPending ? firstPending.exerciseIndex : 0);
    } else {
      const fresh = prepPlanToLog(plan, targetDay, uid(), nowOn(targetDay));
      setQuickLogId(undefined);
      setQuickPlanId(plan.id);
      setQuickBlockTarget(undefined);
      setQuickTitle(fresh.title);
      setQuickMode(fresh.mode);
      setQuickDraftItems(fresh.items);
      setQuickTabata(fresh.tabata);
      setQuickCircuit(fresh.circuit);
      setQuickDuration(fresh.durationMinutes);
      setQuickNotes(fresh.notes);
      setActiveExIdx(0);
    }
    setSelectedSetIdx(null);
    setShowPicker(false);
    mutate((s) => rememberPrepLog(s, initialCategory, plan.id));
  };

  const quickLogVerdict = (status: 'DONE' | 'FAILED') => {
    if (!activeExercise) return;
    const nextIdx = activeSets.findIndex((s) => !isPrepSetMarked(s));
    if (nextIdx === -1) return;
    const nextItems = applyPrepSetPatch(quickItems, { exerciseIndex: safeExIdx, setIndex: nextIdx }, (set) => markPrepSet(set, status));
    commitQuickItems(nextItems);
    setSelectedSetIdx(nextIdx);

    if (inTrainingFocus) {
      triggerAutoRest(prepRestAfterSet(activeExercise, nextIdx));
    }

    // Auto-advance to the next exercise with pending sets when all sets of the current exercise are logged (on ✓)
    if (status === 'DONE') {
      const updatedSets = nextItems[safeExIdx]?.sets ?? [];
      if (updatedSets.length > 0 && updatedSets.every(isPrepSetMarked)) {
        const nextPending = nextPendingPrepSet(nextItems);
        if (nextPending && nextPending.exerciseIndex !== safeExIdx) {
          setActiveExIdx(nextPending.exerciseIndex);
          setSelectedSetIdx(null);
        }
      }
    }
  };

  const patchQuickSet = (setIdx: number, updater: (set: PrepSet) => PrepSet) => {
    const nextItems = applyPrepSetPatch(quickItems, { exerciseIndex: safeExIdx, setIndex: setIdx }, updater);
    commitQuickItems(nextItems);
  };

  const clearQuickSet = (setIdx: number) => {
    const nextItems = applyPrepSetPatch(quickItems, { exerciseIndex: safeExIdx, setIndex: setIdx }, clearPrepSetResult);
    commitQuickItems(nextItems);
    setSelectedSetIdx(null);
  };

  const toggleQuickItemDone = (itemId: string) => {
    const nextItems = quickItems.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it));
    const allDone = nextItems.length > 0 && nextItems.every((it) => Boolean(it.done));
    commitQuickItems(nextItems, { markAllDone: allDone });
  };

  const completeQuickNonSetPlan = () => {
    const nextItems = markAllPrepItemsDone(quickItems);
    commitQuickItems(nextItems, { markAllDone: true });
  };

  const now = useFocusClock();
  const flex = session.timer.flexTabata ?? null;
  const flexOwnedHere = Boolean(flex && (flex.sourceKey === runnerSourceKey || (quickLogId && flex.logId === quickLogId)));
  const flexRunningHere = Boolean(flexOwnedHere && flex && flex.phase !== 'IDLE' && flex.phase !== 'DONE' && flex.phase !== 'PAUSED_FOR_REPS');
  const flexActiveStep = flexRunningHere && flex ? flex.steps[flex.stepIndex] : undefined;

  const launchFlexOnActiveExercise = () => {
    if (!inTrainingFocus || !activeExercise) return;
    let activeId = quickLogId;
    if (!activeId) {
      activeId = commitQuickItems(quickItems);
    }
    startFlexibleTabata({
      sourceKey: runnerSourceKey,
      items: quickItems,
      blockTarget: quickBlockTarget ? { date: targetDay, ...quickBlockTarget } : undefined,
      logId: activeId,
      startExerciseIndex: safeExIdx,
      prepSeconds: 10,
    });
  };

  // ---- Full Form state (for Edit / one-off / Coach) ----
  const [day, setDay] = useState(existingExplicit?.date ?? targetDay);
  const [categoryId, setCategoryId] = useState(initialCategory);
  const [selectedPlanId, setSelectedPlanId] = useState<string | undefined>(existingExplicit?.planId ?? quickPlanId);
  const [title, setTitle] = useState(existingExplicit?.title ?? quickTitle);
  const [mode, setMode] = useState<PrepPlanMode>(existingExplicit?.mode ?? quickMode);
  const [items, setItems] = useState<Array<PrepExerciseItem & { done?: boolean }>>(() => {
    const src = existingExplicit?.items ?? quickItems;
    return src.length ? src.map((i) => ({ ...i, id: i.id || uid(), sets: i.sets?.map((s) => ({ ...s })) })) : [];
  });
  const [durationMinutes, setDurationMinutes] = useState<number | undefined>(
    existingExplicit?.durationMinutes ?? quickDuration,
  );
  const [notes, setNotes] = useState(existingExplicit?.notes ?? quickNotes ?? '');

  const switchToFullForm = () => {
    setDay(targetDay);
    setCategoryId(initialCategory);
    setSelectedPlanId(quickPlanId);
    setTitle(quickTitle);
    setMode(quickMode);
    setItems(quickItems.map((i) => ({ ...i, id: i.id || uid(), sets: i.sets?.map((s) => ({ ...s })) })));
    setDurationMinutes(quickDuration);
    setNotes(quickNotes ?? '');
    setFullForm(true);
  };

  const fullCategory = state.prepCategories.find((c) => c.id === categoryId) ?? state.prepCategories[0];
  const fullTone = fullCategory?.tone ?? 'COND';
  const fullCategoryPlans = useMemo(
    () => state.prepPlans.filter((p) => !p.isArchived && p.categoryId === categoryId),
    [state.prepPlans, categoryId],
  );

  const applyPlanToFullForm = (plan: PrepPlan) => {
    const draft = prepPlanToLog(plan, day, uid(), nowOn(day));
    setSelectedPlanId(plan.id);
    setTitle(draft.title);
    setMode(draft.mode);
    setItems(draft.items);
    setDurationMinutes(draft.durationMinutes);
    setNotes(draft.notes ?? '');
  };

  const addQuickItem = () => setItems((list) => [...list, { id: uid(), name: '' }]);
  const patchItem = (id: string, patch: Partial<PrepExerciseItem & { done?: boolean }>) =>
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const removeItem = (id: string) => setItems((list) => list.filter((item) => item.id !== id));

  const saveFullForm = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const plan = selectedPlanId ? state.prepPlans.find((p) => p.id === selectedPlanId) : undefined;
    const cleanItems = items.map((i) => ({ ...i, name: i.name.trim() })).filter((i) => i.name.length > 0);
    const id = existingExplicit?.id ?? quickLogId ?? uid();
    const record: PrepLog = {
      id,
      date: day,
      loggedAt: existingExplicit ? isoAt(day, timeOf(existingExplicit.loggedAt)) : nowOn(day),
      categoryId,
      planId: selectedPlanId,
      title: trimmed,
      mode,
      items: cleanItems,
      tabata: mode === 'TABATA' ? (existingExplicit?.tabata ?? quickTabata ?? plan?.tabata) : undefined,
      circuit: mode === 'CIRCUIT' ? (existingExplicit?.circuit ?? quickCircuit ?? plan?.circuit) : undefined,
      durationMinutes: durationMinutes ?? (computePrepDurationMinutes({ mode, items: cleanItems, tabata: plan?.tabata, circuit: plan?.circuit }) || undefined),
      notes: notes.trim() || undefined,
    };
    mutate((s) => {
      let next = upsertLivePrepLog(s, record, { blockTarget: blockContext ?? quickBlockTarget });
      next = { ...next, settings: recordPrepMru(next.settings, categoryId, mode) };
      if (selectedPlanId) next = rememberPrepLog(next, categoryId, selectedPlanId);
      return next;
    });
    handleClose();
  };

  const removeFullForm = async () => {
    const target = existingExplicit ?? liveQuickLog;
    if (!target) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: target.title, danger: true }))) return;
    mutate((s) => deleteLivePrepLog(s, target.id));
    offerRemovalUndo(() => mutate((s) => restorePrepLog(s, target)), { label: t.common.deleted });
    handleClose();
  };

  const { dirty } = useUnsavedGuard({ day, categoryId, selectedPlanId, title, mode, items, durationMinutes, notes });
  const hasSetRunnerItems = !isCoach && mode === 'SETS_REPS' && items.some((it) => (it.sets?.length ?? 0) > 0);

  // ---- GYMNAST QUICK-LOG MODE ----
  if (!fullForm && !existingExplicit && !isCoach) {
    const filteredPlans = pickerQuery.trim()
      ? categoryPlans.filter((p) => p.name.toLowerCase().includes(pickerQuery.trim().toLowerCase()))
      : categoryPlans;

    if (showPicker) {
      return (
        <Modal
          title={catName}
          eyebrow={`${t.prep.pickPresetTitle} · ${formatDay(targetDay, lang)}`}
          onClose={handleClose}
          tone={tone}
          dockId={dockId}
          focusCoexist={focusCoexist}
          headerAction={<span className="kh-tile-icon" aria-hidden="true"><PrepIcon id={category?.icon ?? 'DUMBBELL'} size={20} /></span>}
        >
          <div className="space-y-3">
            {categoryPlans.length > 4 && (
              <input
                type="search"
                className="kh-input"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder={t.prep.historySearch}
              />
            )}
            <div className="space-y-2">
              {filteredPlans.map((plan) => {
                const dur = plan.durationMinutes ?? computePrepDurationMinutes(plan);
                const totalSets = plan.mode === 'SETS_REPS'
                  ? plan.items.reduce((sum, it) => sum + (it.sets?.length ?? 0), 0)
                  : 0;
                const summaryParts = [
                  plan.mode === 'SETS_REPS' && totalSets > 0 ? `${totalSets} ${t.prep.sets.toLowerCase()}` : null,
                  plan.items.length > 0 && plan.mode !== 'DURATION_FOCUS'
                    ? (plan.items.length === 1 ? t.prep.oneItem : fmt(t.prep.itemsCount, { n: plan.items.length }))
                    : null,
                  dur > 0 ? `${dur} ${t.common.min}` : null,
                ].filter(Boolean);

                return (
                  <button
                    key={plan.id}
                    type="button"
                    className="kh-inner pressable flex w-full items-center gap-2.5 p-3 text-left hover:bg-hover"
                    onClick={() => pickPlanInQuickMode(plan)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-words whitespace-normal text-sm font-extrabold leading-snug">{plan.name}</span>
                        <span className="kh-tag" data-tone={tone}>{t.prep.modes[plan.mode]}</span>
                      </div>
                      {summaryParts.length > 0 && (
                        <div className="mt-0.5 text-xs font-semibold text-muted tabular-nums">
                          {summaryParts.join(' · ')}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
              {filteredPlans.length === 0 && (
                <p className="py-4 text-center text-sm font-medium text-muted">{t.prep.emptyCategory}</p>
              )}
            </div>

            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="solid"
              onClick={() => {
                setSelectedPlanId(undefined);
                setTitle('');
                setMode('SIMPLE');
                setItems([]);
                setDurationMinutes(undefined);
                setNotes('');
                setFullForm(true);
              }}
            >
              <Plus size={16} strokeWidth={2.8} /> {t.prep.createNewOneOff}
            </button>
          </div>
        </Modal>
      );
    }

    const totalPlanSets = quickItems.reduce((sum, it) => sum + (it.sets?.length ?? 0), 0);
    const donePlanSets = quickItems.reduce((sum, it) => sum + (it.sets?.filter(isPrepSetMarked).length ?? 0), 0);
    const completionPct = computePrepCompletionPct(quickItems);
    const hasSetTracking = quickMode === 'SETS_REPS' && totalPlanSets > 0;
    const nextPendingIdx = activeSets.findIndex((s) => !isPrepSetMarked(s));
    const activeTargetSet = nextPendingIdx !== -1 ? activeSets[nextPendingIdx] : undefined;
    const selectedSet = selectedSetIdx !== null ? activeSets[selectedSetIdx] : undefined;
    const activeHasPendingTime = hasPendingTimeOnlySets(quickItems, safeExIdx);
    const flexRunningOnActive = Boolean(flexRunningHere && flexActiveStep?.exerciseIndex === safeExIdx);

    return (
      <Modal
        title={catName}
        eyebrow={formatDay(targetDay, lang)}
        onClose={handleClose}
        tone={tone}
        dockId={dockId}
        focusCoexist={focusCoexist}
        headerAction={<span className="kh-tile-icon" aria-hidden="true"><PrepIcon id={category?.icon ?? 'DUMBBELL'} size={20} /></span>}
      >
        <div className="space-y-4">
          {/* 1. Compact .kh-soft active plan header */}
          <div className="kh-soft space-y-2.5 p-3">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-base font-extrabold">{quickTitle || catName}</span>
                  {hasSetTracking ? (
                    <span className="kh-tag tabular-nums" data-tone={completionPct !== undefined && completionPct >= 80 ? 'OK' : tone}>
                      {donePlanSets}/{totalPlanSets}
                    </span>
                  ) : quickDone ? (
                    <span className="kh-tag" data-tone="OK">{t.prep.loggedBadge}</span>
                  ) : null}
                </div>
                <div className="truncate text-xs font-semibold opacity-80 tabular-nums">
                  {t.prep.modes[quickMode]}
                  {quickDuration ? ` · ${quickDuration} ${t.common.min}` : ''}
                </div>
              </div>
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={switchToFullForm}
                aria-label={t.common.edit}
                title={t.common.edit}
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                onClick={() => setShowPicker(true)}
              >
                {t.common.change}
              </button>
            </div>

            {hasSetTracking && activeExercise && (
              <div className="flex items-center gap-2 border-t border-line pt-2">
                {quickItems.length > 1 && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => {
                      setActiveExIdx((safeExIdx - 1 + quickItems.length) % quickItems.length);
                      setSelectedSetIdx(null);
                    }}
                    aria-label={t.common.back}
                  >
                    <ChevronLeft size={16} />
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold">
                    <span className="mr-1 text-xs opacity-75 tabular-nums">{safeExIdx + 1}/{quickItems.length}.</span>
                    {activeExercise.name}
                  </div>
                  <div className="truncate text-xs font-semibold opacity-80 tabular-nums">
                    {activeTargetSet
                      ? `${fmt(t.prep.set, { n: nextPendingIdx + 1 })}/${activeSets.length} · ${formatPrepSet(activeTargetSet)}`
                      : `${activeSets.filter(isPrepSetMarked).length}/${activeSets.length} · ${t.prep.allSetsComplete}`}
                  </div>
                </div>
                {inTrainingFocus && activeHasPendingTime && !flexRunningOnActive && (
                  <button
                    type="button"
                    className="kh-btn pressable flex-none"
                    data-size="sm"
                    data-variant="tone"
                    data-tone={tone}
                    onClick={launchFlexOnActiveExercise}
                    aria-label={t.focus.startFlexTabata}
                    title={t.focus.startFlexTabata}
                  >
                    <Timer size={14} /> {t.focus.startFlexTabata}
                  </button>
                )}
                {inTrainingFocus && flexRunningOnActive && flex && (
                  <button
                    type="button"
                    className="kh-btn pressable flex-none"
                    data-size="sm"
                    data-variant="tone"
                    data-tone="FAIL"
                    onClick={stopEarlyFlexibleTabata}
                  >
                    <X size={14} strokeWidth={3} /> {formatCountdownMs(getFlexTabataRemainingMs(flex, now))}
                  </button>
                )}
                {quickItems.length > 1 && (
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => {
                      setActiveExIdx((safeExIdx + 1) % quickItems.length);
                      setSelectedSetIdx(null);
                    }}
                    aria-label={t.common.next}
                  >
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
            )}
          </div>

          {hasSetTracking ? (
            <>
              {/* 2. Big ✓ / ✗ buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  className="kh-verdict-lg pressable"
                  data-tone="OK"
                  disabled={!activeTargetSet}
                  onClick={() => quickLogVerdict('DONE')}
                >
                  <Check size={30} strokeWidth={3.2} /> {t.log.success}
                </button>
                <button
                  type="button"
                  className="kh-verdict-lg pressable"
                  data-tone="FAIL"
                  disabled={!activeTargetSet}
                  onClick={() => quickLogVerdict('FAILED')}
                >
                  <X size={30} strokeWidth={3.2} /> {t.log.fail}
                </button>
              </div>

              {/* 3. Live horizontal strip of set marks */}
              {activeSets.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className="kh-label !mb-0">{t.prep.sets}</span>
                    <span className="text-[0.8125rem] font-extrabold tabular-nums">
                      {activeSets.filter((s) => s.status === 'DONE').length}/{activeSets.length}
                    </span>
                  </div>
                  <div ref={stripRef} className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1.5" role="group" aria-label={t.prep.sets}>
                    {activeSets.map((set, idx) => {
                      const marked = isPrepSetMarked(set);
                      const isSelected = selectedSetIdx === idx;
                      const markTone = !marked
                        ? 'NEUTRAL'
                        : set.status === 'DONE'
                          ? 'OK'
                          : set.status === 'FAILED'
                            ? 'FAIL'
                            : 'NEUTRAL';
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!marked}
                          onClick={() => setSelectedSetIdx(idx)}
                          aria-pressed={isSelected}
                          aria-label={`${fmt(t.prep.set, { n: idx + 1 })}`}
                          className="pressable flex-none rounded-full disabled:opacity-45"
                        >
                          <span
                            className={cn('kh-mark', isSelected && 'anim-pop')}
                            data-size="lg"
                            data-tone={markTone}
                            data-selected={isSelected ? 'true' : undefined}
                          >
                            {!marked ? (
                              <span className="text-xs font-extrabold tabular-nums">{idx + 1}</span>
                            ) : set.status === 'DONE' ? (
                              <Check size={16} strokeWidth={3.2} />
                            ) : set.status === 'FAILED' ? (
                              <X size={16} strokeWidth={3.2} />
                            ) : (
                              <SkipForward size={14} />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4. Selected set details card */}
              {selectedSet && selectedSetIdx !== null && isPrepSetMarked(selectedSet) ? (
                <div className="space-y-3 rounded-[20px] border border-line p-3.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="kh-mark"
                      data-tone={selectedSet.status === 'DONE' ? 'OK' : selectedSet.status === 'FAILED' ? 'FAIL' : 'NEUTRAL'}
                    >
                      {selectedSet.status === 'DONE'
                        ? <Check size={13} strokeWidth={3.2} />
                        : selectedSet.status === 'FAILED'
                          ? <X size={13} strokeWidth={3.2} />
                          : <SkipForward size={12} />}
                    </span>
                    <div className="min-w-0 flex-1 text-[0.9375rem] font-extrabold tabular-nums">
                      {fmt(t.prep.set, { n: selectedSetIdx + 1 })}
                      {' · '}
                      <span className="font-semibold text-muted">
                        {selectedSet.status === 'SKIPPED' ? t.prep.skipped : (formatPrepSetOutcome(selectedSet) || formatPrepSet(selectedSet))}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="kh-mini-btn pressable !text-fail-accent"
                      aria-label={t.common.delete}
                      title={t.common.delete}
                      onClick={() => clearQuickSet(selectedSetIdx)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>

                  {(() => {
                    const target = prepSetTarget(selectedSet);
                    const achieved = prepSetAchieved(selectedSet);
                    const timeOnly = isTimeOnlySet(selectedSet);
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{t.prep.achieved}</span>
                        <Stepper
                          compact
                          value={achieved ?? target}
                          min={0}
                          max={Infinity}
                          label={t.prep.achieved}
                          displayValue={(
                            <>
                              {selectedSet.status === 'SKIPPED' ? 0 : (achieved ?? target)}
                              {timeOnly ? t.prep.secShort : ''}
                              {target > 0 ? <span className="text-xs font-semibold text-muted">/{target}{timeOnly ? t.prep.secShort : ''}</span> : null}
                            </>
                          )}
                          onChange={(next) => patchQuickSet(selectedSetIdx, (s) => setPrepSetAchieved(s, next))}
                        />
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      className="kh-chip pressable !h-8 !px-3 !text-xs"
                      data-tone={selectedSet.status === 'SKIPPED' ? 'NEUTRAL' : undefined}
                      aria-pressed={selectedSet.status === 'SKIPPED'}
                      onClick={() => patchQuickSet(selectedSetIdx, (s) => (
                        s.status === 'SKIPPED' ? markPrepSet(s, 'FAILED') : markPrepSet(s, 'SKIPPED')
                      ))}
                    >
                      <SkipForward size={13} /> {t.prep.skipSet}
                    </button>
                    <button
                      type="button"
                      className="kh-chip pressable !h-8 !px-2.5 !text-xs"
                      aria-expanded={moreOptionsOpen}
                      onClick={() => setMoreOptionsOpen((v) => !v)}
                    >
                      <ChevronDown size={13} className={cn('transition-transform duration-150', !moreOptionsOpen && '-rotate-90')} />
                      {t.prep.moreOptions}
                    </button>
                  </div>

                  <Collapse open={moreOptionsOpen}>
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="whitespace-nowrap text-[0.75rem] font-bold text-muted">{t.prep.weightOverride}</span>
                        <KeypadNumField
                          label={t.prep.weightOverride}
                          value={selectedSet.actualWeightKg ?? selectedSet.weightKg}
                          onChange={(v) => patchQuickSet(selectedSetIdx, (s) => ({ ...s, actualWeightKg: v }))}
                          signed
                          allowDecimal
                          placeholder="0"
                          suffix="kg"
                          max={500}
                          size="sm"
                          tone={tone}
                          className="!w-24"
                        />
                      </div>
                      <input
                        type="text"
                        className="kh-input !min-h-8 w-full !py-1 !text-xs"
                        value={selectedSet.note ?? ''}
                        onChange={(e) => patchQuickSet(selectedSetIdx, (s) => ({ ...s, note: e.target.value || undefined }))}
                        placeholder={t.prep.setNotePlaceholder}
                      />
                    </div>
                  </Collapse>
                </div>
              ) : activeSets.some(isPrepSetMarked) ? (
                <p className="text-center text-[0.8125rem] font-medium text-muted">{t.log.detailsHint}</p>
              ) : null}
            </>
          ) : (
            /* Compact immediate-log view for non-SETS_REPS modes */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="kh-verdict-lg pressable flex-1"
                  data-tone="OK"
                  onClick={completeQuickNonSetPlan}
                >
                  <Check size={28} strokeWidth={3.2} /> {quickDone ? t.prep.loggedBadge : t.prep.quickLogAction}
                </button>
                {inTrainingFocus && quickMode === 'TABATA' && quickTabata && (
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="lg"
                    data-variant="tone"
                    data-tone="COND"
                    onClick={() =>
                      launchTabataInFocus({
                        workSeconds: quickTabata.workSeconds,
                        restSeconds: quickTabata.restSeconds,
                        rounds: quickTabata.rounds,
                        prepSeconds: 10,
                      })
                    }
                  >
                    <Timer size={18} /> {t.focus.launchTabata}
                  </button>
                )}
              </div>

              {quickItems.length > 0 && (
                <div className="space-y-1.5">
                  {quickItems.map((item) => {
                    const checked = Boolean(item.done || quickDone);
                    const meta = [
                      item.reps ? `${item.reps} ${t.prep.repsShort}` : null,
                      item.durationSeconds ? formatPrepDurationSeconds(item.durationSeconds) : null,
                      item.restSeconds ? `${t.prep.rest} ${item.restSeconds}${t.prep.secShort}` : null,
                    ].filter(Boolean).join(' · ');
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleQuickItemDone(item.id)}
                        aria-pressed={checked}
                        className="flex w-full items-center gap-2.5 rounded-xl bg-inset px-3 py-2 text-left hover:bg-hover"
                      >
                        <span
                          data-tone={checked ? 'OK' : undefined}
                          className={cn(
                            'grid size-6 flex-none place-items-center rounded-lg border-2 transition-colors',
                            checked ? 'border-tone-border bg-tone text-tone-ink' : 'border-line bg-card',
                          )}
                        >
                          {checked && <Check size={14} strokeWidth={3.5} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn('block break-words whitespace-normal text-sm font-bold leading-snug', checked && 'line-through opacity-65')}>
                            {item.name}
                          </span>
                          {meta && <span className="text-xs font-semibold text-muted tabular-nums">{meta}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    );
  }

  // ---- FULL FORM (Edit existing log, one-off creation, or Coach Mode) ----
  return (
    <Modal
      title={existingExplicit ? t.prep.editLogTitle : t.prep.logTitle}
      onClose={handleClose}
      onBack={!existingExplicit && !isCoach ? () => setFullForm(false) : undefined}
      tone={fullTone}
      wide
      dockId={dockId}
      focusCoexist={focusCoexist}
      unsaved={{ dirty, onSave: saveFullForm, canSave: Boolean(title.trim()) }}
      footer={(
        <div className="flex gap-2">
          {(existingExplicit || liveQuickLog) && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={removeFullForm} aria-label={t.common.delete}>
              <Trash2 size={17} />
            </button>
          )}
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone={fullTone}
            data-size="lg"
            disabled={!title.trim()}
            onClick={saveFullForm}
            title={title.trim() ? undefined : t.prep.needName}
          >
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t.common.date}>
            <input type="date" className="kh-input" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Field label={`${t.prep.durationMinutes} (${t.common.optional})`}>
            <NumField value={durationMinutes} onChange={setDurationMinutes} placeholder={String(computePrepDurationMinutes({ mode, items, tabata: existingExplicit?.tabata ?? quickTabata, circuit: existingExplicit?.circuit ?? quickCircuit }) || '—')} />
          </Field>
        </div>

        <Field label={t.prep.category}>
          <PrepCategoryPicker value={categoryId} onChange={setCategoryId} />
        </Field>

        {!existingExplicit && fullCategoryPlans.length > 0 && (
          <Field label={t.prep.pickPlan}>
            <div className="flex flex-wrap gap-1.5">
              {fullCategoryPlans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  className="kh-chip pressable"
                  data-tone={fullTone}
                  aria-pressed={selectedPlanId === plan.id}
                  onClick={() => applyPlanToFullForm(plan)}
                >
                  {plan.name}
                </button>
              ))}
            </div>
          </Field>
        )}

        <Field label={t.prep.oneOffTitle}>
          <input
            type="text"
            className="kh-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.prep.oneOffPlaceholder}
            autoFocus={!existingExplicit && !initialPlanId}
          />
        </Field>

        <Field label={t.prep.mode}>
          <PrepModePicker value={mode} tone={fullTone} onChange={setMode} />
        </Field>

        {mode !== 'DURATION_FOCUS' && (
          <div className="space-y-2">
            <div className="kh-label">{t.prep.exercises}</div>
            {hasSetRunnerItems ? (
              <PrepSetRunner
                items={items}
                onChange={setItems}
                tone={fullTone}
                sourceKey={runnerSourceKey}
                logId={existingExplicit?.id ?? liveQuickLog?.id}
              />
            ) : (
              <>
                {items.map((item) => (
                  <div key={item.id} className="kh-inner flex items-center gap-2 p-2">
                    <input
                      type="text"
                      className="kh-input flex-1"
                      value={item.name}
                      onChange={(e) => patchItem(item.id, { name: e.target.value })}
                      placeholder={t.prep.exercisePlaceholder}
                    />
                    <NumField
                      value={item.reps}
                      onChange={(v) => patchItem(item.id, { reps: v })}
                      placeholder={t.prep.repsShort}
                      className="!w-16"
                    />
                    <NumField
                      value={item.durationSeconds}
                      onChange={(v) => patchItem(item.id, { durationSeconds: v })}
                      placeholder={t.prep.secShort}
                      className="!w-16"
                    />
                    <button type="button" className="kh-icon-btn pressable" onClick={() => removeItem(item.id)} aria-label={t.common.remove}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <button type="button" className="kh-btn pressable w-full" onClick={addQuickItem}>
                  <Plus size={15} /> {t.prep.addExercise}
                </button>
              </>
            )}
          </div>
        )}

        <Field label={`${t.common.notes} (${t.common.optional})`}>
          <textarea
            className="kh-input min-h-[4rem]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}
