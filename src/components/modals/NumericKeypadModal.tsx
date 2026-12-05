import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { Modal } from '../common/Modal';
import { FocusNumericKeypad } from '../focus/FocusNumericKeypad';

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
  onSave: (value: number | undefined) => void;
  onClose: () => void;
}

/**
 * Tactile on-screen numeric keypad modal (reusing FocusNumericKeypad) so numeric fields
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
    const trimmed = text.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      if (allowEmpty) {
        onSave(undefined);
        onClose();
        return;
      }
      onSave(Math.max(min, 0));
      onClose();
      return;
    }
    const raw = allowDecimal ? Number.parseFloat(trimmed) : Number.parseInt(trimmed, 10);
    if (!Number.isFinite(raw)) {
      onSave(allowEmpty ? undefined : min);
      onClose();
      return;
    }
    const low = allowSign ? -Math.abs(max) : min;
    const clamped = Math.max(low, Math.min(max, raw));
    const rounded = allowDecimal ? Math.round(clamped * 100) / 100 : Math.round(clamped);
    onSave(rounded);
    onClose();
  };

  const displayValue = (() => {
    if (text === '') return '—';
    if (allowSign && text !== '-' && !text.startsWith('-')) return `+${text}`;
    return text;
  })();

  return (
    <Modal title={title} tone={tone} onClose={onClose}>
      <div className="space-y-3">
        <div
          className="kh-inner flex items-baseline justify-center gap-1.5 px-4 py-3"
          data-tone={tone}
        >
          <span className="text-3xl font-extrabold tabular-nums tracking-tight" data-tone-ink>
            {displayValue}
          </span>
          {suffix && text !== '' && text !== '-' && (
            <span className="text-sm font-bold text-muted">{suffix}</span>
          )}
        </div>

        <FocusNumericKeypad
          value={text}
          onChange={handleChange}
          onSubmit={commit}
          submitLabel={t.common.done}
          allowDecimal={allowDecimal}
          allowSign={allowSign}
          tone={tone}
          replaceOnNextKey={replaceOnNextKey}
        />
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
        onClick={() => setOpen(true)}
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
