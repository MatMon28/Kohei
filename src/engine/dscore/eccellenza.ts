import type { Routine, Skill, SkillOverrideStatus } from '../../types';
import { evaluateConnections } from './connections';
import {
  downgradeDV,
  LETTER_VALUE,
  round3,
  valueToLetter,
  type DScoreWarningCode,
  type FgiDeduction,
} from './constants';
import { evaluateElementGroups, type ElementGroupEval } from './elementGroups';
import { getSkillMap, type DScoreBreakdownLine, type DScoreContext, type DScoreResult } from './index';
import { applyCopRepetitions, checkJuniorProhibitedElements, type ResolvedSlot } from './selection';

const BB_EXCLUDED_CR_CODES = new Set([
  '1.303', '1.403', '1.304', '1.207', '1.308', '1.514',
  '4.203', '4.204', '4.304', '4.105', '4.305', '4.206',
  '4.306', '4.207', '4.307', '5.405', '5.505',
]);

const categoryOf = (skill: Skill | undefined): 'DANCE' | 'ACRO' | 'OTHER' => {
  if (!skill) return 'OTHER';
  if (skill.copMeta?.category === 'DANCE') return 'DANCE';
  if (skill.copMeta?.category === 'ACRO' || skill.isDismount || skill.copMeta?.category === 'DISMOUNT') return 'ACRO';
  return 'OTHER';
};

const isFxValidTwoFootAcro = (skill: Skill | undefined): boolean => {
  if (!skill) return false;
  if (skill.copMeta?.category !== 'ACRO' || !skill.copMeta?.isSalto) return false;
  return !/\b(aerial|free\s+cartwheel|free\s+walkover|senza\s+mani)\b/i.test(`${skill.nameEn} ${skill.nameIt ?? ''}`);
};

const isBbRollHoldOrHandstand = (skill: Skill | undefined): boolean => {
  if (!skill) return true;
  if (BB_EXCLUDED_CR_CODES.has(skill.codeNumber ?? '')) return true;
  return /(handstand|hdst|hold|verticale|tenuta|\broll\b|capovolta)/i.test(`${skill.nameEn} ${skill.nameIt ?? ''}`);
};

function shortExerciseDeductions(executedCount: number, isAvanzato: boolean): FgiDeduction[] {
  if (isAvanzato) {
    if (executedCount >= 6) return [];
    if (executedCount === 5) return [{ code: 'ECC_SHORT_5_EL', penalty: 2.0 }];
    if (executedCount === 4) return [{ code: 'ECC_SHORT_3_4_EL', penalty: 2.0 }];
    if (executedCount === 3) return [{ code: 'ECC_SHORT_3_EL_AVZ', penalty: 5.0 }];
    if (executedCount >= 1) return [{ code: 'ECC_SHORT_1_2_EL', penalty: 5.0 }];
    return [{ code: 'ECC_SHORT_0_EL', penalty: 10.0 }];
  }
  if (executedCount >= 5) return [];
  if (executedCount >= 3) return [{ code: 'ECC_SHORT_3_4_EL', penalty: 2.0 }];
  if (executedCount >= 1) return [{ code: 'ECC_SHORT_1_2_EL', penalty: 5.0 }];
  return [{ code: 'ECC_SHORT_0_EL', penalty: 10.0 }];
}

