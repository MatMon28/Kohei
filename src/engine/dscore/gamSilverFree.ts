import type {
  DifficultyLetter,
  GamSilverAgeGroup,
  GamSilverLevel,
  Routine,
  Skill,
  SkillOverrideStatus,
} from '../../types';
import {
  downgradeDV,
  LETTER_VALUE,
  round3,
  valueToLetter,
  type DScoreWarningCode,
  type FgiDeduction,
} from './constants';
import type { DScoreBreakdownLine, DScoreContext, DScoreResult } from './index';
import { applyCopRepetitions, checkJuniorProhibitedElements, type ResolvedSlot } from './selection';

export function getGamSilverMtBonusKey(level: GamSilverLevel, ageGroup?: GamSilverAgeGroup): string {
  if (level === 'LA') return 'LA';
  if (level === 'ECCELLENZA') return 'ECCELLENZA';
  const isA1A2 = ageGroup === 'A1' || ageGroup === 'A2';
  return `${level}_${isA1A2 ? 'A1_A2' : 'A3_J_S'}`;
}

export function createGamSilverEmptyResult(
  program: 'GAM_SILVER_FREE' | 'GAM_SILVER_ECCELLENZA',
  maxCells: number,
  opts: { maxDifficulty?: DifficultyLetter; dvCap?: number; maxBonuses?: number; ecMax?: number } = {},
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
      gamMaxBonuses: opts.maxBonuses ?? (program === 'GAM_SILVER_ECCELLENZA' ? 0 : 4),
      gamVeTotal: 0,
      ...(opts.maxDifficulty ? { gamMaxDifficulty: opts.maxDifficulty } : {}),
      ...(opts.dvCap !== undefined ? { dvCap: opts.dvCap } : {}),
      ...(opts.ecMax !== undefined ? { ecTotal: 0, ecMax: opts.ecMax } : {}),
      countedCells: 0,
      maxCells,
    },
    fgiDeductions: [],
  };
}

export function buildGamSilverShortExerciseDeductions(executedCount: number): FgiDeduction[] {
  if (executedCount === 5) return [{ code: 'GAM_SHORT_5_EL', penalty: 3.0 }];
  if (executedCount === 4) return [{ code: 'GAM_SHORT_4_EL', penalty: 4.0 }];
  if (executedCount === 3) return [{ code: 'GAM_SHORT_3_EL', penalty: 5.0 }];
  if (executedCount === 2) return [{ code: 'GAM_SHORT_2_EL', penalty: 6.0 }];
  if (executedCount === 1) return [{ code: 'GAM_SHORT_1_EL', penalty: 7.0 }];
  if (executedCount === 0) return [{ code: 'GAM_SHORT_0_EL', penalty: 10.0 }];
  return [];
}

export function isValidGamSilverDismount(skill: Skill, level: GamSilverLevel): boolean {
  if (!skill.isDismount) return false;
  if (skill.gamMeta?.noDismount) return false;
  if (skill.gamMeta?.noDismountExceptLA && level !== 'LA') return false;
  return true;
}

function isFungoCircle(skill: Skill): boolean {
  if (skill.apparatus !== 'PH') return false;
  return (
    skill.id === 'gam-silver:2026:P:ph-g2-mulinello' ||
    skill.id === 'gam-silver:2026:P:ph-g2-mulinello-thomas' ||
    skill.id === 'gam-silver:2026:P:ph-g2-mulinelli-2-7'
  );
}

