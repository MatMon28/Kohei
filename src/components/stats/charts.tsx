import type { ReactNode } from 'react';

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
