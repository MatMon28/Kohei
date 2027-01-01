import { describe, expect, it } from 'vitest';
import {
  GAM_SILVER_2026_SKILLS,
  getGamSilverBonusesForApparatus,
  getGamSilverMtBonusKey,
  getGamSilverSkillById,
  getGamSilverSkillsForApparatus,
  isCopSkillAllowedForGamSilver,
} from '../src/data/gamSilverCatalog';
import { calculateDScore, type DScoreContext } from '../src/engine/dscore';
import { calculateGamSilverDScore } from '../src/engine/dscore/gamSilver';
import type {
  Apparatus,
  DifficultyLetter,
  GamSilverAgeGroup,
  GamSilverLevel,
  Routine,
  Skill,
} from '../src/types';

function makeCopSkill(
  id: string,
  apparatus: Apparatus,
  group: 1 | 2 | 3 | 4,
  letter: DifficultyLetter,
  opts: { isDismount?: boolean; codeNumber?: string; dv?: number } = {},
): Skill {
  const valMap: Record<DifficultyLetter, number> = {
    A: 0.1, B: 0.2, C: 0.3, D: 0.4, E: 0.5, F: 0.6, G: 0.7, H: 0.8, I: 0.9, J: 1.0,
  };
  return {
    id,
    source: 'COP_2025_2028',
    discipline: 'MAG',
    apparatus,
    codeNumber: opts.codeNumber ?? `${group}.${id}`,
    elementGroup: group,
    nameEn: id,
    difficultyLetter: apparatus === 'VT' ? undefined : letter,
    difficultyValue: opts.dv ?? valMap[letter],
    isDismount: opts.isDismount ?? group === 4,
    hasLanding: group === 4 || apparatus === 'FX' || apparatus === 'VT',
    shorthandSvgPath: null,
    tags: [],
    createdAt: '',
  };
}

function makeRoutine(
  apparatus: Apparatus,
  gamSilverLevel: GamSilverLevel,
  skillIds: string[],
  extra: Partial<Routine> = {},
): Routine {
  return {
    id: `r-${apparatus}-${gamSilverLevel}`,
    name: `Test ${apparatus} ${gamSilverLevel}`,
    discipline: 'MAG',
    category: 'ALLIEVE',
    apparatus,
    isVault: apparatus === 'VT',
    track: 'SILVER',
    gamSilverLevel,
    slots: skillIds.map((skillId, order) => ({ slotId: `s-${order}`, skillId, order })),
    notes: '',
    isArchived: false,
    updatedAt: '',
    ...extra,
  };
}

const CTX: DScoreContext = { discipline: 'MAG', category: 'ALLIEVE' };

