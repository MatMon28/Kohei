import { ChevronLeft, MoreHorizontal, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FocusTabataPreset } from '../../types';
import { cn } from '../../utils/cn';
import { clampEarlyStartSeconds, formatPresetSeconds, type FocusTabataConfig } from '../../utils/focusTimers';

function useContainerWidth(ref: React.RefObject<HTMLDivElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      setWidth(typeof next === 'number' ? next : el.clientWidth);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

interface OverflowPresetStripProps<T> {
  items: T[];
  getKey: (item: T) => string | number;
  getLabel: (item: T) => string;
  isActive: (item: T) => boolean;
  estimateWidth: (label: string) => number;
  alwaysShowMore?: boolean;
  allowFirstOnNarrow?: boolean;
  expanded: boolean;
  alignRight?: boolean;
  canRemove?: boolean;
  moreLabel: string;
  collapseLabel: string;
  removeLabel: string;
  collapsedPillClassName?: string;
  expandedLabelClassName?: string;
  expandedExtra?: ReactNode;
  onExpand: () => void;
  onCollapse: () => void;
  onSelect: (item: T) => void;
  onRemove: (item: T) => void;
}

function OverflowPresetStrip<T>(p: OverflowPresetStripProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const containerWidth = useContainerWidth(containerRef);
  const { items, getKey, getLabel, isActive, expanded, canRemove = true } = p;

  if (expanded) {
    return (
      <div ref={containerRef} data-preset-strip onPointerDown={(e) => e.stopPropagation()} className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar">
        {items.map((item) => {
          const label = getLabel(item);
          return (
            <div key={getKey(item)} data-active={isActive(item) ? 'true' : undefined} className="kh-tile-pill !px-0 overflow-hidden flex-none">
              <button type="button" onClick={() => p.onSelect(item)} className={cn('pressable px-2.5 py-1', p.expandedLabelClassName)}>
                {label}
              </button>
              {canRemove && (
                <button type="button" onClick={() => p.onRemove(item)} aria-label={`${p.removeLabel} ${label}`} title={`${p.removeLabel} ${label}`} className="pr-2 pl-0.5 py-1 opacity-75 hover:opacity-100">
                  <X size={12} />
                </button>
              )}
            </div>
          );
        })}
        {p.expandedExtra}
        <button type="button" className="kh-tile-pill pressable flex-none !px-2" onClick={p.onCollapse} aria-label={p.collapseLabel} title={p.collapseLabel} aria-expanded={true}>
          <ChevronLeft size={13} />
        </button>
      </div>
    );
  }

  let fitsAll = false;
  let visibleCount = 0;
  const reservedForMore = 38;
  if (containerWidth <= 0) {
    fitsAll = !p.alwaysShowMore && items.length <= 2;
    visibleCount = p.alwaysShowMore ? Math.min(items.length, 2) : fitsAll ? items.length : 2;
  } else {
    const widths = items.map((item) => p.estimateWidth(getLabel(item)));
    const totalW = widths.reduce((sum, w, idx) => sum + w + (idx > 0 ? 4 : 0), 0);
    if (!p.alwaysShowMore && totalW <= containerWidth) {
      fitsAll = true;
      visibleCount = items.length;
    } else {
      let used = 0;
      for (const w of widths) {
        const gapW = visibleCount > 0 ? 4 : 0;
        if (used + gapW + w + reservedForMore <= containerWidth || (p.allowFirstOnNarrow && visibleCount === 0 && containerWidth >= 70)) {
          used += gapW + w;
          visibleCount += 1;
        } else {
          break;
        }
      }
    }
  }

  return (
    <div ref={containerRef} className={cn('flex flex-nowrap items-center gap-1 overflow-hidden', p.alignRight && 'justify-end')}>
      {items.slice(0, visibleCount).map((item) => (
        <button key={getKey(item)} type="button" data-active={isActive(item) ? 'true' : undefined} onClick={() => p.onSelect(item)} className={cn('kh-tile-pill pressable flex-none', p.collapsedPillClassName)}>
          {getLabel(item)}
        </button>
      ))}
      {(p.alwaysShowMore || !fitsAll) && (
        <button type="button" className="kh-tile-pill pressable flex-none !px-2" onClick={p.onExpand} aria-label={p.moreLabel} title={p.moreLabel} aria-expanded={false}>
          <MoreHorizontal size={14} />
        </button>
      )}
    </div>
  );
}

export function CountdownPresetStrip(p: {
  presets: number[];
  activeDurationMs: number;
  coexistCompact: boolean;
  expanded: boolean;
  alignRight: boolean;
  moreLabel: string;
  collapseLabel: string;
  removeLabel: string;
  customPresetLabel: string;
  onExpand: () => void;
  onCollapse: () => void;
  onSelect: (sec: number) => void;
  onRemove: (sec: number) => void;
  onAddCustom: () => void;
}) {
  return (
    <OverflowPresetStrip
      items={p.presets}
      getKey={(sec) => sec}
      getLabel={formatPresetSeconds}
      isActive={(sec) => p.activeDurationMs === sec * 1000}
      estimateWidth={(label) => label.length * 7.5 + 22}
      alwaysShowMore
      allowFirstOnNarrow
      expanded={p.expanded}
      alignRight={p.alignRight}
      canRemove={!p.coexistCompact}
      moreLabel={p.moreLabel}
      collapseLabel={p.collapseLabel}
      removeLabel={p.removeLabel}
      collapsedPillClassName="tabular-nums"
      expandedLabelClassName="tabular-nums"
      onExpand={p.onExpand}
      onCollapse={p.onCollapse}
      onSelect={p.onSelect}
      onRemove={p.onRemove}
      expandedExtra={!p.coexistCompact ? (
        <button type="button" className="kh-tile-pill pressable flex-none !px-2" onClick={p.onAddCustom} aria-label={p.customPresetLabel} title={p.customPresetLabel}>
          <Plus size={13} />
        </button>
      ) : null}
    />
  );
}

function isTabataPresetActive(preset: FocusTabataPreset, cfg: FocusTabataConfig): boolean {
  return (
    preset.workSeconds === cfg.workSeconds &&
    preset.restSeconds === cfg.restSeconds &&
    preset.rounds === cfg.rounds &&
    preset.prepSeconds === cfg.prepSeconds &&
    clampEarlyStartSeconds(preset.earlyStartSeconds) === clampEarlyStartSeconds(cfg.earlyStartSeconds)
  );
}

export function TabataPresetStrip(p: {
  presets: FocusTabataPreset[];
  activeConfig: FocusTabataConfig;
  expanded: boolean;
  moreLabel: string;
  collapseLabel: string;
  deleteLabel: string;
  onExpand: () => void;
  onCollapse: () => void;
  onApply: (preset: FocusTabataPreset) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <OverflowPresetStrip
      items={p.presets}
      getKey={(preset) => preset.id}
      getLabel={(preset) => preset.name}
      isActive={(preset) => isTabataPresetActive(preset, p.activeConfig)}
      estimateWidth={(label) => Math.min(140, label.length * 7.2 + 24)}
      expanded={p.expanded}
      moreLabel={p.moreLabel}
      collapseLabel={p.collapseLabel}
      removeLabel={p.deleteLabel}
      collapsedPillClassName="max-w-[8.75rem] truncate"
      expandedLabelClassName="max-w-[10rem] truncate"
      onExpand={p.onExpand}
      onCollapse={p.onCollapse}
      onSelect={p.onApply}
      onRemove={(preset) => p.onDelete(preset.id)}
    />
  );
}
