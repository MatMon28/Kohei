import type {
  Apparatus,
  Category,
  CompetitionTrack,
  DifficultyLetter,
  Discipline,
  GamGoldLevel,
  GamSilverLevel,
  GoldLevelId,
  GoldProgram,
  Routine,
  RoutineDScoreOverrides,
  SilverLevelId,
  Skill,
  SkillOverride,
} from '../../types';
import { evaluateConnections } from './connections';
import {
  LETTER_VALUE,
  round3,
  type DScoreWarningCode,
  type FgiDeduction,
  type FgiDeductionCode,
  type FgiDScoreMeta,
  type SilverCompositionSummary,
  type SilverDeduction,
  type SilverDeductionCode,
} from './constants';
import { calculateEccellenzaDScore } from './eccellenza';
import { evaluateElementGroups, type ElementGroupEval } from './elementGroups';
import { calculateGamGoldDScore } from './gamGold';
import { calculateGamSilverDScore } from './gamSilver';
import { calculateGoldAvanzatoDScore, computeCompetitionAllAround } from './goldAvanzato';
import { calculateGoldBaseDScore } from './goldBase';
import { selectCountingSlots } from './selection';
import { calculateSilverDScore } from './silver';
import { calculateVaultDScore, validateTwoVaults } from './vault';

export {
  calculateEccellenzaDScore,
  calculateGamGoldDScore,
  calculateGamSilverDScore,
  calculateGoldAvanzatoDScore,
  calculateGoldBaseDScore,
  calculateSilverDScore,
  computeCompetitionAllAround,
  validateTwoVaults,
  type DScoreWarningCode,
  type FgiDeduction,
  type FgiDeductionCode,
  type FgiDScoreMeta,
  type SilverCompositionSummary,
  type SilverDeduction,
  type SilverDeductionCode,
};

export interface DScoreContext {
  discipline: Discipline;
  category: Category;
  overrides?: SkillOverride[];
  hasFall?: boolean;
  stuckLanding?: boolean;
}

export interface DScoreBreakdownLine {
  slotId: string;
  skillId: string;
  counted: boolean;
  difficultyValue: number | null;
  connectionValue: number;
  autoConnectionBonus: number;
  effectiveConnectionBonus: number;
  excludedReason?: string;
}

export interface DScoreComponentSummary {
  difficultyValueTotal: number;
  countedCount: number;
  maxCounted: number;
  elementGroupTotal: number;
  elementGroups: ElementGroupEval[];
  dismountBonus: number;
  connectionTotal: number;
  seriesBonusTotal: number;
}

export interface DScoreResult {
  status: 'NOT_IMPLEMENTED' | 'OK';
  total: number | null;
  components?: DScoreComponentSummary;
  manualConnectionTotal: number;
  breakdown: DScoreBreakdownLine[];
  warnings: DScoreWarningCode[];
  silverComposition?: SilverCompositionSummary;
  silverDeductions?: SilverDeduction[];
  fgiMeta?: FgiDScoreMeta;
  fgiDeductions?: FgiDeduction[];
}

const skillMapCache = new WeakMap<readonly Skill[], ReadonlyMap<string, Skill>>();

export function getSkillMap(skills: readonly Skill[]): ReadonlyMap<string, Skill> {
  let map = skillMapCache.get(skills);
  if (!map) {
    map = new Map(skills.map((skill) => [skill.id, skill]));
    skillMapCache.set(skills, map);
  }
  return map;
}

export const DSCORE_ENGINE_VERSION = 'cop-2025-2028-v1';

export interface ScoreCoherenceState {
  totalIncoherent: boolean;
  egIncoherent: boolean;
}

export interface ScoringSystemTarget {
  discipline: Discipline;
  category: Category;
  track: CompetitionTrack;
  apparatus: Apparatus;
  silverLevel?: SilverLevelId;
  goldProgram?: GoldProgram;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
}

