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
import type { ElementGroupEval } from './elementGroups';
import { getSkillMap, type DScoreBreakdownLine, type DScoreContext, type DScoreResult } from './index';
import type { ResolvedSlot } from './selection';

export function getGamSilverMtBonusKey(level: GamSilverLevel, ageGroup?: GamSilverAgeGroup): string {
  if (level === 'LA') return 'LA';
  if (level === 'ECCELLENZA') return 'ECCELLENZA';
  const isA1A2 = ageGroup === 'A1' || ageGroup === 'A2';
  return `${level}_${isA1A2 ? 'A1_A2' : 'A3_J_S'}`;
}

function emptyResult(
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

function buildShortExerciseDeductions(executedCount: number): FgiDeduction[] {
  if (executedCount === 5) return [{ code: 'GAM_SHORT_5_EL', penalty: 3.0 }];
  if (executedCount === 4) return [{ code: 'GAM_SHORT_4_EL', penalty: 4.0 }];
  if (executedCount === 3) return [{ code: 'GAM_SHORT_3_EL', penalty: 5.0 }];
  if (executedCount === 2) return [{ code: 'GAM_SHORT_2_EL', penalty: 6.0 }];
  if (executedCount === 1) return [{ code: 'GAM_SHORT_1_EL', penalty: 7.0 }];
  if (executedCount === 0) return [{ code: 'GAM_SHORT_0_EL', penalty: 10.0 }];
  return [];
}

function isValidSilverDismount(skill: Skill, level: GamSilverLevel): boolean {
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

function calculateFreeVault(
  routine: Routine,
  level: Exclude<GamSilverLevel, 'ECCELLENZA'>,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  if (routine.slots.length === 0) {
    return emptyResult('GAM_SILVER_FREE', 1, { maxBonuses: 1 });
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
        slot, skill: undefined, dv: null as number | null, status,
        excludedReason: 'MISSING_SKILL_REF', counted: false,
      };
    }
    if (status === 'NOT_RECOGNIZED' || status === 'NOT_EXECUTED') {
      return { slot, skill, dv: 0, status, excludedReason: status, counted: false };
    }
    const allowedInLevel =
      skill.source === 'FGI_GAM_SILVER_2026' &&
      skill.gamMeta?.kind === 'VAULT' &&
      Boolean(skill.gamMeta.allowedLevels?.includes(level));
    if (!allowedInLevel) {
      warnings.add('GAM_MAX_DIFFICULTY_EXCEEDED');
      return {
        slot, skill, dv: 0, status,
        excludedReason: 'GAM_MAX_DIFFICULTY_EXCEEDED', counted: false,
      };
    }

    const baseDV = skill.difficultyValue ?? null;
    if (baseDV === null) warnings.add('CUSTOM_MISSING_DV');
    const isCounted = idx === 0 && baseDV !== null;
    return {
      slot,
      skill,
      dv: baseDV,
      status,
      excludedReason: idx === 0 ? undefined : 'VT_EXTRA_VAULT_IGNORED',
      counted: isCounted,
    };
  });

  const v1 = resolved[0];
  const v1D = v1 && !v1.excludedReason && v1.dv !== null ? v1.dv : 0;
  const vtBonusAwarded =
    v1D > 0 && Boolean(v1?.skill?.gamMeta?.bonusHighlightedLevels?.includes(level));
  const bonusTotal = vtBonusAwarded ? 0.5 : 0;
  const total = round3(v1D + bonusTotal);

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: v1D,
      countedCount: v1?.counted ? 1 : 0,
      maxCounted: 1,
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
      program: 'GAM_SILVER_FREE',
      bonusTotal,
      gamBonusTotal: bonusTotal,
      gamBonusCount: vtBonusAwarded ? 1 : 0,
      gamMaxBonuses: 1,
      gamVeTotal: v1D,
      countedCells: v1?.counted ? 1 : 0,
      maxCells: 1,
      vault1D: v1?.skill ? v1D : null,
      vault2D: null,
      vtBonusAwarded,
    },
    fgiDeductions: [],
  };
}

