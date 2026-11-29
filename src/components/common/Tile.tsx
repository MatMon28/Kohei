import { ChevronDown, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { Collapse } from './Collapse';

interface TileProps {
  /** `data-tone` value: an apparatus id, `COND` or `DAILY`. */
  tone: string;
  icon: ReactNode;
  /** Localised short code (FX / CL ...) or a short title. */
  code: string;
  /** Full name for assistive tech (the tile itself shows only the short code). */
  label: string;
  summary?: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  addLabel?: string;
  children: ReactNode;
  id?: string;
  wideCode?: boolean;
}

/**
 * The app-wide full-width expandable row: compressed by default, expands inline on tap.
 * `+` sits directly next to the expand chevron on the right. No progress bars, by design.
 */
export function Tile({ tone, icon, code, label, summary, expanded, onToggle, onAdd, addLabel, children, id, wideCode }: TileProps) {
  const { t } = useApp();
  return (
    <section id={id} data-tone={tone} className="kh-tile w-full" aria-label={label}>
      <div className="flex items-center gap-1 pl-3 pr-2 min-h-[4.25rem]">
        <button type="button" onClick={onToggle} aria-expanded={expanded}
          className="flex flex-1 min-w-0 items-center gap-3 py-3 text-left rounded-2xl">
          <span className="kh-tile-icon" data-tone-ink>{icon}</span>
          {wideCode ? (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.0625rem] font-extrabold leading-tight tracking-tight" data-tone-ink>{code}</span>
              <span className="mt-0.5 block text-[0.8125rem] font-semibold leading-tight tabular-nums">{summary}</span>
            </span>
          ) : (
            <>
              <span className="w-[2.6rem] flex-none text-[1.375rem] font-extrabold leading-none tracking-tight" title={label} data-tone-ink>{code}</span>
              <span className="min-w-0 flex-1 text-[0.8125rem] font-semibold leading-tight tabular-nums">{summary}</span>
            </>
          )}
        </button>
        {onAdd && (
          <button type="button" onClick={onAdd} className="kh-tile-btn pressable" aria-label={addLabel ?? t.common.add} title={addLabel ?? t.common.add}>
            <Plus size={22} strokeWidth={2.5} />
          </button>
        )}
        <button type="button" onClick={onToggle} className="kh-tile-btn pressable" aria-label={expanded ? t.common.collapse : t.common.expand} aria-expanded={expanded}>
          <ChevronDown size={22} strokeWidth={2.5} className={cn('transition-transform duration-200', expanded && 'rotate-180')} />
        </button>
      </div>
      <Collapse open={expanded}>
        <div className="px-2.5 pb-2.5 sm:px-3 sm:pb-3">{children}</div>
      </Collapse>
    </section>
  );
}

/** A row inside an expanded tile or card that itself expands (routine, skill, attempt group, day). */
export function ExpandRow({ header, trailing, open, onToggle, children, className }: {
  header: ReactNode; trailing?: ReactNode; open: boolean; onToggle: () => void; children: ReactNode; className?: string;
}) {
  return (
    <div className={cn('kh-inner', className)}>
      <div className="flex items-center gap-1.5 pl-3 pr-2 min-h-[3.5rem]">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex flex-1 min-w-0 items-center gap-2.5 py-2 text-left">
          {header}
          <ChevronDown size={16} className={cn('flex-none text-muted transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
        </button>
        {trailing}
      </div>
      <Collapse open={open}>
        <div className="px-3 pb-3">{children}</div>
      </Collapse>
    </div>
  );
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return <p className="px-3 py-4 text-center text-sm font-medium opacity-75">{children}</p>;
}
