import type { Apparatus, Discipline } from '../../types';
import { round3 } from './constants';
import type { ResolvedSlot } from './selection';

function pairAutoCV(
  discipline: Discipline,
  apparatus: Apparatus,
  a: ResolvedSlot,
  b: ResolvedSlot,
): number {
  if (!a.skill || !b.skill || a.effectiveDV === null || b.effectiveDV === null) return 0;
  const dvA = a.effectiveDV;
  const dvB = b.effectiveDV;
  const minDV = Math.min(dvA, dvB);
  const maxDV = Math.max(dvA, dvB);
  const metaA = a.skill.copMeta;
  const metaB = b.skill.copMeta;

  if (discipline === 'MAG') {
    if (apparatus === 'FX') {
      // Both must be counted acro elements; exclude two single twisting saltos both in EG 4
      if (!a.counted || !b.counted) return 0;
      if (metaA?.category !== 'ACRO' || metaB?.category !== 'ACRO') return 0;
      if (a.skill.elementGroup === 4 && b.skill.elementGroup === 4 && !metaA?.isMultipleSalto && !metaB?.isMultipleSalto) return 0;
      if (maxDV >= 0.4 && minDV >= 0.4) return 0.2;
      if (maxDV >= 0.4 && minDV >= 0.2) return 0.1;
      return 0;
    }
    if (apparatus === 'HB') {
      if (!metaA?.isFlight || !metaB?.isFlight) return 0;
      if (minDV >= 0.4 && maxDV >= 0.5) return 0.2;
      if (minDV >= 0.4 && maxDV >= 0.4) return 0.1;
      return 0;
    }
    return 0;
  }

  // WAG
  if (apparatus === 'UB') {
    if (metaA?.isFlight && metaB?.isFlight) {
      if (minDV >= 0.4 && maxDV >= 0.5) return 0.2;
      if (metaA.flightDirection === 'LB_TO_HB' && dvA >= 0.4 && metaB.flightDirection === 'SAME_BAR' && dvB >= 0.4) return 0.2;
      if (minDV >= 0.4 && maxDV >= 0.4) return 0.1;
      if (minDV >= 0.3 && maxDV >= 0.5 && metaA.flightDirection === 'SAME_BAR' && metaB.flightDirection === 'SAME_BAR') return 0.1;
      return 0;
    }
    // D non-flight + D flight
    if (((!metaA?.isFlight && dvA >= 0.4 && metaB?.isFlight && dvB >= 0.4) ||
         (metaA?.isFlight && dvA >= 0.4 && !metaB?.isFlight && dvB >= 0.4))) {
      return 0.1;
    }
    return 0;
  }

  if (apparatus === 'BB') {
    const catA = metaA?.category;
    const catB = metaB?.category;
    if (catA === 'ACRO' && catB === 'ACRO' && metaA?.isFlight && metaB?.isFlight) {
      if (minDV >= 0.3 && maxDV >= 0.4) return 0.2;
      if (minDV >= 0.2 && maxDV >= 0.6) return 0.2;
      if (minDV >= 0.3) return 0.1;
      if (minDV >= 0.2 && maxDV >= 0.4) return 0.1;
      return 0;
    }
    if (catA === 'DANCE' && catB === 'DANCE') {
      if (minDV >= 0.4) return 0.2;
      if (minDV >= 0.3 || (minDV >= 0.1 && maxDV >= 0.3)) return 0.1;
      return 0;
    }
    if ((catA === 'ACRO' && catB === 'DANCE') || (catA === 'DANCE' && catB === 'ACRO')) {
      const acroDV = catA === 'ACRO' ? dvA : dvB;
      const danceDV = catA === 'DANCE' ? dvA : dvB;
      if ((acroDV >= 0.4 && danceDV >= 0.1) || (danceDV >= 0.4 && acroDV >= 0.2)) return 0.1;
    }
    return 0;
  }

  if (apparatus === 'FX') {
    const catA = metaA?.category;
    const catB = metaB?.category;
    if (metaA?.isSalto && metaB?.isSalto) {
      if ((minDV >= 0.3 && maxDV >= 0.4) || (minDV >= 0.1 && maxDV >= 0.5)) return 0.2;
      if ((minDV >= 0.2 && maxDV >= 0.4) || (minDV >= 0.1 && maxDV >= 0.4) || minDV >= 0.3) return 0.1;
      return 0;
    }
    if (catA === 'DANCE' && catB === 'DANCE') {
      if (minDV >= 0.4) return 0.2;
      if (minDV >= 0.3) return 0.1;
      return 0;
    }
    if ((catA === 'ACRO' && catB === 'DANCE') || (catA === 'DANCE' && catB === 'ACRO')) {
      const acroDV = catA === 'ACRO' ? dvA : dvB;
      const danceDV = catA === 'DANCE' ? dvA : dvB;
      if ((acroDV >= 0.4 && danceDV >= 0.1) || (danceDV >= 0.4 && acroDV >= 0.1)) return 0.1;
    }
    return 0;
  }

  return 0;
}

