import { useApp } from '../../context/AppContext';
import type { PrepPlanMode } from '../../types';
import { fmt } from '../../utils/search';
import { Field } from '../common/Controls';
import { KeypadNumField, type NumericKeypadStep } from '../modals/NumericKeypadModal';

export interface MultiKeypadConfig {
  title: string;
  steps: NumericKeypadStep[];
  initialStepKey: string;
  onSave: (values: Record<string, number | undefined>) => void;
}

export function PrepPlanTimingFields({
  mode,
  tone,
  tabataWork,
  tabataRest,
  tabataRounds,
  tabataBetween,
  circuitRounds,
  circuitBetween,
  autoMinutes,
  onTabataChange,
  onCircuitChange,
  onOpenMultiKeypad,
}: {
  mode: PrepPlanMode;
  tone: string;
  tabataWork: number;
  tabataRest: number;
  tabataRounds: number;
  tabataBetween?: number;
  circuitRounds: number;
  circuitBetween?: number;
  autoMinutes: number;
  onTabataChange: (patch: { work?: number; rest?: number; rounds?: number; between?: number }) => void;
  onCircuitChange: (patch: { rounds?: number; between?: number }) => void;
  onOpenMultiKeypad: (cfg: MultiKeypadConfig) => void;
}) {
  const { t } = useApp();

  if (mode === 'TABATA') {
    const openTabataKeypad = (initialStepKey: string) => onOpenMultiKeypad({
      title: t.prep.modes.TABATA,
      initialStepKey,
      steps: [
        { key: 'work', label: t.prep.workSeconds, value: tabataWork, suffix: t.prep.secShort, min: 1, max: 600, allowEmpty: false },
        { key: 'rest', label: t.prep.restSeconds, value: tabataRest, suffix: t.prep.secShort, min: 0, max: 600, allowEmpty: false },
        { key: 'rounds', label: t.prep.rounds, value: tabataRounds, min: 1, max: 50, allowEmpty: false },
        { key: 'between', label: t.prep.restBetweenRounds, value: tabataBetween, suffix: t.prep.secShort, placeholder: '0', min: 0, max: 600 },
      ],
      onSave: (vals) => onTabataChange({
        work: vals.work ?? 20,
        rest: vals.rest ?? 10,
        rounds: vals.rounds ?? 1,
        between: vals.between,
      }),
    });

    return (
      <div className="kh-card space-y-2.5 p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Field label={t.prep.workSeconds}>
            <KeypadNumField
              label={t.prep.workSeconds}
              value={tabataWork}
              onChange={(v) => onTabataChange({ work: v ?? 20 })}
              onOpen={() => openTabataKeypad('work')}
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
              onChange={(v) => onTabataChange({ rest: v ?? 10 })}
              onOpen={() => openTabataKeypad('rest')}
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
              onChange={(v) => onTabataChange({ rounds: v ?? 1 })}
              onOpen={() => openTabataKeypad('rounds')}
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
              onChange={(v) => onTabataChange({ between: v })}
              onOpen={() => openTabataKeypad('between')}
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
    );
  }

  if (mode === 'CIRCUIT') {
    const openCircuitKeypad = (initialStepKey: string) => onOpenMultiKeypad({
      title: t.prep.modes.CIRCUIT,
      initialStepKey,
      steps: [
        { key: 'rounds', label: t.prep.rounds, value: circuitRounds, min: 1, max: 50, allowEmpty: false },
        { key: 'between', label: t.prep.restBetweenRounds, value: circuitBetween, suffix: t.prep.secShort, placeholder: '0', min: 0, max: 600 },
      ],
      onSave: (vals) => onCircuitChange({
        rounds: vals.rounds ?? 1,
        between: vals.between,
      }),
    });

    return (
      <div className="kh-card grid grid-cols-2 gap-2 p-3">
        <Field label={t.prep.rounds}>
          <KeypadNumField
            label={t.prep.rounds}
            value={circuitRounds}
            onChange={(v) => onCircuitChange({ rounds: v ?? 1 })}
            onOpen={() => openCircuitKeypad('rounds')}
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
            onChange={(v) => onCircuitChange({ between: v })}
            onOpen={() => openCircuitKeypad('between')}
            placeholder="0"
            min={0}
            max={600}
            suffix={t.prep.secShort}
            tone={tone}
          />
        </Field>
      </div>
    );
  }

  return null;
}
