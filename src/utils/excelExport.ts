import { APPARATUS, DISCIPLINE_APPARATUS } from '../data/apparatus';
import { getCachedCopSkill } from '../data/copCatalog';
import { prepCategoryName } from '../data/prepCategories';
import { translations } from '../i18n/translations';
import type {
  AppState,
  Apparatus,
  CompetitionEvent,
  Language,
  PlannedBlock,
  PrepExerciseItem,
  RoutineType,
} from '../types';
import { skillLabel } from './attempts';
import { todayKey } from './dates';
import {
  computePrepCompletionPct,
  formatPrepDurationSeconds,
  formatPrepSet,
  formatPrepSetOutcome,
  isPrepSetMarked,
} from './prep';
import { trainingTime } from './stats';

/**
 * Zero-dependency OOXML (.xlsx) workbook builder & Kohei dataset exporter.
 * Uses a tiny store-only ZIP writer (CRC-32) with styled headers, zebra rows,
 * frozen top rows, auto-filters, auto-fitted column widths, injection-safe inlineStr text,
 * and live Excel formulas with cached numeric values.
 */

export type ExcelSheetId =
  | 'summary'
  | 'routinesAndVaults'
  | 'skills'
  | 'dailyLogs'
  | 'prep'
  | 'plan'
  | 'challenges'
  | 'competitions';

export const ALL_EXCEL_SHEETS: readonly ExcelSheetId[] = [
  'summary',
  'routinesAndVaults',
  'skills',
  'dailyLogs',
  'prep',
  'plan',
  'challenges',
  'competitions',
];

export interface ExcelDateRange {
  from?: string;
  to?: string;
}

type NumFmt = 'int' | 'dec1' | 'dec2' | 'dec3' | 'pct';
type CellStyleKind = 'title' | 'section' | 'kpiLabel' | 'totalLabel' | 'plain';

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

// Store-only CRC-32 ZIP builder (standard OOXML container, no external dependency).
function zipFiles(files: Array<{ name: string; bytes: Uint8Array }>, mimeType: string): Blob {
  const local: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    let crc = 0xffffffff;
    for (const byte of file.bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    crc = (crc ^ 0xffffffff) >>> 0;

    const header = new Uint8Array(30 + name.length);
    const h = new DataView(header.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(6, 0x800, true);
    h.setUint16(12, 33, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, file.bytes.length, true);
    h.setUint32(22, file.bytes.length, true);
    h.setUint16(26, name.length, true);
    header.set(name, 30);

    const central = new Uint8Array(46 + name.length);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x800, true);
    c.setUint16(14, 33, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, file.bytes.length, true);
    c.setUint32(24, file.bytes.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.set(name, 46);

    local.push(header, file.bytes);
    directory.push(central);
    offset += header.length + file.bytes.length;
  }

  const dirSize = directory.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, dirSize, true);
  e.setUint32(16, offset, true);

  return new Blob([...local, ...directory, end].map((part) => part.slice().buffer as ArrayBuffer), { type: mimeType });
}

