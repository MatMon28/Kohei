import { describe, expect, it } from 'vitest';
import {
  GAM_GOLD_2026_SKILLS,
  GAM_GOLD_BONUSES,
  getGamA1CompulsorySlots,
  getGamGoldBonusesForApparatus,
  getGamGoldSkillById,
  getGamGoldSkillsForApparatus,
  isCopSkillAllowedForGamGold,
} from '../src/data/gamGoldCatalog';
import { calculateDScore, type DScoreContext } from '../src/engine/dscore';
import { calculateGamGoldDScore } from '../src/engine/dscore/gamGold';
import type { Apparatus, DifficultyLetter, GamGoldLevel, Routine, Skill } from '../src/types';

function makeCopSkill(
  id: string,
  apparatus: Apparatus,
  group: 1 | 2 | 3 | 4,
  letter: DifficultyLetter,
  opts: { isDismount?: boolean; codeNumber?: string; copMeta?: Skill['copMeta'] } = {},
): Skill {
  const valMap: Record<DifficultyLetter, number> = {
    A: 0.1, B: 0.2, C: 0.3, D: 0.4, E: 0.5, F: 0.6, G: 0.7, H: 0.8, I: 0.9, J: 1.0,
  };
  return {
    id,
    source: 'COP_2025_2028',
    discipline: 'MAG',
    apparatus,
    codeNumber: opts.codeNumber ?? `${group}.${letter}`,
    elementGroup: group,
    nameEn: id,
    difficultyLetter: letter,
    difficultyValue: valMap[letter],
    isDismount: opts.isDismount ?? group === 4,
    hasLanding: group === 4 || apparatus === 'FX',
    shorthandSvgPath: null,
    copMeta: opts.copMeta,
    tags: [],
    createdAt: '',
  };
}

function makeRoutine(
  apparatus: Apparatus,
  gamGoldLevel: GamGoldLevel,
  skillIds: string[],
  extra: Partial<Routine> = {},
): Routine {
  return {
    id: `r-${apparatus}-${gamGoldLevel}`,
    name: `Test ${apparatus} ${gamGoldLevel}`,
    discipline: 'MAG',
    category: 'ALLIEVE',
    apparatus,
    isVault: apparatus === 'VT',
    track: 'GOLD',
    gamGoldLevel,
    slots: skillIds.map((skillId, order) => ({ slotId: `s-${order}`, skillId, order })),
    notes: '',
    isArchived: false,
    updatedAt: '',
    ...extra,
  };
}

const CTX: DScoreContext = { discipline: 'MAG', category: 'ALLIEVE' };

