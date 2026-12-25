/**
 * PDF 1.4 WinAnsi text encoding, Adobe AFM Helvetica/Helvetica-Bold width metrics,
 * text truncation/wrapping, and numeric/RGB formatting helpers for `pdfWriter.ts`.
 */

export type PdfFontName = 'regular' | 'bold';
export type PdfRgb = readonly [number, number, number];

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

export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 1000) / 1000;
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  const s = rounded.toFixed(3);
  return s.replace(/\.?0+$/, '');
}

export function fmtColor(c: PdfRgb): string {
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

export function normalizeForWinAnsi(text: string): string {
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

export function encodeWinAnsiHex(text: string): string {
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
