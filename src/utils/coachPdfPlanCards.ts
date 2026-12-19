import type { Translations } from '../i18n/translations';
import type { Language } from '../types';
import {
  baseMid,
  CONTENT_BOTTOM,
  CONTENT_H,
  CONTENT_TOP,
  CONTENT_W,
  drawGlyph,
  drawPill,
  drawPills,
  drawPlanHeader,
  fillCanvas,
  layoutPills,
  lineH,
  MARGIN_X,
  type PillSpec,
  type PlacedPill,
} from './coachPdfLayout';
import type { CoachPdfLinkedPrepPlan, CoachPdfPlanCard } from './coachPdfModel';
import {
  CLASSIC_LIGHT_PALETTE,
  drawBackArrowIcon,
  getClassicTone,
  type ClassicToneColors,
} from './coachPdfVectors';
import { formatDay, formatMinutes } from './dates';
import {
  A4_LANDSCAPE_HEIGHT,
  A4_LANDSCAPE_WIDTH,
  measureTextWidth,
  wrapText,
  type PdfDocument,
  type PdfLinkTarget,
  type PdfPage,
  type PdfRgb,
} from './pdfWriter';
import { formatPrepSet } from './prep';
import { fmt } from './search';

const PLAN_COL_GAP = 12;
const PLAN_COL_W = (CONTENT_W - PLAN_COL_GAP) / 2;
const SECTION_STRIP_H = 21;
const SECTION_GAP = 6;
const SECTION_BREAK_GAP = 12;
const ROW_GAP = 8;
const CARD_PAD_X = 8;
const CARD_PAD_BOTTOM = 7;
const CARD_HEADER_PAD = 6;

interface HeaderMetrics {
  height: number;
  titleLines: string[];
  customLines: string[];
  backW: number;
  metaText: string;
  showSubgroupPill: boolean;
  groupText: string;
  groupPillW: number;
}

type CardBodyBlock =
  | { kind: 'pills'; height: number; pills: PlacedPill[] }
  | { kind: 'note'; height: number; index: number; lines: string[] }
  | { kind: 'divider'; height: number }
  | {
      kind: 'prepHeader';
      height: number;
      inline: boolean;
      titleText: string;
      titleLines: string[];
      pillsX: number;
      pills: PlacedPill[];
    }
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

interface MeasuredCard {
  card: CoachPdfPlanCard;
  header: HeaderMetrics;
  blocks: CardBodyBlock[];
  totalH: number;
}

function insetPill(
  text: string,
  ink: PdfRgb = CLASSIC_LIGHT_PALETTE.ink,
  bg: PdfRgb = CLASSIC_LIGHT_PALETTE.inset,
): PillSpec {
  return {
    text,
    bg,
    border: CLASSIC_LIGHT_PALETTE.border,
    ink,
    size: 6.5,
    height: 12.5,
    padX: 5,
  };
}

function buildPrepConfigSpecs(
  plan: CoachPdfLinkedPrepPlan,
  t: Translations,
): PillSpec[] {
  const pills: PillSpec[] = [
    insetPill(
      t.prep.modes[plan.mode],
      CLASSIC_LIGHT_PALETTE.ink,
      CLASSIC_LIGHT_PALETTE.card,
    ),
  ];
  if (plan.durationMinutes > 0) {
    pills.push(
      insetPill(
        formatMinutes(plan.durationMinutes, t.common.min),
        CLASSIC_LIGHT_PALETTE.muted,
      ),
    );
  }
  if (plan.tabata) {
    pills.push(insetPill(`${plan.tabata.workSeconds}s / ${plan.tabata.restSeconds}s`));
    pills.push(insetPill(`${t.prep.rounds}: ${plan.tabata.rounds}`));
    if (plan.tabata.restBetweenRoundsSeconds && plan.tabata.restBetweenRoundsSeconds > 0) {
      pills.push(
        insetPill(
          `${t.prep.restBetweenRounds}: ${plan.tabata.restBetweenRoundsSeconds}s`,
          CLASSIC_LIGHT_PALETTE.muted,
        ),
      );
    }
  } else if (plan.circuit) {
    pills.push(insetPill(`${t.prep.rounds}: ${plan.circuit.rounds}`));
    if (plan.circuit.restBetweenRoundsSeconds && plan.circuit.restBetweenRoundsSeconds > 0) {
      pills.push(
        insetPill(
          `${t.prep.restBetweenRounds}: ${plan.circuit.restBetweenRoundsSeconds}s`,
          CLASSIC_LIGHT_PALETTE.muted,
        ),
      );
    }
  }
  return pills;
}

