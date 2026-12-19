import { describe, expect, it } from 'vitest';
import {
  A4_LANDSCAPE_HEIGHT,
  A4_LANDSCAPE_WIDTH,
  PdfDocument,
  hexToPdfRgb,
  measureTextWidth,
  truncateText,
  wrapText,
} from '../src/utils/pdfWriter';

const decoder = new TextDecoder('latin1');

function decodePdf(bytes: Uint8Array): string {
  return decoder.decode(bytes);
}

describe('pdfWriter', () => {
  it('converts hex colors to normalized RGB channels', () => {
    expect(hexToPdfRgb('#000000')).toEqual([0, 0, 0]);
    expect(hexToPdfRgb('#ffffff')).toEqual([1, 1, 1]);
    const [r, g, b] = hexToPdfRgb('#ff8000');
    expect(r).toBeCloseTo(1, 3);
    expect(g).toBeCloseTo(128 / 255, 3);
    expect(b).toBeCloseTo(0, 3);
    expect(hexToPdfRgb('#0f0')).toEqual([0, 1, 0]);
    expect(hexToPdfRgb('#336699cc')).toEqual([51 / 255, 102 / 255, 153 / 255]);
    expect(hexToPdfRgb('invalid')).toEqual([0, 0, 0]);
  });

  it('produces valid PDF 1.4 header, MediaBox, %%EOF trailer, and exact xref byte offsets', () => {
    const doc = new PdfDocument();
    const page = doc.addPage();
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0)).toBe(page);
    expect(page.width).toBe(A4_LANDSCAPE_WIDTH);
    expect(page.height).toBe(A4_LANDSCAPE_HEIGHT);

    page.drawText('Hello PDF', 40, 60, { size: 12, font: 'bold', color: [0.1, 0.2, 0.3] });

    const bytes = doc.toUint8Array();
    const text = decodePdf(bytes);

    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/MediaBox [0 0 841.89 595.28]');
    expect(text).toContain('/BaseFont /Helvetica /Encoding /WinAnsiEncoding');
    expect(text).toContain('/BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding');

    // Verify startxref points directly to "xref\n"
    const startXrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
    expect(startXrefMatch).not.toBeNull();
    const xrefPos = Number(startXrefMatch![1]);
    expect(text.slice(xrefPos, xrefPos + 5)).toBe('xref\n');

    // Verify every active xref offset points to exact "<objNum> 0 obj\n"
    const xrefSection = text.slice(xrefPos).split('trailer')[0].replace(/\n$/, '').split('\n');
    expect(xrefSection[0]).toBe('xref');
    const [, countStr] = xrefSection[1].split(' ');
    const totalObjs = Number(countStr);
    expect(totalObjs).toBe(7); // Catalog, Pages, F1, F2, Page0, Content0 -> indices 0..6
    expect(xrefSection[2]).toBe('0000000000 65535 f ');

    for (let objNum = 1; objNum < totalObjs; objNum += 1) {
      const entry = xrefSection[2 + objNum];
      const offset = Number(entry.slice(0, 10));
      expect(entry.slice(10)).toBe(' 00000 n ');
      expect(text.slice(offset, offset + `${objNum} 0 obj\n`.length)).toBe(`${objNum} 0 obj\n`);
    }

    const blob = doc.toBlob();
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBe(bytes.length);
  });

  it('encodes Italian accented strings and Windows-1252 punctuation as WinAnsi hex', () => {
    const doc = new PdfDocument();
    const page = doc.addPage();
    page.drawText('Lunedì', 20, 40, { size: 10 });
    page.drawText('Attività', 20, 60, { size: 10, font: 'bold' });
    page.drawText('16:30–17:15', 20, 80, { size: 10 });
    page.drawText('€ · “ciao” — …', 20, 100, { size: 10 });
    page.drawText('A → B', 20, 120, { size: 10 });
    page.drawText('20′ 15″', 20, 140, { size: 10 });

    const text = decodePdf(doc.toUint8Array());
    // Lunedì: ì = 0xEC
    expect(text).toContain('<4C756E6564EC> Tj');
    // Attività: à = 0xE0
    expect(text).toContain('<41747469766974E0> Tj');
    // 16:30–17:15: – = 0x96
    expect(text).toContain('<31363A33309631373A3135> Tj');
    // € (0x80), · (0xB7), “ (0x93), ” (0x94), — (0x97), … (0x85)
    expect(text).toContain('<8020B720936369616F9420972085> Tj');
    // Normalized arrow A -> B
    expect(text).toContain('<41202D3E2042> Tj');
    // Normalized prime/double-prime 20' 15"
    expect(text).toContain('<32302720313522> Tj');
  });

  it('measures, truncates, and word-wraps text strictly within bounds', () => {
    const size = 10;
    const regularWidth = measureTextWidth('Attività', size, 'regular');
    const boldWidth = measureTextWidth('Attività', size, 'bold');
    expect(regularWidth).toBeGreaterThan(0);
    expect(boldWidth).toBeGreaterThan(regularWidth);

    // Accented letters share AFM width with base ASCII letters
    expect(measureTextWidth('àèéìòù', size)).toBeCloseTo(measureTextWidth('aeeiou', size), 6);

    const longText = 'Gymnastics Training Schedule for Monday Morning';
    const maxW = 90;
    const truncated = truncateText(longText, maxW, size, 'regular');
    expect(truncated.endsWith('…')).toBe(true);
    expect(measureTextWidth(truncated, size, 'regular')).toBeLessThanOrEqual(maxW);
    expect(truncateText('Short', 200, size)).toBe('Short');
    expect(truncateText('Short', 2, size)).toBe('');

    const wrapped = wrapText(`${longText} Supercalifragilisticexpialidocious`, maxW, size);
    expect(wrapped.length).toBeGreaterThan(2);
    for (const line of wrapped) {
      expect(measureTextWidth(line, size)).toBeLessThanOrEqual(maxW);
    }

    expect(wrapText('   ', maxW, size)).toEqual([]);
    expect(wrapText('Line 1\n\nLine 2', 200, size)).toEqual(['Line 1', '', 'Line 2']);
  });

  it('draws rounded rectangles, dashed lines, circles, polylines, and SVG paths with arcs/cubics', () => {
    const doc = new PdfDocument();
    const page = doc.addPage();

    page.drawRect(20, 30, 120, 60, {
      fill: [0.9, 0.95, 1],
      stroke: [0.1, 0.3, 0.6],
      lineWidth: 1.5,
      radius: 10,
      dash: [4, 2],
    });
    page.drawLine(10, 10, 200, 10, [0, 0, 0], 0.75, [2, 2]);
    page.drawCircle(100, 150, 20, { fill: [1, 0, 0] });
    page.drawPolyline(
      [
        [10, 200],
        [40, 220],
        [70, 200],
      ],
      { stroke: [0, 0.5, 0], lineWidth: 2, close: true, lineCap: 1, lineJoin: 1 },
    );
    // SVG path exercising M, L, H, V, C, S, Q, A (compact flags 01), Z
    page.drawSvgPath(
      'M2 12 L6 12 H10 V8 C10 4 14 4 14 8 S18 12 20 8 Q21 6 22 10 A5 5 0 0112 20 Z',
      [0, 0, 24, 24],
      { x: 300, y: 100, w: 48, h: 48 },
      { stroke: [0.2, 0.2, 0.2], fill: [0.8, 0.8, 0.8], lineWidth: 1.2, fillRule: 'evenodd' },
    );

    const text = decodePdf(doc.toUint8Array());
    // Dashed rounded rect with fill + stroke (B) and 4 cubic corner curves
    expect(text).toContain('[4 2] 0 d');
    expect(text).toContain(' B Q');
    // Top-down y=30 on height=595.28 -> pdfY=565.28
    expect(text).toContain('30 565.28 m');
    // Dashed line
    expect(text).toContain('10 585.28 m 200 585.28 l S Q');
    // Circle filled
    expect(text).toContain('120 445.28 m');
    // Closed polyline with cap/join
    expect(text).toContain('1 J 1 j');
    // SVG path with evenodd fill+stroke (B*) and transformed start point (2/24 * 48 + 300 = 304, 595.28 - (100 + 12/24 * 48) = 471.28)
    expect(text).toContain('304 471.28 m');
    expect(text).toContain(' B* Q');
  });

  it('emits bidirectional internal /Link annotations pointing to exact page objects and /XYZ tops', () => {
    const doc = new PdfDocument();
    const overview = doc.addPage();
    const detail = doc.addPage();

    // Forward link: overview (page 0) top-down (50, 100, 120, 40) -> detail (page 1) yTop=80
    overview.addInternalLink(50, 100, 120, 40, { pageIndex: 1, yTop: 80 });
    // Backward link: detail (page 1) top-down (20, 20, 80, 24) -> overview (page 0) yTop=0
    detail.addInternalLink(20, 20, 80, 24, { pageIndex: 0, yTop: 0 });

    const text = decodePdf(doc.toUint8Array());

    // Object numbering:
    // 1=Catalog, 2=Pages, 3=F1, 4=F2
    // 5=Page0, 6=Content0, 7=Annot0->Page1
    // 8=Page1, 9=Content1, 10=Annot1->Page0
    expect(text).toContain('/Kids [5 0 R 8 0 R] /Count 2');
    expect(text).toContain('/Annots [7 0 R]');
    expect(text).toContain('/Annots [10 0 R]');

    // Page0 link rect: y1 = 595.28 - (100 + 40) = 455.28, y2 = 595.28 - 100 = 495.28
    // Target Page1 yTop = 80 -> pdfDestTop = 595.28 - 80 = 515.28
    expect(text).toContain(
      '7 0 obj\n<< /Type /Annot /Subtype /Link /Rect [50 455.28 170 495.28] /Border [0 0 0] /Dest [8 0 R /XYZ null 515.28 null] >>\nendobj',
    );
    // Page1 link rect: y1 = 595.28 - 44 = 551.28, y2 = 595.28 - 20 = 575.28
    // Target Page0 yTop = 0 -> pdfDestTop = 595.28
    expect(text).toContain(
      '10 0 obj\n<< /Type /Annot /Subtype /Link /Rect [20 551.28 100 575.28] /Border [0 0 0] /Dest [5 0 R /XYZ null 595.28 null] >>\nendobj',
    );
  });

  it('throws RangeError for out-of-bounds page lookups or link targets', () => {
    const doc = new PdfDocument();
    const p = doc.addPage();
    expect(() => doc.getPage(5)).toThrow(RangeError);
    p.addInternalLink(10, 10, 50, 20, { pageIndex: 3, yTop: 0 });
    expect(() => doc.toUint8Array()).toThrow(RangeError);
  });
});
