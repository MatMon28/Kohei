import type { Apparatus, Category, Discipline } from '../../types';
import { round3, type DScoreWarningCode } from './constants';
import type { ResolvedSlot } from './selection';

export interface ElementGroupEval {
  group: number;
  satisfied: boolean;
  awarded: number;
  reason?: string;
}

export function evaluateElementGroups(
  discipline: Discipline,
  category: Category,
  apparatus: Apparatus,
  resolved: readonly ResolvedSlot[],
  hasFall = false,
): { elementGroups: ElementGroupEval[]; elementGroupTotal: number; dismountBonus: number; warnings: DScoreWarningCode[] } {
  const warnings: DScoreWarningCode[] = [];
  const counted = resolved.filter((item) => item.counted && item.skill && item.effectiveDV !== null);
  const eligible = resolved.filter((item) => !item.excludedReason && item.skill && item.effectiveDV !== null);

  if (discipline === 'MAG') {
    const groups: ElementGroupEval[] = [1, 2, 3, 4].map((group) => {
      if (apparatus !== 'FX' && group === 4) {
        const dismount = counted.find((item) => item.isSelectedDismount && item.skill?.elementGroup === 4)
          ?? counted.find((item) => item.isSelectedDismount);
        if (!dismount || dismount.effectiveDV === null) {
          return { group: 4, satisfied: false, awarded: 0, reason: 'missing_dismount' };
        }
        const dv = dismount.effectiveDV;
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
      const acroSlots = counted.filter((item) => item.skill?.copMeta?.category === 'ACRO');
      const lastAcro = acroSlots[acroSlots.length - 1];
      if (!lastAcro || !lastAcro.skill?.copMeta?.isMultipleSalto) {
        warnings.push('MISSING_FX_DISMOUNT');
      }
    }

    const elementGroupTotal = round3(groups.reduce((sum, g) => sum + g.awarded, 0));
    return { elementGroups: groups, elementGroupTotal, dismountBonus: 0, warnings };
  }

  // WAG (UB, BB, FX)
  let elementGroups: ElementGroupEval[] = [];
  let dismountBonus = 0;

  if (apparatus === 'UB') {
    const cr1 = counted.some((i) => i.skill?.copMeta?.flightDirection === 'HB_TO_LB');
    const cr2 = counted.some((i) => i.skill?.copMeta?.flightDirection === 'SAME_BAR');
    const cr3 = counted.some((i) => !i.isSelectedDismount && (i.skill?.copMeta?.isGripChange || i.skill?.copMeta?.isGripOrCloseCircle360));
    const cr4 = counted.some((i) => !i.isSelectedDismount && i.skill?.copMeta?.isNonFlightTurn360);
    elementGroups = [
      { group: 1, satisfied: cr1, awarded: cr1 ? 0.5 : 0 },
      { group: 2, satisfied: cr2, awarded: cr2 ? 0.5 : 0 },
      { group: 3, satisfied: cr3, awarded: cr3 ? 0.5 : 0 },
      { group: 4, satisfied: cr4, awarded: cr4 ? 0.5 : 0 },
    ];
    const dmt = counted.find((i) => i.isSelectedDismount);
    if (!hasFall && dmt && (dmt.effectiveDV ?? 0) >= 0.4) dismountBonus = 0.2;
  } else if (apparatus === 'BB') {
    // CR1: linked dance connection of 2+ different leaps/jumps incl. 180° split
    let cr1 = false;
    for (let i = 0; i < resolved.length - 1; i += 1) {
      const a = resolved[i];
      const b = resolved[i + 1];
      if (!a.slot.connectedToNext || a.excludedReason || b.excludedReason || !a.skill || !b.skill) continue;
      if (a.skill.copMeta?.category === 'DANCE' && b.skill.copMeta?.category === 'DANCE' &&
          a.skill.id !== b.skill.id && (a.skill.copMeta?.isSplit180 || b.skill.copMeta?.isSplit180)) {
        cr1 = true;
        break;
      }
    }
    const cr2 = counted.some((i) => i.skill?.copMeta?.isTurn360);
    // CR3: linked acro series of 2+ flight elements incl. 1 salto
    let cr3 = false;
    for (let i = 0; i < resolved.length - 1; i += 1) {
      const a = resolved[i];
      const b = resolved[i + 1];
      if (!a.slot.connectedToNext || a.excludedReason || b.excludedReason || !a.skill || !b.skill) continue;
      if (a.skill.copMeta?.category === 'ACRO' && b.skill.copMeta?.category === 'ACRO' &&
          a.skill.copMeta?.isFlight && b.skill.copMeta?.isFlight &&
          (a.skill.copMeta?.isSalto || b.skill.copMeta?.isSalto)) {
        cr3 = true;
        break;
      }
    }
    const acro = counted.filter((i) => i.skill?.copMeta?.category === 'ACRO');
    const hasFwdOrSide = acro.some((i) => i.skill?.copMeta?.direction === 'FWD' || i.skill?.copMeta?.direction === 'SIDE');
    const hasBwd = acro.some((i) => i.skill?.copMeta?.direction === 'BWD');
    const cr4 = hasFwdOrSide && hasBwd;
    elementGroups = [
      { group: 1, satisfied: cr1, awarded: cr1 ? 0.5 : 0 },
      { group: 2, satisfied: cr2, awarded: cr2 ? 0.5 : 0 },
      { group: 3, satisfied: cr3, awarded: cr3 ? 0.5 : 0 },
      { group: 4, satisfied: cr4, awarded: cr4 ? 0.5 : 0 },
    ];
    const dmt = counted.find((i) => i.isSelectedDismount);
    if (!hasFall && dmt && (dmt.effectiveDV ?? 0) >= 0.4) dismountBonus = 0.2;
  } else if (apparatus === 'FX') {
    const dance = eligible.filter((i) => i.skill?.copMeta?.category === 'DANCE');
    const distinctDance = new Set(dance.map((i) => i.skill?.codeNumber ?? i.skill?.id));
    const cr1 = distinctDance.size >= 2 && dance.some((i) => i.skill?.copMeta?.isSplit180);
    const cr2 = counted.some((i) => i.skill?.copMeta?.isSalto && i.skill?.copMeta?.hasFullTwistOrMore);
    const saltos = counted.filter((i) => i.skill?.copMeta?.isSalto);
    const hasFwdOrSide = saltos.some((i) => i.skill?.copMeta?.direction === 'FWD' || i.skill?.copMeta?.direction === 'SIDE');
    const hasBwd = saltos.some((i) => i.skill?.copMeta?.direction === 'BWD');
    const cr3 = hasFwdOrSide && hasBwd;
    const cr4 = counted.some((i) => i.skill?.copMeta?.isMultipleSalto);
    elementGroups = [
      { group: 1, satisfied: cr1, awarded: cr1 ? 0.5 : 0 },
      { group: 2, satisfied: cr2, awarded: cr2 ? 0.5 : 0 },
      { group: 3, satisfied: cr3, awarded: cr3 ? 0.5 : 0 },
      { group: 4, satisfied: cr4, awarded: cr4 ? 0.5 : 0 },
    ];
    const lastSalto = [...eligible].reverse().find((i) => i.skill?.copMeta?.isSalto);
    if (!hasFall && lastSalto && (lastSalto.effectiveDV ?? 0) >= 0.4) dismountBonus = 0.2;
  }

  const elementGroupTotal = round3(elementGroups.reduce((sum, g) => sum + g.awarded, 0));
  return { elementGroups, elementGroupTotal, dismountBonus, warnings };
}
