import { Copy, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { clonePrepItemParameters, createDefaultPrepItem, recordPrepExerciseDefaults } from '../../context/actions';
import type { PlannedBlock, PrepExerciseItem, PrepPlanMode, PrepSet } from '../../types';
import { uid } from '../../utils/ids';
import { arePrepSetsUniform, buildUniformPrepSets, computePrepDurationMinutes } from '../../utils/prep';
import { Stepper } from '../common/Controls';
import { SearchPicker } from '../common/SearchPicker';
import { KeypadNumField, MultiStepKeypadModal } from '../modals/NumericKeypadModal';
import { PrepModePicker } from '../prep/PrepCompactPickers';
import { PrepPlanTimingFields, type MultiKeypadConfig } from '../prep/PrepPlanTimingFields';

type PrepBlock = Extract<PlannedBlock, { kind: 'PREP' }>;

export function PlanPrepBlockBody({
  block,
  onChange,
  onDelete,
}: {
  block: PrepBlock;
  onChange: (next: PrepBlock) => void;
  onDelete: () => void;
}) {
  const { state, mutate, t } = useApp();
  const [draftName, setDraftName] = useState('');
  const [multiKeypad, setMultiKeypad] = useState<MultiKeypadConfig | null>(null);
  const [showRepsMap, setShowRepsMap] = useState<Record<string, boolean>>({});
  const [showTimeMap, setShowTimeMap] = useState<Record<string, boolean>>({});
  const [customSetsMap, setCustomSetsMap] = useState<Record<string, boolean>>({});

  const categoryPlans = state.prepPlans.filter((p) => !p.isArchived && p.categoryId === block.categoryId);
  const pickerItems = categoryPlans.map((p) => ({
    id: p.id,
    label: p.name,
    sub: `${t.prep.modes[p.mode]} · ${computePrepDurationMinutes(p)} ${t.common.min}`,
    recency: p.updatedAt,
  }));

  const tone = state.prepCategories.find((c) => c.id === block.categoryId)?.tone ?? 'COND';
  const tabata = block.tabata ?? { workSeconds: 40, restSeconds: 20, rounds: 4 };
  const circuit = block.circuit ?? { rounds: 3 };

  const applyPlan = (planId: string) => {
    const plan = state.prepPlans.find((p) => p.id === planId);
    if (!plan) return;
    onChange({
      ...block,
      planId: plan.id,
      title: plan.name,
      mode: plan.mode,
      durationMinutes: computePrepDurationMinutes(plan) || block.durationMinutes,
      items: plan.items.map((item) => ({ ...item, id: uid(), sets: item.sets?.map((s) => ({ ...s })) })),
      tabata: plan.tabata ? { ...plan.tabata } : undefined,
      circuit: plan.circuit ? { ...plan.circuit } : undefined,
    });
  };

  const handleModeChange = (m: PrepPlanMode) => {
    const nextTabata = m === 'TABATA' ? (block.tabata ?? { workSeconds: 40, restSeconds: 20, rounds: 4 }) : block.tabata;
    const nextCircuit = m === 'CIRCUIT' ? (block.circuit ?? { rounds: 3 }) : block.circuit;
    const nextItems = m === 'SETS_REPS'
      ? (() => {
          const defaultSets = createDefaultPrepItem('SETS_REPS', state.settings.lastPrepExerciseDefaults, uid()).sets ?? [{}];
          return block.items.map((item) => (item.sets?.length ? item : { ...item, sets: defaultSets.map((s) => ({ ...s })) }));
        })()
      : block.items;
    const autoMins = m === 'TABATA'
      ? computePrepDurationMinutes({ mode: m, items: nextItems, tabata: nextTabata, durationMinutes: block.durationMinutes })
      : 0;
    onChange({
      ...block,
      mode: m,
      items: nextItems,
      tabata: nextTabata,
      circuit: nextCircuit,
      durationMinutes: autoMins > 0 ? autoMins : block.durationMinutes,
    });
    mutate((s) => ({
      ...s,
      settings: {
        ...s.settings,
        recentPrepModes: [m, ...(s.settings.recentPrepModes ?? []).filter((x) => x !== m)].slice(0, 10),
      },
    }));
  };

  const patchItem = (itemId: string, patch: Partial<PrepExerciseItem>) => {
    const nextItems = block.items.map((entry) => (entry.id === itemId ? { ...entry, ...patch } : entry));
    const autoMins = block.mode === 'TABATA'
      ? computePrepDurationMinutes({ mode: block.mode, items: nextItems, tabata, durationMinutes: block.durationMinutes })
      : 0;
    onChange({ ...block, items: nextItems, ...(autoMins > 0 ? { durationMinutes: autoMins } : {}) });
    if (nextItems.some((entry) => entry.name.trim().length > 0)) {
      mutate((s) => ({
        ...s,
        settings: recordPrepExerciseDefaults(s.settings, block.mode, nextItems),
      }));
    }
  };

  const removeItem = (itemId: string) => {
    const nextItems = block.items.filter((entry) => entry.id !== itemId);
    const autoMins = block.mode === 'TABATA'
      ? computePrepDurationMinutes({ mode: block.mode, items: nextItems, tabata, durationMinutes: block.durationMinutes })
      : 0;
    onChange({ ...block, items: nextItems, ...(autoMins > 0 ? { durationMinutes: autoMins } : {}) });
  };

  const addItem = () => {
    const name = draftName.trim();
    if (!name) return;
    const prev = block.items[block.items.length - 1];
    const nextId = uid();
    const created = prev
      ? clonePrepItemParameters(block.mode, prev, nextId, name)
      : createDefaultPrepItem(block.mode, state.settings.lastPrepExerciseDefaults, nextId, name);
    const nextItems = [...block.items, created];
    const autoMins = block.mode === 'TABATA'
      ? computePrepDurationMinutes({ mode: block.mode, items: nextItems, tabata, durationMinutes: block.durationMinutes })
      : 0;
    onChange({ ...block, items: nextItems, ...(autoMins > 0 ? { durationMinutes: autoMins } : {}) });
    if (block.mode === 'SIMPLE') {
      if ((prev && showRepsMap[prev.id]) || created.reps !== undefined) {
        setShowRepsMap((m) => ({ ...m, [nextId]: true }));
      }
      if ((prev && showTimeMap[prev.id]) || created.durationSeconds !== undefined) {
        setShowTimeMap((m) => ({ ...m, [nextId]: true }));
      }
    }
    if (block.mode === 'SETS_REPS' && prev && (customSetsMap[prev.id] || (prev.sets && !arePrepSetsUniform(prev.sets)))) {
      setCustomSetsMap((m) => ({ ...m, [nextId]: true }));
    }
    mutate((s) => ({
      ...s,
      settings: recordPrepExerciseDefaults(s.settings, block.mode, nextItems),
    }));
    setDraftName('');
  };

  const applyUniformSets = (itemId: string, count: number, template: PrepSet) => {
    patchItem(itemId, { sets: buildUniformPrepSets(count, template) });
  };

  const patchSet = (itemId: string, setIdx: number, patch: Partial<PrepSet>) => {
    const target = block.items.find((i) => i.id === itemId);
    const current = target?.sets ?? [];
    patchItem(itemId, { sets: current.map((s, idx) => (idx === setIdx ? { ...s, ...patch } : s)) });
  };

  const addSetToItem = (itemId: string) => {
    const target = block.items.find((i) => i.id === itemId);
    const current = target?.sets ?? [];
    patchItem(itemId, { sets: [...current, {}] });
  };

  const duplicateLastSet = (itemId: string) => {
    const target = block.items.find((i) => i.id === itemId);
    const current = target?.sets ?? [];
    const last = current[current.length - 1] ?? {};
    patchItem(itemId, { sets: [...current, { ...last }] });
  };

  const removeSetFromItem = (itemId: string, setIdx: number) => {
    const target = block.items.find((i) => i.id === itemId);
    const current = target?.sets ?? [];
    if (current.length <= 1) return;
    patchItem(itemId, { sets: current.filter((_, idx) => idx !== setIdx) });
  };

  const autoMinutes = computePrepDurationMinutes({
    mode: block.mode,
    items: block.items,
    tabata: block.mode === 'TABATA' ? tabata : undefined,
    circuit: block.mode === 'CIRCUIT' ? circuit : undefined,
    durationMinutes: block.durationMinutes,
  });

  return (
    <div className="space-y-3">
      {pickerItems.length > 0 && (
        <SearchPicker items={pickerItems} onPick={applyPlan} placeholder={t.plan.pickPrepPlan} />
      )}

      <div className="flex items-center gap-2">
        <input
          className="kh-input flex-1"
          data-size="sm"
          value={block.title}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          placeholder={t.plan.blockTitle}
          aria-label={t.plan.blockTitle}
        />
        <button type="button" className="kh-mini-btn pressable !text-fail-accent" onClick={onDelete} aria-label={t.common.remove}>
          <Trash2 size={16} />
        </button>
      </div>

      <PrepModePicker value={block.mode} tone={tone} compact onChange={handleModeChange} />

      <PrepPlanTimingFields
        mode={block.mode}
        tone={tone}
        tabataWork={tabata.workSeconds}
        tabataRest={tabata.restSeconds}
        tabataRounds={tabata.rounds}
        tabataBetween={tabata.restBetweenRoundsSeconds}
        circuitRounds={circuit.rounds}
        circuitBetween={circuit.restBetweenRoundsSeconds}
        autoMinutes={autoMinutes}
        onTabataChange={(p) => {
          const nextTabata = {
            workSeconds: p.work ?? tabata.workSeconds,
            restSeconds: p.rest ?? tabata.restSeconds,
            rounds: p.rounds ?? tabata.rounds,
            restBetweenRoundsSeconds: 'between' in p ? p.between : tabata.restBetweenRoundsSeconds,
          };
          const mins = computePrepDurationMinutes({ mode: 'TABATA', items: block.items, tabata: nextTabata, durationMinutes: block.durationMinutes });
          onChange({ ...block, tabata: nextTabata, durationMinutes: mins > 0 ? mins : block.durationMinutes });
        }}
        onCircuitChange={(p) => onChange({
          ...block,
          circuit: {
            rounds: p.rounds ?? circuit.rounds,
            restBetweenRoundsSeconds: 'between' in p ? p.between : circuit.restBetweenRoundsSeconds,
          },
        })}
        onOpenMultiKeypad={setMultiKeypad}
      />

      {block.mode === 'DURATION_FOCUS' ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">{t.prep.durationMinutes}</span>
          <Stepper
            value={block.durationMinutes}
            onChange={(durationMinutes) => onChange({ ...block, durationMinutes })}
            step={5}
            min={5}
            max={240}
            suffix={t.common.min}
            label={t.prep.durationMinutes}
          />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.05em] text-muted">
            {t.prep.durationMinutes} ({t.common.optional})
          </span>
          <KeypadNumField
            label={t.prep.durationMinutes}
            value={block.durationMinutes}
            onChange={(v) => onChange({ ...block, durationMinutes: v ?? block.durationMinutes })}
            placeholder={autoMinutes > 0 ? String(autoMinutes) : '—'}
            min={1}
            max={600}
            suffix={t.common.min}
            size="sm"
            tone={tone}
            className="!w-24"
          />
        </div>
      )}

      {block.mode !== 'DURATION_FOCUS' && (
        <div className="space-y-2">
          <div className="kh-label !mb-0">{t.prep.exercises}</div>
          {block.items.map((item) => {
            const showReps = showRepsMap[item.id] || item.reps !== undefined;
            const showTime = showTimeMap[item.id] || item.durationSeconds !== undefined || block.mode === 'TIMED';
            const sets = item.sets && item.sets.length > 0 ? item.sets : [{}];
            const firstSet = sets[0] ?? {};
            const isCustomSets = customSetsMap[item.id] ?? !arePrepSetsUniform(item.sets);

            return (
              <div key={item.id} className="space-y-2 rounded-2xl bg-inset p-2.5">
                <div className="flex items-center gap-1.5">
                  <input
                    className="kh-input flex-1 !bg-card"
                    data-size="sm"
                    value={item.name}
                    onChange={(e) => patchItem(item.id, { name: e.target.value })}
                    aria-label={t.prep.exercisePlaceholder}
                  />
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => removeItem(item.id)}
                    aria-label={t.common.remove}
                  >
                    <X size={15} />
                  </button>
                </div>

                {block.mode === 'SIMPLE' && (() => {
                  const bothVisible = Boolean(showReps && showTime);
                  const openSimpleKeypad = (initialStepKey: string) => setMultiKeypad({
                    title: item.name || t.prep.exercises,
                    initialStepKey,
                    steps: [
                      { key: 'reps', label: t.prep.reps, value: item.reps, placeholder: '10', min: 0, max: 9999 },
                      { key: 'durationSeconds', label: t.prep.hold, value: item.durationSeconds, suffix: t.prep.secShort, placeholder: block.mode === 'CIRCUIT' ? '—' : '30', min: 0, max: 9999 },
                    ],
                    onSave: (vals) => patchItem(item.id, { reps: vals.reps, durationSeconds: vals.durationSeconds }),
                  });
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!showReps ? (
                        <button type="button" className="kh-chip pressable !h-7 !px-2.5 !text-xs" onClick={() => setShowRepsMap((m) => ({ ...m, [item.id]: true }))}>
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
                        <button type="button" className="kh-chip pressable !h-7 !px-2.5 !text-xs" onClick={() => setShowTimeMap((m) => ({ ...m, [item.id]: true }))}>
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

                {(block.mode === 'TIMED' || block.mode === 'CIRCUIT') && (() => {
                  const openTimedCircuitKeypad = (initialStepKey: string) => setMultiKeypad({
                    title: item.name || t.prep.exercises,
                    initialStepKey,
                    steps: [
                      ...(block.mode === 'CIRCUIT' ? [{ key: 'reps', label: t.prep.reps, value: item.reps, placeholder: '—', min: 0, max: 9999 }] : []),
                      { key: 'durationSeconds', label: t.prep.hold, value: item.durationSeconds, suffix: t.prep.secShort, placeholder: block.mode === 'CIRCUIT' ? '—' : '30', min: 0, max: 9999 },
                      { key: 'restSeconds', label: t.prep.rest, value: item.restSeconds, suffix: t.prep.secShort, placeholder: '0', min: 0, max: 9999 },
                    ],
                    onSave: (vals) => patchItem(item.id, {
                      ...(block.mode === 'CIRCUIT' ? { reps: vals.reps } : {}),
                      durationSeconds: vals.durationSeconds,
                      restSeconds: vals.restSeconds,
                    }),
                  });
                  return (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {block.mode === 'CIRCUIT' && (
                        <div>
                          <span className="kh-label">{t.prep.reps}</span>
                          <KeypadNumField
                            label={`${item.name || t.prep.exercises} · ${t.prep.reps}`}
                            value={item.reps}
                            onChange={(v) => patchItem(item.id, { reps: v })}
                            onOpen={() => openTimedCircuitKeypad('reps')}
                            placeholder="—"
                            size="sm"
                            tone={tone}
                          />
                        </div>
                      )}
                      <div>
                        <span className="kh-label">{t.prep.secShort}</span>
                        <KeypadNumField
                          label={`${item.name || t.prep.exercises} · ${t.prep.hold}`}
                          value={item.durationSeconds}
                          onChange={(v) => patchItem(item.id, { durationSeconds: v })}
                          onOpen={() => openTimedCircuitKeypad('durationSeconds')}
                          placeholder={block.mode === 'CIRCUIT' ? '—' : '30'}
                          suffix={t.prep.secShort}
                          size="sm"
                          tone={tone}
                        />
                      </div>
                      <div>
                        <span className="kh-label">{t.prep.rest}</span>
                        <KeypadNumField
                          label={`${item.name || t.prep.exercises} · ${t.prep.rest}`}
                          value={item.restSeconds}
                          onChange={(v) => patchItem(item.id, { restSeconds: v })}
                          onOpen={() => openTimedCircuitKeypad('restSeconds')}
                          placeholder="0"
                          suffix={t.prep.secShort}
                          size="sm"
                          tone={tone}
                        />
                      </div>
                    </div>
                  );
                })()}

                {block.mode === 'SETS_REPS' && (() => {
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
                    <div className="space-y-2">
                      {!isCustomSets ? (
                        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                          <div className="min-w-0">
                            <span className="kh-label truncate whitespace-nowrap">{t.prep.setsCount}</span>
                            <KeypadNumField label={`${item.name || t.prep.exercises} · ${t.prep.setsCount}`} value={sets.length} onChange={(v) => applyUniformSets(item.id, v ?? 1, firstSet)} onOpen={() => openUniformKeypad('setsCount')} min={1} max={50} allowEmpty={false} size="sm" tone={tone} />
                          </div>
                          <div className="min-w-0">
                            <span className="kh-label truncate whitespace-nowrap">{t.prep.reps}</span>
                            <KeypadNumField label={`${item.name || t.prep.exercises} · ${t.prep.reps}`} value={firstSet.reps} onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, reps: v })} onOpen={() => openUniformKeypad('reps')} placeholder="—" size="sm" tone={tone} />
                          </div>
                          <div className="min-w-0">
                            <span className="kh-label truncate whitespace-nowrap">{t.prep.hold}</span>
                            <KeypadNumField label={`${item.name || t.prep.exercises} · ${t.prep.hold}`} value={firstSet.holdSeconds} onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, holdSeconds: v })} onOpen={() => openUniformKeypad('holdSeconds')} placeholder="—" suffix={t.prep.secShort} size="sm" tone={tone} />
                          </div>
                          <div className="min-w-0">
                            <span className="kh-label truncate whitespace-nowrap">{t.prep.weight}</span>
                            <KeypadNumField label={`${item.name || t.prep.exercises} · ${t.prep.weight}`} value={firstSet.weightKg} onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, weightKg: v })} onOpen={() => openUniformKeypad('weightKg')} signed allowDecimal placeholder="0" max={500} size="sm" tone={tone} />
                          </div>
                          <div className="min-w-0">
                            <span className="kh-label truncate whitespace-nowrap">{t.prep.rest}</span>
                            <KeypadNumField label={`${item.name || t.prep.exercises} · ${t.prep.rest}`} value={firstSet.restSeconds} onChange={(v) => applyUniformSets(item.id, sets.length, { ...firstSet, restSeconds: v })} onOpen={() => openUniformKeypad('restSeconds')} placeholder="—" suffix={t.prep.secShort} size="sm" tone={tone} />
                          </div>
                          <div className="min-w-0">
                            <span className="kh-label truncate whitespace-nowrap">{t.prep.restAfterExercise}</span>
                            <KeypadNumField label={`${item.name || t.prep.exercises} · ${t.prep.restAfterExercise}`} value={item.restAfterExerciseSeconds} onChange={(v) => patchItem(item.id, { restAfterExerciseSeconds: v })} onOpen={() => openUniformKeypad('restAfterExerciseSeconds')} placeholder="—" suffix={t.prep.secShort} size="sm" tone={tone} />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {sets.map((set, setIdx) => (
                            <div key={setIdx} className="grid grid-cols-[auto_1fr_1fr_1fr_1fr_auto] items-end gap-1.5">
                              <span className="pb-2 text-[0.6875rem] font-extrabold text-muted tabular-nums">#{setIdx + 1}</span>
                              <div>
                                {setIdx === 0 && <span className="kh-label">{t.prep.reps}</span>}
                                <KeypadNumField label={`#${setIdx + 1} · ${t.prep.reps}`} value={set.reps} onChange={(v) => patchSet(item.id, setIdx, { reps: v })} onOpen={() => openCustomSetKeypad(setIdx, set, 'reps')} placeholder="—" size="sm" tone={tone} />
                              </div>
                              <div>
                                {setIdx === 0 && <span className="kh-label">{t.prep.hold}</span>}
                                <KeypadNumField label={`#${setIdx + 1} · ${t.prep.hold}`} value={set.holdSeconds} onChange={(v) => patchSet(item.id, setIdx, { holdSeconds: v })} onOpen={() => openCustomSetKeypad(setIdx, set, 'holdSeconds')} placeholder="—" size="sm" tone={tone} />
                              </div>
                              <div>
                                {setIdx === 0 && <span className="kh-label">{t.prep.weight}</span>}
                                <KeypadNumField label={`#${setIdx + 1} · ${t.prep.weight}`} value={set.weightKg} onChange={(v) => patchSet(item.id, setIdx, { weightKg: v })} onOpen={() => openCustomSetKeypad(setIdx, set, 'weightKg')} signed allowDecimal placeholder="0" max={500} size="sm" tone={tone} />
                              </div>
                              <div>
                                {setIdx === 0 && <span className="kh-label">{t.prep.rest}</span>}
                                <KeypadNumField label={`#${setIdx + 1} · ${t.prep.rest}`} value={set.restSeconds} onChange={(v) => patchSet(item.id, setIdx, { restSeconds: v })} onOpen={() => openCustomSetKeypad(setIdx, set, 'restSeconds')} placeholder="—" size="sm" tone={tone} />
                              </div>
                              <button type="button" className="kh-icon-btn pressable mb-0.5" onClick={() => removeSetFromItem(item.id, setIdx)} aria-label={t.prep.removeSet}>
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
                              <KeypadNumField label={`${item.name || t.prep.exercises} · ${t.prep.restAfterExercise}`} value={item.restAfterExerciseSeconds} onChange={(v) => patchItem(item.id, { restAfterExerciseSeconds: v })} placeholder="—" suffix={t.prep.secShort} size="sm" tone={tone} className="!w-20" />
                            </div>
                          </div>
                        </div>
                      )}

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
                  );
                })()}
              </div>
            );
          })}

          <div className="flex items-center gap-1.5">
            <input
              className="kh-input flex-1"
              data-size="sm"
              value={draftName}
              placeholder={t.prep.exercisePlaceholder}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); addItem(); }
              }}
              aria-label={t.prep.exercisePlaceholder}
            />
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={addItem} disabled={!draftName.trim()}>
              <Plus size={15} /> {t.common.add}
            </button>
          </div>
        </div>
      )}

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
    </div>
  );
}
