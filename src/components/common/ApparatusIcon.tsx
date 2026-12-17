import type { Apparatus } from '../../types';

/**
 * Line glyphs of the eight apparatus (24 px grid, 2 px round strokes, same drawing rules as lucide).
 * Outline only: they sit directly on the tile in the tone ink, with no circular plate behind them.
 */
const PATHS: Record<Apparatus, React.ReactNode> = {
  // Floor: nested concentric square mat.
  FX: (<><rect x="3" y="3" width="18" height="18" rx="1.5" /><rect x="7" y="7" width="10" height="10" rx="1" /></>),
  // Pommel horse: chamfered saddle body, upright handles, splayed legs.
  PH: (<><path d="M3 10c0-.6.4-1 1-1h16c.6 0 1 .4 1 1v1.5c0 .5-.2 1-.6 1.3L18 14.5H6l-2.4-1.7c-.4-.3-.6-.8-.6-1.3V10Z" /><path d="M9.5 9V6.5" /><path d="M14.5 9V6.5" /><path d="M8 14.5 5.5 20" /><path d="M16 14.5 18.5 20" /></>),
  // Still rings: top rigging frame, twin straps, and rings.
  SR: (<><path d="M4 3.5h16" /><path d="M7.5 3.5v8.5" /><path d="M16.5 3.5v8.5" /><circle cx="7.5" cy="15.5" r="3.5" /><circle cx="16.5" cy="15.5" r="3.5" /></>),
  // Vault: cushioned bent tongue over telescoping column.
  VT: (<><path d="M3.6 11.6 7.8 6.8A2.8 2.8 0 0 1 10 5.5h9a2 2 0 0 1 0 4h-8.2L6.4 14a1.7 1.7 0 0 1-2.8-2.4Z" /><path d="M13 9.5v2.5" /><rect x="11" y="12" width="4" height="8" rx="1" /></>),
  // Parallel bars: open 3/4 rails on spaced posts.
  PB: (<><path d="M3.5 8 15 4.5" /><path d="M9 14 20.5 10.5" /><path d="M5.5 7.4V18" /><path d="M13.5 5v9" /><path d="M11 13.4V20.5" /><path d="M19 11v7.5" /></>),
  // Horizontal bar: minimal straight bar and uprights.
  HB: (<><path d="M5 20V5h14v15" /></>),
  // Uneven bars: two independent staggered bars on a floor line.
  UB: (<><path d="M3 5h9" /><path d="M12 12h9" /><path d="M4.5 5v15" /><path d="M10 5v15" /><path d="M14 12v8" /><path d="M19.5 12v8" /><path d="M2.5 20h19" /></>),
  // Strap bar (Cinghietti): high horizontal bar frame with twin hanging strap loops.
  SB: (<><path d="M4 20V5h16v15" /><path d="M9 5v6.5a1.5 1.5 0 0 0 3 0V5" /><path d="M12 5v6.5a1.5 1.5 0 0 0 3 0V5" /></>),
  // Balance beam: level rounded beam on splayed legs.
  BB: (<><rect x="2.5" y="9" width="19" height="3.5" rx="1" /><path d="M7 12.5 4.5 19.5" /><path d="M17 12.5 19.5 19.5" /></>),
  // Mini-trampoline: angled hollow bounce frame on splayed legs with support strut.
  MT: (<><path d="M3 13.5 19 6.5a1.5 1.5 0 0 1 2 .8l.6 1.5a1.5 1.5 0 0 1-.8 2L4.8 17.8a1.5 1.5 0 0 1-2-.8l-.6-1.5a1.5 1.5 0 0 1 .8-2Z" /><path d="M7 16.8 5.5 20.5" /><path d="M18 12.1 19.5 20.5" /><path d="M11 15.2 11.8 19" /></>),
};

export function ApparatusIcon({ apparatus, size = 22, className }: { apparatus: Apparatus; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      {PATHS[apparatus]}
    </svg>
  );
}
