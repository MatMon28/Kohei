import type { Translations } from '../i18n/translations';
import type { Apparatus, Language } from '../types';
import type { CoachPdfTimetableTile } from './coachPdfModel';
import {
  CLASSIC_LIGHT_PALETTE,
  drawApparatusIcon,
  drawKoheiFooterLogo,
  drawPrepIcon,
  getClassicTone,
} from './coachPdfVectors';
import { formatDay } from './dates';
import {
  A4_LANDSCAPE_HEIGHT,
  A4_LANDSCAPE_WIDTH,
  measureTextWidth,
  type PdfFontName,
  type PdfPage,
  type PdfRgb,
} from './pdfWriter';
import { fmt } from './search';

export const MARGIN_X = 16;
const MARGIN_TOP = 14;
const HEADER_H = 24;
const HEADER_GAP = 6;
const FOOTER_H = 24;
const FOOTER_GAP = 6;
export const CONTENT_TOP = MARGIN_TOP + HEADER_H + HEADER_GAP;
export const CONTENT_BOTTOM = A4_LANDSCAPE_HEIGHT - FOOTER_H - FOOTER_GAP;
export const CONTENT_W = A4_LANDSCAPE_WIDTH - MARGIN_X * 2;
export const CONTENT_H = CONTENT_BOTTOM - CONTENT_TOP;

export interface PendingLink {
  timetablePageIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
  planCardId: string;
}

export interface PillSpec {
  text: string;
  bg: PdfRgb;
  border?: PdfRgb;
  ink: PdfRgb;
  font?: PdfFontName;
  size?: number;
  padX?: number;
  height?: number;
  lineWidth?: number;
  radius?: number;
}

