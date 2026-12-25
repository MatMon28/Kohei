import { Plus, Trash2 } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus, useFocusClock } from '../../context/FocusContext';
import {
  deleteLivePrepLog, recordPrepMru, rememberPrepLog, restorePrepLog, upsertLivePrepLog,
} from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { PlannedBlock, PrepExerciseItem, PrepLog, PrepPlan, PrepPlanMode, PrepSet } from '../../types';
import { formatDay, isoAt, nowOn, timeOf, todayKey } from '../../utils/dates';
import { formatCountdownMs, getFlexTabataRemainingMs } from '../../utils/focusTimers';
import { uid } from '../../utils/ids';
import {
  applyPrepSetPatch, buildUnifiedPrepDayEntries, clearPrepSetResult, computePrepDurationMinutes,
  isPrepPlanCompleted, isPrepSetMarked, markAllPrepItemsDone, markPrepSet,
  nextPendingPrepSet, prepPlanToLog, prepRestAfterSet,
} from '../../utils/prep';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field } from '../common/Controls';
import { DatePickerField } from '../common/DateTimeFields';
import { Modal } from '../common/Modal';
import { PrepCategoryPicker, PrepModePicker } from '../prep/PrepCompactPickers';
import { PrepLogQuickView } from '../prep/PrepLogQuickView';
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
  const { state, isCoach, t, lang, mutate, dayPlanByDate, groupSessionView } = useApp();
  const lockedDate = groupSessionView?.lockedDate;
  const readOnlyPlan = Boolean(groupSessionView?.readOnlyPlan);
  const {
    focusActive, session, lastStopEarly, triggerAutoRest,
    startFlexibleTabata, stopEarlyFlexibleTabata, clearFlexibleTabata, launchTabataInFocus,
  } = useFocus();

  const runnerId = useId();
  const runnerSourceKey = `modal:${runnerId}`;
  const hasOpenTools = Object.values(session.toolOpen).some(Boolean);
  const focusCoexist = focusActive && !isCoach && hasOpenTools;
  const timerEnabled = (state.settings.focusMode?.enabledWidgets ?? ['timer', 'counter', 'challenge']).includes('timer');
  const inTrainingFocus = focusActive && !isCoach && timerEnabled;

  const existingExplicit = logId ? state.prepLogs.find((l) => l.id === logId) : undefined;
  const targetDay = lockedDate ?? existingExplicit?.date ?? date ?? todayKey();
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
    const effectiveDay = lockedDate ?? day;
    const record: PrepLog = {
      id,
      date: effectiveDay,
      loggedAt: existingExplicit ? isoAt(effectiveDay, timeOf(existingExplicit.loggedAt)) : nowOn(effectiveDay),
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
      let next = upsertLivePrepLog(s, record, { blockTarget: readOnlyPlan ? undefined : (blockContext ?? quickBlockTarget) });
      next = { ...next, settings: recordPrepMru(next.settings, categoryId, mode) };
      if (selectedPlanId) next = rememberPrepLog(next, categoryId, selectedPlanId);
      return next;
    });
    handleClose();
  };

  const removeFullForm = () => {
    const target = existingExplicit ?? liveQuickLog;
    if (!target) return;
    mutate((s) => deleteLivePrepLog(s, target.id));
    offerRemovalUndo(() => mutate((s) => restorePrepLog(s, target)), { label: t.common.deleted });
    handleClose();
  };

  const { dirty } = useUnsavedGuard({ day, categoryId, selectedPlanId, title, mode, items, durationMinutes, notes });
  const hasSetRunnerItems = !isCoach && mode === 'SETS_REPS' && items.some((it) => (it.sets?.length ?? 0) > 0);

  // ---- GYMNAST QUICK-LOG MODE ----
  if (!fullForm && !existingExplicit && !isCoach) {
    const flexRunningOnActive = Boolean(flexRunningHere && flexActiveStep?.exerciseIndex === safeExIdx);
    const flexCountdownLabel = flexRunningOnActive && flex ? formatCountdownMs(getFlexTabataRemainingMs(flex, now)) : undefined;

    return (
      <PrepLogQuickView
        showPicker={showPicker} setShowPicker={setShowPicker} pickerQuery={pickerQuery} setPickerQuery={setPickerQuery}
        categoryPlans={categoryPlans} catName={catName} categoryIcon={category?.icon ?? 'DUMBBELL'}
        tone={tone} targetDay={targetDay} dockId={dockId} focusCoexist={focusCoexist} onClose={handleClose}
        onPickPlan={pickPlanInQuickMode}
        onCreateNewOneOff={() => {
          setSelectedPlanId(undefined); setTitle(''); setMode('SIMPLE'); setItems([]);
          setDurationMinutes(undefined); setNotes(''); setFullForm(true);
        }}
        onSwitchToFullForm={switchToFullForm} quickTitle={quickTitle} quickMode={quickMode}
        quickDuration={quickDuration} quickItems={quickItems} quickDone={quickDone} quickTabata={quickTabata}
        activeExIdx={safeExIdx} onSelectExercise={setActiveExIdx} selectedSetIdx={selectedSetIdx} onSelectSet={setSelectedSetIdx}
        inTrainingFocus={inTrainingFocus} flexRunningOnActive={flexRunningOnActive} flexCountdownLabel={flexCountdownLabel}
        onLaunchFlexTabata={launchFlexOnActiveExercise} onStopEarlyFlexTabata={stopEarlyFlexibleTabata}
        onLaunchTabataInFocus={() => quickTabata && launchTabataInFocus({
          workSeconds: quickTabata.workSeconds, restSeconds: quickTabata.restSeconds, rounds: quickTabata.rounds, prepSeconds: 10,
        })}
        onVerdict={quickLogVerdict} onPatchSet={patchQuickSet} onClearSet={clearQuickSet}
        onToggleItemDone={toggleQuickItemDone} onCompleteNonSetPlan={completeQuickNonSetPlan}
        moreOptionsOpen={moreOptionsOpen} onToggleMoreOptions={() => setMoreOptionsOpen((v) => !v)}
      />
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
            <button
              type="button"
              className="kh-btn pressable"
              data-variant="danger"
              onClick={removeFullForm}
              aria-label={t.common.delete}
              title={t.common.delete}
            >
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
            {lockedDate ? (
              <div className="kh-input flex items-center text-sm font-bold text-muted">
                {formatDay(lockedDate, lang, 'short')}
              </div>
            ) : (
              <DatePickerField value={day} onChange={setDay} label={t.common.date} />
            )}
          </Field>
          <Field label={`${t.prep.durationMinutes} (${t.common.optional})`}>
            <KeypadNumField
              label={t.prep.durationMinutes}
              value={durationMinutes}
              onChange={setDurationMinutes}
              placeholder={String(computePrepDurationMinutes({ mode, items, tabata: existingExplicit?.tabata ?? quickTabata, circuit: existingExplicit?.circuit ?? quickCircuit }) || '—')}
              min={0}
              max={600}
              tone={fullTone}
            />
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
                    <KeypadNumField
                      label={t.prep.repsShort}
                      value={item.reps}
                      onChange={(v) => patchItem(item.id, { reps: v })}
                      placeholder={t.prep.repsShort}
                      min={0}
                      max={9999}
                      tone={fullTone}
                      className="!w-16"
                    />
                    <KeypadNumField
                      label={t.prep.secShort}
                      value={item.durationSeconds}
                      onChange={(v) => patchItem(item.id, { durationSeconds: v })}
                      placeholder={t.prep.secShort}
                      min={0}
                      max={9999}
                      tone={fullTone}
                      className="!w-16"
                    />
                    <button
                      type="button"
                      className="kh-mini-btn pressable"
                      onClick={() => removeItem(item.id)}
                      aria-label={t.common.remove}
                      title={t.common.remove}
                    >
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