const xmlText = (text: string): string =>
  // eslint-disable-next-line no-control-regex
  text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[<>&"']/g, (c) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  })[c]!);

const xmlFormula = (formula: string): string =>
  // eslint-disable-next-line no-control-regex
  formula.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[<>&]/g, (c) => ({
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

/** Excel serial number of a `YYYY-MM-DD` date (days since 1899-12-30). */
const serial = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000) + 25_569;
};

const quoteSheet = (name: string): string => `'${name.replace(/'/g, "''")}'`;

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
    return `<c r="${ref}" s="${alt ? STYLE.DATE_ALT : STYLE.DATE}"><v>${serial(value.date)}</v></c>`;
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

export function sheetXml(sheet: Sheet): string {
  const hasHeader = Boolean(sheet.header && sheet.header.length > 0);
  const colCount = Math.max(
    sheet.header?.length ?? 0,
    ...sheet.rows.map((r) => r.length),
    ...(sheet.footerRows ?? []).map((r) => r.length),
    1,
  );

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

export function stylesXml(): string {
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
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="center"/></xf>' + // 0 TEXT
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 1 TEXT_ALT
    '<xf numFmtId="0" fontId="2" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' + // 2 HEADER
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 3 DATE
    '<xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 4 DATE_ALT
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 5 INT
    '<xf numFmtId="165" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 6 INT_ALT
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 7 DEC1
    '<xf numFmtId="166" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 8 DEC1_ALT
    '<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 9 DEC2
    '<xf numFmtId="167" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 10 DEC2_ALT
    '<xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 11 DEC3
    '<xf numFmtId="168" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 12 DEC3_ALT
    '<xf numFmtId="169" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 13 PCT
    '<xf numFmtId="169" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 14 PCT_ALT
    '<xf numFmtId="0" fontId="1" fillId="4" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 15 TOTAL_LABEL
    '<xf numFmtId="165" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 16 TOTAL_INT
    '<xf numFmtId="166" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 17 TOTAL_DEC1
    '<xf numFmtId="167" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 18 TOTAL_DEC2
    '<xf numFmtId="168" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 19 TOTAL_DEC3
    '<xf numFmtId="169" fontId="1" fillId="4" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 20 TOTAL_PCT
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>' + // 21 TITLE
    '<xf numFmtId="0" fontId="4" fillId="5" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 22 SECTION
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>' + // 23 KPI_LABEL
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>' + // 24 PLAIN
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
  return zipFiles(
    files.map((f) => ({ name: f.name, bytes: encoder.encode(f.xml) })),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
}

const APPARATUS_ORDER: Record<Apparatus, number> = {
  FX: 0, PH: 1, SR: 2, VT: 3, PB: 4, HB: 5, UB: 6, BB: 7,
};

const round = (n: number, digits = 1): number => Math.round(n * 10 ** digits) / 10 ** digits;

function normalizeRange(range?: ExcelDateRange): ExcelDateRange | undefined {
  if (!range || (!range.from && !range.to)) return undefined;
  if (range.from && range.to && range.from > range.to) return { from: range.to, to: range.from };
  return range;
}

export function isDateInRange(date: string, range?: ExcelDateRange): boolean {
  if (!range) return true;
  if (range.from && date < range.from) return false;
  if (range.to && date > range.to) return false;
  return true;
}

interface RoutineVaultDayGroup {
  date: string;
  apparatus: Apparatus;
  kind: 'ROUTINE' | 'VAULT';
  name: string;
  lengthKey: string;
  lengthLabel: string;
  nailed: number;
  total: number;
  execSum: number;
  execCount: number;
  stuckCount: number;
  notes: string[];
}

function buildRoutineVaultGroups(state: AppState, lang: Language, range?: ExcelDateRange): RoutineVaultDayGroup[] {
  const t = translations[lang];
  const routinesById = new Map(state.routines.map((r) => [r.id, r]));
  const groups = new Map<string, RoutineVaultDayGroup>();

  for (const a of state.routineAttempts) {
    if (!isDateInRange(a.date, range)) continue;
    const routine = a.routineId ? routinesById.get(a.routineId) : undefined;
    const name = routine?.name ?? t.common.deletedItem;
    const lenKey = a.routineType;
    const key = `${a.date}|${a.apparatus}|R|${a.routineId ?? ''}|${lenKey}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        date: a.date,
        apparatus: a.apparatus,
        kind: 'ROUTINE',
        name,
        lengthKey: lenKey,
        lengthLabel: t.routineType[a.routineType],
        nailed: 0,
        total: 0,
        execSum: 0,
        execCount: 0,
        stuckCount: 0,
        notes: [],
      };
      groups.set(key, g);
    }
    g.total += 1;
    if (a.nailed) g.nailed += 1;
    if (typeof a.execution === 'number') {
      g.execSum += a.execution;
      g.execCount += 1;
    }
    if (a.landing === 'STUCK') g.stuckCount += 1;
    if (a.notes?.trim()) g.notes.push(a.notes.trim());
  }

  for (const a of state.vaultAttempts) {
    if (!isDateInRange(a.date, range)) continue;
    const routine = a.vaultRoutineId ? routinesById.get(a.vaultRoutineId) : undefined;
    const name = routine?.name ?? a.vaultName ?? t.common.deletedItem;
    const key = `${a.date}|VT|V|${a.vaultRoutineId ?? name}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        date: a.date,
        apparatus: 'VT',
        kind: 'VAULT',
        name,
        lengthKey: '',
        lengthLabel: '—',
        nailed: 0,
        total: 0,
        execSum: 0,
        execCount: 0,
        stuckCount: 0,
        notes: [],
      };
      groups.set(key, g);
    }
    g.total += 1;
    if (a.nailed) g.nailed += 1;
    if (typeof a.execution === 'number') {
      g.execSum += a.execution;
      g.execCount += 1;
    }
    if (a.landing === 'STUCK') g.stuckCount += 1;
    if (a.notes?.trim()) g.notes.push(a.notes.trim());
  }

  return [...groups.values()].sort((a, b) =>
    a.date.localeCompare(b.date) ||
    APPARATUS_ORDER[a.apparatus] - APPARATUS_ORDER[b.apparatus] ||
    a.kind.localeCompare(b.kind) ||
    a.name.localeCompare(b.name) ||
    a.lengthKey.localeCompare(b.lengthKey),
  );
}

interface SkillDayGroup {
  date: string;
  apparatus: Apparatus;
  skillId: string;
  name: string;
  codeNumber: string | null;
  difficulty: string | null;
  nailed: number;
  total: number;
  environments: Set<string>;
  notes: string[];
}

function buildSkillGroups(state: AppState, lang: Language, range?: ExcelDateRange): SkillDayGroup[] {
  const t = translations[lang];
  const personalById = new Map(state.skills.map((s) => [s.id, s]));
  const groups = new Map<string, SkillDayGroup>();

  for (const a of state.skillAttempts) {
    if (!isDateInRange(a.date, range)) continue;
    const key = `${a.date}|${a.apparatus}|${a.skillId}`;
    let g = groups.get(key);
    if (!g) {
      const skill = personalById.get(a.skillId) ?? getCachedCopSkill(a.skillId);
      const name = skillLabel(state, a.skillId, lang) ?? t.common.deletedItem;
      const diffParts: string[] = [];
      if (skill?.difficultyLetter) diffParts.push(skill.difficultyLetter);
      if (typeof skill?.difficultyValue === 'number') diffParts.push(`(${skill.difficultyValue.toFixed(1)})`);
      g = {
        date: a.date,
        apparatus: a.apparatus,
        skillId: a.skillId,
        name,
        codeNumber: skill?.codeNumber ?? null,
        difficulty: diffParts.length ? diffParts.join(' ') : null,
        nailed: 0,
        total: 0,
        environments: new Set(),
        notes: [],
      };
      groups.set(key, g);
    }
    g.total += 1;
    if (a.nailed) g.nailed += 1;
    if (a.environmentTag) g.environments.add(t.env[a.environmentTag]);
    if (a.notes?.trim()) g.notes.push(a.notes.trim());
  }

  return [...groups.values()].sort((a, b) =>
    a.date.localeCompare(b.date) ||
    APPARATUS_ORDER[a.apparatus] - APPARATUS_ORDER[b.apparatus] ||
    a.name.localeCompare(b.name),
  );
}

function formatPrepExercises(items: PrepExerciseItem[]): string | null {
  const parts: string[] = [];
  for (const item of items) {
    const detail: string[] = [];
    if (item.sets?.length) {
      detail.push(item.sets.map((set) => {
        const note = set.note?.trim() ? ` [${set.note.trim()}]` : '';
        if (!isPrepSetMarked(set)) return `${formatPrepSet(set)}${note}`;
        const mark = set.status === 'DONE' ? '✓' : set.status === 'FAILED' ? '✗' : 'Skipped';
        const outcome = formatPrepSetOutcome(set);
        const weight = set.actualWeightKg !== undefined ? set.actualWeightKg : set.weightKg;
        const weightStr = weight ? ` ${weight > 0 ? `+${weight}` : weight}kg` : '';
        const body = set.status === 'SKIPPED' ? mark : `${mark} ${outcome || formatPrepSet(set)}${weightStr}`.trim();
        return `${body}${note}`;
      }).join(', '));
      if (item.restAfterExerciseSeconds && item.restAfterExerciseSeconds > 0) {
        detail.push(`after ${item.restAfterExerciseSeconds}s`);
      }
    } else {
      if (typeof item.reps === 'number' && item.reps > 0) detail.push(`${item.reps}`);
      if (typeof item.durationSeconds === 'number' && item.durationSeconds > 0) {
        detail.push(formatPrepDurationSeconds(item.durationSeconds));
      }
    }
    parts.push(detail.length ? `${item.name} (${detail.join(' · ')})` : item.name);
  }
  return parts.length ? parts.join('; ') : null;
}

function summarizePlanBlock(block: PlannedBlock, lang: Language): string {
  const t = translations[lang];
  if (block.kind === 'APPARATUS') {
    const parts: string[] = [];
    for (const r of block.routines) {
      const len = block.apparatus !== 'VT' && r.length ? ` (${t.routineType[r.length]})` : '';
      parts.push(`${r.label}${len} ×${r.target}`);
    }
    for (const s of block.skills) {
      parts.push(`${s.label} ×${s.target}`);
    }
    return parts.join('; ');
  }
  if (block.items.length > 0) {
    return `${block.title} (${block.items.map((i) => i.name).join(', ')})`;
  }
  return block.title;
}

function formatEventTargetName(event: CompetitionEvent, routinesById: Map<string, { name: string }>, t: typeof translations.en): string | null {
  if (event.apparatus === 'VT') {
    const names = (event.vaults ?? [])
      .map((v) => (v.vaultRoutineId ? routinesById.get(v.vaultRoutineId)?.name : undefined))
      .filter((n): n is string => Boolean(n));
    return names.length ? names.join(' / ') : null;
  }
  if (event.routineId) {
    const r = routinesById.get(event.routineId);
    return r ? r.name : t.common.deletedItem;
  }
  return null;
}

export interface ExcelExportInput {
  state: AppState;
  lang: Language;
  dateRange?: ExcelDateRange;
  sheets?: Partial<Record<ExcelSheetId, boolean>>;
}

/** Counts exported rows per sheet for the given period, used by `ExcelExportModal`. */
export function countExcelRecords(state: AppState, dateRange?: ExcelDateRange): Record<ExcelSheetId, number> {
  const range = normalizeRange(dateRange);
  const lang: Language = state.profile?.language ?? 'en';
  const rvGroups = buildRoutineVaultGroups(state, lang, range);
  const skGroups = buildSkillGroups(state, lang, range);

  let planBlocks = 0;
  for (const dp of state.dayPlans) {
    if (!isDateInRange(dp.date, range)) continue;
    for (const s of dp.sessions) planBlocks += s.blocks.length;
  }

  let compRows = 0;
  for (const meet of state.competitions) {
    if (!isDateInRange(meet.date, range)) continue;
    compRows += meet.events.length;
  }

  return {
    summary: 1,
    routinesAndVaults: rvGroups.length,
    skills: skGroups.length,
    dailyLogs: state.dayMeta.filter((m) => isDateInRange(m.date, range)).length,
    prep: state.prepLogs.filter((l) => isDateInRange(l.date, range)).length,
    plan: planBlocks,
    challenges: state.focusChallengeLogs.filter((l) => isDateInRange(l.date, range)).length,
    competitions: compRows,
  };
}

export function buildExcelExport({ state, lang, dateRange, sheets }: ExcelExportInput): Blob {
  const t = translations[lang];
  const text = (en: string, it: string): string => (lang === 'it' ? it : en);
  const range = normalizeRange(dateRange);
  const want = (id: ExcelSheetId): boolean => (sheets === undefined ? true : Boolean(sheets[id]));

  const discipline = state.profile?.discipline ?? 'MAG';
  const category = state.profile?.category ?? 'SENIOR';
  const apparatusList = DISCIPLINE_APPARATUS[discipline];
  const codeOf = (ap: Apparatus) => APPARATUS[ap].code[lang];
  const routinesById = new Map(state.routines.map((r) => [r.id, r]));
  const categoriesById = new Map(state.prepCategories.map((c) => [c.id, c]));

  // Sheet names (sanitized, unique, max 31 chars).
  const usedNames = new Set<string>();
  const sheetNames: Record<ExcelSheetId, string> = {
    summary: sanitizeSheetName(text('Summary', 'Riepilogo'), usedNames),
    routinesAndVaults: sanitizeSheetName(text('Routines & Vaults', 'Esercizi e Volteggi'), usedNames),
    skills: sanitizeSheetName(text('Skills', 'Elementi'), usedNames),
    dailyLogs: sanitizeSheetName(text('Daily logs', 'Diario giornaliero'), usedNames),
    prep: sanitizeSheetName(text('Prep', 'Preparazione'), usedNames),
    plan: sanitizeSheetName(text('Plan', 'Piano'), usedNames),
    challenges: sanitizeSheetName(text('Challenges', 'Sfide'), usedNames),
    competitions: sanitizeSheetName(text('Competitions', 'Gare'), usedNames),
  };

  // ---- 2. Routines & Vaults (day-grouped) ----
  const rvGroups = buildRoutineVaultGroups(state, lang, range);
  let rvNailedSum = 0;
  let rvTotalSum = 0;
  let rvExecWeightedSum = 0;
  let rvExecWeightedCount = 0;
  let rvStuckSum = 0;

  const rvRows: Row[] = rvGroups.map((g, idx) => {
    const r = idx + 2;
    rvNailedSum += g.nailed;
    rvTotalSum += g.total;
    rvExecWeightedSum += g.execSum;
    rvExecWeightedCount += g.execCount;
    rvStuckSum += g.stuckCount;
    const hitPct = g.total > 0 ? round(g.nailed / g.total, 4) : 0;
    const avgExec = g.execCount > 0 ? { value: round(g.execSum / g.execCount, 1), numFmt: 'dec1' as const } : null;
    return [
      { date: g.date },
      codeOf(g.apparatus),
      g.kind === 'VAULT' ? t.terms.vault : t.terms.routine,
      g.name,
      g.lengthLabel,
      { value: g.nailed, numFmt: 'int' },
      { value: g.total, numFmt: 'int' },
      { formula: `IF(G${r}>0,F${r}/G${r},0)`, value: hitPct, numFmt: 'pct' },
      avgExec,
      { value: g.stuckCount, numFmt: 'int' },
      g.notes.length ? g.notes.join(' | ') : null,
    ];
  });

  const rvEndRow = rvRows.length + 1;
  const rvTotalRow = rvRows.length + 2;
  const rvFooter: Row[] = rvRows.length > 0
    ? [[
        { text: t.common.total, style: 'totalLabel' },
        null,
        null,
        null,
        null,
        { formula: `SUM(F2:F${rvEndRow})`, value: rvNailedSum, numFmt: 'int', bold: true },
        { formula: `SUM(G2:G${rvEndRow})`, value: rvTotalSum, numFmt: 'int', bold: true },
        { formula: `IF(G${rvTotalRow}>0,F${rvTotalRow}/G${rvTotalRow},0)`, value: rvTotalSum > 0 ? round(rvNailedSum / rvTotalSum, 4) : 0, numFmt: 'pct', bold: true },
        rvExecWeightedCount > 0
          ? { formula: `IF(COUNT(I2:I${rvEndRow})>0,AVERAGE(I2:I${rvEndRow}),0)`, value: round(rvExecWeightedSum / rvExecWeightedCount, 1), numFmt: 'dec1', bold: true }
          : null,
        { formula: `SUM(J2:J${rvEndRow})`, value: rvStuckSum, numFmt: 'int', bold: true },
        null,
      ]]
    : [];

  // ---- 3. Skills (day-grouped) ----
  const skGroups = buildSkillGroups(state, lang, range);
  let skNailedSum = 0;
  let skTotalSum = 0;
  const skRows: Row[] = skGroups.map((g, idx) => {
    const r = idx + 2;
    skNailedSum += g.nailed;
    skTotalSum += g.total;
    const hitPct = g.total > 0 ? round(g.nailed / g.total, 4) : 0;
    return [
      { date: g.date },
      codeOf(g.apparatus),
      g.name,
      g.codeNumber,
      g.difficulty,
      { value: g.nailed, numFmt: 'int' },
      { value: g.total, numFmt: 'int' },
      { formula: `IF(G${r}>0,F${r}/G${r},0)`, value: hitPct, numFmt: 'pct' },
      g.environments.size ? [...g.environments].join(', ') : null,
      g.notes.length ? g.notes.join(' | ') : null,
    ];
  });

  const skEndRow = skRows.length + 1;
  const skTotalRow = skRows.length + 2;
  const skFooter: Row[] = skRows.length > 0
    ? [[
        { text: t.common.total, style: 'totalLabel' },
        null,
        null,
        null,
        null,
        { formula: `SUM(F2:F${skEndRow})`, value: skNailedSum, numFmt: 'int', bold: true },
        { formula: `SUM(G2:G${skEndRow})`, value: skTotalSum, numFmt: 'int', bold: true },
        { formula: `IF(G${skTotalRow}>0,F${skTotalRow}/G${skTotalRow},0)`, value: skTotalSum > 0 ? round(skNailedSum / skTotalSum, 4) : 0, numFmt: 'pct', bold: true },
        null,
        null,
      ]]
    : [];

  // ---- 4. Daily logs ----
  const metasInRange = state.dayMeta
    .filter((m) => isDateInRange(m.date, range))
    .sort((a, b) => a.date.localeCompare(b.date));

  const dailyRows: Row[] = metasInRange.map((m) => {
    const perEntries = (Object.entries(m.apparatusDurations ?? {}) as Array<[Apparatus, number]>)
      .filter(([, mins]) => typeof mins === 'number' && mins > 0)
      .sort(([a], [b]) => APPARATUS_ORDER[a] - APPARATUS_ORDER[b]);
    const perSum = perEntries.reduce((sum, [, mins]) => sum + mins, 0);
    const totalMins = m.totalDurationMinutes ?? (perSum > 0 ? perSum : undefined);
    const perSummary = perEntries.length
      ? perEntries.map(([ap, mins]) => `${codeOf(ap)} ${mins}`).join(', ')
      : null;
    const areas = m.sorenessAreas?.length
      ? m.sorenessAreas.map((area) => t.areas[area]).join(', ')
      : null;
    return [
      { date: m.date },
      totalMins !== undefined ? { value: totalMins, numFmt: 'int' } : null,
      perSummary,
      m.energyBefore !== undefined ? { value: m.energyBefore, numFmt: 'int' } : null,
      m.satisfaction !== undefined ? { value: m.satisfaction, numFmt: 'int' } : null,
      m.soreness !== undefined ? { value: m.soreness, numFmt: 'int' } : null,
      areas,
      m.dayNotes?.trim() ? m.dayNotes.trim() : null,
    ];
  });

  // ---- 5. Prep ----
  const prepInRange = state.prepLogs
    .filter((l) => isDateInRange(l.date, range))
    .sort((a, b) => a.date.localeCompare(b.date) || a.loggedAt.localeCompare(b.loggedAt));

  let prepTotalMin = 0;
  const prepRows: Row[] = prepInRange.map((l) => {
    const cat = categoriesById.get(l.categoryId);
    const catName = cat ? prepCategoryName(cat, lang) : l.categoryId;
    if (typeof l.durationMinutes === 'number') prepTotalMin += l.durationMinutes;
    const completionPct = computePrepCompletionPct(l.items);
    return [
      { date: l.date },
      catName,
      l.title,
      t.prep.modes[l.mode],
      typeof l.durationMinutes === 'number' ? { value: l.durationMinutes, numFmt: 'int' } : null,
      completionPct !== undefined ? { value: completionPct / 100, numFmt: 'pct' } : null,
      formatPrepExercises(l.items),
      l.notes?.trim() ? l.notes.trim() : null,
    ];
  });

  // ---- 6. Plan ----
  const planRows: Row[] = [];
  const plansInRange = state.dayPlans
    .filter((dp) => isDateInRange(dp.date, range))
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const dp of plansInRange) {
    for (const session of dp.sessions) {
      for (const block of session.blocks) {
        const blockType = block.kind === 'APPARATUS' ? text('Apparatus', 'Attrezzo') : text('Prep', 'Preparazione');
        const apOrCat = block.kind === 'APPARATUS'
          ? `${codeOf(block.apparatus)} · ${APPARATUS[block.apparatus].name[lang]}`
          : (() => {
              const cat = categoriesById.get(block.categoryId);
              return cat ? prepCategoryName(cat, lang) : block.categoryId;
            })();
        planRows.push([
          { date: dp.date },
          session.name,
          blockType,
          apOrCat,
          summarizePlanBlock(block, lang) || null,
          block.done ? text('Yes', 'Sì') : text('No', 'No'),
        ]);
      }
    }
  }

  // ---- 7. Challenges (Focus Challenges ONLY — never Focus Counters) ----
  const challengesInRange = state.focusChallengeLogs
    .filter((l) => isDateInRange(l.date, range))
    .sort((a, b) => a.date.localeCompare(b.date) || a.loggedAt.localeCompare(b.loggedAt));

  const challengeModeLabel = (mode: typeof challengesInRange[number]['mode']) => {
    if (mode === 'TARGET_NUMBER') return t.focus.modeTarget;
    if (mode === 'TIMED') return t.focus.modeTimed;
    return t.focus.modeFixed;
  };

  const challengeRows: Row[] = challengesInRange.map((ch) => {
    const standings = [...ch.results]
      .sort((a, b) => a.rank - b.rank)
      .map((r) => `#${r.rank} ${r.name}${r.metricValue !== null ? ` (${r.metricValue})` : ''}`)
      .join(', ');
    return [
      { date: ch.date },
      ch.title,
      challengeModeLabel(ch.mode),
      t.focus.rankingRules[ch.rankingRule],
      standings || null,
      ch.note?.trim() ? ch.note.trim() : null,
    ];
  });

  // ---- 8. Competitions ----
  const meetsInRange = state.competitions
    .filter((c) => isDateInRange(c.date, range))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  const compRows: Row[] = [];
  for (const meet of meetsInRange) {
    const sortedEvents = [...meet.events].sort((a, b) => APPARATUS_ORDER[a.apparatus] - APPARATUS_ORDER[b.apparatus]);
    for (const ev of sortedEvents) {
      const oneVault = ev.apparatus === 'VT' && ev.vaults?.length === 1 ? ev.vaults[0] : undefined;
      const dScore = ev.dScore ?? oneVault?.dScore;
      const eScore = ev.eScore ?? oneVault?.eScore;
      const nd = ev.neutralDeduction ?? oneVault?.neutralDeduction;
      compRows.push([
        { date: meet.date },
        meet.name,
        meet.location?.trim() ? meet.location.trim() : null,
        t.comp[meet.competitionContext],
        codeOf(ev.apparatus),
        formatEventTargetName(ev, routinesById, t),
        typeof dScore === 'number' ? { value: round(dScore, 3), numFmt: 'dec3' } : null,
        typeof eScore === 'number' ? { value: round(eScore, 3), numFmt: 'dec3' } : null,
        typeof nd === 'number' ? { value: round(nd, 3), numFmt: 'dec3' } : null,
        typeof ev.finalScore === 'number' ? { value: round(ev.finalScore, 3), numFmt: 'dec3' } : null,
        { value: ev.fallCount, numFmt: 'int' },
        typeof ev.placement === 'number' ? { value: ev.placement, numFmt: 'int' } : null,
        { value: round(meet.allAroundTotal, 3), numFmt: 'dec3' },
        ev.notes?.trim() ? ev.notes.trim() : null,
      ]);
    }
  }

  // ---- 1. Summary KPIs ----
  const trainingDates = new Set<string>();
  for (const g of rvGroups) trainingDates.add(g.date);
  for (const g of skGroups) trainingDates.add(g.date);
  for (const m of metasInRange) trainingDates.add(m.date);
  for (const p of prepInRange) trainingDates.add(p.date);
  for (const c of meetsInRange) trainingDates.add(c.date);

  const timeStats = trainingTime(metasInRange, apparatusList, 'ALL');
  const avgOf = (vals: Array<number | undefined>): number | null => {
    const nums = vals.filter((v): v is number => typeof v === 'number');
    return nums.length ? round(nums.reduce((s, n) => s + n, 0) / nums.length, 1) : null;
  };
  const energyAvg = avgOf(metasInRange.map((m) => m.energyBefore));
  const satAvg = avgOf(metasInRange.map((m) => m.satisfaction));
  const soreAvg = avgOf(metasInRange.map((m) => m.soreness));

  const includeRv = want('routinesAndVaults') && rvRows.length > 0;
  const includeSk = want('skills') && skRows.length > 0;
  const includeDaily = want('dailyLogs') && dailyRows.length > 0;
  const includePrep = want('prep') && prepRows.length > 0;
  const includeChallenges = want('challenges') && challengeRows.length > 0;

  const rvRef = quoteSheet(sheetNames.routinesAndVaults);
  const skRef = quoteSheet(sheetNames.skills);
  const dailyRef = quoteSheet(sheetNames.dailyLogs);
  const prepRef = quoteSheet(sheetNames.prep);
  const chRef = quoteSheet(sheetNames.challenges);
  const dailyEndRow = dailyRows.length + 1;
  const prepEndRow = prepRows.length + 1;
  const chEndRow = challengeRows.length + 1;

  const periodRangeText = range?.from || range?.to
    ? `${range.from ?? '…'} → ${range.to ?? '…'}`
    : text('All time', 'Tutto il periodo');

  const rvHitVal = rvTotalSum > 0 ? round(rvNailedSum / rvTotalSum, 4) : 0;
  const skHitVal = skTotalSum > 0 ? round(skNailedSum / skTotalSum, 4) : 0;

  const summaryRows: Row[] = [
    [{ text: text('Kohei — Training & Competition Report', 'Kohei — Report Allenamenti e Gare'), style: 'title' }],
    [{ text: text('Period', 'Periodo'), style: 'kpiLabel' }, periodRangeText, null],
    [{ text: text('Exported', 'Esportato'), style: 'kpiLabel' }, { date: todayKey() }, null],
    [],
    [{ text: text('Athlete profile', 'Profilo atleta'), style: 'section' }, { text: '', style: 'section' }, { text: '', style: 'section' }],
    [{ text: text('Athlete', 'Atleta'), style: 'kpiLabel' }, state.profile?.name ?? '—', null],
    [{ text: t.discipline.title, style: 'kpiLabel' }, t.discipline[discipline], null],
    [{ text: t.category.title, style: 'kpiLabel' }, t.category[category], null],
    [],
    [{ text: text('Period KPIs', 'Indicatori del periodo'), style: 'section' }, { text: '', style: 'section' }, { text: '', style: 'section' }],
    [{ text: text('Training days', 'Giorni di allenamento'), style: 'kpiLabel' }, { value: trainingDates.size, numFmt: 'int' }, text('days', 'giorni')],
    [
      { text: text('Total logged duration', 'Durata totale registrata'), style: 'kpiLabel' },
      includeDaily
        ? { formula: `SUM(${dailyRef}!B2:B${dailyEndRow})`, value: timeStats.total, numFmt: 'int' }
        : { value: timeStats.total, numFmt: 'int' },
      'min',
    ],
    [
      { text: text('Routines & Vaults nailed %', 'Esercizi e Volteggi % riusciti'), style: 'kpiLabel' },
      includeRv
        ? { formula: `IF(SUM(${rvRef}!G2:G${rvEndRow})>0,SUM(${rvRef}!F2:F${rvEndRow})/SUM(${rvRef}!G2:G${rvEndRow}),0)`, value: rvHitVal, numFmt: 'pct' }
        : { value: rvHitVal, numFmt: 'pct' },
      `${rvNailedSum}/${rvTotalSum}`,
    ],
    [
      { text: text('Skills nailed %', 'Elementi % riusciti'), style: 'kpiLabel' },
      includeSk
        ? { formula: `IF(SUM(${skRef}!G2:G${skEndRow})>0,SUM(${skRef}!F2:F${skEndRow})/SUM(${skRef}!G2:G${skEndRow}),0)`, value: skHitVal, numFmt: 'pct' }
        : { value: skHitVal, numFmt: 'pct' },
      `${skNailedSum}/${skTotalSum}`,
    ],
    [],
    [{ text: text('Wellness averages', 'Media benessere'), style: 'section' }, { text: '', style: 'section' }, { text: '', style: 'section' }],
    [
      { text: t.stats.energy, style: 'kpiLabel' },
      energyAvg !== null
        ? (includeDaily
            ? { formula: `IF(COUNT(${dailyRef}!D2:D${dailyEndRow})>0,AVERAGE(${dailyRef}!D2:D${dailyEndRow}),0)`, value: energyAvg, numFmt: 'dec1' }
            : { value: energyAvg, numFmt: 'dec1' })
        : null,
      '/ 5',
    ],
    [
      { text: t.stats.satisfaction, style: 'kpiLabel' },
      satAvg !== null
        ? (includeDaily
            ? { formula: `IF(COUNT(${dailyRef}!E2:E${dailyEndRow})>0,AVERAGE(${dailyRef}!E2:E${dailyEndRow}),0)`, value: satAvg, numFmt: 'dec1' }
            : { value: satAvg, numFmt: 'dec1' })
        : null,
      '/ 5',
    ],
    [
      { text: t.stats.soreness, style: 'kpiLabel' },
      soreAvg !== null
        ? (includeDaily
            ? { formula: `IF(COUNT(${dailyRef}!F2:F${dailyEndRow})>0,AVERAGE(${dailyRef}!F2:F${dailyEndRow}),0)`, value: soreAvg, numFmt: 'dec1' }
            : { value: soreAvg, numFmt: 'dec1' })
        : null,
      '/ 5',
    ],
    [],
    [{ text: text('Prep, challenges & competitions', 'Prep, sfide e gare'), style: 'section' }, { text: '', style: 'section' }, { text: '', style: 'section' }],
    [
      { text: text('Prep sessions', 'Sessioni Prep'), style: 'kpiLabel' },
      includePrep
        ? { formula: `COUNTA(${prepRef}!A2:A${prepEndRow})`, value: prepRows.length, numFmt: 'int' }
        : { value: prepRows.length, numFmt: 'int' },
      text('sessions', 'sessioni'),
    ],
    [
      { text: text('Prep duration', 'Durata Prep'), style: 'kpiLabel' },
      includePrep
        ? { formula: `SUM(${prepRef}!E2:E${prepEndRow})`, value: prepTotalMin, numFmt: 'int' }
        : { value: prepTotalMin, numFmt: 'int' },
      'min',
    ],
    [
      { text: text('Challenges', 'Sfide'), style: 'kpiLabel' },
      includeChallenges
        ? { formula: `COUNTA(${chRef}!A2:A${chEndRow})`, value: challengeRows.length, numFmt: 'int' }
        : { value: challengeRows.length, numFmt: 'int' },
      text('entries', 'voci'),
    ],
    [
      { text: text('Competitions', 'Gare'), style: 'kpiLabel' },
      { value: meetsInRange.length, numFmt: 'int' },
      text('meets', 'gare'),
    ],
  ];

  const selectedSheets: Sheet[] = [];

  if (want('summary')) {
    selectedSheets.push({
      name: sheetNames.summary,
      rows: summaryRows,
      widths: [34, 18, 22],
      autoFilter: false,
      freezeHeader: false,
    });
  }

  if (want('routinesAndVaults')) {
    selectedSheets.push({
      name: sheetNames.routinesAndVaults,
      header: [
        t.common.date,
        t.common.apparatus,
        text('Type', 'Tipo'),
        t.common.name,
        t.routineType.title,
        t.common.nailed,
        t.common.total,
        text('Hit %', '% Riusciti'),
        text('Avg Execution', 'Media Esecuzione'),
        t.landing.STUCK,
        t.common.notes,
      ],
      rows: rvRows,
      footerRows: rvFooter,
      widths: [12, 11, 11, 28, 12, 10, 10, 11, 16, 10, 34],
    });
  }

  if (want('skills')) {
    selectedSheets.push({
      name: sheetNames.skills,
      header: [
        t.common.date,
        t.common.apparatus,
        t.terms.skill,
        text('Code', 'Codice'),
        t.skillsTab.difficulty,
        t.common.nailed,
        t.common.total,
        text('Hit %', '% Riusciti'),
        t.skillsTab.envTags,
        t.common.notes,
      ],
      rows: skRows,
      footerRows: skFooter,
      widths: [12, 11, 30, 11, 12, 10, 10, 11, 24, 34],
    });
  }

  if (want('dailyLogs')) {
    selectedSheets.push({
      name: sheetNames.dailyLogs,
      header: [
        t.common.date,
        text('Duration (min)', 'Durata (min)'),
        text('Per-Apparatus (min)', 'Per attrezzo (min)'),
        t.stats.energy,
        t.stats.satisfaction,
        t.stats.soreness,
        text('Soreness Areas', 'Zone indolenzite'),
        t.common.notes,
      ],
      rows: dailyRows,
      widths: [12, 15, 24, 10, 13, 13, 24, 36],
    });
  }

  if (want('prep')) {
    selectedSheets.push({
      name: sheetNames.prep,
      header: [
        t.common.date,
        t.prep.category,
        text('Title', 'Titolo'),
        t.prep.mode,
        text('Duration (min)', 'Durata (min)'),
        text('Completion %', 'Completamento %'),
        t.prep.exercises,
        t.common.notes,
      ],
      rows: prepRows,
      widths: [12, 18, 26, 14, 15, 14, 42, 34],
    });
  }

  if (want('plan')) {
    selectedSheets.push({
      name: sheetNames.plan,
      header: [
        t.common.date,
        text('Session', 'Sessione'),
        text('Block Type', 'Tipo blocco'),
        text('Apparatus / Category', 'Attrezzo / Categoria'),
        text('Targets Summary', 'Obiettivi'),
        t.common.done,
      ],
      rows: planRows,
      widths: [12, 18, 14, 24, 40, 10],
    });
  }

  if (want('challenges')) {
    selectedSheets.push({
      name: sheetNames.challenges,
      header: [
        t.common.date,
        text('Title', 'Titolo'),
        t.focus.challengeMode,
        t.focus.rankingRule,
        text('Winner / Standings', 'Vincitore / Classifica'),
        t.log.note,
      ],
      rows: challengeRows,
      widths: [12, 24, 16, 18, 40, 30],
    });
  }

  if (want('competitions')) {
    selectedSheets.push({
      name: sheetNames.competitions,
      header: [
        t.common.date,
        text('Meet', 'Gara'),
        t.common.location,
        text('Context', 'Contesto'),
        t.common.apparatus,
        text('Routine / Vault', 'Esercizio / Volteggio'),
        t.comp.d,
        t.comp.e,
        t.comp.ndShort,
        t.comp.finalShort,
        t.comp.falls,
        t.common.placement,
        t.comp.aaTotal,
        t.common.notes,
      ],
      rows: compRows,
      widths: [12, 24, 16, 13, 11, 24, 10, 10, 10, 10, 9, 11, 11, 30],
    });
  }

  if (selectedSheets.length === 0) {
    selectedSheets.push({
      name: sheetNames.summary,
      rows: summaryRows,
      widths: [34, 18, 22],
      autoFilter: false,
      freezeHeader: false,
    });
  }

  return buildWorkbook(selectedSheets);
}

export type { RoutineType };
