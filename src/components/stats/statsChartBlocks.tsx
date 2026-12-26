import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import type { Apparatus } from '../../types';
import { cn } from '../../utils/cn';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Switch } from '../common/Controls';
import { DatePickerField } from '../common/DateTimeFields';
import { InteractiveLineChart, type InteractiveChartBucket, type InteractiveChartSeries } from './charts';

export interface VerticalTimeBarItem {
  apparatus: Apparatus;
  name: string;
  valueLabel: string;
  minutes: number;
  detailText: string;
}

/**
 * Vertical rounded time bar chart per apparatus, with circular apparatus icons underneath and tap-to-inspect detail banner.
 */
export function VerticalTimeBarChart({
  items,
  label,
}: {
  items: VerticalTimeBarItem[];
  label?: string;
}) {
  const [selectedApparatus, setSelectedApparatus] = useState<Apparatus | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedApparatus === null) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setSelectedApparatus(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [selectedApparatus]);

  if (items.length === 0) return null;

  const maxMinutes = Math.max(1, ...items.map((item) => item.minutes));
  const selectedItem = items.find((item) => item.apparatus === selectedApparatus) ?? null;

  return (
    <div ref={containerRef} role="region" aria-label={label} className="space-y-3">
      <div
        className="grid items-end gap-2.5"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const hasValue = item.minutes > 0;
          const isSelected = selectedItem?.apparatus === item.apparatus;
          const heightPct = hasValue ? Math.max(12, Math.round((item.minutes / maxMinutes) * 100)) : 0;

          return (
            <button
              key={item.apparatus}
              type="button"
              data-tone={item.apparatus}
              aria-pressed={isSelected}
              aria-label={`${item.name}: ${item.valueLabel}`}
              onClick={() => setSelectedApparatus(isSelected ? null : item.apparatus)}
              className={cn(
                'pressable flex min-w-0 flex-col items-center gap-2 rounded-xl py-1 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/50',
                selectedItem && !isSelected && 'opacity-50',
              )}
            >
              <span
                className={cn(
                  'w-full truncate text-center text-xs font-extrabold tabular-nums',
                  hasValue ? 'text-tone-accent' : 'text-muted',
                )}
              >
                {item.valueLabel}
              </span>

              <span className="flex h-[112px] w-full items-end justify-center">
                {hasValue ? (
                  <span
                    className={cn(
                      'kh-time-bar w-full max-w-[2.5rem] rounded-[10px] transition-all duration-300',
                      isSelected && 'ring-2 ring-tone-ink ring-offset-2 ring-offset-card',
                    )}
                    style={{ height: `${heightPct}%` }}
                  />
                ) : (
                  <span
                    className={cn(
                      'h-[6px] w-full max-w-[2.5rem] rounded-[10px] bg-inset',
                      isSelected && 'ring-2 ring-line ring-offset-2 ring-offset-card',
                    )}
                  />
                )}
              </span>

              <span
                data-tone-ink
                className={cn(
                  'grid size-8 place-items-center rounded-full bg-tone text-tone-ink transition-transform',
                  isSelected && 'ring-2 ring-tone-border',
                )}
              >
                <ApparatusIcon apparatus={item.apparatus} size={16} />
              </span>
            </button>
          );
        })}
      </div>

      {selectedItem && (
        <div
          data-tone={selectedItem.apparatus}
          className="flex items-center gap-2.5 rounded-2xl bg-tone-soft px-3.5 py-2.5 text-xs text-tone-ink"
        >
          <span data-tone-ink className="flex-none">
            <ApparatusIcon apparatus={selectedItem.apparatus} size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <span className="font-extrabold" data-tone-ink>{selectedItem.name}</span>
            <span className="mx-1.5 opacity-60">·</span>
            <span className="font-semibold">{selectedItem.detailText}</span>
          </div>
          <span className="flex-none font-extrabold tabular-nums" data-tone-ink>{selectedItem.valueLabel}</span>
        </div>
      )}
    </div>
  );
}

const MAX_EVOLUTION_SERIES = 6;

