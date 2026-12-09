import type { Routine, RoutineSlot, SilverLevelId, SilverSkillMeta, Skill, SkillOverrideStatus } from '../../types';
import {
  round3,
  type DScoreWarningCode,
  type SilverCompositionSummary,
  type SilverDeduction,
} from './constants';
import { getSkillMap, type DScoreBreakdownLine, type DScoreContext, type DScoreResult } from './index';

interface ResolvedSilverSlot {
  slot: RoutineSlot;
  index: number;
  skill?: Skill;
  effectiveDV: number | null;
  row?: SilverSkillMeta['row'];
  role: SilverSkillMeta['role'];
  overrideStatus: SkillOverrideStatus;
  excludedReason?: string;
  counted: boolean;
}

function inferMaxDScore(silverLevel: SilverLevelId | undefined, slots: readonly ResolvedSilverSlot[]): number {
  if (silverLevel) {
    return silverLevel.endsWith('_AVANZATO') ? 9.0 : 6.0;
  }
  const hasColB = slots.some((item) => item.skill?.silverMeta?.column === 'B');
  return hasColB ? 9.0 : 6.0;
}

function fallbackRole(apparatus: Routine['apparatus'], skill: Skill | undefined): SilverSkillMeta['role'] {
  if (apparatus === 'VT') return 'VAULT';
  if (apparatus === 'UB') return skill?.isDismount ? 'DISMOUNT' : 'ELEMENT';
  if (apparatus === 'BB') {
    if (skill?.isDismount) return 'DISMOUNT';
    return skill?.copMeta?.category === 'DANCE' ? 'ARTISTIC' : 'ACRO';
  }
  return skill?.copMeta?.category === 'DANCE' ? 'ARTISTIC' : 'ACRO';
}

function fallbackRow(apparatus: Routine['apparatus'], skill: Skill | undefined): SilverSkillMeta['row'] | undefined {
  if (skill?.silverMeta?.row !== undefined) return skill.silverMeta.row;
  if ((apparatus === 'UB' || apparatus === 'BB') && skill?.isDismount) return 6;
  return undefined;
}

function resolveSilverSlots(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
  warnings: Set<DScoreWarningCode>,
): ResolvedSilverSlot[] {
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);
  const isVault = routine.isVault || routine.apparatus === 'VT';

  return sortedSlots.map((slot, index) => {
    const skill = skillsById.get(slot.skillId);
    const override = overrideMap.get(slot.slotId);
    const overrideStatus: SkillOverrideStatus = override?.status ?? 'CREDITED';
    const role = skill?.silverMeta?.role ?? fallbackRole(routine.apparatus, skill);
    const row = fallbackRow(routine.apparatus, skill);

    if (!skill) {
      warnings.add('MISSING_SKILL_REF');
      return {
        slot, index, skill: undefined, effectiveDV: null, row, role, overrideStatus,
        excludedReason: 'MISSING_SKILL_REF', counted: false,
      };
    }

    if (overrideStatus === 'NOT_RECOGNIZED' || overrideStatus === 'NOT_EXECUTED') {
      return {
        slot, index, skill, effectiveDV: null, row, role, overrideStatus,
        excludedReason: overrideStatus, counted: false,
      };
    }

    const defaultVal = isVault
      ? (skill.silverMeta?.column === 'B' ? 9.0 : 6.0)
      : (skill.silverMeta?.column === 'B' ? 1.5 : 1.0);
    const effectiveDV = skill.difficultyValue ?? defaultVal;

    return {
      slot, index, skill, effectiveDV, row, role, overrideStatus, counted: false,
    };
  });
}

function deduplicateByRow(
  resolved: ResolvedSilverSlot[],
  warnings: Set<DScoreWarningCode>,
): void {
  const byRow = new Map<number, ResolvedSilverSlot[]>();
  const bySkillId = new Map<string, ResolvedSilverSlot[]>();

  for (const item of resolved) {
    if (item.excludedReason || item.effectiveDV === null) continue;
    if (item.row !== undefined) {
      const list = byRow.get(item.row) ?? [];
      list.push(item);
      byRow.set(item.row, list);
    } else {
      const list = bySkillId.get(item.slot.skillId) ?? [];
      list.push(item);
      bySkillId.set(item.slot.skillId, list);
    }
  }

  const dedupeGroup = (group: ResolvedSilverSlot[]) => {
    if (group.length <= 1) return;
    const sorted = [...group].sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
    warnings.add('SILVER_DUPLICATE_ROW');
    for (const duplicate of sorted.slice(1)) {
      duplicate.excludedReason = 'SILVER_DUPLICATE_ROW';
    }
  };

  for (const group of byRow.values()) dedupeGroup(group);
  for (const group of bySkillId.values()) dedupeGroup(group);
}