function buildCardBodyBlocks(
  card: CoachPdfPlanCard,
  innerW: number,
  t: Translations,
): CardBodyBlock[] {
  const blocks: CardBodyBlock[] = [];
  const metaSpecs: PillSpec[] = [];
  if (card.placeName) {
    const pt = getClassicTone(card.placeTone ?? 'NEUTRAL');
    metaSpecs.push({
      text: `${t.common.location}: ${card.placeName}`,
      bg: pt.soft,
      border: pt.border,
      ink: pt.ink,
      size: 6.7,
      height: 13,
      padX: 5.5,
    });
  }
  for (const coach of card.coaches) {
    const ct = getClassicTone(coach.tone);
    metaSpecs.push({
      text: coach.name,
      bg: ct.soft,
      border: ct.border,
      ink: ct.ink,
      size: 6.7,
      height: 13,
      padX: 5.5,
    });
  }
  if (metaSpecs.length > 0) {
    const laid = layoutPills(metaSpecs, innerW, 4, 3);
    blocks.push({ kind: 'pills', height: laid.height + 4.5, pills: laid.pills });
  }

  card.noteLines.forEach((line, idx) => {
    const wrapped = wrapText(line, Math.max(40, innerW - 28), 7.6, 'regular');
    const rowText = wrapped.length > 0 ? wrapped : [line];
    blocks.push({
      kind: 'note',
      height: Math.max(17, rowText.length * lineH(7.6, 1.26) + 7) + 3,
      index: idx + 1,
      lines: rowText,
    });
  });

  if (!card.prepPlan) return blocks;
  const plan = card.prepPlan;
  if (blocks.length > 0) blocks.push({ kind: 'divider', height: 8 });

  const cfgSpecs = buildPrepConfigSpecs(plan, t);
  const inlineTitleW = measureTextWidth(plan.name, 8.6, 'bold');
  const inlinePills = layoutPills(cfgSpecs, Math.max(40, innerW - inlineTitleW - 10), 3.5, 3);
  const pillsTotalW = inlinePills.pills.reduce((m, p) => Math.max(m, p.x + p.w), 0);
  const canInline =
    innerW >= 460 &&
    !plan.name.includes('\n') &&
    inlineTitleW + 10 + pillsTotalW <= innerW &&
    inlinePills.pills.every((p) => p.y === 0);

  if (canInline) {
    blocks.push({
      kind: 'prepHeader',
      height: Math.max(13, 12.5) + 4.5,
      inline: true,
      titleText: plan.name,
      titleLines: [plan.name],
      pillsX: inlineTitleW + 10,
      pills: inlinePills.pills,
    });
  } else {
    const titleLines = wrapText(plan.name, innerW, 8.6, 'bold');
    const cfg = layoutPills(cfgSpecs, innerW, 3.5, 3);
    blocks.push({
      kind: 'prepHeader',
      height: titleLines.length * lineH(8.6, 1.22) + 2.5 + cfg.height + 4.5,
      inline: false,
      titleText: plan.name,
      titleLines,
      pillsX: 0,
      pills: cfg.pills,
    });
  }

  plan.items.forEach((item, idx) => {
    const textW = Math.max(40, innerW - 28);
    const nameLines = wrapText(item.name, textW, 7.6, 'bold');
    const metaParts: string[] = [];
    if (item.reps && item.reps > 0) metaParts.push(`${item.reps} ${t.prep.repsShort}`);
    if (item.durationSeconds && item.durationSeconds > 0) {
      metaParts.push(`${item.durationSeconds}${t.prep.secShort}`);
    }
    if (item.restSeconds && item.restSeconds > 0) {
      metaParts.push(`${t.prep.rest}: ${item.restSeconds}${t.prep.secShort}`);
    }
    if (item.restAfterExerciseSeconds && item.restAfterExerciseSeconds > 0) {
      metaParts.push(
        `${t.prep.restAfterExercise}: ${item.restAfterExerciseSeconds}${t.prep.secShort}`,
      );
    }
    const metaLines =
      metaParts.length > 0
        ? wrapText(metaParts.join(' · '), textW, 6.7, 'regular')
        : [];
    const sets = layoutPills(
      (item.sets ?? []).map((set, sIdx) => ({
        text: `${sIdx + 1}. ${formatPrepSet(set)}`,
        bg: CLASSIC_LIGHT_PALETTE.card,
        border: CLASSIC_LIGHT_PALETTE.border,
        ink: CLASSIC_LIGHT_PALETTE.ink,
        font: 'regular' as const,
        size: 6.3,
        height: 11,
        padX: 4,
        lineWidth: 0.5,
        radius: 4,
      })),
      textW,
      3,
      2.5,
    );
    const noteLines = item.notes?.trim()
      ? wrapText(item.notes.trim(), textW, 6.9, 'regular')
      : [];
    let innerH = nameLines.length * lineH(7.6, 1.24);
    if (metaLines.length > 0) innerH += 1.5 + metaLines.length * lineH(6.7, 1.22);
    if (sets.pills.length > 0) innerH += 2.5 + sets.height;
    if (noteLines.length > 0) innerH += 2 + noteLines.length * lineH(6.9, 1.24);
    blocks.push({
      kind: 'prepItem',
      height: Math.max(17, innerH + 7.5) + 3,
      index: idx + 1,
      nameLines,
      metaLines,
      setRows: sets.pills,
      noteLines,
    });
  });

  if (plan.notes?.trim()) {
    const lines = wrapText(plan.notes.trim(), innerW - 12, 7.1, 'regular');
    if (lines.length > 0) {
      blocks.push({
        kind: 'prepNotes',
        height: lines.length * lineH(7.1, 1.25) + 11,
        lines,
      });
    }
  }
  return blocks;
}

