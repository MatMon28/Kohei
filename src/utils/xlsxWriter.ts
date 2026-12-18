import { buildZip } from './zipStore';

/**
 * Zero-dependency OOXML (.xlsx) workbook writer.
 * Uses a tiny store-only ZIP writer (CRC-32) with styled headers, zebra rows,
 * frozen top rows, auto-filters, auto-fitted column widths, injection-safe inlineStr text,
 * and live Excel formulas with cached numeric values.
 */

export type NumFmt = 'int' | 'dec1' | 'dec2' | 'dec3' | 'pct';
export type CellStyleKind = 'title' | 'section' | 'kpiLabel' | 'totalLabel' | 'plain';

export type Cell =
  | string
  | number
  | null
  | undefined
  | { date: string }
  | { value: number; numFmt?: NumFmt; bold?: boolean }
  | { formula: string; value?: number; numFmt?: NumFmt; bold?: boolean }
  | { text: string; style?: CellStyleKind };

export type Row = Cell[];

export interface Sheet {
  name: string;
  header?: string[];
  rows: Row[];
  footerRows?: Row[];
  widths?: number[];
  autoFilter?: boolean;
  freezeHeader?: boolean;
}

const STYLE = {
  TEXT: 0,
  TEXT_ALT: 1,
  HEADER: 2,
  DATE: 3,
  DATE_ALT: 4,
  INT: 5,
  INT_ALT: 6,
  DEC1: 7,
  DEC1_ALT: 8,
  DEC2: 9,
  DEC2_ALT: 10,
  DEC3: 11,
  DEC3_ALT: 12,
  PCT: 13,
  PCT_ALT: 14,
  TOTAL_LABEL: 15,
  TOTAL_INT: 16,
  TOTAL_DEC1: 17,
  TOTAL_DEC2: 18,
  TOTAL_DEC3: 19,
  TOTAL_PCT: 20,
  TITLE: 21,
  SECTION: 22,
  KPI_LABEL: 23,
  PLAIN: 24,
} as const;

const encoder = new TextEncoder();

function stripControlChars(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) {
      out += text[i];
    }
  }
  return out;
}

const xmlText = (text: string): string =>
  stripControlChars(text).replace(/[<>&"']/g, (c) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  })[c]!);

const xmlFormula = (formula: string): string =>
  stripControlChars(formula).replace(/[<>&]/g, (c) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
  })[c]!);

const column = (index: number): string => {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

/** Excel serial number of a `YYYY-MM-DD` date (days since 1899-12-30), or null if invalid. */
const serial = (date: string): number | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d) || m < 1 || m > 12 || d < 1 || d > 31) {
    return null;
  }
  const value = Math.round(Date.UTC(y, m - 1, d) / 86_400_000) + 25_569;
  return Number.isFinite(value) ? value : null;
};

export const quoteSheet = (name: string): string => `'${name.replace(/'/g, "''")}'`;

