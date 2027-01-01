import type {
  DifficultyLetter,
  GamGoldLevel,
  Routine,
  Skill,
  SkillOverrideStatus,
} from '../../types';
import { evaluateConnections } from './connections';
import {
  downgradeDV,
  LETTER_VALUE,
  round3,
  valueToLetter,
  type DScoreWarningCode,
  type FgiDeduction,
} from './constants';
import { getSkillMap, type DScoreBreakdownLine, type DScoreContext, type DScoreResult } from './index';
import { applyCopRepetitions, checkJuniorProhibitedElements, type ResolvedSlot } from './selection';

const MAX_DIFFICULTY: Record<Exclude<GamGoldLevel, 'A1'>, DifficultyLetter> = {
  A2: 'B',
  A3: 'C',
  A4: 'D',
  A5: 'E',
  A6: 'F',
};

function resolveLevel(routine: Routine, skillsById: ReadonlyMap<string, Skill>): GamGoldLevel {
  if (routine.gamGoldLevel) return routine.gamGoldLevel;
  for (const slot of routine.slots) {
    const skill = skillsById.get(slot.skillId);
    if (skill?.gamMeta?.program === 'GOLD_A1') return 'A1';
  }
  return 'A2';
}

function emptyResult(
  program: 'GAM_GOLD_A1' | 'GAM_GOLD_FREE',
  maxCells: number,
  maxDifficulty?: DifficultyLetter,
): DScoreResult {
  return {
    status: 'OK',
    total: null,
    components: {
      difficultyValueTotal: 0,
      countedCount: 0,
      maxCounted: maxCells,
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
      program,
      bonusTotal: 0,
      gamBonusTotal: 0,
      gamBonusCount: 0,
      gamMaxBonuses: program === 'GAM_GOLD_A1' ? 1 : 4,
      gamVeTotal: 0,
      ...(maxDifficulty ? { gamMaxDifficulty: maxDifficulty } : {}),
      countedCells: 0,
      maxCells,
    },
    fgiDeductions: [],
  };
}

function isPhCsmLevel(level: GamGoldLevel, routine: Routine): boolean {
  if (level === 'A2' || level === 'A3' || level === 'A4') return true;
  if (level === 'A5') return Boolean(routine.gamPhNoPommels);
  return false;
}

function isExemptFromGroupCap(skill: Skill, apparatus: Routine['apparatus'], phCsm: boolean): boolean {
  if (skill.gamMeta?.countsAsElements && skill.gamMeta.countsAsElements > 1) return true;
  if (apparatus === 'PH' && phCsm && skill.gamMeta?.kind === 'PREP' && (skill.difficultyValue ?? 0) === 0 && skill.elementGroup === 2) {
    return true;
  }
  return false;
}

