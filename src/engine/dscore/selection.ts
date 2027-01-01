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

export interface CopRepetitionOptions {
  /** Skip PH rules that conflict with FGI PH CSM / Fungo rules when true. */
  skipPhRules?: boolean;
  /** Skip SR 3-consecutive strength cap when handled externally. */
  skipSrConsecutive?: boolean;
  /** Skip WAG FX 4-acro-line cap (used by Eccellenza Base post-line acro exception). */
  skipWagFxAcroLines?: boolean;
}

const hasDismountGroup = (discipline: Discipline, apparatus: Apparatus): boolean =>
  (discipline === 'MAG' && apparatus !== 'FX' && apparatus !== 'VT') ||
  (discipline === 'WAG' && (apparatus === 'UB' || apparatus === 'BB'));

const round2 = (n: number): number => Math.round(n * 100) / 100;

const categoryOf = (skill: Skill | undefined): 'DANCE' | 'ACRO' | 'OTHER' => {
  if (!skill) return 'OTHER';
  if (skill.copMeta?.category === 'DANCE') return 'DANCE';
  if (skill.copMeta?.category === 'ACRO' || skill.isDismount || skill.copMeta?.category === 'DISMOUNT') return 'ACRO';
  return 'OTHER';
};

// MAG PB Special Repetition fallbacks for synthetic skills without copMeta.repetitionGroups (MAG CoP Art. 14.2.2.4)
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

const hasRepGroup = (item: ResolvedSlot, group: string): boolean =>
  Boolean(item.skill?.copMeta?.repetitionGroups?.includes(group));

function collectRepGroupsWithPrefix(resolved: readonly ResolvedSlot[], prefix: string): Set<string> {
  const groups = new Set<string>();
  for (const item of resolved) {
    if (item.excludedReason || !item.skill?.copMeta?.repetitionGroups) continue;
    for (const g of item.skill.copMeta.repetitionGroups) {
      if (g.startsWith(prefix)) groups.add(g);
    }
  }
  return groups;
}

function capByHighestDV(
  resolved: ResolvedSlot[],
  predicate: (item: ResolvedSlot) => boolean,
  limit: number,
  warningCode: DScoreWarningCode,
  warnings: Set<DScoreWarningCode>,
  dismountFirst = false,
): void {
  const matching = resolved
    .filter((item) => !item.excludedReason && item.skill && predicate(item))
    .sort((a, b) => {
      if (dismountFirst) {
        const aDmt = a.skill?.isDismount ? 1 : 0;
        const bDmt = b.skill?.isDismount ? 1 : 0;
        if (bDmt !== aDmt) return bDmt - aDmt;
      }
      return (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index;
    });
  if (matching.length > limit) {
    warnings.add(warningCode);
    for (const excess of matching.slice(limit)) {
      excess.excludedReason = warningCode;
    }
  }
}

function capByChronologicalOrder(
  resolved: ResolvedSlot[],
  predicate: (item: ResolvedSlot) => boolean,
  limit: number,
  warningCode: DScoreWarningCode,
  warnings: Set<DScoreWarningCode>,
): void {
  let count = 0;
  for (const item of resolved) {
    if (item.excludedReason || !item.skill || item.effectiveDV === null) continue;
    if (!predicate(item)) continue;
    count += 1;
    if (count > limit) {
      item.excludedReason = warningCode;
      warnings.add(warningCode);
    }
  }
}

function isSrSwingReset(item: ResolvedSlot): boolean {
  return Boolean(
    !item.excludedReason &&
    item.skill &&
    item.skill.elementGroup === 1 &&
    (item.effectiveDV ?? 0) >= 0.2 &&
    !/\bkip\b/i.test(item.skill.nameEn),
  );
}

/**
 * MAG CoP Art. 12.2.2.3: max 3 consecutive EG II/III elements.
 * Even NOT_RECOGNIZED EG II/III elements count toward consecutive run (12.2.2.3c).
 * Only a recognised B+ swing element from EG I (excluding kip/back kip) resets (12.2.2.3b).
 */
function applySrConsecutiveCap(
  resolved: ResolvedSlot[],
  warnings: Set<DScoreWarningCode>,
  allowedResetIndices?: ReadonlySet<number>,
): Set<number> {
  const usedResetIndices = new Set<number>();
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
      isSrSwingReset(item) &&
      (!allowedResetIndices || allowedResetIndices.has(item.index))
    ) {
      if (consecutive > 0) usedResetIndices.add(item.index);
      consecutive = 0;
    }
  }
  return usedResetIndices;
}