export interface PlacedPill {
  spec: PillSpec;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

export const lineH = (size: number, factor = 1.3): number => size * factor;

export const baseMid = (y: number, h: number, size: number): number =>
  y + h / 2 + size * 0.33;

export function layoutPills(
  specs: readonly PillSpec[],
  maxW: number,
  gapX = 4,
  gapY = 3,
): { pills: PlacedPill[]; height: number } {
  if (specs.length === 0) return { pills: [], height: 0 };
  const pills: PlacedPill[] = [];
  let cx = 0;
  let cy = 0;
  let rowH = 0;
  for (const spec of specs) {
    const w = Math.min(
      maxW,
      measureTextWidth(spec.text, spec.size ?? 6.8, spec.font ?? 'bold') +
        (spec.padX ?? 5.5) * 2,
    );
    const h = spec.height ?? 13;
    if (cx > 0 && cx + w > maxW) {
      cx = 0;
      cy += rowH + gapY;
      rowH = 0;
    }
    pills.push({ spec, x: cx, y: cy, w, h });
    cx += w + gapX;
    if (h > rowH) rowH = h;
  }
  return { pills, height: cy + rowH };
}

export function drawPill(
  page: PdfPage,
  x: number,
  y: number,
  w: number,
  h: number,
  spec: PillSpec,
): void {
  const font = spec.font ?? 'bold';
  const size = spec.size ?? 6.8;
  const padX = spec.padX ?? 5.5;
  page.drawRect(x, y, w, h, {
    fill: spec.bg,
    stroke: spec.border,
    lineWidth: spec.lineWidth ?? 0.65,
    radius: spec.radius ?? h / 2,
  });
  page.drawText(spec.text, x + w / 2, baseMid(y, h, size), {
    font,
    size,
    color: spec.ink,
    align: 'center',
    maxWidth: Math.max(2, w - padX * 2),
  });
}

export function drawPills(
  page: PdfPage,
  ox: number,
  oy: number,
  pills: readonly PlacedPill[],
): void {
  for (const p of pills) {
    drawPill(page, ox + p.x, oy + p.y, p.w, p.h, p.spec);
  }
}

export function fillCanvas(page: PdfPage): void {
  page.drawRect(0, 0, page.width, page.height, {
    fill: CLASSIC_LIGHT_PALETTE.canvas,
  });
}

export function dateLabelFor(
  mode: 'DAY' | 'WEEK',
  date: string,
  weekStart: string,
  weekEnd: string,
  lang: Language,
): string {
  return mode === 'DAY'
    ? formatDay(date, lang, 'long')
    : `${formatDay(weekStart, lang, 'short')} – ${formatDay(weekEnd, lang, 'short')}`;
}

export function drawTimetableHeader(
  page: PdfPage,
  dateText: string | null,
  groups: ReadonlyArray<{ id: string; name: string; tone: string }>,
): void {
  const y = MARGIN_TOP;
  let dateMaxW = CONTENT_W;
  if (groups.length > 0) {
    const gap = 4;
    const pillH = 16;
    const pillY = y + (HEADER_H - pillH) / 2;
    const maxArea = dateText ? CONTENT_W * 0.64 : CONTENT_W;
    const widths = groups.map((g) =>
      Math.min(130, measureTextWidth(g.name, 7.5, 'bold') + 14),
    );
    const total =
      widths.reduce((s, w) => s + w, 0) + gap * Math.max(0, groups.length - 1);
    const scale = total > maxArea ? maxArea / total : 1;
    let right = A4_LANDSCAPE_WIDTH - MARGIN_X;
    for (let i = groups.length - 1; i >= 0; i -= 1) {
      const tone = getClassicTone(groups[i].tone);
      const w = Math.max(24, widths[i] * scale);
      drawPill(page, right - w, pillY, w, pillH, {
        text: groups[i].name,
        bg: tone.bg,
        border: tone.border,
        ink: tone.ink,
        size: 7.5,
        padX: 6,
        height: pillH,
        lineWidth: 0.75,
        radius: 8,
      });
      right -= w + gap;
    }
    dateMaxW = Math.max(80, right - MARGIN_X - 8);
  }
  if (dateText) {
    page.drawText(dateText, MARGIN_X + 2, baseMid(y, HEADER_H, 11), {
      font: 'bold',
      size: 11,
      color: CLASSIC_LIGHT_PALETTE.ink,
      maxWidth: dateMaxW,
    });
  }
}

export function drawPlanHeader(
  page: PdfPage,
  heading: string,
  dateText: string | null,
): void {
  const y = MARGIN_TOP;
  const dateW = dateText ? measureTextWidth(dateText, 9, 'regular') + 12 : 0;
  page.drawText(heading, MARGIN_X + 2, baseMid(y, HEADER_H, 10.5), {
    font: 'bold',
    size: 10.5,
    color: CLASSIC_LIGHT_PALETTE.ink,
    maxWidth: Math.max(80, CONTENT_W - dateW),
  });
  if (dateText) {
    page.drawText(
      dateText,
      A4_LANDSCAPE_WIDTH - MARGIN_X - 2,
      baseMid(y, HEADER_H, 9),
      {
        font: 'regular',
        size: 9,
        color: CLASSIC_LIGHT_PALETTE.muted,
        align: 'right',
      },
    );
  }
}

export function drawFooter(
  page: PdfPage,
  pageIndex: number,
  total: number,
  t: Translations,
): void {
  drawKoheiFooterLogo(page, MARGIN_X, page.height - 20, 14);
  page.drawText(
    fmt(t.coach.pdf.pageOf, { page: pageIndex + 1, total }),
    A4_LANDSCAPE_WIDTH - MARGIN_X - 2,
    page.height - 10,
    {
      font: 'regular',
      size: 8,
      color: CLASSIC_LIGHT_PALETTE.muted,
      align: 'right',
    },
  );
}

export function drawGlyph(
  page: PdfPage,
  kind: 'APPARATUS' | 'PREP',
  activity: string,
  prepIcon: CoachPdfTimetableTile['prepIcon'],
  cx: number,
  cy: number,
  size: number,
  color: PdfRgb,
): void {
  if (kind === 'APPARATUS') {
    drawApparatusIcon(page, activity as Apparatus, cx, cy, size, color);
  } else {
    drawPrepIcon(page, prepIcon, cx, cy, size, color);
  }
}