function calculateA1Compulsory(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  const isVT = routine.isVault || routine.apparatus === 'VT';
  if (routine.slots.length === 0) {
    return emptyResult('GAM_GOLD_A1', isVT ? 2 : 10);
  }

  const warnings = new Set<DScoreWarningCode>();
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);

  if (isVT) {
    const breakdown: DScoreBreakdownLine[] = [];
    let jump1Credited = false;
    let jump2Credited = false;
    let jump1DV = 0;

    sortedSlots.forEach((slot, idx) => {
      const skill = skillsById.get(slot.skillId);
      const override = overrideMap.get(slot.slotId);
      const status: SkillOverrideStatus = override?.status ?? 'CREDITED';
      if (!skill) {
        warnings.add('MISSING_SKILL_REF');
        breakdown.push({
          slotId: slot.slotId,
          skillId: slot.skillId,
          counted: false,
          difficultyValue: null,
          connectionValue: 0,
          autoConnectionBonus: 0,
          effectiveConnectionBonus: 0,
          excludedReason: 'MISSING_SKILL_REF',
        });
        return;
      }

      const isExcluded = status === 'NOT_RECOGNIZED' || status === 'NOT_EXECUTED';
      const isBonusJump =
        skill.gamMeta?.kind === 'BONUS' ||
        skill.gamMeta?.compulsoryRow === 2 ||
        idx === 1;

      if (!isBonusJump && idx === 0) {
        const dv = isExcluded ? 0 : (skill.difficultyValue ?? 15.0);
        if (!isExcluded && dv > 0) {
          jump1Credited = true;
          jump1DV = dv;
        }
        breakdown.push({
          slotId: slot.slotId,
          skillId: slot.skillId,
          counted: !isExcluded && dv > 0,
          difficultyValue: dv,
          connectionValue: 0,
          autoConnectionBonus: 0,
          effectiveConnectionBonus: 0,
          excludedReason: isExcluded ? status : undefined,
        });
      } else {
        const dv = isExcluded ? 0 : (skill.difficultyValue ?? 0.5);
        if (!isExcluded && jump1Credited) {
          jump2Credited = true;
        }
        breakdown.push({
          slotId: slot.slotId,
          skillId: slot.skillId,
          counted: !isExcluded && jump1Credited,
          difficultyValue: dv,
          connectionValue: 0,
          autoConnectionBonus: 0,
          effectiveConnectionBonus: 0,
          excludedReason: isExcluded ? status : !jump1Credited ? 'A1_VT_JUMP1_REQUIRED' : undefined,
        });
      }
    });

    const bonusTotal = jump1Credited && (routine.gamA1BonusEnabled || jump2Credited) ? 0.5 : 0;
    const total = round3(jump1DV + bonusTotal);
    return {
      status: 'OK',
      total,
      components: {
        difficultyValueTotal: jump1DV,
        countedCount: jump1Credited ? 1 : 0,
        maxCounted: 2,
        elementGroupTotal: 0,
        elementGroups: [],
        dismountBonus: 0,
        connectionTotal: bonusTotal,
        seriesBonusTotal: 0,
      },
      manualConnectionTotal: 0,
      breakdown,
      warnings: [...warnings],
      fgiMeta: {
        program: 'GAM_GOLD_A1',
        bonusTotal,
        gamBonusTotal: bonusTotal,
        gamBonusCount: bonusTotal > 0 ? 1 : 0,
        gamMaxBonuses: 1,
        gamVeTotal: jump1DV,
        countedCells: jump1Credited ? 1 : 0,
        maxCells: 2,
        vault1D: jump1Credited ? jump1DV : 0,
        vault2D: bonusTotal > 0 ? 0.5 : null,
        vtBonusAwarded: bonusTotal > 0,
      },
      fgiDeductions: [],
    };
  }

  // Non-VT A1 compulsory: 10.00 presentation + up to 10 rows x 0.50 = 15.00 max
  const seenRows = new Set<number>();
  const breakdown: DScoreBreakdownLine[] = [];
  let creditedRows = 0;
  let rowsSum = 0;

  for (const slot of sortedSlots) {
    const skill = skillsById.get(slot.skillId);
    const override = overrideMap.get(slot.slotId);
    const status: SkillOverrideStatus = override?.status ?? 'CREDITED';

    if (!skill) {
      warnings.add('MISSING_SKILL_REF');
      breakdown.push({
        slotId: slot.slotId,
        skillId: slot.skillId,
        counted: false,
        difficultyValue: null,
        connectionValue: 0,
        autoConnectionBonus: 0,
        effectiveConnectionBonus: 0,
        excludedReason: 'MISSING_SKILL_REF',
      });
      continue;
    }

    if (status === 'NOT_RECOGNIZED' || status === 'NOT_EXECUTED') {
      breakdown.push({
        slotId: slot.slotId,
        skillId: slot.skillId,
        counted: false,
        difficultyValue: 0,
        connectionValue: 0,
        autoConnectionBonus: 0,
        effectiveConnectionBonus: 0,
        excludedReason: status,
      });
      continue;
    }

    const row = skill.gamMeta?.compulsoryRow;
    if (row !== undefined && seenRows.has(row)) {
      warnings.add('DUPLICATE_ELEMENT');
      breakdown.push({
        slotId: slot.slotId,
        skillId: slot.skillId,
        counted: false,
        difficultyValue: 0,
        connectionValue: 0,
        autoConnectionBonus: 0,
        effectiveConnectionBonus: 0,
        excludedReason: 'DUPLICATE_ELEMENT',
      });
      continue;
    }

    if (creditedRows >= 10) {
      breakdown.push({
        slotId: slot.slotId,
        skillId: slot.skillId,
        counted: false,
        difficultyValue: 0,
        connectionValue: 0,
        autoConnectionBonus: 0,
        effectiveConnectionBonus: 0,
        excludedReason: 'A1_MAX_ROWS',
      });
      continue;
    }

    if (row !== undefined) seenRows.add(row);
    const dv = skill.difficultyValue ?? 0.5;
    creditedRows += 1;
    rowsSum = round3(rowsSum + dv);
    breakdown.push({
      slotId: slot.slotId,
      skillId: slot.skillId,
      counted: true,
      difficultyValue: dv,
      connectionValue: 0,
      autoConnectionBonus: 0,
      effectiveConnectionBonus: 0,
    });
  }

  const startValue = round3(10.0 + rowsSum);
  const bonusTotal = routine.gamA1BonusEnabled && !context.hasFall ? 0.5 : 0;
  const total = round3(startValue + bonusTotal);
  const missingCount = Math.max(0, 10 - creditedRows);
  const fgiDeductions: FgiDeduction[] = missingCount > 0
    ? [{ code: 'GAM_A1_MISSING_ROW', penalty: round3(missingCount * 0.5), count: missingCount }]
    : [];

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: startValue,
      countedCount: creditedRows,
      maxCounted: 10,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: bonusTotal,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown,
    warnings: [...warnings],
    fgiMeta: {
      program: 'GAM_GOLD_A1',
      bonusTotal,
      gamBonusTotal: bonusTotal,
      gamBonusCount: bonusTotal > 0 ? 1 : 0,
      gamMaxBonuses: 1,
      gamVeTotal: startValue,
      countedCells: creditedRows,
      maxCells: 10,
    },
    fgiDeductions,
  };
}

