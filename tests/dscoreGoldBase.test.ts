import { describe, expect, it } from 'vitest';
import { GOLD_BASE_GAF_2026_SKILLS, getGoldBaseSkillsForApparatus } from '../src/data/goldBaseCatalog';
import { calculateDScore, calculateGoldBaseDScore } from '../src/engine/dscore';
import type { Apparatus, GoldBaseLevel, GoldLevelId, Routine, RoutineSlot, Skill } from '../src/types';

function pickBaseSkill(level: GoldBaseLevel, apparatus: Apparatus, row: number, col?: string): Skill {
  const matches = getGoldBaseSkillsForApparatus(apparatus, level).filter(
    (s) => s.goldBaseMeta?.row === row && (!col || s.goldBaseMeta.column === col),
  );
  if (matches.length === 0) throw new Error(`Missing Gold Base skill ${level} ${apparatus} R${row} ${col ?? ''}`);
  return matches[matches.length - 1];
}

function makeGoldBaseRoutine(
  apparatus: Apparatus,
  skillIds: string[],
  level: GoldBaseLevel = 'L3',
): Routine {
  const slots: RoutineSlot[] = skillIds.map((skillId, order) => ({
    slotId: `s-${order + 1}`,
    skillId,
    order,
  }));
  return {
    id: `r-gb-${apparatus.toLowerCase()}-${level.toLowerCase()}`,
    name: `Gold Base ${level} ${apparatus}`,
    discipline: 'WAG',
    category: 'ALLIEVE',
    apparatus,
    isVault: apparatus === 'VT',
    track: 'GOLD',
    goldProgram: 'BASE',
    goldLevel: `BASE_${level}` as GoldLevelId,
    slots,
    notes: '',
    isArchived: false,
    updatedAt: '2026-09-01T10:00:00.000Z',
  };
}

const goldCtx = { discipline: 'WAG' as const, category: 'ALLIEVE' as const };