function evaluateEccellenzaVault(
  routine: Routine,
  byId: ReadonlyMap<string, Skill>,
  context: DScoreContext,
  isAvanzato: boolean,
): DScoreResult {
  const warnings: DScoreWarningCode[] = [];
  const slot = routine.slots[0];
  const vaultSkill = slot ? byId.get(slot.skillId) : undefined;
  const override = slot ? (context.overrides ?? []).find((o) => o.slotId === slot.slotId) : undefined;
  const isExcluded = override?.status === 'NOT_RECOGNIZED' || override?.status === 'NOT_EXECUTED';

  const rawDV = isExcluded ? 0 : (vaultSkill?.difficultyValue ?? routine.manualDScore ?? null);
  const group = vaultSkill?.copMeta?.vaultGroup ?? vaultSkill?.elementGroup ?? routine.vaultGroup;
  const maxDV = isAvanzato ? 3.4 : 2.8;

  if (context.category === 'JUNIOR' && vaultSkill?.copMeta?.juniorProhibited) {
    warnings.push('JUNIOR_PROHIBITED_ELEMENT');
  }

  let total: number | null = rawDV;
  if (rawDV !== null && !isExcluded) {
    if (!isAvanzato && group !== undefined && group !== 1) {
      warnings.push('ECC_VT_GROUP_1_ONLY');
      total = 0;
    } else if (rawDV > maxDV) {
      warnings.push('ECC_VT_VALUE_EXCEEDED');
      total = 0;
    } else {
      total = round3(rawDV);
    }
  }

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: total ?? 0,
      countedCount: total !== null && total > 0 ? 1 : 0,
      maxCounted: 1,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: 0,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown: slot
      ? [{
        slotId: slot.slotId,
        skillId: slot.skillId,
        counted: Boolean(total && total > 0),
        difficultyValue: rawDV,
        connectionValue: 0,
        autoConnectionBonus: 0,
        effectiveConnectionBonus: 0,
        excludedReason: isExcluded ? override?.status : undefined,
      }]
      : [],
    warnings,
    fgiMeta: {
      program: 'ECCELLENZA',
      dvCap: maxDV,
      countedCells: total !== null && total > 0 ? 1 : 0,
      maxCells: 1,
    },
    fgiDeductions: [],
  };
}

function emptyEccellenzaResult(maxCounted: number, dvCap: number): DScoreResult {
  return {
    status: 'OK',
    total: null,
    components: {
      difficultyValueTotal: 0,
      countedCount: 0,
      maxCounted,
      elementGroupTotal: 0,
      elementGroups: [1, 2, 3].map((group) => ({ group, satisfied: false, awarded: 0 })),
      dismountBonus: 0,
      connectionTotal: 0,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown: [],
    warnings: [],
    fgiMeta: {
      program: 'ECCELLENZA',
      rawDvTotal: 0,
      dvCap,
      ecTotal: 0,
      ecMax: 1.5,
      bonusTotal: 0,
      countedCells: 0,
      maxCells: maxCounted,
    },
    fgiDeductions: [],
  };
}

function resolveEccellenzaSlots(
  routine: Routine,
  byId: ReadonlyMap<string, Skill>,
  context: DScoreContext,
  isAvanzato: boolean,
  warnings: Set<DScoreWarningCode>,
): ResolvedSlot[] {
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);
  const capSingleAtC = !isAvanzato && (routine.apparatus === 'BB' || routine.apparatus === 'FX');

  const resolved: ResolvedSlot[] = sortedSlots.map((slot, index) => {
    const skill = byId.get(slot.skillId);
    const override = overrideMap.get(slot.slotId);
    const overrideStatus: SkillOverrideStatus = override?.status ?? 'CREDITED';

    if (!skill) {
      warnings.add('MISSING_SKILL_REF');
      return {
        slot, index, skill: undefined, effectiveDV: null, overrideStatus,
        excludedReason: 'MISSING_SKILL_REF', counted: false, isSelectedDismount: false,
      };
    }

    const baseDV = skill.difficultyValue ?? (skill.difficultyLetter ? LETTER_VALUE[skill.difficultyLetter] : undefined);
    if (baseDV === undefined) warnings.add('CUSTOM_MISSING_DV');

    if (overrideStatus === 'NOT_RECOGNIZED' || overrideStatus === 'NOT_EXECUTED') {
      return {
        slot, index, skill, effectiveDV: null, effectiveLetter: undefined, overrideStatus,
        excludedReason: overrideStatus, counted: false, isSelectedDismount: false,
      };
    }

    let effectiveDV = baseDV ?? null;
    if (overrideStatus === 'DOWNGRADED' && effectiveDV !== null) {
      effectiveDV = downgradeDV(effectiveDV, override?.downgradedTo);
    }
    if (capSingleAtC && effectiveDV !== null && effectiveDV > 0.3) {
      effectiveDV = 0.3;
    }

    return {
      slot, index, skill, effectiveDV,
      effectiveLetter: valueToLetter(effectiveDV),
      overrideStatus, counted: false, isSelectedDismount: false,
    };
  });

  const seenKeys = new Set<string>();
  for (const item of resolved) {
    if (item.excludedReason || !item.skill) continue;
    const key = item.skill.codeNumber ? `${item.skill.apparatus}:${item.skill.codeNumber}` : item.slot.skillId;
    if (seenKeys.has(key)) {
      item.excludedReason = 'DUPLICATE_ELEMENT';
      warnings.add('DUPLICATE_ELEMENT');
    } else {
      seenKeys.add(key);
    }
  }

  applyCopRepetitions(resolved, 'WAG', routine.apparatus, warnings, { skipWagFxAcroLines: true });
  checkJuniorProhibitedElements(resolved, context.category, warnings);

  return resolved;
}

