import type { GoldBaseLevel, Routine, RoutineSlot, Skill, SkillOverrideStatus } from '../../types';
import {
  round3,
  type DScoreWarningCode,
  type FgiDeduction,
} from './constants';
import { getSkillMap, type DScoreBreakdownLine, type DScoreContext, type DScoreResult } from './index';

interface ResolvedGoldBaseSlot {
  slot: RoutineSlot;
  index: number;
  skill?: Skill;
  effectiveDV: number | null;
  row?: number;
  overrideStatus: SkillOverrideStatus;
  excludedReason?: string;
  counted: boolean;
}

function resolveGoldBaseLevel(routine: Routine, resolved: readonly ResolvedGoldBaseSlot[]): GoldBaseLevel {
  if (routine.goldLevel === 'BASE_L3') return 'L3';
  if (routine.goldLevel === 'BASE_L4') return 'L4';
  if (routine.goldLevel === 'BASE_L5') return 'L5';
  for (const item of resolved) {
    if (item.skill?.goldBaseMeta?.level) return item.skill.goldBaseMeta.level;
  }
  return 'L3';
}

function mandatoryPenaltyForLevel(level: GoldBaseLevel): number {
  if (level === 'L5') return 2.0;
  if (level === 'L4') return 1.5;
  return 1.0;
}

function resolveSlots(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
  warnings: Set<DScoreWarningCode>,
): ResolvedGoldBaseSlot[] {
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);

  return sortedSlots.map((slot, index) => {
    const skill = skillsById.get(slot.skillId);
    const override = overrideMap.get(slot.slotId);
    const overrideStatus: SkillOverrideStatus = override?.status ?? 'CREDITED';
    const row = skill?.goldBaseMeta?.row;

    if (!skill) {
      warnings.add('MISSING_SKILL_REF');
      return {
        slot, index, skill: undefined, effectiveDV: null, row, overrideStatus,
        excludedReason: 'MISSING_SKILL_REF', counted: false,
      };
    }

    if (overrideStatus === 'NOT_RECOGNIZED' || overrideStatus === 'NOT_EXECUTED') {
      return {
        slot, index, skill, effectiveDV: null, row, overrideStatus,
        excludedReason: overrideStatus, counted: false,
      };
    }

    const effectiveDV = skill.difficultyValue ?? null;
    if (effectiveDV === null) warnings.add('CUSTOM_MISSING_DV');

    return {
      slot, index, skill, effectiveDV, row, overrideStatus, counted: false,
    };
  });
}

function toBreakdown(resolved: readonly ResolvedGoldBaseSlot[]): DScoreBreakdownLine[] {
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

function calculateGoldBaseVault(
  routine: Routine,
  resolved: ResolvedGoldBaseSlot[],
  level: GoldBaseLevel,
  warnings: Set<DScoreWarningCode>,
): DScoreResult {
  const perMissing = mandatoryPenaltyForLevel(level);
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
      fgiMeta: {
        program: 'GOLD_BASE',
        countedCells: 0,
        maxCells: 2,
        vault1D: null,
        vault2D: null,
        mandatoryRows: [{ row: 1, satisfied: false }, { row: 2, satisfied: false }],
        missingMandatoryCount: 0,
      },
      fgiDeductions: [],
    };
  }

  let vault1: ResolvedGoldBaseSlot | undefined;
  let vault2: ResolvedGoldBaseSlot | undefined;
  for (const item of resolved) {
    if (item.excludedReason || item.effectiveDV === null) continue;
    if (item.row === 1 && (!vault1 || item.effectiveDV > (vault1.effectiveDV ?? 0))) {
      if (vault1) vault1.excludedReason = 'GOLD_BASE_COMPOSITION_CAP';
      vault1 = item;
    } else if (item.row === 2 && (!vault2 || item.effectiveDV > (vault2.effectiveDV ?? 0))) {
      if (vault2) vault2.excludedReason = 'GOLD_BASE_COMPOSITION_CAP';
      vault2 = item;
    } else if (item.row === undefined && !vault1) {
      vault1 = item;
    } else if (item.row === undefined && !vault2) {
      vault2 = item;
    } else {
      item.excludedReason = 'GOLD_BASE_COMPOSITION_CAP';
    }
  }

  if (vault1) vault1.counted = true;
  if (vault2) vault2.counted = true;

  const vault1D = vault1?.effectiveDV ?? null;
  const vault2D = vault2?.effectiveDV ?? null;
  const countedCells = (vault1 ? 1 : 0) + (vault2 ? 1 : 0);
  const missingCount = (vault1 ? 0 : 1) + (vault2 ? 0 : 1);

  const total =
    vault1D !== null && vault2D !== null
      ? round3((vault1D + vault2D) / 2)
      : vault1D !== null
        ? vault1D
        : vault2D !== null
          ? vault2D
          : 0;

  const fgiDeductions: FgiDeduction[] = missingCount > 0
    ? [{ code: 'GOLD_BASE_MISSING_MANDATORY', penalty: round3(missingCount * perMissing), count: missingCount }]
    : [];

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
    fgiMeta: {
      program: 'GOLD_BASE',
      countedCells,
      maxCells: 2,
      vault1D,
      vault2D,
      mandatoryRows: [{ row: 1, satisfied: Boolean(vault1) }, { row: 2, satisfied: Boolean(vault2) }],
      missingMandatoryCount: missingCount,
    },
    fgiDeductions,
  };
}

