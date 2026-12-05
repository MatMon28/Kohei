import { Minus, Plus, SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Rating } from '../../types';
import { cn } from '../../utils/cn';
import { parseNum } from '../../utils/search';

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <span className="kh-label">{label}{hint ? <em> · {hint}</em> : null}</span>
      {children}
    </div>
  );
}

/** Segmented control. `onTile` tints it with the surrounding tile's tone instead of the neutral ink. */
export function Segmented<T extends string>({ value, options, onChange, label, onTile, uniform, className }: {
  value: T; options: Array<{ value: T; label: ReactNode }>; onChange: (value: T) => void; label: string; onTile?: boolean; uniform?: boolean; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('kh-seg', className)} data-on-tile={onTile ? 'true' : undefined} data-uniform={uniform ? 'true' : undefined}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Single-choice chips where tapping the selected chip clears it (every such field is optional). */
export function ChipChoice<T extends string>({ value, options, onChange, label, tone }: {
  value: T | undefined; options: Array<{ value: T; label: string }>; onChange: (value: T | undefined) => void; label: string; tone?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button key={option.value} type="button" className="kh-chip pressable" data-tone={tone} aria-pressed={option.value === value}
          onClick={() => onChange(option.value === value ? undefined : option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function ChipMulti<T extends string>({ values, options, onChange, label, tone }: {
  values: T[]; options: Array<{ value: T; label: ReactNode; tone?: string }>; onChange: (values: T[]) => void; label: string; tone?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const on = values.includes(option.value);
        return (
          <button key={option.value} type="button" className="kh-chip pressable" data-tone={option.tone ?? tone} aria-pressed={on}
            onClick={() => onChange(on ? values.filter((value) => value !== option.value) : [...values, option.value])}>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** 1-5 rating. Tapping the selected value clears it. */
export function RatingPicker({ value, onChange, label, tone }: { value: Rating | undefined; onChange: (value: Rating | undefined) => void; label: string; tone?: string }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1.5">
      {([1, 2, 3, 4, 5] as Rating[]).map((n) => (
        <button key={n} type="button" className="kh-rate pressable" data-tone={tone} aria-pressed={value === n}
          onClick={() => onChange(value === n ? undefined : n)}>{n}</button>
      ))}
    </div>
  );
}

export function SwitchVisual({ on }: { on: boolean }) {
  return <span aria-hidden="true" className="kh-switch flex-none" data-checked={on ? 'true' : undefined} />;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="kh-switch" onClick={() => onChange(!checked)} />;
}

/** Row with a label on the left and a switch on the right. */
export function SwitchRow({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <div className="font-bold text-[0.9375rem]">{label}</div>
        {hint && <div className="text-xs text-muted mt-0.5 leading-snug">{hint}</div>}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
    </div>
  );
}

/**
 * Numeric text field that accepts "13,45" and "13.45" (Italian decimal comma). Empty = undefined.
 * It keeps the typed text while the parsed value matches, so "13." is not rewritten under the cursor.
 */
export function NumField({ value, onChange, placeholder, suffix, size, ariaLabel, signed, className }: {
  value: number | undefined; onChange: (value: number | undefined) => void; placeholder?: string; suffix?: string;
  size?: 'sm'; ariaLabel?: string; signed?: boolean; className?: string;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    // The value changed from outside (auto-calculated final, reset): show it unless it is what was typed.
    setSeen(value);
    if (parseNum(text) !== value) setText(value === undefined ? '' : String(value));
  }
  return (
    <div className={cn('relative', className)}>
      <input type="text" inputMode={signed ? 'text' : 'decimal'} autoComplete="off" className={cn('kh-input tabular-nums', suffix && 'pr-10')} data-size={size}
        value={text} placeholder={placeholder} aria-label={ariaLabel}
        onChange={(event) => {
          const next = event.target.value.replace(signed ? /[^0-9.,+-]/g : /[^0-9.,]/g, '');
          setText(next);
          const parsed = parseNum(next);
          setSeen(parsed);
          onChange(parsed);
        }} />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted">{suffix}</span>}
    </div>
  );
}

/** − value + stepper for durations and counts. */
export function Stepper({ value, onChange, step = 1, min = 0, max = 999, suffix, label }: {
  value: number; onChange: (value: number) => void; step?: number; min?: number; max?: number; suffix?: string; label: string;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-1 rounded-full bg-inset p-1">
      <button type="button" className="kh-mini-btn pressable" onClick={() => onChange(clamp(value - step))} disabled={value <= min} aria-label={`−${step}`}><Minus size={16} strokeWidth={2.5} /></button>
      <span className="min-w-[3.75rem] text-center font-extrabold tabular-nums text-[0.9375rem]">{value}{suffix ? <span className="ml-1 text-xs font-bold text-muted">{suffix}</span> : null}</span>
      <button type="button" className="kh-mini-btn pressable" onClick={() => onChange(clamp(value + step))} disabled={value >= max} aria-label={`+${step}`}><Plus size={16} strokeWidth={2.5} /></button>
    </div>
  );
}

/** ✓ / ✗ badge. */
export function Mark({ ok, size, selected, className }: { ok: boolean; size?: 'xs' | 'lg'; selected?: boolean; className?: string }) {
  const px = size === 'xs' ? 10 : size === 'lg' ? 20 : 14;
  return (
    <span className={cn('kh-mark', className)} data-tone={ok ? 'OK' : 'FAIL'} data-size={size} data-selected={selected ? 'true' : undefined}>
      <svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {ok ? <path d="M20 6 9 17l-5-5" /> : <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>}
      </svg>
    </span>
  );
}

/** Toggleable Filter icon button with an active-count badge. */
export function FilterToggleButton({
  open,
  onToggle,
  activeCount = 0,
  label,
  className,
}: {
  open: boolean;
  onToggle: () => void;
  activeCount?: number;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={label}
      title={label}
      data-tone={activeCount > 0 ? 'PB' : undefined}
      className={cn(
        'kh-icon-btn pressable relative flex-none border border-line bg-card',
        open && 'ring-2 ring-tone-border',
        className,
      )}
    >
      <SlidersHorizontal size={17} />
      {activeCount > 0 && (
        <span
          className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-tone-accent px-1 text-[10px] font-extrabold leading-none text-on-ink"
          data-tone="PB"
        >
          {activeCount}
        </span>
      )}
    </button>
  );
}
