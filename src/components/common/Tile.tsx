import { ChevronDown, Plus } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useAppState } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { toggleTileExpanded, useTileExpanded } from '../../utils/expandedStore';
import { Collapse } from './Collapse';

interface TileProps {
  /** `data-tone` value: an apparatus id, `COND` or `DAILY`. */
  tone: string;
  icon: ReactNode;
  /** Event / section title shown on the tile. */
  code: string;
  /** Full name for assistive tech. */
  label: string;
  summary?: ReactNode;
  /** Compact summary used when `compact && !expanded` (2-column grid mode). */
  compactSummary?: ReactNode;
  /** Enables 2-column grid behaviour (`col-span-1` collapsed, `col-span-2` expanded). */
  compact?: boolean;
  /** When true, header stays tinted with `tone` while expanded body uses neutral card surface. */
  neutralBody?: boolean;
  expanded: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  addLabel?: string;
  children: ReactNode;
  id?: string;
}

/**
 * The app-wide expandable row: compressed by default, expands inline on tap.
 * `+` sits directly next to the expand chevron on the right.
 */
export function Tile({
  tone, icon, code, label, summary, compactSummary, compact = false, neutralBody = false, expanded, onToggle, onAdd, addLabel, children, id,
}: TileProps) {
  const { t } = useAppState();
  const isHalf = compact && !expanded;
  return (
    <section
      id={id}
      data-tone={tone}
      data-neutral-body={neutralBody ? 'true' : undefined}
      className={cn(
        'kh-tile w-full',
        compact && (expanded ? 'col-span-2' : 'col-span-1'),
      )}
      aria-label={label}
    >
      <div className={cn('flex items-center', isHalf ? 'min-h-[3.75rem] gap-0.5 pl-2 pr-1' : 'min-h-[4.25rem] gap-1 pl-3 pr-2')}>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className={cn('flex flex-1 min-w-0 items-center text-left rounded-2xl', isHalf ? 'gap-1.5 py-2.5' : 'gap-3 py-3')}
        >
          <span className="kh-tile-icon" data-tone-ink>{icon}</span>
          {isHalf ? (
            <span className="min-w-0 flex-1 truncate text-xs font-extrabold leading-tight tabular-nums" data-tone-ink>
              {compactSummary ?? summary}
            </span>
          ) : (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.0625rem] font-extrabold leading-tight tracking-tight" data-tone-ink>{code}</span>
              {summary !== undefined && summary !== null && summary !== '' && (
                <span className="mt-0.5 block text-[0.8125rem] font-semibold leading-tight tabular-nums">{summary}</span>
              )}
            </span>
          )}
        </button>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className={cn('kh-tile-btn pressable', isHalf && '!size-7')}
            aria-label={addLabel ?? t.common.add}
            title={addLabel ?? t.common.add}
          >
            <Plus size={isHalf ? 15 : 18} strokeWidth={2.4} />
          </button>
        )}
        <span
          aria-hidden="true"
          onClick={onToggle}
          className={cn('kh-tile-btn kh-tile-chevron pressable cursor-pointer', isHalf && '!size-7')}
        >
          <ChevronDown size={isHalf ? 15 : 18} strokeWidth={2.2} className={cn('transition-transform duration-200', expanded && 'rotate-180')} />
        </span>
      </div>
      <Collapse open={expanded}>
        {neutralBody ? (
          <div className="px-2.5 pb-2.5 sm:px-3 sm:pb-3">
            <div className="kh-tile-neutral-body p-2.5 sm:p-3">
              {children}
            </div>
          </div>
        ) : (
          <div className="px-2.5 pb-2.5 sm:px-3 sm:pb-3">
            {children}
          </div>
        )}
      </Collapse>
    </section>
  );
}

export function StoredTile({
  tileKey,
  ...props
}: Omit<TileProps, 'expanded' | 'onToggle'> & { tileKey: string }) {
  const expanded = useTileExpanded(tileKey);
  return <Tile {...props} expanded={expanded} onToggle={() => toggleTileExpanded(tileKey)} />;
}

/** A row inside an expanded tile or card that itself expands (routine, skill, attempt group, day). */
export function ExpandRow({ header, trailing, open, onToggle, expandable = true, children, className }: {
  header: ReactNode; trailing?: ReactNode; open: boolean; onToggle: () => void; expandable?: boolean; children: ReactNode; className?: string;
}) {
  return (
    <div className={cn('kh-inner', className)}>
      <div className="flex items-center gap-1.5 pl-3 pr-2 min-h-[3.5rem]">
        {expandable ? (
          <button type="button" onClick={onToggle} aria-expanded={open} className="flex flex-1 min-w-0 items-center gap-2.5 py-2 text-left">
            {header}
          </button>
        ) : (
          <div className="flex flex-1 min-w-0 items-center gap-2.5 py-2 text-left">
            {header}
          </div>
        )}
        {trailing}
        {expandable && (
          <span
            aria-hidden="true"
            onClick={onToggle}
            className="kh-mini-btn pressable cursor-pointer"
          >
            <ChevronDown size={14} className={cn('text-muted/60 transition-transform duration-200', open && 'rotate-180')} />
          </span>
        )}
      </div>
      {expandable && (
        <Collapse open={open}>
          <div className="px-3 pb-3">{children}</div>
        </Collapse>
      )}
    </div>
  );
}

export function EmptyHint({
  children,
  action,
  variant = 'plain',
}: {
  children: ReactNode;
  action?: ReactNode;
  variant?: 'plain' | 'inset';
}): ReactElement {
  if (variant === 'inset') {
    return (
      <div className="rounded-2xl bg-inset px-3 py-4 text-center">
        <p className="text-[0.8125rem] font-medium text-muted">{children}</p>
        {action && <div className="mt-2.5 flex justify-center">{action}</div>}
      </div>
    );
  }
  return (
    <div className="px-3 py-4 text-center">
      <p className="text-sm font-medium opacity-75">{children}</p>
      {action && <div className="mt-2.5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ArchivedDisclosure({
  label,
  open,
  onToggle,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="pressable flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[color-mix(in_srgb,var(--tone-ink)_10%,transparent)] px-3 py-2 text-[0.8125rem] font-bold text-tone-ink"
      >
        <span>{label}</span>
        <ChevronDown
          size={14}
          className={cn('transition-transform duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      <Collapse open={open}>
        <div className="mt-1.5 space-y-1.5">{children}</div>
      </Collapse>
    </div>
  );
}
