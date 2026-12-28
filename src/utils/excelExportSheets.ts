import { APPARATUS } from '../data/apparatus';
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
  PrepCategory,
  PrepExerciseItem,
  PrepLog,
} from '../types';
import { skillLabel } from './attempts';
import { isDateInRange, type DateRange } from './dates';
import { formatDailyMetaNotesForExport } from './notes';
import {
  computePrepCompletionPct,
  formatPrepDurationSeconds,
  formatPrepSet,
  formatPrepSetOutcome,
  isPrepSetMarked,
} from './prep';
import { fmt } from './search';
import { sorenessAreaLabel } from './stats';
import type { Row } from './xlsxWriter';

/**
 * Day-grouping and per-sheet row builders used by `excelExport.ts`.
 */

const APPARATUS_ORDER: Record<Apparatus, number> = {
  FX: 0, PH: 1, SR: 2, VT: 3, PB: 4, HB: 5, UB: 6, SB: 7, BB: 8, MT: 9,
};

export const round = (n: number, digits = 1): number => Math.round(n * 10 ** digits) / 10 ** digits;

export interface RoutineVaultDayGroup {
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

export function buildRoutineVaultGroups(state: AppState, lang: Language, range?: DateRange): RoutineVaultDayGroup[] {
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

export interface SkillDayGroup {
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

export function buildSkillGroups(state: AppState, lang: Language, range?: DateRange): SkillDayGroup[] {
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

function formatEventTargetName(
  event: CompetitionEvent,
  routinesById: Map<string, { name: string }>,
  t: typeof translations.en,
): string | null {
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

export function buildRoutineVaultRows(
  groups: RoutineVaultDayGroup[],
  codeOf: (ap: Apparatus) => string,
  t: typeof translations.en,
): { rows: Row[]; footer: Row[]; nailedSum: number; totalSum: number } {
  let nailedSum = 0;
  let totalSum = 0;
  let execWeightedSum = 0;
  let execWeightedCount = 0;
  let stuckSum = 0;

  const rows: Row[] = groups.map((g, idx) => {
    const r = idx + 2;
    nailedSum += g.nailed;
    totalSum += g.total;
    execWeightedSum += g.execSum;
    execWeightedCount += g.execCount;
    stuckSum += g.stuckCount;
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

  const endRow = rows.length + 1;
  const totalRow = rows.length + 2;
  const footer: Row[] = rows.length > 0
    ? [[
        { text: t.common.total, style: 'totalLabel' },
        null,
        null,
        null,
        null,
        { formula: `SUM(F2:F${endRow})`, value: nailedSum, numFmt: 'int', bold: true },
        { formula: `SUM(G2:G${endRow})`, value: totalSum, numFmt: 'int', bold: true },
        { formula: `IF(G${totalRow}>0,F${totalRow}/G${totalRow},0)`, value: totalSum > 0 ? round(nailedSum / totalSum, 4) : 0, numFmt: 'pct', bold: true },
        execWeightedCount > 0
          ? { formula: `IF(COUNT(I2:I${endRow})>0,AVERAGE(I2:I${endRow}),0)`, value: round(execWeightedSum / execWeightedCount, 1), numFmt: 'dec1', bold: true }
          : null,
        { formula: `SUM(J2:J${endRow})`, value: stuckSum, numFmt: 'int', bold: true },
        null,
      ]]
    : [];

  return { rows, footer, nailedSum, totalSum };
}

export function buildSkillRows(
  groups: SkillDayGroup[],
  codeOf: (ap: Apparatus) => string,
  t: typeof translations.en,
): { rows: Row[]; footer: Row[]; nailedSum: number; totalSum: number } {
  let nailedSum = 0;
  let totalSum = 0;
  const rows: Row[] = groups.map((g, idx) => {
    const r = idx + 2;
    nailedSum += g.nailed;
    totalSum += g.total;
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

  const endRow = rows.length + 1;
  const totalRow = rows.length + 2;
  const footer: Row[] = rows.length > 0
    ? [[
        { text: t.common.total, style: 'totalLabel' },
        null,
        null,
        null,
        null,
        { formula: `SUM(F2:F${endRow})`, value: nailedSum, numFmt: 'int', bold: true },
        { formula: `SUM(G2:G${endRow})`, value: totalSum, numFmt: 'int', bold: true },
        { formula: `IF(G${totalRow}>0,F${totalRow}/G${totalRow},0)`, value: totalSum > 0 ? round(nailedSum / totalSum, 4) : 0, numFmt: 'pct', bold: true },
        null,
        null,
      ]]
    : [];

  return { rows, footer, nailedSum, totalSum };
}

export function buildDailyLogRows(
  state: AppState,
  range: DateRange | undefined,
  codeOf: (ap: Apparatus) => string,
  t: typeof translations.en,
): { rows: Row[]; metasInRange: AppState['dayMeta'] } {
  const metasInRange = state.dayMeta
    .filter((m) => isDateInRange(m.date, range))
    .sort((a, b) => a.date.localeCompare(b.date));

  const rows: Row[] = metasInRange.map((m) => {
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
      formatDailyMetaNotesForExport(m),
    ];
  });

  return { rows, metasInRange };
}

export function buildPrepRows(
  state: AppState,
  range: DateRange | undefined,
  lang: Language,
  categoriesById: Map<string, PrepCategory>,
  t: typeof translations.en,
): { rows: Row[]; prepInRange: PrepLog[]; prepTotalMin: number } {
  const prepInRange = state.prepLogs
    .filter((l) => isDateInRange(l.date, range))
    .sort((a, b) => a.date.localeCompare(b.date) || a.loggedAt.localeCompare(b.loggedAt));

  let prepTotalMin = 0;
  const rows: Row[] = prepInRange.map((l) => {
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

  return { rows, prepInRange, prepTotalMin };
}

export function buildPlanRows(
  state: AppState,
  range: DateRange | undefined,
  lang: Language,
  codeOf: (ap: Apparatus) => string,
  categoriesById: Map<string, PrepCategory>,
  t: typeof translations.en,
): Row[] {
  const rows: Row[] = [];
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
        rows.push([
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
  return rows;
}

export function buildChallengeRows(
  state: AppState,
  range: DateRange | undefined,
  t: typeof translations.en,
): Row[] {
  const challengesInRange = state.focusChallengeLogs
    .filter((l) => isDateInRange(l.date, range))
    .sort((a, b) => a.date.localeCompare(b.date) || a.loggedAt.localeCompare(b.loggedAt));

  const challengeModeLabel = (mode: typeof challengesInRange[number]['mode']) => {
    if (mode === 'TARGET_NUMBER') return t.focus.modeTarget;
    if (mode === 'TIMED') return t.focus.modeTimed;
    return t.focus.modeFixed;
  };

  return challengesInRange.map((ch) => {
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
}

export function buildCompetitionRows(
  state: AppState,
  range: DateRange | undefined,
  codeOf: (ap: Apparatus) => string,
  routinesById: Map<string, { name: string }>,
  t: typeof translations.en,
): { rows: Row[]; meetsInRange: AppState['competitions'] } {
  const meetsInRange = state.competitions
    .filter((c) => isDateInRange(c.date, range))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  const rows: Row[] = [];
  for (const meet of meetsInRange) {
    const sortedEvents = [...meet.events].sort((a, b) => APPARATUS_ORDER[a.apparatus] - APPARATUS_ORDER[b.apparatus]);
    for (const ev of sortedEvents) {
      const oneVault = ev.apparatus === 'VT' && ev.vaults?.length === 1 ? ev.vaults[0] : undefined;
      const dScore = ev.dScore ?? oneVault?.dScore;
      const eScore = ev.eScore ?? oneVault?.eScore;
      const nd = ev.neutralDeduction ?? oneVault?.neutralDeduction;
      rows.push([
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
  return { rows, meetsInRange };
}
