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
  children,
}: {
  icon: ReactNode;
  tone: string;
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="kh-card overflow-hidden bg-inset/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span data-tone={tone} className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" aria-hidden="true">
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
          <div className="space-y-5 px-4 pb-4 pt-1">{children}</div>
        </div>
      </div>
    </section>
  );
}

export function SubSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div>
        <span className="block text-[11px] font-extrabold uppercase tracking-wider text-muted">{title}</span>
        {hint && <p className="mt-0.5 text-[11px] font-medium leading-snug text-muted">{hint}</p>}
      </div>
      <div className="space-y-1.5">{children}</div>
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
        <span data-tone={tone} className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" aria-hidden="true">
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
        <span data-tone={tone} className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink" aria-hidden="true">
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
