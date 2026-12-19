import type { Translations } from '../i18n/translations';
import type { Apparatus, AppState, Language } from '../types';
import {
  buildCoachPdfModel,
  type CoachPdfDayColumn,
  type CoachPdfExportOptions,
  type CoachPdfLinkedPrepPlan,
  type CoachPdfPlanCard,
  type CoachPdfTimetablePage,
  type CoachPdfTimetableTile,
} from './coachPdfModel';
import {
  CLASSIC_LIGHT_PALETTE,
  drawApparatusIcon,
  drawBackArrowIcon,
  drawKoheiFooterLogo,
  drawPrepIcon,
  getClassicTone,
  type ClassicToneColors,
} from './coachPdfVectors';
import { formatTimeMinutes } from './coachSchedule';
import { formatDay, formatMinutes } from './dates';
import {
  A4_LANDSCAPE_HEIGHT,
  A4_LANDSCAPE_WIDTH,
  PdfDocument,
  measureTextWidth,
  truncateText,
  wrapText,
  type PdfFontName,
  type PdfLinkTarget,
  type PdfPage,
  type PdfRgb,
} from './pdfWriter';
import { weekStartOf } from './planning';
import { formatPrepSet } from './prep';
import { fmt } from './search';

const MARGIN_X = 16;
const MARGIN_TOP = 14;
const HEADER_H = 24;
const HEADER_GAP = 6;
const FOOTER_H = 24;
const FOOTER_GAP = 6;
const CONTENT_TOP = MARGIN_TOP + HEADER_H + HEADER_GAP;
const CONTENT_BOTTOM = A4_LANDSCAPE_HEIGHT - FOOTER_H - FOOTER_GAP;
const CONTENT_W = A4_LANDSCAPE_WIDTH - MARGIN_X * 2;
const CONTENT_H = CONTENT_BOTTOM - CONTENT_TOP;

const TIME_COL_W = 36;
const COL_HEADER_H = 22;
const SUB_HEADER_H = 16;
const GRID_TOP_PAD = 8;
const GRID_BOTTOM_PAD = 10;

const PLAN_COL_GAP = 14;
const PLAN_COL_W = (CONTENT_W - PLAN_COL_GAP) / 2;
const SECTION_STRIP_H = 22;
const SECTION_GAP = 6;
const CARD_GAP = 10;
const CARD_PAD_X = 8;
const CARD_PAD_BOTTOM = 8;
const CARD_HEADER_PAD = 7;

interface PendingLink {
  timetablePageIndex: number;
  x: number;
  y: number;
  w: number;
  h: number;
  planCardId: string;
}