function toBreakdown(resolved: readonly ResolvedSilverSlot[]): DScoreBreakdownLine[] {
  return resolved.map((item) => ({
    slotId: item.slot.slotId,
    skillId: item.slot.skillId,
    counted: item.counted,
    difficultyValue: item.effectiveDV,
    connectionValue: 0,
    autoConnectionBonus: 0,
    effectiveConnectionBonus: 0,
    excludedReason: item.excludedReason,
  }));
}

function calculateSilverVaultDScore(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  const warnings = new Set<DScoreWarningCode>();
  const resolved = resolveSilverSlots(routine, skillsById, context, warnings);
  const maxDScore = inferMaxDScore(routine.silverLevel, resolved);

  if (routine.slots.length === 0) {
    return {
      status: 'OK',
      total: null,
      components: {
        difficultyValueTotal: 0,
        countedCount: 0,
        maxCounted: 2,
        elementGroupTotal: 0,
        elementGroups: [],
        dismountBonus: 0,
        connectionTotal: 0,
        seriesBonusTotal: 0,
      },
      manualConnectionTotal: 0,
      breakdown: [],
      warnings: [],
      silverComposition: {
        countedCells: 0,
        maxCells: 2,
        maxDScore,
        vault1D: null,
        vault2D: null,
      },
      silverDeductions: [],
    };
  }

  deduplicateByRow(resolved, warnings);

  let vault1: ResolvedSilverSlot | undefined;
  let vault2: ResolvedSilverSlot | undefined;
  const unpositioned: ResolvedSilverSlot[] = [];

  for (const item of resolved) {
    if (item.excludedReason || item.effectiveDV === null) continue;
    if (item.row === 1 && !vault1) {
      vault1 = item;
    } else if (item.row === 2 && !vault2) {
      vault2 = item;
    } else {
      unpositioned.push(item);
    }
  }

  for (const item of unpositioned) {
    if (!vault1) {
      vault1 = item;
    } else if (!vault2) {
      vault2 = item;
    } else {
      item.excludedReason = 'SILVER_COMPOSITION_CAP';
      warnings.add('SILVER_COMPOSITION_CAP');
    }
  }

  if (vault1) vault1.counted = true;
  if (vault2) vault2.counted = true;

  const vault1D = vault1?.effectiveDV ?? null;
  const vault2D = vault2?.effectiveDV ?? null;
  const countedCells = (vault1 ? 1 : 0) + (vault2 ? 1 : 0);

  let total: number;
  if (vault1D !== null && vault2D !== null) {
    total = round3((vault1D + vault2D) / 2);
  } else if (vault1D !== null) {
    total = vault1D;
    warnings.add('SILVER_VAULT_NEEDS_TWO');
  } else if (vault2D !== null) {
    total = vault2D;
    warnings.add('SILVER_VAULT_NEEDS_TWO');
  } else {
    total = 0;
  }

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: total,
      countedCount: countedCells,
      maxCounted: 2,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: 0,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown: toBreakdown(resolved),
    warnings: [...warnings],
    silverComposition: {
      countedCells,
      maxCells: 2,
      maxDScore,
      vault1D,
      vault2D,
    },
    silverDeductions: [],
  };
}

function selectTopWithCap(
  candidates: ResolvedSilverSlot[],
  limit: number,
  warnings: Set<DScoreWarningCode>,
): number {
  const sorted = [...candidates].sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
  let counted = 0;
  for (const item of sorted) {
    if (counted < limit) {
      item.counted = true;
      counted += 1;
    } else {
      item.excludedReason = 'SILVER_COMPOSITION_CAP';
      warnings.add('SILVER_COMPOSITION_CAP');
    }
  }
  return counted;
}