export function calculateGoldBaseDScore(
  routine: Routine,
  skills: readonly Skill[],
  context: DScoreContext,
): DScoreResult {
  const byId = getSkillMap(skills);
  const warnings = new Set<DScoreWarningCode>();
  const resolved = resolveSlots(routine, byId, context, warnings);
  const level = resolveGoldBaseLevel(routine, resolved);

  if (routine.isVault || routine.apparatus === 'VT') {
    return calculateGoldBaseVault(routine, resolved, level, warnings);
  }

  if (routine.slots.length === 0) {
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
      fgiMeta: {
        program: 'GOLD_BASE',
        countedCells: 0,
        maxCells: 6,
        mandatoryRows: [1, 2, 6].map((row) => ({ row, satisfied: false })),
        missingMandatoryCount: 0,
      },
      fgiDeductions: [],
    };
  }

  let outOfOrderCount = 0;

  // Strict chronological order on UB and SB: rows must be strictly increasing.
  if (routine.apparatus === 'UB' || routine.apparatus === 'SB') {
    let maxRowSoFar = 0;
    for (const item of resolved) {
      if (item.excludedReason || item.effectiveDV === null) continue;
      if (item.row !== undefined) {
        if (item.row <= maxRowSoFar) {
          item.excludedReason = 'GOLD_BASE_OUT_OF_ORDER';
          warnings.add('GOLD_BASE_OUT_OF_ORDER');
          outOfOrderCount += 1;
        } else {
          maxRowSoFar = item.row;
        }
      }
    }
  } else if (routine.apparatus === 'BB') {
    // On BB, Row 1 must be first and Row 6 must be last; Rows 2-5 can be in any order.
    const valid = resolved.filter((item) => !item.excludedReason && item.effectiveDV !== null);
    for (let i = 0; i < valid.length; i += 1) {
      const item = valid[i];
      if (item.row === 1 && i !== 0) {
        item.excludedReason = 'GOLD_BASE_OUT_OF_ORDER';
        warnings.add('GOLD_BASE_OUT_OF_ORDER');
        outOfOrderCount += 1;
      } else if (item.row === 6 && i !== valid.length - 1) {
        item.excludedReason = 'GOLD_BASE_OUT_OF_ORDER';
        warnings.add('GOLD_BASE_OUT_OF_ORDER');
        outOfOrderCount += 1;
      }
    }
  }

  // Deduplicate by row (keep highest value)
  const byRow = new Map<number, ResolvedGoldBaseSlot[]>();
  for (const item of resolved) {
    if (item.excludedReason || item.effectiveDV === null) continue;
    if (item.row !== undefined) {
      const list = byRow.get(item.row) ?? [];
      list.push(item);
      byRow.set(item.row, list);
    }
  }
  for (const group of byRow.values()) {
    if (group.length <= 1) continue;
    const sorted = [...group].sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
    for (const dup of sorted.slice(1)) {
      dup.excludedReason = 'GOLD_BASE_COMPOSITION_CAP';
      warnings.add('GOLD_BASE_COMPOSITION_CAP');
    }
  }

  // Max 6 cells
  const eligible = resolved
    .filter((item) => !item.excludedReason && item.effectiveDV !== null)
    .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);

  let countedCount = 0;
  for (const item of eligible) {
    if (countedCount < 6) {
      item.counted = true;
      countedCount += 1;
    } else {
      item.excludedReason = 'GOLD_BASE_COMPOSITION_CAP';
      warnings.add('GOLD_BASE_COMPOSITION_CAP');
    }
  }

  const countedLines = resolved.filter((item) => item.counted && item.effectiveDV !== null);
  const total = round3(countedLines.reduce((sum, item) => sum + (item.effectiveDV ?? 0), 0));

  const countedRows = new Set(countedLines.map((i) => i.row).filter((r): r is number => r !== undefined));
  const mandatoryRows = [1, 2, 6].map((row) => ({ row, satisfied: countedRows.has(row) }));
  const missingMandatoryCount = mandatoryRows.filter((r) => !r.satisfied).length;

  const fgiDeductions: FgiDeduction[] = [];
  if (missingMandatoryCount > 0) {
    fgiDeductions.push({
      code: 'GOLD_BASE_MISSING_MANDATORY',
      penalty: round3(missingMandatoryCount * mandatoryPenaltyForLevel(level)),
      count: missingMandatoryCount,
    });
  }
  if (outOfOrderCount > 0) {
    fgiDeductions.push({
      code: 'GOLD_BASE_OUT_OF_ORDER_PENALTY',
      penalty: round3(outOfOrderCount * 0.3),
      count: outOfOrderCount,
    });
  }

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: total,
      countedCount: countedLines.length,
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
    fgiMeta: {
      program: 'GOLD_BASE',
      countedCells: countedLines.length,
      maxCells: 6,
      mandatoryRows,
      missingMandatoryCount,
    },
    fgiDeductions,
  };
}