export function ExpandableBreakdownRow({ tone, icon, title, pct, valueLabel, subLabel, open, onToggle, children }: {
  tone: string; icon: ReactNode; title: string; pct: number | null;
  valueLabel: string; subLabel?: string; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <div data-tone={tone} className="py-2.5 first:pt-0 last:pb-0">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2.5 text-left">
        <span data-tone-ink className="grid size-8 flex-none place-items-center rounded-full bg-tone text-tone-ink">{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[0.875rem] font-extrabold text-ink">{title}</span>
            <span className="flex-none text-[0.875rem] font-extrabold tabular-nums text-ink">
              {valueLabel}
              {subLabel && <span className="ml-1.5 text-[0.6875rem] font-bold text-muted">{subLabel}</span>}
            </span>
          </div>
          <div className="kh-bar-track mt-1.5">
            <div className="kh-bar-fill" style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%`, opacity: pct === null ? 0 : 1 }} />
          </div>
        </div>
        <ChevronDown size={15} className={cn('flex-none text-muted/70 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <Collapse open={open}><div className="mt-2.5 space-y-2 border-t border-line/70 pt-2.5">{children}</div></Collapse>
    </div>
  );
}

export interface EvolutionSelectorItem { id: string; tone: string; label: string; icon: ReactNode }
export interface EvolutionSpecificItem { id: string; label: string }

export function EvolutionChartBlock({
  label, granularityLabel, series, buckets, min, max, yLabels, unit, items, selectedIds, onToggleId, onSelectAll,
  specificItems, selectedSpecificId, onSelectSpecificId, compareEnabled, onToggleCompare, compareSingleNote,
  compareStart, compareEndLabel, prevStart, maxDate, onChangeCompareStart,
}: {
  label: string; granularityLabel: string; series: InteractiveChartSeries[]; buckets: InteractiveChartBucket[];
  min: number; max: number; yLabels: string[]; unit: string; items: EvolutionSelectorItem[];
  selectedIds: string[]; onToggleId: (id: string) => void; onSelectAll: () => void;
  specificItems: EvolutionSpecificItem[]; selectedSpecificId: string | null; onSelectSpecificId: (id: string | null) => void;
  compareEnabled: boolean; onToggleCompare: (enabled: boolean) => void; compareSingleNote: string;
  compareStart: string; compareEndLabel: string; prevStart: string; maxDate: string; onChangeCompareStart: (date: string) => void;
}) {
  const { t } = useApp();
  const [filterOpen, setFilterOpen] = useState(false);
  const canCompare = selectedIds.length <= 1;

  return (
    <div className="mt-3 border-t border-line pt-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="kh-tag flex-none">{granularityLabel}</span>
          {series.map((s) => (
            <span
              key={s.id}
              data-tone={s.tone}
              className="kh-tag"
              aria-label={s.iconOnlyTag ? s.name : undefined}
              title={s.iconOnlyTag ? s.name : undefined}
            >
              <span className={cn('size-1.5 rounded-full bg-tone-accent', s.dashed && 'opacity-65')} aria-hidden="true" />
              {s.icon && <span className="inline-flex flex-none items-center" data-tone-ink>{s.icon}</span>}
              {!s.iconOnlyTag && <span className="truncate">{s.name}</span>}
            </span>
          ))}
        </div>
        <button
          type="button" onClick={() => setFilterOpen((v) => !v)} aria-expanded={filterOpen} aria-label={t.stats.filters}
          title={t.stats.filters} data-toggle-hold-label={t.stats.filters}
          className={cn('kh-mini-btn pressable border border-line', filterOpen && 'bg-inset text-ink')}
        >
          <SlidersHorizontal size={15} />
        </button>
      </div>

      <Collapse open={filterOpen}>
        <div className="mb-3 space-y-3 rounded-2xl bg-inset p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className="kh-chip pressable !min-h-9 !px-3 !text-xs" aria-pressed={selectedIds.length === 0} onClick={onSelectAll}>
              {t.common.all}
            </button>
            {items.map((item) => {
              const active = selectedIds.includes(item.id);
              const atCap = !active && selectedIds.length >= MAX_EVOLUTION_SERIES;
              return (
                <button
                  key={item.id} type="button" data-tone={item.tone} aria-pressed={active} disabled={atCap}
                  aria-label={item.label} title={item.label} data-toggle-hold-label={item.label} onClick={() => onToggleId(item.id)}
                  className={cn('kh-ap-circle pressable !size-9', atCap && 'opacity-35')}
                >{item.icon}</button>
              );
            })}
          </div>

          {selectedIds.length === 1 && specificItems.length > 0 && (
            <div className="flex flex-wrap gap-1.5 border-t border-line/70 pt-2.5">
              {specificItems.map((sp) => (
                <button
                  key={sp.id} type="button" className="kh-chip pressable !min-h-8 !max-w-full !px-2.5 !text-xs"
                  aria-pressed={selectedSpecificId === sp.id} onClick={() => onSelectSpecificId(selectedSpecificId === sp.id ? null : sp.id)}
                ><span className="truncate">{sp.label}</span></button>
              ))}
            </div>
          )}

          <div className="space-y-2 border-t border-line/70 pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className={cn('text-xs font-extrabold', !canCompare && 'text-muted')}>{t.stats.comparePeriod}</span>
              <Switch checked={canCompare && compareEnabled} disabled={!canCompare} onChange={onToggleCompare} label={t.stats.comparePeriod} />
            </div>
            {!canCompare ? (
              <p className="text-[11px] font-medium text-muted">{compareSingleNote}</p>
            ) : compareEnabled ? (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="kh-chip pressable !min-h-8 !px-2.5 !text-xs" aria-pressed={compareStart === prevStart} onClick={() => onChangeCompareStart(prevStart)}>
                  {t.stats.previous}
                </button>
                <div className="flex items-center gap-1.5 text-xs font-bold text-muted">
                  <span>{t.stats.compareStart}</span>
                  <DatePickerField value={compareStart} onChange={onChangeCompareStart} max={maxDate} label={t.stats.compareStart} compact />
                </div>
                <span className="text-[11px] font-bold tabular-nums text-muted">→ {compareEndLabel}</span>
              </div>
            ) : null}
          </div>
        </div>
      </Collapse>

      <InteractiveLineChart label={label} series={series} buckets={buckets} min={min} max={max} yLabels={yLabels} unit={unit} height={148} />
    </div>
  );
}
