import { ChevronDown, GripVertical, Plus, X } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import { usePointerReorder } from '../../../utils/usePointerReorder';
import { Collapse } from '../../common/Collapse';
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
      <Collapse open={open} keepMounted scrollAlign="top">
        <div className="space-y-2.5 px-3.5 pb-3.5 pt-1">{children}</div>
      </Collapse>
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
      <Collapse open={open} keepMounted scrollAlign="top">
        <div className="space-y-2 border-t border-line px-3 pb-3 pt-2.5">
          {hint && <p className="text-[11px] font-medium leading-snug text-muted">{hint}</p>}
          <div className="space-y-1.5">{children}</div>
        </div>
      </Collapse>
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

export interface DockEditorItem<T extends string> {
  id: T;
  label: string;
  tone: string;
  icon: ReactNode;
  chipIcon?: ReactNode;
}

export function DockReorderEditor<T extends string>({
  items,
  available,
  maxItems,
  dragLabel,
  removeLabel,
  fullLabel,
  resetLabel,
  onReorder,
  onRemove,
  onAdd,
  onReset,
}: {
  items: DockEditorItem<T>[];
  available: DockEditorItem<T>[];
  maxItems: number;
  dragLabel: string;
  removeLabel: string;
  fullLabel: string;
  resetLabel: string;
  onReorder: (from: number, to: number) => void;
  onRemove: (id: T) => void;
  onAdd: (id: T) => void;
  onReset: () => void;
}): ReactElement {
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(items.length, onReorder);

  return (
    <>
      <ol className="space-y-1.5">
        {items.map((item, index) => {
          const dragging = dragIndex === index;
          return (
            <li
              key={item.id}
              ref={registerRow(index)}
              {...getRowDragProps(index)}
              className={cn(
                'flex items-center gap-1.5 rounded-2xl bg-inset p-1.5 transition-shadow',
                dragging && 'shadow-lg ring-2 ring-tone-border',
              )}
            >
              <button
                type="button"
                className="kh-mini-btn !size-8 cursor-grab active:cursor-grabbing text-muted"
                aria-label={`${dragLabel}: ${item.label}`}
                title={dragLabel}
                {...getHandleProps(index)}
              >
                <GripVertical size={15} />
              </button>
              <span
                data-tone={item.tone}
                data-tone-ink
                className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink shadow-[inset_0_0_0_var(--tile-border-width)_var(--tone-border)]"
              >
                {item.icon}
              </span>
              <span className="min-w-0 flex-1 break-words whitespace-normal text-xs font-extrabold leading-snug">
                {item.label}
              </span>
              <button
                type="button"
                className="kh-mini-btn pressable !size-8"
                disabled={items.length <= 1}
                onClick={() => onRemove(item.id)}
                aria-label={`${removeLabel}: ${item.label}`}
                title={removeLabel}
              >
                <X size={15} />
              </button>
            </li>
          );
        })}
      </ol>

      {available.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {available.map((item) => (
            <button
              key={item.id}
              type="button"
              className="kh-chip pressable"
              data-tone={item.tone}
              disabled={items.length >= maxItems}
              title={items.length >= maxItems ? fullLabel : undefined}
              onClick={() => {
                if (items.length < maxItems) onAdd(item.id);
              }}
            >
              <Plus size={13} strokeWidth={2.8} /> {item.chipIcon ?? item.icon} {item.label}
            </button>
          ))}
        </div>
      )}

      {items.length >= maxItems && available.length > 0 && (
        <p className="text-xs font-medium text-muted">{fullLabel}</p>
      )}

      <button type="button" className="kh-btn pressable" data-size="sm" onClick={onReset}>
        {resetLabel}
      </button>
    </>
  );
}

export function VisibilityTileButton({
  active,
  tone,
  icon,
  label,
  onToggle,
}: {
  active: boolean;
  tone: string;
  icon: ReactNode;
  label: string;
  onToggle: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      data-tone={active ? tone : undefined}
      aria-pressed={active}
      onClick={onToggle}
      className={cn(
        'pressable flex flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
        active
          ? 'border-tone-border bg-tone text-tone-ink'
          : 'border-line bg-inset text-muted opacity-65 hover:bg-hover',
      )}
    >
      <span data-tone-ink={active ? '' : undefined}>{icon}</span>
      <span className="line-clamp-2 text-[11px] font-extrabold leading-tight">{label}</span>
    </button>
  );
}