describe('GAM Silver 2026 Catalog', () => {
  it('routes GAM Silver routines through top-level calculateDScore dispatcher', () => {
    const laFx = getGamSilverSkillsForApparatus('FX', 'LA')
      .filter((s) => (s.difficultyValue ?? 0) > 0)
      .slice(0, 5);
    expect(laFx).toHaveLength(5);
    expect(getGamSilverSkillById(laFx[0].id)).toBeDefined();
    const routine = makeRoutine('FX', 'LA', laFx.map((s) => s.id));
    const viaDispatch = calculateDScore(routine, laFx, CTX);
    const viaDirect = calculateGamSilverDScore(routine, laFx, CTX);
    expect(viaDispatch).toEqual(viaDirect);
    expect(viaDispatch.total).toBeGreaterThan(0);
  });

  it('filters apparatus skills, PH variants, bonuses, and CoP allowance accurately', () => {
    expect(getGamSilverSkillsForApparatus('PH', 'LA')).toEqual([]);
    expect(getGamSilverSkillsForApparatus('MT', 'ECCELLENZA')).toEqual([]);

    const laFx = getGamSilverSkillsForApparatus('FX', 'LA');
    expect(laFx.some((s) => s.difficultyLetter === 'A')).toBe(true);
    expect(laFx.some((s) => s.gamMeta?.noDismountExceptLA)).toBe(true);

    const phLb = getGamSilverSkillsForApparatus('PH', 'LB');
    const phLc = getGamSilverSkillsForApparatus('PH', 'LC');
    expect(phLb.some((s) => s.difficultyValue === 0.2)).toBe(false);
    expect(phLc.some((s) => s.difficultyValue === 0.2)).toBe(true);

    const eccPhCcm = getGamSilverSkillsForApparatus('PH', 'ECCELLENZA');
    const eccPhCsm = getGamSilverSkillsForApparatus('PH', 'ECCELLENZA', { ageGroup: 'A3', phNoPommels: true });
    expect(eccPhCcm.every((s) => s.gamMeta?.phVariant === 'CCM')).toBe(true);
    expect(eccPhCsm.every((s) => s.gamMeta?.phVariant === 'CSM')).toBe(true);

    expect(getGamSilverBonusesForApparatus('FX', 'LA').length).toBeGreaterThan(0);
    expect(getGamSilverBonusesForApparatus('VT', 'LA')).toEqual([]);
    expect(getGamSilverBonusesForApparatus('FX', 'ECCELLENZA')).toEqual([]);

    const aFx = makeCopSkill('a', 'FX', 1, 'A');
    const bFx = makeCopSkill('b', 'FX', 1, 'B');
    const cFx = makeCopSkill('c', 'FX', 1, 'C');
    const dFx = makeCopSkill('d', 'FX', 1, 'D');
    const aPh = makeCopSkill('ph-a', 'PH', 2, 'A');
    const vt32 = makeCopSkill('vt-32', 'VT', 1, 'A', { dv: 3.2 });
    const vt36 = makeCopSkill('vt-36', 'VT', 1, 'A', { dv: 3.6 });

    expect(isCopSkillAllowedForGamSilver(aFx, 'LA')).toBe(false);
    expect(isCopSkillAllowedForGamSilver(aFx, 'LB')).toBe(true);
    expect(isCopSkillAllowedForGamSilver(bFx, 'LB')).toBe(false);
    expect(isCopSkillAllowedForGamSilver(aPh, 'LB')).toBe(false);
    expect(isCopSkillAllowedForGamSilver(bFx, 'LC')).toBe(true);
    expect(isCopSkillAllowedForGamSilver(cFx, 'LC')).toBe(false);
    expect(isCopSkillAllowedForGamSilver(aPh, 'LC')).toBe(false);
    expect(isCopSkillAllowedForGamSilver(cFx, 'ECCELLENZA')).toBe(true);
    expect(isCopSkillAllowedForGamSilver(dFx, 'ECCELLENZA')).toBe(false);
    expect(isCopSkillAllowedForGamSilver(vt32, 'ECCELLENZA')).toBe(true);
    expect(isCopSkillAllowedForGamSilver(vt36, 'ECCELLENZA')).toBe(false);
  });

  it('maps MT bonus keys by level and age group', () => {
    expect(getGamSilverMtBonusKey('LA', 'A1')).toBe('LA');
    expect(getGamSilverMtBonusKey('LB', 'A1')).toBe('LB_A1_A2');
    expect(getGamSilverMtBonusKey('LB', 'A2')).toBe('LB_A1_A2');
    expect(getGamSilverMtBonusKey('LB', 'A3')).toBe('LB_A3_J_S');
    expect(getGamSilverMtBonusKey('LC', 'A2')).toBe('LC_A1_A2');
    expect(getGamSilverMtBonusKey('LC', 'J1')).toBe('LC_A3_J_S');
    expect(getGamSilverMtBonusKey('LC', 'SENIOR')).toBe('LC_A3_J_S');
  });
});

