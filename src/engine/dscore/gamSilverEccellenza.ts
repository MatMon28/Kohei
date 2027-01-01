import type { Routine, Skill, SkillOverrideStatus } from '../../types';
import {
  downgradeDV,
  LETTER_VALUE,
  round3,
  valueToLetter,
  type DScoreWarningCode,
} from './constants';
import type { ElementGroupEval } from './elementGroups';
import type { DScoreBreakdownLine, DScoreContext, DScoreResult } from './index';
import { applyCopRepetitions, checkJuniorProhibitedElements, type ResolvedSlot } from './selection';
import {
  buildGamSilverShortExerciseDeductions,
  createGamSilverEmptyResult,
  isValidGamSilverDismount,
} from './gamSilverFree';

export function calculateGamSilverEccellenzaVault(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  if (routine.slots.length === 0) {
    return createGamSilverEmptyResult('GAM_SILVER_ECCELLENZA', 1, { dvCap: 3.2, maxBonuses: 0 });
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
      return {
        slot, skill: undefined, dv: null as number | null,
        excludedReason: 'MISSING_SKILL_REF', counted: false,
      };
    }
    if (status === 'NOT_RECOGNIZED' || status === 'NOT_EXECUTED') {
      return { slot, skill, dv: 0, excludedReason: status, counted: false };
    }

    const baseDV = skill.difficultyValue ?? null;
    if (baseDV === null) warnings.add('CUSTOM_MISSING_DV');

    if (baseDV !== null && baseDV > 3.2 + 1e-9) {
      warnings.add('GAM_ECC_VT_VALUE_EXCEEDED');
      return {
        slot, skill, dv: baseDV,
        excludedReason: 'GAM_ECC_VT_VALUE_EXCEEDED', counted: false,
      };
    }

    return {
      slot,
      skill,
      dv: baseDV,
      excludedReason: idx === 0 ? undefined : 'VT_EXTRA_VAULT_IGNORED',
      counted: idx === 0 && baseDV !== null,
    };
  });

  const v1 = resolved[0];
  const v1D = v1 && !v1.excludedReason && v1.dv !== null ? round3(v1.dv) : 0;

  return {
    status: 'OK',
    total: v1D,
    components: {
      difficultyValueTotal: v1D,
      countedCount: v1?.counted ? 1 : 0,
      maxCounted: 1,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: 0,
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
      program: 'GAM_SILVER_ECCELLENZA',
      dvCap: 3.2,
      bonusTotal: 0,
      gamBonusTotal: 0,
      gamBonusCount: 0,
      gamMaxBonuses: 0,
      gamVeTotal: v1D,
      countedCells: v1?.counted ? 1 : 0,
      maxCells: 1,
      vault1D: v1?.skill ? v1D : null,
      vault2D: null,
      vtBonusAwarded: false,
    },
    fgiDeductions: [],
  };
}

export function calculateGamSilverEccellenzaNonVault(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  if (routine.slots.length === 0) {
    return createGamSilverEmptyResult('GAM_SILVER_ECCELLENZA', 8, { maxDifficulty: 'C', maxBonuses: 0, ecMax: 1.5 });
  }

  const warnings = new Set<DScoreWarningCode>();
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);
  const phCsm =
    routine.apparatus === 'PH' &&
    Boolean(routine.gamPhNoPommels) &&
    routine.gamSilverAgeGroup !== 'J1' &&
    routine.gamSilverAgeGroup !== 'J2' &&
    routine.gamSilverAgeGroup !== 'SENIOR';

  // 1. Resolve slots & enforce max C (0.30)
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

    const baseDV = skill.difficultyValue ?? (skill.difficultyLetter ? LETTER_VALUE[skill.difficultyLetter] : undefined);
    if (baseDV === undefined) warnings.add('CUSTOM_MISSING_DV');

    const effectiveDV = baseDV === undefined
      ? null
      : (overrideStatus === 'DOWNGRADED' ? downgradeDV(baseDV, override?.downgradedTo) : baseDV);

    if (effectiveDV !== null && effectiveDV > 0.3 + 1e-9) {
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

  // Count recognized elements before duplicate/group/top-8 caps
  const executedCount = resolved.reduce((acc, item) => {
    if (!item.skill || item.overrideStatus === 'NOT_RECOGNIZED' || item.overrideStatus === 'NOT_EXECUTED') return acc;
    if (item.excludedReason === 'GAM_MAX_DIFFICULTY_EXCEEDED') return acc;
    return acc + (item.skill.gamMeta?.countsAsElements ?? 1);
  }, 0);

  // 2. Duplicate check (PH CSM A3 allows repeated Gr. 2 A circle at P=0.00 once)
  const seenKeys = new Map<string, number>();
  for (const item of resolved) {
    if (item.excludedReason || !item.skill || item.effectiveDV === null) continue;
    const key =
      item.skill.source === 'COP_2025_2028' && item.skill.codeNumber
        ? `${item.skill.apparatus}:${item.skill.codeNumber}`
        : item.skill.id;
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
  checkJuniorProhibitedElements(resolved, context.category, warnings);

  // 3. Max 4 elements per structural group (1..4)
  for (const group of [1, 2, 3, 4] as const) {
    const inGroup = resolved
      .filter(
        (item) =>
          !item.excludedReason &&
          item.skill &&
          item.effectiveDV !== null &&
          item.skill.elementGroup === group &&
          !(item.skill.gamMeta?.countsAsElements && item.skill.gamMeta.countsAsElements > 1) &&
          !(routine.apparatus === 'PH' && phCsm && item.skill.gamMeta?.kind === 'PREP' && item.effectiveDV === 0 && group === 2),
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
      .filter((item) => item.skill && isValidGamSilverDismount(item.skill, 'ECCELLENZA'))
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

  // 5. EGE: max 3 EGE x 0.50 = max 1.50 (each requires min A = 0.10)
  let awardedGroups = 0;
  const elementGroups: ElementGroupEval[] = [1, 2, 3, 4].map((group) => {
    let satisfied = false;
    if (routine.apparatus !== 'FX' && group === 4) {
      satisfied = Boolean(selectedDismount && (selectedDismount.effectiveDV ?? 0) >= 0.1 - 1e-9);
    } else {
      satisfied = countedLines.some(
        (item) => item.skill?.elementGroup === group && (item.effectiveDV ?? 0) >= 0.1 - 1e-9,
      );
    }
    if (!satisfied) {
      return { group, satisfied: false, awarded: 0 };
    }
    const awarded = awardedGroups < 3 ? 0.5 : 0;
    awardedGroups += 1;
    return { group, satisfied: true, awarded };
  });
  const elementGroupTotal = round3(elementGroups.reduce((sum, g) => sum + g.awarded, 0));

  // 6. Short exercise deductions (CdP-FIG; A3 gamPhNoPommels has NO penalty)
  const fgiDeductions = buildGamSilverShortExerciseDeductions(executedCount);
  const total = round3(difficultyValueTotal + elementGroupTotal);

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
      elementGroupTotal,
      elementGroups,
      dismountBonus: 0,
      connectionTotal: 0,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown,
    warnings: [...warnings],
    fgiMeta: {
      program: 'GAM_SILVER_ECCELLENZA',
      ecTotal: elementGroupTotal,
      ecMax: 1.5,
      bonusTotal: 0,
      gamBonusTotal: 0,
      gamBonusCount: 0,
      gamMaxBonuses: 0,
      gamVeTotal: total,
      gamMaxDifficulty: 'C',
      countedCells: countedLines.length,
      maxCells: 8,
    },
    fgiDeductions,
  };
}
