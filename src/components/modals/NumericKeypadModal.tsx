import { Check, RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { Modal } from '../common/Modal';
import { NumericKeypad } from '../common/NumericKeypad';

export interface NumericKeypadStep {
  key: string;
  label: string;
  value: number | undefined;
  suffix?: string;
  placeholder?: string;
  allowDecimal?: boolean;
  allowSign?: boolean;
  allowEmpty?: boolean;
  min?: number;
  max?: number;
}

function parseKeypadText(
  rawText: string,
  opts: { allowDecimal?: boolean; allowSign?: boolean; allowEmpty?: boolean; min?: number; max?: number },
): number | undefined {
  const { allowDecimal = false, allowSign = false, allowEmpty = true, min = 0, max = 9999 } = opts;
  const trimmed = rawText.trim();
  if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
    return allowEmpty ? undefined : Math.max(min, 0);
  }
  const raw = allowDecimal ? Number.parseFloat(trimmed) : Number.parseInt(trimmed, 10);
  if (!Number.isFinite(raw)) {
    return allowEmpty ? undefined : min;
  }
  const low = allowSign ? -Math.abs(max) : min;
  const clamped = Math.max(low, Math.min(max, raw));
  return allowDecimal ? Math.round(clamped * 100) / 100 : Math.round(clamped);
}

function formatKeypadDisplay(
  text: string,
  opts: { placeholder?: string; allowSign?: boolean },
): string {
  if (text === '') return opts.placeholder ?? '—';
  if (opts.allowSign && text !== '-' && !text.startsWith('-')) return `+${text}`;
  return text;
}

function formatStepText(text: string, step: NumericKeypadStep): string {
  return formatKeypadDisplay(text, { placeholder: step.placeholder, allowSign: step.allowSign });
}

/**
 * Guided multi-step numeric keypad modal (reusing NumericKeypad and the stepped tab-bar
 * pattern of TimeKeypadModal) so multi-field groups advance via Next -> Done without closing.
 */
