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

const PLAN_COL_GAP = 14;
const PLAN_COL_W = (CONTENT_W - PLAN_COL_GAP) / 2;
const SECTION_STRIP_H = 22;
const SECTION_GAP = 6;
const CARD_GAP = 10;
const CARD_PAD_X = 8;
const CARD_PAD_BOTTOM = 8;
const CARD_HEADER_PAD = 7;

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
      size: 6.8,
      height: 13.5,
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
      size: 6.8,
      height: 13.5,
      padX: 5.5,
    });
  }
  if (metaSpecs.length > 0) {
    const laid = layoutPills(metaSpecs, innerW, 4, 3);
    blocks.push({ kind: 'pills', height: laid.height + 5, pills: laid.pills });
  }

  card.noteLines.forEach((line, idx) => {
    const wrapped = wrapText(line, Math.max(40, innerW - 28), 7.8, 'regular');
    const rowText = wrapped.length > 0 ? wrapped : [line];
    blocks.push({
      kind: 'note',
      height: Math.max(17, rowText.length * lineH(7.8, 1.28) + 8) + 3.5,
      index: idx + 1,
      lines: rowText,
    });
  });

  if (!card.prepPlan) return blocks;
  const plan = card.prepPlan;
  if (blocks.length > 0) blocks.push({ kind: 'divider', height: 9 });

  const titleLines = wrapText(plan.name, innerW, 8.8, 'bold');
  const cfg = layoutPills(buildPrepConfigSpecs(plan, t), innerW, 3.5, 3);
  blocks.push({
    kind: 'prepHeader',
    height: titleLines.length * lineH(8.8, 1.25) + 3 + cfg.height + 5,
    titleLines,
    pills: cfg.pills,
  });

  plan.items.forEach((item, idx) => {
    const textW = Math.max(40, innerW - 16);
    const nameLines = wrapText(item.name, textW, 7.8, 'bold');
    const metaParts: string[] = [];
    if (item.reps && item.reps > 0) {
      metaParts.push(`${item.reps} ${t.prep.repsShort}`);
    }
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
        ? wrapText(metaParts.join(' · '), textW, 6.8, 'regular')
        : [];
    const sets = layoutPills(
      (item.sets ?? []).map((set, sIdx) => ({
        text: `${sIdx + 1}. ${formatPrepSet(set)}`,
        bg: CLASSIC_LIGHT_PALETTE.inset,
        border: CLASSIC_LIGHT_PALETTE.border,
        ink: CLASSIC_LIGHT_PALETTE.ink,
        font: 'regular' as const,
        size: 6.4,
        height: 11.5,
        padX: 4,
        lineWidth: 0.5,
        radius: 4,
      })),
      textW,
      3,
      2.5,
    );
    const noteLines = item.notes?.trim()
      ? wrapText(item.notes.trim(), textW, 7, 'regular')
      : [];
    let h = nameLines.length * lineH(7.8, 1.25) + 4.5;
    if (metaLines.length > 0) h += 1.5 + metaLines.length * lineH(6.8, 1.25);
    if (sets.pills.length > 0) h += 2.5 + sets.height;
    if (noteLines.length > 0) h += 2 + noteLines.length * lineH(7, 1.25);
    blocks.push({
      kind: 'prepItem',
      height: h,
      index: idx + 1,
      nameLines,
      metaLines,
      setRows: sets.pills,
      noteLines,
    });
  });

  if (plan.notes?.trim()) {
    const lines = wrapText(plan.notes.trim(), innerW - 12, 7.2, 'regular');
    if (lines.length > 0) {
      blocks.push({
        kind: 'prepNotes',
        height: lines.length * lineH(7.2, 1.28) + 13,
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
  const backW = measureTextWidth(t.coach.pdf.backToTimetable, 7.2, 'bold') + 22;
  const midW = Math.max(60, innerW - 28 - backW - 14);
  const titleLines = wrapText(card.activityTitle, midW, 9.6, 'bold');
  const customLines = card.customLabel
    ? wrapText(card.customLabel, midW, 7.4, 'regular')
    : [];
  const textH =
    titleLines.length * lineH(9.6, 1.2) +
    (customLines.length > 0 ? 1 + customLines.length * lineH(7.4, 1.2) : 0) +
    2 +
    lineH(7.3, 1.2);
  const groupText = card.subgroupLabel
    ? `${card.groupName} · ${card.subgroupLabel}`
    : card.groupName;
  const groupPillW = Math.min(
    innerW,
    measureTextWidth(groupText, 7.2, 'bold') + 14,
  );
  return {
    height: CARD_HEADER_PAD * 2 + Math.max(28, textH) + 19.5,
    titleLines,
    customLines,
    backW,
    groupText,
    groupPillW,
  };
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
  const hx = x + 2;
  const hy = y + 2;
  const hw = cardW - 4;
  const hh = m.height - 2;
  page.drawRect(hx, hy, hw, hh, { fill: tone.bg, radius: 8 });

  const iconX = hx + CARD_PAD_X - 2;
  const topY = hy + CARD_HEADER_PAD - 1;
  page.drawRect(iconX, topY, 28, 28, {
    fill: CLASSIC_LIGHT_PALETTE.card,
    stroke: tone.border,
    lineWidth: 0.65,
    radius: 7,
  });
  drawGlyph(page, card.kind, card.activity, card.prepIcon, iconX + 14, topY + 14, 17, tone.ink);

  const backX = hx + hw - (CARD_PAD_X - 2) - m.backW;
  page.drawRect(backX, topY, m.backW, 17.5, {
    fill: CLASSIC_LIGHT_PALETTE.card,
    stroke: tone.border,
    lineWidth: 0.7,
    radius: 8.5,
  });
  drawBackArrowIcon(page, backX + 9, topY + 8.75, 9.5, tone.ink);
  page.drawText(t.coach.pdf.backToTimetable, backX + 16.5, baseMid(topY, 17.5, 7.2), {
    font: 'bold',
    size: 7.2,
    color: tone.ink,
  });
  page.addInternalLink(backX, topY, m.backW, 17.5, {
    pageIndex: card.timetablePageIndex,
    yTop: 0,
  });

  const midX = iconX + 35;
  let cy = topY + 8;
  m.titleLines.forEach((line, i) => {
    const label = isCont && i === m.titleLines.length - 1 ? `${line} (…)` : line;
    page.drawText(label, midX, cy, { font: 'bold', size: 9.6, color: tone.ink });
    cy += lineH(9.6, 1.2);
  });
  for (const line of m.customLines) {
    page.drawText(line, midX, cy - 0.5, {
      font: 'regular',
      size: 7.4,
      color: CLASSIC_LIGHT_PALETTE.muted,
    });
    cy += lineH(7.4, 1.2);
  }
  page.drawText(
    `${card.startTime}–${card.endTime} · ${formatMinutes(card.minutes, t.common.min)}`,
    midX,
    cy + 0.5,
    { font: 'regular', size: 7.3, color: tone.ink },
  );

  const sameBg =
    tone.bg[0] === gt.bg[0] && tone.bg[1] === gt.bg[1] && tone.bg[2] === gt.bg[2];
  drawPill(page, iconX, hy + hh - CARD_HEADER_PAD - 13.5, m.groupPillW, 14.5, {
    text: m.groupText,
    bg: sameBg ? gt.soft : gt.bg,
    border: gt.border,
    ink: gt.ink,
    size: 7.2,
    padX: 6.5,
    height: 14.5,
    lineWidth: 0.9,
    radius: 7,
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
    page.drawLine(x, y + 3.5, x + innerW, y + 3.5, CLASSIC_LIGHT_PALETTE.border, 0.7);
    return;
  }
  if (block.kind === 'note') {
    page.drawRect(x, y, innerW, block.height - 3.5, {
      fill: CLASSIC_LIGHT_PALETTE.inset,
      radius: 5,
    });
    page.drawRect(x + 5, y + 4.5, 13, 11, {
      fill: cardTone.bg,
      stroke: cardTone.border,
      lineWidth: 0.5,
      radius: 4,
    });
    page.drawText(String(block.index), x + 11.5, baseMid(y + 4.5, 11, 6.5), {
      font: 'bold',
      size: 6.5,
      color: cardTone.ink,
      align: 'center',
    });
    block.lines.forEach((line, i) => {
      page.drawText(line, x + 22, y + 11.2 + i * lineH(7.8, 1.28), {
        font: 'regular',
        size: 7.8,
        color: CLASSIC_LIGHT_PALETTE.ink,
      });
    });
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
    page.drawText(`${block.index}.`, x, y + 7, {
      font: 'bold',
      size: 7.6,
      color: CLASSIC_LIGHT_PALETTE.muted,
    });
    const tx = x + 16;
    let cy = y + 7;
    for (const line of block.nameLines) {
      page.drawText(line, tx, cy, {
        font: 'bold',
        size: 7.8,
        color: CLASSIC_LIGHT_PALETTE.ink,
      });
      cy += lineH(7.8, 1.25);
    }
    if (block.metaLines.length > 0) {
      cy -= 0.5;
      for (const line of block.metaLines) {
        page.drawText(line, tx, cy, {
          font: 'regular',
          size: 6.8,
          color: CLASSIC_LIGHT_PALETTE.muted,
        });
        cy += lineH(6.8, 1.25);
      }
    }
    if (block.setRows.length > 0) {
      const chipY = cy - 3;
      drawPills(page, tx, chipY, block.setRows);
      const setH = block.setRows.reduce((m, p) => Math.max(m, p.y + p.h), 0);
      cy = chipY + setH + 8;
    }
    for (const line of block.noteLines) {
      page.drawText(line, tx, cy - 0.5, {
        font: 'regular',
        size: 7,
        color: CLASSIC_LIGHT_PALETTE.muted,
      });
      cy += lineH(7, 1.25);
    }
    return;
  }
  page.drawRect(x, y, innerW, block.height - 3, {
    fill: CLASSIC_LIGHT_PALETTE.inset,
    radius: 5,
  });
  block.lines.forEach((line, i) => {
    page.drawText(line, x + 6, y + 10.5 + i * lineH(7.2, 1.28), {
      font: 'regular',
      size: 7.2,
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
): void {
  const bodyH = blocks.reduce((s, b) => s + b.height, 0);
  const totalH = header.height + (blocks.length > 0 ? 6 + bodyH + CARD_PAD_BOTTOM : 4);
  page.drawRect(x, y, w, totalH, {
    fill: CLASSIC_LIGHT_PALETTE.card,
    stroke: CLASSIC_LIGHT_PALETTE.border,
    lineWidth: 0.75,
    radius: 10,
  });
  drawCardHeader(page, card, x, y, w, header, t, isCont);
  let cy = y + header.height + 6;
  const tone = getClassicTone(card.tone);
  for (const blk of blocks) {
    drawBodyBlock(page, blk, x + CARD_PAD_X, cy, w - CARD_PAD_X * 2, tone);
    cy += blk.height;
  }
}

function drawSectionStrip(
  page: PdfPage,
  x: number,
  y: number,
  w: number,
  card: CoachPdfPlanCard,
  isWeekly: boolean,
  hideDate: boolean,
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
  page.drawRect(x + 2, y + 3, 4, SECTION_STRIP_H - 6, {
    fill: gt.border,
    radius: 2,
  });
  const dateLabel = isWeekly
    ? hideDate
      ? t.plan.weekdays[card.weekday]
      : formatDay(card.date, lang, 'long')
    : null;
  const dateReserve = dateLabel ? measureTextWidth(dateLabel, 7.8, 'regular') + 14 : 0;
  page.drawText(card.groupName, x + 11, baseMid(y, SECTION_STRIP_H, 9.2), {
    font: 'bold',
    size: 9.2,
    color: gt.ink,
    maxWidth: Math.max(40, w - 18 - dateReserve),
  });
  if (dateLabel) {
    page.drawText(dateLabel, x + w - 8, baseMid(y, SECTION_STRIP_H, 7.8), {
      font: 'regular',
      size: 7.8,
      color: gt.ink,
      align: 'right',
    });
  }
}

export function renderPlanPages(
  doc: PdfDocument,
  cards: readonly CoachPdfPlanCard[],
  mode: 'DAY' | 'WEEK',
  dateText: string | null,
  hideDate: boolean,
  lang: Language,
  t: Translations,
  destMap: Map<string, PdfLinkTarget>,
): void {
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
    if (!curPage || colIdx >= 1) {
      newPage();
    } else {
      colIdx = 1;
      cy = CONTENT_TOP;
    }
  };

  newPage();
  for (const card of cards) {
    const header = measureCardHeader(card, PLAN_COL_W, t);
    const blocks = buildCardBodyBlocks(card, PLAN_COL_W - CARD_PAD_X * 2, t);
    const bodyH = blocks.reduce((s, b) => s + b.height, 0);
    const totalH = header.height + (blocks.length > 0 ? 6 + bodyH + CARD_PAD_BOTTOM : 4);
    const sectionKey = `${card.date}:${card.groupId}`;
    const needsSection = sectionKey !== lastSection;
    const lead = needsSection ? SECTION_STRIP_H + SECTION_GAP : 0;

    let rem = CONTENT_BOTTOM - cy;
    if (lead + totalH > rem && cy > CONTENT_TOP) {
      if (lead + totalH <= CONTENT_H || (needsSection && lead + header.height + 36 > rem)) {
        nextCol();
      }
      rem = CONTENT_BOTTOM - cy;
    }

    const page = curPage ?? newPage();
    if (needsSection) {
      drawSectionStrip(
        page,
        colXOf(colIdx),
        cy,
        PLAN_COL_W,
        card,
        mode === 'WEEK',
        hideDate,
        lang,
        t,
      );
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
      if (cy > CONTENT_TOP && CONTENT_BOTTOM - cy < header.height + 32) {
        nextCol();
      }
      const chunkPage = curPage ?? newPage();
      const maxBodyH = Math.max(
        24,
        CONTENT_BOTTOM - cy - header.height - 6 - CARD_PAD_BOTTOM,
      );
      const chunk: CardBodyBlock[] = [];
      let used = 0;
      while (
        bIdx < blocks.length &&
        (chunk.length === 0 || used + blocks[bIdx].height <= maxBodyH)
      ) {
        chunk.push(blocks[bIdx]);
        used += blocks[bIdx].height;
        bIdx += 1;
      }
      if (!isCont) {
        destMap.set(card.id, { pageIndex: chunkPage.index, yTop: cy });
      }
      drawCard(
        chunkPage,
        card,
        colXOf(colIdx),
        cy,
        PLAN_COL_W,
        header,
        chunk,
        t,
        isCont,
      );
      cy += header.height + 6 + used + CARD_PAD_BOTTOM + CARD_GAP;
      isCont = true;
      if (bIdx < blocks.length) nextCol();
    }
  }
}
