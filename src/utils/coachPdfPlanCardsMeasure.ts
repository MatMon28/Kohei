import type { Translations } from '../i18n/translations';
import {
  layoutPills,
  lineH,
  type PillSpec,
  type PlacedPill,
} from './coachPdfLayout';
import type { CoachPdfLinkedPrepPlan, CoachPdfPlanCard } from './coachPdfModel';
import { CLASSIC_LIGHT_PALETTE, getClassicTone } from './coachPdfVectors';
import { formatMinutes } from './dates';
import { measureTextWidth, wrapText, type PdfRgb } from './pdfWriter';
import { formatPrepSet } from './prep';

export const CARD_PAD_X = 8;
export const CARD_PAD_BOTTOM = 7;
export const CARD_HEADER_PAD = 6;

export interface HeaderMetrics {
  height: number;
  titleLines: string[];
  customLines: string[];
  backW: number;
  metaText: string;
  showSubgroupPill: boolean;
  groupText: string;
  groupPillW: number;
}

export type CardBodyBlock =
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

export interface MeasuredCard {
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

export function measureCard(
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
