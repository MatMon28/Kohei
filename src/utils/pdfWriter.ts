/**
 * Zero-dependency PDF 1.4 vector & text writer.
 * Uses top-down layout coordinates on A4 Landscape pages (default),
 * WinAnsi-encoded Helvetica / Helvetica-Bold Type1 fonts with AFM width metrics,
 * vector primitives + SVG path parsing, and native internal `/Link` annotations.
 */

export const A4_LANDSCAPE_WIDTH = 841.89;
export const A4_LANDSCAPE_HEIGHT = 595.28;

export type PdfFontName = 'regular' | 'bold';
export type PdfRgb = readonly [number, number, number];

export interface PdfTextOptions {
  font?: PdfFontName;
  size: number;
  color?: PdfRgb;
  align?: 'left' | 'center' | 'right';
  maxWidth?: number;
}

export interface PdfRectStyle {
  fill?: PdfRgb;
  stroke?: PdfRgb;
  lineWidth?: number;
  radius?: number;
  dash?: readonly number[];
}

export interface PdfPathStyle {
  fill?: PdfRgb;
  stroke?: PdfRgb;
  lineWidth?: number;
  lineCap?: 0 | 1 | 2;
  lineJoin?: 0 | 1 | 2;
  fillRule?: 'nonzero' | 'evenodd';
}

export interface PdfLinkTarget {
  pageIndex: number;
  /** Top-down Y coordinate (0 = top of target page). */
  yTop: number;
}

interface PdfInternalLink {
  x: number;
  y: number;
  w: number;
  h: number;
  target: PdfLinkTarget;
}

const KAPPA = 0.55228475;
const encoder = new TextEncoder();

// Standard Adobe AFM 1000-unit widths for ASCII 0x20..0x7E.
const HELVETICA_REGULAR_ASCII: readonly number[] = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const HELVETICA_BOLD_ASCII: readonly number[] = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

// Unicode code point -> Windows-1252 byte for 0x80..0x9F.
const CP1252_HIGH: Readonly<Record<number, number>> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f,
};

// Map WinAnsi 0x80..0xFF bytes to [regularWidth, boldWidth] in 1000-em units.
const WINANSI_SPECIAL_WIDTHS: Readonly<Record<number, readonly [number, number]>> = {
  0x80: [556, 556], 0x82: [222, 278], 0x83: [556, 556], 0x84: [333, 500],
  0x85: [1000, 1000], 0x86: [556, 556], 0x87: [556, 556], 0x88: [333, 333],
  0x89: [1000, 1000], 0x8b: [333, 333], 0x8c: [1000, 1000], 0x91: [222, 278],
  0x92: [222, 278], 0x93: [333, 500], 0x94: [333, 500], 0x95: [350, 350],
  0x96: [556, 556], 0x97: [1000, 1000], 0x98: [333, 333], 0x99: [1000, 1000],
  0x9b: [333, 333], 0x9c: [944, 944], 0xa0: [278, 278], 0xa1: [333, 333],
  0xa2: [556, 556], 0xa3: [556, 556], 0xa4: [556, 556], 0xa5: [556, 556],
  0xa6: [260, 280], 0xa7: [556, 556], 0xa8: [333, 333], 0xa9: [737, 737],
  0xaa: [370, 370], 0xab: [556, 556], 0xac: [584, 584], 0xad: [333, 333],
  0xae: [737, 737], 0xaf: [333, 333], 0xb0: [400, 400], 0xb1: [584, 584],
  0xb2: [333, 333], 0xb3: [333, 333], 0xb4: [333, 333], 0xb5: [556, 611],
  0xb6: [537, 556], 0xb7: [278, 333], 0xb8: [333, 333], 0xb9: [333, 333],
  0xba: [365, 365], 0xbb: [556, 556], 0xbc: [834, 834], 0xbd: [834, 834],
  0xbe: [834, 834], 0xbf: [611, 611], 0xc6: [1000, 1000], 0xd0: [722, 722],
  0xd7: [584, 584], 0xdf: [611, 611], 0xe6: [889, 889], 0xf0: [556, 611],
  0xf7: [584, 584], 0xfe: [556, 611],
};