function selectDanceAcro(
  eligible: ResolvedSlot[],
  selectedDismount: ResolvedSlot | undefined,
  maxTotal: number,
  minAcro: number,
  maxAcro: number,
  minDance: number,
  maxDance: number,
  warnings: Set<DScoreWarningCode>,
): void {
  let acroCount = selectedDismount && categoryOf(selectedDismount.skill) === 'ACRO' ? 1 : 0;
  let danceCount = selectedDismount && categoryOf(selectedDismount.skill) === 'DANCE' ? 1 : 0;
  let totalCount = selectedDismount ? 1 : 0;

  const sorted = eligible
    .filter((item) => !item.isSelectedDismount)
    .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);

  for (const item of sorted) {
    if (totalCount >= maxTotal) break;
    const cat = categoryOf(item.skill);
    if (cat === 'ACRO' && acroCount < minAcro) {
      item.counted = true;
      acroCount += 1;
      totalCount += 1;
    } else if (cat === 'DANCE' && danceCount < minDance) {
      item.counted = true;
      danceCount += 1;
      totalCount += 1;
    }
  }

  for (const item of sorted) {
    if (totalCount >= maxTotal) break;
    if (item.counted) continue;
    const cat = categoryOf(item.skill);
    if (cat === 'ACRO' && acroCount >= maxAcro) {
      item.excludedReason = 'WAG_DANCE_ACRO_IMBALANCE';
      warnings.add('WAG_DANCE_ACRO_IMBALANCE');
      continue;
    }
    if (cat === 'DANCE' && danceCount >= maxDance) {
      item.excludedReason = 'WAG_DANCE_ACRO_IMBALANCE';
      warnings.add('WAG_DANCE_ACRO_IMBALANCE');
      continue;
    }
    item.counted = true;
    if (cat === 'ACRO') acroCount += 1;
    if (cat === 'DANCE') danceCount += 1;
    totalCount += 1;
  }
}

