import type { Apparatus, PrepIconId } from '../types';
import { hexToPdfRgb, type PdfPage, type PdfRgb } from './pdfWriter';

export interface ClassicToneColors {
  bg: PdfRgb;
  border: PdfRgb;
  ink: PdfRgb;
  soft: PdfRgb;
  accent: PdfRgb;
}

// Exact Classic · Light tokens from src/styles/theme-tokens.css (lines 62–86).
export const CLASSIC_LIGHT_PALETTE: {
  canvas: PdfRgb;
  card: PdfRgb;
  inset: PdfRgb;
  hover: PdfRgb;
  border: PdfRgb;
  ink: PdfRgb;
  muted: PdfRgb;
  white: PdfRgb;
} = {
  canvas: hexToPdfRgb('#EFE9DD'),
  card: hexToPdfRgb('#FBF8F2'),
  inset: hexToPdfRgb('#EFE9DD'),
  hover: hexToPdfRgb('#E6DECF'),
  border: hexToPdfRgb('#E2D9C8'),
  ink: hexToPdfRgb('#24201C'),
  muted: hexToPdfRgb('#645C53'),
  white: hexToPdfRgb('#FFFFFF'),
};

const PALETTE_FAMILIES = {
  green: {
    bg: hexToPdfRgb('#C9EFD3'),
    border: hexToPdfRgb('#17432A'),
    ink: hexToPdfRgb('#17432A'),
    soft: hexToPdfRgb('#E6F8EB'),
    accent: hexToPdfRgb('#2B7148'),
  },
  rose: {
    bg: hexToPdfRgb('#F6D0D0'),
    border: hexToPdfRgb('#702D32'),
    ink: hexToPdfRgb('#702D32'),
    soft: hexToPdfRgb('#FBE9E9'),
    accent: hexToPdfRgb('#A04650'),
  },
  sky: {
    bg: hexToPdfRgb('#CFE7FE'),
    border: hexToPdfRgb('#183F66'),
    ink: hexToPdfRgb('#183F66'),
    soft: hexToPdfRgb('#E8F3FF'),
    accent: hexToPdfRgb('#2E6CA8'),
  },
  peach: {
    bg: hexToPdfRgb('#FAE0B4'),
    border: hexToPdfRgb('#6F4410'),
    ink: hexToPdfRgb('#6F4410'),
    soft: hexToPdfRgb('#FDF3E0'),
    accent: hexToPdfRgb('#955B12'),
  },
  gold: {
    bg: hexToPdfRgb('#F7E9AA'),
    border: hexToPdfRgb('#5D4911'),
    ink: hexToPdfRgb('#5D4911'),
    soft: hexToPdfRgb('#FCF4D6'),
    accent: hexToPdfRgb('#7F6310'),
  },
  lavender: {
    bg: hexToPdfRgb('#E2D6FF'),
    border: hexToPdfRgb('#49346F'),
    ink: hexToPdfRgb('#49346F'),
    soft: hexToPdfRgb('#F0E9FF'),
    accent: hexToPdfRgb('#6B518F'),
  },
  teal: {
    bg: hexToPdfRgb('#CDEEEA'),
    border: hexToPdfRgb('#0F4A47'),
    ink: hexToPdfRgb('#0F4A47'),
    soft: hexToPdfRgb('#E6F7F5'),
    accent: hexToPdfRgb('#186F6A'),
  },
  sand: {
    bg: hexToPdfRgb('#DEC9A8'),
    border: hexToPdfRgb('#43341B'),
    ink: hexToPdfRgb('#43341B'),
    soft: hexToPdfRgb('#EFE3CE'),
    accent: hexToPdfRgb('#785E30'),
  },
  coral: {
    bg: hexToPdfRgb('#FFD8CA'),
    border: hexToPdfRgb('#7A2B18'),
    ink: hexToPdfRgb('#7A2B18'),
    soft: hexToPdfRgb('#FFEDE6'),
    accent: hexToPdfRgb('#A93B20'),
  },
  indigo: {
    bg: hexToPdfRgb('#D5DCFF'),
    border: hexToPdfRgb('#25306F'),
    ink: hexToPdfRgb('#25306F'),
    soft: hexToPdfRgb('#EAEFFF'),
    accent: hexToPdfRgb('#3C4CB0'),
  },
  lime: {
    bg: hexToPdfRgb('#DCF2B8'),
    border: hexToPdfRgb('#2F4F14'),
    ink: hexToPdfRgb('#2F4F14'),
    soft: hexToPdfRgb('#EFFAD9'),
    accent: hexToPdfRgb('#45731D'),
  },
  magenta: {
    bg: hexToPdfRgb('#FAD4EC'),
    border: hexToPdfRgb('#6D1D51'),
    ink: hexToPdfRgb('#6D1D51'),
    soft: hexToPdfRgb('#FDEAF6'),
    accent: hexToPdfRgb('#9B2B74'),
  },
} satisfies Record<string, ClassicToneColors>;

