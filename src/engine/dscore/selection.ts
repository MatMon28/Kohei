import type { Apparatus, Category, DifficultyLetter, Discipline, Routine, RoutineSlot, Skill, SkillOverride, SkillOverrideStatus } from '../../types';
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

// MAG PB Special Repetition families (MAG CoP Art. 14.2.2.4)
const PB_GIANT_CODES = new Set(['III.21', 'III.22', 'III.29', 'III.30', 'III.42', 'III.46', 'III.48']);
const PB_FELGE_CODES = new Set(['III.106', 'III.107', 'III.108', 'III.114', 'III.119', 'III.120', 'III.130', 'III.131', 'III.137']);
const PB_UPRISE_CODES = new Set(['I.5', 'I.6', 'I.11', 'I.12', 'I.15', 'I.17', 'I.18']);

function isMagFxStrengthCode(codeNumber: string | undefined): boolean {
  if (!codeNumber) return false;
  const m = codeNumber.match(/^I\.(\d+)$/);
  if (!m) return false;
  const n = Number(m[1]);
  return n >= 1 && n <= 48 && n !== 19 && n !== 31;
}

function isMagFxCircleFlairRussianCode(codeNumber: string | undefined): boolean {
  if (!codeNumber) return false;
  const m = codeNumber.match(/^I\.(\d+)$/);
  if (!m) return false;
  const n = Number(m[1]);
  return n >= 79 && n <= 108;
}

function applySpecialRepetitionCap(
  resolved: ResolvedSlot[],
  predicate: (item: ResolvedSlot) => boolean,
  limit: number,
  warnings: Set<DScoreWarningCode>,
): void {
  const matching = resolved
    .filter((item) => !item.excludedReason && item.skill && predicate(item))
    .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
  if (matching.length > limit) {
    warnings.add('SPECIAL_REPETITION_CAP');
    for (const excess of matching.slice(limit)) {
      excess.excludedReason = 'SPECIAL_REPETITION_CAP';
    }
  }
}

/**
 * Counts contiguous `connectedToNext` runs of non-excluded ACRO elements
 * on WAG Floor Exercise that contain at least 1 salto.
 */
export function countWagFxAcroLines(resolved: readonly ResolvedSlot[]): ResolvedSlot[][] {
  const lines: ResolvedSlot[][] = [];
  let current: ResolvedSlot[] = [];

  for (let i = 0; i < resolved.length; i += 1) {
    const item = resolved[i];
    const isAcro = !item.excludedReason && item.skill && item.effectiveDV !== null && categoryOf(item.skill) === 'ACRO';
    if (isAcro) {
      current.push(item);
      if (!item.slot.connectedToNext) {
        if (current.some((s) => s.skill?.copMeta?.isSalto)) lines.push(current);
        current = [];
      }
    } else {
      if (current.length > 0 && current.some((s) => s.skill?.copMeta?.isSalto)) lines.push(current);
      current = [];
    }
  }
  if (current.length > 0 && current.some((s) => s.skill?.copMeta?.isSalto)) {
    lines.push(current);
  }
  return lines;
}

