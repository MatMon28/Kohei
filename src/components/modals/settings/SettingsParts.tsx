import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import { SwitchVisual } from '../../common/Controls';

/**
 * Kakcal-parity Settings building blocks, using strictly Kohei semantic tokens and `data-tone`.
 */
export function SettingsSection({
  icon,
  tone,
  title,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  children,
}: {
  icon: ReactNode;
  tone: string;
  title: string;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const toggle = () => {
    const next = !open;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  return (
    <section className="kh-card overflow-hidden">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span data-tone={tone} data-tone-ink className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" aria-hidden="true">
            {icon}
          </span>
          <span className="truncate text-xs font-extrabold uppercase tracking-wider text-ink">{title}</span>
        </span>
        <ChevronDown
          size={18}
          className={cn('flex-none text-muted transition-transform duration-300', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      <div className="kh-collapse" data-open={open ? 'true' : undefined}>
        <div inert={!open || undefined}>
          <div className="space-y-2.5 px-3.5 pb-3.5 pt-1">{children}</div>
        </div>
      </div>
    </section>
  );
}

export function SubSection({
  title,
  hint,
  icon,
  defaultOpen = true,
  children,
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="kh-inner overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon && <span className="flex-none text-muted" aria-hidden="true">{icon}</span>}
          <span className="truncate text-[11px] font-extrabold uppercase tracking-wider text-muted">{title}</span>
        </span>
        <ChevronDown
          size={15}
          className={cn('flex-none text-muted transition-transform duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      <div className="kh-collapse" data-open={open ? 'true' : undefined}>
        <div inert={!open || undefined}>
          <div className="space-y-2 border-t border-line px-3 pb-3 pt-2.5">
            {hint && <p className="text-[11px] font-medium leading-snug text-muted">{hint}</p>}
            <div className="space-y-1.5">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ToggleRow({
  icon,
  tone,
  title,
  description,
  on,
  disabled = false,
  onToggle,
}: {
  icon: ReactNode;
  tone: string;
  title: string;
  description?: string;
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={title}
      disabled={disabled}
      onClick={onToggle}
      className="pressable flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-inset px-3 py-2.5 text-left transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span data-tone={tone} data-tone-ink className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" aria-hidden="true">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-extrabold leading-tight text-ink">{title}</span>
          {description && <span className="mt-0.5 block text-[11px] font-medium leading-snug text-muted">{description}</span>}
        </span>
      </span>
      <SwitchVisual on={on} />
    </button>
  );
}

export function ActionRow({
  icon,
  tone,
  title,
  description,
  disabled = false,
  onClick,
  trailing,
}: {
  icon: ReactNode;
  tone: string;
  title: string;
  description?: string;
  disabled?: boolean;
  onClick: () => void;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="pressable flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-inset px-3 py-2.5 text-left transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span data-tone={tone} data-tone-ink className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" aria-hidden="true">
          {icon}
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-extrabold leading-tight text-ink">{title}</span>
          {description && <span className="mt-0.5 block text-[11px] font-medium leading-snug text-muted">{description}</span>}
        </span>
      </span>
      {trailing}
    </button>
  );
}