export function calculateEccellenzaDScore(
  routine: Routine,
  skills: readonly Skill[],
  context: DScoreContext,
): DScoreResult {
  const byId = getSkillMap(skills);
  const isAvanzato = routine.silverLevel?.endsWith('_AVANZATO') ?? false;

  if (routine.isVault || routine.apparatus === 'VT') {
    return evaluateEccellenzaVault(routine, byId, context, isAvanzato);
  }

  const maxCounted = isAvanzato ? 7 : 6;
  const dvCap = isAvanzato ? 1.5 : 1.0;

  if (routine.slots.length === 0) {
    return emptyEccellenzaResult(maxCounted, dvCap);
  }

  const warnings = new Set<DScoreWarningCode>();
  const resolved = resolveEccellenzaSlots(routine, byId, context, isAvanzato, warnings);
  const executedCount = resolved.filter(
    (item) => item.skill && item.overrideStatus !== 'NOT_RECOGNIZED' && item.overrideStatus !== 'NOT_EXECUTED',
  ).length;
  const eligible = resolved.filter((item) => !item.excludedReason && item.skill && item.effectiveDV !== null);

  let selectedDismount: ResolvedSlot | undefined;
  if (routine.apparatus === 'UB' || routine.apparatus === 'BB') {
    for (let i = resolved.length - 1; i >= 0; i -= 1) {
      const item = resolved[i];
      if (!item.excludedReason && item.skill?.isDismount && item.effectiveDV !== null) {
        selectedDismount = item;
        item.isSelectedDismount = true;
        item.counted = true;
        break;
      }
    }
    if (!selectedDismount && eligible.length > 0) warnings.add('MISSING_DISMOUNT');
  }

  if (routine.apparatus === 'UB') {
    const limit = selectedDismount ? maxCounted - 1 : maxCounted - 1;
    const sorted = eligible
      .filter((item) => !item.isSelectedDismount)
      .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
    for (const item of sorted.slice(0, limit)) item.counted = true;
  } else if (routine.apparatus === 'BB') {
    if (!isAvanzato) {
      const maxTotal = selectedDismount ? 6 : 5;
      const maxAcro = selectedDismount ? 3 : 2;
      selectDanceAcro(eligible, selectedDismount, maxTotal, maxAcro, maxAcro, 3, 3, warnings);
    } else {
      const maxTotal = selectedDismount ? 7 : 6;
      const maxAcro = selectedDismount ? 4 : 3;
      selectDanceAcro(eligible, selectedDismount, maxTotal, Math.min(3, maxAcro), maxAcro, 3, 4, warnings);
    }
  } else if (routine.apparatus === 'FX') {
    if (!isAvanzato) {
      const validAcro = eligible.filter((item) => isFxValidTwoFootAcro(item.skill));
      if (validAcro.length >= 2) {
        selectedDismount = validAcro[validAcro.length - 1];
        selectedDismount.isSelectedDismount = true;
        selectedDismount.counted = true;
      } else if (validAcro.length === 1) {
        warnings.add('ECC_FX_SINGLE_ACRO_NO_DISMOUNT');
      } else if (eligible.length > 0) {
        warnings.add('MISSING_DISMOUNT');
      }
      const maxTotal = selectedDismount ? 6 : 5;
      const maxAcro = selectedDismount ? 3 : 1;
      selectDanceAcro(eligible, selectedDismount, maxTotal, Math.min(2, maxAcro), maxAcro, 3, 4, warnings);
    } else {
      // Avanzato FX: best 7 (3–4 Acro incl. dismount + 4–3 Dance)
      const acroSlots = eligible.filter((item) => categoryOf(item.skill) === 'ACRO');
      if (acroSlots.length >= 2) {
        selectedDismount = acroSlots[acroSlots.length - 1];
        selectedDismount.isSelectedDismount = true;
        selectedDismount.counted = true;
      } else if (eligible.length > 0) {
        warnings.add('MISSING_DISMOUNT');
      }
      const maxTotal = selectedDismount ? 7 : 6;
      const maxAcro = selectedDismount ? 4 : 3;
      selectDanceAcro(eligible, selectedDismount, maxTotal, Math.min(3, maxAcro), maxAcro, 3, 4, warnings);
    }
  }

  // Composition Requirements (3 × 0.50 = 1.50)
  let elementGroups: ElementGroupEval[] = [];
  if (routine.apparatus === 'UB') {
    if (!isAvanzato) {
      const hasGiant = eligible.some(
        (i) => i.skill?.elementGroup === 3 && /\b(giant|granvolta)\b/i.test(`${i.skill.nameEn} ${i.skill.nameIt ?? ''}`),
      );
      const hasCloseCircle = eligible.some((i) => {
        const s = i.skill;
        if (!s || /\b(giant|granvolta)\b/i.test(`${s.nameEn} ${s.nameIt ?? ''}`)) return false;
        if (s.elementGroup === 4 || s.elementGroup === 5 || s.copMeta?.isGripOrCloseCircle360) return true;
        return s.elementGroup === 2 && !/\bcast\b/i.test(s.nameEn) && /\b(circle|hip|clear|weiler|giro)\b/i.test(`${s.nameEn} ${s.nameIt ?? ''}`);
      });
      const hasDismount = Boolean(selectedDismount);
      elementGroups = [
        { group: 1, satisfied: hasGiant, awarded: hasGiant ? 0.5 : 0 },
        { group: 2, satisfied: hasCloseCircle, awarded: hasCloseCircle ? 0.5 : 0 },
        { group: 3, satisfied: hasDismount, awarded: hasDismount ? 0.5 : 0 },
      ];
    } else {
      const copEg = evaluateElementGroups('WAG', 'SENIOR', 'UB', resolved, context.hasFall);
      const satisfiedCount = Math.min(2, copEg.elementGroups.filter((g) => g.satisfied).length);
      const hasDismount = Boolean(selectedDismount);
      elementGroups = [
        { group: 1, satisfied: satisfiedCount >= 1, awarded: satisfiedCount >= 1 ? 0.5 : 0 },
        { group: 2, satisfied: satisfiedCount >= 2, awarded: satisfiedCount >= 2 ? 0.5 : 0 },
        { group: 3, satisfied: hasDismount, awarded: hasDismount ? 0.5 : 0 },
      ];
    }
  } else if (routine.apparatus === 'BB') {
    if (!isAvanzato) {
      const onBeamAcro = eligible.filter(
        (i) => !i.isSelectedDismount && !i.skill?.isDismount && i.skill?.copMeta?.category === 'ACRO' && !isBbRollHoldOrHandstand(i.skill),
      );
      const dirs = new Set(
        onBeamAcro.map((i) => i.skill?.copMeta?.direction).filter((d) => d === 'FWD' || d === 'BWD' || d === 'SIDE'),
      );
      const cr1 = onBeamAcro.length >= 1;
      const cr2 = dirs.size >= 2;
      const copBb = evaluateElementGroups('WAG', 'SENIOR', 'BB', resolved, context.hasFall);
      const cr3 = Boolean(copBb.elementGroups[0]?.satisfied);
      elementGroups = [
        { group: 1, satisfied: cr1, awarded: cr1 ? 0.5 : 0 },
        { group: 2, satisfied: cr2, awarded: cr2 ? 0.5 : 0 },
        { group: 3, satisfied: cr3, awarded: cr3 ? 0.5 : 0 },
      ];
    } else {
      const copBb = evaluateElementGroups('WAG', 'SENIOR', 'BB', resolved, context.hasFall);
      const satisfiedCount = Math.min(3, copBb.elementGroups.filter((g) => g.satisfied).length);
      elementGroups = [1, 2, 3].map((idx) => ({
        group: idx,
        satisfied: satisfiedCount >= idx,
        awarded: satisfiedCount >= idx ? 0.5 : 0,
      }));
    }
  } else if (routine.apparatus === 'FX') {
    if (!isAvanzato) {
      const validAcro = eligible.filter((i) => isFxValidTwoFootAcro(i.skill));
      const cr1 = validAcro.some((i) => i.skill?.copMeta?.direction === 'BWD');
      const cr2 = validAcro.some((i) => i.skill?.copMeta?.direction === 'FWD');
      const copFx = evaluateElementGroups('WAG', 'SENIOR', 'FX', resolved, context.hasFall);
      const cr3 = Boolean(copFx.elementGroups[0]?.satisfied);
      elementGroups = [
        { group: 1, satisfied: cr1, awarded: cr1 ? 0.5 : 0 },
        { group: 2, satisfied: cr2, awarded: cr2 ? 0.5 : 0 },
        { group: 3, satisfied: cr3, awarded: cr3 ? 0.5 : 0 },
      ];
    } else {
      const copFx = evaluateElementGroups('WAG', 'SENIOR', 'FX', resolved, context.hasFall);
      const satisfiedCount = Math.min(3, copFx.elementGroups.filter((g) => g.satisfied).length);
      elementGroups = [1, 2, 3].map((idx) => ({
        group: idx,
        satisfied: satisfiedCount >= idx,
        awarded: satisfiedCount >= idx ? 0.5 : 0,
      }));
    }
  }

  const { autoBySlot, effectiveBySlot, connectionTotal, manualConnectionTotal, seriesBonusTotal } = evaluateConnections(
    'WAG',
    routine.apparatus,
    resolved,
    context.hasFall,
  );

  const countedLines = resolved.filter((item) => item.counted && item.effectiveDV !== null);
  const rawDvTotal = round3(countedLines.reduce((sum, item) => sum + (item.effectiveDV ?? 0), 0));
  const difficultyValueTotal = Math.min(dvCap, rawDvTotal);
  if (rawDvTotal > dvCap) warnings.add('ECC_DV_CAPPED');

  const elementGroupTotal = round3(elementGroups.reduce((sum, g) => sum + g.awarded, 0));
  const total = round3(difficultyValueTotal + elementGroupTotal + connectionTotal + seriesBonusTotal);
  const fgiDeductions = shortExerciseDeductions(executedCount, isAvanzato);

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
      maxCounted,
      elementGroupTotal,
      elementGroups,
      dismountBonus: 0,
      connectionTotal,
      seriesBonusTotal,
    },
    manualConnectionTotal,
    breakdown,
    warnings: [...warnings],
    fgiMeta: {
      program: 'ECCELLENZA',
      rawDvTotal,
      dvCap,
      ecTotal: elementGroupTotal,
      ecMax: 1.5,
      bonusTotal: round3(connectionTotal + seriesBonusTotal),
      countedCells: countedLines.length,
      maxCells: maxCounted,
    },
    fgiDeductions,
  };
}
