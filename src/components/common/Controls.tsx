import { Check, Minus, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEventHandler,
  type HTMLAttributes,
  type KeyboardEventHandler,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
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
export function Segmented<T extends string>({ value, options, onChange, label, onTile, uniform, tone, variant = 'default', role = 'group', className }: {
  value: T;
  options: Array<{ value: T; label: ReactNode; ariaLabel?: string; title?: string; holdLabel?: string; className?: string }>;
  onChange: (value: T) => void;
  label: string;
  onTile?: boolean;
  uniform?: boolean;
  tone?: string;
  variant?: 'default' | 'pill';
  role?: 'group' | 'radiogroup';
  className?: string;
}) {
  const itemRole = role === 'radiogroup' ? 'radio' : undefined;
  return (
    <div
      role={role}
      aria-label={label}
      className={cn('kh-seg', className)}
      data-on-tile={onTile ? 'true' : undefined}
      data-uniform={uniform ? 'true' : undefined}
      data-tone={tone}
      data-variant={variant === 'pill' ? 'pill' : undefined}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={itemRole}
            aria-checked={itemRole ? active : undefined}
            aria-pressed={active}
            aria-label={option.ariaLabel}
            title={option.title}
            data-toggle-hold-label={option.holdLabel}
            className={option.className}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Inline From / To date-picker pills for custom date range selection. */
export function DateRangePills({
  from, to, max, fromLabel, toLabel, onFromChange, onToChange, className,
}: {
  from: string; to: string; max?: string; fromLabel: string; toLabel: string;
  onFromChange: (value: string) => void; onToChange: (value: string) => void; className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center justify-center gap-2', className)}>
      <span className="text-xs font-bold text-muted">{fromLabel}</span>
      <label className="kh-date-pill">
        <input type="date" value={from} max={max} onChange={(e) => onFromChange(e.target.value)} aria-label={fromLabel} />
      </label>
      <span className="text-xs font-bold text-muted">{toLabel}</span>
      <label className="kh-date-pill">
        <input type="date" value={to} max={max} onChange={(e) => onToChange(e.target.value)} aria-label={toLabel} />
      </label>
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

const STEPPER_HOLD_DELAY_MS = 360;
const STEPPER_SLOW_MS = 110;
const STEPPER_FAST_MS = 55;
const STEPPER_ACCEL_TICKS = 6;
const STEPPER_SLIDE_TOLERANCE_PX = 4;
const STEPPER_CLICK_SUPPRESS_MS = 400;

interface StepperHoldState {
  pointerId: number | undefined;
  pointerType: string;
  delayTimer: ReturnType<typeof setTimeout> | null;
  tickTimer: ReturnType<typeof setTimeout> | null;
  ticks: number;
  el: HTMLButtonElement;
  cleanupWindow: () => void;
}

function StepperButton({
  dir,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
  compact,
  ariaLabel,
  children,
}: {
  dir: -1 | 1;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  disabled: boolean;
  compact?: boolean;
  ariaLabel: string;
  children: ReactNode;
}) {
  const latestRef = useRef({ value, min, max, step, onChange });
  useLayoutEffect(() => {
    latestRef.current = { value, min, max, step, onChange };
  }, [value, min, max, step, onChange]);

  const holdRef = useRef<StepperHoldState | null>(null);
  const suppressNextClickRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSuppressClick = useCallback(() => {
    if (suppressTimerRef.current !== null) {
      clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
    suppressNextClickRef.current = false;
  }, []);

  const armSuppressClick = useCallback(() => {
    clearSuppressClick();
    suppressNextClickRef.current = true;
    suppressTimerRef.current = setTimeout(() => {
      suppressNextClickRef.current = false;
      suppressTimerRef.current = null;
    }, STEPPER_CLICK_SUPPRESS_MS);
  }, [clearSuppressClick]);

  const stopHold = useCallback(() => {
    const h = holdRef.current;
    if (!h) return;
    holdRef.current = null;
    if (h.delayTimer !== null) clearTimeout(h.delayTimer);
    if (h.tickTimer !== null) clearTimeout(h.tickTimer);
    h.cleanupWindow();
  }, []);

  useEffect(() => () => {
    stopHold();
    clearSuppressClick();
  }, [stopHold, clearSuppressClick]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.isPrimary === false) return;
    if (typeof e.button === 'number' && e.button !== 0) return;
    const el = e.currentTarget;
    if (el.disabled) return;

    clearSuppressClick();
    stopHold();

    const pointerId = typeof e.pointerId === 'number' ? e.pointerId : undefined;
    const pointerType = e.pointerType || 'mouse';

    const onWindowPointerMove = (ev: PointerEvent) => {
      const active = holdRef.current;
      if (!active) return;
      if (typeof ev.pointerId === 'number' && active.pointerId !== undefined && ev.pointerId !== active.pointerId) return;
      if (!active.el.isConnected) {
        stopHold();
        return;
      }
      const r = active.el.getBoundingClientRect();
      const inside =
        ev.clientX >= r.left - STEPPER_SLIDE_TOLERANCE_PX &&
        ev.clientX <= r.right + STEPPER_SLIDE_TOLERANCE_PX &&
        ev.clientY >= r.top - STEPPER_SLIDE_TOLERANCE_PX &&
        ev.clientY <= r.bottom + STEPPER_SLIDE_TOLERANCE_PX;
      if (!inside) stopHold();
    };

    const onWindowPointerEnd = (ev: PointerEvent) => {
      const active = holdRef.current;
      if (!active) return;
      if (typeof ev.pointerId === 'number' && active.pointerId !== undefined && ev.pointerId !== active.pointerId) return;
      stopHold();
    };

    const onWindowBlur = () => {
      stopHold();
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', onWindowBlur);

    const hold: StepperHoldState = {
      pointerId,
      pointerType,
      delayTimer: null,
      tickTimer: null,
      ticks: 0,
      el,
      cleanupWindow: () => {
        window.removeEventListener('pointermove', onWindowPointerMove);
        window.removeEventListener('pointerup', onWindowPointerEnd);
        window.removeEventListener('pointercancel', onWindowPointerEnd);
        window.removeEventListener('blur', onWindowBlur);
      },
    };
    holdRef.current = hold;

    const runStep = (): boolean => {
      const { value: cur, min: curMin, max: curMax, step: curStep, onChange: emit } = latestRef.current;
      const next = Math.max(curMin, Math.min(curMax, cur + dir * curStep));
      if (next === cur) {
        stopHold();
        return false;
      }
      armSuppressClick();
      latestRef.current.value = next;
      emit(next);
      const canContinue = dir === 1 ? next < curMax : next > curMin;
      if (!canContinue) stopHold();
      return canContinue;
    };

    const scheduleTick = () => {
      if (holdRef.current !== hold) return;
      const interval = hold.ticks < STEPPER_ACCEL_TICKS ? STEPPER_SLOW_MS : STEPPER_FAST_MS;
      hold.tickTimer = setTimeout(() => {
        hold.tickTimer = null;
        if (holdRef.current !== hold) return;
        hold.ticks += 1;
        if (runStep()) scheduleTick();
      }, interval);
    };

    hold.delayTimer = setTimeout(() => {
      hold.delayTimer = null;
      if (holdRef.current !== hold) return;
      hold.ticks = 1;
      if (runStep()) scheduleTick();
    }, STEPPER_HOLD_DELAY_MS);
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const active = holdRef.current;
    if (!active) return;
    if (typeof e.pointerId === 'number' && active.pointerId !== undefined && e.pointerId !== active.pointerId) return;
    stopHold();
  };

  const handleClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (e.detail !== 0 && suppressNextClickRef.current) {
      clearSuppressClick();
      return;
    }
    const { value: cur, min: curMin, max: curMax, step: curStep, onChange: emit } = latestRef.current;
    emit(Math.max(curMin, Math.min(curMax, cur + dir * curStep)));
  };

  const handleContextMenu = (e: ReactMouseEvent<HTMLButtonElement>) => {
    const active = holdRef.current;
    if (active && active.pointerType !== 'mouse') {
      e.preventDefault();
    }
  };

  return (
    <button
      type="button"
      className={cn('kh-mini-btn pressable', compact && '!size-7')}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      onContextMenu={handleContextMenu}
      onClick={handleClick}
      disabled={disabled}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}

/** − value + stepper for durations and counts. Supports press-and-hold auto-repeat. */
export function Stepper({ value, onChange, step = 1, min = 0, max = 999, suffix, displayValue, label, compact }: {
  value: number; onChange: (value: number) => void; step?: number; min?: number; max?: number; suffix?: string; displayValue?: ReactNode; label: string; compact?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-1 rounded-full bg-inset p-1">
      <StepperButton dir={-1} value={value} min={min} max={max} step={step} onChange={onChange} disabled={value <= min} compact={compact} ariaLabel={`−${step}`}>
        <Minus size={compact ? 13 : 16} strokeWidth={2.5} />
      </StepperButton>
      <span className={cn('text-center font-extrabold tabular-nums', compact ? 'min-w-[3.25rem] px-1 text-xs' : 'min-w-[3.75rem] text-[0.9375rem]')}>
        {displayValue ?? value}{suffix ? <span className={cn('ml-1 font-bold text-muted', compact ? 'text-[10px]' : 'text-xs')}>{suffix}</span> : null}
      </span>
      <StepperButton dir={1} value={value} min={min} max={max} step={step} onChange={onChange} disabled={value >= max} compact={compact} ariaLabel={`+${step}`}>
        <Plus size={compact ? 13 : 16} strokeWidth={2.5} />
      </StepperButton>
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

/** Toggleable Filter icon button. */
export function FilterToggleButton({
  open,
  onToggle,
  activeCount: _activeCount,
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
      data-toggle-hold-label={label}
      className={cn(
        'kh-icon-btn pressable relative flex-none border border-line bg-card',
        className,
      )}
    >
      <SlidersHorizontal size={17} />
    </button>
  );
}

/** Shared search input with leading magnifying glass and optional clear button. */
export function SearchInput({
  value,
  onChange,
  onClear,
  clearLabel,
  placeholder,
  ariaLabel,
  inputRef,
  size,
  className,
  inputClassName,
  onKeyDown,
  onFocus,
  onBlur,
  autoFocus,
  autoComplete,
  enterKeyHint,
  tabIndex,
  type = 'search',
}: {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  clearLabel?: string;
  placeholder?: string;
  ariaLabel?: string;
  inputRef?: Ref<HTMLInputElement>;
  size?: 'sm';
  className?: string;
  inputClassName?: string;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
  onFocus?: FocusEventHandler<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  autoFocus?: boolean;
  autoComplete?: string;
  enterKeyHint?: HTMLAttributes<HTMLInputElement>['enterKeyHint'];
  tabIndex?: number;
  type?: 'search' | 'text';
}) {
  return (
    <div className={cn('relative', className)}>
      <Search
        size={size === 'sm' ? 14 : 16}
        className={cn('pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted', size === 'sm' ? 'left-3' : 'left-3.5')}
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type={type}
        className={cn(
          'kh-input w-full',
          size === 'sm' ? '!min-h-9 !pl-8 !text-xs' : '!pl-10',
          onClear && value ? (size === 'sm' ? '!pr-8' : '!pr-10') : undefined,
          inputClassName,
        )}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        enterKeyHint={enterKeyHint}
        tabIndex={tabIndex}
      />
      {onClear && value && (
        <button
          type="button"
          className={cn(
            'kh-mini-btn pressable absolute top-1/2 -translate-y-1/2',
            size === 'sm' ? 'right-1.5 !size-6' : 'right-2 !size-7',
          )}
          onClick={onClear}
          aria-label={clearLabel ?? 'Clear'}
          tabIndex={tabIndex}
        >
          <X size={size === 'sm' ? 13 : 14} />
        </button>
      )}
    </div>
  );
}

/** Shared checklist row with a square check indicator, title, optional description, and trailing badge. */
export function CheckboxRow({
  checked,
  onToggle,
  label,
  description,
  badge,
  disabled,
  truncate,
}: {
  checked: boolean;
  onToggle: () => void;
  label: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  truncate?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'pressable flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 text-left transition-colors',
        disabled
          ? 'cursor-not-allowed border-line bg-inset opacity-45'
          : checked
            ? 'border-ink bg-inset'
            : 'border-line bg-inset/70 hover:bg-hover',
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-5 shrink-0 place-items-center rounded-md border',
            checked ? 'border-ink bg-ink text-on-ink' : 'border-line bg-card',
          )}
        >
          {checked && <Check size={12} strokeWidth={3} />}
        </span>
        <span className="min-w-0">
          <span className={cn('block text-xs font-extrabold text-ink', truncate && 'truncate')}>{label}</span>
          {description && (
            <span className={cn('block text-[11px] font-medium leading-snug text-muted', truncate && 'truncate')}>
              {description}
            </span>
          )}
        </span>
      </span>
      {badge}
    </button>
  );
}

/** Corner counter badge or live status dot overlaid on a `relative` icon button. */
export function IconCornerBadge({
  badge,
  dot,
  tone,
  dotVariant = 'ok',
}: {
  badge?: string | number;
  dot?: boolean;
  tone: string;
  dotVariant?: 'ok' | 'tone';
}): ReactElement | null {
  if (badge !== undefined) {
    return (
      <span
        aria-hidden="true"
        data-tone={tone}
        data-tone-ink
        className="pointer-events-none absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-tone px-1 text-[10px] font-extrabold leading-4 text-tone-ink ring-2 ring-card tabular-nums"
      >
        {badge}
      </span>
    );
  }
  if (dot) {
    return (
      <span
        aria-hidden="true"
        data-tone={dotVariant === 'ok' ? 'OK' : tone}
        className={cn(
          'pointer-events-none absolute right-1 top-1 size-2 rounded-full ring-2 ring-card',
          dotVariant === 'ok' ? 'bg-ok-accent' : 'bg-tone-accent',
        )}
      />
    );
  }
  return null;
}