interface PillSpec {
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

interface PlacedPill {
  spec: PillSpec;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface HeaderMetrics {
  height: number;
  titleLines: string[];
  customLines: string[];
  backW: number;
  groupText: string;
  groupPillW: number;
}

type CardBodyBlock =
  | { kind: 'pills'; height: number; pills: PlacedPill[] }
  | { kind: 'note'; height: number; index: number; lines: string[] }
  | { kind: 'divider'; height: number }
  | { kind: 'prepHeader'; height: number; titleLines: string[]; pills: PlacedPill[] }
  | {
      kind: 'prepItem';
      height: number;
      index: number;
      nameLines: string[];
      metaLines: string[];
      setRows: PlacedPill[];
      noteLines: string[];
    }
  | { kind: 'prepNotes'; height: number; lines: string[] };

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
const lineH = (size: number, factor = 1.3): number => size * factor;
const baseMid = (y: number, h: number, size: number): number => y + h / 2 + size * 0.33;

function layoutPills(specs: readonly PillSpec[], maxW: number, gapX = 4, gapY = 3): { pills: PlacedPill[]; height: number } {
  if (specs.length === 0) return { pills: [], height: 0 };
  const pills: PlacedPill[] = [];
  let cx = 0;
  let cy = 0;
  let rowH = 0;
  for (const spec of specs) {
    const w = Math.min(maxW, measureTextWidth(spec.text, spec.size ?? 6.8, spec.font ?? 'bold') + (spec.padX ?? 5.5) * 2);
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

function drawPill(page: PdfPage, x: number, y: number, w: number, h: number, spec: PillSpec): void {
  const font = spec.font ?? 'bold';
  const size = spec.size ?? 6.8;
  const padX = spec.padX ?? 5.5;
  page.drawRect(x, y, w, h, { fill: spec.bg, stroke: spec.border, lineWidth: spec.lineWidth ?? 0.65, radius: spec.radius ?? h / 2 });
  page.drawText(spec.text, x + w / 2, baseMid(y, h, size), { font, size, color: spec.ink, align: 'center', maxWidth: Math.max(2, w - padX * 2) });
}

function drawPills(page: PdfPage, ox: number, oy: number, pills: readonly PlacedPill[]): void {
  for (const p of pills) drawPill(page, ox + p.x, oy + p.y, p.w, p.h, p.spec);
}

function fillCanvas(page: PdfPage): void {
  page.drawRect(0, 0, page.width, page.height, { fill: CLASSIC_LIGHT_PALETTE.canvas });
}

function dateLabelFor(mode: 'DAY' | 'WEEK', date: string, weekStart: string, weekEnd: string, lang: Language): string {
  return mode === 'DAY' ? formatDay(date, lang, 'long') : `${formatDay(weekStart, lang, 'short')} – ${formatDay(weekEnd, lang, 'short')}`;
}

function drawTimetableHeader(page: PdfPage, dateText: string | null, groups: ReadonlyArray<{ id: string; name: string; tone: string }>): void {
  const y = MARGIN_TOP;
  let dateMaxW = CONTENT_W;
  if (groups.length > 0) {
    const gap = 4;
    const pillH = 16;
    const pillY = y + (HEADER_H - pillH) / 2;
    const maxArea = dateText ? CONTENT_W * 0.64 : CONTENT_W;
    const widths = groups.map((g) => Math.min(130, measureTextWidth(g.name, 7.5, 'bold') + 14));
    const total = widths.reduce((s, w) => s + w, 0) + gap * Math.max(0, groups.length - 1);
    const scale = total > maxArea ? maxArea / total : 1;
    let right = A4_LANDSCAPE_WIDTH - MARGIN_X;
    for (let i = groups.length - 1; i >= 0; i -= 1) {
      const tone = getClassicTone(groups[i].tone);
      const w = Math.max(24, widths[i] * scale);
      drawPill(page, right - w, pillY, w, pillH, { text: groups[i].name, bg: tone.bg, border: tone.border, ink: tone.ink, size: 7.5, padX: 6, height: pillH, lineWidth: 0.75, radius: 8 });
      right -= w + gap;
    }
    dateMaxW = Math.max(80, right - MARGIN_X - 8);
  }
  if (dateText) {
    page.drawText(dateText, MARGIN_X + 2, baseMid(y, HEADER_H, 11), { font: 'bold', size: 11, color: CLASSIC_LIGHT_PALETTE.ink, maxWidth: dateMaxW });
  }
}

function drawPlanHeader(page: PdfPage, heading: string, dateText: string | null): void {
  const y = MARGIN_TOP;
  const dateW = dateText ? measureTextWidth(dateText, 9, 'regular') + 12 : 0;
  page.drawText(heading, MARGIN_X + 2, baseMid(y, HEADER_H, 10.5), { font: 'bold', size: 10.5, color: CLASSIC_LIGHT_PALETTE.ink, maxWidth: Math.max(80, CONTENT_W - dateW) });
  if (dateText) {
    page.drawText(dateText, A4_LANDSCAPE_WIDTH - MARGIN_X - 2, baseMid(y, HEADER_H, 9), { font: 'regular', size: 9, color: CLASSIC_LIGHT_PALETTE.muted, align: 'right' });
  }
}

function drawFooter(page: PdfPage, pageIndex: number, total: number, t: Translations): void {
  drawKoheiFooterLogo(page, MARGIN_X, page.height - 20, 14);
  page.drawText(fmt(t.coach.pdf.pageOf, { page: pageIndex + 1, total }), A4_LANDSCAPE_WIDTH - MARGIN_X - 2, page.height - 10, { font: 'regular', size: 8, color: CLASSIC_LIGHT_PALETTE.muted, align: 'right' });
}

function drawGlyph(page: PdfPage, kind: 'APPARATUS' | 'PREP', activity: string, prepIcon: CoachPdfTimetableTile['prepIcon'], cx: number, cy: number, size: number, color: PdfRgb): void {
  if (kind === 'APPARATUS') drawApparatusIcon(page, activity as Apparatus, cx, cy, size, color);
  else drawPrepIcon(page, prepIcon, cx, cy, size, color);
}

function drawTileContent(
  page: PdfPage,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: 'APPARATUS' | 'PREP',
  activity: string,
  prepIcon: CoachPdfTimetableTile['prepIcon'],
  tone: ClassicToneColors,
  timeRange: string,
  durationText: string | null,
  badge: { text: string; bg: PdfRgb; border: PdfRgb; ink: PdfRgb } | null,
  showTime: boolean,
): void {
  const padX = Math.min(4, w * 0.1);
  const hasTopMeta = Boolean(badge || (durationText && h >= 30));

  if (h < 30) {
    const cy = y + h / 2;
    const iconSize = clamp(Math.min(h - 6, w * 0.28), 9, 16);
    let left = x + padX;
    let right = x + w - padX;
    if (badge && w >= 66) {
      const bw = Math.min(w * 0.26, measureTextWidth(badge.text, 6, 'bold') + 7);
      drawPill(page, left, cy - 5.5, bw, 11, { ...badge, size: 6, padX: 3, height: 11, lineWidth: 0.5, radius: 4 });
      left += bw + 3;
    }
    if (durationText && w >= 74) {
      const dw = measureTextWidth(durationText, 6.5, 'bold');
      page.drawText(durationText, right, baseMid(y, h, 6.5), { font: 'bold', size: 6.5, color: tone.ink, align: 'right' });
      right -= dw + 4;
    }
    const rowW = Math.max(0, right - left);
    if (showTime && rowW >= iconSize + 24) {
      const maxTW = rowW - iconSize - 3;
      let tSize = clamp(Math.min(h * 0.36, 9), 6.2, 9);
      const rawW = measureTextWidth(timeRange, tSize, 'regular');
      if (rawW > maxTW && rawW > 0) tSize = Math.max(5.5, (tSize * maxTW) / rawW);
      const totalW = iconSize + 3 + Math.min(maxTW, measureTextWidth(timeRange, tSize, 'regular'));
      const sx = left + (rowW - totalW) / 2;
      drawGlyph(page, kind, activity, prepIcon, sx + iconSize / 2, cy, iconSize, tone.ink);
      page.drawText(timeRange, sx + iconSize + 3, baseMid(y, h, tSize), { font: 'regular', size: tSize, color: tone.ink, maxWidth: maxTW });
    } else {
      drawGlyph(page, kind, activity, prepIcon, left + rowW / 2, cy, iconSize, tone.ink);
    }
    return;
  }

  const topY = y + 3;
  let durReserve = 0;
  if (durationText) {
    const durSize = clamp(Math.min(w * 0.12, h * 0.2), 6.5, 9);
    const dw = measureTextWidth(durationText, durSize, 'bold');
    if (w >= dw + padX * 2 + (badge ? 18 : 0)) {
      page.drawText(durationText, x + w - padX, topY + durSize * 0.85, { font: 'bold', size: durSize, color: tone.ink, align: 'right' });
      durReserve = dw + 4;
    }
  }
  if (badge) {
    const bw = Math.min(Math.max(12, w - padX * 2 - durReserve), measureTextWidth(badge.text, 6.2, 'bold') + 7);
    drawPill(page, x + padX, topY, bw, 11.5, { ...badge, size: 6.2, padX: 3.2, height: 11.5, lineWidth: 0.55, radius: 4 });
  }

  const availW = Math.max(8, w - 8);
  const topOff = hasTopMeta ? 16 : 6;
  const availH = Math.max(8, h - (hasTopMeta ? 18 : 10));
  const iconSize = clamp(Math.min(availW * 0.44, availH * 0.46), 11, 34);
  let tSize = clamp(Math.min(availW * 0.145, availH * 0.18), 6.5, 11.5);

  if (showTime && w >= 34 && availH >= iconSize + 10) {
    const rawW = measureTextWidth(timeRange, tSize, 'regular');
    if (rawW > availW && rawW > 0) tSize = Math.max(5.5, (tSize * availW) / rawW);
    const gap = clamp(availH * 0.08, 2.5, 6);
    const duoH = iconSize + gap + tSize;
    const bodyH = Math.max(duoH, h - topOff - 4);
    const sy = y + topOff + (bodyH - duoH) / 2;
    drawGlyph(page, kind, activity, prepIcon, x + w / 2, sy + iconSize / 2, iconSize, tone.ink);
    page.drawText(timeRange, x + w / 2, sy + iconSize + gap + tSize * 0.78, { font: 'regular', size: tSize, color: tone.ink, align: 'center', maxWidth: availW });
  } else {
    const bodyTop = y + (hasTopMeta ? 14 : 3);
    const bodyH = Math.max(iconSize, h - (hasTopMeta ? 16 : 6));
    drawGlyph(page, kind, activity, prepIcon, x + w / 2, bodyTop + bodyH / 2, Math.min(iconSize, Math.max(9, availW - 2), Math.max(9, bodyH - 2)), tone.ink);
  }
}

function renderSplitTile(page: PdfPage, tile: CoachPdfTimetableTile, tx: number, ty: number, tw: number, th: number, pageIdx: number, t: Translations, links: PendingLink[]): void {
  const subGap = 2.5;
  const laneW = (tw - subGap * (tile.lanes.length - 1)) / tile.lanes.length;
  const timeRange = `${tile.startTime}–${tile.endTime}`;
  const durText = formatMinutes(tile.minutes, t.common.min);
  const groupTone = getClassicTone(tile.groupTone);
  const narrow = laneW < 38;
  const sharedFooterH = narrow && th >= 28 ? 11 : 0;
  const laneH = Math.max(12, th - sharedFooterH);

  tile.lanes.forEach((lane, idx) => {
    const lx = tx + idx * (laneW + subGap);
    const radius = laneW < 48 ? 6 : 8;
    if (lane.isEmpty) {
      page.drawRect(lx, ty, laneW, laneH, { fill: CLASSIC_LIGHT_PALETTE.card, stroke: CLASSIC_LIGHT_PALETTE.border, lineWidth: 0.6, dash: [2.5, 2], radius });
      if (lane.shortLabel) page.drawText(lane.shortLabel, lx + laneW / 2, baseMid(ty, laneH, 6.8), { font: 'bold', size: 6.8, color: CLASSIC_LIGHT_PALETTE.muted, align: 'center', maxWidth: Math.max(4, laneW - 4) });
      return;
    }
    const tone = getClassicTone(lane.tone);
    page.drawRect(lx, ty, laneW, laneH, { fill: tone.bg, stroke: tone.border, lineWidth: 0.75, radius });
    const badgeText = tile.showGroupTag && lane.shortLabel
      ? `${truncateText(tile.groupName, 22, 6, 'bold')}·${lane.shortLabel}`
      : lane.shortLabel ?? (tile.showGroupTag ? tile.groupName : '');
    const badge = badgeText
      ? { text: badgeText, bg: tile.showGroupTag ? groupTone.soft : CLASSIC_LIGHT_PALETTE.card, border: tile.showGroupTag ? groupTone.border : tone.border, ink: tile.showGroupTag ? groupTone.ink : tone.ink }
      : null;
    const showDur = !narrow && (idx === tile.lanes.length - 1 || laneW >= 72);
    drawTileContent(page, lx, ty, laneW, laneH, lane.kind, lane.activity, lane.prepIcon, tone, timeRange, showDur ? durText : null, badge, !narrow);
    if (lane.planCardId !== undefined) links.push({ timetablePageIndex: pageIdx, x: lx, y: ty, w: laneW, h: laneH, planCardId: lane.planCardId });
  });

  if (sharedFooterH > 0) {
    const label = tile.showGroupTag ? `${tile.startTime} · ${tile.groupName}` : timeRange;
    page.drawText(label, tx + tw / 2, baseMid(ty + laneH, sharedFooterH, 6.2), { font: 'regular', size: 6.2, color: CLASSIC_LIGHT_PALETTE.muted, align: 'center', maxWidth: tw - 2 });
  }
}

function drawColumnHeaders(page: PdfPage, col: CoachPdfDayColumn, colX: number, colW: number, headerY: number, hasSub: boolean): void {
  page.drawText(col.headerLabel, colX + colW / 2, baseMid(headerY, COL_HEADER_H, 9.2), {
    font: 'bold',
    size: 9.2,
    color: col.isRest ? CLASSIC_LIGHT_PALETTE.muted : CLASSIC_LIGHT_PALETTE.ink,
    align: 'center',
    maxWidth: Math.max(8, colW - 8),
  });
  if (!hasSub || col.subHeaders.length === 0) return;
  const subY = headerY + COL_HEADER_H;
  const subW = colW / col.subHeaders.length;
  col.subHeaders.forEach((sh, idx) => {
    const sx = colX + idx * subW;
    if (sh.tone) {
      const tone = getClassicTone(sh.tone);
      const pw = Math.max(12, subW - 6);
      drawPill(page, sx + (subW - pw) / 2, subY + (SUB_HEADER_H - 12) / 2, pw, 12, { text: sh.label, bg: tone.soft, border: tone.border, ink: tone.ink, size: 6.5, padX: 3.5, height: 12, lineWidth: 0.5, radius: 6 });
    } else {
      page.drawText(sh.label, sx + subW / 2, baseMid(subY, SUB_HEADER_H, 6.8), { font: 'bold', size: 6.8, color: CLASSIC_LIGHT_PALETTE.muted, align: 'center', maxWidth: Math.max(4, subW - 4) });
    }
  });
}

function renderTimetablePage(doc: PdfDocument, model: CoachPdfTimetablePage, dateText: string | null, t: Translations, links: PendingLink[]): void {
  const page = doc.addPage(A4_LANDSCAPE_WIDTH, A4_LANDSCAPE_HEIGHT);
  fillCanvas(page);
  drawTimetableHeader(page, dateText, model.groups);
  page.drawRect(MARGIN_X, CONTENT_TOP, CONTENT_W, CONTENT_H, { fill: CLASSIC_LIGHT_PALETTE.card, stroke: CLASSIC_LIGHT_PALETTE.border, lineWidth: 0.75, radius: 12 });

  const hasSub = model.columns.some((c) => c.subHeaders.length > 0);
  const headerTotalH = COL_HEADER_H + (hasSub ? SUB_HEADER_H : 0);
  const gridLeft = MARGIN_X + TIME_COL_W;
  const colW = (CONTENT_W - TIME_COL_W) / Math.max(1, model.columns.length);
  const gridTop = CONTENT_TOP + headerTotalH + GRID_TOP_PAD;
  const availGridH = Math.max(40, CONTENT_TOP + CONTENT_H - GRID_BOTTOM_PAD - gridTop);

  page.drawText(t.coach.schedule.timeCol.toUpperCase(), MARGIN_X + TIME_COL_W / 2, baseMid(CONTENT_TOP, headerTotalH, 7.5), { font: 'bold', size: 7.5, color: CLASSIC_LIGHT_PALETTE.muted, align: 'center', maxWidth: TIME_COL_W - 4 });

  model.columns.forEach((col, i) => {
    if (!col.isRest) return;
    page.drawRect(gridLeft + i * colW + 1.5, CONTENT_TOP + headerTotalH + 2, Math.max(2, colW - 3), CONTENT_H - headerTotalH - 4, { fill: CLASSIC_LIGHT_PALETTE.inset, radius: 4 });
  });
  page.drawLine(MARGIN_X, CONTENT_TOP + headerTotalH, MARGIN_X + CONTENT_W, CONTENT_TOP + headerTotalH, CLASSIC_LIGHT_PALETTE.border, 0.75);
  page.drawLine(gridLeft, CONTENT_TOP, gridLeft, CONTENT_TOP + CONTENT_H, CLASSIC_LIGHT_PALETTE.border, 0.75);

  const spanMin = Math.max(30, model.maxMin - model.minMin);
  let ptPerMin = clamp(availGridH / spanMin, 0.75, 2.5);
  if (spanMin * ptPerMin > availGridH) ptPerMin = availGridH / spanMin;

  const tickStep = spanMin > 420 ? 60 : 30;
  for (let m = model.minMin; m <= model.maxMin; m += tickStep) {
    const ty = gridTop + (m - model.minMin) * ptPerMin;
    page.drawLine(gridLeft, ty, MARGIN_X + CONTENT_W - 6, ty, CLASSIC_LIGHT_PALETTE.border, 0.5);
    page.drawText(formatTimeMinutes(m), gridLeft - 5, ty + 2.4, { font: 'regular', size: 6.8, color: CLASSIC_LIGHT_PALETTE.muted, align: 'right' });
  }

  model.columns.forEach((col, i) => {
    const colX = gridLeft + i * colW;
    if (i > 0) page.drawLine(colX, CONTENT_TOP, colX, CONTENT_TOP + CONTENT_H, CLASSIC_LIGHT_PALETTE.border, 0.65);
    drawColumnHeaders(page, col, colX, colW, CONTENT_TOP, hasSub);
    if (col.isRest) return;

    const innerW = Math.max(10, colW - 8);
    for (const tile of col.tiles) {
      const laneGap = tile.laneCount > 1 ? 3 : 0;
      const tw = Math.max(10, (innerW - laneGap * (tile.laneCount - 1)) / tile.laneCount);
      const tx = colX + 4 + tile.laneIndex * (tw + laneGap);
      const ty = gridTop + (tile.startMin - model.minMin) * ptPerMin + 1;
      const th = Math.max(14, (tile.endMin - tile.startMin) * ptPerMin - 2);
      if (tile.isSplit && tile.lanes.length > 0) {
        renderSplitTile(page, tile, tx, ty, tw, th, page.index, t, links);
        continue;
      }
      const tone = getClassicTone(tile.tone);
      const gt = getClassicTone(tile.groupTone);
      page.drawRect(tx, ty, tw, th, { fill: tone.bg, stroke: tone.border, lineWidth: 0.75, radius: tw < 48 ? 6 : 8 });
      const badge = tile.showGroupTag ? { text: tile.groupName, bg: gt.soft, border: gt.border, ink: gt.ink } : null;
      drawTileContent(page, tx, ty, tw, th, tile.kind, tile.activity, tile.prepIcon, tone, `${tile.startTime}–${tile.endTime}`, formatMinutes(tile.minutes, t.common.min), badge, true);
      if (tile.planCardId !== undefined) links.push({ timetablePageIndex: page.index, x: tx, y: ty, w: tw, h: th, planCardId: tile.planCardId });
    }
  });
}

function insetPill(text: string, ink: PdfRgb = CLASSIC_LIGHT_PALETTE.ink, bg: PdfRgb = CLASSIC_LIGHT_PALETTE.inset): PillSpec {
  return { text, bg, border: CLASSIC_LIGHT_PALETTE.border, ink, size: 6.5, height: 12.5, padX: 5 };
}

function buildPrepConfigSpecs(plan: CoachPdfLinkedPrepPlan, t: Translations): PillSpec[] {
  const pills: PillSpec[] = [insetPill(t.prep.modes[plan.mode], CLASSIC_LIGHT_PALETTE.ink, CLASSIC_LIGHT_PALETTE.card)];
  if (plan.durationMinutes > 0) pills.push(insetPill(formatMinutes(plan.durationMinutes, t.common.min), CLASSIC_LIGHT_PALETTE.muted));
  if (plan.tabata) {
    pills.push(insetPill(`${plan.tabata.workSeconds}s / ${plan.tabata.restSeconds}s`));
    pills.push(insetPill(`${t.prep.rounds}: ${plan.tabata.rounds}`));
    if (plan.tabata.restBetweenRoundsSeconds && plan.tabata.restBetweenRoundsSeconds > 0) {
      pills.push(insetPill(`${t.prep.restBetweenRounds}: ${plan.tabata.restBetweenRoundsSeconds}s`, CLASSIC_LIGHT_PALETTE.muted));
    }
  } else if (plan.circuit) {
    pills.push(insetPill(`${t.prep.rounds}: ${plan.circuit.rounds}`));
    if (plan.circuit.restBetweenRoundsSeconds && plan.circuit.restBetweenRoundsSeconds > 0) {
      pills.push(insetPill(`${t.prep.restBetweenRounds}: ${plan.circuit.restBetweenRoundsSeconds}s`, CLASSIC_LIGHT_PALETTE.muted));
    }
  }
  return pills;
}

function buildCardBodyBlocks(card: CoachPdfPlanCard, innerW: number, t: Translations): CardBodyBlock[] {
  const blocks: CardBodyBlock[] = [];
  const metaSpecs: PillSpec[] = [];
  if (card.placeName) {
    const pt = getClassicTone(card.placeTone ?? 'NEUTRAL');
    metaSpecs.push({ text: `${t.common.location}: ${card.placeName}`, bg: pt.soft, border: pt.border, ink: pt.ink, size: 6.8, height: 13.5, padX: 5.5 });
  }
  for (const coach of card.coaches) {
    const ct = getClassicTone(coach.tone);
    metaSpecs.push({ text: coach.name, bg: ct.soft, border: ct.border, ink: ct.ink, size: 6.8, height: 13.5, padX: 5.5 });
  }
  if (metaSpecs.length > 0) {
    const laid = layoutPills(metaSpecs, innerW, 4, 3);
    blocks.push({ kind: 'pills', height: laid.height + 5, pills: laid.pills });
  }

  card.noteLines.forEach((line, idx) => {
    const wrapped = wrapText(line, Math.max(40, innerW - 28), 7.8, 'regular');
    const rowText = wrapped.length > 0 ? wrapped : [line];
    blocks.push({ kind: 'note', height: Math.max(17, rowText.length * lineH(7.8, 1.28) + 8) + 3.5, index: idx + 1, lines: rowText });
  });

  if (!card.prepPlan) return blocks;
  const plan = card.prepPlan;
  if (blocks.length > 0) blocks.push({ kind: 'divider', height: 9 });

  const titleLines = wrapText(plan.name, innerW, 8.8, 'bold');
  const cfg = layoutPills(buildPrepConfigSpecs(plan, t), innerW, 3.5, 3);
  blocks.push({ kind: 'prepHeader', height: titleLines.length * lineH(8.8, 1.25) + 3 + cfg.height + 5, titleLines, pills: cfg.pills });

  plan.items.forEach((item, idx) => {
    const textW = Math.max(40, innerW - 16);
    const nameLines = wrapText(item.name, textW, 7.8, 'bold');
    const metaParts: string[] = [];
    if (item.reps && item.reps > 0) metaParts.push(`${item.reps} ${t.prep.repsShort}`);
    if (item.durationSeconds && item.durationSeconds > 0) metaParts.push(`${item.durationSeconds}${t.prep.secShort}`);
    if (item.restSeconds && item.restSeconds > 0) metaParts.push(`${t.prep.rest}: ${item.restSeconds}${t.prep.secShort}`);
    if (item.restAfterExerciseSeconds && item.restAfterExerciseSeconds > 0) metaParts.push(`${t.prep.restAfterExercise}: ${item.restAfterExerciseSeconds}${t.prep.secShort}`);
    const metaLines = metaParts.length > 0 ? wrapText(metaParts.join(' · '), textW, 6.8, 'regular') : [];
    const sets = layoutPills(
      (item.sets ?? []).map((set, sIdx) => ({ text: `${sIdx + 1}. ${formatPrepSet(set)}`, bg: CLASSIC_LIGHT_PALETTE.inset, border: CLASSIC_LIGHT_PALETTE.border, ink: CLASSIC_LIGHT_PALETTE.ink, font: 'regular', size: 6.4, height: 11.5, padX: 4, lineWidth: 0.5, radius: 4 })),
      textW, 3, 2.5,
    );
    const noteLines = item.notes?.trim() ? wrapText(item.notes.trim(), textW, 7, 'regular') : [];
    let h = nameLines.length * lineH(7.8, 1.25) + 4.5;
    if (metaLines.length > 0) h += 1.5 + metaLines.length * lineH(6.8, 1.25);
    if (sets.pills.length > 0) h += 2.5 + sets.height;
    if (noteLines.length > 0) h += 2 + noteLines.length * lineH(7, 1.25);
    blocks.push({ kind: 'prepItem', height: h, index: idx + 1, nameLines, metaLines, setRows: sets.pills, noteLines });
  });

  if (plan.notes?.trim()) {
    const lines = wrapText(plan.notes.trim(), innerW - 12, 7.2, 'regular');
    if (lines.length > 0) blocks.push({ kind: 'prepNotes', height: lines.length * lineH(7.2, 1.28) + 13, lines });
  }
  return blocks;
}

function measureCardHeader(card: CoachPdfPlanCard, cardW: number, t: Translations): HeaderMetrics {
  const innerW = cardW - CARD_PAD_X * 2;
  const backW = measureTextWidth(t.coach.pdf.backToTimetable, 7.2, 'bold') + 22;
  const midW = Math.max(60, innerW - 28 - backW - 14);
  const titleLines = wrapText(card.activityTitle, midW, 9.6, 'bold');
  const customLines = card.customLabel ? wrapText(card.customLabel, midW, 7.4, 'regular') : [];
  const textH = titleLines.length * lineH(9.6, 1.2) + (customLines.length > 0 ? 1 + customLines.length * lineH(7.4, 1.2) : 0) + 2 + lineH(7.3, 1.2);
  const groupText = card.subgroupLabel ? `${card.groupName} · ${card.subgroupLabel}` : card.groupName;
  const groupPillW = Math.min(innerW, measureTextWidth(groupText, 7.2, 'bold') + 14);
  return { height: CARD_HEADER_PAD * 2 + Math.max(28, textH) + 19.5, titleLines, customLines, backW, groupText, groupPillW };
}

function drawCardHeader(page: PdfPage, card: CoachPdfPlanCard, x: number, y: number, cardW: number, m: HeaderMetrics, t: Translations, isCont: boolean): void {
  const tone = getClassicTone(card.tone);
  const gt = getClassicTone(card.groupTone);
  const hx = x + 2;
  const hy = y + 2;
  const hw = cardW - 4;
  const hh = m.height - 2;
  page.drawRect(hx, hy, hw, hh, { fill: tone.bg, radius: 8 });

  const iconX = hx + CARD_PAD_X - 2;
  const topY = hy + CARD_HEADER_PAD - 1;
  page.drawRect(iconX, topY, 28, 28, { fill: CLASSIC_LIGHT_PALETTE.card, stroke: tone.border, lineWidth: 0.65, radius: 7 });
  drawGlyph(page, card.kind, card.activity, card.prepIcon, iconX + 14, topY + 14, 17, tone.ink);

  const backX = hx + hw - (CARD_PAD_X - 2) - m.backW;
  page.drawRect(backX, topY, m.backW, 17.5, { fill: CLASSIC_LIGHT_PALETTE.card, stroke: tone.border, lineWidth: 0.7, radius: 8.5 });
  drawBackArrowIcon(page, backX + 9, topY + 8.75, 9.5, tone.ink);
  page.drawText(t.coach.pdf.backToTimetable, backX + 16.5, baseMid(topY, 17.5, 7.2), { font: 'bold', size: 7.2, color: tone.ink });
  page.addInternalLink(backX, topY, m.backW, 17.5, { pageIndex: card.timetablePageIndex, yTop: 0 });

  const midX = iconX + 35;
  let cy = topY + 8;
  m.titleLines.forEach((line, i) => {
    page.drawText(isCont && i === m.titleLines.length - 1 ? `${line} (…)` : line, midX, cy, { font: 'bold', size: 9.6, color: tone.ink });
    cy += lineH(9.6, 1.2);
  });
  for (const line of m.customLines) {
    page.drawText(line, midX, cy - 0.5, { font: 'regular', size: 7.4, color: CLASSIC_LIGHT_PALETTE.muted });
    cy += lineH(7.4, 1.2);
  }
  page.drawText(`${card.startTime}–${card.endTime} · ${formatMinutes(card.minutes, t.common.min)}`, midX, cy + 0.5, { font: 'regular', size: 7.3, color: tone.ink });

  const sameBg = tone.bg[0] === gt.bg[0] && tone.bg[1] === gt.bg[1] && tone.bg[2] === gt.bg[2];
  drawPill(page, iconX, hy + hh - CARD_HEADER_PAD - 13.5, m.groupPillW, 14.5, {
    text: m.groupText, bg: sameBg ? gt.soft : gt.bg, border: gt.border, ink: gt.ink, size: 7.2, padX: 6.5, height: 14.5, lineWidth: 0.9, radius: 7,
  });
}

function drawBodyBlock(page: PdfPage, block: CardBodyBlock, x: number, y: number, innerW: number, cardTone: ClassicToneColors): void {
  if (block.kind === 'pills') { drawPills(page, x, y, block.pills); return; }
  if (block.kind === 'divider') { page.drawLine(x, y + 3.5, x + innerW, y + 3.5, CLASSIC_LIGHT_PALETTE.border, 0.7); return; }
  if (block.kind === 'note') {
    page.drawRect(x, y, innerW, block.height - 3.5, { fill: CLASSIC_LIGHT_PALETTE.inset, radius: 5 });
    page.drawRect(x + 5, y + 4.5, 13, 11, { fill: cardTone.bg, stroke: cardTone.border, lineWidth: 0.5, radius: 4 });
    page.drawText(String(block.index), x + 11.5, baseMid(y + 4.5, 11, 6.5), { font: 'bold', size: 6.5, color: cardTone.ink, align: 'center' });
    block.lines.forEach((line, i) => page.drawText(line, x + 22, y + 11.2 + i * lineH(7.8, 1.28), { font: 'regular', size: 7.8, color: CLASSIC_LIGHT_PALETTE.ink }));
    return;
  }
  if (block.kind === 'prepHeader') {
    let cy = y + 7.5;
    for (const line of block.titleLines) {
      page.drawText(line, x, cy, { font: 'bold', size: 8.8, color: cardTone.ink });
      cy += lineH(8.8, 1.25);
    }
    drawPills(page, x, cy - 4.5, block.pills);
    return;
  }
  if (block.kind === 'prepItem') {
    page.drawText(`${block.index}.`, x, y + 7, { font: 'bold', size: 7.6, color: CLASSIC_LIGHT_PALETTE.muted });
    const tx = x + 16;
    let cy = y + 7;
    for (const line of block.nameLines) { page.drawText(line, tx, cy, { font: 'bold', size: 7.8, color: CLASSIC_LIGHT_PALETTE.ink }); cy += lineH(7.8, 1.25); }
    if (block.metaLines.length > 0) {
      cy -= 0.5;
      for (const line of block.metaLines) { page.drawText(line, tx, cy, { font: 'regular', size: 6.8, color: CLASSIC_LIGHT_PALETTE.muted }); cy += lineH(6.8, 1.25); }
    }
    if (block.setRows.length > 0) {
      const chipY = cy - 3;
      drawPills(page, tx, chipY, block.setRows);
      cy = chipY + block.setRows.reduce((m, p) => Math.max(m, p.y + p.h), 0) + 8;
    }
    for (const line of block.noteLines) { page.drawText(line, tx, cy - 0.5, { font: 'regular', size: 7, color: CLASSIC_LIGHT_PALETTE.muted }); cy += lineH(7, 1.25); }
    return;
  }
  page.drawRect(x, y, innerW, block.height - 3, { fill: CLASSIC_LIGHT_PALETTE.inset, radius: 5 });
  block.lines.forEach((line, i) => page.drawText(line, x + 6, y + 10.5 + i * lineH(7.2, 1.28), { font: 'regular', size: 7.2, color: CLASSIC_LIGHT_PALETTE.muted }));
}

function drawCard(page: PdfPage, card: CoachPdfPlanCard, x: number, y: number, w: number, header: HeaderMetrics, blocks: readonly CardBodyBlock[], t: Translations, isCont: boolean): void {
  const bodyH = blocks.reduce((s, b) => s + b.height, 0);
  const totalH = header.height + (blocks.length > 0 ? 6 + bodyH + CARD_PAD_BOTTOM : 4);
  page.drawRect(x, y, w, totalH, { fill: CLASSIC_LIGHT_PALETTE.card, stroke: CLASSIC_LIGHT_PALETTE.border, lineWidth: 0.75, radius: 10 });
  drawCardHeader(page, card, x, y, w, header, t, isCont);
  let cy = y + header.height + 6;
  const tone = getClassicTone(card.tone);
  for (const blk of blocks) { drawBodyBlock(page, blk, x + CARD_PAD_X, cy, w - CARD_PAD_X * 2, tone); cy += blk.height; }
}

function drawSectionStrip(page: PdfPage, x: number, y: number, w: number, card: CoachPdfPlanCard, isWeekly: boolean, hideDate: boolean, lang: Language, t: Translations): void {
  const gt = getClassicTone(card.groupTone);
  page.drawRect(x, y, w, SECTION_STRIP_H, { fill: gt.bg, stroke: gt.border, lineWidth: 0.55, radius: 6 });
  page.drawRect(x + 2, y + 3, 4, SECTION_STRIP_H - 6, { fill: gt.border, radius: 2 });
  const dateLabel = isWeekly ? (hideDate ? t.plan.weekdays[card.weekday] : formatDay(card.date, lang, 'long')) : null;
  const dateReserve = dateLabel ? measureTextWidth(dateLabel, 7.8, 'regular') + 14 : 0;
  page.drawText(card.groupName, x + 11, baseMid(y, SECTION_STRIP_H, 9.2), { font: 'bold', size: 9.2, color: gt.ink, maxWidth: Math.max(40, w - 18 - dateReserve) });
  if (dateLabel) page.drawText(dateLabel, x + w - 8, baseMid(y, SECTION_STRIP_H, 7.8), { font: 'regular', size: 7.8, color: gt.ink, align: 'right' });
}

function renderPlanPages(doc: PdfDocument, cards: readonly CoachPdfPlanCard[], mode: 'DAY' | 'WEEK', dateText: string | null, hideDate: boolean, lang: Language, t: Translations, destMap: Map<string, PdfLinkTarget>): void {
  if (cards.length === 0) return;
  const colXOf = (idx: number): number => MARGIN_X + idx * (PLAN_COL_W + PLAN_COL_GAP);
  let curPage: PdfPage | null = null;
  let colIdx = 0;
  let cy = CONTENT_TOP;
  let lastSection = '';

  const newPage = (): PdfPage => {
    const p = doc.addPage(A4_LANDSCAPE_WIDTH, A4_LANDSCAPE_HEIGHT);
    fillCanvas(p);
    drawPlanHeader(p, t.coach.pdf.planPageHeading, dateText);
    curPage = p;
    colIdx = 0;
    cy = CONTENT_TOP;
    return p;
  };
  const nextCol = (): void => {
    if (!curPage || colIdx >= 1) newPage();
    else { colIdx = 1; cy = CONTENT_TOP; }
  };

  newPage();
  for (const card of cards) {
    const header = measureCardHeader(card, PLAN_COL_W, t);
    const blocks = buildCardBodyBlocks(card, PLAN_COL_W - CARD_PAD_X * 2, t);
    const totalH = header.height + (blocks.length > 0 ? 6 + blocks.reduce((s, b) => s + b.height, 0) + CARD_PAD_BOTTOM : 4);
    const sectionKey = `${card.date}:${card.groupId}`;
    const needsSection = sectionKey !== lastSection;
    const lead = needsSection ? SECTION_STRIP_H + SECTION_GAP : 0;

    let rem = CONTENT_BOTTOM - cy;
    if (lead + totalH > rem && cy > CONTENT_TOP) {
      if (lead + totalH <= CONTENT_H || (needsSection && lead + header.height + 36 > rem)) nextCol();
      rem = CONTENT_BOTTOM - cy;
    }

    const page = curPage ?? newPage();
    if (needsSection) {
      drawSectionStrip(page, colXOf(colIdx), cy, PLAN_COL_W, card, mode === 'WEEK', hideDate, lang, t);
      cy += SECTION_STRIP_H + SECTION_GAP;
      lastSection = sectionKey;
      rem = CONTENT_BOTTOM - cy;
    }
    destMap.set(card.id, { pageIndex: page.index, yTop: cy });

    if (totalH <= rem || blocks.length === 0) {
      drawCard(page, card, colXOf(colIdx), cy, PLAN_COL_W, header, blocks, t, false);
      cy += totalH + CARD_GAP;
      continue;
    }

    let bIdx = 0;
    let isCont = false;
    while (bIdx < blocks.length) {
      if (cy > CONTENT_TOP && CONTENT_BOTTOM - cy < header.height + 32) nextCol();
      const chunkPage = curPage ?? newPage();
      const maxBodyH = Math.max(24, CONTENT_BOTTOM - cy - header.height - 6 - CARD_PAD_BOTTOM);
      const chunk: CardBodyBlock[] = [];
      let used = 0;
      while (bIdx < blocks.length && (chunk.length === 0 || used + blocks[bIdx].height <= maxBodyH)) {
        chunk.push(blocks[bIdx]);
        used += blocks[bIdx].height;
        bIdx += 1;
      }
      if (!isCont) destMap.set(card.id, { pageIndex: chunkPage.index, yTop: cy });
      drawCard(chunkPage, card, colXOf(colIdx), cy, PLAN_COL_W, header, chunk, t, isCont);
      cy += header.height + 6 + used + CARD_PAD_BOTTOM + CARD_GAP;
      isCont = true;
      if (bIdx < blocks.length) nextCol();
    }
  }
}

export function coachSchedulePdfFilename(options: Pick<CoachPdfExportOptions, 'mode' | 'date' | 'hideDate'>, mondayFirst: boolean): string {
  if (options.mode === 'DAY') return `kohei_schedule_${options.hideDate ? 'generic' : options.date}.pdf`;
  return `kohei_schedule_week_${options.hideDate ? 'generic' : weekStartOf(options.date, mondayFirst)}.pdf`;
}

export function buildCoachSchedulePdf(state: AppState, lang: Language, t: Translations, options: CoachPdfExportOptions): Blob {
  const model = buildCoachPdfModel(state, lang, t, options);
  const doc = new PdfDocument();
  const pendingLinks: PendingLink[] = [];
  const destMap = new Map<string, PdfLinkTarget>();
  const dateText = options.hideDate ? null : dateLabelFor(model.mode, model.date, model.weekStart, model.weekEnd, lang);

  if (model.timetablePages.length === 0) {
    const page = doc.addPage(A4_LANDSCAPE_WIDTH, A4_LANDSCAPE_HEIGHT);
    fillCanvas(page);
    drawTimetableHeader(page, dateText, []);
    page.drawRect(MARGIN_X, CONTENT_TOP, CONTENT_W, CONTENT_H, { fill: CLASSIC_LIGHT_PALETTE.card, stroke: CLASSIC_LIGHT_PALETTE.border, lineWidth: 0.75, radius: 12 });
    page.drawText(t.coach.pdf.summaryNoRotations, A4_LANDSCAPE_WIDTH / 2, baseMid(CONTENT_TOP, CONTENT_H, 10), { font: 'regular', size: 10, color: CLASSIC_LIGHT_PALETTE.muted, align: 'center', maxWidth: CONTENT_W - 40 });
  } else {
    for (const pm of model.timetablePages) renderTimetablePage(doc, pm, dateText, t, pendingLinks);
  }

  renderPlanPages(doc, model.planCards, model.mode, dateText, options.hideDate, lang, t, destMap);

  for (const link of pendingLinks) {
    const dest = destMap.get(link.planCardId);
    if (dest) doc.getPage(link.timetablePageIndex).addInternalLink(link.x, link.y, link.w, link.h, dest);
  }

  const total = doc.getPageCount();
  for (let i = 0; i < total; i += 1) drawFooter(doc.getPage(i), i, total, t);
  return doc.toBlob();
}
