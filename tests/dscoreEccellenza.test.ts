import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toSkill } from '../src/data/copCatalog';
import { isEccellenzaElementCappedAtC, isEccellenzaVaultAllowed } from '../src/data/silverCatalog';
import { calculateDScore, calculateEccellenzaDScore } from '../src/engine/dscore';
import type { Apparatus, CopCatalogSkill, Routine, RoutineSlot, SilverLevelId, Skill } from '../src/types';

const copWagEntries = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/cop-wag-2025.json'), 'utf-8'),
) as CopCatalogSkill[];

const copWagSkills: Skill[] = copWagEntries.map(toSkill);

function findCopSkill(apparatus: Apparatus, predicate: (s: Skill) => boolean, label: string): Skill {
  const found = copWagSkills.find((s) => s.apparatus === apparatus && predicate(s));
  if (!found) throw new Error(`Missing CoP skill for test: ${label}`);
  return found;
}

function makeEccRoutine(
  apparatus: Apparatus,
  slotsInput: Array<string | Partial<RoutineSlot> & { skillId: string }>,
  silverLevel: SilverLevelId = 'LE_BASE',
): Routine {
  const slots: RoutineSlot[] = slotsInput.map((entry, idx) =>
    typeof entry === 'string'
      ? { slotId: `s-${idx + 1}`, skillId: entry, order: idx }
      : { slotId: entry.slotId ?? `s-${idx + 1}`, order: idx, ...entry },
  );
  return {
    id: `r-ecc-${apparatus.toLowerCase()}`,
    name: `Eccellenza ${apparatus}`,
    discipline: 'WAG',
    category: 'SENIOR',
    apparatus,
    isVault: apparatus === 'VT',
    track: 'SILVER',
    silverLevel,
    slots,
    notes: '',
    isArchived: false,
    updatedAt: '2026-09-01T10:00:00.000Z',
  };
}

const eccCtx = { discipline: 'WAG' as const, category: 'SENIOR' as const };

