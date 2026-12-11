import { Copy, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import type { PrepExerciseItem, PrepPlanMode, PrepSet } from '../../types';
import { cn } from '../../utils/cn';
import { KeypadNumField } from '../modals/NumericKeypadModal';
import type { MultiKeypadConfig } from './PrepPlanTimingFields';

interface PrepExerciseModeFieldsProps {
  item: PrepExerciseItem;
  mode: PrepPlanMode;
  tone: string;
  showReps: boolean;
  showTime: boolean;
  isCustomSets: boolean;
  indent?: boolean;
  onShowReps: () => void;
  onShowTime: () => void;
  onToggleCustomSets: (nextCustom: boolean) => void;
  onPatchItem: (patch: Partial<PrepExerciseItem>) => void;
  onApplyUniformSets: (count: number, template: PrepSet) => void;
  onPatchSet: (setIdx: number, patch: Partial<PrepSet>) => void;
  onAddSet: () => void;
  onDuplicateLastSet: () => void;
  onRemoveSet: (setIdx: number) => void;
  onOpenMultiKeypad: (cfg: MultiKeypadConfig) => void;
}

export function PrepExerciseModeFields({
  item,
  mode,
  tone,
  showReps,
  showTime,
  isCustomSets,
  indent,
  onShowReps,
  onShowTime,
  onToggleCustomSets,
  onPatchItem,
  onApplyUniformSets,
  onPatchSet,
  onAddSet,
  onDuplicateLastSet,
  onRemoveSet,
  onOpenMultiKeypad,
}: PrepExerciseModeFieldsProps): ReactElement | null {
  const { t } = useApp();
  const title = item.name || t.prep.exercises;
  const indentClass = indent ? 'pl-8' : undefined;

  if (mode === 'SIMPLE') {
    const bothVisible = Boolean(showReps && showTime);
    const openSimpleKeypad = (initialStepKey: string) => onOpenMultiKeypad({
      title,
      initialStepKey,
      steps: [
        { key: 'reps', label: t.prep.reps, value: item.reps, placeholder: '10', min: 0, max: 9999 },
        { key: 'durationSeconds', label: t.prep.hold, value: item.durationSeconds, suffix: t.prep.secShort, placeholder: '30', min: 0, max: 9999 },
      ],
      onSave: (vals) => onPatchItem({ reps: vals.reps, durationSeconds: vals.durationSeconds }),
    });

    return (
      <div className={cn('flex flex-wrap items-center gap-1.5', indentClass)}>
        {!showReps ? (
          <button
            type="button"
            className="kh-chip pressable !h-7 !px-2.5 !text-xs"
            onClick={onShowReps}
          >
            {t.prep.addNumber}
          </button>
        ) : (
          <div className="flex items-center gap-1">
            <KeypadNumField
              label={`${title} · ${t.prep.reps}`}
              value={item.reps}
              onChange={(v) => onPatchItem({ reps: v })}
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
            onClick={onShowTime}
          >
            {t.prep.addTime}
          </button>
        ) : (
          <div className="flex items-center gap-1">
            <KeypadNumField
              label={`${title} · ${t.prep.hold}`}
              value={item.durationSeconds}
              onChange={(v) => onPatchItem({ durationSeconds: v })}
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
  }

  if (mode === 'TIMED' || mode === 'CIRCUIT') {
    const openTimedCircuitKeypad = (initialStepKey: string) => onOpenMultiKeypad({
      title,
      initialStepKey,
      steps: [
        ...(mode === 'CIRCUIT'
          ? [{ key: 'reps', label: t.prep.reps, value: item.reps, placeholder: '—', min: 0, max: 9999 }]
          : []),
        ...(showTime
          ? [{
            key: 'durationSeconds',
            label: t.prep.hold,
            value: item.durationSeconds,
            suffix: t.prep.secShort,
            placeholder: mode === 'CIRCUIT' ? '—' : '30',
            min: 0,
            max: 9999,
          }]
          : []),
        { key: 'restSeconds', label: t.prep.rest, value: item.restSeconds, suffix: t.prep.secShort, placeholder: '0', min: 0, max: 9999 },
      ],
      onSave: (vals) => onPatchItem({
        ...(mode === 'CIRCUIT' ? { reps: vals.reps } : {}),
        ...(showTime ? { durationSeconds: vals.durationSeconds } : {}),
        restSeconds: vals.restSeconds,
      }),
    });

    return (
      <div className={cn('grid grid-cols-2 gap-2 sm:grid-cols-3', indentClass)}>
        {mode === 'CIRCUIT' && (
          <div className="block">
            <span className="kh-label">{t.prep.reps}</span>
            <KeypadNumField
              label={`${title} · ${t.prep.reps}`}
              value={item.reps}
              onChange={(v) => onPatchItem({ reps: v })}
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
              label={`${title} · ${t.prep.hold}`}
              value={item.durationSeconds}
              onChange={(v) => onPatchItem({ durationSeconds: v })}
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
            label={`${title} · ${t.prep.rest}`}
            value={item.restSeconds}
            onChange={(v) => onPatchItem({ restSeconds: v })}
            onOpen={() => openTimedCircuitKeypad('restSeconds')}
            placeholder="0"
            suffix={t.prep.secShort}
            tone={tone}
          />
        </div>
      </div>
    );
  }

  if (mode !== 'SETS_REPS') return null;

  const sets = item.sets?.length
    ? item.sets
    : [{ reps: item.reps, holdSeconds: item.durationSeconds, restSeconds: item.restSeconds }];
  const firstSet = sets[0] ?? {};

  const openUniformKeypad = (initialStepKey: string) => onOpenMultiKeypad({
    title,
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
      onApplyUniformSets(vals.setsCount ?? 1, {
        ...firstSet,
        reps: vals.reps,
        holdSeconds: vals.holdSeconds,
        weightKg: vals.weightKg,
        restSeconds: vals.restSeconds,
      });
      onPatchItem({ restAfterExerciseSeconds: vals.restAfterExerciseSeconds });
    },
  });

  const openCustomSetKeypad = (setIdx: number, set: PrepSet, initialStepKey: string) => onOpenMultiKeypad({
    title: `${title} · #${setIdx + 1}`,
    initialStepKey,
    steps: [
      { key: 'reps', label: t.prep.reps, value: set.reps, placeholder: '—', min: 0, max: 9999 },
      { key: 'holdSeconds', label: t.prep.hold, value: set.holdSeconds, suffix: t.prep.secShort, placeholder: '—', min: 0, max: 9999 },
      { key: 'weightKg', label: t.prep.weight, value: set.weightKg, allowSign: true, allowDecimal: true, placeholder: '0', max: 500 },
      { key: 'restSeconds', label: t.prep.rest, value: set.restSeconds, suffix: t.prep.secShort, placeholder: '—', min: 0, max: 9999 },
    ],
    onSave: (vals) => onPatchSet(setIdx, {
      reps: vals.reps,
      holdSeconds: vals.holdSeconds,
      weightKg: vals.weightKg,
      restSeconds: vals.restSeconds,
    }),
  });

  return (
    <div className={cn('space-y-2', indentClass)}>
      {!isCustomSets ? (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          <div className="min-w-0">
            <span className="kh-label truncate whitespace-nowrap">{t.prep.setsCount}</span>
            <KeypadNumField
              label={`${title} · ${t.prep.setsCount}`}
              value={sets.length}
              onChange={(v) => onApplyUniformSets(v ?? 1, firstSet)}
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
              label={`${title} · ${t.prep.reps}`}
              value={firstSet.reps}
              onChange={(v) => onApplyUniformSets(sets.length, { ...firstSet, reps: v })}
              onOpen={() => openUniformKeypad('reps')}
              placeholder="—"
              size="sm"
              tone={tone}
            />
          </div>
          <div className="min-w-0">
            <span className="kh-label truncate whitespace-nowrap">{t.prep.hold}</span>
            <KeypadNumField
              label={`${title} · ${t.prep.hold}`}
              value={firstSet.holdSeconds}
              onChange={(v) => onApplyUniformSets(sets.length, { ...firstSet, holdSeconds: v })}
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
              label={`${title} · ${t.prep.weight}`}
              value={firstSet.weightKg}
              onChange={(v) => onApplyUniformSets(sets.length, { ...firstSet, weightKg: v })}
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
              label={`${title} · ${t.prep.rest}`}
              value={firstSet.restSeconds}
              onChange={(v) => onApplyUniformSets(sets.length, { ...firstSet, restSeconds: v })}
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
              label={`${title} · ${t.prep.restAfterExercise}`}
              value={item.restAfterExerciseSeconds}
              onChange={(v) => onPatchItem({ restAfterExerciseSeconds: v })}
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
                  onChange={(v) => onPatchSet(setIdx, { reps: v })}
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
                  onChange={(v) => onPatchSet(setIdx, { holdSeconds: v })}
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
                  onChange={(v) => onPatchSet(setIdx, { weightKg: v })}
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
                  onChange={(v) => onPatchSet(setIdx, { restSeconds: v })}
                  onOpen={() => openCustomSetKeypad(setIdx, set, 'restSeconds')}
                  placeholder="—"
                  size="sm"
                  tone={tone}
                />
              </div>
              <button
                type="button"
                className="kh-mini-btn pressable mb-0.5"
                onClick={() => onRemoveSet(setIdx)}
                title={t.prep.removeSet}
                aria-label={t.prep.removeSet}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <button type="button" className="kh-btn pressable !h-8 !px-2.5 !text-xs" onClick={onAddSet}>
              <Plus size={13} /> {t.prep.addSet}
            </button>
            <button type="button" className="kh-btn pressable !h-8 !px-2.5 !text-xs" onClick={onDuplicateLastSet}>
              <Copy size={13} /> {t.prep.duplicateSet}
            </button>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-[0.6875rem] font-extrabold text-muted">{t.prep.restAfterExercise}</span>
              <KeypadNumField
                label={`${title} · ${t.prep.restAfterExercise}`}
                value={item.restAfterExerciseSeconds}
                onChange={(v) => onPatchItem({ restAfterExerciseSeconds: v })}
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
          onClick={() => onToggleCustomSets(!isCustomSets)}
        >
          <SlidersHorizontal size={12} />
          {isCustomSets ? t.prep.useUniformSets : t.prep.customizeSets}
        </button>
      </div>
    </div>
  );
}