function calculateFreeVault(
  routine: Routine,
  level: Exclude<GamGoldLevel, 'A1'>,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  if (routine.slots.length === 0) {
    return emptyResult('GAM_GOLD_FREE', level === 'A5' || level === 'A6' ? 2 : 1);
  }

  const warnings = new Set<DScoreWarningCode>();
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);

  const resolved = sortedSlots.map((slot, idx) => {
    const skill = skillsById.get(slot.skillId);
    const override = overrideMap.get(slot.slotId);
    const status: SkillOverrideStatus = override?.status ?? 'CREDITED';
    if (!skill) {
      warnings.add('MISSING_SKILL_REF');
      return { slot, skill: undefined, dv: null as number | null, status, excludedReason: 'MISSING_SKILL_REF', counted: false };
    }
    if (status === 'NOT_RECOGNIZED' || status === 'NOT_EXECUTED') {
      return { slot, skill, dv: 0, status, excludedReason: status, counted: false };
    }
    if (skill.gamMeta?.allowedLevels && !skill.gamMeta.allowedLevels.includes(level)) {
      warnings.add('GAM_MAX_DIFFICULTY_EXCEEDED');
      return { slot, skill, dv: 0, status, excludedReason: 'GAM_MAX_DIFFICULTY_EXCEEDED', counted: false };
    }
    const baseDV = skill.difficultyValue ?? null;
    if (baseDV === null) warnings.add('CUSTOM_MISSING_DV');
    const isCounted = idx === 0 || (idx === 1 && (level === 'A5' || level === 'A6'));
    return {
      slot,
      skill,
      dv: baseDV,
      status,
      excludedReason: isCounted ? undefined : 'VT_EXTRA_VAULT_IGNORED',
      counted: isCounted && baseDV !== null,
    };
  });

  const v1Item = resolved[0];
  const v2Item = resolved[1];
  const v1D = v1Item && !v1Item.excludedReason && v1Item.dv !== null ? v1Item.dv : 0;
  const v2D = v2Item && !v2Item.excludedReason && v2Item.dv !== null ? v2Item.dv : null;

  let vtBonusAwarded = false;
  if (level === 'A2' || level === 'A3' || level === 'A4') {
    if (v1D > 0 && v1Item?.skill?.gamMeta?.bonusHighlightedLevels?.includes(level)) {
      vtBonusAwarded = true;
    }
  } else {
    // A5 / A6: 2 vaults with D >= 1.8 from different vault groups award +0.50 to Vault 1
    if (v1D >= 1.8 && v2D !== null) {
      const g1 = v1Item?.skill?.gamMeta?.vaultGroup ?? v1Item?.skill?.elementGroup;
      const g2 = v2Item?.skill?.gamMeta?.vaultGroup ?? v2Item?.skill?.elementGroup;
      if (v2D >= 1.8 && g1 !== undefined && g2 !== undefined && g1 !== g2) {
        vtBonusAwarded = true;
      } else if (v2D > 0) {
        warnings.add('GAM_VT_NEEDS_TWO_DIFFERENT_GROUPS');
      }
    }
  }

  const bonusTotal = vtBonusAwarded ? 0.5 : 0;
  const total = round3(v1D + bonusTotal);
  const maxVaults = level === 'A5' || level === 'A6' ? 2 : 1;

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: v1D,
      countedCount: v1D > 0 ? 1 : 0,
      maxCounted: maxVaults,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: bonusTotal,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown: resolved.map((r) => ({
      slotId: r.slot.slotId,
      skillId: r.slot.skillId,
      counted: r.counted,
      difficultyValue: r.dv,
      connectionValue: 0,
      autoConnectionBonus: 0,
      effectiveConnectionBonus: 0,
      excludedReason: r.excludedReason,
    })),
    warnings: [...warnings],
    fgiMeta: {
      program: 'GAM_GOLD_FREE',
      bonusTotal,
      gamBonusTotal: bonusTotal,
      gamBonusCount: vtBonusAwarded ? 1 : 0,
      gamMaxBonuses: 1,
      gamVeTotal: v1D,
      countedCells: v1D > 0 ? 1 : 0,
      maxCells: maxVaults,
      vault1D: v1Item?.skill ? v1D : null,
      vault2D: level === 'A5' || level === 'A6' ? v2D : null,
      vtBonusAwarded,
    },
    fgiDeductions: [],
  };
}

