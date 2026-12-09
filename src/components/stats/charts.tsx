import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import type { Apparatus } from '../../types';
import { cn } from '../../utils/cn';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Collapse } from '../common/Collapse';
import { Switch } from '../common/Controls';

export interface ChartSeries {
  values: Array<number | null>;
  /** `data-tone` whose accent colours the line. */
  tone: string;
  dashed?: boolean;
  dots?: boolean;
  faded?: boolean;
}

const PAD = 8; // % of the plot height kept free above and below the extremes

/**
 * Lightweight responsive SVG line chart: the SVG stretches to its box (non-scaling strokes), labels and dots
 * are plain HTML so text never distorts. Missing values (null) are skipped and the line bridges the gap.
 */
export function LineChart({ series, min, max, height = 132, yLabels, xLabels, label }: {
  series: ChartSeries[]; min: number; max: number; height?: number; yLabels?: string[]; xLabels?: [string, string]; label: string;
}) {
  const span = max - min || 1;
  const xOf = (index: number, count: number) => (count > 1 ? (index / (count - 1)) * 100 : 50);
  const yOf = (value: number) => PAD + (1 - (value - min) / span) * (100 - 2 * PAD);
  return (
    <div role="img" aria-label={label}>
      <div className="flex gap-2">
        {yLabels && (
          <div className="flex flex-none flex-col justify-between py-1 text-right text-[0.625rem] font-bold tabular-nums text-muted" style={{ height }}>
            {yLabels.map((text, index) => <span key={index}>{text}</span>)}
          </div>
        )}
        <div className="relative min-w-0 flex-1" style={{ height }}>
          <svg className="kh-chart absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {[PAD, 50, 100 - PAD].map((y) => <line key={y} className="grid" x1="0" x2="100" y1={y} y2={y} />)}
            {series.map((entry, index) => {
              const points = entry.values.flatMap((value, i) => (value === null ? [] : [`${xOf(i, entry.values.length).toFixed(2)},${yOf(value).toFixed(2)}`]));
              if (points.length < 2) return null;
              return (
                <g key={index} data-tone={entry.tone}>
                  <polyline points={points.join(' ')} stroke="var(--tone-accent)" strokeDasharray={entry.dashed ? '5 5' : undefined} opacity={entry.faded ? 0.5 : 1} />
                </g>
              );
            })}
          </svg>
          {series.filter((entry) => entry.dots).map((entry, index) => (
            <div key={index} data-tone={entry.tone} className="absolute inset-0" aria-hidden="true">
              {entry.values.map((value, i) => (value === null ? null : (
                <span key={i} className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-tone-accent ring-2 ring-card"
                  style={{ left: `${xOf(i, entry.values.length)}%`, top: `${yOf(value)}%` }} />
              )))}
            </div>
          ))}
        </div>
      </div>
      {xLabels && (
        <div className={`mt-1 flex justify-between text-[0.625rem] font-bold tabular-nums text-muted ${yLabels ? 'pl-9' : ''}`}>
          <span>{xLabels[0]}</span><span>{xLabels[1]}</span>
        </div>
      )}
    </div>
  );
}