function evaluateGamSilverBonuses(
  routine: Routine,
  warnings: Set<DScoreWarningCode>,
): { gamBonusTotal: number; gamBonusCount: number; gamMaxBonuses: number } {
  const selected = routine.gamBonusIds ?? [];
  const usedGroups = new Set<string>();
  let count = 0;

  for (const id of selected) {
    const prefixMatch = id.match(/^gam-silver:bonus:(fx|ph|pb|hb)-/i);
    if (prefixMatch && prefixMatch[1].toUpperCase() !== routine.apparatus) {
      continue;
    }

    const match = id.match(/(?:^|[:_-])(gb[1-4])(?:[:_-]|$)/i);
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

  return {
    gamBonusTotal: round3(count * 0.5),
    gamBonusCount: count,
    gamMaxBonuses: 4,
  };
}

export function calculateGamSilverFreeApparatus(
  routine: Routine,
  level: Exclude<GamSilverLevel, 'ECCELLENZA'>,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  const maxLetter: DifficultyLetter = level === 'LC' ? 'B' : 'A';
  const maxDV = LETTER_VALUE[maxLetter];

  if (routine.slots.length === 0) {
    return createGamSilverEmptyResult('GAM_SILVER_FREE', 8, { maxDifficulty: maxLetter, maxBonuses: 4 });
  }

  const warnings = new Set<DScoreWarningCode>();
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);

  // 1. Resolve slots & enforce level rules (LA table-only, PH Fungo table-only, LB max A, LC max B)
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

    const isSilverFreeTable =
      skill.source === 'FGI_GAM_SILVER_2026' && skill.gamMeta?.program === 'SILVER_FREE';

    if (level === 'LA') {
      const allowed = isSilverFreeTable && Boolean(skill.gamMeta?.allowedLevels?.includes('LA'));
      if (!allowed) {
        warnings.add('GAM_MAX_DIFFICULTY_EXCEEDED');
        return {
          slot, index, skill, effectiveDV: null, overrideStatus,
          excludedReason: 'GAM_MAX_DIFFICULTY_EXCEEDED', counted: false, isSelectedDismount: false,
        };
      }
    } else if (routine.apparatus === 'PH') {
      const allowed =
        isSilverFreeTable &&
        skill.gamMeta?.phVariant === 'FUNGHETTO' &&
        Boolean(skill.gamMeta.allowedLevels?.includes(level));
      if (!allowed) {
        warnings.add('GAM_MAX_DIFFICULTY_EXCEEDED');
        return {
          slot, index, skill, effectiveDV: null, overrideStatus,
          excludedReason: 'GAM_MAX_DIFFICULTY_EXCEEDED', counted: false, isSelectedDismount: false,
        };
      }
    } else if (skill.gamMeta?.program === 'SILVER_ECCELLENZA') {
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

    if (effectiveDV !== null && effectiveDV > maxDV + 1e-9) {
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

  // 2. Duplicate handling (Fungo circles 2°–7° = 0.00; Sbarra Bassa 1 repeated element = 0.00)
  const seenKeys = new Map<string, number>();
  const exemptFromGroupCap = new Set<string>();
  let fungoCircleCount = 0;
  let hbRepeatedUsed = false;

  for (const item of resolved) {
    if (item.excludedReason || !item.skill || item.effectiveDV === null) continue;

    const key =
      item.skill.source === 'COP_2025_2028' && item.skill.codeNumber
        ? `${item.skill.apparatus}:${item.skill.codeNumber}`
        : item.skill.id;
    const count = seenKeys.get(key) ?? 0;

    if (routine.apparatus === 'PH' && isFungoCircle(item.skill)) {
      if (item.skill.id === 'gam-silver:2026:P:ph-g2-mulinelli-2-7') {
        if (count < 6 && fungoCircleCount < 7) {
          item.effectiveDV = 0;
          item.effectiveLetter = undefined;
          exemptFromGroupCap.add(item.slot.slotId);
          seenKeys.set(key, count + 1);
          fungoCircleCount += 1;
        } else {
          warnings.add('DUPLICATE_ELEMENT');
          item.excludedReason = 'DUPLICATE_ELEMENT';
        }
        continue;
      }

      if (count === 0 && fungoCircleCount < 7) {
        seenKeys.set(key, 1);
        fungoCircleCount += 1;
      } else if (count >= 1 && fungoCircleCount < 7) {
        item.effectiveDV = 0;
        item.effectiveLetter = undefined;
        exemptFromGroupCap.add(item.slot.slotId);
        seenKeys.set(key, count + 1);
        fungoCircleCount += 1;
      } else {
        warnings.add('DUPLICATE_ELEMENT');
        item.excludedReason = 'DUPLICATE_ELEMENT';
      }
      continue;
    }

    if (routine.apparatus === 'HB' && count === 1 && !hbRepeatedUsed) {
      hbRepeatedUsed = true;
      item.effectiveDV = 0;
      item.effectiveLetter = undefined;
      exemptFromGroupCap.add(item.slot.slotId);
      seenKeys.set(key, 2);
      continue;
    }

    if (count >= 1) {
      warnings.add('DUPLICATE_ELEMENT');
      item.excludedReason = 'DUPLICATE_ELEMENT';
    } else {
      seenKeys.set(key, 1);
    }
  }

  if ((level === 'LB' || level === 'LC') && routine.apparatus !== 'PH') {
    applyCopRepetitions(resolved, 'MAG', routine.apparatus, warnings, { skipPhRules: true });
    checkJuniorProhibitedElements(resolved, context.category, warnings);
  }

  // Count recognized elements (including allowed Fungo/HB repetitions) for short exercise deductions
  const executedCount = resolved.reduce((acc, item) => {
    if (!item.skill || item.overrideStatus === 'NOT_RECOGNIZED' || item.overrideStatus === 'NOT_EXECUTED') return acc;
    if (item.excludedReason === 'GAM_MAX_DIFFICULTY_EXCEEDED' || item.excludedReason === 'DUPLICATE_ELEMENT') return acc;
    return acc + (item.skill.gamMeta?.countsAsElements ?? 1);
  }, 0);

  // 3. Max 4 elements per structural group (exempting repeated Fungo 2°-7° circles & HB 1 repeated element)
  for (const group of [1, 2, 3, 4] as const) {
    const inGroup = resolved
      .filter(
        (item) =>
          !item.excludedReason &&
          item.skill &&
          item.effectiveDV !== null &&
          item.skill.elementGroup === group &&
          !exemptFromGroupCap.has(item.slot.slotId) &&
          !(item.skill.gamMeta?.countsAsElements && item.skill.gamMeta.countsAsElements > 1),
      )
      .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);

    if (inGroup.length > 4) {
      for (const excess of inGroup.slice(4)) {
        excess.excludedReason = 'GROUP_CAP_4';
      }
    }
  }

  // 4. Select top 7 + dismount (FX: top 8)
  const eligible = resolved.filter((item) => !item.excludedReason && item.skill && item.effectiveDV !== null);
  let selectedDismount: ResolvedSlot | undefined;

  if (routine.apparatus !== 'FX') {
    const dismountCandidates = eligible
      .filter((item) => item.skill && isValidGamSilverDismount(item.skill, level))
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

  // 5. Bonuses (max 1 per GB, max 4 total = +2.00)
  const { gamBonusTotal, gamBonusCount, gamMaxBonuses } = evaluateGamSilverBonuses(routine, warnings);

  // 6. Short exercise deductions
  const fgiDeductions = buildGamSilverShortExerciseDeductions(executedCount);
  const total = round3(difficultyValueTotal + gamBonusTotal);

  const breakdown: DScoreBreakdownLine[] = resolved.map((item) => ({
    slotId: item.slot.slotId,
    skillId: item.slot.skillId,
    counted: item.counted,
    difficultyValue: item.effectiveDV,
    connectionValue: 0,
    autoConnectionBonus: 0,
    effectiveConnectionBonus: 0,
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
      dismountBonus: 0,
      connectionTotal: gamBonusTotal,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown,
    warnings: [...warnings],
    fgiMeta: {
      program: 'GAM_SILVER_FREE',
      bonusTotal: gamBonusTotal,
      gamBonusTotal,
      gamBonusCount,
      gamMaxBonuses,
      gamVeTotal: difficultyValueTotal,
      gamMaxDifficulty: maxLetter,
      countedCells: countedLines.length,
      maxCells: 8,
    },
    fgiDeductions,
  };
}