function evaluateGamBonuses(
  routine: Routine,
  level: Exclude<GamGoldLevel, 'A1'>,
  phCsm: boolean,
  warnings: Set<DScoreWarningCode>,
): { gamBonusTotal: number; gamBonusCount: number; gamMaxBonuses: number } {
  const isA5NoPommels = routine.apparatus === 'PH' && level === 'A5' && Boolean(routine.gamPhNoPommels);
  const allowsNationalExtra =
    routine.apparatus === 'PH' &&
    !isA5NoPommels &&
    (level === 'A4' || level === 'A5' || level === 'A6');
  const gamMaxBonuses = allowsNationalExtra ? 5 : 4;

  const selected = routine.gamBonusIds ?? [];
  if (isA5NoPommels) {
    if (selected.length > 0 || routine.gamNationalExtraBonus) {
      warnings.add('GAM_A5_NO_POMMELS_NO_BONUS');
    }
    return { gamBonusTotal: 0, gamBonusCount: 0, gamMaxBonuses: 0 };
  }

  const usedGroups = new Set<string>();
  let count = 0;

  for (const id of selected) {
    if (routine.apparatus === 'PH') {
      if (phCsm && id.includes('-ccm-')) continue;
      if (!phCsm && id.includes('-csm-')) continue;
    }

    const match = id.match(/(?:^|[:_-])(gb[1-6])(?:[:_-]|$)/i);
    const group = match ? match[1].toUpperCase() : id;

    if (usedGroups.has(group)) {
      warnings.add('GAM_BONUS_GROUP_DUPLICATE');
      continue;
    }

    if (count >= 4) {
      warnings.add('GAM_BONUS_CAP_EXCEEDED');
      continue;
    }

    usedGroups.add(group);
    count += 1;
  }

  let extra = 0;
  if (allowsNationalExtra && routine.gamNationalExtraBonus) {
    extra = 0.5;
    count += 1;
  }

  const gamBonusTotal = round3(Math.min(4, usedGroups.size) * 0.5 + extra);
  return { gamBonusTotal, gamBonusCount: count, gamMaxBonuses };
}