describe('FGI Gold Base 2026 GAF D-score engine (L3-L5)', () => {
  it('computes VT 2-vault average, deduplicates same row, and penalizes missing mandatory vault row', () => {
    const vt1Low = pickBaseSkill('L4', 'VT', 1, '4.00');
    const vt1High = pickBaseSkill('L4', 'VT', 1, '5.00');
    const vt2 = pickBaseSkill('L4', 'VT', 2, '5.00');

    const resAvg = calculateDScore(makeGoldBaseRoutine('VT', [vt1Low.id, vt2.id], 'L4'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(resAvg.total).toBe(4.5);
    expect(resAvg.fgiDeductions).toEqual([]);
    expect(resAvg.fgiMeta?.vault1D).toBe(4.0);
    expect(resAvg.fgiMeta?.vault2D).toBe(5.0);

    // Duplicate Row 1 keeps 5.00
    const resDup = calculateGoldBaseDScore(makeGoldBaseRoutine('VT', [vt1Low.id, vt1High.id, vt2.id], 'L4'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(resDup.total).toBe(5.0);
    expect(resDup.breakdown.find((b) => b.skillId === vt1Low.id)?.excludedReason).toBe('GOLD_BASE_COMPOSITION_CAP');

    // Only 1 vault in L4 -> missing Row 2 mandatory (-1.50)
    const resSingle = calculateGoldBaseDScore(makeGoldBaseRoutine('VT', [vt1High.id], 'L4'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(resSingle.total).toBe(5.0);
    expect(resSingle.fgiDeductions).toEqual([{ code: 'GOLD_BASE_MISSING_MANDATORY', penalty: 1.5, count: 1 }]);
  });

  it('enforces strict chronological row order on UB and SB (-0.30 + exclusion for out-of-order rows)', () => {
    const ubSkills = [1, 2, 4, 3, 5, 6].map((r) => pickBaseSkill('L3', 'UB', r).id);
    const ubRes = calculateGoldBaseDScore(makeGoldBaseRoutine('UB', ubSkills, 'L3'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    // R3 comes after R4 -> out of order, excluded, -0.30 penalty
    const r3Line = ubRes.breakdown[3];
    expect(r3Line.counted).toBe(false);
    expect(r3Line.excludedReason).toBe('GOLD_BASE_OUT_OF_ORDER');
    expect(ubRes.warnings).toContain('GOLD_BASE_OUT_OF_ORDER');
    expect(ubRes.fgiDeductions).toContainEqual({ code: 'GOLD_BASE_OUT_OF_ORDER_PENALTY', penalty: 0.3, count: 1 });

    // SB strict order check as well
    const sbInOrder = [1, 2, 3, 4, 5, 6].map((r) => pickBaseSkill('L4', 'SB', r, '1.00').id);
    const sbOk = calculateDScore(makeGoldBaseRoutine('SB', sbInOrder, 'L4'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(sbOk.total).toBe(6.0);
    expect(sbOk.fgiDeductions).toEqual([]);

    const sbOutOfOrder = [1, 2, 5, 4, 6].map((r) => pickBaseSkill('L4', 'SB', r, '1.00').id);
    const sbBad = calculateGoldBaseDScore(makeGoldBaseRoutine('SB', sbOutOfOrder, 'L4'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(sbBad.breakdown[3].excludedReason).toBe('GOLD_BASE_OUT_OF_ORDER');
    expect(sbBad.total).toBe(4.0);
    expect(sbBad.fgiDeductions).toContainEqual({ code: 'GOLD_BASE_OUT_OF_ORDER_PENALTY', penalty: 0.3, count: 1 });
  });

  it('enforces BB Row 1 first and Row 6 last while allowing Rows 2-5 in any order', () => {
    const bbValidOrder = [1, 5, 3, 2, 4, 6].map((r) => pickBaseSkill('L3', 'BB', r, '1.00').id);
    const okRes = calculateGoldBaseDScore(makeGoldBaseRoutine('BB', bbValidOrder, 'L3'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(okRes.total).toBe(6.0);
    expect(okRes.fgiDeductions).toEqual([]);

    // Row 1 placed second and Row 6 not last -> 2 out-of-order exclusions + missing mandatory R1 & R6
    const bbBadOrder = [2, 1, 3, 6, 4].map((r) => pickBaseSkill('L3', 'BB', r, '1.00').id);
    const badRes = calculateGoldBaseDScore(makeGoldBaseRoutine('BB', bbBadOrder, 'L3'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(badRes.warnings).toContain('GOLD_BASE_OUT_OF_ORDER');
    expect(badRes.fgiDeductions).toContainEqual({ code: 'GOLD_BASE_OUT_OF_ORDER_PENALTY', penalty: 0.6, count: 2 });
    expect(badRes.fgiDeductions).toContainEqual({ code: 'GOLD_BASE_MISSING_MANDATORY', penalty: 2.0, count: 2 });
  });

  it('allows free row order on FX and sums Row 5 artistic interpretation (0.50 / 1.00 / 1.50)', () => {
    const fxIds = [
      pickBaseSkill('L5', 'FX', 6, '1.50').id,
      pickBaseSkill('L5', 'FX', 3, '1.00').id,
      pickBaseSkill('L5', 'FX', 5, '0.50').id,
      pickBaseSkill('L5', 'FX', 1, '1.00').id,
      pickBaseSkill('L5', 'FX', 2, '1.00').id,
      pickBaseSkill('L5', 'FX', 4, '1.50').id,
    ];
    const resLowArt = calculateGoldBaseDScore(makeGoldBaseRoutine('FX', fxIds, 'L5'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(resLowArt.total).toBe(6.5);
    expect(resLowArt.fgiDeductions).toEqual([]);

    const fxHighArt = [...fxIds.slice(0, 2), pickBaseSkill('L5', 'FX', 5, '1.50').id, ...fxIds.slice(3)];
    const resHighArt = calculateGoldBaseDScore(makeGoldBaseRoutine('FX', fxHighArt, 'L5'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(resHighArt.total).toBe(7.5);
  });

  it('scales missing mandatory row deductions across L3 (-1.00), L4 (-1.50), L5 (-2.00) and deduplicates same-row cells', () => {
    const dupLow = pickBaseSkill('L4', 'BB', 3, '1.00');
    const dupHigh = pickBaseSkill('L4', 'BB', 3, '1.50');
    const r2 = pickBaseSkill('L4', 'BB', 2, '1.00');
    // Missing Row 1 and Row 6 (2 mandatory rows missing)
    const resL4 = calculateGoldBaseDScore(makeGoldBaseRoutine('BB', [r2.id, dupLow.id, dupHigh.id], 'L4'), GOLD_BASE_GAF_2026_SKILLS, goldCtx);
    expect(resL4.total).toBe(2.5);
    expect(resL4.breakdown.find((b) => b.skillId === dupLow.id)?.excludedReason).toBe('GOLD_BASE_COMPOSITION_CAP');
    expect(resL4.fgiDeductions).toContainEqual({ code: 'GOLD_BASE_MISSING_MANDATORY', penalty: 3.0, count: 2 });

    // Missing 1 mandatory row in L3 vs L5
    const r1L3 = pickBaseSkill('L3', 'FX', 1);
    const r2L3 = pickBaseSkill('L3', 'FX', 2);
    expect(calculateGoldBaseDScore(makeGoldBaseRoutine('FX', [r1L3.id, r2L3.id], 'L3'), GOLD_BASE_GAF_2026_SKILLS, goldCtx).fgiDeductions).toEqual([
      { code: 'GOLD_BASE_MISSING_MANDATORY', penalty: 1.0, count: 1 },
    ]);

    const r1L5 = pickBaseSkill('L5', 'FX', 1);
    const r2L5 = pickBaseSkill('L5', 'FX', 2);
    expect(calculateGoldBaseDScore(makeGoldBaseRoutine('FX', [r1L5.id, r2L5.id], 'L5'), GOLD_BASE_GAF_2026_SKILLS, goldCtx).fgiDeductions).toEqual([
      { code: 'GOLD_BASE_MISSING_MANDATORY', penalty: 2.0, count: 1 },
    ]);
  });
});
