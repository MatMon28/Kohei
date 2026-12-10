import { describe, expect, it } from 'vitest';
import { GOLD_AVANZATO_GAF_2026_SKILLS, getGoldAvanzatoSkillsForApparatus } from '../src/data/goldAvanzatoCatalog';
import {
  calculateDScore,
  calculateGoldAvanzatoDScore,
  computeCompetitionAllAround,
} from '../src/engine/dscore';
import type { Apparatus, GoldAvanzatoLevel, GoldLevelId, Routine, RoutineSlot, Skill } from '../src/types';

function pickAvz(
  level: GoldAvanzatoLevel,
  apparatus: Apparatus,
  predicate: (s: Skill) => boolean,
  label: string,
): Skill {
  const found = getGoldAvanzatoSkillsForApparatus(apparatus, level).find(predicate);
  if (!found) throw new Error(`Missing Gold Avanzato skill (${level} ${apparatus}): ${label}`);
  return found;
}

function makeAvzRoutine(
  apparatus: Apparatus,
  slotsInput: Array<string | (Partial<RoutineSlot> & { skillId: string })>,
  level: GoldAvanzatoLevel = 'L4',
  extra?: Partial<Routine>,
): Routine {
  const slots: RoutineSlot[] = slotsInput.map((entry, idx) =>
    typeof entry === 'string'
      ? { slotId: `s-${idx + 1}`, skillId: entry, order: idx }
      : { slotId: entry.slotId ?? `s-${idx + 1}`, order: idx, ...entry },
  );
  return {
    id: `r-ga-${apparatus.toLowerCase()}-${level.toLowerCase()}`,
    name: `Gold Avanzato ${level} ${apparatus}`,
    discipline: 'WAG',
    category: 'ALLIEVE',
    apparatus,
    isVault: apparatus === 'VT',
    track: 'GOLD',
    goldProgram: 'AVANZATO',
    goldLevel: `AVANZATO_${level}` as GoldLevelId,
    slots,
    notes: '',
    isArchived: false,
    updatedAt: '2026-09-01T10:00:00.000Z',
    ...extra,
  };
}

const goldCtx = { discipline: 'WAG' as const, category: 'ALLIEVE' as const };

