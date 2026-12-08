import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../utils/cn';
import { BodyPartIcon } from '../common/BodyPartIcon';

export interface SorenessHeatmapBucket {
  key: string;
  label: string;
  shortLabel: string;
  areas?: string[];
}

export interface SorenessHeatmapRow {
  area: string;
  label: string;
  count?: number;
  values: Array<number | null>;
}

const INITIAL_VISIBLE_ROWS = 4;

/**
 * Option A soreness matrix: sticky left column with BodyPartIcon + name, horizontally scrollable date/bucket grid,
 * 1–5 severity cells, tap-to-inspect readout card, click-outside clearing, and Show all / Show less toggle.
 */
export function SorenessHeatmap({
  title,
  buckets,
  rows,
  showAllLabel,
  showLessLabel = 'Show less',
  alsoLoggedLabel = 'Also logged:',
  emptyLabel,
}: {
  title: string;
  buckets: SorenessHeatmapBucket[];
  rows: SorenessHeatmapRow[];
  showAllLabel?: string;
  showLessLabel?: string;
  alsoLoggedLabel?: string;
  emptyLabel?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<{ area: string; bucketIdx: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const sortedRows = useMemo(() => {
    return [...rows]
      .map((row, index) => ({
        row,
        index,
        activeCount: row.count ?? row.values.filter((v) => v !== null && v > 0).length,
      }))
      .sort((a, b) => (b.activeCount - a.activeCount) || (a.index - b.index))
      .map((entry) => entry.row);
  }, [rows]);

  const visibleRows = expanded ? sortedRows : sortedRows.slice(0, INITIAL_VISIBLE_ROWS);
  const hasMore = sortedRows.length > INITIAL_VISIBLE_ROWS;

  useEffect(() => {
    if (selected === null) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setSelected(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [selected]);

  const selectedRow = selected ? visibleRows.find((r) => r.area === selected.area) ?? null : null;
  const selectedBucket = selected && selected.bucketIdx >= 0 && selected.bucketIdx < buckets.length
    ? buckets[selected.bucketIdx]
    : null;
  const selectedSeverity = selected && selectedRow && selectedBucket
    ? selectedRow.values[selected.bucketIdx] ?? null
    : null;
  const hasValidSelection = Boolean(selected && selectedRow && selectedBucket && selectedSeverity !== null && selectedSeverity > 0);

  const otherLoggedAreas: string[] = [];
  if (hasValidSelection && selected && selectedRow && selectedBucket) {
    const seen = new Set<string>([selectedRow.area]);
    const labelByArea = new Map(rows.map((r) => [r.area, r.label]));

    for (const r of rows) {
      if (seen.has(r.area)) continue;
      const val = r.values[selected.bucketIdx];
      if (val !== null && val !== undefined && val > 0) {
        seen.add(r.area);
        otherLoggedAreas.push(r.label);
      }
    }
    for (const area of selectedBucket.areas ?? []) {
      if (seen.has(area)) continue;
      seen.add(area);
      otherLoggedAreas.push(labelByArea.get(area) ?? area);
    }
  }

  if (sortedRows.length === 0 || buckets.length === 0) {
    return emptyLabel ? (
      <p className="rounded-2xl bg-inset px-3 py-4 text-center text-[0.8125rem] font-medium text-muted">{emptyLabel}</p>
    ) : null;
  }

  const gridStyle = { gridTemplateColumns: `repeat(${buckets.length}, minmax(2rem, 1fr))` };

  return (
    <div ref={containerRef} className="space-y-3">
      {/* Header row with title + 1..5 severity legend */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">{title}</span>
        <div className="flex items-center gap-1" aria-hidden="true">
          <span className="text-[10px] font-bold tabular-nums text-muted">1</span>
          {[1, 2, 3, 4, 5].map((lvl) => (
            <span
              key={lvl}
              className="kh-sore-cell size-3.5 rounded-[4px]"
              data-level={lvl}
            />
          ))}
          <span className="text-[10px] font-bold tabular-nums text-muted">5</span>
        </div>
      </div>

      {/* Matrix: sticky left column + horizontally scrollable date columns */}
      <div className="flex items-start">
        <div className="w-[7.25rem] flex-none space-y-1.5 border-r border-line pr-2.5 sm:w-[8.5rem]">
          <div className="h-5" aria-hidden="true" />
          {visibleRows.map((row) => (
            <div key={row.area} className="flex h-7 items-center gap-2">
              <span className="grid size-7 flex-none place-items-center rounded-xl bg-inset text-ink">
                <BodyPartIcon area={row.area} size={16} />
              </span>
              <span className="min-w-0 truncate text-xs font-bold text-ink" title={row.label}>
                {row.label}
              </span>
            </div>
          ))}
        </div>

        <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto pl-2.5">
          <div className="inline-block min-w-full space-y-1.5 align-top">
            <div className="grid h-5 items-center gap-1.5" style={gridStyle}>
              {buckets.map((bucket) => (
                <span
                  key={bucket.key}
                  className="truncate text-center text-[10px] font-bold tabular-nums text-muted"
                  title={bucket.label}
                >
                  {bucket.shortLabel}
                </span>
              ))}
            </div>

            {visibleRows.map((row) => (
              <div key={row.area} className="grid h-7 items-center gap-1.5" style={gridStyle}>
                {buckets.map((bucket, bucketIdx) => {
                  const raw = row.values[bucketIdx] ?? null;
                  const level = raw !== null && raw > 0 ? Math.max(1, Math.min(5, Math.round(raw))) : null;
                  if (level === null) {
                    return <span key={bucket.key} className="kh-sore-cell h-6 rounded-lg" data-level={0} aria-hidden="true" />;
                  }
                  const isSelected = hasValidSelection && selected?.area === row.area && selected?.bucketIdx === bucketIdx;
                  return (
                    <button
                      key={bucket.key}
                      type="button"
                      className={cn(
                        'kh-sore-cell pressable h-6 w-full rounded-lg transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/60',
                        isSelected && 'ring-2 ring-ink ring-offset-1 ring-offset-card',
                      )}
                      data-level={level}
                      aria-pressed={isSelected}
                      aria-label={`${row.label}, ${bucket.label}: ${level}/5`}
                      onClick={() => setSelected(isSelected ? null : { area: row.area, bucketIdx })}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tap-to-inspect cell readout */}
      {hasValidSelection && selectedRow && selectedBucket && selectedSeverity !== null && (
        <div className="rounded-2xl bg-inset px-3 py-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid size-6 flex-none place-items-center rounded-lg bg-card text-ink">
                <BodyPartIcon area={selectedRow.area} size={14} />
              </span>
              <span className="truncate font-extrabold text-ink">{selectedRow.label}</span>
              <span className="flex-none text-muted">·</span>
              <span className="truncate font-semibold text-muted">{selectedBucket.label}</span>
            </div>
            <span
              className="kh-sore-cell flex-none rounded-md px-2 py-0.5 text-[11px] font-extrabold tabular-nums"
              data-level={Math.max(1, Math.min(5, Math.round(selectedSeverity)))}
            >
              {selectedSeverity} / 5
            </span>
          </div>
          {otherLoggedAreas.length > 0 && (
            <div className="mt-1.5 text-[11px] font-medium text-muted">
              {alsoLoggedLabel} {otherLoggedAreas.join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Show all / Show less toggle */}
      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            className="kh-chip pressable !min-h-8 !px-3 !text-xs"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
          >
            {expanded ? showLessLabel : (showAllLabel ?? `Show all (${sortedRows.length})`)}
          </button>
        </div>
      )}
    </div>
  );
}
