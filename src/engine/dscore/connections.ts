import type { Apparatus, Discipline, Skill } from '../../types';
import { round3 } from './constants';
import type { ResolvedSlot } from './selection';

const elementKey = (skill: Skill): string =>
  skill.codeNumber ? `${skill.apparatus}:${skill.codeNumber}` : skill.id;

const isBbRepeatableB = (item: ResolvedSlot): boolean => {
  const s = item.skill;
  if (!s || item.effectiveDV !== 0.2) return false;
  return s.copMeta?.category === 'ACRO' && Boolean(s.copMeta?.isFlight) && !s.copMeta?.isSalto &&
    /(flic-flac|round-off|handspring|ribaltata|rondata)/i.test(`${s.nameEn} ${s.nameIt ?? ''}`);
};

const hasUbFlightOrHalfTurn = (item: ResolvedSlot, isFlight: boolean): boolean =>
  isFlight || /(180°|360°|540°|720°|1\/2|1\/1|1½|3\/2|2\/1|turn|pirouette|piroetta|giro)/i.test(item.skill?.nameEn ?? '');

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
      // Both must be counted acro elements; exclude counter-saltos & two EG 4 single twisting saltos
      if (!a.counted || !b.counted) return 0;
      if (metaA?.category !== 'ACRO' || metaB?.category !== 'ACRO') return 0;
      if ((metaA?.direction === 'FWD' && metaB?.direction === 'BWD') ||
          (metaA?.direction === 'BWD' && metaB?.direction === 'FWD')) return 0;
      if (a.skill.elementGroup === 4 && b.skill.elementGroup === 4 && !metaA?.isMultipleSalto && !metaB?.isMultipleSalto) return 0;
      if (maxDV >= 0.4 && minDV >= 0.4) return 0.2;
      if (maxDV >= 0.4 && minDV >= 0.2) return 0.1;
      return 0;
    }
    if (apparatus === 'HB') {
      // Both must be counted (MAG CoP Art. 15.2.2.2)
      if (!a.counted || !b.counted) return 0;
      const isFlightA = Boolean(metaA?.isFlight);
      const isFlightB = Boolean(metaB?.isFlight);
      if (isFlightA && isFlightB) {
        if (minDV >= 0.4 && maxDV >= 0.5) return 0.2;
        if (minDV >= 0.3 && maxDV >= 0.4) return 0.1;
        return 0;
      }
      if (isFlightA !== isFlightB) {
        const flightDV = isFlightA ? dvA : dvB;
        const nonFlightDV = isFlightA ? dvB : dvA;
        if (nonFlightDV >= 0.4 && flightDV >= 0.5) return 0.2;
        if (nonFlightDV >= 0.4 && flightDV >= 0.4) return 0.1;
      }
      return 0;
    }
    return 0;
  }

  // WAG
  if (apparatus === 'UB') {
    // Mounts (EG 1) are not flight elements for CV (11.4c)
    const isFlightA = Boolean(metaA?.isFlight) && a.skill.elementGroup !== 1;
    const isFlightB = Boolean(metaB?.isFlight) && b.skill.elementGroup !== 1;
    if (minDV >= 0.5 && (isFlightA || isFlightB)) return 0.2;
    if (isFlightA && isFlightB && minDV >= 0.4 && maxDV >= 0.6) return 0.2;
    if (minDV >= 0.4 &&
        (dvA >= 0.5 || hasUbFlightOrHalfTurn(a, isFlightA)) &&
        (dvB >= 0.5 || hasUbFlightOrHalfTurn(b, isFlightB))) {
      return 0.1;
    }
    if (isFlightA && (metaA?.flightDirection === 'SAME_BAR' || metaA?.flightDirection === 'LB_TO_HB') &&
        dvA >= 0.4 && dvB >= 0.3 && (dvB >= 0.5 || hasUbFlightOrHalfTurn(b, isFlightB))) {
      return 0.1;
    }
    return 0;
  }

  if (apparatus === 'BB') {
    // Dismounts excluded from BB CV (12.4)
    if (a.isSelectedDismount || b.isSelectedDismount || a.skill.isDismount || b.skill.isDismount) return 0;
    const catA = metaA?.category;
    const catB = metaB?.category;
    if (catA === 'ACRO' && catB === 'ACRO' && metaA?.isFlight && metaB?.isFlight) {
      if (minDV >= 0.3 && maxDV >= 0.4) return 0.2;
      if (minDV >= 0.2 && maxDV >= 0.6) return 0.2;
      if (minDV >= 0.2 && maxDV >= 0.4 && metaA?.direction === 'FWD' && metaB?.direction === 'FWD') return 0.2;
      if (minDV >= 0.3) return 0.1;
      if (minDV >= 0.2 && maxDV >= 0.5) return 0.1;
      if (dvA === 0.2 && dvB >= 0.4) return 0.1; // B + D (not FWD, B->D order only)
      return 0;
    }
    if (catA === 'DANCE' && catB === 'DANCE') {
      if (elementKey(a.skill) === elementKey(b.skill)) return 0;
      if (minDV >= 0.4) return 0.2;
      if (minDV >= 0.3) return 0.1;
      if (minDV >= 0.1 && maxDV >= 0.3 && a.skill.elementGroup === 3 && b.skill.elementGroup === 3) return 0.1;
      return 0;
    }
    if ((catA === 'ACRO' && metaA?.isFlight && catB === 'DANCE') ||
        (catA === 'DANCE' && catB === 'ACRO' && metaB?.isFlight)) {
      if (minDV >= 0.4) return 0.2;
      if (minDV >= 0.2 && maxDV >= 0.4) return 0.1;
    }
    return 0;
  }

  if (apparatus === 'FX') {
    const catB = metaB?.category;
    if (metaA?.isSalto && metaB?.isSalto) {
      if ((minDV >= 0.2 && maxDV >= 0.4) || (minDV >= 0.1 && maxDV >= 0.5)) return 0.2;
      if ((minDV >= 0.1 && maxDV >= 0.4) || minDV >= 0.3) return 0.1;
      return 0;
    }
    // Mixed: D+ salto + B+ dance OR E+ salto + A+ dance (this order only)
    if (metaA?.isSalto && catB === 'DANCE') {
      if ((dvA >= 0.4 && dvB >= 0.2) || (dvA >= 0.5 && dvB >= 0.1)) return 0.1;
    }
    // Turns on one leg (EG 2): D+ + B+ (different elements)
    if (a.skill.elementGroup === 2 && b.skill.elementGroup === 2 && elementKey(a.skill) !== elementKey(b.skill)) {
      if (minDV >= 0.2 && maxDV >= 0.4) return 0.1;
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
  let seriesBonusTotal = 0;

  const isExcluded = (item: ResolvedSlot) =>
    item.overrideStatus === 'NOT_RECOGNIZED' || item.overrideStatus === 'NOT_EXECUTED' || !item.skill;

  if (!hasFall) {
    if (discipline === 'MAG') {
      for (let i = 0; i < resolved.length - 1; i += 1) {
        const a = resolved[i];
        const b = resolved[i + 1];
        if (a.slot.connectedToNext && !isExcluded(a) && !isExcluded(b)) {
          autoBySlot[i] = pairAutoCV(discipline, apparatus, a, b);
        }
      }
    } else {
      // WAG: partition into contiguous connectedToNext chains & enforce 7.4.2 chronological repetition
      const chains: number[][] = [];
      let curChain: number[] = [];
      for (let i = 0; i < resolved.length; i += 1) {
        const item = resolved[i];
        if (isExcluded(item)) {
          if (curChain.length >= 2) chains.push(curChain);
          curChain = [];
          continue;
        }
        curChain.push(i);
        if (!item.slot.connectedToNext) {
          if (curChain.length >= 2) chains.push(curChain);
          curChain = [];
        }
      }
      if (curChain.length >= 2) chains.push(curChain);

      const usedCount = new Map<string, number>();
      const canUseInChain = (item: ResolvedSlot): boolean => {
        if (!item.skill) return false;
        const key = elementKey(item.skill);
        const count = usedCount.get(key) ?? 0;
        const limit = apparatus === 'BB' && isBbRepeatableB(item) ? 2 : 1;
        return count < limit;
      };
      const markUsed = (items: ResolvedSlot[]) => {
        const seenInThis = new Set<string>();
        for (const item of items) {
          if (!item.skill) continue;
          const key = elementKey(item.skill);
          if (seenInThis.has(key)) continue;
          seenInThis.add(key);
          usedCount.set(key, (usedCount.get(key) ?? 0) + 1);
        }
      };

      for (const chain of chains) {
        const earnedItems: ResolvedSlot[] = [];

        // Adjacent pairs inside this chain
        for (let k = 0; k < chain.length - 1; k += 1) {
          const idxA = chain[k];
          const idxB = chain[k + 1];
          const a = resolved[idxA];
          const b = resolved[idxB];
          if (!canUseInChain(a) || !canUseInChain(b)) continue;
          const cv = pairAutoCV(discipline, apparatus, a, b);
          if (cv > 0) {
            autoBySlot[idxA] = cv;
            earnedItems.push(a, b);
          }
        }

        // WAG BB Series Bonus (+0.10 for 3+ linked elements: B+B+C+ in dance, mixed, or acro)
        if (apparatus === 'BB' && chain.length >= 3) {
          const qualifying: ResolvedSlot[] = [];
          const danceSeen = new Set<string>();
          let valid = true;
          for (const idx of chain) {
            const item = resolved[idx];
            if (!item.skill || item.effectiveDV === null || item.effectiveDV < 0.2) continue;
            if (item.skill.copMeta?.category === 'DANCE') {
              const key = elementKey(item.skill);
              if (danceSeen.has(key)) { valid = false; break; }
              danceSeen.add(key);
            }
            const isHold = item.skill.copMeta?.category === 'ACRO' && !item.skill.copMeta?.isFlight &&
              /(hold|scale|planche|split sit|handstand|tenuta|verticale)/i.test(item.skill.nameEn);
            if (isHold) continue;
            if ((item.isSelectedDismount || item.skill.isDismount) && item.effectiveDV < 0.3) continue;
            if (canUseInChain(item)) qualifying.push(item);
          }
          if (valid && qualifying.length >= 3 && qualifying.some((q) => (q.effectiveDV ?? 0) >= 0.3)) {
            seriesBonusTotal = round3(seriesBonusTotal + 0.1);
            earnedItems.push(...qualifying);
          }
        }

        // WAG FX Indirect Acro CV & 3-salto series bonus
        if (apparatus === 'FX') {
          const saltoIndices = chain.filter((idx) => resolved[idx].skill?.copMeta?.isSalto);
          for (let s = 0; s < saltoIndices.length - 1; s += 1) {
            const idx1 = saltoIndices[s];
            const idx2 = saltoIndices[s + 1];
            if (idx2 === idx1 + 1) continue; // adjacent handled above
            const s1 = resolved[idx1];
            const s2 = resolved[idx2];
            if (!canUseInChain(s1) || !canUseInChain(s2)) continue;
            const minDV = Math.min(s1.effectiveDV ?? 0, s2.effectiveDV ?? 0);
            const maxDV = Math.max(s1.effectiveDV ?? 0, s2.effectiveDV ?? 0);
            let cv = 0;
            if (minDV >= 0.3 && maxDV >= 0.4) cv = 0.2;
            else if (minDV >= 0.2 && maxDV >= 0.4) cv = 0.1;
            if (cv > 0) {
              autoBySlot[idx1] = Math.max(autoBySlot[idx1], cv);
              earnedItems.push(s1, s2);
            }
          }
          if (saltoIndices.length >= 3) {
            for (let s = 0; s <= saltoIndices.length - 3; s += 1) {
              const i1 = saltoIndices[s];
              const i2 = saltoIndices[s + 1];
              const i3 = saltoIndices[s + 2];
              const s1 = resolved[i1];
              const s2 = resolved[i2];
              const s3 = resolved[i3];
              if (!canUseInChain(s1) || !canUseInChain(s2) || !canUseInChain(s3)) continue;
              if (autoBySlot[i1] === 0 && autoBySlot[i2] === 0) {
                const maxDV = Math.max(s1.effectiveDV ?? 0, s2.effectiveDV ?? 0, s3.effectiveDV ?? 0);
                if (maxDV >= 0.5) {
                  seriesBonusTotal = round3(seriesBonusTotal + 0.2);
                  earnedItems.push(s1, s2, s3);
                } else if (maxDV >= 0.4) {
                  seriesBonusTotal = round3(seriesBonusTotal + 0.1);
                  earnedItems.push(s1, s2, s3);
                }
              }
            }
          }
        }

        if (earnedItems.length > 0) markUsed(earnedItems);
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