const NEUTRAL_TONE: ClassicToneColors = {
  bg: CLASSIC_LIGHT_PALETTE.inset,
  border: CLASSIC_LIGHT_PALETTE.border,
  ink: CLASSIC_LIGHT_PALETTE.ink,
  soft: CLASSIC_LIGHT_PALETTE.card,
  accent: CLASSIC_LIGHT_PALETTE.ink,
};

const TONE_MAP: Readonly<Record<string, ClassicToneColors>> = {
  FX: PALETTE_FAMILIES.green,
  PH: PALETTE_FAMILIES.rose,
  SR: PALETTE_FAMILIES.sky,
  VT: PALETTE_FAMILIES.peach,
  PB: PALETTE_FAMILIES.gold,
  HB: PALETTE_FAMILIES.lavender,
  UB: PALETTE_FAMILIES.lavender,
  SB: PALETTE_FAMILIES.magenta,
  BB: PALETTE_FAMILIES.rose,
  MT: PALETTE_FAMILIES.indigo,
  COND: PALETTE_FAMILIES.teal,
  DAILY: PALETTE_FAMILIES.sand,
  CORAL: PALETTE_FAMILIES.coral,
  INDIGO: PALETTE_FAMILIES.indigo,
  LIME: PALETTE_FAMILIES.lime,
  MAGENTA: PALETTE_FAMILIES.magenta,
  OK: PALETTE_FAMILIES.green,
  FAIL: PALETTE_FAMILIES.rose,
  NEUTRAL: NEUTRAL_TONE,
};

export function getClassicTone(tone: string): ClassicToneColors {
  return TONE_MAP[tone] ?? NEUTRAL_TONE;
}

const ICON_VIEWBOX: readonly [number, number, number, number] = [0, 0, 24, 24];

interface IconRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rx?: number;
}

interface IconCircle {
  cx: number;
  cy: number;
  r: number;
}

interface VectorIconSpec {
  paths?: readonly string[];
  rects?: readonly IconRect[];
  circles?: readonly IconCircle[];
}

function drawVectorIcon(
  page: PdfPage,
  spec: VectorIconSpec,
  cx: number,
  cy: number,
  size: number,
  color: PdfRgb,
  strokeUnits = 2,
): void {
  if (size <= 0) return;
  const x = cx - size / 2;
  const y = cy - size / 2;
  const scale = size / 24;
  const lineWidth = strokeUnits * scale;
  const target = { x, y, w: size, h: size };

  if (spec.rects) {
    for (const r of spec.rects) {
      page.drawRect(x + r.x * scale, y + r.y * scale, r.w * scale, r.h * scale, {
        stroke: color,
        lineWidth,
        radius: (r.rx ?? 0) * scale,
      });
    }
  }
  if (spec.circles) {
    for (const c of spec.circles) {
      page.drawCircle(x + c.cx * scale, y + c.cy * scale, c.r * scale, {
        stroke: color,
        lineWidth,
      });
    }
  }
  if (spec.paths) {
    for (const d of spec.paths) {
      page.drawSvgPath(d, ICON_VIEWBOX, target, {
        stroke: color,
        lineWidth,
        lineCap: 1,
        lineJoin: 1,
      });
    }
  }
}

