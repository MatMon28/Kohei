import type { Apparatus, Discipline, Skill } from '../../types';
import { round3 } from './constants';
import type { ResolvedSlot } from './selection';

const elementKey = (skill: Skill): string =>
  skill.codeNumber ? `${skill.apparatus}:${skill.codeNumber}` : skill.id;

const UB_EXCLUDED_REASONS = new Set(['UB_ROOT_SKILL_CAP', 'UB_TKATCHEV_ROW_CAP', 'UB_JAEGER_CAP']);

const isBbHoldOrHandstand = (skill: Skill): boolean =>
  Boolean(skill.copMeta?.isHoldOrHandstand) ||
  (skill.copMeta?.category === 'ACRO' && !skill.copMeta?.isFlight &&
    /(hold|scale|planche|split sit|handstand|tenuta|verticale)/i.test(skill.nameEn));

const isFxIndirectPrep = (item: ResolvedSlot): boolean =>
  Boolean(item.skill?.copMeta?.isIndirectPrep || item.skill?.elementGroup === 3);

const hasOnlyIndirectPrepBetween = (
  chain: readonly number[],
  resolved: readonly ResolvedSlot[],
  idxA: number,
  idxB: number,
): boolean => {
  const posA = chain.indexOf(idxA);
  const posB = chain.indexOf(idxB);
  if (posA === -1 || posB === -1 || posB <= posA + 1) return false;
  for (let p = posA + 1; p < posB; p += 1) {
    if (!isFxIndirectPrep(resolved[chain[p]])) return false;
  }
  return true;
};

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
      if (!metaA?.hasOddHalfTwist &&
          ((metaA?.direction === 'FWD' && metaB?.direction === 'BWD') ||
           (metaA?.direction === 'BWD' && metaB?.direction === 'FWD'))) return 0;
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
        const flight = isFlightA ? a : b;
        const nonFlight = isFlightA ? b : a;
        const nfGroup = nonFlight.skill?.elementGroup;
        const nfAllowed =
          (nfGroup === 1 || nfGroup === 3) &&
          !nonFlight.isSelectedDismount &&
          !nonFlight.skill?.isDismount;
        if (!nfAllowed) return 0;
        const flightDV = flight.effectiveDV ?? 0;
        const nonFlightDV = nonFlight.effectiveDV ?? 0;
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
      if (dvA === 0.2 && dvB >= 0.4 && metaA?.direction === 'BWD') return 0.1; // B (BWD) + D (B->D order only)
      return 0;
    }
    if (catA === 'DANCE' && catB === 'DANCE') {
      if (elementKey(a.skill) === elementKey(b.skill)) return 0;
      if (minDV >= 0.4) return 0.2;
      if (minDV >= 0.3) return 0.1;
      if (minDV >= 0.1 && maxDV >= 0.3 && a.skill.elementGroup === 3 && b.skill.elementGroup === 3) {
        const isOneLegA = metaA?.isOneLegTurn !== false && a.skill.codeNumber !== '3.108' && a.skill.codeNumber !== '3.208';
        const isOneLegB = metaB?.isOneLegTurn !== false && b.skill.codeNumber !== '3.108' && b.skill.codeNumber !== '3.208';
        if (isOneLegA && isOneLegB) return 0.1;
      }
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
    // Turns on one leg (EG 2): D+ + B+ (different elements, excluding non-standing turns like 2.208)
    if (a.skill.elementGroup === 2 && b.skill.elementGroup === 2 && elementKey(a.skill) !== elementKey(b.skill)) {
      const isOneLegA = a.skill.codeNumber !== '2.208' && metaA?.isOneLegTurn !== false;
      const isOneLegB = b.skill.codeNumber !== '2.208' && metaB?.isOneLegTurn !== false;
      if (isOneLegA && isOneLegB && minDV >= 0.2 && maxDV >= 0.4) return 0.1;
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
    item.overrideStatus === 'NOT_RECOGNIZED' ||
    item.overrideStatus === 'NOT_EXECUTED' ||
    !item.skill ||
    (discipline === 'WAG' && apparatus === 'UB' && Boolean(item.excludedReason && UB_EXCLUDED_REASONS.has(item.excludedReason)));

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
        const blockedInChain = new Set<number>();

        // Sec. 7.4.2b: UB/BB/FX acro/UB element may appear at most twice within one chain for CV
        const chainAcroCounts = new Map<string, number>();
        const saltoPositions = new Map<string, number[]>();
        for (let pos = 0; pos < chain.length; pos += 1) {
          const idx = chain[pos];
          const skill = resolved[idx].skill;
          if (!skill) continue;
          const key = elementKey(skill);
          if (apparatus === 'UB' || skill.copMeta?.category === 'ACRO') {
            const count = (chainAcroCounts.get(key) ?? 0) + 1;
            chainAcroCounts.set(key, count);
            if (count > 2) blockedInChain.add(idx);
          }
          if ((apparatus === 'BB' || apparatus === 'FX') && skill.copMeta?.isSalto) {
            const list = saltoPositions.get(key) ?? [];
            list.push(pos);
            saltoPositions.set(key, list);
          }
        }
        // Sec. 7.4.2c: On BB and FX, same salto twice in a chain of 3+ earns CV only when directly adjacent
        if ((apparatus === 'BB' || apparatus === 'FX') && chain.length >= 3) {
          for (const positions of saltoPositions.values()) {
            if (positions.length >= 2 && positions[1] - positions[0] > 1) {
              blockedInChain.add(chain[positions[0]]);
              blockedInChain.add(chain[positions[1]]);
            }
          }
        }

        const canUseIdx = (idx: number): boolean =>
          !blockedInChain.has(idx) && canUseInChain(resolved[idx]);

        // Adjacent pairs inside this chain
        for (let k = 0; k < chain.length - 1; k += 1) {
          const idxA = chain[k];
          const idxB = chain[k + 1];
          if (!canUseIdx(idxA) || !canUseIdx(idxB)) continue;
          const a = resolved[idxA];
          const b = resolved[idxB];
          const cv = pairAutoCV(discipline, apparatus, a, b);
          if (cv > 0) {
            autoBySlot[idxA] = cv;
            earnedItems.push(a, b);
          }
        }

        // WAG BB Series Bonus (+0.10 for 3 consecutive qualifying elements: B+B+C+ in dance, mixed, or acro)
        if (apparatus === 'BB' && chain.length >= 3) {
          let awardedSb = false;
          let run: ResolvedSlot[] = [];

          const flushRun = () => {
            if (awardedSb || run.length < 3) {
              run = [];
              return;
            }
            for (let start = 0; start <= run.length - 3 && !awardedSb; start += 1) {
              const sub = run.slice(start, start + 3);
              if (!sub.some((q) => (q.effectiveDV ?? 0) >= 0.3)) continue;
              const danceSeen = new Set<string>();
              const acroCounts = new Map<string, number>();
              let subValid = true;
              for (const q of sub) {
                if (!q.skill) { subValid = false; break; }
                const key = elementKey(q.skill);
                if (q.skill.copMeta?.category === 'DANCE') {
                  if (danceSeen.has(key)) { subValid = false; break; }
                  danceSeen.add(key);
                } else if (q.skill.copMeta?.category === 'ACRO') {
                  const next = (acroCounts.get(key) ?? 0) + 1;
                  if (next > 2) { subValid = false; break; }
                  acroCounts.set(key, next);
                }
              }
              if (subValid) {
                seriesBonusTotal = round3(seriesBonusTotal + 0.1);
                earnedItems.push(...sub);
                awardedSb = true;
              }
            }
            run = [];
          };

          for (const idx of chain) {
            const item = resolved[idx];
            const qualifying =
              Boolean(item.skill) &&
              item.effectiveDV !== null &&
              item.effectiveDV >= 0.2 &&
              !isBbHoldOrHandstand(item.skill!) &&
              !((item.isSelectedDismount || item.skill!.isDismount) && item.effectiveDV < 0.3) &&
              canUseIdx(idx);
            if (!qualifying) {
              flushRun();
              continue;
            }
            run.push(item);
          }
          flushRun();
        }

        // WAG FX Indirect Acro CV & 3-salto series bonus
        if (apparatus === 'FX') {
          const saltoIndices = chain.filter((idx) => resolved[idx].skill?.copMeta?.isSalto);
          for (let s = 0; s < saltoIndices.length - 1; s += 1) {
            const idx1 = saltoIndices[s];
            const idx2 = saltoIndices[s + 1];
            if (idx2 === idx1 + 1) continue; // adjacent handled above
            if (!hasOnlyIndirectPrepBetween(chain, resolved, idx1, idx2)) continue;
            if (!canUseIdx(idx1) || !canUseIdx(idx2)) continue;
            const s1 = resolved[idx1];
            const s2 = resolved[idx2];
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
              const link12Ok = i2 === i1 + 1 || hasOnlyIndirectPrepBetween(chain, resolved, i1, i2);
              const link23Ok = i3 === i2 + 1 || hasOnlyIndirectPrepBetween(chain, resolved, i2, i3);
              if (!link12Ok || !link23Ok) continue;
              if (!canUseIdx(i1) || !canUseIdx(i2) || !canUseIdx(i3)) continue;
              const s1 = resolved[i1];
              const s2 = resolved[i2];
              const s3 = resolved[i3];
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