function buildShortExerciseDeductions(executedCount: number, isA5NoPommels: boolean): FgiDeduction[] {
  const out: FgiDeduction[] = [];
  if (executedCount === 5) out.push({ code: 'GAM_SHORT_5_EL', penalty: 3.0 });
  else if (executedCount === 4) out.push({ code: 'GAM_SHORT_4_EL', penalty: 4.0 });
  else if (executedCount === 3) out.push({ code: 'GAM_SHORT_3_EL', penalty: 5.0 });
  else if (executedCount === 2) out.push({ code: 'GAM_SHORT_2_EL', penalty: 6.0 });
  else if (executedCount === 1) out.push({ code: 'GAM_SHORT_1_EL', penalty: 7.0 });
  else if (executedCount === 0) out.push({ code: 'GAM_SHORT_0_EL', penalty: 10.0 });

  if (isA5NoPommels) {
    out.push({ code: 'GAM_A5_NO_POMMELS_PENALTY', penalty: 2.0 });
  }
  return out;
}

/**
 * Pure FGI GAM Gold 2026 D-Score / VE engine (Individual rules):
 * - Allievi A1: compulsory 10-row routines (P.P. 15.00 + optional +0.50 bonus)
 * - Allievi A2–A6: CoP Junior + Preparatory P elements + GB bonuses (+0.50 each, max 4 / 5 on PH National Final)
 */