export function normalizeDScoreOverrides(
  overrides: RoutineDScoreOverrides | undefined,
): RoutineDScoreOverrides | undefined {
  if (!overrides) return undefined;
  const next: RoutineDScoreOverrides = {};
  if (overrides.dv !== undefined) next.dv = overrides.dv;
  if (overrides.eg !== undefined) next.eg = overrides.eg;
  if (overrides.cv !== undefined) next.cv = overrides.cv;
  if (overrides.bonus !== undefined) next.bonus = overrides.bonus;
  if (overrides.vault1 !== undefined) next.vault1 = overrides.vault1;
  if (overrides.vault2 !== undefined) next.vault2 = overrides.vault2;
  if (overrides.elementGroups) {
    const groups: Partial<Record<1 | 2 | 3 | 4, number>> = {};
    let hasGroup = false;
    for (const key of [1, 2, 3, 4] as const) {
      const value = overrides.elementGroups[key];
      if (value !== undefined) {
        groups[key] = value;
        hasGroup = true;
      }
    }
    if (hasGroup) next.elementGroups = groups;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

export function hasAnyScoreOverride(
  routine: Pick<Routine, 'useManualDScore' | 'manualDScore' | 'dScoreOverrides'>,
): boolean {
  if (routine.useManualDScore && routine.manualDScore !== undefined) return true;
  return normalizeDScoreOverrides(routine.dScoreOverrides) !== undefined;
}

export function resolveScoreTileCoherence(
  routine: Pick<Routine, 'useManualDScore' | 'manualDScore' | 'dScoreOverrides'>,
  effectiveResult: DScoreResult,
): ScoreCoherenceState {
  const manualTotal = routine.useManualDScore ? routine.manualDScore : undefined;
  const totalIncoherent =
    manualTotal !== undefined &&
    (effectiveResult.total === null || round3(manualTotal) !== round3(effectiveResult.total));
  const egOverride = routine.dScoreOverrides?.eg;
  const groups = effectiveResult.components?.elementGroups ?? [];
  const egIncoherent =
    egOverride !== undefined &&
    groups.length > 0 &&
    round3(groups.reduce((sum, group) => sum + group.awarded, 0)) !== round3(egOverride);
  return { totalIncoherent, egIncoherent };
}

const GAM_GOLD_MAX_COP_LETTER: Record<Exclude<GamGoldLevel, 'A1'>, DifficultyLetter> = {
  A2: 'B',
  A3: 'C',
  A4: 'D',
  A5: 'E',
  A6: 'F',
};

function isSkillWithinMaxLetter(
  skill: Pick<Skill, 'difficultyLetter' | 'difficultyValue'>,
  maxLetter: DifficultyLetter,
): boolean {
  const maxValue = LETTER_VALUE[maxLetter];
  if (skill.difficultyLetter) {
    return LETTER_VALUE[skill.difficultyLetter] <= maxValue + 1e-9;
  }
  if (skill.difficultyValue !== undefined) {
    return skill.difficultyValue <= maxValue + 1e-9;
  }
  return true;
}

function isEccellenzaLevelId(id?: SilverLevelId): boolean {
  return Boolean(id?.startsWith('LE'));
}

function isCopSkillAllowedForGamGoldLevel(
  skill: Pick<Skill, 'difficultyLetter' | 'difficultyValue'>,
  level: GamGoldLevel,
): boolean {
  if (level === 'A1') return false;
  return isSkillWithinMaxLetter(skill, GAM_GOLD_MAX_COP_LETTER[level]);
}

function isCopSkillAllowedForGamSilverLevel(
  skill: Pick<Skill, 'apparatus' | 'difficultyLetter' | 'difficultyValue'>,
  level: GamSilverLevel,
): boolean {
  if (level === 'LA') return false;
  if (level === 'LB' || level === 'LC') {
    if (skill.apparatus === 'PH' || skill.apparatus === 'VT' || skill.apparatus === 'MT' || skill.apparatus === 'SR') {
      return false;
    }
    return isSkillWithinMaxLetter(skill, level === 'LB' ? 'A' : 'B');
  }
  // ECCELLENZA: max C on non-VT, VT <= 3.2
  if (skill.apparatus === 'VT') {
    return skill.difficultyValue === undefined || skill.difficultyValue <= 3.2 + 1e-9;
  }
  if (skill.apparatus === 'MT') return false;
  return isSkillWithinMaxLetter(skill, 'C');
}

function isSkillCompatibleWithTarget(skill: Skill, target: ScoringSystemTarget): boolean {
  if (skill.source === 'CUSTOM') return true;

  const { discipline, category, track, silverLevel, goldProgram, gamGoldLevel, gamSilverLevel } = target;

  if (discipline === 'WAG' && track === 'SILVER' && !isEccellenzaLevelId(silverLevel)) {
    return skill.source === 'FGI_SILVER_2026';
  }
  if (discipline === 'WAG' && track === 'GOLD' && category === 'ALLIEVE' && goldProgram === 'BASE') {
    return skill.source === 'FGI_GOLD_BASE_2026';
  }
  if (discipline === 'WAG' && track === 'GOLD' && category === 'ALLIEVE' && goldProgram === 'AVANZATO') {
    return skill.source === 'FGI_GOLD_AVANZATO_2026';
  }
  if (discipline === 'MAG' && track === 'GOLD' && gamGoldLevel === 'A1') {
    return skill.source === 'FGI_GAM_GOLD_2026' && skill.gamMeta?.program === 'GOLD_A1';
  }
  if (discipline === 'MAG' && track === 'GOLD' && gamGoldLevel && gamGoldLevel !== 'A1' && gamGoldLevel !== 'A6') {
    return (
      skill.source === 'FGI_GAM_GOLD_2026' ||
      (skill.source === 'COP_2025_2028' && isCopSkillAllowedForGamGoldLevel(skill, gamGoldLevel))
    );
  }
  if (discipline === 'MAG' && track === 'SILVER' && gamSilverLevel && gamSilverLevel !== 'ECCELLENZA') {
    return (
      skill.source === 'FGI_GAM_SILVER_2026' ||
      (skill.source === 'COP_2025_2028' && isCopSkillAllowedForGamSilverLevel(skill, gamSilverLevel))
    );
  }

  if (skill.source !== 'COP_2025_2028') return false;
  if (discipline === 'MAG' && track === 'SILVER' && gamSilverLevel === 'ECCELLENZA') {
    return isCopSkillAllowedForGamSilverLevel(skill, 'ECCELLENZA');
  }
  if (discipline === 'MAG' && track === 'GOLD' && gamGoldLevel === 'A6') {
    return isCopSkillAllowedForGamGoldLevel(skill, 'A6');
  }
  return true;
}

export function partitionCompatibleSlots<T extends { skillId: string }>(
  slots: readonly T[],
  resolveSkill: (id: string) => Skill | undefined,
  target: ScoringSystemTarget,
): { compatible: T[]; incompatibleCount: number } {
  const compatible: T[] = [];
  let incompatibleCount = 0;
  for (const slot of slots) {
    const skill = resolveSkill(slot.skillId);
    if (skill && isSkillCompatibleWithTarget(skill, target)) {
      compatible.push(slot);
    } else {
      incompatibleCount += 1;
    }
  }
  return { compatible, incompatibleCount };
}

function applyRoutineDScoreOverrides(routine: Routine, base: DScoreResult): DScoreResult {
  const ov = normalizeDScoreOverrides(routine.dScoreOverrides);
  if (!ov) return base;

  const isPairVault = base.silverComposition?.vault1D !== undefined || base.fgiMeta?.vault1D !== undefined;
  if (isPairVault) {
    if (ov.vault1 === undefined && ov.vault2 === undefined) return base;
    const baseV1 = base.silverComposition?.vault1D ?? base.fgiMeta?.vault1D ?? null;
    const baseV2 = base.silverComposition?.vault2D ?? base.fgiMeta?.vault2D ?? null;
    const v1 = ov.vault1 ?? baseV1;
    const v2 = ov.vault2 ?? baseV2;
    const vtBonus = base.fgiMeta?.vtBonusAwarded ? 0.5 : 0;
    const isSingleGamVault =
      (base.fgiMeta?.program === 'GAM_SILVER_FREE' && routine.apparatus === 'VT') ||
      (base.fgiMeta?.program === 'GAM_GOLD_FREE' &&
        routine.apparatus === 'VT' &&
        routine.gamGoldLevel !== 'A5' &&
        routine.gamGoldLevel !== 'A6');

    let total: number | null;
    if (isSingleGamVault) {
      total = v1 != null ? round3(v1 + vtBonus) : null;
    } else if (v1 != null && v2 != null) {
      total = round3((v1 + v2) / 2 + vtBonus);
    } else if (v1 != null) {
      total = round3(v1);
    } else if (v2 != null) {
      total = round3(v2);
    } else {
      total = null;
    }

    return {
      ...base,
      total,
      silverComposition: base.silverComposition
        ? { ...base.silverComposition, vault1D: v1, vault2D: v2 }
        : undefined,
      fgiMeta: base.fgiMeta ? { ...base.fgiMeta, vault1D: v1, vault2D: v2 } : undefined,
    };
  }

  if (!base.components) return base;
  const components = base.components;
  const nextGroups: ElementGroupEval[] = components.elementGroups.map((group) => {
    const key = group.group as 1 | 2 | 3 | 4;
    const groupOverride = ov.elementGroups?.[key];
    if (groupOverride === undefined) return group;
    return {
      ...group,
      awarded: groupOverride,
      satisfied: groupOverride > 0,
    };
  });
  const sumGroups = round3(nextGroups.reduce((sum, group) => sum + group.awarded, 0));
  const dv = ov.dv ?? components.difficultyValueTotal;
  const eg = ov.eg ?? (nextGroups.length > 0 ? sumGroups : components.elementGroupTotal);
  const deductionsSum = round3((base.fgiDeductions ?? []).reduce((sum, deduction) => sum + deduction.penalty, 0));
  const program = base.fgiMeta?.program;

  if (program?.startsWith('GAM_') && base.fgiMeta) {
    if (
      ov.dv === undefined &&
      ov.eg === undefined &&
      ov.cv === undefined &&
      ov.bonus === undefined &&
      !ov.elementGroups
    ) {
      return base;
    }
    const baseBonus = base.fgiMeta.gamBonusTotal ?? 0;
    const baseRawCv = Math.max(0, round3(components.connectionTotal - baseBonus));
    const nextRawCv = ov.cv ?? baseRawCv;
    const nextBonus = ov.bonus ?? baseBonus;
    let total: number;
    if (program === 'GAM_GOLD_A1') {
      const baseStart = base.total !== null ? round3(base.total + deductionsSum - baseBonus) : 15;
      const startVal = ov.dv ?? baseStart;
      total = Math.max(0, round3(startVal + nextBonus - deductionsSum));
    } else {
      total = Math.max(0, round3(dv + eg + components.dismountBonus + nextRawCv + nextBonus - deductionsSum));
    }
    return {
      ...base,
      total,
      components: {
        ...components,
        difficultyValueTotal: dv,
        elementGroupTotal: eg,
        elementGroups: nextGroups,
        connectionTotal: round3(nextRawCv + nextBonus),
      },
      fgiMeta: {
        ...base.fgiMeta,
        gamVeTotal: dv,
        gamBonusTotal: nextBonus,
      },
    };
  }

  if (program === 'GOLD_AVANZATO' && base.fgiMeta) {
    if (ov.dv === undefined && ov.eg === undefined && ov.bonus === undefined && !ov.elementGroups) {
      return base;
    }
    const ec = ov.eg ?? (base.fgiMeta.ecTotal ?? 0);
    const extraBonus =
      ov.bonus ??
      round3((base.fgiMeta.sbLinkBonus ?? 0) + (base.fgiMeta.l5CrBonus ?? 0) + (base.fgiMeta.l5CvBonus ?? 0));
    const total = Math.max(0, round3(dv + ec + extraBonus - deductionsSum));
    return {
      ...base,
      total,
      components: {
        ...components,
        difficultyValueTotal: dv,
        elementGroupTotal: ec,
      },
      fgiMeta: {
        ...base.fgiMeta,
        ecTotal: ec,
      },
    };
  }

  if (ov.dv === undefined && ov.eg === undefined && ov.cv === undefined && !ov.elementGroups) {
    return base;
  }

  const cv = ov.cv ?? round3(components.connectionTotal + components.seriesBonusTotal);
  const total =
    program === 'ECCELLENZA'
      ? Math.max(0, round3(dv + eg + components.dismountBonus + cv - deductionsSum))
      : round3(dv + eg + components.dismountBonus + cv);

  return {
    ...base,
    total,
    components: {
      ...components,
      difficultyValueTotal: dv,
      elementGroupTotal: eg,
      elementGroups: nextGroups,
      connectionTotal: ov.cv !== undefined ? cv : components.connectionTotal,
      seriesBonusTotal: ov.cv !== undefined ? 0 : components.seriesBonusTotal,
    },
  };
}

function calculateBaseDScore(routine: Routine, skills: readonly Skill[], context: DScoreContext): DScoreResult {
  if (routine.discipline === 'MAG') {
    if (routine.track === 'SILVER' || Boolean(routine.gamSilverLevel)) {
      return calculateGamSilverDScore(routine, skills, context);
    }
    if ((routine.track ?? 'GOLD') === 'GOLD' && Boolean(routine.gamGoldLevel)) {
      return calculateGamGoldDScore(routine, skills, context);
    }
  }

  if (routine.track === 'SILVER' && routine.discipline === 'WAG') {
    if (routine.silverLevel?.startsWith('LE')) {
      return calculateEccellenzaDScore(routine, skills, context);
    }
    return calculateSilverDScore(routine, skills, context);
  }

  if (routine.discipline === 'WAG' && routine.category === 'ALLIEVE') {
    if (routine.goldProgram === 'BASE' || routine.goldLevel?.startsWith('BASE_')) {
      return calculateGoldBaseDScore(routine, skills, context);
    }
    if (routine.goldProgram === 'AVANZATO' || routine.goldLevel?.startsWith('AVANZATO_')) {
      return calculateGoldAvanzatoDScore(routine, skills, context);
    }
  }

  if (routine.isVault || routine.apparatus === 'VT') {
    return calculateVaultDScore(routine, skills, context);
  }

  if (routine.slots.length === 0) {
    return {
      status: 'OK',
      total: null,
      components: {
        difficultyValueTotal: 0,
        countedCount: 0,
        maxCounted: 8,
        elementGroupTotal: 0,
        elementGroups: [1, 2, 3, 4].map((group) => ({ group, satisfied: false, awarded: 0 })),
        dismountBonus: 0,
        connectionTotal: 0,
        seriesBonusTotal: 0,
      },
      manualConnectionTotal: 0,
      breakdown: [],
      warnings: [],
    };
  }

  const byId = getSkillMap(skills);
  const { resolved, warnings: selWarnings } = selectCountingSlots(
    routine,
    byId,
    context.discipline,
    context.category,
    context.overrides,
  );
  const { elementGroups, elementGroupTotal, dismountBonus, warnings: egWarnings } = evaluateElementGroups(
    context.discipline,
    context.category,
    routine.apparatus,
    resolved,
    context.hasFall,
    context.stuckLanding,
  );
  const { autoBySlot, effectiveBySlot, connectionTotal, manualConnectionTotal, seriesBonusTotal } = evaluateConnections(
    context.discipline,
    routine.apparatus,
    resolved,
    context.hasFall,
  );

  const countedLines = resolved.filter((item) => item.counted && item.effectiveDV !== null);
  const difficultyValueTotal = round3(countedLines.reduce((sum, item) => sum + (item.effectiveDV ?? 0), 0));
  const total = round3(difficultyValueTotal + elementGroupTotal + dismountBonus + connectionTotal + seriesBonusTotal);

  const breakdown: DScoreBreakdownLine[] = resolved.map((item, i) => ({
    slotId: item.slot.slotId,
    skillId: item.slot.skillId,
    counted: item.counted,
    difficultyValue: item.effectiveDV,
    connectionValue: effectiveBySlot[i],
    autoConnectionBonus: autoBySlot[i],
    effectiveConnectionBonus: effectiveBySlot[i],
    excludedReason: item.excludedReason,
  }));

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal,
      countedCount: countedLines.length,
      maxCounted: 8,
      elementGroupTotal,
      elementGroups,
      dismountBonus,
      connectionTotal,
      seriesBonusTotal,
    },
    manualConnectionTotal,
    breakdown,
    warnings: [...new Set([...selWarnings, ...egWarnings])],
  };
}

