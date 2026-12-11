import { Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { clonePrepItemParameters, createDefaultPrepItem, recordPrepExerciseDefaults } from '../../context/actions';
import type { PlannedBlock, PrepExerciseItem, PrepPlanMode, PrepSet } from '../../types';
import { formatMinutes } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { arePrepSetsUniform, buildUniformPrepSets, computePrepDurationMinutes } from '../../utils/prep';
import { Stepper } from '../common/Controls';
import { SearchPicker } from '../common/SearchPicker';
import { DurationKeypadModal } from '../common/TimeKeypadModal';
import { KeypadNumField, MultiStepKeypadModal } from '../modals/NumericKeypadModal';
import { PrepModePicker } from '../prep/PrepCompactPickers';
import { PrepExerciseModeFields } from '../prep/PrepExerciseModeFields';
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
  const [durationKeypadOpen, setDurationKeypadOpen] = useState(false);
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

  const applyItems = (nextItems: PrepExerciseItem[]) => {
    const autoMins = block.mode === 'TABATA'
      ? computePrepDurationMinutes({ mode: block.mode, items: nextItems, tabata, durationMinutes: block.durationMinutes })
      : 0;
    onChange({ ...block, items: nextItems, ...(autoMins > 0 ? { durationMinutes: autoMins } : {}) });
  };

  const patchItem = (itemId: string, patch: Partial<PrepExerciseItem>) => {
    const nextItems = block.items.map((entry) => (entry.id === itemId ? { ...entry, ...patch } : entry));
    applyItems(nextItems);
    if (nextItems.some((entry) => entry.name.trim().length > 0)) {
      mutate((s) => ({
        ...s,
        settings: recordPrepExerciseDefaults(s.settings, block.mode, nextItems),
      }));
    }
  };

  const removeItem = (itemId: string) => applyItems(block.items.filter((entry) => entry.id !== itemId));

  const addItem = () => {
    const name = draftName.trim();
    if (!name) return;
    const prev = block.items[block.items.length - 1];
    const nextId = uid();
    const created = prev
      ? clonePrepItemParameters(block.mode, prev, nextId, name)
      : createDefaultPrepItem(block.mode, state.settings.lastPrepExerciseDefaults, nextId, name);
    const nextItems = [...block.items, created];
    applyItems(nextItems);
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

  const updateItemSets = (itemId: string, fn: (sets: PrepSet[]) => PrepSet[]) =>
    patchItem(itemId, { sets: fn(block.items.find((i) => i.id === itemId)?.sets ?? []) });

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
        <button type="button" className="kh-mini-btn pressable" onClick={onDelete} title={t.common.remove} aria-label={t.common.remove}>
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
            displayValue={(
              <button
                type="button"
                className="pressable rounded-lg px-1.5 py-0.5 hover:bg-hover"
                onClick={() => setDurationKeypadOpen(true)}
                aria-label={t.prep.durationMinutes}
              >
                {formatMinutes(block.durationMinutes)}
              </button>
            )}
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
            const showTime = showTimeMap[item.id] || item.durationSeconds !== undefined || block.mode === 'TIMED' || block.mode === 'CIRCUIT';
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
                    title={t.common.remove}
                    aria-label={t.common.remove}
                  >
                    <X size={15} />
                  </button>
                </div>

                <PrepExerciseModeFields
                  item={item}
                  mode={block.mode}
                  tone={tone}
                  showReps={showReps}
                  showTime={showTime}
                  isCustomSets={isCustomSets}
                  onShowReps={() => setShowRepsMap((m) => ({ ...m, [item.id]: true }))}
                  onShowTime={() => setShowTimeMap((m) => ({ ...m, [item.id]: true }))}
                  onToggleCustomSets={(nextCustom) => {
                    if (!nextCustom) {
                      const sets = item.sets && item.sets.length > 0 ? item.sets : [{}];
                      patchItem(item.id, { sets: buildUniformPrepSets(sets.length, sets[0] ?? {}) });
                    }
                    setCustomSetsMap((m) => ({ ...m, [item.id]: nextCustom }));
                  }}
                  onPatchItem={(patch) => patchItem(item.id, patch)}
                  onApplyUniformSets={(count, template) => patchItem(item.id, { sets: buildUniformPrepSets(count, template) })}
                  onPatchSet={(setIdx, patch) => updateItemSets(item.id, (sets) => sets.map((s, idx) => (idx === setIdx ? { ...s, ...patch } : s)))}
                  onAddSet={() => updateItemSets(item.id, (sets) => [...sets, {}])}
                  onDuplicateLastSet={() => updateItemSets(item.id, (sets) => [...sets, { ...(sets[sets.length - 1] ?? {}) }])}
                  onRemoveSet={(setIdx) => updateItemSets(item.id, (sets) => (sets.length <= 1 ? sets : sets.filter((_, idx) => idx !== setIdx)))}
                  onOpenMultiKeypad={setMultiKeypad}
                />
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
      {durationKeypadOpen && (
        <DurationKeypadModal
          title={t.prep.durationMinutes}
          initialMinutes={block.durationMinutes}
          min={5}
          max={240}
          tone={tone}
          onSave={(durationMinutes) => onChange({ ...block, durationMinutes })}
          onClose={() => setDurationKeypadOpen(false)}
        />
      )}
    </div>
  );
}
