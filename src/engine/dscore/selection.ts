import type { Apparatus, DifficultyLetter, Discipline, Routine, RoutineSlot, Skill, SkillOverride, SkillOverrideStatus } from '../../types';
import { downgradeDV, LETTER_VALUE, valueToLetter, type DScoreWarningCode } from './constants';

export interface ResolvedSlot {
  slot: RoutineSlot;
  index: number;
  skill?: Skill;
  effectiveDV: number | null;
  effectiveLetter?: DifficultyLetter;
  overrideStatus: SkillOverrideStatus;
  excludedReason?: string;
  counted: boolean;
  isSelectedDismount: boolean;
}

const hasDismountGroup = (discipline: Discipline, apparatus: Apparatus): boolean =>
  (discipline === 'MAG' && apparatus !== 'FX' && apparatus !== 'VT') ||
  (discipline === 'WAG' && (apparatus === 'UB' || apparatus === 'BB'));

const categoryOf = (skill: Skill | undefined): 'DANCE' | 'ACRO' | 'OTHER' => {
  if (!skill) return 'OTHER';
  if (skill.copMeta?.category === 'DANCE') return 'DANCE';
  if (skill.copMeta?.category === 'ACRO' || skill.isDismount || skill.copMeta?.category === 'DISMOUNT') return 'ACRO';
  return 'OTHER';
};