export function selectCountingSlots(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  discipline: Discipline,
  category: Category,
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

    // WAG Junior DV restriction: max E (0.50) per element (WAG CoP 7.2 & 7.4, p. 182)
    if (discipline === 'WAG' && category === 'JUNIOR' && effectiveDV !== null && effectiveDV > 0.5) {
      effectiveDV = 0.5;
      effectiveLetter = 'E';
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

  // 2. Apparatus special repetition & strength caps
  if (discipline === 'MAG' && routine.apparatus === 'SR') {
    // MAG CoP Art. 12.2.2.3: max 3 consecutive EG II/III elements.
    // Even NOT_RECOGNIZED EG II/III elements count toward consecutive run (12.2.2.3c).
    // Only a recognised B+ swing element from EG I (excluding kip/back kip) resets the counter (12.2.2.3b).
    let consecutive = 0;
    for (const item of resolved) {
      if (!item.skill || item.overrideStatus === 'NOT_EXECUTED') continue;
      const isStrength = item.skill.copMeta?.isStrengthHold || item.skill.elementGroup === 2 || item.skill.elementGroup === 3;
      if (isStrength) {
        consecutive += 1;
        if (consecutive > 3 && !item.excludedReason) {
          item.excludedReason = 'SR_STRENGTH_CONSECUTIVE_CAP';
          warnings.add('SR_STRENGTH_CONSECUTIVE_CAP');
        }
      } else if (
        !item.excludedReason &&
        item.skill.elementGroup === 1 &&
        (item.effectiveDV ?? 0) >= 0.2 &&
        !/\bkip\b/i.test(item.skill.nameEn)
      ) {
        consecutive = 0;
      }
    }
  } else if (discipline === 'MAG' && routine.apparatus === 'PB') {
    // MAG CoP Art. 14.2.2.4: max 2 Giants to HSTD, max 2 Felges to HSTD, max 2 Front Uprises to HSTD
    applySpecialRepetitionCap(resolved, (i) => PB_GIANT_CODES.has(i.skill?.codeNumber ?? ''), 2, warnings);
    applySpecialRepetitionCap(resolved, (i) => PB_FELGE_CODES.has(i.skill?.codeNumber ?? ''), 2, warnings);
    applySpecialRepetitionCap(resolved, (i) => PB_UPRISE_CODES.has(i.skill?.codeNumber ?? ''), 2, warnings);
  } else if (discipline === 'MAG' && routine.apparatus === 'FX') {
    // MAG CoP Art. 10.2.2.7: max 1 strength element, max 1 circle/flair/Russian element
    applySpecialRepetitionCap(resolved, (i) => isMagFxStrengthCode(i.skill?.codeNumber), 1, warnings);
    applySpecialRepetitionCap(resolved, (i) => isMagFxCircleFlairRussianCode(i.skill?.codeNumber), 1, warnings);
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
    let maxTotal = 8;
    let maxAcro = 5;
    const maxDance = 5;

    if (routine.apparatus === 'BB' && !selectedDismount) {
      maxTotal = 7;
      maxAcro = 4;
    } else if (routine.apparatus === 'FX') {
      const fxLines = countWagFxAcroLines(resolved);
      if (resolved.length > 0 && fxLines.length <= 1) {
        maxTotal = 7;
        maxAcro = 4;
        warnings.add('MISSING_DISMOUNT');
      }
    }

    let danceCount = selectedDismount && categoryOf(selectedDismount.skill) === 'DANCE' ? 1 : 0;
    let acroCount = selectedDismount && categoryOf(selectedDismount.skill) === 'ACRO' ? 1 : 0;
    let totalCount = selectedDismount ? 1 : 0;

    // Reserve up to 3 Dance and 3 Acro first (respecting maxDance/maxAcro/maxTotal)
    for (const item of eligibleNonDismount) {
      if (totalCount >= maxTotal) break;
      const cat = categoryOf(item.skill);
      if (cat === 'DANCE' && danceCount < Math.min(3, maxDance)) {
        item.counted = true;
        danceCount += 1;
        totalCount += 1;
      } else if (cat === 'ACRO' && acroCount < Math.min(3, maxAcro)) {
        item.counted = true;
        acroCount += 1;
        totalCount += 1;
      }
    }
    // Fill remaining up to maxTotal respecting maxDance / maxAcro
    for (const item of eligibleNonDismount) {
      if (totalCount >= maxTotal) break;
      if (item.counted) continue;
      const cat = categoryOf(item.skill);
      if (cat === 'DANCE' && danceCount >= maxDance) {
        item.excludedReason = 'WAG_DANCE_ACRO_IMBALANCE';
        warnings.add('WAG_DANCE_ACRO_IMBALANCE');
        continue;
      }
      if (cat === 'ACRO' && acroCount >= maxAcro) {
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
    const egMaxDV = new Map<number, number>();
    if (selectedDismount?.skill?.elementGroup) {
      egCounts.set(selectedDismount.skill.elementGroup, 1);
      egMaxDV.set(selectedDismount.skill.elementGroup, selectedDismount.effectiveDV ?? 0);
    }

    // MAG HB 5th flight exception (Art. 15.2.2.6): allow up to 5 EG II flights if >=2 are connected
    let hbHasConnectedFlights = false;
    if (routine.apparatus === 'HB') {
      for (let i = 0; i < resolved.length - 1; i += 1) {
        const a = resolved[i];
        const b = resolved[i + 1];
        if (!a.excludedReason && !b.excludedReason && a.slot.connectedToNext &&
            a.skill?.elementGroup === 2 && b.skill?.elementGroup === 2) {
          hbHasConnectedFlights = true;
          break;
        }
      }
    }
    const egCap = (eg: number) => (routine.apparatus === 'HB' && eg === 2 && hbHasConnectedFlights ? 5 : 4);
    const maxNonDismount = selectedDismount ? 7 : (needsDismount ? 7 : 8);
    const threshold = category === 'JUNIOR' ? 0.3 : 0.4;

    const egGain = (item: ResolvedSlot): number => {
      const eg = item.skill?.elementGroup;
      if (eg === undefined || (routine.apparatus !== 'FX' && eg === 4)) return 0;
      const curCount = egCounts.get(eg) ?? 0;
      const curMax = egMaxDV.get(eg) ?? 0;
      const dv = item.effectiveDV ?? 0;
      const curVal = curCount === 0 ? 0 : (eg === 1 ? 0.5 : (curMax >= threshold ? 0.5 : 0.3));
      const nextVal = eg === 1 ? 0.5 : (Math.max(curMax, dv) >= threshold ? 0.5 : 0.3);
      return nextVal - curVal;
    };

    const remaining = [...eligibleNonDismount];
    let picked = 0;
    while (picked < maxNonDismount && remaining.length > 0) {
      const candidates = remaining.filter((item) => {
        const eg = item.skill?.elementGroup;
        return eg === undefined || (egCounts.get(eg) ?? 0) < egCap(eg);
      });
      if (candidates.length === 0) break;

      const topDV = Math.max(...candidates.map((c) => c.effectiveDV ?? 0));
      const tied = candidates.filter((c) => (c.effectiveDV ?? 0) === topDV);
      tied.sort((a, b) => egGain(b) - egGain(a) || a.index - b.index);
      const chosen = tied[0];

      chosen.counted = true;
      picked += 1;
      const eg = chosen.skill?.elementGroup;
      if (eg !== undefined) {
        egCounts.set(eg, (egCounts.get(eg) ?? 0) + 1);
        egMaxDV.set(eg, Math.max(egMaxDV.get(eg) ?? 0, chosen.effectiveDV ?? 0));
      }
      const remIdx = remaining.indexOf(chosen);
      if (remIdx >= 0) remaining.splice(remIdx, 1);
    }
  } else {
    // WAG UB (max 7 non-dismount + 1 dismount = 8; if no dismount, max 7 count)
    for (const item of eligibleNonDismount.slice(0, 7)) {
      item.counted = true;
    }
  }

  return { resolved, warnings: [...warnings] };
}