function measureCardHeader(
  card: CoachPdfPlanCard,
  cardW: number,
  t: Translations,
): HeaderMetrics {
  const innerW = cardW - CARD_PAD_X * 2;
  const backW = measureTextWidth(t.coach.pdf.backToTimetable, 7, 'bold') + 21;
  const midW = Math.max(60, innerW - 26 - backW - 14);
  const titleLines = wrapText(card.activityTitle, midW, 9.4, 'bold');
  const hideDupCustom =
    card.prepPlan &&
    card.customLabel &&
    card.customLabel.trim().toLowerCase() === card.prepPlan.name.trim().toLowerCase();
  const customLines =
    card.customLabel && !hideDupCustom
      ? wrapText(card.customLabel, midW, 7.2, 'regular')
      : [];
  const metaText = `${card.startTime}–${card.endTime} · ${formatMinutes(card.minutes, t.common.min)}`;
  const showSubgroupPill = Boolean(card.subgroupLabel);
  const groupText = card.subgroupLabel
    ? `${card.groupName} · ${card.subgroupLabel}`
    : card.groupName;
  const groupPillW = Math.min(innerW, measureTextWidth(groupText, 6.8, 'bold') + 13);

  const textH =
    titleLines.length * lineH(9.4, 1.18) +
    (customLines.length > 0 ? 1 + customLines.length * lineH(7.2, 1.18) : 0) +
    2 +
    lineH(7.2, 1.18);
  const baseH = CARD_HEADER_PAD * 2 + Math.max(25, textH);
  return {
    height: showSubgroupPill ? baseH + 17.5 : baseH + 2,
    titleLines,
    customLines,
    backW,
    metaText,
    showSubgroupPill,
    groupText,
    groupPillW,
  };
}

function measureCard(
  card: CoachPdfPlanCard,
  cardW: number,
  t: Translations,
): MeasuredCard {
  const header = measureCardHeader(card, cardW, t);
  const blocks = buildCardBodyBlocks(card, cardW - CARD_PAD_X * 2, t);
  const bodyH = blocks.reduce((s, b) => s + b.height, 0);
  const totalH = header.height + (blocks.length > 0 ? 5.5 + bodyH + CARD_PAD_BOTTOM : 3);
  return { card, header, blocks, totalH };
}

