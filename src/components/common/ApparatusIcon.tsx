import type { Apparatus } from '../../types';

/** Line glyphs of the eight apparatus (24 px grid, 2 px round strokes, same drawing rules as lucide). */
const PATHS: Record<Apparatus, React.ReactNode> = {
  FX: (<><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 16 16 8" /><path d="M12.5 8H16v3.5" /></>),
  PH: (<><rect x="3" y="10" width="18" height="5" rx="2.5" /><path d="M7.5 10V8a1.5 1.5 0 0 1 3 0v2" /><path d="M13.5 10V8a1.5 1.5 0 0 1 3 0v2" /><path d="M8 15v5" /><path d="M16 15v5" /></>),
  SR: (<><path d="M7.5 2v8" /><path d="M16.5 2v8" /><circle cx="7.5" cy="14" r="4" /><circle cx="16.5" cy="14" r="4" /></>),
  VT: (<><path d="M4 12c0-3.5 3.5-6 8-6s8 2.5 8 6z" /><path d="M12 12v8" /><path d="M8 20h8" /></>),
  PB: (<><path d="M3 7h18" /><path d="M3 12h18" /><path d="M7 7v13" /><path d="M17 7v13" /></>),
  HB: (<><path d="M4 5h16" /><path d="M6 5v15" /><path d="M18 5v15" /><path d="M6 5 2.5 20" /><path d="M18 5l3.5 15" /></>),
  UB: (<><circle cx="7" cy="5" r="1.75" /><path d="M7 6.75V20" /><circle cx="17" cy="11" r="1.75" /><path d="M17 12.75V20" /><path d="M3 20h18" /></>),
  BB: (<><rect x="2" y="8" width="20" height="4" rx="1.5" /><path d="M6 12v8" /><path d="M18 12v8" /><path d="M4 20h4" /><path d="M16 20h4" /></>),
};

export function ApparatusIcon({ apparatus, size = 22, className }: { apparatus: Apparatus; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      {PATHS[apparatus]}
    </svg>
  );
}