// Exact 24×24 SVG geometry from src/components/common/ApparatusIcon.tsx.
const APPARATUS_ICONS: Record<Apparatus, VectorIconSpec> = {
  FX: {
    rects: [
      { x: 3, y: 3, w: 18, h: 18, rx: 1.5 },
      { x: 7, y: 7, w: 10, h: 10, rx: 1 },
    ],
  },
  PH: {
    paths: [
      'M3 10c0-.6.4-1 1-1h16c.6 0 1 .4 1 1v1.5c0 .5-.2 1-.6 1.3L18 14.5H6l-2.4-1.7c-.4-.3-.6-.8-.6-1.3V10Z',
      'M9.5 9V6.5',
      'M14.5 9V6.5',
      'M8 14.5 5.5 20',
      'M16 14.5 18.5 20',
    ],
  },
  SR: {
    paths: ['M4 3.5h16', 'M7.5 3.5v8.5', 'M16.5 3.5v8.5'],
    circles: [
      { cx: 7.5, cy: 15.5, r: 3.5 },
      { cx: 16.5, cy: 15.5, r: 3.5 },
    ],
  },
  VT: {
    paths: [
      'M3.6 11.6 7.8 6.8A2.8 2.8 0 0 1 10 5.5h9a2 2 0 0 1 0 4h-8.2L6.4 14a1.7 1.7 0 0 1-2.8-2.4Z',
      'M13 9.5v2.5',
    ],
    rects: [{ x: 11, y: 12, w: 4, h: 8, rx: 1 }],
  },
  PB: {
    paths: [
      'M3.5 8 15 4.5',
      'M9 14 20.5 10.5',
      'M5.5 7.4V18',
      'M13.5 5v9',
      'M11 13.4V20.5',
      'M19 11v7.5',
    ],
  },
  HB: {
    paths: ['M5 20V5h14v15'],
  },
  UB: {
    paths: [
      'M3 5h9',
      'M12 12h9',
      'M4.5 5v15',
      'M10 5v15',
      'M14 12v8',
      'M19.5 12v8',
      'M2.5 20h19',
    ],
  },
  SB: {
    paths: [
      'M4 20V5h16v15',
      'M9 5v6.5a1.5 1.5 0 0 0 3 0V5',
      'M12 5v6.5a1.5 1.5 0 0 0 3 0V5',
    ],
  },
  BB: {
    rects: [{ x: 2.5, y: 9, w: 19, h: 3.5, rx: 1 }],
    paths: ['M7 12.5 4.5 19.5', 'M17 12.5 19.5 19.5'],
  },
  MT: {
    paths: [
      'M3 13.5 19 6.5a1.5 1.5 0 0 1 2 .8l.6 1.5a1.5 1.5 0 0 1-.8 2L4.8 17.8a1.5 1.5 0 0 1-2-.8l-.6-1.5a1.5 1.5 0 0 1 .8-2Z',
      'M7 16.8 5.5 20.5',
      'M18 12.1 19.5 20.5',
      'M11 15.2 11.8 19',
    ],
  },
};

export function drawApparatusIcon(
  page: PdfPage,
  apparatus: Apparatus,
  cx: number,
  cy: number,
  size: number,
  color: PdfRgb,
): void {
  const spec = APPARATUS_ICONS[apparatus];
  if (!spec) return;
  drawVectorIcon(page, spec, cx, cy, size, color, 2);
}

// Crisp 24×24 vector strokes matching the 10 PrepIconId glyphs in PrepIcon.tsx.
const PREP_ICONS: Record<PrepIconId, VectorIconSpec> = {
  DUMBBELL: {
    paths: [
      'M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z',
      'm2.5 21.5 1.4-1.4',
      'm20.1 3.9 1.4-1.4',
      'M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z',
      'm9.6 14.4 4.8-4.8',
    ],
  },
  MUSIC: {
    paths: ['M9 18V5l12-2v13'],
    circles: [
      { cx: 6, cy: 18, r: 3 },
      { cx: 18, cy: 16, r: 3 },
    ],
  },
  FLAME: {
    paths: [
      'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5Z',
    ],
  },
  STRETCH: {
    paths: [
      'M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2',
    ],
  },
  SHIELD: {
    paths: [
      'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1Z',
      'M9 12l2 2 4-4',
    ],
  },
  HEART_PULSE: {
    paths: [
      'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
      'M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27',
    ],
  },
  TIMER: {
    paths: ['M10 2h4', 'M12 14l3-3'],
    circles: [{ cx: 12, cy: 14, r: 8 }],
  },
  ZAP: {
    paths: [
      'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14Z',
    ],
  },
  TARGET: {
    circles: [
      { cx: 12, cy: 12, r: 10 },
      { cx: 12, cy: 12, r: 6 },
      { cx: 12, cy: 12, r: 2 },
    ],
  },
  LIST: {
    rects: [{ x: 3, y: 5, w: 6, h: 6, rx: 1 }],
    paths: ['M3 17l2 2 4-4', 'M13 6h8', 'M13 12h8', 'M13 18h8'],
  },
};