function calculateMiniTrampolino(
  routine: Routine,
  level: Exclude<GamSilverLevel, 'ECCELLENZA'>,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  if (routine.slots.length === 0) {
    return emptyResult('GAM_SILVER_FREE', 2, { maxBonuses: 1 });
  }

  const warnings = new Set<DScoreWarningCode>();
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);

  const ageGroup: GamSilverAgeGroup =
    routine.gamSilverAgeGroup ?? (routine.category === 'ALLIEVE' ? 'A1' : 'J1');
  const bonusKey = getGamSilverMtBonusKey(level, ageGroup);

  interface MtResolved {
    slot: Routine['slots'][number];
    skill?: Skill;
    dv: number | null;
    excludedReason?: string;
    counted: boolean;
  }

  const resolved: MtResolved[] = [];
  const activeJumps: MtResolved[] = [];

  for (const slot of sortedSlots) {
    const skill = skillsById.get(slot.skillId);
    const override = overrideMap.get(slot.slotId);
    const status: SkillOverrideStatus = override?.status ?? 'CREDITED';

    if (!skill) {
      warnings.add('MISSING_SKILL_REF');
      resolved.push({ slot, skill: undefined, dv: null, excludedReason: 'MISSING_SKILL_REF', counted: false });
      continue;
    }

    if (status === 'NOT_RECOGNIZED' || status === 'NOT_EXECUTED') {
      resolved.push({ slot, skill, dv: 0, excludedReason: status, counted: false });
      continue;
    }

    const allowedInLevel =
      skill.source === 'FGI_GAM_SILVER_2026' &&
      skill.gamMeta?.kind === 'MT_JUMP' &&
      Boolean(skill.gamMeta.allowedLevels?.includes(level));

    if (!allowedInLevel) {
      warnings.add('GAM_MAX_DIFFICULTY_EXCEEDED');
      resolved.push({ slot, skill, dv: 0, excludedReason: 'GAM_MAX_DIFFICULTY_EXCEEDED', counted: false });
      continue;
    }

    const dv = skill.difficultyValue ?? null;
    if (dv === null) warnings.add('CUSTOM_MISSING_DV');

    if (activeJumps.length >= 2) {
      resolved.push({ slot, skill, dv, excludedReason: 'MT_EXTRA_JUMP_IGNORED', counted: false });
      continue;
    }

    const entry: MtResolved = { slot, skill, dv, counted: dv !== null };
    resolved.push(entry);
    if (dv !== null) activeJumps.push(entry);
  }

  const j1 = activeJumps[0];
  const j2 = activeJumps[1];
  const jump1DV = j1?.dv ?? 0;
  const jump2DV = j2?.dv ?? 0;

  if (activeJumps.length === 1) {
    warnings.add('GAM_MT_NEEDS_TWO');
  } else if (activeJumps.length === 2 && j1?.skill && j2?.skill) {
    const m1 = j1.skill.gamMeta?.mtMatrix;
    const m2 = j2.skill.gamMeta?.mtMatrix;
    if (m1 !== undefined && m2 !== undefined && m1 === m2) {
      warnings.add('GAM_MT_SAME_MATRIX');
    }
  }

  const j1Highlighted = Boolean(j1?.skill?.gamMeta?.bonusHighlightedLevels?.includes(bonusKey));
  const j2Highlighted = Boolean(j2?.skill?.gamMeta?.bonusHighlightedLevels?.includes(bonusKey));
  const bonus1 = (j1Highlighted || j2Highlighted) && activeJumps.length > 0 ? 0.5 : 0;

  const baseAverage =
    activeJumps.length === 2
      ? round3((jump1DV + jump2DV) / 2)
      : activeJumps.length === 1
        ? round3(jump1DV)
        : 0;

  const total =
    activeJumps.length === 2
      ? round3(((jump1DV + bonus1) + jump2DV) / 2)
      : activeJumps.length === 1
        ? round3(jump1DV + bonus1)
        : 0;

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: baseAverage,
      countedCount: activeJumps.length,
      maxCounted: 2,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: activeJumps.length === 2 ? round3(bonus1 / 2) : bonus1,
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
      program: 'GAM_SILVER_FREE',
      bonusTotal: bonus1,
      gamBonusTotal: bonus1,
      gamBonusCount: bonus1 > 0 ? 1 : 0,
      gamMaxBonuses: 1,
      gamVeTotal: baseAverage,
      countedCells: activeJumps.length,
      maxCells: 2,
      vault1D: j1 ? jump1DV : null,
      vault2D: j2 ? jump2DV : null,
      vtBonusAwarded: bonus1 > 0,
    },
    fgiDeductions: [],
  };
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

function calculateFreeApparatus(
  routine: Routine,
  level: Exclude<GamSilverLevel, 'ECCELLENZA'>,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  const maxLetter: DifficultyLetter = level === 'LC' ? 'B' : 'A';
  const maxDV = LETTER_VALUE[maxLetter];

  if (routine.slots.length === 0) {
    return emptyResult('GAM_SILVER_FREE', 8, { maxDifficulty: maxLetter, maxBonuses: 4 });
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
      .filter((item) => item.skill && isValidSilverDismount(item.skill, level))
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
  const fgiDeductions = buildShortExerciseDeductions(executedCount);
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

function calculateEccellenzaVault(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  if (routine.slots.length === 0) {
    return emptyResult('GAM_SILVER_ECCELLENZA', 1, { dvCap: 3.2, maxBonuses: 0 });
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

function calculateEccellenzaNonVault(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  if (routine.slots.length === 0) {
    return emptyResult('GAM_SILVER_ECCELLENZA', 8, { maxDifficulty: 'C', maxBonuses: 0, ecMax: 1.5 });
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
      .filter((item) => item.skill && isValidSilverDismount(item.skill, 'ECCELLENZA'))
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
  const fgiDeductions = buildShortExerciseDeductions(executedCount);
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

/**
 * Pure FGI GAM Silver 2026 D-Score / VE engine (Individual rules):
 * - LA / LB / LC Free (FX, PH Fungo, PB, HB Sbarra Bassa): VE + GB1–GB4 bonuses (no EGE, no CV, no stuck-landing)
 * - LA / LB / LC VT: 1 vault + optional +0.50 highlighted bonus
 * - LA / LB / LC MT: 2 jumps of different matrix, average + optional +0.50 highlighted bonus on Jump 1
 * - Eccellenza "CdP Silver": 7+dismount (max C), max 3 EGE x 0.50 = 1.50, VT <= 3.2, A3 CSM without penalty
 */
export function calculateGamSilverDScore(
  routine: Routine,
  skills: readonly Skill[],
  context: DScoreContext,
): DScoreResult {
  const skillsById = getSkillMap(skills);
  const level: GamSilverLevel = routine.gamSilverLevel ?? 'LA';

  if (level === 'ECCELLENZA') {
    if (routine.isVault || routine.apparatus === 'VT') {
      return calculateEccellenzaVault(routine, skillsById, context);
    }
    return calculateEccellenzaNonVault(routine, skillsById, context);
  }

  if (routine.isVault || routine.apparatus === 'VT') {
    return calculateFreeVault(routine, level, skillsById, context);
  }

  if (routine.apparatus === 'MT') {
    return calculateMiniTrampolino(routine, level, skillsById, context);
  }

  return calculateFreeApparatus(routine, level, skillsById, context);
}
