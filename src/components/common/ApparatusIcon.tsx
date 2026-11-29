import type { Apparatus } from '../../types';

/**
 * Line glyphs of the eight apparatus (24 px grid, 2 px round strokes, same drawing rules as lucide).
 * Outline only: they sit directly on the tile in the tone ink, with no circular plate behind them.
 */
const PATHS: Record<Apparatus, React.ReactNode> = {
  // Floor: the carpet seen as a diamond.
  FX: (<><path d="M12 2.75 21.25 12 12 21.25 2.75 12Z" /></>),
  // Pommel horse: padded body, two handles, splayed legs.
  PH: (<><rect x="3" y="10.5" width="18" height="4.5" rx="2.25" /><path d="M7.5 10.5V8a1.5 1.5 0 0 1 3 0v2.5" /><path d="M13.5 10.5V8a1.5 1.5 0 0 1 3 0v2.5" /><path d="M7 15l-1.5 5" /><path d="M17 15l1.5 5" /></>),
  // Still rings: two straps ending in rings.
  SR: (<><path d="M7.5 2.5v9" /><path d="M16.5 2.5v9" /><circle cx="7.5" cy="15.5" r="3.5" /><circle cx="16.5" cy="15.5" r="3.5" /></>),
  // Vault: the table on its stem and base.
  VT: (<><rect x="3.5" y="4.5" width="17" height="5.5" rx="2.75" /><path d="M9.5 10v8.5" /><path d="M14.5 10v8.5" /><path d="M6.5 20.5h11" /></>),
  // Parallel bars: two rails in perspective on their posts.
  PB: (<><path d="M3 8.5 15 4.5" /><path d="M9 14 21 10" /><path d="M5 7.8V19" /><path d="M13 5.2v9" /><path d="M11 13.3V21" /><path d="M19 10.7v8.3" /></>),
  // Horizontal bar: the bar on two guyed posts.
  HB: (<><path d="M3.5 4.5h17" /><path d="M6 4.5 3 20.5" /><path d="M18 4.5l3 16" /><path d="M2 20.5h4" /><path d="M18 20.5h4" /></>),
  // Uneven bars: a high rail, a low rail and their posts.
  UB: (<><path d="M3.5 4.5H12" /><path d="M12 11.5h8.5" /><path d="M3.5 4.5v16" /><path d="M12 4.5v16" /><path d="M20.5 11.5v9" /><path d="M2 20.5h20" /></>),
  // Balance beam: a tilted beam on two legs.
  BB: (<><rect x="2.5" y="7.5" width="19" height="4" rx="1.75" transform="rotate(-8 12 9.5)" /><path d="M7.5 11.5 7 20" /><path d="M16.5 10.2l.5 9.8" /><path d="M5.5 20.5h4" /><path d="M14.5 20.5h4" /></>),
};

export function ApparatusIcon({ apparatus, size = 22, className }: { apparatus: Apparatus; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      {PATHS[apparatus]}
    </svg>
  );
}