export function drawPrepIcon(
  page: PdfPage,
  icon: PrepIconId,
  cx: number,
  cy: number,
  size: number,
  color: PdfRgb,
): void {
  const spec = PREP_ICONS[icon] ?? PREP_ICONS.DUMBBELL;
  drawVectorIcon(page, spec, cx, cy, size, color, 2);
}

export function drawBackArrowIcon(
  page: PdfPage,
  cx: number,
  cy: number,
  size: number,
  color: PdfRgb,
): void {
  drawVectorIcon(
    page,
    { paths: ['M12 19V5', 'M6 11l6-6 6 6'] },
    cx,
    cy,
    size,
    color,
    2.2,
  );
}

/** Compact document indicator drawn on timetable tiles linked to a plan card. */
export function drawPlanLinkIcon(
  page: PdfPage,
  cx: number,
  cy: number,
  size: number,
  color: PdfRgb,
): void {
  drawVectorIcon(
    page,
    {
      rects: [{ x: 4, y: 2.5, w: 16, h: 19, rx: 3 }],
      paths: ['M8 8.5h8', 'M8 12.5h8', 'M8 16.5h5'],
    },
    cx,
    cy,
    size,
    color,
    2.1,
  );
}

// Exact geometry and colours from public/kohei-logo-light.svg (outer <g> coordinate space).
const LOGO_INK = hexToPdfRgb('#111114');
const LOGO_RED = hexToPdfRgb('#EF4444');
const EMBLEM_SCALE = 0.30724404761904756;
const EMBLEM_TX = 180.79;
const EMBLEM_TY = 138.861;

// Tight bounding box of the rendered Kohei emblem + "ohei" wordmark inside outer <g>.
const LOGO_VB_X = 133.17;
const LOGO_VB_Y = 87.24;
const LOGO_VB_W = 370.83;
const LOGO_VB_H = 104.52;
const LOGO_VIEWBOX: readonly [number, number, number, number] = [
  LOGO_VB_X,
  LOGO_VB_Y,
  LOGO_VB_W,
  LOGO_VB_H,
];

function emblemToOuter(ex: number, ey: number): readonly [number, number] {
  // Matches translate(180.79, 138.861) rotate(-90) scale(0.307244...) translate(-256, -256).
  return [
    EMBLEM_TX + EMBLEM_SCALE * (ey - 256),
    EMBLEM_TY - EMBLEM_SCALE * (ex - 256),
  ];
}

function fmtLogoCoord(n: number): string {
  return n.toFixed(3);
}

function buildRotatedFootPath(xLeft: number, xRight: number): string {
  const r = 30 * EMBLEM_SCALE;
  const p0 = emblemToOuter(xLeft, 170);
  const p1 = emblemToOuter(xLeft, 131);
  const p2 = emblemToOuter(xRight, 131);
  const p3 = emblemToOuter(xRight, 170);
  return `M${fmtLogoCoord(p0[0])} ${fmtLogoCoord(p0[1])}L${fmtLogoCoord(p1[0])} ${fmtLogoCoord(p1[1])}A${fmtLogoCoord(r)} ${fmtLogoCoord(r)} 0 0 1 ${fmtLogoCoord(p2[0])} ${fmtLogoCoord(p2[1])}L${fmtLogoCoord(p3[0])} ${fmtLogoCoord(p3[1])}Z`;
}