export function calculateDScore(routine: Routine, skills: readonly Skill[], context: DScoreContext): DScoreResult {
  const base = calculateBaseDScore(routine, skills, context);
  return applyRoutineDScoreOverrides(routine, base);
}

/** The D-score shown in the UI: honors explicit `useManualDScore` override when enabled, else engine total. */
export function effectiveDScore(routine: Routine, skills: readonly Skill[], context: DScoreContext): number | undefined {
  if (routine.useManualDScore && routine.manualDScore !== undefined) return routine.manualDScore;
  const result = calculateDScore(routine, skills, context);
  return result.status === 'OK' && result.total !== null ? result.total : routine.manualDScore;
}

/**
 * Computes the effective D-score for a competed meet event.
 * When `useManualDScore` is enabled on a slotted routine and overrides or a fall apply,
 * adjusts `manualDScore` by the engine delta between baseline and overridden evaluation.
 */
export function computeMeetRoutineDScore(
  routine: Routine,
  skills: readonly Skill[],
  overrides: SkillOverride[],
  fallCount: number,
): number | undefined {
  const ctx: DScoreContext = {
    discipline: routine.discipline,
    category: routine.category,
    overrides,
    hasFall: fallCount > 0,
  };
  if (routine.useManualDScore && routine.manualDScore !== undefined) {
    if ((overrides.length === 0 && fallCount === 0) || routine.slots.length === 0) {
      return routine.manualDScore;
    }
    const baseTotal = calculateDScore(routine, skills, {
      discipline: routine.discipline,
      category: routine.category,
    }).total;
    const overriddenTotal = calculateDScore(routine, skills, ctx).total;
    if (baseTotal !== null && overriddenTotal !== null) {
      return Math.max(0, round3(routine.manualDScore + (overriddenTotal - baseTotal)));
    }
    return routine.manualDScore;
  }
  if (overrides.length === 0 && fallCount === 0) return effectiveDScore(routine, skills, ctx);
  return calculateDScore(routine, skills, ctx).total ?? routine.manualDScore;
}