// Accented WinAnsi bytes share exact AFM widths with their base ASCII letter.
const WINANSI_BASE_LETTER: Readonly<Record<number, number>> = {
  0x8a: 0x53, 0x8e: 0x5a, 0x9a: 0x73, 0x9e: 0x7a, 0x9f: 0x59,
  0xc0: 0x41, 0xc1: 0x41, 0xc2: 0x41, 0xc3: 0x41, 0xc4: 0x41, 0xc5: 0x41,
  0xc7: 0x43, 0xc8: 0x45, 0xc9: 0x45, 0xca: 0x45, 0xcb: 0x45,
  0xcc: 0x49, 0xcd: 0x49, 0xce: 0x49, 0xcf: 0x49, 0xd1: 0x4e,
  0xd2: 0x4f, 0xd3: 0x4f, 0xd4: 0x4f, 0xd5: 0x4f, 0xd6: 0x4f, 0xd8: 0x4f,
  0xd9: 0x55, 0xda: 0x55, 0xdb: 0x55, 0xdc: 0x55, 0xdd: 0x59, 0xde: 0x50,
  0xe0: 0x61, 0xe1: 0x61, 0xe2: 0x61, 0xe3: 0x61, 0xe4: 0x61, 0xe5: 0x61,
  0xe7: 0x63, 0xe8: 0x65, 0xe9: 0x65, 0xea: 0x65, 0xeb: 0x65,
  0xec: 0x69, 0xed: 0x69, 0xee: 0x69, 0xef: 0x69, 0xf1: 0x6e,
  0xf2: 0x6f, 0xf3: 0x6f, 0xf4: 0x6f, 0xf5: 0x6f, 0xf6: 0x6f, 0xf8: 0x6f,
  0xf9: 0x75, 0xfa: 0x75, 0xfb: 0x75, 0xfc: 0x75, 0xfd: 0x79, 0xff: 0x79,
};

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 1000) / 1000;
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  const s = rounded.toFixed(3);
  return s.replace(/\.?0+$/, '');
}

function fmtColor(c: PdfRgb): string {
  const clamp = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  return `${fmt(clamp(c[0]))} ${fmt(clamp(c[1]))} ${fmt(clamp(c[2]))}`;
}

