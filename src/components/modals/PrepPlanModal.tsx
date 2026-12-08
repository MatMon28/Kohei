import { Copy, GripVertical, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  clonePrepItemParameters,
  createDefaultPrepItem,
  recordPrepExerciseDefaults,
  recordPrepMru,
  removeById,
  restorePrepPlan,
  upsert,
  upsertLivePrepLog,
} from '../../context/actions';
import type { ModalSpec } from '../../context/AppContext';
import type { PrepExerciseItem, PrepPlan, PrepPlanMode, PrepSet } from '../../types';
import { uid } from '../../utils/ids';
import { buildPrepPlanRecord, buildTodayPrepLog } from '../prep/prepPlanModalHelpers';
import { PrepPlanTimingFields } from '../prep/PrepPlanTimingFields';
import {
  arePrepSetsUniform, buildUniformPrepSets, computePrepDurationMinutes, stripPrepSetExecution,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { ChipMulti, Field } from '../common/Controls';
import { Modal } from '../common/Modal';
import { PrepCategoryPicker, PrepModePicker } from '../prep/PrepCompactPickers';
import { KeypadNumField, MultiStepKeypadModal, type NumericKeypadStep } from './NumericKeypadModal';

type TrainingContext = Extract<ModalSpec, { type: 'prepPlan' }>['trainingContext'];

export function PrepPlanModal({
  planId, categoryId: initialCategoryId, duplicateFromId, dockId, trainingContext, onClose,
}: {
  planId?: string; categoryId?: string; duplicateFromId?: string; dockId?: string; trainingContext?: TrainingContext; onClose: () => void;
}) {
  const { state, isCoach, t, mutate, confirm } = useApp();
  const existing = planId ? state.prepPlans.find((p) => p.id === planId) : undefined;
  const source = existing ?? (duplicateFromId ? state.prepPlans.find((p) => p.id === duplicateFromId) : undefined);
  const entryInit = trainingContext?.initialEntry;

  const [name, setName] = useState(
    entryInit ? entryInit.title : existing ? existing.name : source ? `${source.name} (${t.common.copySuffix})` : '',
  );
  const [categoryId, setCategoryId] = useState(source?.categoryId ?? initialCategoryId ?? state.prepCategories[0]?.id ?? 'conditioning');
  const [mode, setMode] = useState<PrepPlanMode>(entryInit?.mode ?? source?.mode ?? 'SIMPLE');
  const [groupIds, setGroupIds] = useState<string[]>(source?.groupIds ?? []);
  const [items, setItems] = useState<Array<PrepExerciseItem & { done?: boolean }>>(() => {
    const initialMode = entryInit?.mode ?? source?.mode ?? 'SIMPLE';
    if (entryInit) {
      return entryInit.items.length
        ? entryInit.items.map((item) => ({ ...item, sets: item.sets?.map((s) => ({ ...s })) }))
        : [createDefaultPrepItem(initialMode, state.settings.lastPrepExerciseDefaults, uid())];
    }
    return source?.items.length
      ? source.items.map((item) => ({ ...item, id: uid(), sets: item.sets?.map((s) => ({ ...s })) }))
      : [createDefaultPrepItem(initialMode, state.settings.lastPrepExerciseDefaults, uid())];
  });
  const [tabataWork, setTabataWork] = useState<number>(entryInit?.tabata?.workSeconds ?? source?.tabata?.workSeconds ?? 40);
  const [tabataRest, setTabataRest] = useState<number>(entryInit?.tabata?.restSeconds ?? source?.tabata?.restSeconds ?? 20);
  const [multiKeypad, setMultiKeypad] = useState<{
    title: string;
    steps: NumericKeypadStep[];
    initialStepKey: string;
    onSave: (values: Record<string, number | undefined>) => void;
  } | null>(null);
  const [tabataRounds, setTabataRounds] = useState<number>(entryInit?.tabata?.rounds ?? source?.tabata?.rounds ?? 4);
  const [tabataBetween, setTabataBetween] = useState<number | undefined>(entryInit?.tabata?.restBetweenRoundsSeconds ?? source?.tabata?.restBetweenRoundsSeconds);
  const [circuitRounds, setCircuitRounds] = useState<number>(entryInit?.circuit?.rounds ?? source?.circuit?.rounds ?? 3);
  const [circuitBetween, setCircuitBetween] = useState<number | undefined>(entryInit?.circuit?.restBetweenRoundsSeconds ?? source?.circuit?.restBetweenRoundsSeconds);
  const [durationMinutes, setDurationMinutes] = useState<number | undefined>(entryInit?.durationMinutes ?? source?.durationMinutes);
  const [notes, setNotes] = useState(entryInit?.notes ?? source?.notes ?? '');

  // Track which simple/circuit rows have optional reps/time inputs expanded
  const [showRepsMap, setShowRepsMap] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const item of items) if (item.reps !== undefined) map[item.id] = true;
    return map;
  });
  const [showTimeMap, setShowTimeMap] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const item of items) if (item.durationSeconds !== undefined) map[item.id] = true;
    return map;
  });
  const [customSetsMap, setCustomSetsMap] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const item of items) {
      if (item.sets && !arePrepSetsUniform(item.sets)) map[item.id] = true;
    }
    return map;
  });

  const activeCategory = state.prepCategories.find((c) => c.id === categoryId) ?? state.prepCategories[0];
  const tone = activeCategory?.tone ?? 'COND';

  const reorderItem = useCallback((from: number, to: number) => {
    setItems((prev) => {
      if (from < 0 || to < 0 || from >= prev.length || to >= prev.length || from === to) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  }, []);

  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(items.length, reorderItem);

  const patchItem = (id: string, patch: Partial<PrepExerciseItem>) =>
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const removeItem = (id: string) =>
    setItems((list) => (list.length > 1 ? list.filter((item) => item.id !== id) : [createDefaultPrepItem(mode, state.settings.lastPrepExerciseDefaults, uid())]));

  const addItem = () => {
    const prev = items[items.length - 1];
    if (!prev) {
      setItems([createDefaultPrepItem(mode, state.settings.lastPrepExerciseDefaults, uid())]);
      return;
    }
    const nextId = uid();
    const cloned = clonePrepItemParameters(mode, prev, nextId);
    setItems((list) => [...list, cloned]);
    if (mode === 'SIMPLE') {
      if (showRepsMap[prev.id] || prev.reps !== undefined) {
        setShowRepsMap((m) => ({ ...m, [nextId]: true }));
      }
      if (showTimeMap[prev.id] || prev.durationSeconds !== undefined) {
        setShowTimeMap((m) => ({ ...m, [nextId]: true }));
      }
    }
    if (mode === 'SETS_REPS' && (customSetsMap[prev.id] || (prev.sets && !arePrepSetsUniform(prev.sets)))) {
      setCustomSetsMap((m) => ({ ...m, [nextId]: true }));
    }
  };

  const patchSet = (itemId: string, setIdx: number, patch: Partial<PrepSet>) => {
    setItems((list) => list.map((item) => {
      if (item.id !== itemId) return item;
      const sets = [...(item.sets ?? [])];
      sets[setIdx] = { ...sets[setIdx], ...patch };
      return { ...item, sets };
    }));
  };

  const addSetToItem = (itemId: string) => {
    setItems((list) => list.map((item) => {
      if (item.id !== itemId) return item;
      return { ...item, sets: [...(item.sets ?? []), {}] };
    }));
  };

  const duplicateLastSet = (itemId: string) => {
    setItems((list) => list.map((item) => {
      if (item.id !== itemId) return item;
      const sets = item.sets ?? [];
      const last = sets[sets.length - 1] ?? {};
      return { ...item, sets: [...sets, { ...last }] };
    }));
  };

  const removeSetFromItem = (itemId: string, setIdx: number) => {
    setItems((list) => list.map((item) => {
      if (item.id !== itemId) return item;
      const sets = (item.sets ?? []).filter((_, i) => i !== setIdx);
      return { ...item, sets: sets.length ? sets : [{}] };
    }));
  };

  const switchMode = (nextMode: PrepPlanMode) => {
    setMode(nextMode);
    if (nextMode === 'SETS_REPS') {
      const defaultSets = createDefaultPrepItem('SETS_REPS', state.settings.lastPrepExerciseDefaults, uid()).sets ?? [{}];
      setItems((list) => list.map((item) => (item.sets?.length ? item : { ...item, sets: defaultSets.map((s) => ({ ...s })) })));
    }
  };

  const applyUniformSets = (itemId: string, count: number, template: PrepSet) => {
    patchItem(itemId, { sets: buildUniformPrepSets(count, template) });
  };

  const cleanItems = useMemo(
    () => items
      .map((item) => ({
        ...item,
        name: item.name.trim(),
        restAfterExerciseSeconds: mode === 'SETS_REPS' && item.restAfterExerciseSeconds && item.restAfterExerciseSeconds > 0
          ? item.restAfterExerciseSeconds
          : undefined,
        sets: mode === 'SETS_REPS'
          ? (item.sets?.length ? item.sets : [{}]).map(stripPrepSetExecution)
          : undefined,
      }))
      .filter((item) => item.name.length > 0),
    [items, mode],
  );

  const autoMinutes = useMemo(
    () => computePrepDurationMinutes({
      mode,
      items: cleanItems,
      tabata: mode === 'TABATA' ? { workSeconds: tabataWork, restSeconds: tabataRest, rounds: tabataRounds, restBetweenRoundsSeconds: tabataBetween } : undefined,
      circuit: mode === 'CIRCUIT' ? { rounds: circuitRounds, restBetweenRoundsSeconds: circuitBetween } : undefined,
      durationMinutes,
    }),
    [mode, cleanItems, tabataWork, tabataRest, tabataRounds, tabataBetween, circuitRounds, circuitBetween, durationMinutes],
  );

  const buildPlanRecord = (trimmed: string, id: string): PrepPlan => buildPrepPlanRecord({
    id, categoryId, name: trimmed, mode, cleanItems, tabataWork, tabataRest, tabataRounds, tabataBetween,
    circuitRounds, circuitBetween, durationMinutes, autoMinutes, notes, groupIds,
    isArchived: existing?.isArchived ?? false,
  });

  const buildTodayLog = (trimmed: string, overridePlanId?: string) => {
    const existingLog = trainingContext?.logId
      ? state.prepLogs.find((l) => l.id === trainingContext.logId)
      : undefined;
    return buildTodayPrepLog({
      logId: trainingContext?.logId,
      date: trainingContext!.date,
      existingLoggedAt: existingLog?.loggedAt,
      categoryId,
      planId: overridePlanId ?? planId,
      name: trimmed,
      mode,
      items,
      tabataWork,
      tabataRest,
      tabataRounds,
      tabataBetween,
      circuitRounds,
      circuitBetween,
      durationMinutes,
      autoMinutes,
      notes,
    });
  };

  const saveForToday = () => {
    const trimmed = name.trim();
    if (!trimmed || !trainingContext) return;
    const record = buildTodayLog(trimmed);
    mutate((s) => ({
      ...upsertLivePrepLog(s, record, { blockTarget: trainingContext.blockTarget }),
      settings: recordPrepExerciseDefaults(recordPrepMru(s.settings, categoryId, mode), mode, cleanItems),
    }));
    onClose();
  };

  const saveTodayAndUpdatePlan = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const nextPlanId = existing?.id ?? planId ?? uid();
    const plan = buildPlanRecord(trimmed, nextPlanId);
    if (!trainingContext) {
      mutate((s) => ({
        ...s,
        prepPlans: upsert(s.prepPlans, plan),
        settings: recordPrepExerciseDefaults(recordPrepMru(s.settings, categoryId, mode), mode, cleanItems),
      }));
      onClose();
      return;
    }
    const record = buildTodayLog(trimmed, plan.id);
    mutate((s) => {
      const withPlan = {
        ...s,
        prepPlans: upsert(s.prepPlans, plan),
        settings: recordPrepExerciseDefaults(recordPrepMru(s.settings, categoryId, mode), mode, cleanItems),
      };
      return upsertLivePrepLog(withPlan, record, { blockTarget: trainingContext.blockTarget });
    });
    onClose();
  };

  const save = trainingContext ? saveForToday : saveTodayAndUpdatePlan;

  const remove = async () => {
    if (!existing) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: existing.name, danger: true }))) return;
    mutate((s) => ({ ...s, prepPlans: removeById(s.prepPlans, existing.id) }));
    offerRemovalUndo(() => mutate((s) => restorePrepPlan(s, existing)), { label: t.common.deleted });
    onClose();
  };

  const { dirty } = useUnsavedGuard({
    name, categoryId, mode, groupIds, items, tabataWork, tabataRest, tabataRounds, tabataBetween,
    circuitRounds, circuitBetween, durationMinutes, notes,
  });

  return (
    <Modal
      title={trainingContext ? t.prep.editPlan : existing ? t.prep.editPlan : t.prep.newPlan}
      onClose={onClose}
      tone={tone}
      wide
      dockId={dockId}
      unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
      footer={trainingContext ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="kh-btn pressable flex-1"
            disabled={!name.trim()}
            onClick={saveForToday}
            title={name.trim() ? undefined : t.prep.needName}
          >
            {t.prep.saveTodayOnly}
          </button>
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone={tone}
            disabled={!name.trim()}
            onClick={saveTodayAndUpdatePlan}
            title={name.trim() ? undefined : t.prep.needName}
          >
            {t.prep.updateSavedPlan}
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          {existing && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={remove} aria-label={t.common.delete}>
              <Trash2 size={17} />
            </button>
          )}
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone={tone}
            data-size="lg"
            disabled={!name.trim()}
            onClick={save}
            title={name.trim() ? undefined : t.prep.needName}
          >
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <Field label={mode === 'DURATION_FOCUS' ? t.prep.focusName : t.prep.planName}>
          <input
            type="text"
            className="kh-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={mode === 'DURATION_FOCUS' ? t.prep.focusPlaceholder : t.prep.planNamePlaceholder}
            autoFocus={!existing}
          />
        </Field>

        <Field label={t.prep.category}>
          <PrepCategoryPicker value={categoryId} onChange={setCategoryId} />
        </Field>

        <Field label={t.prep.mode}>
          <PrepModePicker value={mode} tone={tone} onChange={switchMode} />
        </Field>

        {isCoach && state.coachGroups.length > 0 && (
          <Field label={t.coach.nav.groups}>
            <ChipMulti
              values={groupIds}
              onChange={setGroupIds}
              label={t.coach.nav.groups}
              options={state.coachGroups.map((g) => ({ value: g.id, label: g.name, tone: g.tone }))}
            />
          </Field>
        )}

        <PrepPlanTimingFields
          mode={mode}
          tone={tone}
          tabataWork={tabataWork}
          tabataRest={tabataRest}
          tabataRounds={tabataRounds}
          tabataBetween={tabataBetween}
          circuitRounds={circuitRounds}
          circuitBetween={circuitBetween}
          autoMinutes={autoMinutes}
          onTabataChange={(patch) => {
            if (patch.work !== undefined) setTabataWork(patch.work);
            if (patch.rest !== undefined) setTabataRest(patch.rest);
            if (patch.rounds !== undefined) setTabataRounds(patch.rounds);
            if ('between' in patch) setTabataBetween(patch.between);
          }}
          onCircuitChange={(patch) => {
            if (patch.rounds !== undefined) setCircuitRounds(patch.rounds);
            if ('between' in patch) setCircuitBetween(patch.between);
          }}
          onOpenMultiKeypad={setMultiKeypad}
        />

        {mode === 'DURATION_FOCUS' ? (
          <Field label={t.prep.durationMinutes}>
            <KeypadNumField
              label={t.prep.durationMinutes}
              value={durationMinutes}
              onChange={setDurationMinutes}
              placeholder="20"
              min={1}
              max={600}
              suffix={t.common.min}
              tone={tone}
            />
          </Field>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="kh-label mb-0">{t.prep.exercises}</span>
              {(mode === 'TIMED' || mode === 'CIRCUIT' || mode === 'SETS_REPS') && autoMinutes > 0 && (
                <span className="text-xs font-extrabold text-muted tabular-nums">{fmt(t.prep.autoDuration, { n: autoMinutes })}</span>
              )}
            </div>

            <div className="space-y-2">
              {items.map((item, idx) => {
                const isDragging = dragIndex === idx;
                const showReps = mode === 'CIRCUIT' || showRepsMap[item.id];
                const showTime = mode === 'TIMED' || mode === 'CIRCUIT' || showTimeMap[item.id];
                const sets = item.sets?.length ? item.sets : [{}];
                const firstSet = sets[0] ?? {};
                const isCustomSets = Boolean(customSetsMap[item.id]);

                return (
                  <div
                    key={item.id}
                    ref={registerRow(idx)}
                    {...getRowDragProps(idx)}
                    className={`kh-inner space-y-2 p-2.5 transition-shadow ${isDragging ? 'shadow-lg ring-2 ring-tone-border' : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        {...getHandleProps(idx)}
                        className="flex h-8 w-6 flex-none cursor-grab items-center justify-center text-muted active:cursor-grabbing"
                        aria-label={t.common.dragToReorder}
                      >
                        <GripVertical size={16} />
                      </button>
                      <input
                        type="text"
                        className="kh-input flex-1"
                        value={item.name}
                        onChange={(e) => patchItem(item.id, { name: e.target.value })}
                        placeholder={t.prep.exercisePlaceholder}
                      />
                      <button
                        type="button"
                        className="kh-icon-btn pressable flex-none"
                        onClick={() => removeItem(item.id)}
                        aria-label={t.common.remove}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    {mode === 'SIMPLE' && (() => {
                      const openSimpleKeypad = (initialStepKey: string) => setMultiKeypad({
                        title: item.name || t.prep.exercises,
                        initialStepKey,
                        steps: [
                          { key: 'reps', label: t.prep.reps, value: item.reps, placeholder: '10', min: 0, max: 9999 },
                          { key: 'durationSeconds', label: t.prep.hold, value: item.durationSeconds, suffix: t.prep.secShort, placeholder: '30', min: 0, max: 9999 },
                        ],
                        onSave: (vals) => patchItem(item.id, { reps: vals.reps, durationSeconds: vals.durationSeconds }),
                      });
                      const bothVisible = Boolean(showReps && showTime);
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 pl-8">
                          {!showReps ? (
                            <button
                              type="button"
                              className="kh-chip pressable !h-7 !px-2.5 !text-xs"
                              onClick={() => setShowRepsMap((m) => ({ ...m, [item.id]: true }))}
                            >
                              {t.prep.addNumber}
                            </button>
                          ) : (
                            <div className="flex items-center gap-1">
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.reps}`}
                                value={item.reps}
                                onChange={(v) => patchItem(item.id, { reps: v })}
                                onOpen={bothVisible ? () => openSimpleKeypad('reps') : undefined}
                                placeholder="10"
                                size="sm"
                                tone={tone}
                                className="!w-20"
                              />
                              <span className="text-xs font-bold text-muted">{t.prep.repsShort}</span>
                            </div>
                          )}
                          {!showTime ? (
                            <button
                              type="button"
                              className="kh-chip pressable !h-7 !px-2.5 !text-xs"
                              onClick={() => setShowTimeMap((m) => ({ ...m, [item.id]: true }))}
                            >
                              {t.prep.addTime}
                            </button>
                          ) : (
                            <div className="flex items-center gap-1">
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.hold}`}
                                value={item.durationSeconds}
                                onChange={(v) => patchItem(item.id, { durationSeconds: v })}
                                onOpen={bothVisible ? () => openSimpleKeypad('durationSeconds') : undefined}
                                placeholder="30"
                                size="sm"
                                tone={tone}
                                className="!w-20"
                              />
                              <span className="text-xs font-bold text-muted">{t.prep.secShort}</span>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {(mode === 'TIMED' || mode === 'CIRCUIT') && (() => {
                      const openTimedCircuitKeypad = (initialStepKey: string) => setMultiKeypad({
                        title: item.name || t.prep.exercises,
                        initialStepKey,
                        steps: [
                          ...(mode === 'CIRCUIT'
                            ? [{ key: 'reps', label: t.prep.reps, value: item.reps, placeholder: '—', min: 0, max: 9999 }]
                            : []),
                          ...(showTime
                            ? [{ key: 'durationSeconds', label: t.prep.hold, value: item.durationSeconds, suffix: t.prep.secShort, placeholder: mode === 'CIRCUIT' ? '—' : '30', min: 0, max: 9999 }]
                            : []),
                          { key: 'restSeconds', label: t.prep.rest, value: item.restSeconds, suffix: t.prep.secShort, placeholder: '0', min: 0, max: 9999 },
                        ],
                        onSave: (vals) => patchItem(item.id, {
                          ...(mode === 'CIRCUIT' ? { reps: vals.reps } : {}),
                          ...(showTime ? { durationSeconds: vals.durationSeconds } : {}),
                          restSeconds: vals.restSeconds,
                        }),
                      });
                      return (
                        <div className="grid grid-cols-2 gap-2 pl-8 sm:grid-cols-3">
                          {mode === 'CIRCUIT' && (
                            <div className="block">
                              <span className="kh-label">{t.prep.reps}</span>
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.reps}`}
                                value={item.reps}
                                onChange={(v) => patchItem(item.id, { reps: v })}
                                onOpen={() => openTimedCircuitKeypad('reps')}
                                placeholder="—"
                                tone={tone}
                              />
                            </div>
                          )}
                          {showTime && (
                            <div className="block">
                              <span className="kh-label">{t.prep.secShort}</span>
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.hold}`}
                                value={item.durationSeconds}
                                onChange={(v) => patchItem(item.id, { durationSeconds: v })}
                                onOpen={() => openTimedCircuitKeypad('durationSeconds')}
                                placeholder={mode === 'CIRCUIT' ? '—' : '30'}
                                suffix={t.prep.secShort}
                                tone={tone}
                              />
                            </div>
                          )}
                          <div className="block">
                            <span className="kh-label">{t.prep.rest}</span>
                            <KeypadNumField
                              label={`${item.name || t.prep.exercises} · ${t.prep.rest}`}
                              value={item.restSeconds}
                              onChange={(v) => patchItem(item.id, { restSeconds: v })}
                              onOpen={() => openTimedCircuitKeypad('restSeconds')}
                              placeholder="0"
                              suffix={t.prep.secShort}
                              tone={tone}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {mode === 'SETS_REPS' && (() => {
                      const openUniformKeypad = (initialStepKey: string) => setMultiKeypad({
                        title: item.name || t.prep.exercises,
                        initialStepKey,
                        steps: [
                          { key: 'setsCount', label: t.prep.setsCount, value: sets.length, min: 1, max: 50, allowEmpty: false },
                          { key: 'reps', label: t.prep.reps, value: firstSet.reps, placeholder: '—', min: 0, max: 9999 },
                          { key: 'holdSeconds', label: t.prep.hold, value: firstSet.holdSeconds, suffix: t.prep.secShort, placeholder: '—', min: 0, max: 9999 },
                          { key: 'weightKg', label: t.prep.weight, value: firstSet.weightKg, allowSign: true, allowDecimal: true, placeholder: '0', max: 500 },
                          { key: 'restSeconds', label: t.prep.rest, value: firstSet.restSeconds, suffix: t.prep.secShort, placeholder: '—', min: 0, max: 9999 },
                          { key: 'restAfterExerciseSeconds', label: t.prep.restAfterExercise, value: item.restAfterExerciseSeconds, suffix: t.prep.secShort, placeholder: '—', min: 0, max: 9999 },
                        ],
                        onSave: (vals) => {
                          applyUniformSets(item.id, vals.setsCount ?? 1, {
                            ...firstSet,
                            reps: vals.reps,
                            holdSeconds: vals.holdSeconds,
                            weightKg: vals.weightKg,
                            restSeconds: vals.restSeconds,
                          });
                          patchItem(item.id, { restAfterExerciseSeconds: vals.restAfterExerciseSeconds });
                        },
                      });
                      const openCustomSetKeypad = (setIdx: number, set: PrepSet, initialStepKey: string) => setMultiKeypad({
                        title: `${item.name || t.prep.exercises} · #${setIdx + 1}`,
                        initialStepKey,
                        steps: [
                          { key: 'reps', label: t.prep.reps, value: set.reps, placeholder: '—', min: 0, max: 9999 },
                          { key: 'holdSeconds', label: t.prep.hold, value: set.holdSeconds, suffix: t.prep.secShort, placeholder: '—', min: 0, max: 9999 },
                          { key: 'weightKg', label: t.prep.weight, value: set.weightKg, allowSign: true, allowDecimal: true, placeholder: '0', max: 500 },
                          { key: 'restSeconds', label: t.prep.rest, value: set.restSeconds, suffix: t.prep.secShort, placeholder: '—', min: 0, max: 9999 },
                        ],
                        onSave: (vals) => patchSet(item.id, setIdx, {
                          reps: vals.reps,
                          holdSeconds: vals.holdSeconds,
                          weightKg: vals.weightKg,
                          restSeconds: vals.restSeconds,
                        }),
                      });
                      return (
                        <div className="space-y-2 pl-8">
                          {!isCustomSets ? (
                            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                              <div className="min-w-0">
                                <span className="kh-label truncate whitespace-nowrap">{t.prep.setsCount}</span>
                                <KeypadNumField
                                  label={`${item.name || t.prep.exercises} · ${t.prep.setsCount}`}
                                  value={sets.length}
                                  onChange={(v) => applyUniformSets(item.id, v ?? 1, firstSet)}
                                  onOpen={() => openUniformKeypad('setsCount')}
                                  min={1}
                                  max={50}
                                  allowEmpty={false}
                                  size="sm"
                                  tone={tone}
                                />
                              </div>
                              <div className="min-w-0">
                                <span className="kh-label truncate whitespace-nowrap">{t.prep.reps}</span>
                                <KeypadNumField
                                  label={`${item.name || t.prep.exercises} · ${t.prep.reps}`}
                                  value={firstSet.reps}
                                  onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, reps: v })}
                                  onOpen={() => openUniformKeypad('reps')}
                                  placeholder="—"
                                  size="sm"
                                  tone={tone}
                                />
                              </div>
                              <div className="min-w-0">
                                <span className="kh-label truncate whitespace-nowrap">{t.prep.hold}</span>
                                <KeypadNumField
                                  label={`${item.name || t.prep.exercises} · ${t.prep.hold}`}
                                  value={firstSet.holdSeconds}
                                  onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, holdSeconds: v })}
                                  onOpen={() => openUniformKeypad('holdSeconds')}
                                  placeholder="—"
                                  suffix={t.prep.secShort}
                                  size="sm"
                                  tone={tone}
                                />
                              </div>
                              <div className="min-w-0">
                                <span className="kh-label truncate whitespace-nowrap">{t.prep.weight}</span>
                                <KeypadNumField
                                  label={`${item.name || t.prep.exercises} · ${t.prep.weight}`}
                                  value={firstSet.weightKg}
                                  onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, weightKg: v })}
                                  onOpen={() => openUniformKeypad('weightKg')}
                                  signed
                                  allowDecimal
                                  placeholder="0"
                                  max={500}
                                  size="sm"
                                  tone={tone}
                                />
                              </div>
                              <div className="min-w-0">
                                <span className="kh-label truncate whitespace-nowrap">{t.prep.rest}</span>
                                <KeypadNumField
                                  label={`${item.name || t.prep.exercises} · ${t.prep.rest}`}
                                  value={firstSet.restSeconds}
                                  onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, restSeconds: v })}
                                  onOpen={() => openUniformKeypad('restSeconds')}
                                  placeholder="—"
                                  suffix={t.prep.secShort}
                                  size="sm"
                                  tone={tone}
                                />
                              </div>
                              <div className="min-w-0">
                                <span className="kh-label truncate whitespace-nowrap">{t.prep.restAfterExercise}</span>
                                <KeypadNumField
                                  label={`${item.name || t.prep.exercises} · ${t.prep.restAfterExercise}`}
                                  value={item.restAfterExerciseSeconds}
                                  onChange={(v) => patchItem(item.id, { restAfterExerciseSeconds: v })}
                                  onOpen={() => openUniformKeypad('restAfterExerciseSeconds')}
                                  placeholder="—"
                                  suffix={t.prep.secShort}
                                  size="sm"
                                  tone={tone}
                                />
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              {sets.map((set, setIdx) => (
                                <div key={setIdx} className="grid grid-cols-[auto_1fr_1fr_1fr_1fr_auto] items-end gap-1.5">
                                  <span className="pb-2 text-[0.6875rem] font-extrabold text-muted tabular-nums">#{setIdx + 1}</span>
                                  <div>
                                    {setIdx === 0 && <span className="kh-label">{t.prep.reps}</span>}
                                    <KeypadNumField
                                      label={`#${setIdx + 1} · ${t.prep.reps}`}
                                      value={set.reps}
                                      onChange={(v) => patchSet(item.id, setIdx, { reps: v })}
                                      onOpen={() => openCustomSetKeypad(setIdx, set, 'reps')}
                                      placeholder="—"
                                      size="sm"
                                      tone={tone}
                                    />
                                  </div>
                                  <div>
                                    {setIdx === 0 && <span className="kh-label">{t.prep.hold}</span>}
                                    <KeypadNumField
                                      label={`#${setIdx + 1} · ${t.prep.hold}`}
                                      value={set.holdSeconds}
                                      onChange={(v) => patchSet(item.id, setIdx, { holdSeconds: v })}
                                      onOpen={() => openCustomSetKeypad(setIdx, set, 'holdSeconds')}
                                      placeholder="—"
                                      size="sm"
                                      tone={tone}
                                    />
                                  </div>
                                  <div>
                                    {setIdx === 0 && <span className="kh-label">{t.prep.weight}</span>}
                                    <KeypadNumField
                                      label={`#${setIdx + 1} · ${t.prep.weight}`}
                                      value={set.weightKg}
                                      onChange={(v) => patchSet(item.id, setIdx, { weightKg: v })}
                                      onOpen={() => openCustomSetKeypad(setIdx, set, 'weightKg')}
                                      signed
                                      allowDecimal
                                      placeholder="0"
                                      max={500}
                                      size="sm"
                                      tone={tone}
                                    />
                                  </div>
                                  <div>
                                    {setIdx === 0 && <span className="kh-label">{t.prep.rest}</span>}
                                    <KeypadNumField
                                      label={`#${setIdx + 1} · ${t.prep.rest}`}
                                      value={set.restSeconds}
                                      onChange={(v) => patchSet(item.id, setIdx, { restSeconds: v })}
                                      onOpen={() => openCustomSetKeypad(setIdx, set, 'restSeconds')}
                                      placeholder="—"
                                      size="sm"
                                      tone={tone}
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    className="kh-icon-btn pressable mb-0.5"
                                    onClick={() => removeSetFromItem(item.id, setIdx)}
                                    aria-label={t.prep.removeSet}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              ))}
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <button type="button" className="kh-btn pressable !h-8 !px-2.5 !text-xs" onClick={() => addSetToItem(item.id)}>
                                  <Plus size={13} /> {t.prep.addSet}
                                </button>
                                <button type="button" className="kh-btn pressable !h-8 !px-2.5 !text-xs" onClick={() => duplicateLastSet(item.id)}>
                                  <Copy size={13} /> {t.prep.duplicateSet}
                                </button>
                                <div className="ml-auto flex items-center gap-1.5">
                                  <span className="text-[0.6875rem] font-extrabold text-muted">{t.prep.restAfterExercise}</span>
                                  <KeypadNumField
                                    label={`${item.name || t.prep.exercises} · ${t.prep.restAfterExercise}`}
                                    value={item.restAfterExerciseSeconds}
                                    onChange={(v) => patchItem(item.id, { restAfterExerciseSeconds: v })}
                                    placeholder="—"
                                    suffix={t.prep.secShort}
                                    size="sm"
                                    tone={tone}
                                    className="!w-20"
                                  />
                                </div>
                              </div>
                            </div>
                          )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            className="kh-chip pressable !h-7 !px-2.5 !text-xs"
                            data-tone={tone}
                            aria-pressed={isCustomSets}
                            onClick={() => {
                              if (isCustomSets) {
                                applyUniformSets(item.id, sets.length, firstSet);
                                setCustomSetsMap((m) => ({ ...m, [item.id]: false }));
                              } else {
                                setCustomSetsMap((m) => ({ ...m, [item.id]: true }));
                              }
                            }}
                          >
                            <SlidersHorizontal size={12} />
                            {isCustomSets ? t.prep.useUniformSets : t.prep.customizeSets}
                          </button>
                        </div>
                      </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>

            <button type="button" className="kh-btn pressable w-full" onClick={addItem}>
              <Plus size={16} /> {t.prep.addExercise}
            </button>
          </div>
        )}

        {mode !== 'DURATION_FOCUS' && (
          <Field label={`${t.prep.durationMinutes} (${t.common.optional})`}>
            <KeypadNumField
              label={t.prep.durationMinutes}
              value={durationMinutes}
              onChange={setDurationMinutes}
              placeholder={autoMinutes > 0 ? String(autoMinutes) : '—'}
              min={1}
              max={600}
              suffix={t.common.min}
              tone={tone}
            />
          </Field>
        )}

        <Field label={`${t.common.notes} (${t.common.optional})`}>
          <textarea
            className="kh-input min-h-[4rem]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </div>
      {multiKeypad && (
        <MultiStepKeypadModal
          title={multiKeypad.title}
          tone={tone}
          steps={multiKeypad.steps}
          initialStepKey={multiKeypad.initialStepKey}
          onSave={multiKeypad.onSave}
          onClose={() => setMultiKeypad(null)}
        />
      )}
    </Modal>
  );
}
