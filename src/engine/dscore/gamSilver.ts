import type {
  GamSilverAgeGroup,
  GamSilverLevel,
  Routine,
  Skill,
  SkillOverrideStatus,
} from '../../types';
import { round3, type DScoreWarningCode } from './constants';
import { getSkillMap, type DScoreContext, type DScoreResult } from './index';
import {
  calculateGamSilverEccellenzaNonVault,
  calculateGamSilverEccellenzaVault,
} from './gamSilverEccellenza';
import {
  calculateGamSilverFreeApparatus,
  createGamSilverEmptyResult,
  getGamSilverMtBonusKey,
} from './gamSilverFree';

export { getGamSilverMtBonusKey };

function calculateFreeVault(
  routine: Routine,
  level: Exclude<GamSilverLevel, 'ECCELLENZA'>,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
): DScoreResult {
  if (routine.slots.length === 0) {
    return createGamSilverEmptyResult('GAM_SILVER_FREE', 1, { maxBonuses: 1 });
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
    return createGamSilverEmptyResult('GAM_SILVER_FREE', 2, { maxBonuses: 1 });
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
      return calculateGamSilverEccellenzaVault(routine, skillsById, context);
    }
    return calculateGamSilverEccellenzaNonVault(routine, skillsById, context);
  }

  if (routine.isVault || routine.apparatus === 'VT') {
    return calculateFreeVault(routine, level, skillsById, context);
  }

  if (routine.apparatus === 'MT') {
    return calculateMiniTrampolino(routine, level, skillsById, context);
  }

  return calculateGamSilverFreeApparatus(routine, level, skillsById, context);
}