export function MultiStepKeypadModal({
  title,
  tone = 'COND',
  steps,
  initialStepKey,
  doneLabel,
  renderFooter,
  onSave,
  onClose,
}: {
  title: string;
  tone?: string;
  steps: NumericKeypadStep[];
  initialStepKey?: string;
  doneLabel?: string;
  renderFooter?: (currentValues: Record<string, number | undefined>) => ReactNode;
  onSave: (values: Record<string, number | undefined>) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const [activeIdx, setActiveIdx] = useState<number>(() => {
    if (!initialStepKey) return 0;
    const idx = steps.findIndex((s) => s.key === initialStepKey);
    return idx >= 0 ? idx : 0;
  });
  const [texts, setTexts] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const s of steps) {
      init[s.key] = s.value === undefined ? '' : String(s.value);
    }
    return init;
  });
  const [replaceOnNextKey, setReplaceOnNextKey] = useState(true);

  if (!steps.length) return null;
  const safeIdx = Math.min(activeIdx, steps.length - 1);
  const activeStep = steps[safeIdx];
  const isLastStep = safeIdx >= steps.length - 1;

  const normalizeStepText = (idx: number, currentTexts: Record<string, string>): Record<string, string> => {
    const st = steps[idx];
    if (!st) return currentTexts;
    const parsed = parseKeypadText(currentTexts[st.key] ?? '', st);
    return { ...currentTexts, [st.key]: parsed === undefined ? '' : String(parsed) };
  };

  const switchStep = (nextIdx: number) => {
    if (nextIdx === safeIdx) return;
    setTexts((prev) => normalizeStepText(safeIdx, prev));
    setActiveIdx(nextIdx);
    setReplaceOnNextKey(true);
  };

  const buildParsedValues = (): Record<string, number | undefined> => {
    const out: Record<string, number | undefined> = {};
    for (const st of steps) {
      out[st.key] = parseKeypadText(texts[st.key] ?? '', st);
    }
    return out;
  };

  const commitAllAndClose = () => {
    onSave(buildParsedValues());
    onClose();
  };

  const handleSubmit = () => {
    if (!isLastStep) {
      switchStep(safeIdx + 1);
      return;
    }
    commitAllAndClose();
  };

  const gridCols = steps.length === 2 ? 'grid-cols-2' : steps.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3';

  return (
    <Modal
      title={title}
      tone={tone}
      fitContent
      onClose={onClose}
      headerAction={(
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          data-variant="tone"
          data-tone={tone}
          onClick={commitAllAndClose}
        >
          <Check size={14} strokeWidth={2.8} /> {doneLabel ?? t.common.done}
        </button>
      )}
    >
      <div className="space-y-3">
        <div role="tablist" aria-label={title} className={cn('grid gap-1.5', gridCols)}>
          {steps.map((st, idx) => {
            const isActive = idx === safeIdx;
            const rawText = texts[st.key] ?? '';
            const formatted = formatStepText(rawText, st);
            return (
              <button
                key={st.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => switchStep(idx)}
                className={cn(
                  'pressable flex flex-col items-center justify-center rounded-2xl border px-2 py-2 transition-colors',
                  isActive
                    ? 'border-tone-border bg-tone text-tone-ink'
                    : 'border-line bg-inset text-muted hover:bg-hover',
                )}
              >
                <span className="w-full truncate text-center text-[11px] font-extrabold uppercase tracking-[0.05em]">
                  {st.label}
                </span>
                <span className="text-lg font-extrabold tabular-nums" data-tone-ink={isActive ? '' : undefined}>
                  {formatted}
                  {st.suffix && rawText !== '' && rawText !== '-' ? (
                    <span className="ml-0.5 text-xs font-bold opacity-80">{st.suffix}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        <NumericKeypad
          value={texts[activeStep.key] ?? ''}
          onChange={(next) => {
            setReplaceOnNextKey(false);
            setTexts((prev) => ({ ...prev, [activeStep.key]: next }));
          }}
          onSubmit={handleSubmit}
          submitLabel={isLastStep ? (doneLabel ?? t.common.done) : t.common.next}
          allowDecimal={Boolean(activeStep.allowDecimal)}
          allowSign={Boolean(activeStep.allowSign)}
          tone={tone}
          replaceOnNextKey={replaceOnNextKey}
        />

        {renderFooter?.(buildParsedValues())}
      </div>
    </Modal>
  );
}

interface NumericKeypadModalProps {
  title: string;
  initialValue: number | undefined;
  suffix?: string;
  allowDecimal?: boolean;
  allowSign?: boolean;
  allowEmpty?: boolean;
  min?: number;
  max?: number;
  tone?: string;
  /** Optional single-tile reset callback; renders a compact Reset button inside the keypad modal. */
  onReset?: () => void;
  resetLabel?: string;
  onSave: (value: number | undefined) => void;
  onClose: () => void;
}

/**
 * Tactile on-screen numeric keypad modal (reusing NumericKeypad) so numeric fields
 * never trigger the mobile OS soft keyboard.
 */
export function NumericKeypadModal({
  title,
  initialValue,
  suffix,
  allowDecimal = false,
  allowSign = false,
  allowEmpty = true,
  min = 0,
  max = 9999,
  tone = 'COND',
  onReset,
  resetLabel,
  onSave,
  onClose,
}: NumericKeypadModalProps) {
  const { t } = useApp();
  const [text, setText] = useState<string>(() => (initialValue === undefined ? '' : String(initialValue)));
  const [replaceOnNextKey, setReplaceOnNextKey] = useState<boolean>(initialValue !== undefined);

  const handleChange = (next: string) => {
    setReplaceOnNextKey(false);
    setText(next);
  };

  const commit = () => {
    onSave(parseKeypadText(text, { allowDecimal, allowSign, allowEmpty, min, max }));
    onClose();
  };

  const displayValue = formatKeypadDisplay(text, { allowSign });

  return (
    <Modal title={title} tone={tone} fitContent onClose={onClose}>
      <div className="space-y-3">
        <div
          className="flex min-h-[4.5rem] items-baseline justify-center gap-1.5 rounded-2xl border border-line bg-inset px-4 py-3"
          data-tone={tone}
        >
          <span className="text-4xl font-extrabold tabular-nums tracking-tight" data-tone-ink>
            {displayValue}
          </span>
          {suffix && text !== '' && text !== '-' && (
            <span className="text-sm font-bold text-muted">{suffix}</span>
          )}
        </div>

        <NumericKeypad
          value={text}
          onChange={handleChange}
          onSubmit={commit}
          submitLabel={t.common.done}
          allowDecimal={allowDecimal}
          allowSign={allowSign}
          tone={tone}
          replaceOnNextKey={replaceOnNextKey}
        />

        {onReset && (
          <button
            type="button"
            className="kh-btn pressable w-full"
            data-size="sm"
            onClick={() => { onReset(); onClose(); }}
          >
            <RotateCcw size={14} /> {resetLabel ?? t.common.resetFilters}
          </button>
        )}
      </div>
    </Modal>
  );
}

/**
 * Tap-to-open numeric field backed by NumericKeypadModal (never focuses an <input> / OS keyboard).
 */
export function KeypadNumField({
  value,
  onChange,
  label,
  placeholder = '—',
  suffix,
  signed = false,
  allowDecimal = false,
  allowEmpty = true,
  min = 0,
  max = 9999,
  tone = 'COND',
  size,
  ariaLabel,
  className,
  onOpen,
}: {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  label: string;
  placeholder?: string;
  suffix?: string;
  signed?: boolean;
  allowDecimal?: boolean;
  allowEmpty?: boolean;
  min?: number;
  max?: number;
  tone?: string;
  size?: 'sm';
  ariaLabel?: string;
  className?: string;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);

  const formatted = value === undefined
    ? null
    : signed && value > 0
      ? `+${value}`
      : String(value);

  return (
    <>
      <button
        type="button"
        onClick={() => (onOpen ? onOpen() : setOpen(true))}
        data-size={size}
        aria-label={ariaLabel ?? label}
        className={cn(
          'kh-input pressable flex items-center justify-between gap-1 text-left tabular-nums',
          size === 'sm' && '!min-h-8 !py-1 !text-sm',
          className,
        )}
      >
        <span className={cn('truncate font-bold', formatted === null && 'text-muted font-medium')}>
          {formatted ?? placeholder}
        </span>
        {suffix && formatted !== null && (
          <span className="flex-none text-xs font-bold text-muted">{suffix}</span>
        )}
      </button>
      {open && (
        <NumericKeypadModal
          title={label}
          initialValue={value}
          suffix={suffix}
          allowDecimal={allowDecimal}
          allowSign={signed}
          allowEmpty={allowEmpty}
          min={min}
          max={max}
          tone={tone}
          onSave={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
