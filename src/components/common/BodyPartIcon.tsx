import type { ReactNode } from 'react';

const PATHS: Record<string, ReactNode> = {
  // Hand + twin wrist cuff bands
  WRISTS: (
    <>
      <path d="M8.5 21.5v-5.2L5.8 13.4a1.2 1.2 0 0 1 1.7-1.7L8.8 13V6.5a1.1 1.1 0 0 1 2.2 0V11V4.8a1.1 1.1 0 0 1 2.2 0V11V5.8a1.1 1.1 0 0 1 2.2 0v5.7V8a1.1 1.1 0 0 1 2.1 0v6.2c0 2.3-1.2 3.8-2 4.6v2.7" />
      <path d="M8.5 18h7" />
      <path d="M8.5 20.3h7" />
    </>
  ),
  // Neck/collarbone + rounded deltoids + subtle highlight arcs
  SHOULDERS: (
    <>
      <path d="M9.5 4.5V7c0 1-1.5 1.8-3.5 2.4-1.8.6-2.8 2.2-2.8 4.6v5" />
      <path d="M14.5 4.5V7c0 1 1.5 1.8 3.5 2.4 1.8.6 2.8 2.2 2.8 4.6v5" />
      <path d="M9.5 8.5c1.4 1.1 3.6 1.1 5 0" />
      <path d="M7.5 19v-4.5" />
      <path d="M16.5 19v-4.5" />
      <path d="M5.5 11.8a3.2 3.2 0 0 1 2.2-1.2" />
      <path d="M18.5 11.8a3.2 3.2 0 0 0-2.2-1.2" />
    </>
  ),
  // Torso silhouette + spine + lumbar highlight box
  LOWER_BACK: (
    <>
      <path d="M6.5 4c.8 3 1 5.5 0 8.5-.7 2-.8 4.5-.2 7.5" />
      <path d="M17.5 4c-.8 3-1 5.5 0 8.5.7 2 .8 4.5.2 7.5" />
      <path d="M12 4.5v15" />
      <rect x="8.5" y="12.5" width="7" height="5" rx="1.5" />
    </>
  ),
  // Upper torso + spine + scapulae curves
  UPPER_BACK: (
    <>
      <path d="M4.5 9c1.5-2.5 4-3.5 7.5-3.5s6 1 7.5 3.5" />
      <path d="M6.5 10.5l1 9" />
      <path d="M17.5 10.5l-1 9" />
      <path d="M12 5.5v14" />
      <path d="M7.5 9.5c1.8.5 2.5 2 2 4.2-.3 1.2-1.2 1.8-2 1.8" />
      <path d="M16.5 9.5c-1.8.5-2.5 2-2 4.2.3 1.2 1.2 1.8 2 1.8" />
    </>
  ),
  // Bent leg profile + patella circle + motion arc
  KNEES: (
    <>
      <path d="M5 4.5l9.5 4.2c1.8.8 2.4 2.8 1.4 4.5L11.5 20" />
      <path d="M4 9.8l5.8 2.7-2.6 7.5" />
      <circle cx="14.2" cy="11.2" r="1.8" />
      <path d="M18.2 8.2a5.5 5.5 0 0 1 .4 6.2" />
    </>
  ),
  // Shin-to-foot profile + malleolus circle + ankle band
  ANKLES: (
    <>
      <path d="M11 3.5V12c0 1.6 1 2.8 2.6 3.5l5.1 1.7a1.5 1.5 0 0 1-.5 2.8H7.2a1.8 1.8 0 0 1-1.7-1.8V16c0-1.1.5-2.1 1-3V3.5" />
      <circle cx="9" cy="15.2" r="1.5" />
      <path d="M6.5 12H11" />
    </>
  ),
  // Bent arm profile + joint highlight arcs
  ELBOWS: (
    <>
      <path d="M4.5 6.5l5.5 9.8a2.2 2.2 0 0 0 3.6.4l6.4-7.2" />
      <path d="M8.5 4.5l3.5 6.2 4.8-5.2" />
      <path d="M8.5 19a4.5 4.5 0 0 0 6.5.2" />
    </>
  ),
  // Pelvis/hip silhouette + joint arcs
  HIPS: (
    <>
      <path d="M7 4.5c0 2.8-2.5 5-2.5 8.5 0 2.5 1 4.5 2 6.5" />
      <path d="M17 4.5c0 2.8 2.5 5 2.5 8.5 0 2.5-1 4.5-2 6.5" />
      <path d="M10.5 19.5c0-3 .7-4.5 1.5-4.5s1.5 1.5 1.5 4.5" />
      <path d="M6.8 7.5c3.2 1.3 7.2 1.3 10.4 0" />
      <path d="M7.5 11.5a2.5 2.5 0 0 1 0 3.8" />
      <path d="M16.5 11.5a2.5 2.5 0 0 0 0 3.8" />
    </>
  ),
  // Head base + cervical spine + trapezius slope
  NECK: (
    <>
      <path d="M8.5 4.5c0 3 1.2 4.8 3.5 4.8s3.5-1.8 3.5-4.8" />
      <path d="M9.5 8.8V12c0 1.4-2.5 2.4-5.5 3.5" />
      <path d="M14.5 8.8V12c0 1.4 2.5 2.4 5.5 3.5" />
      <path d="M12 10.5V18" />
      <path d="M10.5 13h3" />
      <path d="M10.5 15.8h3" />
    </>
  ),
  // Flexed biceps/forearm silhouette
  ARMS: (
    <>
      <path d="M4 18.5h11.5a3.5 3.5 0 0 0 3.5-3.5c0-1.8-.6-3.4-1.5-5.2l.8-2.2a1.6 1.6 0 0 0-3-1.2l-1.6 3.5 1.5 3.2" />
      <path d="M4.5 13.5c2-2 5.5-2.2 7.8-.2" />
    </>
  ),
  // Side-profile foot arch + heel + toes
  FEET: (
    <>
      <path d="M7.5 5v5.5c0 1.4 1.2 2.4 2.8 3l8 2.4a1.8 1.8 0 0 1-.5 3.5H15c-1.8 0-3.2-.8-4.8-.8-1.3 0-2.4.8-3.8.8H5.5a2 2 0 0 1-2-2v-2.2c0-1.5.7-2.6 1.2-3.7V5" />
      <path d="M16.5 16.4c.5 1 .5 2 0 3" />
    </>
  ),
};

const FALLBACK_PATH = (
  <>
    <circle cx="12" cy="12" r="7.5" />
    <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" />
  </>
);

function normalizeArea(area: string): string {
  return area.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function BodyPartIcon({ area, size = 16, className }: { area: string; size?: number; className?: string }) {
  const key = normalizeArea(area);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {PATHS[key] ?? FALLBACK_PATH}
    </svg>
  );
}