/** One hit-rate / duration bar row. `pct` null draws an empty track. */
export function BarRow({ tone, lead, pct, value, sub }: { tone: string; lead: ReactNode; pct: number | null; value: string; sub?: string }) {
  return (
    <div data-tone={tone} className="flex items-center gap-2.5">
      {lead}
      <div className="kh-bar-track min-w-0 flex-1"><div className="kh-bar-fill" style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%`, opacity: pct === null ? 0 : 1 }} /></div>
      <div className="w-[4.25rem] flex-none text-right leading-tight">
        <div className="text-[0.875rem] font-extrabold tabular-nums">{value}</div>
        {sub && <div className="truncate text-[0.625rem] font-bold tabular-nums text-muted" title={sub}>{sub}</div>}
      </div>
    </div>
  );
}

export interface InteractiveChartSeries {
  id: string;
  name: string;
  tone: string;
  values: Array<number | null>;
  dashed?: boolean;
}

export interface InteractiveChartBucket {
  key: string;
  label: string;
  shortLabel: string;
}

function hitSliceBounds(index: number, count: number): { left: string; width: string } {
  if (count <= 1) return { left: '0%', width: '100%' };
  const step = 100 / (count - 1);
  if (index === 0) return { left: '0%', width: `${step * 0.5}%` };
  if (index === count - 1) return { left: `${100 - step * 0.5}%`, width: `${step * 0.5}%` };
  return { left: `${(index - 0.5) * step}%`, width: `${step}%` };
}

/** Maps a horizontal pointer coordinate onto the nearest bucket index `[0, count - 1]`. */
export function indexFromClientX(clientX: number, rect: Pick<DOMRect, 'left' | 'width'>, count: number): number {
  if (count <= 1 || rect.width <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  return Math.round(ratio * (count - 1));
}

const SCRUB_HOLD_MS = 150;
const SCRUB_MOVE_CANCEL_PX = 8;
const SCRUB_CLICK_BLOCK_MS = 180;

function pickTickIndices(count: number): number[] {
  if (count <= 0) return [];
  if (count <= 7) return Array.from({ length: count }, (_, i) => i);
  const target = 5;
  const out = new Set<number>([0, count - 1]);
  for (let k = 1; k < target - 1; k++) {
    out.add(Math.round((k * (count - 1)) / (target - 1)));
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * Interactive multi-series SVG line chart with tap-to-inspect bucket readout and click-outside clearing.
 */
export function InteractiveLineChart({
  series,
  buckets,
  min,
  max,
  yLabels,
  height = 148,
  unit = '%',
  label,
  selectedIdx: controlledIdx,
  onSelectIdx,
}: {
  series: InteractiveChartSeries[];
  buckets: InteractiveChartBucket[];
  min: number;
  max: number;
  yLabels?: string[];
  height?: number;
  unit?: string;
  label: string;
  selectedIdx?: number | null;
  onSelectIdx?: (idx: number | null) => void;
}) {
  const [internalIdx, setInternalIdx] = useState<number | null>(null);
  const isControlled = controlledIdx !== undefined;
  const rawIdx = isControlled ? controlledIdx : internalIdx;
  const selectedIdx = rawIdx !== null && rawIdx >= 0 && rawIdx < buckets.length ? rawIdx : null;

  const setSelected = useCallback((next: number | null) => {
    if (!isControlled) setInternalIdx(next);
    onSelectIdx?.(next);
  }, [isControlled, onSelectIdx]);

  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const plotInnerRef = useRef<HTMLDivElement>(null);
  const scrubRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    active: boolean;
    lastIndex: number | null;
    timer: number | null;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const suppressClickTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (scrubRef.current?.timer !== null && scrubRef.current?.timer !== undefined) {
      window.clearTimeout(scrubRef.current.timer);
    }
    if (suppressClickTimerRef.current !== null) {
      window.clearTimeout(suppressClickTimerRef.current);
    }
  }, []);

  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const consumeTouchMove = (event: TouchEvent) => {
      if (scrubRef.current?.active && event.touches.length === 1 && event.cancelable) {
        event.preventDefault();
      }
    };
    plot.addEventListener('touchmove', consumeTouchMove, { passive: false });
    return () => plot.removeEventListener('touchmove', consumeTouchMove);
  }, []);

  useEffect(() => {
    if (selectedIdx === null) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setSelected(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [selectedIdx, setSelected]);

  const count = buckets.length;
  const span = max - min || 1;
  const xOf = (index: number) => (count > 1 ? (index / (count - 1)) * 100 : 50);
  const yOf = (value: number) => PAD + (1 - (value - min) / span) * (100 - 2 * PAD);
  const selectedBucket = selectedIdx !== null ? buckets[selectedIdx] : null;
  const tickIndices = pickTickIndices(count);

  const getScrubRect = (fallback: HTMLDivElement) => {
    const inner = plotInnerRef.current;
    if (inner) {
      const innerRect = inner.getBoundingClientRect();
      if (innerRect.width > 0) return innerRect;
    }
    return fallback.getBoundingClientRect();
  };

  const endScrub = (pointerId: number, plot: HTMLDivElement) => {
    const state = scrubRef.current;
    if (!state || state.pointerId !== pointerId) return;
    scrubRef.current = null;
    if (state.timer !== null) window.clearTimeout(state.timer);
    try {
      if (plot.hasPointerCapture(pointerId)) plot.releasePointerCapture(pointerId);
    } catch { /* ignore */ }
    if (state.active) {
      suppressClickRef.current = true;
      if (suppressClickTimerRef.current !== null) window.clearTimeout(suppressClickTimerRef.current);
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
        suppressClickTimerRef.current = null;
      }, SCRUB_CLICK_BLOCK_MS);
    }
  };

  return (
    <div ref={containerRef} role="region" aria-label={label} className="space-y-2">
      {selectedBucket ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-inset px-3 py-1.5 text-xs">
          <span className="font-extrabold text-ink">{selectedBucket.label}</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            {series.map((s) => {
              const val = selectedIdx !== null ? (s.values[selectedIdx] ?? null) : null;
              return (
                <span key={s.id} data-tone={s.tone} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span
                    className={cn(
                      'size-2 flex-none rounded-full bg-tone-accent',
                      s.dashed && 'opacity-70',
                    )}
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-muted">{s.name}</span>
                  <span className="font-extrabold text-ink">{val !== null ? `${val}${unit}` : '—'}</span>
                </span>
              );
            })}
          </div>
        </div>
      ) : series.length > 1 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5 text-[11px] font-bold text-muted">
          {series.map((s) => (
            <span key={s.id} data-tone={s.tone} className="inline-flex items-center gap-1.5">
              {s.dashed ? (
                <span className="inline-block w-3 border-t-2 border-dashed border-tone-border" aria-hidden="true" />
              ) : (
                <span className="size-2 rounded-full bg-tone-accent" aria-hidden="true" />
              )}
              <span>{s.name}</span>
            </span>
          ))}
        </div>
      ) : null}

      <div className="flex gap-2">
        {yLabels && (
          <div className="flex flex-none flex-col justify-between py-1 text-right text-[0.625rem] font-bold tabular-nums text-muted" style={{ height }}>
            {yLabels.map((text, index) => <span key={index}>{text}</span>)}
          </div>
        )}
        <div
          ref={plotRef}
          data-chart-plot
          className="relative min-w-0 flex-1 px-1.5"
          style={{ height }}
          onPointerDown={(e) => {
            if (count <= 1 || e.isPrimary === false) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (scrubRef.current?.timer !== null && scrubRef.current?.timer !== undefined) {
              window.clearTimeout(scrubRef.current.timer);
            }
            suppressClickRef.current = false;
            if (suppressClickTimerRef.current !== null) {
              window.clearTimeout(suppressClickTimerRef.current);
              suppressClickTimerRef.current = null;
            }
            const pointerId = e.pointerId;
            const startX = e.clientX;
            const startY = e.clientY;
            const state = {
              pointerId,
              startX,
              startY,
              lastX: startX,
              active: false,
              lastIndex: null as number | null,
              timer: null as number | null,
            };
            state.timer = window.setTimeout(() => {
              if (scrubRef.current !== state) return;
              state.timer = null;
              if (document.documentElement.classList.contains('kh-page-dragging')) {
                scrubRef.current = null;
                return;
              }
              state.active = true;
              const plot = plotRef.current;
              if (!plot) return;
              try {
                plot.setPointerCapture(pointerId);
              } catch { /* pointer capture unavailable */ }
              const idx = indexFromClientX(state.lastX, getScrubRect(plot), count);
              state.lastIndex = idx;
              setSelected(idx);
            }, SCRUB_HOLD_MS);
            scrubRef.current = state;
          }}
          onPointerMove={(e) => {
            const state = scrubRef.current;
            if (!state || state.pointerId !== e.pointerId) return;
            state.lastX = e.clientX;
            if (!state.active) {
              const dx = e.clientX - state.startX;
              const dy = e.clientY - state.startY;
              if (Math.hypot(dx, dy) > SCRUB_MOVE_CANCEL_PX) {
                if (state.timer !== null) window.clearTimeout(state.timer);
                scrubRef.current = null;
              }
              return;
            }
            e.stopPropagation();
            if (e.cancelable) e.preventDefault();
            const idx = indexFromClientX(e.clientX, getScrubRect(e.currentTarget), count);
            if (idx !== state.lastIndex) {
              state.lastIndex = idx;
              setSelected(idx);
            }
          }}
          onPointerUp={(e) => endScrub(e.pointerId, e.currentTarget)}
          onPointerCancel={(e) => endScrub(e.pointerId, e.currentTarget)}
          onLostPointerCapture={(e) => {
            if (e.target === e.currentTarget) endScrub(e.pointerId, e.currentTarget);
          }}
          onClickCapture={(e) => {
            if (suppressClickRef.current && e.detail !== 0) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          <div ref={plotInnerRef} className="relative size-full">
            <svg className="kh-chart absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {[PAD, 50, 100 - PAD].map((y) => <line key={y} className="grid" x1="0" x2="100" y1={y} y2={y} />)}
              {selectedIdx !== null && (
                <line
                  className="grid"
                  x1={xOf(selectedIdx)}
                  x2={xOf(selectedIdx)}
                  y1={PAD}
                  y2={100 - PAD}
                  strokeDasharray="3 3"
                />
              )}
              {series.map((entry) => {
                const points = entry.values.flatMap((value, i) => (
                  value === null || i >= count ? [] : [`${xOf(i).toFixed(2)},${yOf(value).toFixed(2)}`]
                ));
                if (points.length < 2) return null;
                return (
                  <g key={entry.id} data-tone={entry.tone}>
                    <polyline
                      points={points.join(' ')}
                      stroke="var(--tone-accent)"
                      strokeDasharray={entry.dashed ? '5 5' : undefined}
                      opacity={entry.dashed ? 0.65 : 1}
                    />
                  </g>
                );
              })}
            </svg>

            {series.map((entry) => (
              <div key={entry.id} data-tone={entry.tone} className="pointer-events-none absolute inset-0" aria-hidden="true">
                {entry.values.slice(0, count).map((value, i) => {
                  if (value === null) return null;
                  const isActive = selectedIdx === i;
                  if (entry.dashed && !isActive) return null;
                  return (
                    <span
                      key={i}
                      className={cn(
                        'absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-tone-accent ring-2 ring-card transition-transform duration-150',
                        isActive ? 'size-3 scale-110' : 'size-2',
                        entry.dashed && 'opacity-75',
                      )}
                      style={{ left: `${xOf(i)}%`, top: `${yOf(value)}%` }}
                    />
                  );
                })}
              </div>
            ))}

            {buckets.map((bucket, i) => {
              const bounds = hitSliceBounds(i, count);
              const isSelected = selectedIdx === i;
              const summaryParts = series
                .map((s) => `${s.name}: ${s.values[i] !== null && s.values[i] !== undefined ? `${s.values[i]}${unit}` : '—'}`)
                .join(', ');
              return (
                <button
                  key={bucket.key}
                  type="button"
                  aria-label={`${bucket.label} (${summaryParts})`}
                  aria-pressed={isSelected}
                  onClick={() => setSelected(isSelected ? null : i)}
                  className="absolute inset-y-0 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/50"
                  style={{ left: bounds.left, width: bounds.width }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {count > 0 && (
        <div className={cn('relative h-4 text-[0.625rem] font-bold tabular-nums text-muted', yLabels && 'pl-9')}>
          <div className="relative mx-1.5 h-full">
            {tickIndices.map((idx) => {
              const bucket = buckets[idx];
              const pct = xOf(idx);
              const alignClass = count > 1 && idx === 0
                ? 'translate-x-0 text-left'
                : count > 1 && idx === count - 1
                  ? '-translate-x-full text-right'
                  : '-translate-x-1/2 text-center';
              return (
                <button
                  key={bucket.key}
                  type="button"
                  onClick={() => setSelected(selectedIdx === idx ? null : idx)}
                  className={cn(
                    'absolute top-0 whitespace-nowrap transition-colors',
                    alignClass,
                    selectedIdx === idx ? 'font-extrabold text-ink' : 'text-muted hover:text-ink',
                  )}
                  style={{ left: `${pct}%` }}
                >
                  {bucket.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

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
  const hasCustomFilter = selectedIds.length > 0 || (canCompare && compareEnabled);

  return (
    <div className="mt-3 border-t border-line pt-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="kh-tag flex-none">{granularityLabel}</span>
          {series.map((s) => (
            <span key={s.id} data-tone={s.tone} className="kh-tag">
              <span className={cn('size-1.5 rounded-full bg-tone-accent', s.dashed && 'opacity-65')} aria-hidden="true" />
              <span className="truncate">{s.name}</span>
            </span>
          ))}
        </div>
        <button
          type="button" onClick={() => setFilterOpen((v) => !v)} aria-expanded={filterOpen} aria-label={t.stats.filters}
          title={t.stats.filters} data-toggle-hold-label={t.stats.filters}
          className={cn('kh-mini-btn pressable relative border border-line', filterOpen && 'bg-inset text-ink')}
        >
          <SlidersHorizontal size={15} />
          {hasCustomFilter && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-tone-accent" aria-hidden="true" />}
        </button>
      </div>

      {filterOpen && (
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
                <label className="flex items-center gap-1.5 text-xs font-bold text-muted">
                  <span>{t.stats.compareStart}</span>
                  <span className="kh-date-pill">
                    <input type="date" value={compareStart} max={maxDate} onChange={(e) => { if (e.target.value) onChangeCompareStart(e.target.value); }} aria-label={t.stats.compareStart} />
                  </span>
                </label>
                <span className="text-[11px] font-bold tabular-nums text-muted">→ {compareEndLabel}</span>
              </div>
            ) : null}
          </div>
        </div>
      )}

      <InteractiveLineChart label={label} series={series} buckets={buckets} min={min} max={max} yLabels={yLabels} unit={unit} height={148} />
    </div>
  );
}