function drawCardHeader(
  page: PdfPage,
  card: CoachPdfPlanCard,
  x: number,
  y: number,
  cardW: number,
  m: HeaderMetrics,
  t: Translations,
  isCont: boolean,
): void {
  const tone = getClassicTone(card.tone);
  const gt = getClassicTone(card.groupTone);
  const hx = x + 1.5;
  const hy = y + 1.5;
  const hw = cardW - 3;
  const hh = m.height - 1.5;
  page.drawRect(hx, hy, hw, hh, { fill: tone.bg, radius: 8 });

  const iconSize = 25;
  const iconX = hx + CARD_PAD_X - 1.5;
  const topY = hy + CARD_HEADER_PAD - 0.5;
  drawGlyph(
    page,
    card.kind,
    card.activity,
    card.prepIcon,
    iconX + iconSize / 2,
    topY + iconSize / 2,
    15.5,
    tone.ink,
  );

  const backX = hx + hw - (CARD_PAD_X - 1.5) - m.backW;
  page.drawRect(backX, topY + 2, m.backW, 16.5, {
    fill: CLASSIC_LIGHT_PALETTE.card,
    stroke: tone.border,
    lineWidth: 0.65,
    radius: 8,
  });
  drawBackArrowIcon(page, backX + 8.5, topY + 10.25, 9, tone.ink);
  page.drawText(t.coach.pdf.backToTimetable, backX + 16, baseMid(topY + 2, 16.5, 7), {
    font: 'bold',
    size: 7,
    color: tone.ink,
  });
  page.addInternalLink(backX, topY + 2, m.backW, 16.5, {
    pageIndex: card.timetablePageIndex,
    yTop: 0,
  });

  const midX = iconX + iconSize + 7;
  let cy = topY + 8;
  m.titleLines.forEach((line, i) => {
    const label = isCont && i === m.titleLines.length - 1 ? `${line} (…)` : line;
    page.drawText(label, midX, cy, { font: 'bold', size: 9.4, color: tone.ink });
    cy += lineH(9.4, 1.18);
  });
  for (const line of m.customLines) {
    page.drawText(line, midX, cy - 0.5, {
      font: 'regular',
      size: 7.2,
      color: CLASSIC_LIGHT_PALETTE.muted,
    });
    cy += lineH(7.2, 1.18);
  }
  page.drawText(m.metaText, midX, cy + 0.5, {
    font: 'regular',
    size: 7.2,
    color: tone.ink,
  });

  if (m.showSubgroupPill) {
    const sameBg =
      tone.bg[0] === gt.bg[0] && tone.bg[1] === gt.bg[1] && tone.bg[2] === gt.bg[2];
    drawPill(page, iconX, hy + hh - CARD_HEADER_PAD - 12.5, m.groupPillW, 13.5, {
      text: m.groupText,
      bg: sameBg ? gt.soft : gt.bg,
      border: gt.border,
      ink: gt.ink,
      size: 6.8,
      padX: 6,
      height: 13.5,
      lineWidth: 0.8,
      radius: 6.5,
    });
  }
}

function drawIndexedRow(
  page: PdfPage,
  x: number,
  y: number,
  w: number,
  rowH: number,
  index: number,
  cardTone: ClassicToneColors,
): void {
  page.drawRect(x, y, w, rowH, { fill: CLASSIC_LIGHT_PALETTE.inset, radius: 5 });
  page.drawRect(x + 5, y + 4, 13, 10.5, {
    fill: cardTone.bg,
    stroke: cardTone.border,
    lineWidth: 0.5,
    radius: 3.8,
  });
  page.drawText(String(index), x + 11.5, baseMid(y + 4, 10.5, 6.4), {
    font: 'bold',
    size: 6.4,
    color: cardTone.ink,
    align: 'center',
  });
}

