import type { Translations } from '../i18n/translations';
import {
  baseMid,
  clamp,
  CONTENT_H,
  CONTENT_TOP,
  CONTENT_W,
  drawGlyph,
  drawPill,
  drawTimetableHeader,
  fillCanvas,
  MARGIN_X,
  type PendingLink,
} from './coachPdfLayout';
import type {
  CoachPdfDayColumn,
  CoachPdfTimetablePage,
  CoachPdfTimetableTile,
} from './coachPdfModel';
import {
  CLASSIC_LIGHT_PALETTE,
  drawPlanLinkIcon,
  getClassicTone,
  type ClassicToneColors,
} from './coachPdfVectors';
import { formatTimeMinutes } from './coachSchedule';
import { formatMinutes } from './dates';
import {
  A4_LANDSCAPE_HEIGHT,
  A4_LANDSCAPE_WIDTH,
  measureTextWidth,
  truncateText,
  type PdfDocument,
  type PdfPage,
  type PdfRgb,
} from './pdfWriter';

const TIME_COL_W = 36;
const COL_HEADER_H = 22;
const SUB_HEADER_H = 16;
const GRID_TOP_PAD = 8;
const GRID_BOTTOM_PAD = 10;

interface TileBadge {
  text: string;
  bg: PdfRgb;
  border: PdfRgb;
  ink: PdfRgb;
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
  badge: TileBadge | null,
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
      const bw = Math.min(
        w * 0.26,
        measureTextWidth(badge.text, 6, 'bold') + 7,
      );
      drawPill(page, left, cy - 5.5, bw, 11, {
        ...badge,
        size: 6,
        padX: 3,
        height: 11,
        lineWidth: 0.5,
        radius: 4,
      });
      left += bw + 3;
    }
    if (durationText && w >= 74) {
      const dw = measureTextWidth(durationText, 6.5, 'bold');
      page.drawText(durationText, right, baseMid(y, h, 6.5), {
        font: 'bold',
        size: 6.5,
        color: tone.ink,
        align: 'right',
      });
      right -= dw + 4;
    }
    const rowW = Math.max(0, right - left);
    if (showTime && rowW >= iconSize + 24) {
      const maxTW = rowW - iconSize - 3;
      let tSize = clamp(Math.min(h * 0.36, 9), 6.2, 9);
      const rawW = measureTextWidth(timeRange, tSize, 'regular');
      if (rawW > maxTW && rawW > 0) {
        tSize = Math.max(5.5, (tSize * maxTW) / rawW);
      }
      const totalW =
        iconSize + 3 + Math.min(maxTW, measureTextWidth(timeRange, tSize, 'regular'));
      const sx = left + (rowW - totalW) / 2;
      drawGlyph(page, kind, activity, prepIcon, sx + iconSize / 2, cy, iconSize, tone.ink);
      page.drawText(timeRange, sx + iconSize + 3, baseMid(y, h, tSize), {
        font: 'regular',
        size: tSize,
        color: tone.ink,
        maxWidth: maxTW,
      });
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
      page.drawText(durationText, x + w - padX, topY + durSize * 0.85, {
        font: 'bold',
        size: durSize,
        color: tone.ink,
        align: 'right',
      });
      durReserve = dw + 4;
    }
  }
  if (badge) {
    const bw = Math.min(
      Math.max(12, w - padX * 2 - durReserve),
      measureTextWidth(badge.text, 6.2, 'bold') + 7,
    );
    drawPill(page, x + padX, topY, bw, 11.5, {
      ...badge,
      size: 6.2,
      padX: 3.2,
      height: 11.5,
      lineWidth: 0.55,
      radius: 4,
    });
  }

  const availW = Math.max(8, w - 8);
  const topOff = hasTopMeta ? 16 : 6;
  const availH = Math.max(8, h - (hasTopMeta ? 18 : 10));
  const iconSize = clamp(Math.min(availW * 0.44, availH * 0.46), 11, 34);
  let tSize = clamp(Math.min(availW * 0.145, availH * 0.18), 6.5, 11.5);

  if (showTime && w >= 34 && availH >= iconSize + 10) {
    const rawW = measureTextWidth(timeRange, tSize, 'regular');
    if (rawW > availW && rawW > 0) {
      tSize = Math.max(5.5, (tSize * availW) / rawW);
    }
    const gap = clamp(availH * 0.08, 2.5, 6);
    const duoH = iconSize + gap + tSize;
    const bodyH = Math.max(duoH, h - topOff - 4);
    const sy = y + topOff + (bodyH - duoH) / 2;
    drawGlyph(
      page,
      kind,
      activity,
      prepIcon,
      x + w / 2,
      sy + iconSize / 2,
      iconSize,
      tone.ink,
    );
    page.drawText(timeRange, x + w / 2, sy + iconSize + gap + tSize * 0.78, {
      font: 'regular',
      size: tSize,
      color: tone.ink,
      align: 'center',
      maxWidth: availW,
    });
  } else {
    const bodyTop = y + (hasTopMeta ? 14 : 3);
    const bodyH = Math.max(iconSize, h - (hasTopMeta ? 16 : 6));
    const fittedIcon = Math.min(
      iconSize,
      Math.max(9, availW - 2),
      Math.max(9, bodyH - 2),
    );
    drawGlyph(
      page,
      kind,
      activity,
      prepIcon,
      x + w / 2,
      bodyTop + bodyH / 2,
      fittedIcon,
      tone.ink,
    );
  }
}