describe('FGI Eccellenza 2026 GAF D-score engine (LE3 / LE Base & Avanzato)', () => {
  it('enforces VT Base rules: Group 1 only and max 2.80 DV', () => {
    const grp1Low = findCopSkill('VT', (s) => (s.copMeta?.vaultGroup ?? s.elementGroup) === 1 && (s.difficultyValue ?? 0) <= 2.8, 'VT G1 <= 2.80');
    const grp1High = findCopSkill('VT', (s) => (s.copMeta?.vaultGroup ?? s.elementGroup) === 1 && (s.difficultyValue ?? 0) > 2.8, 'VT G1 > 2.80');
    const otherGrp = findCopSkill('VT', (s) => (s.copMeta?.vaultGroup ?? s.elementGroup ?? 1) !== 1, 'VT non-G1');

    const okRes = calculateDScore(makeEccRoutine('VT', [grp1Low.id], 'LE3_BASE'), copWagSkills, eccCtx);
    expect(okRes.total).toBe(grp1Low.difficultyValue);
    expect(okRes.warnings).not.toContain('ECC_VT_GROUP_1_ONLY');
    expect(okRes.warnings).not.toContain('ECC_VT_VALUE_EXCEEDED');

    const nonG1Res = calculateEccellenzaDScore(makeEccRoutine('VT', [otherGrp.id], 'LE_BASE'), copWagSkills, eccCtx);
    expect(nonG1Res.total).toBe(0);
    expect(nonG1Res.warnings).toContain('ECC_VT_GROUP_1_ONLY');

    const tooHighRes = calculateEccellenzaDScore(makeEccRoutine('VT', [grp1High.id], 'LE_BASE'), copWagSkills, eccCtx);
    expect(tooHighRes.total).toBe(0);
    expect(tooHighRes.warnings).toContain('ECC_VT_VALUE_EXCEEDED');
  });

  it('enforces VT Avanzato rules (all 5 groups up to 3.40 DV)', () => {
    const anyGrpOk = findCopSkill('VT', (s) => (s.copMeta?.vaultGroup ?? s.elementGroup ?? 1) !== 1 && (s.difficultyValue ?? 0) <= 3.4, 'VT Avanzato non-G1 <= 3.40');
    const tooHigh = findCopSkill('VT', (s) => (s.difficultyValue ?? 0) > 3.4, 'VT > 3.40');

    const okRes = calculateEccellenzaDScore(makeEccRoutine('VT', [anyGrpOk.id], 'LE3_AVANZATO'), copWagSkills, eccCtx);
    expect(okRes.total).toBe(anyGrpOk.difficultyValue);
    expect(okRes.warnings).toHaveLength(0);

    const highRes = calculateEccellenzaDScore(makeEccRoutine('VT', [tooHigh.id], 'LE_AVANZATO'), copWagSkills, eccCtx);
    expect(highRes.total).toBe(0);
    expect(highRes.warnings).toContain('ECC_VT_VALUE_EXCEEDED');
  });

  it('caps BB & FX Base single elements at C (0.30) and caps total VD at 1.00, while keeping CV uncapped by VD cap', () => {
    const bbAcroE = findCopSkill('BB', (s) => s.copMeta?.category === 'ACRO' && (s.difficultyValue ?? 0) >= 0.5 && !s.isDismount && s.copMeta?.direction === 'BWD' && !/handstand|hold|roll/i.test(s.nameEn), 'BB Acro BWD >= E');
    const bbAcroFwdC = findCopSkill('BB', (s) => s.copMeta?.category === 'ACRO' && (s.difficultyValue ?? 0) === 0.3 && !s.isDismount && s.copMeta?.direction === 'FWD' && !/handstand|hold|roll/i.test(s.nameEn), 'BB Acro FWD C');
    const bbDismountB = findCopSkill('BB', (s) => Boolean(s.isDismount) && (s.difficultyValue ?? 0) >= 0.2, 'BB Dismount >= B');
    const bbDanceD = findCopSkill('BB', (s) => s.copMeta?.category === 'DANCE' && (s.difficultyValue ?? 0) >= 0.4, 'BB Dance >= D');
    const bbDanceC = findCopSkill('BB', (s) => s.elementGroup !== 1 && s.copMeta?.category === 'DANCE' && (s.difficultyValue ?? 0) === 0.3, 'BB Dance C');
    const bbDanceB = findCopSkill('BB', (s) => s.elementGroup !== 1 && s.copMeta?.category === 'DANCE' && (s.difficultyValue ?? 0) === 0.2 && Boolean(s.copMeta?.isSplit180), 'BB Dance B split180');

    const routine = makeEccRoutine(
      'BB',
      [
        bbAcroE.id, // capped from 0.50 -> 0.30
        bbAcroFwdC.id, // 0.30
        bbDanceD.id, // capped from 0.40 -> 0.30
        { skillId: bbDanceC.id, connectedToNext: true }, // 0.30 + dance series + manual CV test
        { skillId: bbDanceB.id, manualConnectionOverride: { enabled: true, value: 0.2 } }, // 0.20 + 0.20 manual CV
        bbDismountB.id, // 0.20+
      ],
      'LE_BASE',
    );
    const res = calculateDScore(routine, copWagSkills, eccCtx);
    // Counted elements: 3 acro (each >= 0.20, 2 of them 0.30) + 3 dance (0.30, 0.30, 0.20) -> raw DV >= 1.40 -> capped at 1.00
    expect(res.breakdown[0].difficultyValue).toBe(0.3);
    expect(res.breakdown[2].difficultyValue).toBe(0.3);
    expect(res.components?.difficultyValueTotal).toBe(1.0);
    expect(res.warnings).toContain('ECC_DV_CAPPED');
    // CR1 (acro on beam), CR2 (BWD + FWD), CR3 (dance series): 3 x 0.50 = 1.50
    expect(res.components?.elementGroupTotal).toBe(1.5);
    // CV (at least manual 0.20) added on top of capped VD + EC
    expect((res.components?.connectionTotal ?? 0) + (res.components?.seriesBonusTotal ?? 0)).toBeGreaterThanOrEqual(0.2);
    expect(res.total).toBeCloseTo(
      1.0 + 1.5 + (res.components?.connectionTotal ?? 0) + (res.components?.seriesBonusTotal ?? 0),
      5,
    );
  });

  it('does NOT cap single elements at C on UB Base, caps total VD at 1.00, and evaluates Base UB CRs (Giant, close circle, dismount)', () => {
    const giantD = findCopSkill(
      'UB',
      (s) => s.elementGroup === 3 && (s.difficultyValue ?? 0) >= 0.4 && /\b(giant|granvolta)\b/i.test(`${s.nameEn} ${s.nameIt ?? ''}`),
      'UB Giant >= D',
    );
    const closeCircle = findCopSkill(
      'UB',
      (s) => (s.elementGroup === 4 || s.elementGroup === 5 || Boolean(s.copMeta?.isGripOrCloseCircle360)) && !/\b(giant|granvolta)\b/i.test(s.nameEn),
      'UB close circle',
    );
    const ubDismount = findCopSkill('UB', (s) => Boolean(s.isDismount) && (s.difficultyValue ?? 0) >= 0.2, 'UB dismount');
    const ubOther1 = findCopSkill('UB', (s) => !s.isDismount && s.id !== giantD.id && s.id !== closeCircle.id && (s.difficultyValue ?? 0) >= 0.3, 'UB other 1');
    const ubOther2 = findCopSkill('UB', (s) => !s.isDismount && s.id !== giantD.id && s.id !== closeCircle.id && s.id !== ubOther1.id && (s.difficultyValue ?? 0) >= 0.2, 'UB other 2');

    const routine = makeEccRoutine('UB', [giantD.id, closeCircle.id, ubOther1.id, ubOther2.id, ubDismount.id], 'LE_BASE');
    const res = calculateDScore(routine, copWagSkills, eccCtx);
    // Giant keeps its >= 0.40 individual value (not capped to 0.30)
    expect(res.breakdown[0].difficultyValue).toBe(giantD.difficultyValue);
    expect(res.components?.difficultyValueTotal).toBeLessThanOrEqual(1.0);
    expect(res.components?.elementGroupTotal).toBe(1.5);
    // 5 executed elements on LE_BASE: no short exercise penalty
    expect(res.fgiDeductions).toEqual([]);
  });

  it('handles FX Base single-acro no-dismount rule, post-line acro exception, and aerial exclusion', () => {
    const saltoBwd = findCopSkill('FX', (s) => s.copMeta?.category === 'ACRO' && Boolean(s.copMeta?.isSalto) && s.copMeta?.direction === 'BWD' && !/aerial|senza mani/i.test(`${s.nameEn} ${s.nameIt ?? ''}`), 'FX BWD salto');
    const saltoFwd = findCopSkill('FX', (s) => s.copMeta?.category === 'ACRO' && Boolean(s.copMeta?.isSalto) && s.copMeta?.direction === 'FWD' && !/aerial|senza mani/i.test(`${s.nameEn} ${s.nameIt ?? ''}`), 'FX FWD salto');
    const aerial = findCopSkill('FX', (s) => s.codeNumber === '4.103' || /aerial/i.test(s.nameEn), 'FX aerial');
    const fxDance1 = findCopSkill('FX', (s) => s.copMeta?.category === 'DANCE', 'FX dance 1');
    const fxDance2 = findCopSkill('FX', (s) => s.copMeta?.category === 'DANCE' && s.id !== fxDance1.id, 'FX dance 2');
    const fxDance3 = findCopSkill('FX', (s) => s.copMeta?.category === 'DANCE' && s.id !== fxDance1.id && s.id !== fxDance2.id, 'FX dance 3');

    // Only 1 valid 2-foot salto (+ aerial + 3 dance): no dismount assigned
    const singleAcroRes = calculateEccellenzaDScore(
      makeEccRoutine('FX', [saltoBwd.id, aerial.id, fxDance1.id, fxDance2.id, fxDance3.id], 'LE_BASE'),
      copWagSkills,
      eccCtx,
    );
    expect(singleAcroRes.warnings).toContain('ECC_FX_SINGLE_ACRO_NO_DISMOUNT');
    // CR1 (BWD salto) = 0.50, CR2 (no FWD salto) = 0, CR3 (dance passage or similar in CoP) checked cleanly
    expect(singleAcroRes.components?.elementGroups[0].satisfied).toBe(true);
    expect(singleAcroRes.components?.elementGroups[1].satisfied).toBe(false);

    // 2 different valid 2-foot saltos: last is dismount, all counted even after dance
    const twoAcroRes = calculateEccellenzaDScore(
      makeEccRoutine('FX', [saltoBwd.id, fxDance1.id, fxDance2.id, fxDance3.id, saltoFwd.id], 'LE3_BASE'),
      copWagSkills,
      eccCtx,
    );
    expect(twoAcroRes.warnings).not.toContain('ECC_FX_SINGLE_ACRO_NO_DISMOUNT');
    expect(twoAcroRes.components?.countedCount).toBe(5);
    expect(twoAcroRes.components?.elementGroups[0].satisfied).toBe(true);
    expect(twoAcroRes.components?.elementGroups[1].satisfied).toBe(true);
  });

  it('evaluates Avanzato 7-element cap, 1.50 VD cap, CV after cap, and short-exercise deductions vs Base', () => {
    const bbSkills = copWagSkills.filter((s) => s.apparatus === 'BB' && (s.difficultyValue ?? 0) >= 0.3 && !s.isDismount);
    const bbAcro = bbSkills.filter((s) => s.copMeta?.category === 'ACRO').slice(0, 3);
    const bbDance = bbSkills.filter((s) => s.copMeta?.category === 'DANCE').slice(0, 3);
    const bbDismount = findCopSkill('BB', (s) => Boolean(s.isDismount) && (s.difficultyValue ?? 0) >= 0.3, 'BB dismount >= C');

    expect(bbAcro).toHaveLength(3);
    expect(bbDance).toHaveLength(3);

    const avz7 = calculateEccellenzaDScore(
      makeEccRoutine(
        'BB',
        [bbAcro[0].id, bbAcro[1].id, bbAcro[2].id, bbDance[0].id, bbDance[1].id, bbDance[2].id, { skillId: bbDismount.id, manualConnectionOverride: { enabled: true, value: 0.2 } }],
        'LE_AVANZATO',
      ),
      copWagSkills,
      eccCtx,
    );
    expect(avz7.components?.maxCounted).toBe(7);
    expect(avz7.components?.countedCount).toBe(7);
    expect(avz7.components?.difficultyValueTotal).toBe(1.5);
    expect(avz7.warnings).toContain('ECC_DV_CAPPED');
    expect(avz7.fgiDeductions).toEqual([]);
    expect((avz7.total ?? 0)).toBeGreaterThanOrEqual(1.7);

    // 5 executed elements: 0 deduction in Base, -2.00 in Avanzato
    const fiveIds = [bbAcro[0].id, bbAcro[1].id, bbDance[0].id, bbDance[1].id, bbDismount.id];
    expect(calculateEccellenzaDScore(makeEccRoutine('BB', fiveIds, 'LE_BASE'), copWagSkills, eccCtx).fgiDeductions).toEqual([]);
    expect(calculateEccellenzaDScore(makeEccRoutine('BB', fiveIds, 'LE_AVANZATO'), copWagSkills, eccCtx).fgiDeductions).toEqual([
      { code: 'ECC_SHORT_5_EL', penalty: 2.0 },
    ]);

    // 3 executed elements: -2.00 in Base, -5.00 in Avanzato
    const threeIds = [bbAcro[0].id, bbDance[0].id, bbDismount.id];
    expect(calculateEccellenzaDScore(makeEccRoutine('BB', threeIds, 'LE3_BASE'), copWagSkills, eccCtx).fgiDeductions).toEqual([
      { code: 'ECC_SHORT_3_4_EL', penalty: 2.0 },
    ]);
    expect(calculateEccellenzaDScore(makeEccRoutine('BB', threeIds, 'LE3_AVANZATO'), copWagSkills, eccCtx).fgiDeductions).toEqual([
      { code: 'ECC_SHORT_3_EL_AVZ', penalty: 5.0 },
    ]);

    // 2 executed elements: -5.00 in both
    const twoIds = [bbAcro[0].id, bbDismount.id];
    expect(calculateEccellenzaDScore(makeEccRoutine('BB', twoIds, 'LE_BASE'), copWagSkills, eccCtx).fgiDeductions).toEqual([
      { code: 'ECC_SHORT_1_2_EL', penalty: 5.0 },
    ]);
    expect(calculateEccellenzaDScore(makeEccRoutine('BB', twoIds, 'LE_AVANZATO'), copWagSkills, eccCtx).fgiDeductions).toEqual([
      { code: 'ECC_SHORT_1_2_EL', penalty: 5.0 },
    ]);
  });

  it('provides accurate UI helper filters for Eccellenza Vault eligibility and Base BB/FX C caps', () => {
    expect(isEccellenzaVaultAllowed({ elementGroup: 1, difficultyValue: 2.8 }, 'LE_BASE')).toBe(true);
    expect(isEccellenzaVaultAllowed({ elementGroup: 1, difficultyValue: 3.0 }, 'LE3_BASE')).toBe(false);
    expect(isEccellenzaVaultAllowed({ elementGroup: 2, difficultyValue: 2.4 }, 'LE_BASE')).toBe(false);
    expect(isEccellenzaVaultAllowed({ elementGroup: 4, difficultyValue: 3.4 }, 'LE_AVANZATO')).toBe(true);
    expect(isEccellenzaVaultAllowed({ elementGroup: 4, difficultyValue: 3.6 }, 'LE3_AVANZATO')).toBe(false);

    expect(isEccellenzaElementCappedAtC('LE_BASE', 'BB', 0.4)).toBe(true);
    expect(isEccellenzaElementCappedAtC('LE3_BASE', 'FX', 0.5)).toBe(true);
    expect(isEccellenzaElementCappedAtC('LE_BASE', 'BB', 0.3)).toBe(false);
    expect(isEccellenzaElementCappedAtC('LE_BASE', 'UB', 0.5)).toBe(false);
    expect(isEccellenzaElementCappedAtC('LE_AVANZATO', 'BB', 0.5)).toBe(false);
  });

  it('inherits WAG BB Wolf turn cap and UB Jaeger cap from CoP repetition rules', () => {
    const wolf1: Skill = {
      id: 'test-bb-wolf-1',
      source: 'COP_2025_2028',
      discipline: 'WAG',
      apparatus: 'BB',
      codeNumber: '3.204',
      elementGroup: 3,
      nameEn: 'Wolf turn 1/1',
      difficultyLetter: 'B',
      difficultyValue: 0.2,
      isDismount: false,
      hasLanding: false,
      shorthandSvgPath: null,
      copMeta: { category: 'DANCE', repetitionGroups: ['WAG_WOLF_TURN'] },
      tags: [],
      createdAt: '',
    };
    const wolf2: Skill = {
      ...wolf1,
      id: 'test-bb-wolf-2',
      codeNumber: '3.404',
      nameEn: 'Wolf turn 2/1',
      difficultyLetter: 'D',
      difficultyValue: 0.4,
    };

    const bbRes = calculateEccellenzaDScore(
      makeEccRoutine('BB', [wolf1.id, wolf2.id], 'LE_AVANZATO'),
      [wolf1, wolf2],
      eccCtx,
    );
    expect(bbRes.warnings).toContain('WAG_WOLF_TURN_CAP');
    expect(bbRes.breakdown[0].counted).toBe(true);
    expect(bbRes.breakdown[1].excludedReason).toBe('WAG_WOLF_TURN_CAP');

    const jaeger1: Skill = {
      id: 'test-ub-jaeger-1',
      source: 'COP_2025_2028',
      discipline: 'WAG',
      apparatus: 'UB',
      codeNumber: '2.301',
      elementGroup: 2,
      nameEn: 'Jaeger tucked',
      difficultyLetter: 'C',
      difficultyValue: 0.3,
      isDismount: false,
      hasLanding: false,
      shorthandSvgPath: null,
      copMeta: { category: 'ACRO', repetitionGroups: ['UB_JAEGER'] },
      tags: [],
      createdAt: '',
    };
    const jaeger2: Skill = {
      ...jaeger1,
      id: 'test-ub-jaeger-2',
      codeNumber: '2.401',
      nameEn: 'Jaeger stretched',
      difficultyLetter: 'D',
      difficultyValue: 0.4,
    };

    const ubRes = calculateEccellenzaDScore(
      makeEccRoutine('UB', [jaeger1.id, jaeger2.id], 'LE_AVANZATO'),
      [jaeger1, jaeger2],
      eccCtx,
    );
    expect(ubRes.warnings).toContain('UB_JAEGER_CAP');
    expect(ubRes.breakdown[0].counted).toBe(true);
    expect(ubRes.breakdown[1].excludedReason).toBe('UB_JAEGER_CAP');
  });

  it('warns on Junior prohibited elements in Eccellenza Vault and non-Vault without excluding them', () => {
    const prohibitedVt: Skill = {
      id: 'test-vt-junior-prohibited',
      source: 'COP_2025_2028',
      discipline: 'WAG',
      apparatus: 'VT',
      codeNumber: '1.999',
      elementGroup: 1,
      nameEn: 'Prohibited Vault',
      difficultyValue: 2.4,
      isDismount: false,
      hasLanding: true,
      shorthandSvgPath: null,
      copMeta: { vaultGroup: 1, juniorProhibited: true },
      tags: [],
      createdAt: '',
    };
    const vtJuniorRes = calculateEccellenzaDScore(
      makeEccRoutine('VT', [prohibitedVt.id], 'LE_BASE'),
      [prohibitedVt],
      { discipline: 'WAG', category: 'JUNIOR' },
    );
    expect(vtJuniorRes.warnings).toContain('JUNIOR_PROHIBITED_ELEMENT');
    expect(vtJuniorRes.total).toBe(2.4);

    const prohibitedUb: Skill = {
      id: 'test-ub-junior-prohibited',
      source: 'COP_2025_2028',
      discipline: 'WAG',
      apparatus: 'UB',
      codeNumber: '2.999',
      elementGroup: 2,
      nameEn: 'Prohibited UB skill',
      difficultyLetter: 'C',
      difficultyValue: 0.3,
      isDismount: false,
      hasLanding: false,
      shorthandSvgPath: null,
      copMeta: { category: 'ACRO', juniorProhibited: true },
      tags: [],
      createdAt: '',
    };
    const ubJuniorRes = calculateEccellenzaDScore(
      makeEccRoutine('UB', [prohibitedUb.id], 'LE_BASE'),
      [prohibitedUb],
      { discipline: 'WAG', category: 'JUNIOR' },
    );
    expect(ubJuniorRes.warnings).toContain('JUNIOR_PROHIBITED_ELEMENT');
    expect(ubJuniorRes.breakdown[0].counted).toBe(true);
  });
});