export function selectCountingSlots(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  discipline: Discipline,
  overrides: readonly SkillOverride[] = [],
): { resolved: ResolvedSlot[]; warnings: DScoreWarningCode[] } {
  const warnings = new Set<DScoreWarningCode>();
  const overrideMap = new Map(overrides.map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);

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

    const baseDV = skill.difficultyValue ?? (skill.difficultyLetter ? LETTER_VALUE[skill.difficultyLetter] : undefined);
    if (baseDV === undefined) warnings.add('CUSTOM_MISSING_DV');

    if (overrideStatus === 'NOT_RECOGNIZED' || overrideStatus === 'NOT_EXECUTED') {
      return {
        slot, index, skill, effectiveDV: null, effectiveLetter: undefined, overrideStatus,
        excludedReason: overrideStatus, counted: false, isSelectedDismount: false,
      };
    }

    let effectiveDV = baseDV ?? null;
    let effectiveLetter = skill.difficultyLetter ?? valueToLetter(effectiveDV);
    if (overrideStatus === 'DOWNGRADED' && effectiveDV !== null) {
      effectiveDV = downgradeDV(effectiveDV, override?.downgradedTo);
      effectiveLetter = valueToLetter(effectiveDV) ?? override?.downgradedTo;
    }

    return {
      slot, index, skill, effectiveDV, effectiveLetter, overrideStatus,
      counted: false, isSelectedDismount: false,
    };
  });

  // 1. Deduplication (same CoP codeNumber on same apparatus, or same custom skillId)
  const seenKeys = new Set<string>();
  for (const item of resolved) {
    if (item.excludedReason || !item.skill) continue;
    const key = item.skill.codeNumber
      ? `${item.skill.apparatus}:${item.skill.codeNumber}`
      : item.slot.skillId;
    if (seenKeys.has(key)) {
      item.excludedReason = 'DUPLICATE_ELEMENT';
      warnings.add('DUPLICATE_ELEMENT');
    } else {
      seenKeys.add(key);
    }
  }

  // 2. Apparatus strength caps (SR max 3 consecutive; PB max 3 total)
  if (discipline === 'MAG' && routine.apparatus === 'SR') {
    let consecutive = 0;
    for (const item of resolved) {
      if (item.excludedReason || !item.skill) continue;
      if (item.skill.copMeta?.isStrengthHold) {
        consecutive += 1;
        if (consecutive > 3) {
          item.excludedReason = 'SR_STRENGTH_CONSECUTIVE_CAP';
          warnings.add('SR_STRENGTH_CONSECUTIVE_CAP');
        }
      } else {
        consecutive = 0;
      }
    }
  } else if (discipline === 'MAG' && routine.apparatus === 'PB') {
    const strengthItems = resolved
      .filter((item) => !item.excludedReason && item.skill?.copMeta?.isStrengthHold)
      .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
    if (strengthItems.length > 3) {
      warnings.add('PB_STRENGTH_TOTAL_CAP');
      for (const excess of strengthItems.slice(3)) {
        excess.excludedReason = 'PB_STRENGTH_TOTAL_CAP';
      }
    }
  }

  // 3. Dismount selection (last eligible slot marked isDismount)
  const needsDismount = hasDismountGroup(discipline, routine.apparatus);
  let selectedDismount: ResolvedSlot | undefined;
  if (needsDismount) {
    for (let i = resolved.length - 1; i >= 0; i -= 1) {
      const item = resolved[i];
      if (!item.excludedReason && item.skill?.isDismount && item.effectiveDV !== null) {
        selectedDismount = item;
        item.isSelectedDismount = true;
        item.counted = true;
        break;
      }
    }
    if (!selectedDismount && resolved.length > 0) {
      warnings.add('MISSING_DISMOUNT');
    }
  }

  // 4. Top-8 counting selection
  const eligibleNonDismount = resolved
    .filter((item) => !item.excludedReason && !item.isSelectedDismount && item.effectiveDV !== null)
    .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);

  if (discipline === 'WAG' && (routine.apparatus === 'BB' || routine.apparatus === 'FX')) {
    let danceCount = selectedDismount && categoryOf(selectedDismount.skill) === 'DANCE' ? 1 : 0;
    let acroCount = selectedDismount && categoryOf(selectedDismount.skill) === 'ACRO' ? 1 : 0;
    let totalCount = selectedDismount ? 1 : 0;

    // Reserve up to 3 Dance and 3 Acro first (max 5 of each)
    for (const item of eligibleNonDismount) {
      if (totalCount >= 8) break;
      const cat = categoryOf(item.skill);
      if (cat === 'DANCE' && danceCount < 3) {
        item.counted = true;
        danceCount += 1;
        totalCount += 1;
      } else if (cat === 'ACRO' && acroCount < 3) {
        item.counted = true;
        acroCount += 1;
        totalCount += 1;
      }
    }
    // Fill remaining up to 8 respecting max 5 of either Dance or Acro
    for (const item of eligibleNonDismount) {
      if (totalCount >= 8) break;
      if (item.counted) continue;
      const cat = categoryOf(item.skill);
      if (cat === 'DANCE' && danceCount >= 5) {
        item.excludedReason = 'WAG_DANCE_ACRO_IMBALANCE';
        warnings.add('WAG_DANCE_ACRO_IMBALANCE');
        continue;
      }
      if (cat === 'ACRO' && acroCount >= 5) {
        item.excludedReason = 'WAG_DANCE_ACRO_IMBALANCE';
        warnings.add('WAG_DANCE_ACRO_IMBALANCE');
        continue;
      }
      item.counted = true;
      if (cat === 'DANCE') danceCount += 1;
      if (cat === 'ACRO') acroCount += 1;
      totalCount += 1;
    }
  } else if (discipline === 'MAG') {
    const egCounts = new Map<number, number>();
    if (selectedDismount?.skill?.elementGroup) {
      egCounts.set(selectedDismount.skill.elementGroup, 1);
    }
    const maxNonDismount = selectedDismount ? 7 : (needsDismount ? 7 : 8);
    let picked = 0;
    for (const item of eligibleNonDismount) {
      if (picked >= maxNonDismount) break;
      const eg = item.skill?.elementGroup;
      if (eg !== undefined && (egCounts.get(eg) ?? 0) >= 4) continue;
      item.counted = true;
      picked += 1;
      if (eg !== undefined) egCounts.set(eg, (egCounts.get(eg) ?? 0) + 1);
    }
  } else {
    // WAG UB
    const maxNonDismount = selectedDismount ? 7 : 7;
    for (const item of eligibleNonDismount.slice(0, maxNonDismount)) {
      item.counted = true;
    }
  }

  return { resolved, warnings: [...warnings] };
}