describe('FGI Gold Avanzato 2026 GAF D-score engine (L1-L5)', () => {
  it('enforces VT L1-L3 different-row rule, L4 grey ban, L5 grey permission, and L4-L5 +0.50 [B] bonus', () => {
    const l1RowA1 = pickAvz('L1', 'VT', (s) => s.goldAvanzatoMeta?.row === 1 && s.difficultyValue === 5.5, 'L1 R1 5.50');
    const l1RowA2 = pickAvz('L1', 'VT', (s) => s.goldAvanzatoMeta?.row === 1 && s.difficultyValue === 8.0, 'L1 R1 8.00');
    const l1RowB = pickAvz('L1', 'VT', (s) => s.goldAvanzatoMeta?.row === 2 && s.difficultyValue === 8.0, 'L1 R2 8.00');

    // L1 same row rejected
    const sameRowL1 = calculateDScore(makeAvzRoutine('VT', [l1RowA1.id, l1RowA2.id], 'L1'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(sameRowL1.warnings).toContain('GOLD_AVZ_VT_SAME_ROW');
    expect(sameRowL1.total).toBe(5.5);

    const diffRowL1 = calculateGoldAvanzatoDScore(makeAvzRoutine('VT', [l1RowA1.id, l1RowB.id], 'L1'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(diffRowL1.total).toBe(6.75);

    // L4 vs L5 grey 10.50 + [B] bonus
    const vtBonusA = pickAvz('L4', 'VT', (s) => s.goldAvanzatoMeta?.row === 1 && Boolean(s.goldAvanzatoMeta?.hasBonusB) && !s.goldAvanzatoMeta?.isGrey, 'L4 VT R1 [B]');
    const vtBonusB = pickAvz('L4', 'VT', (s) => s.goldAvanzatoMeta?.row === 2 && Boolean(s.goldAvanzatoMeta?.hasBonusB), 'L4 VT R2 [B]');
    const vtGrey1050 = pickAvz('L5', 'VT', (s) => Boolean(s.goldAvanzatoMeta?.isGrey) && s.difficultyValue === 10.5, 'L5 VT grey 10.50');

    const l4GreyBlocked = calculateGoldAvanzatoDScore(makeAvzRoutine('VT', [vtGrey1050.id, vtBonusB.id], 'L4'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(l4GreyBlocked.warnings).toContain('GOLD_AVZ_GREY_NOT_ALLOWED');
    expect(l4GreyBlocked.fgiMeta?.bonusTotal).toBe(0);

    const l5GreyAllowed = calculateGoldAvanzatoDScore(makeAvzRoutine('VT', [vtGrey1050.id, vtBonusB.id], 'L5'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(l5GreyAllowed.warnings).not.toContain('GOLD_AVZ_GREY_NOT_ALLOWED');
    expect(l5GreyAllowed.fgiMeta?.vtBonusAwarded).toBe(true);
    expect(l5GreyAllowed.total).toBe(roundHalf(vtGrey1050.difficultyValue!, vtBonusB.difficultyValue!) + 0.5);

    // L4 diff row [B] + [B] awards +0.50 cleanly; withheld on hasFall
    const l4BonusOk = calculateGoldAvanzatoDScore(makeAvzRoutine('VT', [vtBonusA.id, vtBonusB.id], 'L4'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(l4BonusOk.fgiMeta?.vtBonusAwarded).toBe(true);
    expect(l4BonusOk.fgiMeta?.bonusTotal).toBe(0.5);

    const l4BonusFall = calculateGoldAvanzatoDScore(
      makeAvzRoutine('VT', [vtBonusA.id, vtBonusB.id], 'L4'),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      { ...goldCtx, hasFall: true },
    );
    expect(l4BonusFall.fgiMeta?.vtBonusAwarded).toBe(false);
    expect(l4BonusFall.fgiMeta?.bonusTotal).toBe(0);
  });

  it('handles L1/L3 grey exclusion, L4 first-grey 1.50 / extra-grey 1.00, and Col J downgrade', () => {
    // L1 vs L2 grey on UB (Row 4 Col I Granvolta di petto is grey in L1_L2)
    const ubL12Grey = pickAvz('L2', 'UB', (s) => Boolean(s.goldAvanzatoMeta?.isGrey) && s.goldAvanzatoMeta?.row === 4, 'UB L1-2 R4 grey');
    const resL1Grey = calculateGoldAvanzatoDScore(makeAvzRoutine('UB', [ubL12Grey.id], 'L1'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(resL1Grey.warnings).toContain('GOLD_AVZ_GREY_NOT_ALLOWED');
    expect(resL1Grey.components?.difficultyValueTotal).toBe(0);

    const resL2Grey = calculateGoldAvanzatoDScore(makeAvzRoutine('UB', [ubL12Grey.id], 'L2'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(resL2Grey.warnings).not.toContain('GOLD_AVZ_GREY_NOT_ALLOWED');
    expect(resL2Grey.components?.difficultyValueTotal).toBe(ubL12Grey.difficultyValue);

    // L3 vs L4 vs L5 Col J (1.50) grey on BB
    const bbGreyR1 = pickAvz('L4', 'BB', (s) => s.goldAvanzatoMeta?.row === 1 && s.goldAvanzatoMeta?.column === 'J', 'BB L3-5 R1 Col J');
    const bbGreyR2 = pickAvz('L4', 'BB', (s) => s.goldAvanzatoMeta?.row === 2 && s.goldAvanzatoMeta?.column === 'J', 'BB L3-5 R2 Col J');

    const resL3Grey = calculateGoldAvanzatoDScore(makeAvzRoutine('BB', [bbGreyR1.id], 'L3'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(resL3Grey.warnings).toContain('GOLD_AVZ_GREY_NOT_ALLOWED');
    expect(resL3Grey.components?.difficultyValueTotal).toBe(0);

    // L4: first chronological grey gets 1.50, second downgraded to 1.00
    const resL4TwoGrey = calculateGoldAvanzatoDScore(makeAvzRoutine('BB', [bbGreyR1.id, bbGreyR2.id], 'L4'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(resL4TwoGrey.breakdown[0].difficultyValue).toBe(1.5);
    expect(resL4TwoGrey.breakdown[1].difficultyValue).toBe(1.0);
    expect(resL4TwoGrey.components?.difficultyValueTotal).toBe(2.5);

    // L4 Col J fault on first grey downgrades first to 1.00 and leaves second eligible for 1.50
    const resL4FaultFirst = calculateGoldAvanzatoDScore(
      makeAvzRoutine('BB', [{ skillId: bbGreyR1.id, colJFaultOrFall: true }, bbGreyR2.id], 'L4'),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      goldCtx,
    );
    expect(resL4FaultFirst.breakdown[0].difficultyValue).toBe(1.0);
    expect(resL4FaultFirst.breakdown[1].difficultyValue).toBe(1.5);

    // L5: both grey 1.50 cleanly; Col J fault downgrades individual cell to 1.00 while CoP bonus remains active
    const resL5BothAndBonus = calculateGoldAvanzatoDScore(
      makeAvzRoutine(
        'BB',
        [{ skillId: bbGreyR1.id, colJFaultOrFall: true }, bbGreyR2.id],
        'L5',
        { goldL5Bonus: { copCrCount: 5, copCvCount: 2 } },
      ),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      goldCtx,
    );
    expect(resL5BothAndBonus.breakdown[0].difficultyValue).toBe(1.0);
    expect(resL5BothAndBonus.breakdown[1].difficultyValue).toBe(1.5);
    expect(resL5BothAndBonus.fgiMeta?.l5CrBonus).toBe(0.8); // capped at 4 x 0.20
    expect(resL5BothAndBonus.fgiMeta?.l5CvBonus).toBe(0.4); // 2 x 0.20

    // Routine-level fall zeroes L5 CoP bonus and downgrades Col J
    const resL5Fall = calculateGoldAvanzatoDScore(
      makeAvzRoutine('BB', [bbGreyR1.id, bbGreyR2.id], 'L5', { goldL5Bonus: { copCrCount: 3, copCvCount: 2 } }),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      { ...goldCtx, hasFall: true },
    );
    expect(resL5Fall.breakdown[0].difficultyValue).toBe(1.0);
    expect(resL5Fall.breakdown[1].difficultyValue).toBe(1.0);
    expect(resL5Fall.fgiMeta?.bonusTotal).toBe(0);
  });

  it('enforces UB Kippe & Giro di pianta limits and missing UB/BB dismount -0.50 deduction', () => {
    const kippeR2 = pickAvz('L4', 'UB', (s) => s.goldAvanzatoMeta?.row === 2 && Boolean(s.goldAvanzatoMeta?.isKippeSI), 'UB R2 Kippe');
    const kippeR6 = pickAvz('L4', 'UB', (s) => s.goldAvanzatoMeta?.row === 6 && Boolean(s.goldAvanzatoMeta?.isKippeSI), 'UB R6 Kippe');
    const kippeR7 = pickAvz('L4', 'UB', (s) => s.goldAvanzatoMeta?.row === 7 && Boolean(s.goldAvanzatoMeta?.isKippeSI), 'UB R7 Kippe');
    const kippeR8 = pickAvz('L4', 'UB', (s) => s.goldAvanzatoMeta?.row === 8 && Boolean(s.goldAvanzatoMeta?.isKippeSI), 'UB R8 Kippe');

    // 4th Kippe hits max 3 limit (or same-type limit with alt 0 = Kippe staggio basso)
    const kippeSlots = [
      { skillId: kippeR2.id, selectedAlternativeIndex: 0 }, // SI
      { skillId: kippeR6.id, selectedAlternativeIndex: 1 }, // SS
      { skillId: kippeR7.id, selectedAlternativeIndex: 0 }, // SI duplicate!
      kippeR8.id,
    ];
    const ubKippeRes = calculateGoldAvanzatoDScore(makeAvzRoutine('UB', kippeSlots, 'L4'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(ubKippeRes.warnings).toContain('GOLD_AVZ_KIPPE_LIMIT');
    expect(ubKippeRes.breakdown[2].excludedReason).toBe('GOLD_AVZ_KIPPE_LIMIT');
    // Missing Row 5 dismount -> -0.50 deduction
    expect(ubKippeRes.fgiDeductions).toContainEqual({ code: 'GOLD_AVZ_MISSING_DISMOUNT', penalty: 0.5 });

    // Giro di pianta max 1
    const giros = getGoldAvanzatoSkillsForApparatus('UB', 'L4').filter((s) => Boolean(s.goldAvanzatoMeta?.isGiroDiPianta));
    expect(giros.length).toBeGreaterThanOrEqual(2);
    const ubGiroRes = calculateGoldAvanzatoDScore(
      makeAvzRoutine('UB', [giros[0].id, giros[1].id], 'L4'),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      goldCtx,
    );
    expect(ubGiroRes.warnings).toContain('GOLD_AVZ_GIRO_PIANTA_LIMIT');
    expect(ubGiroRes.breakdown[1].excludedReason).toBe('GOLD_AVZ_GIRO_PIANTA_LIMIT');

    // BB missing Row 9 dismount -> -0.50 deduction
    const bbR1 = pickAvz('L4', 'BB', (s) => s.goldAvanzatoMeta?.row === 1 && !s.goldAvanzatoMeta?.isGrey, 'BB R1');
    const bbNoDismount = calculateGoldAvanzatoDScore(makeAvzRoutine('BB', [bbR1.id], 'L4'), GOLD_AVANZATO_GAF_2026_SKILLS, goldCtx);
    expect(bbNoDismount.fgiDeductions).toContainEqual({ code: 'GOLD_AVZ_MISSING_DISMOUNT', penalty: 0.5 });
  });

  it('awards SB [B] link +0.10, enforces Nota A & Row 10 order, EC rows 1-4, and short-exercise L1 UB/SB exemption', () => {
    const sbNotaA = pickAvz('L4', 'SB', (s) => Boolean(s.goldAvanzatoMeta?.isNotaA) && s.goldAvanzatoMeta?.row === 6, 'SB Nota A R6');
    const sbB1 = pickAvz('L4', 'SB', (s) => s.goldAvanzatoMeta?.row === 1 && Boolean(s.goldAvanzatoMeta?.hasBonusB), 'SB R1 [B]');
    const sbB2 = pickAvz('L4', 'SB', (s) => s.goldAvanzatoMeta?.row === 2 && Boolean(s.goldAvanzatoMeta?.hasBonusB), 'SB R2 [B]');
    const sbR3 = pickAvz('L4', 'SB', (s) => s.goldAvanzatoMeta?.row === 3 && Boolean(s.goldAvanzatoMeta?.hasBonusB), 'SB R3 [B]');
    const sbR4 = pickAvz('L4', 'SB', (s) => s.goldAvanzatoMeta?.row === 4 && Boolean(s.goldAvanzatoMeta?.hasBonusB), 'SB R4 [B]');
    const sbR10 = pickAvz('L4', 'SB', (s) => Boolean(s.goldAvanzatoMeta?.isFinalRow), 'SB R10');

    // Clean SB routine with Nota A first, 4 EC rows (1..4), one [B]->[B] direct link, and Row 10 last
    const sbClean = calculateGoldAvanzatoDScore(
      makeAvzRoutine('SB', [sbNotaA.id, { skillId: sbB1.id, connectedToNext: true }, sbB2.id, sbR3.id, sbR4.id, sbR10.id], 'L4'),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      goldCtx,
    );
    expect(sbClean.warnings).toHaveLength(0);
    expect(sbClean.fgiMeta?.ecTotal).toBe(2.0);
    expect(sbClean.fgiMeta?.sbLinkBonus).toBe(0.1);
    // L4 6 elements -> short exercise penalty -2.00
    expect(sbClean.fgiDeductions).toEqual([{ code: 'GOLD_AVZ_SHORT_6_EL', penalty: 2.0 }]);

    // Bad order: Nota A not first & Row 10 not last
    const sbBadOrder = calculateGoldAvanzatoDScore(
      makeAvzRoutine('SB', [sbR10.id, sbNotaA.id], 'L1'),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      goldCtx,
    );
    expect(sbBadOrder.warnings).toContain('GOLD_AVZ_NOTA_A_ORDER');
    expect(sbBadOrder.warnings).toContain('GOLD_AVZ_FINAL_ROW_ORDER');
    // L1 SB is exempt from short-exercise deduction!
    expect(sbBadOrder.fgiDeductions).toEqual([]);

    // L1 UB is also exempt from short-exercise deduction, whereas L1 BB gets -8.00 for 2 elements
    const ubL1Short = calculateGoldAvanzatoDScore(
      makeAvzRoutine('UB', [pickAvz('L1', 'UB', (s) => s.goldAvanzatoMeta?.row === 5, 'UB L1 dismount').id], 'L1'),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      goldCtx,
    );
    expect(ubL1Short.fgiDeductions).toEqual([]);

    const bbL1Short = calculateGoldAvanzatoDScore(
      makeAvzRoutine('BB', [
        pickAvz('L1', 'BB', (s) => s.goldAvanzatoMeta?.row === 1 && !s.goldAvanzatoMeta?.isGrey, 'BB L1 R1').id,
        pickAvz('L1', 'BB', (s) => s.goldAvanzatoMeta?.row === 9, 'BB L1 R9').id,
      ], 'L1'),
      GOLD_AVANZATO_GAF_2026_SKILLS,
      goldCtx,
    );
    expect(bbL1Short.fgiDeductions).toEqual([{ code: 'GOLD_AVZ_SHORT_1_2_EL', penalty: 8.0 }]);
  });

  it('implements L1 Individual All-Around rule dropping lower of UB and SB, and keeps all 5 in TEAM or L2+', () => {
    const events = [
      { apparatus: 'VT' as const, finalScore: 10.0 },
      { apparatus: 'UB' as const, finalScore: 11.2 },
      { apparatus: 'SB' as const, finalScore: 12.5 },
      { apparatus: 'BB' as const, finalScore: 13.0 },
      { apparatus: 'FX' as const, finalScore: 13.5 },
    ];

    const l1Ind = computeCompetitionAllAround(events, {
      discipline: 'WAG',
      category: 'ALLIEVE',
      goldLevel: 'AVANZATO_L1',
      competitionContext: 'INDIVIDUAL',
    });
    expect(l1Ind.droppedApparatus).toBe('UB');
    expect(l1Ind.allAroundTotal).toBe(49.0);

    const l1Team = computeCompetitionAllAround(events, {
      discipline: 'WAG',
      category: 'ALLIEVE',
      goldLevel: 'AVANZATO_L1',
      competitionContext: 'TEAM',
    });
    expect(l1Team.droppedApparatus).toBeUndefined();
    expect(l1Team.allAroundTotal).toBe(60.2);

    const l2Ind = computeCompetitionAllAround(events, {
      discipline: 'WAG',
      category: 'ALLIEVE',
      goldLevel: 'AVANZATO_L2',
      competitionContext: 'INDIVIDUAL',
    });
    expect(l2Ind.droppedApparatus).toBeUndefined();
    expect(l2Ind.allAroundTotal).toBe(60.2);
  });
});

function roundHalf(a: number, b: number): number {
  return Math.round(((a + b) / 2) * 1000) / 1000;
}