export function sanitizeSheetName(raw: string, used: Set<string>): string {
  const cleaned = (raw.replace(/[\\/?*[\]:]/g, ' ').trim() || 'Sheet').slice(0, 31).trim() || 'Sheet';
  if (!used.has(cleaned)) {
    used.add(cleaned);
    return cleaned;
  }
  for (let i = 2; i < 100; i += 1) {
    const suffix = ` (${i})`;
    const candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  return cleaned;
}

function numStyle(fmt: NumFmt | undefined, alt: boolean, bold: boolean): number {
  if (bold) {
    switch (fmt) {
      case 'int': return STYLE.TOTAL_INT;
      case 'dec2': return STYLE.TOTAL_DEC2;
      case 'dec3': return STYLE.TOTAL_DEC3;
      case 'pct': return STYLE.TOTAL_PCT;
      default: return STYLE.TOTAL_DEC1;
    }
  }
  switch (fmt) {
    case 'int': return alt ? STYLE.INT_ALT : STYLE.INT;
    case 'dec2': return alt ? STYLE.DEC2_ALT : STYLE.DEC2;
    case 'dec3': return alt ? STYLE.DEC3_ALT : STYLE.DEC3;
    case 'pct': return alt ? STYLE.PCT_ALT : STYLE.PCT;
    default: return alt ? STYLE.DEC1_ALT : STYLE.DEC1;
  }
}

function cellXml(value: Cell, ref: string, opts: { alt?: boolean; footer?: boolean; header?: boolean } = {}): string {
  const alt = Boolean(opts.alt);
  const footer = Boolean(opts.footer);
  if (opts.header) {
    return `<c r="${ref}" s="${STYLE.HEADER}" t="inlineStr"><is><t xml:space="preserve">${xmlText(String(value ?? ''))}</t></is></c>`;
  }
  if (value === null || value === undefined || value === '') {
    const emptyStyle = footer ? STYLE.TOTAL_LABEL : alt ? STYLE.TEXT_ALT : STYLE.TEXT;
    return `<c r="${ref}" s="${emptyStyle}"/>`;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return `<c r="${ref}" s="${alt ? STYLE.TEXT_ALT : STYLE.TEXT}"/>`;
    const style = Number.isInteger(value) ? numStyle('int', alt, footer) : numStyle('dec1', alt, footer);
    return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  }
  if (typeof value === 'string') {
    return `<c r="${ref}" s="${footer ? STYLE.TOTAL_LABEL : alt ? STYLE.TEXT_ALT : STYLE.TEXT}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`;
  }
  if ('date' in value) {
    const sVal = serial(value.date);
    if (sVal === null) {
      return `<c r="${ref}" s="${alt ? STYLE.TEXT_ALT : STYLE.TEXT}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value.date)}</t></is></c>`;
    }
    return `<c r="${ref}" s="${alt ? STYLE.DATE_ALT : STYLE.DATE}"><v>${sVal}</v></c>`;
  }
  if ('text' in value) {
    const map: Record<CellStyleKind, number> = {
      title: STYLE.TITLE,
      section: STYLE.SECTION,
      kpiLabel: STYLE.KPI_LABEL,
      totalLabel: STYLE.TOTAL_LABEL,
      plain: STYLE.PLAIN,
    };
    const s = value.style ? map[value.style] : (alt ? STYLE.TEXT_ALT : STYLE.TEXT);
    return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value.text)}</t></is></c>`;
  }
  if ('formula' in value) {
    const s = numStyle(value.numFmt, alt, Boolean(value.bold) || footer);
    const cached = typeof value.value === 'number' && Number.isFinite(value.value) ? `<v>${value.value}</v>` : '';
    return `<c r="${ref}" s="${s}"><f>${xmlFormula(value.formula)}</f>${cached}</c>`;
  }
  const s = numStyle(value.numFmt, alt, Boolean(value.bold) || footer);
  return Number.isFinite(value.value) ? `<c r="${ref}" s="${s}"><v>${value.value}</v></c>` : `<c r="${ref}" s="${s}"/>`;
}

function cellDisplayLength(value: Cell): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'string') return Math.min(48, value.length);
  if (typeof value === 'number') return String(value).length + 2;
  if ('date' in value) return 12;
  if ('text' in value) return Math.min(48, value.text.length);
  if ('formula' in value) return typeof value.value === 'number' ? String(value.value).length + 4 : 10;
  return String(value.value).length + 2;
}

function sheetXml(sheet: Sheet): string {
  const hasHeader = Boolean(sheet.header && sheet.header.length > 0);
  let colCount = Math.max(sheet.header?.length ?? 0, 1);
  for (const r of sheet.rows) {
    if (r.length > colCount) colCount = r.length;
  }
  for (const r of sheet.footerRows ?? []) {
    if (r.length > colCount) colCount = r.length;
  }

  const widths = Array.from({ length: colCount }, (_, i) => {
    let maxLen = sheet.header?.[i]?.length ?? 8;
    for (const r of sheet.rows) {
      if (i < r.length) maxLen = Math.max(maxLen, cellDisplayLength(r[i]));
    }
    for (const r of sheet.footerRows ?? []) {
      if (i < r.length) maxLen = Math.max(maxLen, cellDisplayLength(r[i]));
    }
    const auto = Math.min(48, Math.max(10, maxLen + 3));
    return Math.max(sheet.widths?.[i] ?? 0, auto);
  });

  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');

  let rowNum = 1;
  const rowsXml: string[] = [];
  if (hasHeader && sheet.header) {
    rowsXml.push(
      `<row r="${rowNum}" ht="24" customHeight="1">${sheet.header.map((h, i) => cellXml(h, `${column(i)}${rowNum}`, { header: true })).join('')}</row>`,
    );
    rowNum += 1;
  }

  const dataStartRow = rowNum;
  sheet.rows.forEach((row, idx) => {
    const r = rowNum++;
    const alt = hasHeader && idx % 2 === 1;
    const isTitle = row.some((c) => typeof c === 'object' && c !== null && 'text' in c && c.style === 'title');
    const ht = isTitle ? ' ht="24" customHeight="1"' : ' ht="19" customHeight="1"';
    const cells = Array.from({ length: Math.max(row.length, hasHeader ? colCount : row.length) }, (_, i) =>
      cellXml(row[i], `${column(i)}${r}`, { alt }),
    ).join('');
    rowsXml.push(`<row r="${r}"${ht}>${cells}</row>`);
  });
  const dataEndRow = Math.max(dataStartRow - 1, rowNum - 1);

  (sheet.footerRows ?? []).forEach((row) => {
    const r = rowNum++;
    const cells = Array.from({ length: colCount }, (_, i) => cellXml(row[i], `${column(i)}${r}`, { footer: true })).join('');
    rowsXml.push(`<row r="${r}" ht="21" customHeight="1">${cells}</row>`);
  });

  const freeze = sheet.freezeHeader ?? hasHeader;
  const sheetViews = freeze
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';

  const useFilter = (sheet.autoFilter ?? hasHeader) && hasHeader && colCount > 0;
  const filterEndRow = Math.max(1, dataEndRow);
  const autoFilterXml = useFilter ? `<autoFilter ref="A1:${column(colCount - 1)}${filterEndRow}"/>` : '';

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    sheetViews +
    `<cols>${cols}</cols><sheetData>${rowsXml.join('')}</sheetData>${autoFilterXml}</worksheet>`
  );
}

function stylesXml(): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="6">' +
    '<numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/>' +
    '<numFmt numFmtId="165" formatCode="#,##0"/>' +
    '<numFmt numFmtId="166" formatCode="#,##0.0"/>' +
    '<numFmt numFmtId="167" formatCode="#,##0.00"/>' +
    '<numFmt numFmtId="168" formatCode="#,##0.000"/>' +
    '<numFmt numFmtId="169" formatCode="0.0%"/>' +
    '</numFmts>' +
    '<fonts count="5">' +
    '<font><sz val="11"/><color rgb="FF1A202C"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF1A202C"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="14"/><color rgb="FF1E3A5F"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF1E3A5F"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="6">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1E3A5F"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF7F9FC"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE8F1FA"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFDCE8F7"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="5">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFD8E0EA"/></left><right style="thin"><color rgb="FFD8E0EA"/></right><top style="thin"><color rgb="FFD8E0EA"/></top><bottom style="thin"><color rgb="FFD8E0EA"/></bottom><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FF2B4C7E"/></left><right style="thin"><color rgb="FF2B4C7E"/></right><top style="thin"><color rgb="FF2B4C7E"/></top><bottom style="medium"><color rgb="FF142842"/></bottom><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFD8E0EA"/></left><right style="thin"><color rgb="FFD8E0EA"/></right><top style="thin"><color rgb="FF1E3A5F"/></top><bottom style="double"><color rgb="FF1E3A5F"/></bottom><diagonal/></border>' +
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FF9BB4D4"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="25">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="165" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="166" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="167" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="168" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="169" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="169" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="4" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="165" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="166" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="167" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="168" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="169" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="4" fillId="5" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>' +
    '</cellXfs></styleSheet>'
  );
}

export function buildWorkbook(sheets: Sheet[]): Blob {
  const used = new Set<string>();
  const normalized = sheets.map((s) => ({ ...s, name: sanitizeSheetName(s.name, used) }));
  const files = [
    {
      name: '[Content_Types].xml',
      xml:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        normalized.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      xml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      xml:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        normalized.map((s, i) => `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
        '</sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      xml:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        normalized.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
        `<Relationship Id="rId${normalized.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: 'xl/styles.xml',
      xml: stylesXml(),
    },
    ...normalized.map((sheet, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, xml: sheetXml(sheet) })),
  ];
  const bytes = buildZip(files.map((f) => ({ name: f.name, data: encoder.encode(f.xml) })));
  return new Blob([bytes as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