export function evaluateConnections(
  discipline: Discipline,
  apparatus: Apparatus,
  resolved: readonly ResolvedSlot[],
  hasFall = false,
): {
  autoBySlot: number[];
  effectiveBySlot: number[];
  connectionTotal: number;
  manualConnectionTotal: number;
  seriesBonusTotal: number;
} {
  const autoBySlot = resolved.map(() => 0);
  const effectiveBySlot = resolved.map(() => 0);
  let manualConnectionTotal = 0;

  const isExcluded = (item: ResolvedSlot) =>
    item.overrideStatus === 'NOT_RECOGNIZED' || item.overrideStatus === 'NOT_EXECUTED' || !item.skill;

  for (let i = 0; i < resolved.length - 1; i += 1) {
    const a = resolved[i];
    const b = resolved[i + 1];
    if (a.slot.connectedToNext && !hasFall && !isExcluded(a) && !isExcluded(b)) {
      autoBySlot[i] = pairAutoCV(discipline, apparatus, a, b);
    }
  }

  // WAG BB Series Bonus (+0.10 for 3+ linked acro flight elements) & WAG FX 3-salto series bonus
  let seriesBonusTotal = 0;
  if (!hasFall && discipline === 'WAG' && apparatus === 'BB') {
    let run = 0;
    for (let i = 0; i < resolved.length; i += 1) {
      const cur = resolved[i];
      const qualifies = !isExcluded(cur) && !cur.isSelectedDismount && cur.skill?.copMeta?.category === 'ACRO' && cur.skill?.copMeta?.isFlight;
      if (qualifies) {
        run += 1;
        const linkedNext = i < resolved.length - 1 && Boolean(cur.slot.connectedToNext) && !isExcluded(resolved[i + 1]);
        if (!linkedNext) {
          if (run >= 3) seriesBonusTotal = round3(seriesBonusTotal + 0.1);
          run = 0;
        }
      } else {
        if (run >= 3) seriesBonusTotal = round3(seriesBonusTotal + 0.1);
        run = 0;
      }
    }
  } else if (!hasFall && discipline === 'WAG' && apparatus === 'FX') {
    for (let i = 0; i <= resolved.length - 3; i += 1) {
      const a = resolved[i];
      const b = resolved[i + 1];
      const c = resolved[i + 2];
      if (!a.slot.connectedToNext || !b.slot.connectedToNext) continue;
      if (isExcluded(a) || isExcluded(b) || isExcluded(c)) continue;
      if (a.skill?.copMeta?.isSalto && b.skill?.copMeta?.isSalto && c.skill?.copMeta?.isSalto) {
        const maxDV = Math.max(a.effectiveDV ?? 0, b.effectiveDV ?? 0, c.effectiveDV ?? 0);
        if (autoBySlot[i] === 0 && autoBySlot[i + 1] === 0) {
          if (maxDV >= 0.5) seriesBonusTotal = round3(seriesBonusTotal + 0.2);
          else if (maxDV >= 0.4) seriesBonusTotal = round3(seriesBonusTotal + 0.1);
        }
      }
    }
  }

  for (let i = 0; i < resolved.length; i += 1) {
    const manual = resolved[i].slot.manualConnectionOverride;
    if (manual?.enabled) {
      manualConnectionTotal = round3(manualConnectionTotal + manual.value);
      effectiveBySlot[i] = manual.value;
    } else {
      effectiveBySlot[i] = autoBySlot[i];
    }
  }

  const connectionTotal = round3(effectiveBySlot.reduce((sum, v) => sum + v, 0));
  return { autoBySlot, effectiveBySlot, connectionTotal, manualConnectionTotal, seriesBonusTotal };
}