function renderSplitTile(
  page: PdfPage,
  tile: CoachPdfTimetableTile,
  tx: number,
  ty: number,
  tw: number,
  th: number,
  pageIdx: number,
  t: Translations,
  links: PendingLink[],
): void {
  const subGap = 2.5;
  const laneW = (tw - subGap * (tile.lanes.length - 1)) / tile.lanes.length;
  const timeRange = `${tile.startTime}–${tile.endTime}`;
  const durText = formatMinutes(tile.minutes, t.common.min);
  const groupTone = getClassicTone(tile.groupTone);
  const narrow = laneW < 38;
  const sharedFooterH = narrow && th >= 30 ? 11.5 : 0;
  const laneH = Math.max(12, th - (sharedFooterH > 0 ? sharedFooterH + 1 : 0));

  tile.lanes.forEach((lane, idx) => {
    const lx = tx + idx * (laneW + subGap);
    const radius = laneW < 48 ? 6 : 8;
    if (lane.isEmpty) {
      page.drawRect(lx, ty, laneW, laneH, {
        fill: CLASSIC_LIGHT_PALETTE.card,
        stroke: CLASSIC_LIGHT_PALETTE.border,
        lineWidth: 0.6,
        dash: [2.5, 2],
        radius,
      });
      if (lane.shortLabel) {
        page.drawText(lane.shortLabel, lx + laneW / 2, baseMid(ty, laneH, 6.8), {
          font: 'bold',
          size: 6.8,
          color: CLASSIC_LIGHT_PALETTE.muted,
          align: 'center',
          maxWidth: Math.max(4, laneW - 4),
        });
      }
      return;
    }
    const tone = getClassicTone(lane.tone);
    page.drawRect(lx, ty, laneW, laneH, {
      fill: tone.bg,
      stroke: tone.border,
      lineWidth: 0.75,
      radius,
    });
    const badgeText =
      tile.showGroupTag && lane.shortLabel
        ? `${truncateText(tile.groupName, 22, 6, 'bold')}·${lane.shortLabel}`
        : lane.shortLabel ?? (tile.showGroupTag ? tile.groupName : '');
    const badge: TileBadge | null = badgeText
      ? {
          text: badgeText,
          bg: tile.showGroupTag ? groupTone.soft : CLASSIC_LIGHT_PALETTE.card,
          border: tile.showGroupTag ? groupTone.border : tone.border,
          ink: tile.showGroupTag ? groupTone.ink : tone.ink,
        }
      : null;
    const showDur = !narrow && (idx === tile.lanes.length - 1 || laneW >= 72);
    drawTileContent(
      page,
      lx,
      ty,
      laneW,
      laneH,
      lane.kind,
      lane.activity,
      lane.prepIcon,
      tone,
      timeRange,
      showDur ? durText : null,
      badge,
      !narrow,
    );
    if (lane.planCardId !== undefined) {
      if (narrow && laneH >= 24 && laneW >= 20) {
        drawPlanLinkIcon(page, lx + laneW - 6.5, ty + 8.5, 7, tone.ink);
      } else if (!narrow && laneH >= 30 && laneW >= 34) {
        drawPlanLinkIcon(page, lx + laneW - 7.5, ty + laneH - 7.5, 7.5, tone.ink);
      }
      links.push({
        timetablePageIndex: pageIdx,
        x: lx,
        y: ty,
        w: laneW,
        h: laneH,
        planCardId: lane.planCardId,
      });
    }
  });

  if (sharedFooterH > 0) {
    const labelWithDur = `${timeRange} · ${durText}`;
    const baseLabel = tile.showGroupTag
      ? `${tile.startTime} · ${tile.groupName}`
      : measureTextWidth(labelWithDur, 5.8, 'regular') <= tw - 2
        ? labelWithDur
        : timeRange;
    const footerSize = 5.8;
    const maxFooterW = Math.max(8, tw - 2);
    const label =
      measureTextWidth(baseLabel, footerSize, 'regular') <= maxFooterW
        ? baseLabel
        : timeRange;
    page.drawText(label, tx + tw / 2, baseMid(ty + laneH, sharedFooterH, footerSize), {
      font: 'regular',
      size: footerSize,
      color: CLASSIC_LIGHT_PALETTE.muted,
      align: 'center',
      maxWidth: maxFooterW,
    });
  }
}

