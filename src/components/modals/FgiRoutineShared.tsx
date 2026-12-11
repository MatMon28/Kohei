import { AlertTriangle, Info } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import type { DScoreResult } from '../../engine/dscore';
import { cn } from '../../utils/cn';
import { Field, SwitchRow } from '../common/Controls';
import { KeypadNumField } from './NumericKeypadModal';

/** Shared list of FGI / CoP D-score composition warnings. */
export function DScoreWarningsList({
  warnings,
}: {
  warnings: readonly DScoreResult['warnings'][number][];
}): ReactElement | null {
  const { t } = useApp();
  if (warnings.length === 0) return null;
  return (
    <ul className="space-y-1 pt-0.5">
      {warnings.map((codeKey) => (
        <li key={codeKey} className="flex items-start gap-1.5 text-xs font-semibold text-fail-accent">
          <AlertTriangle size={14} className="mt-0.5 flex-none" aria-hidden="true" />
          <span>{t.dscore.warnings[codeKey]}</span>
        </li>
      ))}
    </ul>
  );
}

export interface DeductionTagItem {
  code: string;
  label: string;
  rule: string;
}

/** Clickable FGI deduction tags that toggle an inline rule explanation card. */
export function DeductionRuleTags({
  items,
}: {
  items: readonly DeductionTagItem[];
}): ReactElement | null {
  const [openCode, setOpenCode] = useState<string | null>(null);

  if (items.length === 0) return null;

  const activeItem = openCode ? items.find((item) => item.code === openCode) : undefined;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((item) => {
          const isOpen = activeItem?.code === item.code;
          return (
            <button
              key={item.code}
              type="button"
              data-tone="FAIL"
              aria-expanded={isOpen}
              onClick={() => setOpenCode(isOpen ? null : item.code)}
              className={cn(
                'pressable inline-flex items-center gap-1 rounded-full bg-tone px-2.5 py-0.5 text-[11px] font-extrabold text-tone-ink transition-opacity',
                isOpen && 'ring-2 ring-tone-border',
              )}
            >
              <span>{item.label}</span>
              <Info size={12} className="flex-none opacity-85" aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {activeItem && (
        <div className="flex items-start gap-2 rounded-xl border border-line bg-card px-2.5 py-2 text-xs font-medium leading-snug text-ink">
          <Info size={14} className="mt-0.5 flex-none text-muted" aria-hidden="true" />
          <span>{activeItem.rule}</span>
        </div>
      )}
    </div>
  );
}

/** Shared manual D-score override toggle and keypad-backed decimal input. */
export function ManualDScoreField({
  checked,
  onToggle,
  value,
  onChange,
  tone,
}: {
  checked: boolean;
  onToggle: (checked: boolean) => void;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  tone?: string;
}): ReactElement {
  const { t } = useApp();
  return (
    <div className="space-y-3 rounded-2xl bg-inset p-3.5">
      <SwitchRow
        label={t.dscore.manualOverride}
        hint={t.dscore.manualOverrideHint}
        checked={checked}
        onChange={onToggle}
      />
      {checked && (
        <Field label={t.routinesTab.dScoreManual}>
          <KeypadNumField
            label={t.routinesTab.dScoreManual}
            value={value}
            onChange={onChange}
            allowDecimal
            min={0}
            max={25}
            placeholder="0.0"
            tone={tone}
            className="max-w-40"
          />
        </Field>
      )}
    </div>
  );
}