export function calculateGamGoldDScore(
  routine: Routine,
  skills: readonly Skill[],
  context: DScoreContext,
): DScoreResult {
  const skillsById = getSkillMap(skills);
  const level = resolveLevel(routine, skillsById);

  if (level === 'A1') {
    return calculateA1Compulsory(routine, skillsById, context);
  }

  if (routine.isVault || routine.apparatus === 'VT') {
    return calculateFreeVault(routine, level, skillsById, context);
  }

  const maxLetter = MAX_DIFFICULTY[level];
  const maxDV = LETTER_VALUE[maxLetter];
  if (routine.slots.length === 0) {
    return emptyResult('GAM_GOLD_FREE', 8, maxLetter);
  }

  const warnings = new Set<DScoreWarningCode>();
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);
  const phCsm = routine.apparatus === 'PH' && isPhCsmLevel(level, routine);

  // 1. Resolve slots & enforce A6 P-element exclusion + level max difficulty
  const resolved: ResolvedSlot[] = sortedSlots.map((slot, index) => {
    const skill = skillsById.get(slot.skillId);
    const override = overrideMap.get(slot.slotId);
    const overrideStatus: SkillOverrideStatus = override?.status ?? 'CREDITED';

    if (!skill) {
      warnings.add('MISSING_SKILL_REF');
      return {
        slot, index, skill: undefined, effectiveDV: null, overrideStatus,
        excludedReason: 'MISSING_SKILL_REF', counted: false, isSelectedDismount: false,
      };
    }

    if (overrideStatus === 'NOT_RECOGNIZED' || overrideStatus === 'NOT_EXECUTED') {
      return {
        slot, index, skill, effectiveDV: null, overrideStatus,
        excludedReason: overrideStatus, counted: false, isSelectedDismount: false,
      };
    }

    const isPrep = skill.gamMeta?.kind === 'PREP';
    if (level === 'A6' && isPrep) {
      warnings.add('GAM_MAX_DIFFICULTY_EXCEEDED');
      return {
        slot, index, skill, effectiveDV: null, overrideStatus,
        excludedReason: 'GAM_MAX_DIFFICULTY_EXCEEDED', counted: false, isSelectedDismount: false,
      };
    }

    const baseDV = skill.difficultyValue ?? (skill.difficultyLetter ? LETTER_VALUE[skill.difficultyLetter] : undefined);
    if (baseDV === undefined) warnings.add('CUSTOM_MISSING_DV');

    const effectiveDV = baseDV === undefined
      ? null
      : (overrideStatus === 'DOWNGRADED' ? downgradeDV(baseDV, override?.downgradedTo) : baseDV);

    if (effectiveDV !== null && !isPrep && effectiveDV > maxDV + 1e-9) {
      warnings.add('GAM_MAX_DIFFICULTY_EXCEEDED');
      return {
        slot, index, skill, effectiveDV, effectiveLetter: valueToLetter(effectiveDV), overrideStatus,
        excludedReason: 'GAM_MAX_DIFFICULTY_EXCEEDED', counted: false, isSelectedDismount: false,
      };
    }

    return {
      slot,
      index,
      skill,
      effectiveDV,
      effectiveLetter: effectiveDV !== null ? valueToLetter(effectiveDV) : skill.difficultyLetter,
      overrideStatus,
      counted: false,
      isSelectedDismount: false,
    };
  });

  // Count recognized elements before duplicate/group/top-8 caps (for short exercise penalty)
  const executedCount = resolved.reduce((acc, item) => {
    if (!item.skill || item.overrideStatus === 'NOT_RECOGNIZED' || item.overrideStatus === 'NOT_EXECUTED') return acc;
    if (item.excludedReason === 'GAM_MAX_DIFFICULTY_EXCEEDED') return acc;
    return acc + (item.skill.gamMeta?.countsAsElements ?? 1);
  }, 0);

  // 2. Duplicate code check (PH CSM allows A-value circle repeated up to 2 times as P=0.00)
  const seenKeys = new Map<string, number>();
  for (const item of resolved) {
    if (item.excludedReason || !item.skill || item.effectiveDV === null) continue;
    const key = item.skill.codeNumber ? `${item.skill.apparatus}:${item.skill.codeNumber}` : item.skill.id;
    const count = seenKeys.get(key) ?? 0;
    const isPhCsmRepeatableCircle =
      routine.apparatus === 'PH' &&
      phCsm &&
      item.skill.elementGroup === 2 &&
      item.effectiveDV <= 0.1 + 1e-9 &&
      count === 1;

    if (count >= 1 && !isPhCsmRepeatableCircle) {
      warnings.add('DUPLICATE_ELEMENT');
      item.excludedReason = 'DUPLICATE_ELEMENT';
    } else {
      if (isPhCsmRepeatableCircle) {
        item.effectiveDV = 0;
        item.effectiveLetter = undefined;
      }
      seenKeys.set(key, count + 1);
    }
  }

  applyCopRepetitions(resolved, 'MAG', routine.apparatus, warnings, { skipPhRules: phCsm });
  checkJuniorProhibitedElements(resolved, context.category, warnings, true);

  // 3. Max 4 elements per structural group (with HB 3-oscillations & PH CSM repeated circle exceptions)
  for (const group of [1, 2, 3, 4] as const) {
    const inGroup = resolved
      .filter(
        (item) =>
          !item.excludedReason &&
          item.skill &&
          item.effectiveDV !== null &&
          item.skill.elementGroup === group &&
          !isExemptFromGroupCap(item.skill, routine.apparatus, phCsm),
      )
      .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);

    if (inGroup.length > 4) {
      for (const excess of inGroup.slice(4)) {
        excess.excludedReason = 'GROUP_CAP_4';
      }
    }
  }

  // 4. Select top 7 non-dismount + 1 dismount (or top 8 on FX)
  const eligible = resolved.filter((item) => !item.excludedReason && item.skill && item.effectiveDV !== null);
  let selectedDismount: ResolvedSlot | undefined;

  if (routine.apparatus !== 'FX') {
    const dismountCandidates = eligible
      .filter((item) => item.skill?.isDismount && !item.skill.gamMeta?.noDismount)
      .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
    selectedDismount = dismountCandidates[0];
    if (selectedDismount) {
      selectedDismount.counted = true;
      selectedDismount.isSelectedDismount = true;
    } else if (eligible.length > 0) {
      warnings.add('MISSING_DISMOUNT');
    }

    const nonDismount = eligible
      .filter((item) => item !== selectedDismount)
      .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
    for (const item of nonDismount.slice(0, 7)) {
      item.counted = true;
    }
  } else {
    const sorted = [...eligible].sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
    for (const item of sorted.slice(0, 8)) {
      item.counted = true;
    }
  }

  const countedLines = resolved.filter((item) => item.counted && item.effectiveDV !== null);
  const difficultyValueTotal = round3(countedLines.reduce((sum, item) => sum + (item.effectiveDV ?? 0), 0));

  // 5. CoP connection bonuses on FX and HB
  const { effectiveBySlot, connectionTotal, manualConnectionTotal } = evaluateConnections(
    'MAG',
    routine.apparatus,
    resolved,
    context.hasFall,
  );

  // 6. Stuck landing (+0.10 for dismount >= C, excluding PH)
  let dismountBonus = 0;
  if (context.stuckLanding && !context.hasFall && routine.apparatus !== 'PH') {
    if (routine.apparatus === 'FX') {
      const fxAcro = countedLines.filter((i) => i.skill?.copMeta?.category === 'ACRO' || i.skill?.isDismount);
      const lastAcro = fxAcro[fxAcro.length - 1];
      if (lastAcro && (lastAcro.effectiveDV ?? 0) >= 0.3) dismountBonus = 0.1;
    } else if (selectedDismount && (selectedDismount.effectiveDV ?? 0) >= 0.3) {
      dismountBonus = 0.1;
    }
  }

  // 7. FGI GAM Bonuses (+0.50 each)
  const { gamBonusTotal, gamBonusCount, gamMaxBonuses } = evaluateGamBonuses(routine, level, phCsm, warnings);

  // 8. Neutral deductions
  const isA5NoPommels = routine.apparatus === 'PH' && level === 'A5' && Boolean(routine.gamPhNoPommels);
  const fgiDeductions = buildShortExerciseDeductions(executedCount, isA5NoPommels);

  const veTotal = round3(difficultyValueTotal + connectionTotal + dismountBonus);
  const total = round3(veTotal + gamBonusTotal);

  const breakdown: DScoreBreakdownLine[] = resolved.map((item, i) => ({
    slotId: item.slot.slotId,
    skillId: item.slot.skillId,
    counted: item.counted,
    difficultyValue: item.effectiveDV,
    connectionValue: effectiveBySlot[i],
    autoConnectionBonus: effectiveBySlot[i],
    effectiveConnectionBonus: effectiveBySlot[i],
    excludedReason: item.excludedReason ?? (!item.counted ? 'NOT_IN_TOP_8' : undefined),
  }));

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal,
      countedCount: countedLines.length,
      maxCounted: 8,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus,
      connectionTotal: round3(connectionTotal + gamBonusTotal),
      seriesBonusTotal: 0,
    },
    manualConnectionTotal,
    breakdown,
    warnings: [...warnings],
    fgiMeta: {
      program: 'GAM_GOLD_FREE',
      bonusTotal: gamBonusTotal,
      gamBonusTotal,
      gamBonusCount,
      gamMaxBonuses,
      gamVeTotal: veTotal,
      gamMaxDifficulty: maxLetter,
      countedCells: countedLines.length,
      maxCells: 8,
    },
    fgiDeductions,
  };
}