describe('GAM Silver 2026 D-Score Engine', () => {
  it('enforces LA table-only, LB max A, and LC max B', () => {
    const laPrep1 = 'gam-silver:2026:P:fx-g1-staccata-a'; // 0.1 in LA table
    const laPrep2 = 'gam-silver:2026:P:fx-g1-candela'; // 0.0 in LA table
    const copA = makeCopSkill('cop-a', 'FX', 1, 'A');
    const copB = makeCopSkill('cop-b', 'FX', 2, 'B');
    const copC = makeCopSkill('cop-c', 'FX', 3, 'C');
    const allSkills = [...GAM_SILVER_2026_SKILLS, copA, copB, copC];

    // LA excludes CoP skills even of value A
    const laRes = calculateGamSilverDScore(
      makeRoutine('FX', 'LA', [laPrep1, laPrep2, copA.id]),
      allSkills,
      CTX,
    );
    expect(laRes.warnings).toContain('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(laRes.breakdown.find((b) => b.skillId === copA.id)?.excludedReason).toBe('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(laRes.total).toBe(0.1);

    // LB allows CoP A, excludes CoP B
    const lbRes = calculateGamSilverDScore(
      makeRoutine('FX', 'LB', [copA.id, copB.id]),
      allSkills,
      CTX,
    );
    expect(lbRes.warnings).toContain('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(lbRes.breakdown.find((b) => b.skillId === copB.id)?.excludedReason).toBe('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(lbRes.total).toBe(0.1);

    // LC allows CoP B, excludes CoP C
    const lcRes = calculateGamSilverDScore(
      makeRoutine('FX', 'LC', [copA.id, copB.id, copC.id]),
      allSkills,
      CTX,
    );
    expect(lcRes.warnings).toContain('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(lcRes.breakdown.find((b) => b.skillId === copC.id)?.excludedReason).toBe('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(lcRes.total).toBe(0.3);
  });

  it('allows Fungo circle repetition (2°–7° = 0.00) preventing short-exercise penalty', () => {
    const circleId = 'gam-silver:2026:P:ph-g2-mulinello'; // 0.1
    const dismountId = 'gam-silver:2026:P:ph-g4-usc-spinta-dietro'; // 0.0

    // 7 circles (1st = 0.1, 2nd–7th = 0.0) + 1 dismount = 8 recognized elements -> no short penalty
    const fullCircles = calculateGamSilverDScore(
      makeRoutine('PH', 'LB', [
        circleId, circleId, circleId, circleId, circleId, circleId, circleId, dismountId,
      ]),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(fullCircles.warnings).not.toContain('DUPLICATE_ELEMENT');
    expect(fullCircles.fgiDeductions).toEqual([]);
    expect(fullCircles.fgiMeta?.countedCells).toBe(8);
    expect(fullCircles.total).toBe(0.1);

    // 8th circle triggers DUPLICATE_ELEMENT
    const eightCircles = calculateGamSilverDScore(
      makeRoutine('PH', 'LB', [
        circleId, circleId, circleId, circleId, circleId, circleId, circleId, circleId, dismountId,
      ]),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(eightCircles.warnings).toContain('DUPLICATE_ELEMENT');

    // Only 5 elements (4 circles + dismount) triggers -3.00 short exercise penalty
    const shortFungo = calculateGamSilverDScore(
      makeRoutine('PH', 'LB', [circleId, circleId, circleId, circleId, dismountId]),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(shortFungo.fgiDeductions).toEqual([{ code: 'GAM_SHORT_5_EL', penalty: 3.0 }]);
  });

  it('allows Sbarra Bassa 1 repeated element at 0.00 (including beyond 4-per-group cap)', () => {
    const g3a = 'gam-silver:2026:P:hb-g3-kip-lunga'; // 0.1
    const g3b = 'gam-silver:2026:P:hb-g3-kip-breve'; // 0.1
    const g3c = 'gam-silver:2026:P:hb-g3-kip-dorsale'; // 0.1
    const g3d = 'gam-silver:2026:P:hb-g3-infilata-gu'; // 0.1
    const g4dmt = 'gam-silver:2026:P:hb-g4-fioretto'; // 0.1

    // 4 distinct Gr.3 + 1 repeated Gr.3 (0.0, exempt from cap) + 1 Gr.4 dismount = 6 elements -> no short penalty
    const res = calculateGamSilverDScore(
      makeRoutine('HB', 'LB', [g3a, g3b, g3c, g3d, g3a, g4dmt]),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(res.warnings).not.toContain('DUPLICATE_ELEMENT');
    expect(res.fgiDeductions).toEqual([]);
    expect(res.total).toBe(0.5);
    expect(res.fgiMeta?.countedCells).toBe(6);

    // A second repetition warns DUPLICATE_ELEMENT
    const twoRepeats = calculateGamSilverDScore(
      makeRoutine('HB', 'LB', [g3a, g3b, g3c, g3d, g3a, g3b, g4dmt]),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(twoRepeats.warnings).toContain('DUPLICATE_ELEMENT');
  });

  it('deduplicates bonuses per GB group and enforces 4-bonus (+2.00) cap', () => {
    const fxSkills = [
      'gam-silver:2026:P:fx-g1-staccata-a',
      'gam-silver:2026:P:fx-g1-candela',
      'gam-silver:2026:P:fx-g1-ponte',
      'gam-silver:2026:P:fx-g2-vert-capov-gu',
      'gam-silver:2026:P:fx-g3-capov-ind-proteso',
      'gam-silver:2026:P:fx-g3-ruota',
    ];

    const res = calculateGamSilverDScore(
      makeRoutine('FX', 'LA', fxSkills, {
        gamBonusIds: [
          'gam-silver:bonus:fx-gb1-staccata',
          'gam-silver:bonus:fx-gb1-ponte', // duplicate GB1
          'gam-silver:bonus:fx-gb2-vert-capov-gu',
          'gam-silver:bonus:fx-gb3-capov-ind-proteso',
          'gam-silver:bonus:fx-gb4-ruota',
        ],
      }),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );

    expect(res.warnings).toContain('GAM_BONUS_GROUP_DUPLICATE');
    expect(res.fgiMeta?.gamBonusCount).toBe(4);
    expect(res.fgiMeta?.gamBonusTotal).toBe(2.0);
    expect(res.total).toBe(2.1); // 0.1 VE + 2.0 bonus

    // 5th synthetic GB bonus triggers GAM_BONUS_CAP_EXCEEDED
    const capped = calculateGamSilverDScore(
      makeRoutine('FX', 'LA', fxSkills, {
        gamBonusIds: [
          'gam-silver:bonus:fx-gb1-staccata',
          'gam-silver:bonus:fx-gb2-vert-capov-gu',
          'gam-silver:bonus:fx-gb3-capov-ind-proteso',
          'gam-silver:bonus:fx-gb4-ruota',
          'custom:gb5-extra',
        ],
      }),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(capped.warnings).toContain('GAM_BONUS_CAP_EXCEEDED');
    expect(capped.fgiMeta?.gamBonusTotal).toBe(2.0);
  });

  it('awards VT highlighted bonuses for LA, LB, and LC', () => {
    // LA Flic Avanti (1.6 ★) -> 1.6 + 0.5 = 2.1
    const laStar = calculateGamSilverDScore(
      makeRoutine('VT', 'LA', ['gam-silver:2026:VT:vt-p-flic-avanti']),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(laStar.total).toBe(2.1);
    expect(laStar.fgiMeta?.vtBonusAwarded).toBe(true);

    // LA Tuffo (0.8, not highlighted) -> 0.8
    const laPlain = calculateGamSilverDScore(
      makeRoutine('VT', 'LA', ['gam-silver:2026:VT:vt-p-tuffo']),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(laPlain.total).toBe(0.8);
    expect(laPlain.fgiMeta?.vtBonusAwarded).toBe(false);

    // LB Ribaltata (1.2 ★) -> 1.7
    const lbStar = calculateGamSilverDScore(
      makeRoutine('VT', 'LB', ['gam-silver:2026:VT:vt-a-ribaltata']),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(lbStar.total).toBe(1.7);
    expect(lbStar.fgiMeta?.vtBonusAwarded).toBe(true);

    // LC Tsukahara raccolto (1.8 ★) -> 2.3; Tsukahara carpiato (2.0, not highlighted) -> 2.0
    const lcStar = calculateGamSilverDScore(
      makeRoutine('VT', 'LC', ['gam-silver:2026:VT:vt-b-tsukahara-racc']),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(lcStar.total).toBe(2.3);
    expect(lcStar.fgiMeta?.vtBonusAwarded).toBe(true);

    const lcPlain = calculateGamSilverDScore(
      makeRoutine('VT', 'LC', ['gam-silver:2026:VT:vt-b-tsukahara-carp']),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(lcPlain.total).toBe(2.0);
    expect(lcPlain.fgiMeta?.vtBonusAwarded).toBe(false);
  });

  it('scores MT 2-jump pairs: average, same-matrix warning, age-aware bonus, and 1-bonus cap', () => {
    const mt = (
      level: GamSilverLevel,
      ageGroup: GamSilverAgeGroup,
      jumps: string[],
    ) =>
      calculateGamSilverDScore(
        makeRoutine('MT', level, jumps, { gamSilverAgeGroup: ageGroup }),
        GAM_SILVER_2026_SKILLS,
        CTX,
      );

    // Single jump warns GAM_MT_NEEDS_TWO
    const single = mt('LA', 'A1', ['gam-silver:2026:MT:mt-m1-flic-avanti']); // 1.2 ★
    expect(single.warnings).toContain('GAM_MT_NEEDS_TWO');
    expect(single.total).toBe(1.7);

    // Same matrix warns GAM_MT_SAME_MATRIX
    const sameMatrix = mt('LA', 'A1', [
      'gam-silver:2026:MT:mt-m1-pennello',
      'gam-silver:2026:MT:mt-m1-pennello-racc',
    ]);
    expect(sameMatrix.warnings).toContain('GAM_MT_SAME_MATRIX');
    expect(sameMatrix.total).toBe(0.5); // (0.4 + 0.6) / 2

    // LB A1-A2: BOTH Matrix 1 Flic Flac avanti (1.2 ★) and Matrix 2 Salto giro av. Racc (1.4 ★) highlighted -> max 1 bonus (+0.50 on Jump 1)
    // ((1.2 + 0.5) + 1.4) / 2 = 1.55
    const lbYoungBothStar = mt('LB', 'A2', [
      'gam-silver:2026:MT:mt-m1-flic-avanti',
      'gam-silver:2026:MT:mt-m2-av-racc',
    ]);
    expect(lbYoungBothStar.warnings).toEqual([]);
    expect(lbYoungBothStar.fgiMeta?.gamBonusTotal).toBe(0.5);
    expect(lbYoungBothStar.total).toBe(1.55);

    // LB A3/J/S: Salto giro av. Racc (1.4) is NOT highlighted in A3, while Matrix 2 Salto av. TESO (2.0 ★) and Matrix 4 Rondata+Flic (1.4 ★) ARE
    const lbOlderPlain = mt('LB', 'A3', [
      'gam-silver:2026:MT:mt-m1-flic-avanti', // 1.2 (not ★ in A3)
      'gam-silver:2026:MT:mt-m2-av-racc', // 1.4 (not ★ in A3)
    ]);
    expect(lbOlderPlain.total).toBe(1.3);
    expect(lbOlderPlain.fgiMeta?.vtBonusAwarded).toBe(false);

    const lbOlderStar = mt('LB', 'J1', [
      'gam-silver:2026:MT:mt-m2-av-teso', // 2.0 ★ in A3/J/S
      'gam-silver:2026:MT:mt-m3-av-racc-180', // 1.8
    ]);
    expect(lbOlderStar.total).toBe(2.15); // ((2.0 + 0.5) + 1.8) / 2

    // LC A1-A2 vs LC A3/J/S
    // Matrix 2 Salto av. TESO (2.0 ★ in LC A1-A2, plain in LC A3/J/S) + Matrix 3 Salto av. TESO 360° (2.4 ★ in LC A3/J/S, plain in LC A1-A2)
    const lcYoung = mt('LC', 'A1', [
      'gam-silver:2026:MT:mt-m2-av-teso',
      'gam-silver:2026:MT:mt-m3-av-teso-360',
    ]);
    expect(lcYoung.total).toBe(2.45); // ((2.0 + 0.5) + 2.4) / 2

    const lcOlder = mt('LC', 'SENIOR', [
      'gam-silver:2026:MT:mt-m2-av-teso',
      'gam-silver:2026:MT:mt-m3-av-teso-360',
    ]);
    expect(lcOlder.total).toBe(2.45); // (2.0 + 2.4 + 0.5) / 2

    // Non-highlighted pair in LC A1-A2 vs LC A3/J/S
    const lcYoungPlain = mt('LC', 'A2', [
      'gam-silver:2026:MT:mt-m2-av-carp', // 1.6
      'gam-silver:2026:MT:mt-m3-av-teso-360', // 2.4 (plain in A1-A2)
    ]);
    expect(lcYoungPlain.total).toBe(2.0);
    expect(lcYoungPlain.fgiMeta?.vtBonusAwarded).toBe(false);
  });

  it('enforces Eccellenza CdP Silver: max C, 3-EGE cap (1.50), VT <= 3.2, and A3 no-pommels without penalty', () => {
    // 1. Max C enforcement and 3-EGE cap (all 4 groups present, max 3 x 0.50 = 1.50, 0 stuck-landing bonus)
    const pbSkills = [
      makeCopSkill('pb-g1-a', 'PB', 1, 'A'),
      makeCopSkill('pb-g1-b', 'PB', 1, 'B'),
      makeCopSkill('pb-g2-c', 'PB', 2, 'C'),
      makeCopSkill('pb-g2-d', 'PB', 2, 'D'), // > C -> excluded!
      makeCopSkill('pb-g3-a', 'PB', 3, 'A'),
      makeCopSkill('pb-g3-b', 'PB', 3, 'B'),
      makeCopSkill('pb-g3-c', 'PB', 3, 'C'),
      makeCopSkill('pb-g4-c', 'PB', 4, 'C', { isDismount: true }),
    ];
    const allSkills = [...GAM_SILVER_2026_SKILLS, ...pbSkills];

    const eccPb = calculateGamSilverDScore(
      makeRoutine('PB', 'ECCELLENZA', pbSkills.map((s) => s.id), {
        gamSilverAgeGroup: 'J1',
      }),
      allSkills,
      { discipline: 'MAG', category: 'JUNIOR', stuckLanding: true },
    );
    expect(eccPb.warnings).toContain('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(eccPb.breakdown.find((b) => b.skillId === 'pb-g2-d')?.excludedReason).toBe('GAM_MAX_DIFFICULTY_EXCEEDED');
    // Counted DV: 0.1 + 0.2 + 0.3 + 0.1 + 0.2 + 0.3 + 0.3 = 1.50
    expect(eccPb.components?.difficultyValueTotal).toBe(1.5);
    // 4 EGs satisfied, capped at 3 -> 1.50 EGE
    expect(eccPb.components?.elementGroupTotal).toBe(1.5);
    expect(eccPb.components?.dismountBonus).toBe(0);
    expect(eccPb.fgiMeta?.gamBonusTotal).toBe(0);
    expect(eccPb.total).toBe(3.0);

    // 2. VT <= 3.2 cap
    const vtOk = calculateGamSilverDScore(
      makeRoutine('VT', 'ECCELLENZA', ['vt-32']),
      [makeCopSkill('vt-32', 'VT', 1, 'A', { dv: 3.2 })],
      CTX,
    );
    expect(vtOk.warnings).toEqual([]);
    expect(vtOk.total).toBe(3.2);

    const vtTooHigh = calculateGamSilverDScore(
      makeRoutine('VT', 'ECCELLENZA', ['vt-36']),
      [makeCopSkill('vt-36', 'VT', 1, 'A', { dv: 3.6 })],
      CTX,
    );
    expect(vtTooHigh.warnings).toContain('GAM_ECC_VT_VALUE_EXCEEDED');
    expect(vtTooHigh.total).toBe(0);

    // 3. A3 gamPhNoPommels allowed on PH with NO penalty
    const phCsmSkills = [
      'gam-silver:2026:ECC:ph-csm-g2-2mul-long', // 0.0
      'gam-silver:2026:ECC:ph-csm-g2-half-pivot', // 0.1 (EG 2)
      'gam-silver:2026:ECC:ph-csm-g2-full-pivot', // 0.2 (EG 2)
      'gam-silver:2026:ECC:ph-csm-g3-trasp-long-33', // 0.2 (EG 3)
      'gam-silver:2026:ECC:ph-csm-g3-trasp-trasv-av', // 0.3 (EG 3)
      'gam-silver:2026:ECC:ph-csm-g4-usc-long-14', // 0.0 (EG 4 dismount, < A so no EG4 EGE)
    ];
    const eccA3Csm = calculateGamSilverDScore(
      makeRoutine('PH', 'ECCELLENZA', phCsmSkills, {
        gamSilverAgeGroup: 'A3',
        gamPhNoPommels: true,
      }),
      GAM_SILVER_2026_SKILLS,
      CTX,
    );
    expect(eccA3Csm.fgiDeductions).toEqual([]);
    expect(eccA3Csm.components?.difficultyValueTotal).toBe(0.8);
    expect(eccA3Csm.components?.elementGroupTotal).toBe(1.0); // EG 2 + EG 3
    expect(eccA3Csm.total).toBe(1.8);
  });

  it('inherits CoP SR final strength position cap and FX strength cap in Eccellenza', () => {
    const srPlancheB: Skill = {
      ...makeCopSkill('sr-p1', 'SR', 2, 'B', { codeNumber: 'II.101' }),
      copMeta: { srFinalPosition: 'PLANCHE', isStrengthHold: true },
    };
    const srPlancheC: Skill = {
      ...makeCopSkill('sr-p2', 'SR', 2, 'C', { codeNumber: 'II.102' }),
      copMeta: { srFinalPosition: 'PLANCHE', isStrengthHold: true },
    };
    const srRes = calculateGamSilverDScore(
      makeRoutine('SR', 'ECCELLENZA', [srPlancheB.id, srPlancheC.id]),
      [srPlancheB, srPlancheC],
      CTX,
    );
    expect(srRes.warnings).toContain('SR_FINAL_STRENGTH_CAP');
    expect(srRes.breakdown.find((b) => b.skillId === srPlancheB.id)?.excludedReason).toBe('SR_FINAL_STRENGTH_CAP');
    expect(srRes.breakdown.find((b) => b.skillId === srPlancheC.id)?.counted).toBe(true);

    const fxStrB: Skill = {
      ...makeCopSkill('fx-s1', 'FX', 1, 'B', { codeNumber: 'I.10' }),
      copMeta: { repetitionGroups: ['FX_STRENGTH'] },
    };
    const fxStrC: Skill = {
      ...makeCopSkill('fx-s2', 'FX', 1, 'C', { codeNumber: 'I.11' }),
      copMeta: { repetitionGroups: ['FX_STRENGTH'] },
    };
    const fxRes = calculateGamSilverDScore(
      makeRoutine('FX', 'ECCELLENZA', [fxStrB.id, fxStrC.id]),
      [fxStrB, fxStrC],
      CTX,
    );
    expect(fxRes.warnings).toContain('SPECIAL_REPETITION_CAP');
    expect(fxRes.breakdown.find((b) => b.skillId === fxStrB.id)?.excludedReason).toBe('SPECIAL_REPETITION_CAP');
    expect(fxRes.breakdown.find((b) => b.skillId === fxStrC.id)?.counted).toBe(true);
  });

  it('inherits CoP Junior prohibited warning in GAM Silver Eccellenza and Free LC without excluding elements', () => {
    const prohibitedC: Skill = {
      ...makeCopSkill('fx-jp', 'FX', 1, 'C', { codeNumber: 'I.99' }),
      copMeta: { juniorProhibited: true },
    };
    const eccRes = calculateGamSilverDScore(
      makeRoutine('FX', 'ECCELLENZA', [prohibitedC.id]),
      [prohibitedC],
      { discipline: 'MAG', category: 'JUNIOR' },
    );
    expect(eccRes.warnings).toContain('JUNIOR_PROHIBITED_ELEMENT');
    expect(eccRes.breakdown[0].counted).toBe(true);

    const prohibitedB: Skill = {
      ...makeCopSkill('fx-jp-b', 'FX', 1, 'B', { codeNumber: 'I.98' }),
      copMeta: { juniorProhibited: true },
    };
    const lcRes = calculateGamSilverDScore(
      makeRoutine('FX', 'LC', [prohibitedB.id]),
      [prohibitedB],
      { discipline: 'MAG', category: 'JUNIOR' },
    );
    expect(lcRes.warnings).toContain('JUNIOR_PROHIBITED_ELEMENT');
    expect(lcRes.breakdown[0].counted).toBe(true);
  });
});