/**
 * Data-driven FIG 2025-2028 MAG & WAG repetition rules.
 * Exported for reuse by FGI CoP-backed engines.
 */
export function applyCopRepetitions(
  resolved: ResolvedSlot[],
  discipline: Discipline,
  apparatus: Apparatus,
  warnings: Set<DScoreWarningCode>,
  options?: CopRepetitionOptions,
): void {
  if (discipline === 'MAG' && apparatus === 'FX') {
    capByHighestDV(
      resolved,
      (i) => hasRepGroup(i, 'FX_STRENGTH') || isMagFxStrengthCode(i.skill?.codeNumber),
      1,
      'SPECIAL_REPETITION_CAP',
      warnings,
    );
    capByHighestDV(
      resolved,
      (i) => hasRepGroup(i, 'FX_CIRCLE_FLAIR_RUSSIAN') || isMagFxCircleFlairRussianCode(i.skill?.codeNumber),
      1,
      'SPECIAL_REPETITION_CAP',
      warnings,
    );
  } else if (discipline === 'MAG' && apparatus === 'PH' && !options?.skipPhRules) {
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_CROSS_TRAVEL_33'), 2, 'PH_CROSS_TRAVEL_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_HANDSTAND') && !i.skill?.isDismount, 2, 'PH_HANDSTAND_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_TRAVEL_TONG_FEI'), 1, 'PH_RUSSIAN_TRAVEL_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_TRAVEL_WU_ROTH'), 1, 'PH_RUSSIAN_TRAVEL_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_RUSSIAN_TRAVEL_33'), 2, 'PH_RUSSIAN_TRAVEL_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_TRAVEL_NIN_REYES'), 1, 'PH_SPINDLE_TRAVEL_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_SPINDLE_TRAVEL_33'), 2, 'PH_SPINDLE_TRAVEL_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_FULL_SPINDLE'), 2, 'PH_FULL_SPINDLE_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_BEZUGO_SOHN'), 2, 'PH_BEZUGO_SOHN_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_FLAIR') && !i.skill?.isDismount, 4, 'PH_FLAIR_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_BUSNARI'), 1, 'PH_BUSNARI_CAP', warnings);
    // PH Russian Wendeswings (Art. 11.2.2.3b): dismount counted FIRST, then highest DV
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_RUSSIAN_END'), 1, 'PH_RUSSIAN_CAP', warnings, true);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_RUSSIAN_POMMEL'), 1, 'PH_RUSSIAN_CAP', warnings);
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'PH_RUSSIAN_TOTAL'), 2, 'PH_RUSSIAN_CAP', warnings, true);
  } else if (discipline === 'MAG' && apparatus === 'SR') {
    if (!options?.skipSrConsecutive) {
      applySrConsecutiveCap(resolved, warnings);
    }
    // Art. 12.2.2.4: final strength position per EG (EG 2 and EG 3 separately)
    const finalPosKeys = new Set<string>();
    for (const item of resolved) {
      const eg = item.skill?.elementGroup;
      const pos = item.skill?.copMeta?.srFinalPosition;
      if (!item.excludedReason && (eg === 2 || eg === 3) && pos) {
        finalPosKeys.add(`${eg}:${pos}`);
      }
    }
    for (const key of finalPosKeys) {
      capByHighestDV(
        resolved,
        (i) => `${i.skill?.elementGroup}:${i.skill?.copMeta?.srFinalPosition}` === key,
        1,
        'SR_FINAL_STRENGTH_CAP',
        warnings,
      );
    }
  } else if (discipline === 'MAG' && apparatus === 'PB') {
    capByHighestDV(
      resolved,
      (i) => hasRepGroup(i, 'PB_GIANT_HSTD') || PB_GIANT_CODES.has(i.skill?.codeNumber ?? ''),
      2,
      'SPECIAL_REPETITION_CAP',
      warnings,
    );
    capByHighestDV(
      resolved,
      (i) => hasRepGroup(i, 'PB_FELGE_HSTD') || PB_FELGE_CODES.has(i.skill?.codeNumber ?? ''),
      2,
      'SPECIAL_REPETITION_CAP',
      warnings,
    );
    capByHighestDV(
      resolved,
      (i) => hasRepGroup(i, 'PB_FRONT_UPRISE_HSTD') || PB_UPRISE_CODES.has(i.skill?.codeNumber ?? ''),
      2,
      'SPECIAL_REPETITION_CAP',
      warnings,
    );
    for (const group of collectRepGroupsWithPrefix(resolved, 'PB_SALTO_')) {
      capByHighestDV(resolved, (i) => hasRepGroup(i, group), 1, 'PB_SALTO_VARIATION_CAP', warnings);
    }
  } else if (discipline === 'MAG' && apparatus === 'HB') {
    capByHighestDV(resolved, (i) => hasRepGroup(i, 'HB_ADLER'), 2, 'HB_ADLER_CAP', warnings);
    for (const group of collectRepGroupsWithPrefix(resolved, 'HB_GRIP_')) {
      capByHighestDV(resolved, (i) => hasRepGroup(i, group), 1, 'HB_GRIP_VARIATION_CAP', warnings);
    }
    for (const group of collectRepGroupsWithPrefix(resolved, 'HB_FLIGHT_')) {
      capByHighestDV(resolved, (i) => hasRepGroup(i, group), 2, 'HB_FLIGHT_FAMILY_CAP', warnings);
    }
  } else if (discipline === 'WAG' && apparatus === 'UB') {
    // Sec. 11.2: chronological order caps (only recognized non-null DV count)
    const rootSkills = new Set<string>();
    for (const item of resolved) {
      if (!item.excludedReason && item.skill?.copMeta?.ubRootSkill) {
        rootSkills.add(item.skill.copMeta.ubRootSkill);
      }
    }
    for (const root of rootSkills) {
      capByChronologicalOrder(
        resolved,
        (i) => i.skill?.copMeta?.ubRootSkill === root,
        3,
        'UB_ROOT_SKILL_CAP',
        warnings,
      );
    }
    for (const group of collectRepGroupsWithPrefix(resolved, 'UB_TKATCHEV_')) {
      capByChronologicalOrder(resolved, (i) => hasRepGroup(i, group), 1, 'UB_TKATCHEV_ROW_CAP', warnings);
    }
    capByChronologicalOrder(resolved, (i) => hasRepGroup(i, 'UB_JAEGER'), 1, 'UB_JAEGER_CAP', warnings);
  } else if (discipline === 'WAG' && (apparatus === 'BB' || apparatus === 'FX')) {
    capByChronologicalOrder(resolved, (i) => hasRepGroup(i, 'WAG_WOLF_TURN'), 1, 'WAG_WOLF_TURN_CAP', warnings);
  }
}

