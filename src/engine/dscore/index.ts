import type { Category, Discipline, Routine, Skill, SkillOverride } from '../../types';
import { evaluateConnections } from './connections';
import {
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

export function calculateDScore(routine: Routine, skills: readonly Skill[], context: DScoreContext): DScoreResult {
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
