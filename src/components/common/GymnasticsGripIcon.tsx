/**
 * Custom outline SVG icon for Focus Mode: a leather gymnastics palm guard with 2 finger holes and a wrist cuff/strap.
 * Matches `ApparatusIcon.tsx` drawing rules (24x24 viewBox, 2px round strokes, currentColor).
 */
export function GymnasticsGripIcon({ size = 21, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M6.2 5.2C6.5 3.9 7.6 3 9 3h6c1.4 0 2.5.9 2.8 2.2l.7 3.8c.4 2.5-.8 5-2.7 6.3v1.2H8.2v-1.2C6.3 14 5.1 11.5 5.5 9l.7-3.8Z" />
      <circle cx="9.25" cy="7.25" r="1.65" />
      <circle cx="14.75" cy="7.25" r="1.65" />
      <rect x="6.5" y="16.5" width="11" height="4" rx="1.2" />
    </svg>
  );
}
