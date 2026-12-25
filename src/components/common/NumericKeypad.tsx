import type { ReactElement } from 'react';
import { Check, Delete } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';

export interface NumericKeypadProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  submitLabel?: string;
  allowDecimal?: boolean;
  allowSign?: boolean;
  compact?: boolean;
  tone?: string;
  replaceOnNextKey?: boolean;
  fillHeight?: boolean;
  /** Keep leading zeros (e.g. for 4-digit PINs such as 0420). */
  preserveLeadingZeros?: boolean;
  /** Override maximum digit length (default 7, or 8 when allowSign). */
  maxLength?: number;
  /** Hide the bottom Submit button (e.g. auto-submit PINs). */
  hideSubmit?: boolean;
}

/**
 * Tactile on-screen numeric keypad shared by Focus timers, Challenge entry, and modal numeric/time pickers.
 * Avoids opening the OS soft keyboard during gym sessions.
 */
export function NumericKeypad({
  value,
  onChange,
  onSubmit,
  submitLabel,
  allowDecimal = false,
  allowSign = false,
  compact = false,
  tone,
  replaceOnNextKey = false,
  fillHeight = false,
  preserveLeadingZeros = false,
  maxLength,
  hideSubmit = false,
}: NumericKeypadProps): ReactElement {
  const { t } = useApp();
  const limit = maxLength ?? (allowSign ? 8 : 7);

  const appendDigit = (digit: string) => {
    if (replaceOnNextKey) {
      if (digit === '.') {
        if (!allowDecimal) return;
        onChange('0.');
        return;
      }
      onChange(digit);
      return;
    }
    if (digit === '.') {
      if (!allowDecimal || value.includes('.')) return;
      if (value === '' || value === '-') {
        onChange(`${value}0.`);
        return;
      }
      onChange(`${value}.`);
      return;
    }
    if (!preserveLeadingZeros && value === '0') {
      onChange(digit);
      return;
    }
    if (!preserveLeadingZeros && value === '-0') {
      onChange(`-${digit}`);
      return;
    }
    if (value.length >= limit) return;
    onChange(`${value}${digit}`);
  };

  const toggleSign = () => {
    if (!allowSign) return;
    if (value.startsWith('-')) {
      onChange(value.slice(1));
      return;
    }
    onChange(value ? `-${value}` : '-');
  };

  const backspace = () => {
    if (replaceOnNextKey) {
      onChange('');
      return;
    }
    if (!value.length) return;
    onChange(value.slice(0, -1));
  };

  const clear = () => onChange('');

  const keyCls = cn(
    'kh-btn pressable !px-0 font-extrabold tabular-nums border border-line bg-inset',
    compact ? '!rounded-xl !min-h-10 text-base' : '!rounded-2xl !min-h-12 sm:!min-h-[3.25rem] text-lg',
    fillHeight && 'h-full',
  );

  const submitBtnCls = cn(
    'kh-btn pressable font-extrabold',
    compact ? '!rounded-xl !min-h-10 text-sm' : '!rounded-2xl !min-h-12 text-base',
    fillHeight && 'h-full',
  );

  return (
    <div className={cn('grid grid-cols-3', compact ? 'gap-1.5' : 'gap-2', fillHeight && 'min-h-0 flex-1 auto-rows-fr')} data-no-swipe>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
        <button key={d} type="button" className={keyCls} onClick={() => appendDigit(d)}>
          {d}
        </button>
      ))}
      {allowDecimal ? (
        <button type="button" className={keyCls} onClick={() => appendDigit('.')} aria-label=".">
          .
        </button>
      ) : (
        <button type="button" className={cn(keyCls, 'text-xs')} onClick={clear}>
          {t.common.clear}
        </button>
      )}
      <button type="button" className={keyCls} onClick={() => appendDigit('0')}>
        0
      </button>
      <button
        type="button"
        className={keyCls}
        onClick={backspace}
        aria-label={t.focus.backspace}
        title={t.focus.backspace}
      >
        <Delete size={compact ? 15 : 17} />
      </button>

      {!hideSubmit && (allowSign ? (
        <>
          <button
            type="button"
            className={keyCls}
            onClick={toggleSign}
            aria-label="±"
            aria-pressed={value.startsWith('-')}
          >
            ±
          </button>
          {allowDecimal ? (
            <>
              <button type="button" className={cn(keyCls, 'col-span-2 text-xs')} onClick={clear}>
                {t.common.clear}
              </button>
              <button
                type="button"
                data-variant="solid"
                data-tone={tone}
                className={cn(submitBtnCls, 'col-span-3')}
                onClick={onSubmit}
              >
                <Check size={compact ? 14 : 16} strokeWidth={3} />
                {submitLabel ?? t.focus.enter}
              </button>
            </>
          ) : (
            <button
              type="button"
              data-variant="solid"
              data-tone={tone}
              className={cn(submitBtnCls, 'col-span-2')}
              onClick={onSubmit}
            >
              <Check size={compact ? 14 : 16} strokeWidth={3} />
              {submitLabel ?? t.focus.enter}
            </button>
          )}
        </>
      ) : (
        <>
          {allowDecimal && (
            <button type="button" className={cn(keyCls, 'text-xs')} onClick={clear}>
              {t.common.clear}
            </button>
          )}
          <button
            type="button"
            data-variant="solid"
            data-tone={tone}
            className={cn(
              submitBtnCls,
              allowDecimal ? 'col-span-2' : 'col-span-3',
            )}
            onClick={onSubmit}
          >
            <Check size={compact ? 14 : 16} strokeWidth={3} />
            {submitLabel ?? t.focus.enter}
          </button>
        </>
      ))}
    </div>
  );
}