function drawBodyBlock(
  page: PdfPage,
  block: CardBodyBlock,
  x: number,
  y: number,
  innerW: number,
  cardTone: ClassicToneColors,
): void {
  if (block.kind === 'pills') {
    drawPills(page, x, y, block.pills);
    return;
  }
  if (block.kind === 'divider') {
    page.drawLine(x, y + 3, x + innerW, y + 3, CLASSIC_LIGHT_PALETTE.border, 0.65);
    return;
  }
  if (block.kind === 'note') {
    drawIndexedRow(page, x, y, innerW, block.height - 3, block.index, cardTone);
    block.lines.forEach((line, i) => {
      page.drawText(line, x + 22, y + 10.6 + i * lineH(7.6, 1.26), {
        font: 'regular',
        size: 7.6,
        color: CLASSIC_LIGHT_PALETTE.ink,
      });
    });
    return;
  }
  if (block.kind === 'prepHeader') {
    if (block.inline) {
      page.drawText(block.titleText, x, baseMid(y, 13, 8.6), {
        font: 'bold',
        size: 8.6,
        color: cardTone.ink,
      });
      drawPills(page, x + block.pillsX, y, block.pills);
    } else {
      let cy = y + 7.2;
      for (const line of block.titleLines) {
        page.drawText(line, x, cy, { font: 'bold', size: 8.6, color: cardTone.ink });
        cy += lineH(8.6, 1.22);
      }
      drawPills(page, x, cy - 4.2, block.pills);
    }
    return;
  }
  if (block.kind === 'prepItem') {
    drawIndexedRow(page, x, y, innerW, block.height - 3, block.index, cardTone);
    const tx = x + 22;
    let cy = y + 10.2;
    for (const line of block.nameLines) {
      page.drawText(line, tx, cy, {
        font: 'bold',
        size: 7.6,
        color: CLASSIC_LIGHT_PALETTE.ink,
      });
      cy += lineH(7.6, 1.24);
    }
    if (block.metaLines.length > 0) {
      cy -= 0.6;
      for (const line of block.metaLines) {
        page.drawText(line, tx, cy, {
          font: 'regular',
          size: 6.7,
          color: CLASSIC_LIGHT_PALETTE.muted,
        });
        cy += lineH(6.7, 1.22);
      }
    }
    if (block.setRows.length > 0) {
      const chipY = cy - 3.2;
      drawPills(page, tx, chipY, block.setRows);
      const setH = block.setRows.reduce((m, p) => Math.max(m, p.y + p.h), 0);
      cy = chipY + setH + 7.5;
    }
    for (const line of block.noteLines) {
      page.drawText(line, tx, cy - 0.8, {
        font: 'regular',
        size: 6.9,
        color: CLASSIC_LIGHT_PALETTE.muted,
      });
      cy += lineH(6.9, 1.24);
    }
    return;
  }
  page.drawRect(x, y, innerW, block.height - 2.5, {
    fill: CLASSIC_LIGHT_PALETTE.inset,
    radius: 5,
  });
  block.lines.forEach((line, i) => {
    page.drawText(line, x + 6, y + 9.8 + i * lineH(7.1, 1.25), {
      font: 'regular',
      size: 7.1,
      color: CLASSIC_LIGHT_PALETTE.muted,
    });
  });
}

function drawCard(
  page: PdfPage,
  card: CoachPdfPlanCard,
  x: number,
  y: number,
  w: number,
  header: HeaderMetrics,
  blocks: readonly CardBodyBlock[],
  t: Translations,
  isCont: boolean,
): number {
  const bodyH = blocks.reduce((s, b) => s + b.height, 0);
  const totalH = header.height + (blocks.length > 0 ? 5.5 + bodyH + CARD_PAD_BOTTOM : 3);
  page.drawRect(x, y, w, totalH, {
    fill: CLASSIC_LIGHT_PALETTE.card,
    stroke: CLASSIC_LIGHT_PALETTE.border,
    lineWidth: 0.75,
    radius: 10,
  });
  drawCardHeader(page, card, x, y, w, header, t, isCont);
  let cy = y + header.height + 5.5;
  const tone = getClassicTone(card.tone);
  for (const blk of blocks) {
    drawBodyBlock(page, blk, x + CARD_PAD_X, cy, w - CARD_PAD_X * 2, tone);
    cy += blk.height;
  }
  return totalH;
}

