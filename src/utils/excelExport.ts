import { APPARATUS, DISCIPLINE_APPARATUS } from '../data/apparatus';
import { translations } from '../i18n/translations';
import type { AppState, Apparatus, Language, RoutineType } from '../types';
import { isDateInRange, normalizeDateRange, todayKey, type DateRange } from './dates';
import {
  buildChallengeRows,
  buildCompetitionRows,
  buildDailyLogRows,
  buildPlanRows,
  buildPrepRows,
  buildRoutineVaultGroups,
  buildRoutineVaultRows,
  buildSkillGroups,
  buildSkillRows,
  round,
} from './excelExportSheets';
import { trainingTime } from './stats';
import { buildWorkbook, quoteSheet, sanitizeSheetName, type Row, type Sheet } from './xlsxWriter';

export type { Cell, Row, Sheet } from './xlsxWriter';

/**
 * Kohei dataset exporter (.xlsx) built on `xlsxWriter.ts`.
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

export type ExcelDateRange = DateRange;

export interface ExcelExportInput {
  state: AppState;
  lang: Language;
  dateRange?: ExcelDateRange;
  sheets?: Partial<Record<ExcelSheetId, boolean>>;
}

/** Counts exported rows per sheet for the given period, used by `ExcelExportModal`. */
export function countExcelRecords(state: AppState, dateRange?: ExcelDateRange): Record<ExcelSheetId, number> {
  const range = normalizeDateRange(dateRange);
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
  const range = normalizeDateRange(dateRange);
  const want = (id: ExcelSheetId): boolean => (sheets === undefined ? true : Boolean(sheets[id]));

  const discipline = state.profile?.discipline ?? 'MAG';
  const category = state.profile?.category ?? 'SENIOR';
  const categoryLabel = discipline === 'MAG' && category === 'ALLIEVE' ? t.category.ALLIEVI : t.category[category];
  const apparatusList = DISCIPLINE_APPARATUS[discipline];
  const codeOf = (ap: Apparatus) => APPARATUS[ap].code[lang];
  const routinesById = new Map(state.routines.map((r) => [r.id, r]));
  const categoriesById = new Map(state.prepCategories.map((c) => [c.id, c]));

  // Sheet names (sanitized, unique, max 31 chars).
  const usedNames = new Set<string>();
  const sheetNames: Record<ExcelSheetId, string> = {
    summary: sanitizeSheetName(t.excel.sheets.summary.label, usedNames),
    routinesAndVaults: sanitizeSheetName(t.excel.sheets.routinesAndVaults.label, usedNames),
    skills: sanitizeSheetName(t.excel.sheets.skills.label, usedNames),
    dailyLogs: sanitizeSheetName(t.excel.sheets.dailyLogs.label, usedNames),
    prep: sanitizeSheetName(t.excel.sheets.prep.label, usedNames),
    plan: sanitizeSheetName(t.excel.sheets.plan.label, usedNames),
    challenges: sanitizeSheetName(t.excel.sheets.challenges.label, usedNames),
    competitions: sanitizeSheetName(t.excel.sheets.competitions.label, usedNames),
  };

  // ---- 2. Routines & Vaults (day-grouped) ----
  const rvGroups = buildRoutineVaultGroups(state, lang, range);
  const { rows: rvRows, footer: rvFooter, nailedSum: rvNailedSum, totalSum: rvTotalSum } =
    buildRoutineVaultRows(rvGroups, codeOf, t);
  const rvEndRow = rvRows.length + 1;

  // ---- 3. Skills (day-grouped) ----
  const skGroups = buildSkillGroups(state, lang, range);
  const { rows: skRows, footer: skFooter, nailedSum: skNailedSum, totalSum: skTotalSum } =
    buildSkillRows(skGroups, codeOf, t);
  const skEndRow = skRows.length + 1;

  // ---- 4. Daily logs ----
  const { rows: dailyRows, metasInRange } = buildDailyLogRows(state, range, codeOf, t);

  // ---- 5. Prep ----
  const { rows: prepRows, prepInRange, prepTotalMin } = buildPrepRows(state, range, lang, categoriesById, t);

  // ---- 6. Plan ----
  const planRows = buildPlanRows(state, range, lang, codeOf, categoriesById, t);

  // ---- 7. Challenges (Focus Challenges ONLY — never Focus Counters) ----
  const challengeRows = buildChallengeRows(state, range, t);

  // ---- 8. Competitions ----
  const { rows: compRows, meetsInRange } = buildCompetitionRows(state, range, codeOf, routinesById, t);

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
    : t.excel.report.allTime;

  const rvHitVal = rvTotalSum > 0 ? round(rvNailedSum / rvTotalSum, 4) : 0;
  const skHitVal = skTotalSum > 0 ? round(skNailedSum / skTotalSum, 4) : 0;

  const summaryRows: Row[] = [
    [{ text: t.excel.report.title, style: 'title' }],
    [{ text: t.excel.report.period, style: 'kpiLabel' }, periodRangeText, null],
    [{ text: t.excel.report.exported, style: 'kpiLabel' }, { date: todayKey() }, null],
    [],
    [{ text: t.excel.report.athleteProfile, style: 'section' }, { text: '', style: 'section' }, { text: '', style: 'section' }],
    [{ text: t.excel.report.athlete, style: 'kpiLabel' }, state.profile?.name ?? '—', null],
    [{ text: t.discipline.title, style: 'kpiLabel' }, t.discipline[discipline], null],
    [{ text: t.category.title, style: 'kpiLabel' }, categoryLabel, null],
    [],
    [{ text: t.excel.report.periodKpis, style: 'section' }, { text: '', style: 'section' }, { text: '', style: 'section' }],
    [{ text: t.excel.report.trainingDays, style: 'kpiLabel' }, { value: trainingDates.size, numFmt: 'int' }, t.excel.report.daysUnit],
    [
      { text: t.excel.report.totalDuration, style: 'kpiLabel' },
      includeDaily
        ? { formula: `SUM(${dailyRef}!B2:B${dailyEndRow})`, value: timeStats.total, numFmt: 'int' }
        : { value: timeStats.total, numFmt: 'int' },
      t.common.min,
    ],
    [
      { text: t.excel.report.routinesNailedPct, style: 'kpiLabel' },
      includeRv
        ? { formula: `IF(SUM(${rvRef}!G2:G${rvEndRow})>0,SUM(${rvRef}!F2:F${rvEndRow})/SUM(${rvRef}!G2:G${rvEndRow}),0)`, value: rvHitVal, numFmt: 'pct' }
        : { value: rvHitVal, numFmt: 'pct' },
      `${rvNailedSum}/${rvTotalSum}`,
    ],
    [
      { text: t.excel.report.skillsNailedPct, style: 'kpiLabel' },
      includeSk
        ? { formula: `IF(SUM(${skRef}!G2:G${skEndRow})>0,SUM(${skRef}!F2:F${skEndRow})/SUM(${skRef}!G2:G${skEndRow}),0)`, value: skHitVal, numFmt: 'pct' }
        : { value: skHitVal, numFmt: 'pct' },
      `${skNailedSum}/${skTotalSum}`,
    ],
    [],
    [{ text: t.excel.report.wellnessAvg, style: 'section' }, { text: '', style: 'section' }, { text: '', style: 'section' }],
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
    [{ text: t.excel.report.prepChallengesComp, style: 'section' }, { text: '', style: 'section' }, { text: '', style: 'section' }],
    [
      { text: t.excel.report.prepSessions, style: 'kpiLabel' },
      includePrep
        ? { formula: `COUNTA(${prepRef}!A2:A${prepEndRow})`, value: prepRows.length, numFmt: 'int' }
        : { value: prepRows.length, numFmt: 'int' },
      t.excel.report.sessionsUnit,
    ],
    [
      { text: t.excel.report.prepDuration, style: 'kpiLabel' },
      includePrep
        ? { formula: `SUM(${prepRef}!E2:E${prepEndRow})`, value: prepTotalMin, numFmt: 'int' }
        : { value: prepTotalMin, numFmt: 'int' },
      t.common.min,
    ],
    [
      { text: t.excel.report.challenges, style: 'kpiLabel' },
      includeChallenges
        ? { formula: `COUNTA(${chRef}!A2:A${chEndRow})`, value: challengeRows.length, numFmt: 'int' }
        : { value: challengeRows.length, numFmt: 'int' },
      t.excel.report.entriesUnit,
    ],
    [
      { text: t.excel.report.competitions, style: 'kpiLabel' },
      { value: meetsInRange.length, numFmt: 'int' },
      t.excel.report.meetsUnit,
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
        t.excel.cols.type,
        t.common.name,
        t.routineType.title,
        t.common.nailed,
        t.common.total,
        t.excel.cols.hitPct,
        t.excel.cols.avgExecution,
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
        t.excel.cols.code,
        t.skillsTab.difficulty,
        t.common.nailed,
        t.common.total,
        t.excel.cols.hitPct,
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
        t.excel.cols.durationMin,
        t.excel.cols.perApparatusMin,
        t.stats.energy,
        t.stats.satisfaction,
        t.stats.soreness,
        t.excel.cols.sorenessAreas,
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
        t.excel.cols.title,
        t.prep.mode,
        t.excel.cols.durationMin,
        t.excel.cols.completionPct,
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
        t.excel.cols.session,
        t.excel.cols.blockType,
        t.excel.cols.apparatusOrCategory,
        t.excel.cols.targetsSummary,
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
        t.excel.cols.title,
        t.focus.challengeMode,
        t.focus.rankingRule,
        t.excel.cols.standings,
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
        t.excel.cols.meet,
        t.common.location,
        t.excel.cols.context,
        t.common.apparatus,
        t.terms.routine,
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