const LOGO_FOOT_1 = buildRotatedFootPath(145, 205);
const LOGO_FOOT_2 = buildRotatedFootPath(307, 367);
const LOGO_CHEVRON_POINTS: readonly (readonly [number, number])[] = [
  emblemToOuter(132, 364),
  emblemToOuter(256, 228),
  emblemToOuter(380, 364),
];
const LOGO_BAR_MIN = emblemToOuter(424, 166);
const LOGO_BAR_MAX = emblemToOuter(88, 244);
const LOGO_BAR_X = Math.min(LOGO_BAR_MIN[0], LOGO_BAR_MAX[0]);
const LOGO_BAR_Y = Math.min(LOGO_BAR_MIN[1], LOGO_BAR_MAX[1]);
const LOGO_BAR_W = Math.abs(LOGO_BAR_MAX[0] - LOGO_BAR_MIN[0]);
const LOGO_BAR_H = Math.abs(LOGO_BAR_MAX[1] - LOGO_BAR_MIN[1]);
const LOGO_BAR_R = 28 * EMBLEM_SCALE;

// Verbatim wordmark paths from public/kohei-logo-light.svg ("o", "h", "e", "i", and red "i" dot).
const LOGO_WORDMARK_INK_PATHS: readonly string[] = [
  'M270.98 191.61Q264.31 191.61 257.7 188.99Q251.1 186.36 245.71 181.53Q240.31 176.7 237.19 169.96Q234.06 163.21 234.06 154.98Q234.06 147.31 236.9 140.71Q239.74 134.1 244.85 128.99Q249.97 123.88 256.57 120.97Q263.17 118.06 270.7 118.06Q280.92 118.06 289.23 122.96Q297.54 127.86 302.51 136.23Q307.48 144.61 307.48 154.84Q307.48 163.5 304.28 170.24Q301.09 176.99 295.76 181.82Q290.44 186.64 283.98 189.13Q277.51 191.61 270.98 191.61ZM270.7 170.17Q274.11 170.17 277.66 168.47Q281.21 166.76 283.62 163.36Q286.03 159.95 286.03 154.69Q286.03 150.15 284.05 146.74Q282.06 143.33 278.58 141.42Q275.1 139.5 270.56 139.5Q266.3 139.5 262.96 141.49Q259.62 143.48 257.56 146.95Q255.5 150.43 255.5 154.84Q255.5 159.95 257.85 163.43Q260.19 166.91 263.74 168.54Q267.29 170.17 270.7 170.17Z',
  'M329.86 190.48Q324.75 190.48 322.48 188.99Q320.21 187.5 319.71 185.01Q319.21 182.53 319.21 179.69V97.89Q319.21 95.05 319.78 92.64Q320.35 90.23 322.62 88.73Q324.89 87.24 330 87.24Q335.26 87.24 337.46 88.81Q339.66 90.37 340.16 92.78Q340.65 95.2 340.65 98.04V127Q343.21 124.31 347.26 121.89Q351.3 119.48 356.84 119.48Q365.65 119.48 372.67 123.95Q379.7 128.42 383.89 136.23Q388.08 144.04 388.08 154.13V179.83Q388.08 182.67 387.51 185.08Q386.95 187.5 384.82 188.99Q382.69 190.48 377.29 190.48Q372.32 190.48 369.98 188.99Q367.63 187.5 367.14 185.01Q366.64 182.53 366.64 179.69V153.98Q366.64 149.87 365.22 146.95Q363.8 144.04 361.03 142.34Q358.26 140.64 354.29 140.64Q349.03 140.64 345.13 143.83Q341.22 147.03 340.65 151.57V179.83Q340.65 182.67 340.09 185.08Q339.52 187.5 337.32 188.99Q335.12 190.48 329.86 190.48Z',
  'M437.16 191.76Q427.22 191.76 420.05 188.49Q412.88 185.22 408.34 179.9Q403.79 174.57 401.59 168.04Q399.39 161.51 399.39 154.98Q399.39 144.33 404.22 136.09Q409.05 127.86 417.57 123.1Q426.09 118.34 437.16 118.34Q445.4 118.34 451.43 120.97Q457.47 123.6 461.38 127.78Q465.28 131.97 467.2 136.8Q469.11 141.63 469.11 146.03Q469.11 153.84 465.35 157.6Q461.59 161.37 455.77 161.37H421.97Q422.25 165.06 424.6 167.62Q426.94 170.17 430.49 171.59Q434.04 173.01 438.02 173.01Q441.42 173.01 443.98 172.66Q446.54 172.3 448.38 171.66Q450.23 171.02 451.79 170.38Q453.35 169.75 454.56 169.32Q455.77 168.89 456.9 168.75Q459.03 168.61 460.81 169.96Q462.58 171.31 464 174.01Q465 175.57 465.35 176.99Q465.71 178.41 465.71 179.83Q465.71 183.24 462.23 185.93Q458.75 188.63 452.43 190.19Q446.11 191.76 437.16 191.76ZM421.97 149.72H444.41Q446.68 149.72 447.74 148.94Q448.81 148.16 448.81 145.89Q448.81 143.33 447.25 141.42Q445.68 139.5 443.06 138.44Q440.43 137.37 437.02 137.37Q432.62 137.37 429.21 139.07Q425.8 140.78 423.89 143.62Q421.97 146.46 421.97 149.72Z',
  'M493.06 190.48Q487.81 190.48 485.61 188.99Q483.41 187.5 482.91 185.01Q482.41 182.53 482.41 179.83V130.27Q482.41 127.43 482.91 125.02Q483.41 122.6 485.68 121.11Q487.95 119.62 493.2 119.62Q498.32 119.62 500.52 121.18Q502.72 122.74 503.22 125.16Q503.71 127.57 503.71 130.55V179.97Q503.71 182.67 503.22 185.15Q502.72 187.64 500.52 189.06Q498.32 190.48 493.06 190.48Z',
];
const LOGO_WORDMARK_DOT_PATH =
  'M493.06 109.25Q487.67 109.25 485.39 107.69Q483.12 106.13 482.62 103.57Q482.13 101.02 482.13 98.18Q482.13 95.2 482.7 92.71Q483.26 90.23 485.54 88.73Q487.81 87.24 493.2 87.24Q498.46 87.24 500.73 88.81Q503 90.37 503.5 92.92Q504 95.48 504 98.32Q504 101.16 503.5 103.72Q503 106.27 500.73 107.76Q498.46 109.25 493.06 109.25Z';