function drawSectionStrip(
  page: PdfPage,
  x: number,
  y: number,
  w: number,
  card: CoachPdfPlanCard,
  isWeekly: boolean,
  hideDate: boolean,
  isCont: boolean,
  lang: Language,
  t: Translations,
): void {
  const gt = getClassicTone(card.groupTone);
  page.drawRect(x, y, w, SECTION_STRIP_H, {
    fill: gt.bg,
    stroke: gt.border,
    lineWidth: 0.55,
    radius: 6,
  });
  page.drawRect(x + 2.5, y + 3, 4, SECTION_STRIP_H - 6, {
    fill: gt.border,
    radius: 2,
  });
  const dateLabel = isWeekly
    ? hideDate
      ? t.plan.weekdays[card.weekday]
      : formatDay(card.date, lang, 'long')
    : null;
  const dateReserve = dateLabel ? measureTextWidth(dateLabel, 7.8, 'regular') + 14 : 0;
  const title = isCont ? `${card.groupName} (…)` : card.groupName;
  page.drawText(title, x + 12, baseMid(y, SECTION_STRIP_H, 9.2), {
    font: 'bold',
    size: 9.2,
    color: gt.ink,
    maxWidth: Math.max(40, w - 20 - dateReserve),
  });
  if (dateLabel) {
    page.drawText(dateLabel, x + w - 9, baseMid(y, SECTION_STRIP_H, 7.8), {
      font: 'regular',
      size: 7.8,
      color: gt.ink,
      align: 'right',
    });
  }
}

interface CardSection {
  key: string;
  timetablePageIndex: number;
  lead: CoachPdfPlanCard;
  rows: CoachPdfPlanCard[][];
}

function groupCardsIntoSections(cards: readonly CoachPdfPlanCard[]): CardSection[] {
  const sections: CardSection[] = [];
  for (const card of cards) {
    const key = `${card.timetablePageIndex}:${card.date}:${card.groupId}`;
    let section = sections[sections.length - 1];
    if (!section || section.key !== key) {
      section = {
        key,
        timetablePageIndex: card.timetablePageIndex,
        lead: card,
        rows: [],
      };
      sections.push(section);
    }
    const prevRow = section.rows[section.rows.length - 1];
    const isSplitPair =
      Boolean(card.subgroupLabel) &&
      prevRow !== undefined &&
      prevRow.length === 1 &&
      Boolean(prevRow[0].subgroupLabel) &&
      prevRow[0].startTime === card.startTime &&
      prevRow[0].endTime === card.endTime;
    if (isSplitPair) {
      prevRow.push(card);
    } else {
      section.rows.push([card]);
    }
  }
  return sections;
}