function drawColumnHeaders(
  page: PdfPage,
  col: CoachPdfDayColumn,
  colX: number,
  colW: number,
  headerY: number,
  hasSub: boolean,
): void {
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
      const barW = Math.max(10, subW - 8);
      page.drawRect(sx + (subW - barW) / 2, subY + SUB_HEADER_H - 3.5, barW, 2, {
        fill: tone.border,
        radius: 1,
      });
      page.drawText(sh.label, sx + subW / 2, baseMid(subY, SUB_HEADER_H - 3.5, 6.2), {
        font: 'bold',
        size: 6.2,
        color: tone.ink,
        align: 'center',
        maxWidth: Math.max(4, subW - 4),
      });
    } else {
      page.drawText(sh.label, sx + subW / 2, baseMid(subY, SUB_HEADER_H, 6.8), {
        font: 'bold',
        size: 6.8,
        color: CLASSIC_LIGHT_PALETTE.muted,
        align: 'center',
        maxWidth: Math.max(4, subW - 4),
      });
    }
  });
}

export function renderTimetablePage(
  doc: PdfDocument,
  model: CoachPdfTimetablePage,
  dateText: string | null,
  t: Translations,
  links: PendingLink[],
): void {
  const page = doc.addPage(A4_LANDSCAPE_WIDTH, A4_LANDSCAPE_HEIGHT);
  fillCanvas(page);
  drawTimetableHeader(page, dateText, model.groups);
  page.drawRect(MARGIN_X, CONTENT_TOP, CONTENT_W, CONTENT_H, {
    fill: CLASSIC_LIGHT_PALETTE.card,
    stroke: CLASSIC_LIGHT_PALETTE.border,
    lineWidth: 0.75,
    radius: 12,
  });

  const hasSub = model.columns.some((c) => c.subHeaders.length > 0);
  const headerTotalH = COL_HEADER_H + (hasSub ? SUB_HEADER_H : 0);
  const gridLeft = MARGIN_X + TIME_COL_W;
  const colW = (CONTENT_W - TIME_COL_W) / Math.max(1, model.columns.length);
  const gridTop = CONTENT_TOP + headerTotalH + GRID_TOP_PAD;
  const availGridH = Math.max(40, CONTENT_TOP + CONTENT_H - GRID_BOTTOM_PAD - gridTop);

  page.drawText(
    t.coach.schedule.timeCol.toUpperCase(),
    MARGIN_X + TIME_COL_W / 2,
    baseMid(CONTENT_TOP, headerTotalH, 7.5),
    {
      font: 'bold',
      size: 7.5,
      color: CLASSIC_LIGHT_PALETTE.muted,
      align: 'center',
      maxWidth: TIME_COL_W - 4,
    },
  );

  model.columns.forEach((col, i) => {
    if (!col.isRest) return;
    page.drawRect(
      gridLeft + i * colW + 1.5,
      CONTENT_TOP + headerTotalH + 2,
      Math.max(2, colW - 3),
      CONTENT_H - headerTotalH - 4,
      { fill: CLASSIC_LIGHT_PALETTE.inset, radius: 4 },
    );
  });
  page.drawLine(
    MARGIN_X,
    CONTENT_TOP + headerTotalH,
    MARGIN_X + CONTENT_W,
    CONTENT_TOP + headerTotalH,
    CLASSIC_LIGHT_PALETTE.border,
    0.75,
  );
  page.drawLine(
    gridLeft,
    CONTENT_TOP,
    gridLeft,
    CONTENT_TOP + CONTENT_H,
    CLASSIC_LIGHT_PALETTE.border,
    0.75,
  );

  const spanMin = Math.max(30, model.maxMin - model.minMin);
  let ptPerMin = clamp(availGridH / spanMin, 0.75, 2.5);
  if (spanMin * ptPerMin > availGridH) ptPerMin = availGridH / spanMin;

  const tickStep = spanMin > 420 ? 60 : 30;
  for (let m = model.minMin; m <= model.maxMin; m += tickStep) {
    const ty = gridTop + (m - model.minMin) * ptPerMin;
    page.drawLine(
      gridLeft,
      ty,
      MARGIN_X + CONTENT_W - 6,
      ty,
      CLASSIC_LIGHT_PALETTE.border,
      0.5,
    );
    page.drawText(formatTimeMinutes(m), gridLeft - 5, ty + 2.4, {
      font: 'regular',
      size: 6.8,
      color: CLASSIC_LIGHT_PALETTE.muted,
      align: 'right',
    });
  }

  model.columns.forEach((col, i) => {
    const colX = gridLeft + i * colW;
    if (i > 0) {
      page.drawLine(
        colX,
        CONTENT_TOP,
        colX,
        CONTENT_TOP + CONTENT_H,
        CLASSIC_LIGHT_PALETTE.border,
        0.65,
      );
    }
    drawColumnHeaders(page, col, colX, colW, CONTENT_TOP, hasSub);
    if (col.isRest) return;

    const innerW = Math.max(10, colW - 8);
    for (const tile of col.tiles) {
      const laneGap = tile.laneCount > 1 ? 3 : 0;
      const tw = Math.max(
        10,
        (innerW - laneGap * (tile.laneCount - 1)) / tile.laneCount,
      );
      const tx = colX + 4 + tile.laneIndex * (tw + laneGap);
      const ty = gridTop + (tile.startMin - model.minMin) * ptPerMin + 1.5;
      const th = Math.max(14, (tile.endMin - tile.startMin) * ptPerMin - 3);
      if (tile.isSplit && tile.lanes.length > 0) {
        renderSplitTile(page, tile, tx, ty, tw, th, page.index, t, links);
        continue;
      }
      const tone = getClassicTone(tile.tone);
      const gt = getClassicTone(tile.groupTone);
      page.drawRect(tx, ty, tw, th, {
        fill: tone.bg,
        stroke: tone.border,
        lineWidth: 0.75,
        radius: tw < 48 ? 6 : 8,
      });
      const badge: TileBadge | null = tile.showGroupTag
        ? { text: tile.groupName, bg: gt.soft, border: gt.border, ink: gt.ink }
        : null;
      drawTileContent(
        page,
        tx,
        ty,
        tw,
        th,
        tile.kind,
        tile.activity,
        tile.prepIcon,
        tone,
        `${tile.startTime}–${tile.endTime}`,
        formatMinutes(tile.minutes, t.common.min),
        badge,
        true,
      );
      if (tile.planCardId !== undefined) {
        if (th >= 30 && tw >= 34) {
          drawPlanLinkIcon(page, tx + tw - 7.5, ty + th - 7.5, 7.5, tone.ink);
        } else if (th >= 20 && tw >= 20) {
          drawPlanLinkIcon(page, tx + tw - 6.5, ty + th - 6.5, 6.5, tone.ink);
        }
        links.push({
          timetablePageIndex: page.index,
          x: tx,
          y: ty,
          w: tw,
          h: th,
          planCardId: tile.planCardId,
        });
      }
    }
  });
}
