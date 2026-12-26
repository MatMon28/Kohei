import { ArrowRight, ChevronDown, Copy, Plus, X } from 'lucide-react';
import type { JSX, ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus, PlanBlockTapBehavior, PrepCategory } from '../../types';
import { cn } from '../../utils/cn';
import { fmt } from '../../utils/search';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { PrepIcon } from '../common/PrepIcon';

export interface PlanBuilderAddedItem {
  id: string;
  label: string;
  tone: string;
  icon: ReactNode;
  removable?: boolean;
}

export interface PlanBlockBuilderProps {
  open: boolean;
  onToggleOpen: () => void;
  apparatusList: Apparatus[];
  prepCategories: PrepCategory[];
  apparatusCounts: Partial<Record<Apparatus, number>>;
  prepCounts: Record<string, number>;
  totalBlocksCount: number;
  tapBehavior: PlanBlockTapBehavior;
  onTapApparatus: (ap: Apparatus) => void;
  onTapPrep: (cat: PrepCategory) => void;
  /** Optional ordered list of added rotations rendered as a compact removable pill strip inside the builder. */
  addedItems?: PlanBuilderAddedItem[];
  onRemoveItem?: (id: string) => void;
  onAddSession?: () => void;
  onCopyPastDay?: () => void;
  onNext?: () => void;
  accentTone?: string;
  title?: string;
  showCountBadge?: boolean;
  /** Outer container surface: 'inset' inside day cards (default) or 'card' when placed directly on canvas (PlanWeeklyView). */
  surface?: 'inset' | 'card';
}

