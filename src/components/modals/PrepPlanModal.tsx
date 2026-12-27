import { GripVertical, Plus, Trash2 } from 'lucide-react';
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
import { isGroupArchived } from '../../utils/coachGroups';
import { uid } from '../../utils/ids';
import { buildPrepPlanRecord, buildTodayPrepLog } from '../prep/prepPlanModalHelpers';
import { PrepPlanTimingFields, type MultiKeypadConfig } from '../prep/PrepPlanTimingFields';
import { PrepExerciseModeFields } from '../prep/PrepExerciseModeFields';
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
import { KeypadNumField, MultiStepKeypadModal } from './NumericKeypadModal';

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
  const [multiKeypad, setMultiKeypad] = useState<MultiKeypadConfig | null>(null);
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
  const selectableGroups = useMemo(
    () => state.coachGroups.filter((g) => !g.isTemporary && (!isGroupArchived(g) || groupIds.includes(g.id))),
    [state.coachGroups, groupIds],
  );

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
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={remove} title={t.common.delete} aria-label={t.common.delete}>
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

        {isCoach && selectableGroups.length > 0 && (
          <Field label={t.coach.nav.groups}>
            <ChipMulti
              values={groupIds}
              onChange={setGroupIds}
              label={t.coach.nav.groups}
              options={selectableGroups.map((g) => ({ value: g.id, label: g.name, tone: g.tone }))}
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
                        title={t.common.dragToReorder}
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
                        className="kh-mini-btn pressable flex-none"
                        onClick={() => removeItem(item.id)}
                        title={t.common.remove}
                        aria-label={t.common.remove}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <PrepExerciseModeFields
                      item={item}
                      mode={mode}
                      tone={tone}
                      showReps={showReps}
                      showTime={showTime}
                      isCustomSets={isCustomSets}
                      indent
                      onShowReps={() => setShowRepsMap((m) => ({ ...m, [item.id]: true }))}
                      onShowTime={() => setShowTimeMap((m) => ({ ...m, [item.id]: true }))}
                      onToggleCustomSets={(nextCustom) => {
                        if (!nextCustom) {
                          const sets = item.sets?.length ? item.sets : [{}];
                          applyUniformSets(item.id, sets.length, sets[0] ?? {});
                        }
                        setCustomSetsMap((m) => ({ ...m, [item.id]: nextCustom }));
                      }}
                      onPatchItem={(patch) => patchItem(item.id, patch)}
                      onApplyUniformSets={(count, template) => applyUniformSets(item.id, count, template)}
                      onPatchSet={(setIdx, patch) => patchSet(item.id, setIdx, patch)}
                      onAddSet={() => addSetToItem(item.id)}
                      onDuplicateLastSet={() => duplicateLastSet(item.id)}
                      onRemoveSet={(setIdx) => removeSetFromItem(item.id, setIdx)}
                      onOpenMultiKeypad={setMultiKeypad}
                    />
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