/**
 * Warn-only check for elements prohibited for Junior gymnasts.
 * Never subtracts or excludes elements from D-score.
 */
export function checkJuniorProhibitedElements(
  resolved: readonly ResolvedSlot[],
  category: Category,
  warnings: Set<DScoreWarningCode>,
  forceJuniorCheck?: boolean,
): void {
  if (category !== 'JUNIOR' && !forceJuniorCheck) return;
  for (const item of resolved) {
    if (item.overrideStatus === 'NOT_EXECUTED') continue;
    if (item.skill?.copMeta?.juniorProhibited) {
      warnings.add('JUNIOR_PROHIBITED_ELEMENT');
      return;
    }
  }
}

/**
 * Counts contiguous `connectedToNext` runs of ACRO elements on WAG Floor
 * that contain at least 1 salto. Includes NOT_RECOGNIZED saltos (Sec. 13.2).
 */
export function countWagFxAcroLines(resolved: readonly ResolvedSlot[]): ResolvedSlot[][] {
  const lines: ResolvedSlot[][] = [];
  let current: ResolvedSlot[] = [];

  for (let i = 0; i < resolved.length; i += 1) {
    const item = resolved[i];
    const isAcro = Boolean(item.skill) && item.overrideStatus !== 'NOT_EXECUTED' && categoryOf(item.skill) === 'ACRO';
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

function runDismountAndTop8(
  resolved: ResolvedSlot[],
  discipline: Discipline,
  category: Category,
  apparatus: Apparatus,
  warnings: Set<DScoreWarningCode>,
): void {
  for (const item of resolved) {
    item.counted = false;
    item.isSelectedDismount = false;
  }

  // Dismount selection (last eligible slot marked isDismount, or WAG FX last counting line)
  const needsDismount = hasDismountGroup(discipline, apparatus);
  let selectedDismount: ResolvedSlot | undefined;
  let fxMaxTotal = 8;
  let fxMaxAcro = 5;

  if (discipline === 'WAG' && apparatus === 'FX') {
    const fxLines = countWagFxAcroLines(resolved);
    if (fxLines.length > 4) {
      warnings.add('FX_MAX_ACRO_LINES');
      for (const line of fxLines.slice(4)) {
        for (const item of line) {
          if (!item.excludedReason) item.excludedReason = 'FX_MAX_ACRO_LINES';
        }
      }
    }
    const countingLines = fxLines.slice(0, 4);
    if (countingLines.length > 0) {
      const lastLine = countingLines[countingLines.length - 1];
      const lastLineEnd = lastLine[lastLine.length - 1].index;
      for (const item of resolved) {
        if (item.index > lastLineEnd && !item.excludedReason && item.skill && categoryOf(item.skill) === 'ACRO') {
          item.excludedReason = 'FX_MAX_ACRO_LINES';
          warnings.add('FX_MAX_ACRO_LINES');
        }
      }
    }
    if (countingLines.length >= 2) {
      const dmtCandidates = countingLines[countingLines.length - 1]
        .filter((item) => !item.excludedReason && item.effectiveDV !== null && categoryOf(item.skill) === 'ACRO')
        .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
      if (dmtCandidates.length > 0) {
        selectedDismount = dmtCandidates[0];
        selectedDismount.isSelectedDismount = true;
        selectedDismount.counted = true;
      } else {
        fxMaxTotal = 7;
        fxMaxAcro = 4;
        warnings.add('MISSING_DISMOUNT');
      }
    } else if (resolved.length > 0) {
      fxMaxTotal = 7;
      fxMaxAcro = 4;
      warnings.add('MISSING_DISMOUNT');
    }
  } else if (needsDismount) {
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

  const eligibleNonDismount = resolved
    .filter((item) => !item.excludedReason && !item.isSelectedDismount && item.effectiveDV !== null)
    .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);

  if (discipline === 'WAG' && (apparatus === 'BB' || apparatus === 'FX')) {
    let maxTotal = apparatus === 'FX' ? fxMaxTotal : 8;
    let maxAcro = apparatus === 'FX' ? fxMaxAcro : 5;
    const maxDance = 5;

    if (apparatus === 'BB' && !selectedDismount) {
      maxTotal = 7;
      maxAcro = 4;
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

    // MAG HB 5th flight exception (Art. 15.2.2.6): >=2 connected EG II flights of min C+C (0.30 each)
    let hbHasConnectedFlights = false;
    if (apparatus === 'HB') {
      for (let i = 0; i < resolved.length - 1; i += 1) {
        const a = resolved[i];
        const b = resolved[i + 1];
        if (
          !a.excludedReason && !b.excludedReason && a.slot.connectedToNext &&
          a.skill?.elementGroup === 2 && b.skill?.elementGroup === 2 &&
          (a.effectiveDV ?? 0) >= 0.3 && (b.effectiveDV ?? 0) >= 0.3
        ) {
          hbHasConnectedFlights = true;
          break;
        }
      }
    }
    const egCap = (eg: number) => (apparatus === 'HB' && eg === 2 && hbHasConnectedFlights ? 5 : 4);
    const maxNonDismount = selectedDismount ? 7 : (needsDismount ? 7 : 8);
    const threshold = category === 'JUNIOR' ? 0.3 : 0.4;

    const egGain = (item: ResolvedSlot): number => {
      const eg = item.skill?.elementGroup;
      if (eg === undefined || (apparatus !== 'FX' && eg === 4)) return 0;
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

  // 2. Junior prohibited elements (warn-only)
  checkJuniorProhibitedElements(resolved, category, warnings);

  // 3. Apparatus special repetition & strength caps
  if (discipline === 'MAG' && routine.apparatus === 'SR') {
    applyCopRepetitions(resolved, discipline, 'SR', warnings, { skipSrConsecutive: true });

    const allowedResets = new Set<number>();
    for (const item of resolved) {
      if (isSrSwingReset(item)) allowedResets.add(item.index);
    }
    const baseDV = new Map<number, { dv: number | null; letter: DifficultyLetter | undefined }>();
    for (const item of resolved) {
      baseDV.set(item.index, { dv: item.effectiveDV, letter: item.effectiveLetter });
    }
    const disallowedUpgrades = new Set<number>();

    for (let pass = 0; pass <= resolved.length + 1; pass += 1) {
      // Revert previous pass SR consecutive exclusions & Yamawaki/Jonasson upgrades
      for (const item of resolved) {
        if (item.excludedReason === 'SR_STRENGTH_CONSECUTIVE_CAP') item.excludedReason = undefined;
        const orig = baseDV.get(item.index);
        if (orig) {
          item.effectiveDV = orig.dv;
          item.effectiveLetter = orig.letter;
        }
      }

      const usedResets = applySrConsecutiveCap(resolved, warnings, allowedResets);

      // Art. 12.2.2.5h: Yamawaki (I.44) / Jonasson (I.45) +0.10 if connected to eligible swing-to-HSTD
      const upgradedFollowers = new Map<number, number>();
      for (let i = 0; i < resolved.length - 1; i += 1) {
        const cur = resolved[i];
        const next = resolved[i + 1];
        const code = cur.skill?.codeNumber;
        if (
          !disallowedUpgrades.has(cur.index) &&
          (code === 'I.44' || code === 'I.45') &&
          !cur.excludedReason && cur.effectiveDV !== null &&
          cur.slot.connectedToNext &&
          !next.excludedReason && next.effectiveDV !== null &&
          next.skill?.copMeta?.isSrSwingToHandstand
        ) {
          cur.effectiveDV = Math.min(1.0, round2(cur.effectiveDV + 0.1));
          cur.effectiveLetter = valueToLetter(cur.effectiveDV) ?? cur.effectiveLetter;
          upgradedFollowers.set(cur.index, next.index);
        }
      }

      runDismountAndTop8(resolved, discipline, category, 'SR', warnings);

      let needsRetry = false;
      for (const resetIdx of usedResets) {
        if (!resolved[resetIdx].counted) {
          allowedResets.delete(resetIdx);
          needsRetry = true;
        }
      }
      for (const [upgIdx, followerIdx] of upgradedFollowers) {
        if (!resolved[followerIdx].counted) {
          disallowedUpgrades.add(upgIdx);
          needsRetry = true;
        }
      }
      if (!needsRetry) break;
    }
  } else {
    applyCopRepetitions(resolved, discipline, routine.apparatus, warnings);
    runDismountAndTop8(resolved, discipline, category, routine.apparatus, warnings);
  }

  // 4. Short exercise warning (warn-only, never emitted for empty routines)
  if (resolved.length > 0) {
    const recognizedCount = resolved.filter(
      (item) =>
        item.skill &&
        item.overrideStatus !== 'NOT_RECOGNIZED' &&
        item.overrideStatus !== 'NOT_EXECUTED' &&
        item.excludedReason !== 'DUPLICATE_ELEMENT',
    ).length;
    if (
      (discipline === 'MAG' && recognizedCount < 6) ||
      (discipline === 'WAG' && category === 'SENIOR' && recognizedCount < 7) ||
      (discipline === 'WAG' && category === 'JUNIOR' && recognizedCount < 6)
    ) {
      warnings.add('COP_SHORT_EXERCISE');
    }
  }

  return { resolved, warnings: [...warnings] };
}