export function hexToPdfRgb(hex: string): PdfRgb {
  const cleaned = hex.trim().replace(/^#/, '');
  let expanded = cleaned;
  if (cleaned.length === 3) {
    expanded = cleaned[0] + cleaned[0] + cleaned[1] + cleaned[1] + cleaned[2] + cleaned[2];
  } else if (cleaned.length === 8) {
    expanded = cleaned.slice(0, 6);
  }
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return [0, 0, 0];
  }
  const r = parseInt(expanded.slice(0, 2), 16) / 255;
  const g = parseInt(expanded.slice(2, 4), 16) / 255;
  const b = parseInt(expanded.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function normalizeForWinAnsi(text: string): string {
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2212/g, '-')
    .replace(/\u2032/g, "'")
    .replace(/\u2033/g, '"')
    .replace(/\u202F|\u2009/g, ' ')
    .replace(/[\r\n\t]+/g, ' ');
}

function toWinAnsiByte(codePoint: number): number {
  if (codePoint >= 0x20 && codePoint <= 0x7e) return codePoint;
  if (codePoint >= 0xa0 && codePoint <= 0xff) return codePoint;
  if (codePoint < 0x20) return 0x20;
  const mapped = CP1252_HIGH[codePoint];
  if (mapped !== undefined) return mapped;
  return 0x3f; // '?'
}

function encodeWinAnsiHex(text: string): string {
  const normalized = normalizeForWinAnsi(text);
  let hex = '';
  for (const ch of normalized) {
    const cp = ch.codePointAt(0) ?? 0x3f;
    const byte = toWinAnsiByte(cp);
    hex += byte.toString(16).toUpperCase().padStart(2, '0');
  }
  return `<${hex}>`;
}

function glyphWidth(byte: number, font: PdfFontName): number {
  const table = font === 'bold' ? HELVETICA_BOLD_ASCII : HELVETICA_REGULAR_ASCII;
  if (byte >= 0x20 && byte <= 0x7e) {
    return table[byte - 0x20];
  }
  const special = WINANSI_SPECIAL_WIDTHS[byte];
  if (special) return font === 'bold' ? special[1] : special[0];
  const base = WINANSI_BASE_LETTER[byte];
  if (base !== undefined) return table[base - 0x20];
  return 556;
}

export function measureTextWidth(text: string, size: number, font: PdfFontName = 'regular'): number {
  if (!text || size <= 0) return 0;
  const normalized = normalizeForWinAnsi(text);
  let total = 0;
  for (const ch of normalized) {
    const cp = ch.codePointAt(0) ?? 0x3f;
    total += glyphWidth(toWinAnsiByte(cp), font);
  }
  return (total * size) / 1000;
}

export function truncateText(
  text: string,
  maxWidth: number,
  size: number,
  font: PdfFontName = 'regular',
): string {
  if (maxWidth <= 0 || !text) return '';
  if (measureTextWidth(text, size, font) <= maxWidth) return text;
  const ellipsis = '…';
  if (measureTextWidth(ellipsis, size, font) > maxWidth) return '';
  const chars = Array.from(normalizeForWinAnsi(text));
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${chars.slice(0, mid).join('').trimEnd()}${ellipsis}`;
    if (measureTextWidth(candidate, size, font) <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return `${chars.slice(0, lo).join('').trimEnd()}${ellipsis}`;
}

function breakLongWord(word: string, maxWidth: number, size: number, font: PdfFontName): string[] {
  const chars = Array.from(word);
  const chunks: string[] = [];
  let current = '';
  for (const ch of chars) {
    const next = current + ch;
    if (current && measureTextWidth(next, size, font) > maxWidth) {
      chunks.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function wrapText(
  text: string,
  maxWidth: number,
  size: number,
  font: PdfFontName = 'regular',
): string[] {
  if (!text || text.trim() === '') return [];
  const paragraphs = text.split(/\r?\n/);
  if (maxWidth <= 0) return paragraphs;
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      if (!current) {
        if (measureTextWidth(word, size, font) <= maxWidth) {
          current = word;
        } else {
          const parts = breakLongWord(word, maxWidth, size, font);
          lines.push(...parts.slice(0, -1));
          current = parts[parts.length - 1] ?? '';
        }
        continue;
      }
      const candidate = `${current} ${word}`;
      if (measureTextWidth(candidate, size, font) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        if (measureTextWidth(word, size, font) <= maxWidth) {
          current = word;
        } else {
          const parts = breakLongWord(word, maxWidth, size, font);
          lines.push(...parts.slice(0, -1));
          current = parts[parts.length - 1] ?? '';
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

// --- Module-private SVG path parser & arc converter ---

class SvgPathCursor {
  private pos = 0;
  private readonly len: number;

  constructor(private readonly src: string) {
    this.len = src.length;
  }

  private skipSep(): void {
    while (this.pos < this.len) {
      const ch = this.src.charCodeAt(this.pos);
      if (ch === 32 || ch === 9 || ch === 10 || ch === 13 || ch === 44) {
        this.pos += 1;
      } else {
        break;
      }
    }
  }

  readCommand(): string | null {
    this.skipSep();
    if (this.pos >= this.len) return null;
    const ch = this.src[this.pos];
    if (/[MmLlHhVvCcSsQqAaZz]/.test(ch)) {
      this.pos += 1;
      return ch;
    }
    return null;
  }

  hasNumber(): boolean {
    this.skipSep();
    if (this.pos >= this.len) return false;
    const ch = this.src[this.pos];
    return (ch >= '0' && ch <= '9') || ch === '+' || ch === '-' || ch === '.';
  }

  readNumber(): number | null {
    this.skipSep();
    const start = this.pos;
    if (this.pos < this.len && (this.src[this.pos] === '+' || this.src[this.pos] === '-')) {
      this.pos += 1;
    }
    let hasDigits = false;
    while (this.pos < this.len && this.src[this.pos] >= '0' && this.src[this.pos] <= '9') {
      hasDigits = true;
      this.pos += 1;
    }
    if (this.pos < this.len && this.src[this.pos] === '.') {
      this.pos += 1;
      while (this.pos < this.len && this.src[this.pos] >= '0' && this.src[this.pos] <= '9') {
        hasDigits = true;
        this.pos += 1;
      }
    }
    if (!hasDigits) {
      this.pos = start;
      return null;
    }
    if (this.pos < this.len && (this.src[this.pos] === 'e' || this.src[this.pos] === 'E')) {
      const expStart = this.pos;
      this.pos += 1;
      if (this.pos < this.len && (this.src[this.pos] === '+' || this.src[this.pos] === '-')) {
        this.pos += 1;
      }
      let hasExpDigits = false;
      while (this.pos < this.len && this.src[this.pos] >= '0' && this.src[this.pos] <= '9') {
        hasExpDigits = true;
        this.pos += 1;
      }
      if (!hasExpDigits) this.pos = expStart;
    }
    const val = Number(this.src.slice(start, this.pos));
    return Number.isFinite(val) ? val : null;
  }

  readFlag(): 0 | 1 | null {
    this.skipSep();
    if (this.pos >= this.len) return null;
    const ch = this.src[this.pos];
    if (ch === '0' || ch === '1') {
      this.pos += 1;
      return ch === '1' ? 1 : 0;
    }
    return null;
  }
}

interface CubicSegment {
  cp1x: number;
  cp1y: number;
  cp2x: number;
  cp2y: number;
  x: number;
  y: number;
}

function vectorAngle(ux: number, uy: number, vx: number, vy: number): number {
  const dot = ux * vx + uy * vy;
  const len = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
  if (len === 0) return 0;
  const clamped = Math.max(-1, Math.min(1, dot / len));
  const angle = Math.acos(clamped);
  return ux * vy - uy * vx < 0 ? -angle : angle;
}

function arcToCubics(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  xAxisRotationDeg: number,
  largeArcFlag: 0 | 1,
  sweepFlag: 0 | 1,
  x2: number,
  y2: number,
): CubicSegment[] | null {
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return null; // caller draws straight line

  const phi = (xAxisRotationDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cosPhi * dx + sinPhi * dy;
  const y1p = -sinPhi * dx + cosPhi * dy;

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;
  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const scale = Math.sqrt(lambda);
    rx *= scale;
    ry *= scale;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq);
  const den = rx2 * y1pSq + ry2 * x1pSq;
  const sign = largeArcFlag === sweepFlag ? -1 : 1;
  const coef = den === 0 ? 0 : sign * Math.sqrt(num / den);

  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);
  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;

  const theta1 = vectorAngle(1, 0, ux, uy);
  let dTheta = vectorAngle(ux, uy, vx, vy);
  if (sweepFlag === 0 && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweepFlag === 1 && dTheta < 0) dTheta += Math.PI * 2;

  const segments = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const dt = dTheta / segments;
  const alpha = (4 / 3) * Math.tan(dt / 4);
  const out: CubicSegment[] = [];

  const mapPoint = (px: number, py: number): [number, number] => [
    cx + cosPhi * (rx * px) - sinPhi * (ry * py),
    cy + sinPhi * (rx * px) + cosPhi * (ry * py),
  ];

  for (let i = 0; i < segments; i += 1) {
    const a1 = theta1 + i * dt;
    const a2 = a1 + dt;
    const cos1 = Math.cos(a1);
    const sin1 = Math.sin(a1);
    const cos2 = Math.cos(a2);
    const sin2 = Math.sin(a2);
    const [cp1x, cp1y] = mapPoint(cos1 - alpha * sin1, sin1 + alpha * cos1);
    const [cp2x, cp2y] = mapPoint(cos2 + alpha * sin2, sin2 - alpha * cos2);
    const [ex, ey] = mapPoint(cos2, sin2);
    out.push({ cp1x, cp1y, cp2x, cp2y, x: ex, y: ey });
  }
  return out;
}

function paintOp(hasFill: boolean, hasStroke: boolean, evenOdd = false): string {
  if (hasFill && hasStroke) return evenOdd ? 'B*' : 'B';
  if (hasFill) return evenOdd ? 'f*' : 'f';
  return 'S';
}

export class PdfPage {
  readonly index: number;
  readonly width: number;
  readonly height: number;
  /** @internal */
  readonly ops: string[] = [];
  /** @internal */
  readonly links: PdfInternalLink[] = [];

  constructor(index: number, width: number, height: number) {
    this.index = index;
    this.width = width;
    this.height = height;
  }

  private pdfY(y: number): number {
    return this.height - y;
  }

  drawRect(x: number, y: number, w: number, h: number, style: PdfRectStyle): void {
    const hasFill = style.fill !== undefined;
    const hasStroke = style.stroke !== undefined;
    if ((!hasFill && !hasStroke) || w <= 0 || h <= 0) return;

    const cmds: string[] = ['q'];
    if (style.fill) cmds.push(`${fmtColor(style.fill)} rg`);
    if (style.stroke) cmds.push(`${fmtColor(style.stroke)} RG`);
    if (style.lineWidth !== undefined) cmds.push(`${fmt(style.lineWidth)} w`);
    if (style.dash && style.dash.length > 0) {
      cmds.push(`[${style.dash.map(fmt).join(' ')}] 0 d`);
    }

    const r = Math.max(0, Math.min(style.radius ?? 0, w / 2, h / 2));
    if (r === 0) {
      cmds.push(`${fmt(x)} ${fmt(this.pdfY(y + h))} ${fmt(w)} ${fmt(h)} re`);
    } else {
      const k = r * KAPPA;
      const pt = (px: number, py: number) => `${fmt(px)} ${fmt(this.pdfY(py))}`;
      cmds.push(
        `${pt(x + r, y)} m`,
        `${pt(x + w - r, y)} l`,
        `${pt(x + w - r + k, y)} ${pt(x + w, y + r - k)} ${pt(x + w, y + r)} c`,
        `${pt(x + w, y + h - r)} l`,
        `${pt(x + w, y + h - r + k)} ${pt(x + w - r + k, y + h)} ${pt(x + w - r, y + h)} c`,
        `${pt(x + r, y + h)} l`,
        `${pt(x + r - k, y + h)} ${pt(x, y + h - r + k)} ${pt(x, y + h - r)} c`,
        `${pt(x, y + r)} l`,
        `${pt(x, y + r - k)} ${pt(x + r - k, y)} ${pt(x + r, y)} c`,
        'h',
      );
    }

    cmds.push(paintOp(hasFill, hasStroke), 'Q');
    this.ops.push(cmds.join(' '));
  }

  drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: PdfRgb,
    lineWidth = 1,
    dash?: readonly number[],
  ): void {
    const cmds: string[] = [
      'q',
      `${fmtColor(stroke)} RG`,
      `${fmt(lineWidth)} w`,
    ];
    if (dash && dash.length > 0) {
      cmds.push(`[${dash.map(fmt).join(' ')}] 0 d`);
    }
    cmds.push(`${fmt(x1)} ${fmt(this.pdfY(y1))} m ${fmt(x2)} ${fmt(this.pdfY(y2))} l S Q`);
    this.ops.push(cmds.join(' '));
  }

  drawCircle(
    cx: number,
    cy: number,
    r: number,
    style: { fill?: PdfRgb; stroke?: PdfRgb; lineWidth?: number },
  ): void {
    const hasFill = style.fill !== undefined;
    const hasStroke = style.stroke !== undefined;
    if ((!hasFill && !hasStroke) || r <= 0) return;

    const k = r * KAPPA;
    const pt = (px: number, py: number) => `${fmt(px)} ${fmt(this.pdfY(py))}`;
    const cmds: string[] = ['q'];
    if (style.fill) cmds.push(`${fmtColor(style.fill)} rg`);
    if (style.stroke) cmds.push(`${fmtColor(style.stroke)} RG`);
    if (style.lineWidth !== undefined) cmds.push(`${fmt(style.lineWidth)} w`);
    cmds.push(
      `${pt(cx + r, cy)} m`,
      `${pt(cx + r, cy + k)} ${pt(cx + k, cy + r)} ${pt(cx, cy + r)} c`,
      `${pt(cx - k, cy + r)} ${pt(cx - r, cy + k)} ${pt(cx - r, cy)} c`,
      `${pt(cx - r, cy - k)} ${pt(cx - k, cy - r)} ${pt(cx, cy - r)} c`,
      `${pt(cx + k, cy - r)} ${pt(cx + r, cy - k)} ${pt(cx + r, cy)} c`,
      'h',
      paintOp(hasFill, hasStroke),
      'Q',
    );
    this.ops.push(cmds.join(' '));
  }

  drawPolyline(
    points: ReadonlyArray<readonly [number, number]>,
    style: {
      fill?: PdfRgb;
      stroke?: PdfRgb;
      lineWidth?: number;
      close?: boolean;
      lineCap?: 0 | 1 | 2;
      lineJoin?: 0 | 1 | 2;
    },
  ): void {
    const hasFill = style.fill !== undefined;
    const hasStroke = style.stroke !== undefined;
    if ((!hasFill && !hasStroke) || points.length === 0) return;

    const cmds: string[] = ['q'];
    if (style.fill) cmds.push(`${fmtColor(style.fill)} rg`);
    if (style.stroke) cmds.push(`${fmtColor(style.stroke)} RG`);
    if (style.lineWidth !== undefined) cmds.push(`${fmt(style.lineWidth)} w`);
    if (style.lineCap !== undefined) cmds.push(`${style.lineCap} J`);
    if (style.lineJoin !== undefined) cmds.push(`${style.lineJoin} j`);

    cmds.push(`${fmt(points[0][0])} ${fmt(this.pdfY(points[0][1]))} m`);
    for (let i = 1; i < points.length; i += 1) {
      cmds.push(`${fmt(points[i][0])} ${fmt(this.pdfY(points[i][1]))} l`);
    }
    if (style.close) cmds.push('h');
    cmds.push(paintOp(hasFill, hasStroke), 'Q');
    this.ops.push(cmds.join(' '));
  }

  /**
   * Draws an SVG path `d` string (supports M/m, L/l, H/h, V/v, C/c, S/s, Q/q, A/a, Z/z)
   * transformed from `(0..viewBoxW, 0..viewBoxH)` top-down into target rectangle `(x, y, w, h)` top-down.
   */
  drawSvgPath(
    d: string,
    viewBox: readonly [number, number, number, number],
    target: { x: number; y: number; w: number; h: number },
    style: PdfPathStyle,
  ): void {
    const hasFill = style.fill !== undefined;
    const hasStroke = style.stroke !== undefined;
    if ((!hasFill && !hasStroke) || !d.trim()) return;
    const [vbX, vbY, vbW, vbH] = viewBox;
    if (vbW === 0 || vbH === 0) return;

    const pt = (vx: number, vy: number): string => {
      const tx = target.x + ((vx - vbX) / vbW) * target.w;
      const ty = this.pdfY(target.y + ((vy - vbY) / vbH) * target.h);
      return `${fmt(tx)} ${fmt(ty)}`;
    };

    const cursor = new SvgPathCursor(d);
    const pathOps: string[] = [];
    let cmd = '';
    let prevCmd = '';
    let cx = 0;
    let cy = 0;
    let sx = 0;
    let sy = 0;
    let lastCpX = 0;
    let lastCpY = 0;

    while (true) {
      const nextCmd = cursor.readCommand();
      if (nextCmd !== null) {
        cmd = nextCmd;
      } else if (!cursor.hasNumber() || cmd === '' || cmd === 'Z' || cmd === 'z') {
        break;
      }

      if (cmd === 'Z' || cmd === 'z') {
        pathOps.push('h');
        cx = sx;
        cy = sy;
        prevCmd = cmd;
        cmd = '';
        continue;
      }

      const rel = cmd >= 'a' && cmd <= 'z';
      const upper = cmd.toUpperCase();

      if (upper === 'M') {
        const x = cursor.readNumber();
        const y = cursor.readNumber();
        if (x === null || y === null) break;
        cx = rel ? cx + x : x;
        cy = rel ? cy + y : y;
        sx = cx;
        sy = cy;
        pathOps.push(`${pt(cx, cy)} m`);
        prevCmd = cmd;
        cmd = rel ? 'l' : 'L';
      } else if (upper === 'L') {
        const x = cursor.readNumber();
        const y = cursor.readNumber();
        if (x === null || y === null) break;
        cx = rel ? cx + x : x;
        cy = rel ? cy + y : y;
        pathOps.push(`${pt(cx, cy)} l`);
        prevCmd = cmd;
      } else if (upper === 'H') {
        const x = cursor.readNumber();
        if (x === null) break;
        cx = rel ? cx + x : x;
        pathOps.push(`${pt(cx, cy)} l`);
        prevCmd = cmd;
      } else if (upper === 'V') {
        const y = cursor.readNumber();
        if (y === null) break;
        cy = rel ? cy + y : y;
        pathOps.push(`${pt(cx, cy)} l`);
        prevCmd = cmd;
      } else if (upper === 'C') {
        const x1 = cursor.readNumber();
        const y1 = cursor.readNumber();
        const x2 = cursor.readNumber();
        const y2 = cursor.readNumber();
        const x = cursor.readNumber();
        const y = cursor.readNumber();
        if (x1 === null || y1 === null || x2 === null || y2 === null || x === null || y === null) break;
        const ax1 = rel ? cx + x1 : x1;
        const ay1 = rel ? cy + y1 : y1;
        const ax2 = rel ? cx + x2 : x2;
        const ay2 = rel ? cy + y2 : y2;
        cx = rel ? cx + x : x;
        cy = rel ? cy + y : y;
        pathOps.push(`${pt(ax1, ay1)} ${pt(ax2, ay2)} ${pt(cx, cy)} c`);
        lastCpX = ax2;
        lastCpY = ay2;
        prevCmd = cmd;
      } else if (upper === 'S') {
        const x2 = cursor.readNumber();
        const y2 = cursor.readNumber();
        const x = cursor.readNumber();
        const y = cursor.readNumber();
        if (x2 === null || y2 === null || x === null || y === null) break;
        const prevU = prevCmd.toUpperCase();
        const ax1 = prevU === 'C' || prevU === 'S' ? 2 * cx - lastCpX : cx;
        const ay1 = prevU === 'C' || prevU === 'S' ? 2 * cy - lastCpY : cy;
        const ax2 = rel ? cx + x2 : x2;
        const ay2 = rel ? cy + y2 : y2;
        cx = rel ? cx + x : x;
        cy = rel ? cy + y : y;
        pathOps.push(`${pt(ax1, ay1)} ${pt(ax2, ay2)} ${pt(cx, cy)} c`);
        lastCpX = ax2;
        lastCpY = ay2;
        prevCmd = cmd;
      } else if (upper === 'Q') {
        const qxRaw = cursor.readNumber();
        const qyRaw = cursor.readNumber();
        const x = cursor.readNumber();
        const y = cursor.readNumber();
        if (qxRaw === null || qyRaw === null || x === null || y === null) break;
        const qx = rel ? cx + qxRaw : qxRaw;
        const qy = rel ? cy + qyRaw : qyRaw;
        const ex = rel ? cx + x : x;
        const ey = rel ? cy + y : y;
        const cp1x = cx + (2 / 3) * (qx - cx);
        const cp1y = cy + (2 / 3) * (qy - cy);
        const cp2x = ex + (2 / 3) * (qx - ex);
        const cp2y = ey + (2 / 3) * (qy - ey);
        pathOps.push(`${pt(cp1x, cp1y)} ${pt(cp2x, cp2y)} ${pt(ex, ey)} c`);
        cx = ex;
        cy = ey;
        lastCpX = qx;
        lastCpY = qy;
        prevCmd = cmd;
      } else if (upper === 'A') {
        const rx = cursor.readNumber();
        const ry = cursor.readNumber();
        const rot = cursor.readNumber();
        const largeArc = cursor.readFlag();
        const sweep = cursor.readFlag();
        const x = cursor.readNumber();
        const y = cursor.readNumber();
        if (rx === null || ry === null || rot === null || largeArc === null || sweep === null || x === null || y === null) {
          break;
        }
        const ex = rel ? cx + x : x;
        const ey = rel ? cy + y : y;
        const cubics = arcToCubics(cx, cy, rx, ry, rot, largeArc, sweep, ex, ey);
        if (cubics === null) {
          pathOps.push(`${pt(ex, ey)} l`);
        } else {
          for (const seg of cubics) {
            pathOps.push(`${pt(seg.cp1x, seg.cp1y)} ${pt(seg.cp2x, seg.cp2y)} ${pt(seg.x, seg.y)} c`);
          }
        }
        cx = ex;
        cy = ey;
        prevCmd = cmd;
      } else {
        break;
      }
    }

    if (pathOps.length === 0) return;

    const cmds: string[] = ['q'];
    if (style.fill) cmds.push(`${fmtColor(style.fill)} rg`);
    if (style.stroke) cmds.push(`${fmtColor(style.stroke)} RG`);
    if (style.lineWidth !== undefined) cmds.push(`${fmt(style.lineWidth)} w`);
    if (style.lineCap !== undefined) cmds.push(`${style.lineCap} J`);
    if (style.lineJoin !== undefined) cmds.push(`${style.lineJoin} j`);
    cmds.push(...pathOps, paintOp(hasFill, hasStroke, style.fillRule === 'evenodd'), 'Q');
    this.ops.push(cmds.join(' '));
  }

  /** Draws a single line of text at top-down baseline `yBaseline` (or truncates to `maxWidth` if set). */
  drawText(text: string, x: number, yBaseline: number, options: PdfTextOptions): void {
    const font: PdfFontName = options.font ?? 'regular';
    const rendered =
      options.maxWidth !== undefined
        ? truncateText(text, options.maxWidth, options.size, font)
        : normalizeForWinAnsi(text);
    if (!rendered) return;

    let drawX = x;
    if (options.align === 'center' || options.align === 'right') {
      const w = measureTextWidth(rendered, options.size, font);
      drawX = options.align === 'center' ? x - w / 2 : x - w;
    }
    const fontRef = font === 'bold' ? '/F2' : '/F1';
    const colorCmd = options.color ? `${fmtColor(options.color)} rg ` : '0 0 0 rg ';
    this.ops.push(
      `q ${colorCmd}BT ${fontRef} ${fmt(options.size)} Tf 1 0 0 1 ${fmt(drawX)} ${fmt(this.pdfY(yBaseline))} Tm ${encodeWinAnsiHex(rendered)} Tj ET Q`,
    );
  }

  /** Adds a clickable PDF `/Link` annotation over top-down rect `(x, y, w, h)` jumping to `target`. */
  addInternalLink(x: number, y: number, w: number, h: number, target: PdfLinkTarget): void {
    if (w <= 0 || h <= 0) return;
    this.links.push({ x, y, w, h, target: { pageIndex: target.pageIndex, yTop: target.yTop } });
  }
}

export class PdfDocument {
  private readonly pages: PdfPage[] = [];

  addPage(width: number = A4_LANDSCAPE_WIDTH, height: number = A4_LANDSCAPE_HEIGHT): PdfPage {
    const page = new PdfPage(this.pages.length, width, height);
    this.pages.push(page);
    return page;
  }

  getPage(index: number): PdfPage {
    const page = this.pages[index];
    if (!page) throw new RangeError(`PDF page index out of range: ${index}`);
    return page;
  }

  getPageCount(): number {
    return this.pages.length;
  }

  toUint8Array(): Uint8Array {
    const chunks: Uint8Array[] = [];
    let byteLength = 0;

    const pushBytes = (data: Uint8Array): void => {
      chunks.push(data);
      byteLength += data.length;
    };
    const pushStr = (s: string): void => pushBytes(encoder.encode(s));

    // Deterministic object allocation:
    // 1 = Catalog, 2 = Pages, 3 = Helvetica, 4 = Helvetica-Bold
    let nextObj = 5;
    const pageObjNums: number[] = [];
    const contentObjNums: number[] = [];
    const annotObjNums: number[][] = [];

    for (const page of this.pages) {
      pageObjNums.push(nextObj++);
      contentObjNums.push(nextObj++);
      annotObjNums.push(page.links.map(() => nextObj++));
    }

    const totalObjects = nextObj;
    const offsets = new Array<number>(totalObjects).fill(0);

    const writeObj = (objNum: number, body: string): void => {
      offsets[objNum] = byteLength;
      pushStr(`${objNum} 0 obj\n${body}\nendobj\n`);
    };

    // PDF 1.4 header + binary comment bytes.
    pushStr('%PDF-1.4\n');
    pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    writeObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    writeObj(
      2,
      `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${this.pages.length} >>`,
    );
    writeObj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    writeObj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

    for (let i = 0; i < this.pages.length; i += 1) {
      const page = this.pages[i];
      const annots = annotObjNums[i];
      const annotsEntry =
        annots.length > 0 ? ` /Annots [${annots.map((n) => `${n} 0 R`).join(' ')}]` : '';

      writeObj(
        pageObjNums[i],
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(page.width)} ${fmt(page.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNums[i]} 0 R${annotsEntry} >>`,
      );

      const streamBytes = encoder.encode(page.ops.join('\n'));
      offsets[contentObjNums[i]] = byteLength;
      pushStr(`${contentObjNums[i]} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
      pushBytes(streamBytes);
      pushStr('\nendstream\nendobj\n');

      for (let j = 0; j < page.links.length; j += 1) {
        const link = page.links[j];
        const targetPage = this.pages[link.target.pageIndex];
        if (!targetPage) {
          throw new RangeError(
            `PDF link target page index out of range: ${link.target.pageIndex}`,
          );
        }
        const x1 = link.x;
        const y1 = page.height - (link.y + link.h);
        const x2 = link.x + link.w;
        const y2 = page.height - link.y;
        const pdfDestTop = Math.max(0, Math.min(targetPage.height, targetPage.height - link.target.yTop));
        writeObj(
          annots[j],
          `<< /Type /Annot /Subtype /Link /Rect [${fmt(x1)} ${fmt(y1)} ${fmt(x2)} ${fmt(y2)}] /Border [0 0 0] /Dest [${pageObjNums[targetPage.index]} 0 R /XYZ null ${fmt(pdfDestTop)} null] >>`,
        );
      }
    }

    const xrefOffset = byteLength;
    pushStr(`xref\n0 ${totalObjects}\n0000000000 65535 f \n`);
    for (let objNum = 1; objNum < totalObjects; objNum += 1) {
      pushStr(`${String(offsets[objNum]).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    const out = new Uint8Array(byteLength);
    let cursor = 0;
    for (const chunk of chunks) {
      out.set(chunk, cursor);
      cursor += chunk.length;
    }
    return out;
  }

  toBlob(): Blob {
    const bytes = this.toUint8Array();
    return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  }
}
