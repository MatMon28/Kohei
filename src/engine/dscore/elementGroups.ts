import type { Apparatus, Category, Discipline } from '../../types';
import { round3, type DScoreWarningCode } from './constants';
import { countWagFxAcroLines, type ResolvedSlot } from './selection';

export interface ElementGroupEval {
  group: number;
  satisfied: boolean;
  awarded: number;
  reason?: string;
}

// WAG BB 12.3 CR #2 allowed mounts/rolls/flairs
const BB_CR2_ROLL_FLAIR_CODES = new Set([
  '1.303', '1.403', '1.304', '1.207', '1.308', '1.514',
  '4.203', '4.204', '4.304', '4.105', '4.305', '4.206',
  '4.306', '4.207', '4.307', '5.405', '5.505',
]);

const isWoundedOrMissing = (item: ResolvedSlot): boolean =>
  item.overrideStatus === 'NOT_RECOGNIZED' || item.overrideStatus === 'NOT_EXECUTED' || !item.skill;

export function evaluateElementGroups(
  discipline: Discipline,
  category: Category,
  apparatus: Apparatus,
  resolved: readonly ResolvedSlot[],
  hasFall = false,
  stuckLanding = false,
): { elementGroups: ElementGroupEval[]; elementGroupTotal: number; dismountBonus: number; warnings: DScoreWarningCode[] } {
  const warnings: DScoreWarningCode[] = [];
  const counted = resolved.filter((item) => item.counted && item.skill && item.effectiveDV !== null);
  const eligible = resolved.filter((item) => !item.excludedReason && item.skill && item.effectiveDV !== null);

  if (discipline === 'MAG') {
    let dismountBonus = 0;
    const groups: ElementGroupEval[] = [1, 2, 3, 4].map((group) => {
      if (apparatus !== 'FX' && group === 4) {
        const dismount = counted.find((item) => item.isSelectedDismount && item.skill?.elementGroup === 4)
          ?? counted.find((item) => item.isSelectedDismount);
        if (!dismount || dismount.effectiveDV === null) {
          return { group: 4, satisfied: false, awarded: 0, reason: 'missing_dismount' };
        }
        const dv = dismount.effectiveDV;
        // FIG EC Oct 2025 / MTC NL #3 (eff. Jan 2026): Senior EG IV capped at 0.50 (A:0.10..D:0.40, E+:0.50)
        const awarded = category === 'JUNIOR'
          ? (dv >= 0.3 ? 0.5 : dv >= 0.2 ? 0.3 : 0.1)
          : Math.min(0.5, dv);
        return { group: 4, satisfied: awarded > 0, awarded };
      }

      const inGroup = counted.filter((item) => item.skill?.elementGroup === group);
      if (!inGroup.length) return { group, satisfied: false, awarded: 0 };

      if (group === 1) return { group: 1, satisfied: true, awarded: 0.5 };

      const maxDV = Math.max(...inGroup.map((item) => item.effectiveDV ?? 0));
      const threshold = category === 'JUNIOR' ? 0.3 : 0.4;
      const awarded = maxDV >= threshold ? 0.5 : 0.3;
      return { group, satisfied: true, awarded };
    });

    if (apparatus === 'FX' && counted.length > 0) {
      // Art. 10.2.2.2: mandatory 1-leg standing scale (may be outside counting 8)
      if (!eligible.some((item) => item.skill?.copMeta?.isFxBalanceScale)) {
        warnings.push('MAG_FX_MISSING_BALANCE');
      }
      const acroSlots = counted.filter((item) => item.skill?.copMeta?.category === 'ACRO');
      const lastAcro = acroSlots[acroSlots.length - 1];
      const hasMultipleSalto = category === 'JUNIOR'
        ? counted.some((item) => item.skill?.copMeta?.isMultipleSalto)
        : Boolean(lastAcro?.skill?.copMeta?.isMultipleSalto);
      if (!hasMultipleSalto) {
        warnings.push('MISSING_FX_DISMOUNT');
      }
      if (stuckLanding && !hasFall && lastAcro && (lastAcro.effectiveDV ?? 0) >= 0.3) {
        dismountBonus = 0.1;
      }
    } else if (stuckLanding && !hasFall && apparatus !== 'PH') {
      const dmt = counted.find((item) => item.isSelectedDismount);
      if (dmt && (dmt.effectiveDV ?? 0) >= 0.3) {
        dismountBonus = 0.1;
      }
    }

    if (apparatus === 'SR' && counted.length > 0) {
      // Art. 12.2.2.2: mandatory swing to handstand in the counting 8
      const hasSwingHstd = counted.some((item) =>
        item.skill?.copMeta?.isSrSwingToHandstand ??
        (item.skill?.elementGroup === 1 && /to handstand/i.test(item.skill?.nameEn ?? '')),
      );
      if (!hasSwingHstd) {
        warnings.push('MAG_SR_MISSING_SWING_HSTD');
      }
    }

    const elementGroupTotal = round3(groups.reduce((sum, g) => sum + g.awarded, 0));
    return { elementGroups: groups, elementGroupTotal, dismountBonus, warnings };
  }

  // WAG (UB, BB, FX) — CRs evaluated over eligible elements (WAG CoP 7.3)
  let elementGroups: ElementGroupEval[] = [];
  let dismountBonus = 0;

  if (apparatus === 'UB') {
    const cr1 = eligible.some((i) => i.skill?.copMeta?.flightDirection === 'HB_TO_LB');
    const cr2 = eligible.some((i) => i.skill?.copMeta?.flightDirection === 'SAME_BAR');
    const cr3 = eligible.some((i) =>
      Boolean(i.skill?.copMeta?.isGripChange) &&
      i.skill?.elementGroup !== 1 &&
      !i.isSelectedDismount &&
      !i.skill?.isDismount &&
      !/^2\.\d01$/.test(i.skill?.codeNumber ?? '') &&
      !/\bcast\b/i.test(i.skill?.nameEn ?? ''),
    );
    const cr4 = eligible.some((i) =>
      Boolean(i.skill?.copMeta?.isNonFlightTurn360) &&
      i.skill?.elementGroup !== 1 &&
      !i.skill?.copMeta?.isFlight,
    );
    elementGroups = [
      { group: 1, satisfied: cr1, awarded: cr1 ? 0.5 : 0 },
      { group: 2, satisfied: cr2, awarded: cr2 ? 0.5 : 0 },
      { group: 3, satisfied: cr3, awarded: cr3 ? 0.5 : 0 },
      { group: 4, satisfied: cr4, awarded: cr4 ? 0.5 : 0 },
    ];
    const dmt = counted.find((i) => i.isSelectedDismount);
    if (category === 'SENIOR' && !hasFall && dmt && (dmt.effectiveDV ?? 0) >= 0.4) {
      dismountBonus = 0.2;
    }
  } else if (apparatus === 'BB') {
    // CR1: linked dance connection of 2+ different dance elements on beam incl. 180° split/straddle (no Group 1 mounts)
    let cr1 = false;
    for (let i = 0; i < resolved.length - 1; i += 1) {
      const a = resolved[i];
      const b = resolved[i + 1];
      if (!a.slot.connectedToNext || isWoundedOrMissing(a) || isWoundedOrMissing(b)) continue;
      if (a.skill?.elementGroup === 1 || b.skill?.elementGroup === 1) continue;
      if (a.isSelectedDismount || b.isSelectedDismount || a.skill?.isDismount || b.skill?.isDismount) continue;
      const keyA = a.skill?.codeNumber ?? a.skill?.id;
      const keyB = b.skill?.codeNumber ?? b.skill?.id;
      if (a.skill?.copMeta?.category === 'DANCE' && b.skill?.copMeta?.category === 'DANCE' &&
          keyA !== keyB && (a.skill.copMeta?.isSplit180 || b.skill.copMeta?.isSplit180)) {
        cr1 = true;
        break;
      }
    }
    const cr2 = eligible.some((i) =>
      i.skill?.elementGroup === 3 ||
      (Boolean(i.skill?.copMeta?.isTurn360) && i.skill?.elementGroup !== 1 && i.skill?.elementGroup !== 2) ||
      BB_CR2_ROLL_FLAIR_CODES.has(i.skill?.codeNumber ?? ''),
    );
    // CR3: linked acro series of 2+ flight elements on beam incl. 1 salto (no Group 1 mounts; duplicates allowed per 12.3.3)
    let cr3 = false;
    for (let i = 0; i < resolved.length - 1; i += 1) {
      const a = resolved[i];
      const b = resolved[i + 1];
      if (!a.slot.connectedToNext || isWoundedOrMissing(a) || isWoundedOrMissing(b)) continue;
      if (a.skill?.elementGroup === 1 || b.skill?.elementGroup === 1) continue;
      if (a.isSelectedDismount || b.isSelectedDismount || a.skill?.isDismount || b.skill?.isDismount) continue;
      if (a.skill?.copMeta?.category === 'ACRO' && b.skill?.copMeta?.category === 'ACRO' &&
          a.skill.copMeta?.isFlight && b.skill.copMeta?.isFlight &&
          (a.skill.copMeta?.isSalto || b.skill.copMeta?.isSalto)) {
        cr3 = true;
        break;
      }
    }
    // CR4: on-beam acro elements in different directions (fwd/swd and bwd), excluding Group 1 mounts & holds/handstands/rolls
    const onBeamAcro = eligible.filter((i) =>
      i.skill?.elementGroup !== 1 &&
      !i.isSelectedDismount &&
      !i.skill?.isDismount &&
      i.skill?.copMeta?.category === 'ACRO' &&
      !i.skill?.copMeta?.isHoldOrHandstand &&
      !BB_CR2_ROLL_FLAIR_CODES.has(i.skill?.codeNumber ?? '') &&
      !/(handstand|hdst|hold|verticale|tenuta)/i.test(i.skill?.nameEn ?? ''),
    );
    const hasFwdOrSide = onBeamAcro.some((i) => i.skill?.copMeta?.direction === 'FWD' || i.skill?.copMeta?.direction === 'SIDE');
    const hasBwd = onBeamAcro.some((i) => i.skill?.copMeta?.direction === 'BWD');
    const cr4 = hasFwdOrSide && hasBwd;
    elementGroups = [
      { group: 1, satisfied: cr1, awarded: cr1 ? 0.5 : 0 },
      { group: 2, satisfied: cr2, awarded: cr2 ? 0.5 : 0 },
      { group: 3, satisfied: cr3, awarded: cr3 ? 0.5 : 0 },
      { group: 4, satisfied: cr4, awarded: cr4 ? 0.5 : 0 },
    ];
    const dmt = counted.find((i) => i.isSelectedDismount);
    if (category === 'SENIOR' && !hasFall && dmt && (dmt.effectiveDV ?? 0) >= 0.4) {
      dismountBonus = 0.2;
    }
  } else if (apparatus === 'FX') {
    const countingFxLines = countWagFxAcroLines(resolved).slice(0, 4);
    const countingFxLineItems = countingFxLines
      .flat()
      .filter((i) => !i.excludedReason && i.skill && i.effectiveDV !== null);
    // CR1: 2 different leaps or hops (no stationary jumps, no turns), 1 with 180° split/straddle
    const danceLeapsHops = eligible.filter((i) =>
      i.skill?.copMeta?.category === 'DANCE' &&
      i.skill?.elementGroup !== 2 &&
      !(i.skill?.codeNumber && /\bjump\b/i.test(i.skill.nameEn) && !/\b(leap|hop)\b/i.test(i.skill.nameEn)),
    );
    const distinctDance = new Set(danceLeapsHops.map((i) => i.skill?.codeNumber ?? i.skill?.id));
    const cr1 = distinctDance.size >= 2 && danceLeapsHops.some((i) => i.skill?.copMeta?.isSplit180);
    // CR2: salto with min 360° LA twist (inside counting acro lines)
    const cr2 = countingFxLineItems.some((i) => i.skill?.copMeta?.isSalto && i.skill?.copMeta?.hasFullTwistOrMore);
    // CR3: salto with double BA (inside counting acro lines)
    const cr3 = countingFxLineItems.some((i) => i.skill?.copMeta?.isMultipleSalto);
    // CR4: salto bwd and salto fwd inside counting acro lines (no aerials; sideward does not satisfy either)
    const saltos = countingFxLineItems.filter((i) => i.skill?.copMeta?.isSalto && !i.skill?.copMeta?.isAerial);
    const hasFwd = saltos.some((i) => i.skill?.copMeta?.direction === 'FWD');
    const hasBwd = saltos.some((i) => i.skill?.copMeta?.direction === 'BWD');
    const cr4 = hasFwd && hasBwd;
    elementGroups = [
      { group: 1, satisfied: cr1, awarded: cr1 ? 0.5 : 0 },
      { group: 2, satisfied: cr2, awarded: cr2 ? 0.5 : 0 },
      { group: 3, satisfied: cr3, awarded: cr3 ? 0.5 : 0 },
      { group: 4, satisfied: cr4, awarded: cr4 ? 0.5 : 0 },
    ];
    // DMT Bonus (+0.20) only for Senior when >2 counting acro lines and last counting line has D+ eligible salto (13.4b)
    if (category === 'SENIOR' && !hasFall && countingFxLines.length > 2) {
      const lastLine = countingFxLines[countingFxLines.length - 1];
      const maxSaltoDV = Math.max(
        0,
        ...lastLine
          .filter((s) => !s.excludedReason && s.effectiveDV !== null && s.skill?.copMeta?.isSalto)
          .map((s) => s.effectiveDV ?? 0),
      );
      if (maxSaltoDV >= 0.4) dismountBonus = 0.2;
    }
  }

  const elementGroupTotal = round3(elementGroups.reduce((sum, g) => sum + g.awarded, 0));
  return { elementGroups, elementGroupTotal, dismountBonus, warnings };
}