describe('GAM Gold 2026 Catalog', () => {
  it('routes GAM Gold routines through top-level calculateDScore dispatcher', () => {
    const compSlots = getGamA1CompulsorySlots('FX');
    const routine = makeRoutine('FX', 'A1', compSlots.map((s) => s.id));
    const viaDispatch = calculateDScore(routine, compSlots, CTX);
    const viaDirect = calculateGamGoldDScore(routine, compSlots, CTX);
    expect(viaDispatch).toEqual(viaDirect);
    expect(viaDispatch.total).toBe(15.0);
  });

  it('provides 10 compulsory slots for A1 FX/PH/SR/PB/HB and Jump 1 for A1 VT', () => {
    for (const ap of ['FX', 'PH', 'SR', 'PB', 'HB'] as const) {
      const slots = getGamA1CompulsorySlots(ap);
      expect(slots).toHaveLength(10);
      expect(slots.map((s) => s.gamMeta?.compulsoryRow)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }
    const vtComp = getGamA1CompulsorySlots('VT');
    expect(vtComp).toHaveLength(1);
    expect(vtComp[0]?.difficultyValue).toBe(15.0);
    expect(getGamGoldSkillsForApparatus('VT', 'A1')).toHaveLength(2);
  });

  it('filters PH prep elements and bonuses between CSM and CCM', () => {
    const csmA3 = getGamGoldSkillsForApparatus('PH', 'A3');
    expect(csmA3.some((s) => s.gamMeta?.phVariant === 'CSM')).toBe(true);
    expect(csmA3.some((s) => s.gamMeta?.phVariant === 'CCM')).toBe(false);

    const ccmA5 = getGamGoldSkillsForApparatus('PH', 'A5', { phNoPommels: false });
    expect(ccmA5.every((s) => s.gamMeta?.phVariant === 'CCM')).toBe(true);
    expect(ccmA5.length).toBe(2);

    const csmA5 = getGamGoldSkillsForApparatus('PH', 'A5', { phNoPommels: true });
    expect(csmA5.every((s) => s.gamMeta?.phVariant === 'CSM')).toBe(true);

    expect(getGamGoldSkillsForApparatus('FX', 'A6')).toEqual([]);
    expect(getGamGoldBonusesForApparatus('PH', 'A5', { phNoPommels: true })).toEqual([]);
    expect(getGamGoldBonusesForApparatus('PH', 'A5', { phNoPommels: false }).length).toBeGreaterThan(0);
    expect(getGamGoldSkillById(GAM_GOLD_2026_SKILLS[0].id)).toBeDefined();
    expect(GAM_GOLD_BONUSES.length).toBeGreaterThan(80);
  });

  it('enforces max CoP difficulty per level A2–A6', () => {
    const bSkill = makeCopSkill('b', 'FX', 1, 'B');
    const cSkill = makeCopSkill('c', 'FX', 1, 'C');
    const fSkill = makeCopSkill('f', 'FX', 1, 'F');
    expect(isCopSkillAllowedForGamGold(bSkill, 'A1')).toBe(false);
    expect(isCopSkillAllowedForGamGold(bSkill, 'A2')).toBe(true);
    expect(isCopSkillAllowedForGamGold(cSkill, 'A2')).toBe(false);
    expect(isCopSkillAllowedForGamGold(cSkill, 'A3')).toBe(true);
    expect(isCopSkillAllowedForGamGold(fSkill, 'A5')).toBe(false);
    expect(isCopSkillAllowedForGamGold(fSkill, 'A6')).toBe(true);
  });
});

describe('GAM Gold 2026 D-Score Engine', () => {
  it('scores A1 compulsory full 10 rows (15.00), missing/uncredited row (-0.50), and bonus (+0.50)', () => {
    const fxSlots = getGamA1CompulsorySlots('FX').map((s) => s.id);

    const full = calculateGamGoldDScore(makeRoutine('FX', 'A1', fxSlots), GAM_GOLD_2026_SKILLS, CTX);
    expect(full.total).toBe(15.0);
    expect(full.fgiDeductions).toEqual([]);

    const withBonus = calculateGamGoldDScore(
      makeRoutine('FX', 'A1', fxSlots, { gamA1BonusEnabled: true }),
      GAM_GOLD_2026_SKILLS,
      CTX,
    );
    expect(withBonus.total).toBe(15.5);

    const withFallNoBonus = calculateGamGoldDScore(
      makeRoutine('FX', 'A1', fxSlots, { gamA1BonusEnabled: true }),
      GAM_GOLD_2026_SKILLS,
      { ...CTX, hasFall: true },
    );
    expect(withFallNoBonus.total).toBe(15.0);

    const missingOne = calculateGamGoldDScore(
      makeRoutine('FX', 'A1', fxSlots.slice(0, 9)),
      GAM_GOLD_2026_SKILLS,
      CTX,
    );
    expect(missingOne.total).toBe(14.5);
    expect(missingOne.fgiDeductions).toEqual([{ code: 'GAM_A1_MISSING_ROW', penalty: 0.5, count: 1 }]);

    // A1 Vault: Jump 1 (15.00) + optional Jump 2 bonus (+0.50)
    const vtComp = getGamGoldSkillsForApparatus('VT', 'A1');
    const vtWithBonus = calculateGamGoldDScore(
      makeRoutine('VT', 'A1', [vtComp[0].id, vtComp[1].id]),
      GAM_GOLD_2026_SKILLS,
      CTX,
    );
    expect(vtWithBonus.total).toBe(15.5);

    const vtFailedJump1 = calculateGamGoldDScore(
      makeRoutine('VT', 'A1', [vtComp[0].id, vtComp[1].id]),
      GAM_GOLD_2026_SKILLS,
      { ...CTX, overrides: [{ slotId: 's-0', skillId: vtComp[0].id, status: 'NOT_RECOGNIZED' }] },
    );
    expect(vtFailedJump1.total).toBe(0);
  });

  it('excludes CoP elements exceeding level max difficulty (e.g. C in A2) and P elements in A6', () => {
    const b1 = makeCopSkill('cop-b1', 'PB', 1, 'B');
    const c1 = makeCopSkill('cop-c1', 'PB', 2, 'C');
    const dmt = makeCopSkill('cop-dmt', 'PB', 4, 'B', { isDismount: true });
    const allSkills = [...GAM_GOLD_2026_SKILLS, b1, c1, dmt];

    const resA2 = calculateGamGoldDScore(
      makeRoutine('PB', 'A2', [b1.id, c1.id, dmt.id]),
      allSkills,
      CTX,
    );
    expect(resA2.warnings).toContain('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(resA2.total).toBe(0.4); // only b1 (0.2) + dmt (0.2)
    expect(resA2.breakdown.find((b) => b.skillId === c1.id)?.excludedReason).toBe('GAM_MAX_DIFFICULTY_EXCEEDED');

    const prepPb = getGamGoldSkillById('gam-gold:2026:P:pb-g3-kip-breve-gd')!;
    const resA6 = calculateGamGoldDScore(
      makeRoutine('PB', 'A6', [prepPb.id, c1.id, dmt.id]),
      allSkills,
      CTX,
    );
    expect(resA6.warnings).toContain('GAM_MAX_DIFFICULTY_EXCEEDED');
    expect(resA6.total).toBe(0.5); // c1 (0.3) + dmt (0.2); prepPb excluded
  });

  it('computes VE = top 7 + dismount with P=0.00 and countsAsElements preventing short-exercise penalty', () => {
    // 5 CoP elements + HB "3 oscillazioni complete" (P=0.0, countsAsElements = 3) -> 8 total elements (0.00 short penalty)
    const copHb = [
      makeCopSkill('hb-1', 'HB', 1, 'B'),
      makeCopSkill('hb-2', 'HB', 2, 'B'),
      makeCopSkill('hb-3', 'HB', 3, 'C'),
      makeCopSkill('hb-4', 'HB', 3, 'B'),
      makeCopSkill('hb-dmt', 'HB', 4, 'C', { isDismount: true }),
    ];
    const threeOsc = getGamGoldSkillById('gam-gold:2026:P:hb-g1-oscill-3')!;
    const allSkills = [...GAM_GOLD_2026_SKILLS, ...copHb];

    const res = calculateGamGoldDScore(
      makeRoutine('HB', 'A3', [...copHb.map((s) => s.id), threeOsc.id]),
      allSkills,
      { ...CTX, stuckLanding: true },
    );
    // VE = 0.2 + 0.2 + 0.3 + 0.2 + 0.3 + 0.0 = 1.20; stuck landing C dismount = +0.10 -> 1.30
    expect(res.fgiDeductions).toEqual([]);
    expect(res.total).toBe(1.3);
    expect(res.components?.dismountBonus).toBe(0.1);

    // Without the P=0.00 (3-element) entry: 5 elements -> -3.00 short exercise penalty
    const shortRes = calculateGamGoldDScore(
      makeRoutine('HB', 'A3', copHb.map((s) => s.id)),
      allSkills,
      CTX,
    );
    expect(shortRes.fgiDeductions).toEqual([{ code: 'GAM_SHORT_5_EL', penalty: 3.0 }]);
  });

  it('enforces max 1 bonus per GB group and max 4 bonuses (+2.00, or +2.50 with PH National Final extra)', () => {
    const b = makeCopSkill('fx-b', 'FX', 1, 'B');
    const allSkills = [...GAM_GOLD_2026_SKILLS, b];

    // Two GB1 bonuses + GB2 + GB3 + GB4 + GB5 -> GB1 deduped (1) + GB2 + GB3 + GB4 = 4 (+2.00), GB5 capped out
    const res = calculateGamGoldDScore(
      makeRoutine('FX', 'A4', [b.id], {
        gamBonusIds: [
          'gam-gold:bonus:fx-gb1-russo',
          'gam-gold:bonus:fx-gb1-2mul-staccata',
          'gam-gold:bonus:fx-gb2-rib-flic-racc',
          'gam-gold:bonus:fx-gb3-rond-flic-tempo-flic',
          'gam-gold:bonus:fx-gb4-av-teso-180-360',
          'gam-gold:bonus:fx-gb5-av-racc',
        ],
      }),
      allSkills,
      CTX,
    );
    expect(res.warnings).toContain('GAM_BONUS_GROUP_DUPLICATE');
    expect(res.warnings).toContain('GAM_BONUS_CAP_EXCEEDED');
    expect(res.fgiMeta?.gamBonusTotal).toBe(2.0);
    expect(res.total).toBe(2.2);

    // PH A4 National Final extra bonus (+0.50 -> max +2.50)
    const phRes = calculateGamGoldDScore(
      makeRoutine('PH', 'A4', [b.id], {
        gamBonusIds: [
          'gam-gold:bonus:ph-csm-gb2-3mul-centr',
          'gam-gold:bonus:ph-csm-gb3-33-trasp-ta',
          'gam-gold:bonus:ph-csm-gb4-2perno-front',
          'gam-gold:bonus:ph-csm-gb5-russo-mul-russo',
        ],
        gamNationalExtraBonus: true,
      }),
      allSkills,
      CTX,
    );
    expect(phRes.fgiMeta?.gamBonusTotal).toBe(2.5);
  });

  it('applies -2.00 ND and 0 bonus when A5 chooses Cavallo senza maniglie (gamPhNoPommels)', () => {
    const phSkill = makeCopSkill('ph-b', 'PH', 2, 'B');
    const res = calculateGamGoldDScore(
      makeRoutine('PH', 'A5', [phSkill.id], {
        gamPhNoPommels: true,
        gamBonusIds: ['gam-gold:bonus:ph-ccm-gb1-preforb-forb'],
      }),
      [...GAM_GOLD_2026_SKILLS, phSkill],
      CTX,
    );
    expect(res.warnings).toContain('GAM_A5_NO_POMMELS_NO_BONUS');
    expect(res.fgiMeta?.gamBonusTotal).toBe(0);
    expect(res.fgiDeductions).toContainEqual({ code: 'GAM_A5_NO_POMMELS_PENALTY', penalty: 2.0 });
  });

  it('awards VT A2–A4 highlighted bonus and A5–A6 two-different-group bonus', () => {
    // A2 Ribaltata (1.2 ★) -> 1.2 + 0.5 = 1.7
    const a2Highlight = calculateGamGoldDScore(
      makeRoutine('VT', 'A2', ['gam-gold:2026:VT:vt-a-ribaltata']),
      GAM_GOLD_2026_SKILLS,
      CTX,
    );
    expect(a2Highlight.total).toBe(1.7);
    expect(a2Highlight.fgiMeta?.vtBonusAwarded).toBe(true);

    // A2 Tsukahara raccolto (1.8, not highlighted) -> 1.8
    const a2Plain = calculateGamGoldDScore(
      makeRoutine('VT', 'A2', ['gam-gold:2026:VT:vt-b-tsuk-racc']),
      GAM_GOLD_2026_SKILLS,
      CTX,
    );
    expect(a2Plain.total).toBe(1.8);
    expect(a2Plain.fgiMeta?.vtBonusAwarded).toBe(false);

    // A5: 2 vaults >= 1.8 from different groups (Group A 2.0 + Group B 1.8) -> 2.0 + 0.5 = 2.5
    const a5TwoDiff = calculateGamGoldDScore(
      makeRoutine('VT', 'A5', ['gam-gold:2026:VT:vt-a-rib-av-racc', 'gam-gold:2026:VT:vt-b-tsuk-racc']),
      GAM_GOLD_2026_SKILLS,
      CTX,
    );
    expect(a5TwoDiff.total).toBe(2.5);
    expect(a5TwoDiff.fgiMeta?.vtBonusAwarded).toBe(true);

    // A5: 2 vaults from SAME group (Group B 2.0 + Group B 1.8) -> no bonus + warning
    const a5SameGroup = calculateGamGoldDScore(
      makeRoutine('VT', 'A5', ['gam-gold:2026:VT:vt-b-tsuk-carp', 'gam-gold:2026:VT:vt-b-tsuk-racc']),
      GAM_GOLD_2026_SKILLS,
      CTX,
    );
    expect(a5SameGroup.total).toBe(2.0);
    expect(a5SameGroup.fgiMeta?.vtBonusAwarded).toBe(false);
    expect(a5SameGroup.warnings).toContain('GAM_VT_NEEDS_TWO_DIFFERENT_GROUPS');
  });

  it('inherits CoP PB salto variation cap, HB flight family cap, and Junior prohibited warning in A4', () => {
    const pbSaltoB = makeCopSkill('pb-salto-b', 'PB', 3, 'B', {
      isDismount: false,
      codeNumber: 'III.501',
      copMeta: { repetitionGroups: ['PB_SALTO_FWD'] },
    });
    const pbSaltoC = makeCopSkill('pb-salto-c', 'PB', 3, 'C', {
      isDismount: false,
      codeNumber: 'III.502',
      copMeta: { repetitionGroups: ['PB_SALTO_FWD'] },
    });
    const pbRes = calculateGamGoldDScore(
      makeRoutine('PB', 'A4', [pbSaltoB.id, pbSaltoC.id]),
      [pbSaltoB, pbSaltoC],
      CTX,
    );
    expect(pbRes.warnings).toContain('PB_SALTO_VARIATION_CAP');
    expect(pbRes.breakdown.find((b) => b.skillId === pbSaltoB.id)?.excludedReason).toBe('PB_SALTO_VARIATION_CAP');
    expect(pbRes.breakdown.find((b) => b.skillId === pbSaltoC.id)?.counted).toBe(true);

    const hbFlight1 = makeCopSkill('hb-f1', 'HB', 2, 'B', {
      codeNumber: 'II.1',
      copMeta: { repetitionGroups: ['HB_FLIGHT_TKATCHEV'] },
    });
    const hbFlight2 = makeCopSkill('hb-f2', 'HB', 2, 'C', {
      codeNumber: 'II.2',
      copMeta: { repetitionGroups: ['HB_FLIGHT_TKATCHEV'] },
    });
    const hbFlight3 = makeCopSkill('hb-f3', 'HB', 2, 'D', {
      codeNumber: 'II.3',
      copMeta: { repetitionGroups: ['HB_FLIGHT_TKATCHEV'], juniorProhibited: true },
    });
    const hbRes = calculateGamGoldDScore(
      makeRoutine('HB', 'A4', [hbFlight1.id, hbFlight2.id, hbFlight3.id]),
      [hbFlight1, hbFlight2, hbFlight3],
      CTX,
    );
    expect(hbRes.warnings).toContain('HB_FLIGHT_FAMILY_CAP');
    expect(hbRes.warnings).toContain('JUNIOR_PROHIBITED_ELEMENT');
    expect(hbRes.breakdown.find((b) => b.skillId === hbFlight1.id)?.excludedReason).toBe('HB_FLIGHT_FAMILY_CAP');
    expect(hbRes.breakdown.find((b) => b.skillId === hbFlight3.id)?.counted).toBe(true);
  });
});