export function drawKoheiFooterLogo(
  page: PdfPage,
  x: number,
  y: number,
  height: number,
): void {
  if (height <= 0) return;
  const scale = height / LOGO_VB_H;
  const width = LOGO_VB_W * scale;
  const target = { x, y, w: width, h: height };
  const mapX = (ox: number) => x + (ox - LOGO_VB_X) * scale;
  const mapY = (oy: number) => y + (oy - LOGO_VB_Y) * scale;

  // Emblem red feet + dark chevron + dark vertical rounded bar.
  page.drawSvgPath(LOGO_FOOT_1, LOGO_VIEWBOX, target, { fill: LOGO_RED });
  page.drawSvgPath(LOGO_FOOT_2, LOGO_VIEWBOX, target, { fill: LOGO_RED });
  page.drawPolyline(
    LOGO_CHEVRON_POINTS.map(([px, py]) => [mapX(px), mapY(py)] as const),
    {
      stroke: LOGO_INK,
      lineWidth: 68 * EMBLEM_SCALE * scale,
      lineCap: 1,
      lineJoin: 1,
    },
  );
  page.drawRect(
    mapX(LOGO_BAR_X),
    mapY(LOGO_BAR_Y),
    LOGO_BAR_W * scale,
    LOGO_BAR_H * scale,
    { fill: LOGO_INK, radius: LOGO_BAR_R * scale },
  );

  // Wordmark "ohei" (use evenodd so counters of "o" and "e" always remain open).
  for (const d of LOGO_WORDMARK_INK_PATHS) {
    page.drawSvgPath(d, LOGO_VIEWBOX, target, { fill: LOGO_INK, fillRule: 'evenodd' });
  }
  page.drawSvgPath(LOGO_WORDMARK_DOT_PATH, LOGO_VIEWBOX, target, { fill: LOGO_RED });
}
