import { Copy, GripVertical, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { recordPrepMru, removeById, restorePrepPlan, upsert } from '../../context/actions';
import type { PrepExerciseItem, PrepPlan, PrepPlanMode, PrepSet } from '../../types';
import { uid } from '../../utils/ids';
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
import { KeypadNumField } from './NumericKeypadModal';

const blankItem = (mode: PrepPlanMode): PrepExerciseItem => ({
  id: uid(),
  name: '',
  ...(mode === 'SETS_REPS' ? { sets: buildUniformPrepSets(3, {}) } : {}),
  ...(mode === 'TIMED' ? { durationSeconds: 30 } : {}),
});

export function PrepPlanModal({
  planId, categoryId: initialCategoryId, duplicateFromId, dockId, onClose,
}: {
  planId?: string; categoryId?: string; duplicateFromId?: string; dockId?: string; onClose: () => void;
}) {
  const { state, isCoach, t, mutate, confirm } = useApp();
  const existing = planId ? state.prepPlans.find((p) => p.id === planId) : undefined;
  const source = existing ?? (duplicateFromId ? state.prepPlans.find((p) => p.id === duplicateFromId) : undefined);

  const [name, setName] = useState(existing ? existing.name : source ? `${source.name} (${t.common.copySuffix})` : '');
  const [categoryId, setCategoryId] = useState(source?.categoryId ?? initialCategoryId ?? state.prepCategories[0]?.id ?? 'conditioning');
  const [mode, setMode] = useState<PrepPlanMode>(source?.mode ?? 'SIMPLE');
  const [groupIds, setGroupIds] = useState<string[]>(source?.groupIds ?? []);
  const [items, setItems] = useState<PrepExerciseItem[]>(() => (
    source?.items.length
      ? source.items.map((item) => ({ ...item, id: uid(), sets: item.sets?.map((s) => ({ ...s })) }))
      : [blankItem(source?.mode ?? 'SIMPLE')]
  ));
  const [tabataWork, setTabataWork] = useState<number>(source?.tabata?.workSeconds ?? 40);
  const [tabataRest, setTabataRest] = useState<number>(source?.tabata?.restSeconds ?? 20);
  const [tabataRounds, setTabataRounds] = useState<number>(source?.tabata?.rounds ?? 4);
  const [tabataBetween, setTabataBetween] = useState<number | undefined>(source?.tabata?.restBetweenRoundsSeconds);
  const [circuitRounds, setCircuitRounds] = useState<number>(source?.circuit?.rounds ?? 3);
  const [circuitBetween, setCircuitBetween] = useState<number | undefined>(source?.circuit?.restBetweenRoundsSeconds);
  const [durationMinutes, setDurationMinutes] = useState<number | undefined>(source?.durationMinutes);
  const [notes, setNotes] = useState(source?.notes ?? '');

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
    setItems((list) => (list.length > 1 ? list.filter((item) => item.id !== id) : [blankItem(mode)]));

  const addItem = () => setItems((list) => [...list, blankItem(mode)]);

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
      setItems((list) => list.map((item) => (item.sets?.length ? item : { ...item, sets: buildUniformPrepSets(3, {}) })));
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

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const plan: PrepPlan = {
      id: existing?.id ?? uid(),
      categoryId,
      name: trimmed,
      mode,
      items: mode === 'DURATION_FOCUS' ? [] : cleanItems,
      tabata: mode === 'TABATA'
        ? { workSeconds: tabataWork, restSeconds: tabataRest, rounds: tabataRounds, ...(tabataBetween ? { restBetweenRoundsSeconds: tabataBetween } : {}) }
        : undefined,
      circuit: mode === 'CIRCUIT'
        ? { rounds: circuitRounds, ...(circuitBetween ? { restBetweenRoundsSeconds: circuitBetween } : {}) }
        : undefined,
      durationMinutes: mode === 'DURATION_FOCUS' ? (durationMinutes ?? 0) : (durationMinutes ?? (autoMinutes || undefined)),
      notes: notes.trim() || undefined,
      ...(groupIds.length > 0 ? { groupIds } : {}),
      isArchived: existing?.isArchived ?? false,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => ({
      ...s,
      prepPlans: upsert(s.prepPlans, plan),
      settings: recordPrepMru(s.settings, categoryId, mode),
    }));
    onClose();
  };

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
      title={existing ? t.prep.editPlan : t.prep.newPlan}
      onClose={onClose}
      tone={tone}
      wide
      dockId={dockId}
      unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
      footer={(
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

        {mode === 'TABATA' && (
          <div className="kh-card space-y-2.5 p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label={t.prep.workSeconds}>
                <KeypadNumField
                  label={t.prep.workSeconds}
                  value={tabataWork}
                  onChange={(v) => setTabataWork(v ?? 20)}
                  min={1}
                  max={600}
                  allowEmpty={false}
                  suffix={t.prep.secShort}
                  tone={tone}
                />
              </Field>
              <Field label={t.prep.restSeconds}>
                <KeypadNumField
                  label={t.prep.restSeconds}
                  value={tabataRest}
                  onChange={(v) => setTabataRest(v ?? 10)}
                  min={0}
                  max={600}
                  allowEmpty={false}
                  suffix={t.prep.secShort}
                  tone={tone}
                />
              </Field>
              <Field label={t.prep.rounds}>
                <KeypadNumField
                  label={t.prep.rounds}
                  value={tabataRounds}
                  onChange={(v) => setTabataRounds(v ?? 1)}
                  min={1}
                  max={50}
                  allowEmpty={false}
                  tone={tone}
                />
              </Field>
              <Field label={t.prep.restBetweenRounds}>
                <KeypadNumField
                  label={t.prep.restBetweenRounds}
                  value={tabataBetween}
                  onChange={setTabataBetween}
                  placeholder="0"
                  min={0}
                  max={600}
                  suffix={t.prep.secShort}
                  tone={tone}
                />
              </Field>
            </div>
            {autoMinutes > 0 && (
              <div className="text-xs font-extrabold text-muted tabular-nums">{fmt(t.prep.autoDuration, { n: autoMinutes })}</div>
            )}
          </div>
        )}

        {mode === 'CIRCUIT' && (
          <div className="kh-card grid grid-cols-2 gap-2 p-3">
            <Field label={t.prep.rounds}>
              <KeypadNumField
                label={t.prep.rounds}
                value={circuitRounds}
                onChange={(v) => setCircuitRounds(v ?? 1)}
                min={1}
                max={50}
                allowEmpty={false}
                tone={tone}
              />
            </Field>
            <Field label={t.prep.restBetweenRounds}>
              <KeypadNumField
                label={t.prep.restBetweenRounds}
                value={circuitBetween}
                onChange={setCircuitBetween}
                placeholder="0"
                min={0}
                max={600}
                suffix={t.prep.secShort}
                tone={tone}
              />
            </Field>
          </div>
        )}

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

                    {mode === 'SIMPLE' && (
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
                              placeholder="30"
                              size="sm"
                              tone={tone}
                              className="!w-20"
                            />
                            <span className="text-xs font-bold text-muted">{t.prep.secShort}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {(mode === 'TIMED' || mode === 'CIRCUIT') && (
                      <div className="grid grid-cols-2 gap-2 pl-8 sm:grid-cols-3">
                        {mode === 'CIRCUIT' && (
                          <div className="block">
                            <span className="kh-label">{t.prep.reps}</span>
                            <KeypadNumField
                              label={`${item.name || t.prep.exercises} · ${t.prep.reps}`}
                              value={item.reps}
                              onChange={(v) => patchItem(item.id, { reps: v })}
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
                              placeholder="30"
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
                            placeholder="0"
                            suffix={t.prep.secShort}
                            tone={tone}
                          />
                        </div>
                      </div>
                    )}

                    {mode === 'SETS_REPS' && (
                      <div className="space-y-2 pl-8">
                        {!isCustomSets ? (
                          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                            <div>
                              <span className="kh-label">{t.prep.setsCount}</span>
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.setsCount}`}
                                value={sets.length}
                                onChange={(v) => applyUniformSets(item.id, v ?? 1, firstSet)}
                                min={1}
                                max={50}
                                allowEmpty={false}
                                size="sm"
                                tone={tone}
                              />
                            </div>
                            <div>
                              <span className="kh-label">{t.prep.reps}</span>
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.reps}`}
                                value={firstSet.reps}
                                onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, reps: v })}
                                placeholder="—"
                                size="sm"
                                tone={tone}
                              />
                            </div>
                            <div>
                              <span className="kh-label">{t.prep.hold}</span>
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.hold}`}
                                value={firstSet.holdSeconds}
                                onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, holdSeconds: v })}
                                placeholder="—"
                                suffix={t.prep.secShort}
                                size="sm"
                                tone={tone}
                              />
                            </div>
                            <div>
                              <span className="kh-label">{t.prep.weight}</span>
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.weight}`}
                                value={firstSet.weightKg}
                                onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, weightKg: v })}
                                signed
                                allowDecimal
                                placeholder="0"
                                max={500}
                                size="sm"
                                tone={tone}
                              />
                            </div>
                            <div>
                              <span className="kh-label">{t.prep.rest}</span>
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.rest}`}
                                value={firstSet.restSeconds}
                                onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, restSeconds: v })}
                                placeholder="—"
                                suffix={t.prep.secShort}
                                size="sm"
                                tone={tone}
                              />
                            </div>
                            <div>
                              <span className="kh-label">{t.prep.restAfterExercise}</span>
                              <KeypadNumField
                                label={`${item.name || t.prep.exercises} · ${t.prep.restAfterExercise}`}
                                value={item.restAfterExerciseSeconds}
                                onChange={(v) => patchItem(item.id, { restAfterExerciseSeconds: v })}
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
                    )}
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
              placeholder={autoMinutes > 0 ? String(autoMinutes) : '15'}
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
    </Modal>
  );
}