export function PlanBlockBuilder({
  open,
  onToggleOpen,
  apparatusList,
  prepCategories,
  apparatusCounts,
  prepCounts,
  totalBlocksCount,
  tapBehavior,
  onTapApparatus,
  onTapPrep,
  addedItems,
  onRemoveItem,
  onAddSession,
  onCopyPastDay,
  onNext,
  accentTone,
  title,
  showCountBadge = true,
  surface = 'inset',
}: PlanBlockBuilderProps): JSX.Element {
  const { t, lang, apparatusName, code } = useApp();
  const hasFooter = Boolean(onCopyPastDay || onAddSession || (onNext && totalBlocksCount > 0));
  const isCard = surface === 'card';

  return (
    <div className={isCard ? 'kh-card overflow-hidden' : 'overflow-hidden rounded-2xl border border-line bg-inset/50'}>
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center justify-between gap-2 text-left transition-colors hover:bg-hover',
          isCard ? 'px-3.5 py-3' : 'px-3.5 py-2.5',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {!(isCard && title) && (
            <Plus size={15} className="flex-none text-muted" aria-hidden="true" />
          )}
          <span
            className={cn(
              'truncate text-ink',
              isCard ? 'text-sm font-extrabold' : 'text-xs font-extrabold uppercase tracking-wider',
            )}
          >
            {title ?? t.plan.addBlocksTitle}
          </span>
          {showCountBadge && totalBlocksCount > 0 && (
            <span className="kh-tag tabular-nums">
              {totalBlocksCount === 1
                ? t.plan.oneBlockAdded
                : fmt(t.plan.blocksAddedCount, { n: totalBlocksCount })}
            </span>
          )}
        </span>
        <ChevronDown
          size={15}
          className={cn('flex-none text-muted transition-transform duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      <Collapse open={open}>
        <div
          className={cn(
            'space-y-2.5 border-t border-line px-3.5 pb-3.5',
            isCard ? 'pt-3' : 'pt-2.5',
          )}
        >
          {apparatusList.length > 0 && (
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
              {apparatusList.map((ap) => {
                const count = apparatusCounts[ap] ?? 0;
                const active = count > 0;
                const showCount = active && (tapBehavior === 'ADD' || count > 1);
                const label = apparatusName(ap);
                return (
                  <button
                    key={ap}
                    type="button"
                    data-tone={active ? ap : undefined}
                    aria-pressed={active}
                    aria-label={label}
                    title={label}
                    data-toggle-hold-label={label}
                    onClick={() => onTapApparatus(ap)}
                    className={cn(
                      'pressable relative flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                      active
                        ? 'border-tone-border bg-tone text-tone-ink'
                        : 'border-line bg-inset text-muted hover:bg-hover',
                    )}
                  >
                    {showCount && (
                      <span className="absolute right-1 top-1 min-w-4 rounded-full bg-tone-accent px-1 text-[10px] font-extrabold leading-4 text-on-ink tabular-nums">
                        {count}
                      </span>
                    )}
                    <span data-tone-ink={active ? '' : undefined}>
                      <ApparatusIcon apparatus={ap} size={18} />
                    </span>
                    <span
                      className="line-clamp-1 text-[11px] font-extrabold leading-tight"
                      data-tone-ink={active ? '' : undefined}
                    >
                      {code(ap)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {prepCategories.length > 0 && (
            <div
              className={cn(
                'grid grid-cols-3 gap-1.5 sm:grid-cols-4',
                apparatusList.length > 0 && 'border-t border-line/70 pt-2',
              )}
            >
              {prepCategories.map((cat) => {
                const count = prepCounts[cat.id] ?? 0;
                const active = count > 0;
                const showCount = active && (tapBehavior === 'ADD' || count > 1);
                const label = prepCategoryName(cat, lang);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-tone={active ? cat.tone : undefined}
                    aria-pressed={active}
                    aria-label={label}
                    title={label}
                    data-toggle-hold-label={label}
                    onClick={() => onTapPrep(cat)}
                    className={cn(
                      'pressable relative flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-center transition-colors',
                      active
                        ? 'border-tone-border bg-tone text-tone-ink'
                        : 'border-line bg-inset text-muted hover:bg-hover',
                    )}
                  >
                    {showCount && (
                      <span className="absolute right-1 top-1 min-w-4 rounded-full bg-tone-accent px-1 text-[10px] font-extrabold leading-4 text-on-ink tabular-nums">
                        {count}
                      </span>
                    )}
                    <span data-tone-ink={active ? '' : undefined}>
                      <PrepIcon id={cat.icon} size={18} />
                    </span>
                    <span
                      className="line-clamp-2 text-[11px] font-extrabold leading-tight"
                      data-tone-ink={active ? '' : undefined}
                    >
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {addedItems && addedItems.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {addedItems.map((item) => (
                <span
                  key={item.id}
                  data-tone={item.tone}
                  title={item.label}
                  className="inline-flex items-center gap-1 rounded-full bg-tone px-2 py-1 text-tone-ink"
                >
                  <span className="inline-flex items-center gap-0.5" data-tone-ink aria-label={item.label}>
                    {item.icon}
                  </span>
                  {onRemoveItem && item.removable !== false && (
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`${t.common.remove}: ${item.label}`}
                      title={t.common.remove}
                      className="pressable -mr-1 grid size-5 place-items-center rounded-full hover:bg-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)]"
                    >
                      <X size={12} strokeWidth={2.6} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          {hasFooter && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {onCopyPastDay && (
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  onClick={onCopyPastDay}
                >
                  <Copy size={14} /> {t.plan.copyFromPastDay}
                </button>
              )}
              {onAddSession && (
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  onClick={onAddSession}
                >
                  <Plus size={14} strokeWidth={2.6} /> {t.plan.newSession}
                </button>
              )}
              {onNext && totalBlocksCount > 0 && (
                <button
                  type="button"
                  className="kh-btn pressable ml-auto"
                  data-size="sm"
                  data-variant={accentTone ? 'tone' : 'solid'}
                  data-tone={accentTone}
                  onClick={onNext}
                >
                  {t.common.next} <ArrowRight size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      </Collapse>
    </div>
  );
}