export function calculateSilverDScore(
  routine: Routine,
  skills: readonly Skill[],
  context: DScoreContext,
): DScoreResult {
  const byId = getSkillMap(skills);

  if (routine.isVault || routine.apparatus === 'VT') {
    return calculateSilverVaultDScore(routine, byId, context);
  }

  const warnings = new Set<DScoreWarningCode>();
  const resolved = resolveSilverSlots(routine, byId, context, warnings);
  const maxDScore = inferMaxDScore(routine.silverLevel, resolved);

  if (routine.slots.length === 0) {
    const emptyComposition: SilverCompositionSummary =
      routine.apparatus === 'UB'
        ? { countedCells: 0, maxCells: 6, maxDScore, nonExitCount: 0, nonExitMax: 5, hasDismount: false, dismountRequired: true }
        : routine.apparatus === 'BB'
          ? { countedCells: 0, maxCells: 6, maxDScore, artisticCount: 0, artisticMax: 3, acroCount: 0, acroMax: 2, hasDismount: false, dismountRequired: true }
          : { countedCells: 0, maxCells: 6, maxDScore, artisticCount: 0, artisticMax: 3, acroCount: 0, acroMax: 3, hasDismount: false, dismountRequired: false };

    return {
      status: 'OK',
      total: null,
      components: {
        difficultyValueTotal: 0,
        countedCount: 0,
        maxCounted: 6,
        elementGroupTotal: 0,
        elementGroups: [],
        dismountBonus: 0,
        connectionTotal: 0,
        seriesBonusTotal: 0,
      },
      manualConnectionTotal: 0,
      breakdown: [],
      warnings: [],
      silverComposition: emptyComposition,
      silverDeductions: [],
    };
  }

  deduplicateByRow(resolved, warnings);
  const eligible = resolved.filter((item) => !item.excludedReason && item.effectiveDV !== null);

  let composition: SilverCompositionSummary;
  let hasDismount = false;
  const dismountRequired = routine.apparatus === 'UB' || routine.apparatus === 'BB';

  if (routine.apparatus === 'UB') {
    const dismounts = eligible.filter((item) => item.role === 'DISMOUNT' || item.row === 6);
    const nonExits = eligible.filter((item) => !(item.role === 'DISMOUNT' || item.row === 6));
    const dismountCount = selectTopWithCap(dismounts, 1, warnings);
    const nonExitCount = selectTopWithCap(nonExits, 5, warnings);
    hasDismount = dismountCount > 0;
    composition = {
      countedCells: dismountCount + nonExitCount,
      maxCells: 6,
      maxDScore,
      nonExitCount,
      nonExitMax: 5,
      hasDismount,
      dismountRequired: true,
    };
  } else if (routine.apparatus === 'BB') {
    const dismounts = eligible.filter((item) => item.role === 'DISMOUNT' || item.row === 6);
    const artistic = eligible.filter((item) => item.role === 'ARTISTIC' && item.row !== 6);
    const acro = eligible.filter((item) => item.role !== 'DISMOUNT' && item.role !== 'ARTISTIC' && item.row !== 6);
    const dismountCount = selectTopWithCap(dismounts, 1, warnings);
    const artisticCount = selectTopWithCap(artistic, 3, warnings);
    const acroCount = selectTopWithCap(acro, 2, warnings);
    hasDismount = dismountCount > 0;
    composition = {
      countedCells: dismountCount + artisticCount + acroCount,
      maxCells: 6,
      maxDScore,
      artisticCount,
      artisticMax: 3,
      acroCount,
      acroMax: 2,
      hasDismount,
      dismountRequired: true,
    };
  } else {
    // FX: max 3 Artistic (rows 1, 2, 3, 8) + max 3 Acro (rows 4, 5, 6, 7)
    const artistic = eligible.filter((item) => item.role === 'ARTISTIC');
    const acro = eligible.filter((item) => item.role !== 'ARTISTIC');
    const artisticCount = selectTopWithCap(artistic, 3, warnings);
    const acroCount = selectTopWithCap(acro, 3, warnings);
    composition = {
      countedCells: artisticCount + acroCount,
      maxCells: 6,
      maxDScore,
      artisticCount,
      artisticMax: 3,
      acroCount,
      acroMax: 3,
      hasDismount: false,
      dismountRequired: false,
    };
  }

  const countedLines = resolved.filter((item) => item.counted && item.effectiveDV !== null);
  const difficultyValueTotal = round3(countedLines.reduce((sum, item) => sum + (item.effectiveDV ?? 0), 0));
  const countedCells = composition.countedCells;

  const silverDeductions: SilverDeduction[] = [];
  if (dismountRequired && countedCells > 0 && !hasDismount) {
    silverDeductions.push({ code: 'SILVER_MISSING_DISMOUNT', penalty: 0.5 });
  }
  if (countedCells === 4) {
    silverDeductions.push({ code: 'SILVER_FOUR_CELLS', penalty: 2.0 });
  } else if (countedCells > 0 && countedCells <= 3) {
    silverDeductions.push({ code: 'SILVER_THREE_OR_FEWER_CELLS', penalty: 3.0 });
  }

  return {
    status: 'OK',
    total: difficultyValueTotal,
    components: {
      difficultyValueTotal,
      countedCount: countedCells,
      maxCounted: 6,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: 0,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown: toBreakdown(resolved),
    warnings: [...warnings],
    silverComposition: composition,
    silverDeductions,
  };
}
