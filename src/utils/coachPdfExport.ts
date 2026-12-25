import type { Translations } from '../i18n/translations';
import type { AppState, Language } from '../types';
import {
  baseMid,
  CONTENT_H,
  CONTENT_TOP,
  CONTENT_W,
  dateLabelFor,
  drawFooter,
  drawTimetableHeader,
  fillCanvas,
  MARGIN_X,
  type PendingLink,
} from './coachPdfLayout';
import { buildCoachPdfModel, type CoachPdfExportOptions } from './coachPdfModel';
import { renderPlanPages } from './coachPdfPlanCards';
import { renderTimetablePage } from './coachPdfTimetable';
import { CLASSIC_LIGHT_PALETTE } from './coachPdfVectors';
import {
  A4_LANDSCAPE_HEIGHT,
  A4_LANDSCAPE_WIDTH,
  PdfDocument,
  type PdfLinkTarget,
} from './pdfWriter';
import { weekStartOf } from './planning';

export function coachSchedulePdfFilename(
  options: Pick<CoachPdfExportOptions, 'mode' | 'date' | 'hideDate'>,
  mondayFirst: boolean,
  athleteName?: string,
): string {
  const slug = athleteName
    ? athleteName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
    : '';
  const prefix = slug ? `kohei_plan_${slug}` : 'kohei_schedule';
  if (options.mode === 'DAY') {
    return `${prefix}_${options.hideDate ? 'generic' : options.date}.pdf`;
  }
  return `${prefix}_week_${options.hideDate ? 'generic' : weekStartOf(options.date, mondayFirst)}.pdf`;
}

export function buildCoachSchedulePdf(
  state: AppState,
  lang: Language,
  t: Translations,
  options: CoachPdfExportOptions,
): Blob {
  const model = buildCoachPdfModel(state, lang, t, options);
  const doc = new PdfDocument();
  const pendingLinks: PendingLink[] = [];
  const destMap = new Map<string, PdfLinkTarget>();
  const dateText = options.hideDate
    ? null
    : dateLabelFor(model.mode, model.date, model.weekStart, model.weekEnd, lang);

  if (model.timetablePages.length === 0) {
    const page = doc.addPage(A4_LANDSCAPE_WIDTH, A4_LANDSCAPE_HEIGHT);
    fillCanvas(page);
    drawTimetableHeader(page, dateText, []);
    page.drawRect(MARGIN_X, CONTENT_TOP, CONTENT_W, CONTENT_H, {
      fill: CLASSIC_LIGHT_PALETTE.card,
      stroke: CLASSIC_LIGHT_PALETTE.border,
      lineWidth: 0.75,
      radius: 12,
    });
    page.drawText(
      t.coach.pdf.summaryNoRotations,
      A4_LANDSCAPE_WIDTH / 2,
      baseMid(CONTENT_TOP, CONTENT_H, 10),
      {
        font: 'regular',
        size: 10,
        color: CLASSIC_LIGHT_PALETTE.muted,
        align: 'center',
        maxWidth: CONTENT_W - 40,
      },
    );
  } else {
    for (const pm of model.timetablePages) {
      renderTimetablePage(doc, pm, dateText, t, pendingLinks);
    }
  }

  renderPlanPages(
    doc,
    model.planCards,
    model.mode,
    dateText,
    options.hideDate,
    model.timetablePages.length,
    lang,
    t,
    destMap,
  );

  for (const link of pendingLinks) {
    const dest = destMap.get(link.planCardId);
    if (dest) {
      doc
        .getPage(link.timetablePageIndex)
        .addInternalLink(link.x, link.y, link.w, link.h, dest);
    }
  }

  const total = doc.getPageCount();
  for (let i = 0; i < total; i += 1) {
    drawFooter(doc.getPage(i), i, total, t);
  }
  return doc.toBlob();
}
