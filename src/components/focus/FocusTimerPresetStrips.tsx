import { ChevronLeft, MoreHorizontal, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FocusTabataPreset } from '../../types';
import { cn } from '../../utils/cn';
import {
  clampEarlyStartSeconds,
  formatPresetSeconds,
  type FocusTabataConfig,
} from '../../utils/focusTimers';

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

interface CountdownPresetStripProps {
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
}

export function CountdownPresetStrip({
  presets,
  activeDurationMs,
  coexistCompact,
  expanded,
  alignRight,
  moreLabel,
  collapseLabel,
  removeLabel,
  customPresetLabel,
  onExpand,
  onCollapse,
  onSelect,
  onRemove,
  onAddCustom,
}: CountdownPresetStripProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const containerWidth = useContainerWidth(containerRef);

  if (expanded) {
    return (
      <div
        ref={containerRef}
        data-preset-strip
        onPointerDown={(e) => e.stopPropagation()}
        className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar"
      >
        {presets.map((sec) => {
          const active = activeDurationMs === sec * 1000;
          return (
            <div
              key={sec}
              data-active={active ? 'true' : undefined}
              className="kh-tile-pill !px-0 overflow-hidden flex-none"
            >
              <button
                type="button"
                onClick={() => onSelect(sec)}
                className="pressable px-2.5 py-1 tabular-nums"
              >
                {formatPresetSeconds(sec)}
              </button>
              {!coexistCompact && (
                <button
                  type="button"
                  onClick={() => onRemove(sec)}
                  aria-label={`${removeLabel} ${formatPresetSeconds(sec)}`}
                  className="pr-2 pl-0.5 py-1 opacity-75 hover:opacity-100"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          );
        })}
        {!coexistCompact && (
          <button
            type="button"
            className="kh-tile-pill pressable flex-none !px-2"
            onClick={onAddCustom}
            aria-label={customPresetLabel}
            title={customPresetLabel}
          >
            <Plus size={13} />
          </button>
        )}
        <button
          type="button"
          className="kh-tile-pill pressable flex-none !px-2"
          onClick={onCollapse}
          aria-label={collapseLabel}
          title={collapseLabel}
          aria-expanded={true}
        >
          <ChevronLeft size={13} />
        </button>
      </div>
    );
  }

  let visibleCount = 0;
  if (containerWidth <= 0) {
    visibleCount = Math.min(presets.length, 2);
  } else {
    const reservedForMore = 38;
    let used = 0;
    for (const sec of presets) {
      const label = formatPresetSeconds(sec);
      const pillW = label.length * 7.5 + 22;
      const gapW = visibleCount > 0 ? 4 : 0;
      if (used + gapW + pillW + reservedForMore <= containerWidth || (visibleCount === 0 && containerWidth >= 70)) {
        used += gapW + pillW;
        visibleCount += 1;
      } else {
        break;
      }
    }
  }
  const visiblePresets = presets.slice(0, visibleCount);

  return (
    <div
      ref={containerRef}
      className={cn('flex flex-nowrap items-center gap-1 overflow-hidden', alignRight && 'justify-end')}
    >
      {visiblePresets.map((sec) => {
        const active = activeDurationMs === sec * 1000;
        return (
          <button
            key={sec}
            type="button"
            data-active={active ? 'true' : undefined}
            onClick={() => onSelect(sec)}
            className="kh-tile-pill pressable flex-none tabular-nums"
          >
            {formatPresetSeconds(sec)}
          </button>
        );
      })}
      <button
        type="button"
        className="kh-tile-pill pressable flex-none !px-2"
        onClick={onExpand}
        aria-label={moreLabel}
        title={moreLabel}
        aria-expanded={false}
      >
        <MoreHorizontal size={14} />
      </button>
    </div>
  );
}

interface TabataPresetStripProps {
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

export function TabataPresetStrip({
  presets,
  activeConfig,
  expanded,
  moreLabel,
  collapseLabel,
  deleteLabel,
  onExpand,
  onCollapse,
  onApply,
  onDelete,
}: TabataPresetStripProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const containerWidth = useContainerWidth(containerRef);

  if (expanded) {
    return (
      <div
        ref={containerRef}
        data-preset-strip
        onPointerDown={(e) => e.stopPropagation()}
        className="flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar"
      >
        {presets.map((preset) => {
          const active = isTabataPresetActive(preset, activeConfig);
          return (
            <div
              key={preset.id}
              data-active={active ? 'true' : undefined}
              className="kh-tile-pill !px-0 overflow-hidden flex-none"
            >
              <button
                type="button"
                className="pressable px-2.5 py-1 max-w-[10rem] truncate"
                onClick={() => onApply(preset)}
              >
                {preset.name}
              </button>
              <button
                type="button"
                className="pr-2 pl-0.5 py-1 opacity-75 hover:opacity-100"
                onClick={() => onDelete(preset.id)}
                aria-label={`${deleteLabel} ${preset.name}`}
              >
                <Trash2 size={11} />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          className="kh-tile-pill pressable flex-none !px-2"
          onClick={onCollapse}
          aria-label={collapseLabel}
          title={collapseLabel}
          aria-expanded={true}
        >
          <ChevronLeft size={13} />
        </button>
      </div>
    );
  }

  let fitsAll = false;
  let visibleCount = 0;
  if (containerWidth <= 0) {
    fitsAll = presets.length <= 2;
    visibleCount = fitsAll ? presets.length : 2;
  } else {
    const widths = presets.map((p) => Math.min(140, p.name.length * 7.2 + 24));
    const totalW = widths.reduce((sum, w, idx) => sum + w + (idx > 0 ? 4 : 0), 0);
    if (totalW <= containerWidth) {
      fitsAll = true;
      visibleCount = presets.length;
    } else {
      const reservedForMore = 38;
      let used = 0;
      for (const w of widths) {
        const gapW = visibleCount > 0 ? 4 : 0;
        if (used + gapW + w + reservedForMore <= containerWidth) {
          used += gapW + w;
          visibleCount += 1;
        } else {
          break;
        }
      }
    }
  }
  const visiblePresets = presets.slice(0, visibleCount);

  return (
    <div
      ref={containerRef}
      className="flex flex-nowrap items-center gap-1 overflow-hidden"
    >
      {visiblePresets.map((preset) => {
        const active = isTabataPresetActive(preset, activeConfig);
        return (
          <button
            key={preset.id}
            type="button"
            data-active={active ? 'true' : undefined}
            onClick={() => onApply(preset)}
            className="kh-tile-pill pressable flex-none max-w-[8.75rem] truncate"
          >
            {preset.name}
          </button>
        );
      })}
      {!fitsAll && (
        <button
          type="button"
          className="kh-tile-pill pressable flex-none !px-2"
          onClick={onExpand}
          aria-label={moreLabel}
          title={moreLabel}
          aria-expanded={false}
        >
          <MoreHorizontal size={14} />
        </button>
      )}
    </div>
  );
}
