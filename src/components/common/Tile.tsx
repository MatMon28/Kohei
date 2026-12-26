import { ChevronDown, Plus } from 'lucide-react';
import { useRef, type ReactElement, type ReactNode } from 'react';
import { useAppState } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { toggleTileExpanded, useTileExpanded } from '../../utils/expandedStore';
import { useTileCollapseResize } from '../../utils/tileCollapseResize';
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
  /** Enables 2-column grid behaviour (`col-span-1` paired collapsed, `col-span-2` expanded or lone). */
  compact?: boolean;
  /** When true on a `compact` collapsed tile, spans full width (`col-span-2`) as a lone row tile. */
  spanFull?: boolean;
  /** Softer/muted summary treatment when the tile currently has no logged/populated content. */
  empty?: boolean;
  /** When true, header stays tinted with `tone` while expanded body uses neutral card surface. */
  neutralBody?: boolean;
  /** Optional `data-tour-id` attached directly to `<section>` so grid column spans stay intact. */
  tourId?: string;
  expanded: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  addLabel?: string;
  children: ReactNode;
  id?: string;
}

/**
 * The app-wide expandable tile: pairs cleanly in 2-column grids when `compact` is enabled,
 * auto-spans full width when alone (`spanFull`) or expanded, and expands inline on tap.
 * `+` sits directly next to the expand chevron on the top-right / right.
 */
export function Tile({
  tone,
  icon,
  code,
  label,
  summary,
  compactSummary,
  compact = false,
  spanFull = false,
  empty = false,
  neutralBody = false,
  tourId,
  expanded,
  onToggle,
  onAdd,
  addLabel,
  children,
  id,
}: TileProps) {
  const { t } = useAppState();
  const sectionRef = useRef<HTMLElement | null>(null);
  const isGridCard = compact && !expanded && !spanFull;
  const isLoneCollapsed = compact && !expanded && spanFull;
  useTileCollapseResize(sectionRef, { isGridCard, expanded });
  const resolvedCompactSummary = compactSummary ?? summary;
  const hasCompactSummary =
    resolvedCompactSummary !== undefined && resolvedCompactSummary !== null && resolvedCompactSummary !== '';
  const resolvedFullSummary = summary ?? compactSummary;
  const hasFullSummary =
    resolvedFullSummary !== undefined && resolvedFullSummary !== null && resolvedFullSummary !== '';

  return (
    <section
      ref={sectionRef}
      id={id}
      data-tone={tone}
      data-neutral-body={neutralBody ? 'true' : undefined}
      data-compact-layout={isGridCard ? 'grid' : isLoneCollapsed ? 'lone' : undefined}
      data-tour-id={tourId}
      className={cn(
        'kh-tile relative w-full',
        compact && (expanded || spanFull ? 'col-span-2' : 'col-span-1'),
      )}
      aria-label={label}
    >
      {isGridCard ? (
        <div className="relative flex h-full min-h-[6.5rem] flex-col">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={false}
            className="flex flex-1 w-full flex-col justify-between gap-2.5 rounded-[inherit] p-3.5 text-left"
          >
            <span className="flex w-full items-start justify-between gap-1">
              <span className="kh-tile-icon kh-tile-icon-lg" data-tone-ink>{icon}</span>
              <span className={cn('flex-none', onAdd ? 'w-[3.75rem]' : 'w-7')} aria-hidden="true" />
            </span>
            <span className="block w-full min-w-0">
              <span
                className="block truncate text-[0.9375rem] font-extrabold leading-tight tracking-tight"
                data-tone-ink
              >
                {code}
              </span>
              {hasCompactSummary && (
                <span
                  className={cn(
                    'mt-0.5 block truncate text-xs font-semibold leading-tight tabular-nums',
                    empty ? 'opacity-60' : 'opacity-85',
                  )}
                  data-tone-ink
                >
                  {resolvedCompactSummary}
                </span>
              )}
            </span>
          </button>
          <div className="absolute right-2 top-2 flex items-center gap-0.5">
            {onAdd && (
              <button
                type="button"
                data-tile-add=""
                onClick={onAdd}
                className="kh-tile-btn pressable relative z-10 !size-7"
                aria-label={addLabel ?? t.common.add}
                title={addLabel ?? t.common.add}
              >
                <Plus size={16} strokeWidth={2.4} />
              </button>
            )}
            <span
              aria-hidden="true"
              onClick={onToggle}
              className="kh-tile-btn kh-tile-chevron pressable !size-7 cursor-pointer"
            >
              <ChevronDown size={16} strokeWidth={2.2} className="transition-transform duration-200" />
            </span>
          </div>
        </div>
      ) : (
        <div className={cn('flex items-center min-h-[4.25rem] gap-1 pr-2', isLoneCollapsed ? 'pl-3.5' : 'pl-3')}>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="flex flex-1 min-w-0 items-center gap-3 rounded-2xl py-3 text-left"
          >
            <span className={cn('kh-tile-icon', isLoneCollapsed && 'kh-tile-icon-lone')} data-tone-ink>{icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.0625rem] font-extrabold leading-tight tracking-tight" data-tone-ink>{code}</span>
              {hasFullSummary && (
                <span
                  className={cn(
                    'mt-0.5 block text-[0.8125rem] font-semibold leading-tight tabular-nums',
                    isLoneCollapsed && 'truncate',
                    empty && 'opacity-65',
                  )}
                  data-tone-ink
                >
                  {resolvedFullSummary}
                </span>
              )}
            </span>
          </button>
          {onAdd && (
            <button
              type="button"
              data-tile-add=""
              onClick={onAdd}
              className="kh-tile-btn pressable relative z-10"
              aria-label={addLabel ?? t.common.add}
              title={addLabel ?? t.common.add}
            >
              <Plus size={18} strokeWidth={2.4} />
            </button>
          )}
          <span
            aria-hidden="true"
            onClick={onToggle}
            className="kh-tile-btn kh-tile-chevron pressable cursor-pointer"
          >
            <ChevronDown size={18} strokeWidth={2.2} className={cn('transition-transform duration-200', expanded && 'rotate-180')} />
          </span>
        </div>
      )}
      <Collapse open={expanded} instant={isGridCard}>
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
