import { APPARATUS, DISCIPLINE_APPARATUS } from '../data/apparatus';
import { getCachedCopSkill } from '../data/copCatalog';
import { getGoldAvanzatoSkillById } from '../data/goldAvanzatoCatalog';
import { getGoldBaseSkillById } from '../data/goldBaseCatalog';
import { getSilverSkillById } from '../data/silverCatalog';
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
import { isDateInRange, normalizeDateRange, todayKey, type DateRange } from './dates';
import {
  computePrepCompletionPct,
  formatPrepDurationSeconds,
  formatPrepSet,
  formatPrepSetOutcome,
  isPrepSetMarked,
} from './prep';
import { fmt } from './search';
import { sorenessAreaLabel, trainingTime } from './stats';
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

const APPARATUS_ORDER: Record<Apparatus, number> = {
  FX: 0, PH: 1, SR: 2, VT: 3, PB: 4, HB: 5, UB: 6, SB: 7, BB: 8, MT: 9,
};

const round = (n: number, digits = 1): number => Math.round(n * 10 ** digits) / 10 ** digits;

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
      const skill =
        personalById.get(a.skillId) ??
        getCachedCopSkill(a.skillId) ??
        getSilverSkillById(a.skillId) ??
        getGoldBaseSkillById(a.skillId) ??
        getGoldAvanzatoSkillById(a.skillId);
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

function formatPrepExercises(items: PrepExerciseItem[], t: typeof translations.en): string | null {
  const parts: string[] = [];
  for (const item of items) {
    const detail: string[] = [];
    if (item.sets?.length) {
      detail.push(item.sets.map((set) => {
        const note = set.note?.trim() ? ` [${set.note.trim()}]` : '';
        if (!isPrepSetMarked(set)) return `${formatPrepSet(set)}${note}`;
        const mark = set.status === 'DONE' ? '✓' : set.status === 'FAILED' ? '✗' : t.prep.skipped;
        const outcome = formatPrepSetOutcome(set);
        const weight = set.actualWeightKg !== undefined ? set.actualWeightKg : set.weightKg;
        const weightStr = weight ? ` ${weight > 0 ? `+${weight}` : weight}kg` : '';
        const body = set.status === 'SKIPPED' ? mark : `${mark} ${outcome || formatPrepSet(set)}${weightStr}`.trim();
        return `${body}${note}`;
      }).join(', '));
      if (item.restAfterExerciseSeconds && item.restAfterExerciseSeconds > 0) {
        detail.push(fmt(t.excel.cols.afterRest, { n: item.restAfterExerciseSeconds }));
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
      t.terms.routine,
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
      ? m.sorenessAreas.map((area) => sorenessAreaLabel(area, t.areas)).join(', ')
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
      formatPrepExercises(l.items, t),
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
        const blockType = block.kind === 'APPARATUS' ? t.common.apparatus : t.nav.prep;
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
          block.done ? t.excel.cols.yes : t.excel.cols.no,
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
