import { Copy, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { removeById, restorePrepPlan, upsert } from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { PrepExerciseItem, PrepPlan, PrepPlanMode, PrepSet } from '../../types';
import { uid } from '../../utils/ids';
import { computePrepDurationMinutes, PREP_PLAN_MODES } from '../../utils/prep';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field, NumField } from '../common/Controls';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';

const blankItem = (mode: PrepPlanMode): PrepExerciseItem => ({
  id: uid(),
  name: '',
  ...(mode === 'SETS_REPS' ? { sets: [{}] } : {}),
  ...(mode === 'TIMED' ? { durationSeconds: 30 } : {}),
});

export function PrepPlanModal({
  planId, categoryId: initialCategoryId, duplicateFromId, dockId, onClose,
}: {
  planId?: string; categoryId?: string; duplicateFromId?: string; dockId?: string; onClose: () => void;
}) {
  const { state, t, lang, mutate } = useApp();
  const existing = planId ? state.prepPlans.find((p) => p.id === planId) : undefined;
  const source = existing ?? (duplicateFromId ? state.prepPlans.find((p) => p.id === duplicateFromId) : undefined);

  const [name, setName] = useState(existing ? existing.name : source ? `${source.name} (${t.common.copySuffix})` : '');
  const [categoryId, setCategoryId] = useState(source?.categoryId ?? initialCategoryId ?? state.prepCategories[0]?.id ?? 'conditioning');
  const [mode, setMode] = useState<PrepPlanMode>(source?.mode ?? 'SIMPLE');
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
      setItems((list) => list.map((item) => (item.sets?.length ? item : { ...item, sets: [{}] })));
    }
  };

  const cleanItems = useMemo(
    () => items
      .map((item) => ({
        ...item,
        name: item.name.trim(),
        sets: mode === 'SETS_REPS'
          ? (item.sets ?? []).filter((s) => s.reps !== undefined || s.holdSeconds !== undefined || s.weightKg !== undefined || s.restSeconds !== undefined)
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
      isArchived: existing?.isArchived ?? false,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => ({ ...s, prepPlans: upsert(s.prepPlans, plan) }));
    onClose();
  };

  const remove = () => {
    if (!existing) return;
    mutate((s) => ({ ...s, prepPlans: removeById(s.prepPlans, existing.id) }));
    offerRemovalUndo(() => mutate((s) => restorePrepPlan(s, existing)), { label: t.common.deleted });
    onClose();
  };

  const { dirty } = useUnsavedGuard({
    name, categoryId, mode, items, tabataWork, tabataRest, tabataRounds, tabataBetween,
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
          <div className="flex flex-wrap gap-1.5">
            {state.prepCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="kh-chip pressable"
                data-tone={cat.tone}
                aria-pressed={categoryId === cat.id}
                onClick={() => setCategoryId(cat.id)}
              >
                <PrepIcon id={cat.icon} size={14} /> {prepCategoryName(cat, lang)}
              </button>
            ))}
          </div>
        </Field>

        <Field label={t.prep.mode}>
          <div className="flex flex-wrap gap-1.5">
            {PREP_PLAN_MODES.map((m) => (
              <button
                key={m}
                type="button"
                className="kh-chip pressable"
                data-tone={tone}
                aria-pressed={mode === m}
                onClick={() => switchMode(m)}
              >
                {t.prep.modes[m]}
              </button>
            ))}
          </div>
        </Field>

        {mode === 'TABATA' && (
          <div className="kh-card space-y-2.5 p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Field label={t.prep.workSeconds}>
                <NumField value={tabataWork} onChange={(v) => setTabataWork(v ?? 20)} />
              </Field>
              <Field label={t.prep.restSeconds}>
                <NumField value={tabataRest} onChange={(v) => setTabataRest(v ?? 10)} />
              </Field>
              <Field label={t.prep.rounds}>
                <NumField value={tabataRounds} onChange={(v) => setTabataRounds(v ?? 1)} />
              </Field>
              <Field label={t.prep.restBetweenRounds}>
                <NumField value={tabataBetween} onChange={setTabataBetween} placeholder="0" />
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
              <NumField value={circuitRounds} onChange={(v) => setCircuitRounds(v ?? 1)} />
            </Field>
            <Field label={t.prep.restBetweenRounds}>
              <NumField value={circuitBetween} onChange={setCircuitBetween} placeholder="0" />
            </Field>
          </div>
        )}

        {mode === 'DURATION_FOCUS' ? (
          <Field label={t.prep.durationMinutes}>
            <NumField value={durationMinutes} onChange={setDurationMinutes} placeholder="20" />
          </Field>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="kh-label mb-0">{t.prep.exercises}</span>
              {(mode === 'TIMED' || mode === 'CIRCUIT') && autoMinutes > 0 && (
                <span className="text-xs font-extrabold text-muted tabular-nums">{fmt(t.prep.autoDuration, { n: autoMinutes })}</span>
              )}
            </div>

            <div className="space-y-2">
              {items.map((item, idx) => {
                const isDragging = dragIndex === idx;
                const showReps = mode === 'CIRCUIT' || showRepsMap[item.id];
                const showTime = mode === 'TIMED' || mode === 'CIRCUIT' || showTimeMap[item.id];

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
                            <NumField
                              value={item.reps}
                              onChange={(v) => patchItem(item.id, { reps: v })}
                              placeholder="10"
                              className="!w-20 !h-8"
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
                            <NumField
                              value={item.durationSeconds}
                              onChange={(v) => patchItem(item.id, { durationSeconds: v })}
                              placeholder="30"
                              className="!w-20 !h-8"
                            />
                            <span className="text-xs font-bold text-muted">{t.prep.secShort}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {(mode === 'TIMED' || mode === 'CIRCUIT') && (
                      <div className="grid grid-cols-2 gap-2 pl-8 sm:grid-cols-3">
                        {mode === 'CIRCUIT' && (
                          <label className="block">
                            <span className="kh-label">{t.prep.reps}</span>
                            <NumField value={item.reps} onChange={(v) => patchItem(item.id, { reps: v })} placeholder="—" />
                          </label>
                        )}
                        {showTime && (
                          <label className="block">
                            <span className="kh-label">{t.prep.secShort}</span>
                            <NumField value={item.durationSeconds} onChange={(v) => patchItem(item.id, { durationSeconds: v })} placeholder="30" />
                          </label>
                        )}
                        <label className="block">
                          <span className="kh-label">{t.prep.rest}</span>
                          <NumField value={item.restSeconds} onChange={(v) => patchItem(item.id, { restSeconds: v })} placeholder="0" />
                        </label>
                      </div>
                    )}

                    {mode === 'SETS_REPS' && (
                      <div className="space-y-1.5 pl-8">
                        {(item.sets ?? []).map((set, setIdx) => (
                          <div key={setIdx} className="grid grid-cols-[auto_1fr_1fr_1fr_1fr_auto] items-end gap-1.5">
                            <span className="pb-2 text-[0.6875rem] font-extrabold text-muted tabular-nums">#{setIdx + 1}</span>
                            <label className="block">
                              {setIdx === 0 && <span className="kh-label">{t.prep.reps}</span>}
                              <NumField value={set.reps} onChange={(v) => patchSet(item.id, setIdx, { reps: v })} placeholder="—" />
                            </label>
                            <label className="block">
                              {setIdx === 0 && <span className="kh-label">{t.prep.hold}</span>}
                              <NumField value={set.holdSeconds} onChange={(v) => patchSet(item.id, setIdx, { holdSeconds: v })} placeholder="—" />
                            </label>
                            <label className="block">
                              {setIdx === 0 && <span className="kh-label">{t.prep.weight}</span>}
                              <NumField value={set.weightKg} onChange={(v) => patchSet(item.id, setIdx, { weightKg: v })} signed placeholder="0" />
                            </label>
                            <label className="block">
                              {setIdx === 0 && <span className="kh-label">{t.prep.rest}</span>}
                              <NumField value={set.restSeconds} onChange={(v) => patchSet(item.id, setIdx, { restSeconds: v })} placeholder="—" />
                            </label>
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
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          <button type="button" className="kh-btn pressable !h-8 !px-2.5 !text-xs" onClick={() => addSetToItem(item.id)}>
                            <Plus size={13} /> {t.prep.addSet}
                          </button>
                          <button type="button" className="kh-btn pressable !h-8 !px-2.5 !text-xs" onClick={() => duplicateLastSet(item.id)}>
                            <Copy size={13} /> {t.prep.duplicateSet}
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
            <NumField
              value={durationMinutes}
              onChange={setDurationMinutes}
              placeholder={autoMinutes > 0 ? String(autoMinutes) : '15'}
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
