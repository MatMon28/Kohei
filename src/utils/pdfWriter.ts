import { buildSvgPathOps } from './pdfWriterSvg';
import {
  encodeWinAnsiHex,
  fmt,
  fmtColor,
  hexToPdfRgb,
  measureTextWidth,
  normalizeForWinAnsi,
  truncateText,
  wrapText,
  type PdfFontName,
  type PdfRgb,
} from './pdfWriterText';

/**
 * Zero-dependency PDF 1.4 vector & text writer.
 * Uses top-down layout coordinates on A4 Landscape pages (default),
 * WinAnsi-encoded Helvetica / Helvetica-Bold Type1 fonts with AFM width metrics,
 * vector primitives + SVG path parsing, and native internal `/Link` annotations.
 */

export { hexToPdfRgb, measureTextWidth, truncateText, wrapText };
export type { PdfFontName, PdfRgb };

export const A4_LANDSCAPE_WIDTH = 841.89;
export const A4_LANDSCAPE_HEIGHT = 595.28;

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

    const pathOps = buildSvgPathOps(d, viewBox, target, (y) => this.pdfY(y));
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