export function renderPlanPages(
  doc: PdfDocument,
  cards: readonly CoachPdfPlanCard[],
  mode: 'DAY' | 'WEEK',
  dateText: string | null,
  hideDate: boolean,
  timetablePageCount: number,
  lang: Language,
  t: Translations,
  destMap: Map<string, PdfLinkTarget>,
): void {
  if (cards.length === 0) return;
  const sections = groupCardsIntoSections(cards);
  let curPage: PdfPage | null = null;
  let curTimetableIdx = -1;
  let cy = CONTENT_TOP;

  const headingFor = (ttIdx: number): string =>
    timetablePageCount > 1
      ? `${t.coach.pdf.planPageHeading} · ${fmt(t.coach.pdf.timetableRef, {
          page: ttIdx + 1,
          total: timetablePageCount,
        })}`
      : t.coach.pdf.planPageHeading;

  const newPage = (ttIdx: number): PdfPage => {
    const p = doc.addPage(A4_LANDSCAPE_WIDTH, A4_LANDSCAPE_HEIGHT);
    fillCanvas(p);
    drawPlanHeader(p, headingFor(ttIdx), dateText);
    curPage = p;
    curTimetableIdx = ttIdx;
    cy = CONTENT_TOP;
    return p;
  };

  const renderSplitCard = (
    section: CardSection,
    m: MeasuredCard,
  ): void => {
    let bIdx = 0;
    let isCont = false;
    while (bIdx < m.blocks.length) {
      if (cy > CONTENT_TOP && CONTENT_BOTTOM - cy < m.header.height + 28) {
        const p = newPage(section.timetablePageIndex);
        drawSectionStrip(
          p,
          MARGIN_X,
          cy,
          CONTENT_W,
          section.lead,
          mode === 'WEEK',
          hideDate,
          true,
          lang,
          t,
        );
        cy += SECTION_STRIP_H + SECTION_GAP;
      }
      const p = curPage ?? newPage(section.timetablePageIndex);
      const maxBodyH = Math.max(
        24,
        CONTENT_BOTTOM - cy - m.header.height - 5.5 - CARD_PAD_BOTTOM,
      );
      const chunk: CardBodyBlock[] = [];
      let used = 0;
      while (
        bIdx < m.blocks.length &&
        (chunk.length === 0 || used + m.blocks[bIdx].height <= maxBodyH)
      ) {
        chunk.push(m.blocks[bIdx]);
        used += m.blocks[bIdx].height;
        bIdx += 1;
      }
      if (!isCont) {
        destMap.set(m.card.id, { pageIndex: p.index, yTop: cy });
      }
      const drawnH = drawCard(p, m.card, MARGIN_X, cy, CONTENT_W, m.header, chunk, t, isCont);
      cy += drawnH + ROW_GAP;
      isCont = true;
    }
  };

  for (const section of sections) {
    const ttIdx = section.timetablePageIndex;
    const measuredRows = section.rows.map((row) =>
      row.length === 2
        ? row.map((c) => measureCard(c, PLAN_COL_W, t))
        : [measureCard(row[0], CONTENT_W, t)],
    );
    const firstRowH = Math.max(...measuredRows[0].map((m) => m.totalH));
    const totalSectionH =
      SECTION_STRIP_H +
      SECTION_GAP +
      measuredRows.reduce((sum, r) => sum + Math.max(...r.map((m) => m.totalH)), 0) +
      ROW_GAP * Math.max(0, measuredRows.length - 1);

    if (!curPage || curTimetableIdx !== ttIdx) {
      newPage(ttIdx);
    } else if (cy > CONTENT_TOP) {
      const rem = CONTENT_BOTTOM - cy;
      // Keep sections intact on the next page when they fit cleanly, or avoid orphaned headers.
      if (
        (SECTION_BREAK_GAP + totalSectionH > rem && totalSectionH <= CONTENT_H) ||
        SECTION_BREAK_GAP + SECTION_STRIP_H + SECTION_GAP + firstRowH > rem
      ) {
        newPage(ttIdx);
      } else {
        cy += SECTION_BREAK_GAP;
      }
    }

    let p = curPage ?? newPage(ttIdx);
    drawSectionStrip(
      p,
      MARGIN_X,
      cy,
      CONTENT_W,
      section.lead,
      mode === 'WEEK',
      hideDate,
      false,
      lang,
      t,
    );
    cy += SECTION_STRIP_H + SECTION_GAP;

    for (const row of measuredRows) {
      const rowH = Math.max(...row.map((m) => m.totalH));
      if (rowH > CONTENT_BOTTOM - cy && cy > CONTENT_TOP + SECTION_STRIP_H + SECTION_GAP + 1) {
        p = newPage(ttIdx);
        drawSectionStrip(
          p,
          MARGIN_X,
          cy,
          CONTENT_W,
          section.lead,
          mode === 'WEEK',
          hideDate,
          true,
          lang,
          t,
        );
        cy += SECTION_STRIP_H + SECTION_GAP;
      }

      if (row.length === 2 && rowH <= CONTENT_H - SECTION_STRIP_H - SECTION_GAP) {
        row.forEach((m, i) => {
          const x = MARGIN_X + i * (PLAN_COL_W + PLAN_COL_GAP);
          destMap.set(m.card.id, { pageIndex: p.index, yTop: cy });
          drawCard(p, m.card, x, cy, PLAN_COL_W, m.header, m.blocks, t, false);
        });
        cy += rowH + ROW_GAP;
        continue;
      }

      for (const item of row) {
        const full = item.blocks.length > 0 && row.length === 2 ? measureCard(item.card, CONTENT_W, t) : item;
        if (full.totalH <= CONTENT_BOTTOM - cy || full.blocks.length === 0) {
          destMap.set(full.card.id, { pageIndex: p.index, yTop: cy });
          drawCard(p, full.card, MARGIN_X, cy, CONTENT_W, full.header, full.blocks, t, false);
          cy += full.totalH + ROW_GAP;
        } else {
          renderSplitCard(section, full);
          p = curPage ?? newPage(ttIdx);
        }
      }
    }
  }
}
