import { describe, expect, it } from 'vitest';
import { calculateDScore } from '../../src/engine/dscore';
import type { Apparatus, DifficultyLetter, Discipline, Routine, Skill } from '../../src/types';

function makeSkill(
  id: string,
  opts: Partial<Skill> & { apparatus: Apparatus; discipline: Discipline; difficultyLetter: DifficultyLetter; difficultyValue: number },
): Skill {
  return {
    id,
    source: 'COP_2025_2028',
    nameEn: id,
    hasLanding: false,
    shorthandSvgPath: null,
    tags: [],
    createdAt: '',
    ...opts,
  };
}

function makeRoutine(discipline: Discipline, apparatus: Apparatus, skillIds: string[], category: 'SENIOR' | 'JUNIOR' = 'SENIOR'): Routine {
  return {
    id: 'r1',
    name: 'Test routine',
    discipline,
    category,
    apparatus,
    isVault: false,
    slots: skillIds.map((skillId, order) => ({ slotId: `s-${order}`, skillId, order })),
    notes: '',
    isArchived: false,
    updatedAt: '',
  };
}

describe('D-Score Engine: 8-element selection, deduplication, EG/CR & caps', () => {
  it('selects top 7 + 1 dismount = 8 elements and suppresses duplicates', () => {
    const skills: Skill[] = [
      makeSkill('s1', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'I.1', elementGroup: 1, difficultyLetter: 'B', difficultyValue: 0.2 }),
      makeSkill('s2', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'I.2', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('s3', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isFlight: true } }),
      makeSkill('s4', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.2', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('s5', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4 }),
      makeSkill('s6', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'III.2', elementGroup: 3, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('s7', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'III.3', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4 }),
      makeSkill('s8', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'I.3', elementGroup: 1, difficultyLetter: 'A', difficultyValue: 0.1 }),
      makeSkill('dmt', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.1', elementGroup: 4, difficultyLetter: 'E', difficultyValue: 0.5, isDismount: true }),
    ];
    // Include s3 twice (duplicate) + 9 total unique -> s8 (0.1) is left out, duplicate s3 excluded
    const routine = makeRoutine('MAG', 'HB', ['s1', 's2', 's3', 's3', 's4', 's5', 's6', 's7', 's8', 'dmt']);
    const res = calculateDScore(routine, skills, { discipline: 'MAG', category: 'SENIOR' });

    expect(res.status).toBe('OK');
    expect(res.warnings).toContain('DUPLICATE_ELEMENT');
    expect(res.components?.countedCount).toBe(8);
    // DV: 0.2 + 0.3 + 0.5 + 0.4 + 0.4 + 0.3 + 0.4 + 0.5 = 3.0
    expect(res.components?.difficultyValueTotal).toBe(3.0);
    // EG: I(0.5) + II(0.5 D+) + III(0.5 D+) + IV(E dismount = 0.5) = 2.0
    expect(res.components?.elementGroupTotal).toBe(2.0);
    expect(res.total).toBe(5.0);
  });

  it('applies MAG Senior Jan 2026 dismount cap vs Junior dismount scaling & FX EG', () => {
    const fxSkills: Skill[] = [
      makeSkill('fx1', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'I.1', elementGroup: 1, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'NON_ACRO' } }),
      makeSkill('fx2', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', direction: 'FWD' } }),
      makeSkill('fx3', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: 'BWD', isMultipleSalto: true } }),
    ];
    const fxRoutine = makeRoutine('MAG', 'FX', ['fx1', 'fx2', 'fx3']);
    const seniorFx = calculateDScore(fxRoutine, fxSkills, { discipline: 'MAG', category: 'SENIOR' });
    const juniorFx = calculateDScore(fxRoutine, fxSkills, { discipline: 'MAG', category: 'JUNIOR' });

    // Senior: EG I=0.5, EG II (C)=0.3, EG III (D)=0.5, EG IV=0 -> 1.3
    expect(seniorFx.components?.elementGroupTotal).toBe(1.3);
    // Junior: EG I=0.5, EG II (C)=0.5, EG III (D)=0.5, EG IV=0 -> 1.5
    expect(juniorFx.components?.elementGroupTotal).toBe(1.5);

    const hbSkills: Skill[] = [
      makeSkill('dmtB', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.B', elementGroup: 4, difficultyLetter: 'B', difficultyValue: 0.2, isDismount: true }),
      makeSkill('dmtG', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.G', elementGroup: 4, difficultyLetter: 'G', difficultyValue: 0.7, isDismount: true }),
    ];
    expect(calculateDScore(makeRoutine('MAG', 'HB', ['dmtB']), hbSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.elementGroupTotal).toBe(0.2);
    expect(calculateDScore(makeRoutine('MAG', 'HB', ['dmtB']), hbSkills, { discipline: 'MAG', category: 'JUNIOR' }).components?.elementGroupTotal).toBe(0.3);
    // Senior G dismount capped at 0.50 EG
    expect(calculateDScore(makeRoutine('MAG', 'HB', ['dmtG']), hbSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.elementGroupTotal).toBe(0.5);
  });

  it('enforces MAG SR 3-consecutive and PB 3-total strength caps', () => {
    const srSkills: Skill[] = [1, 2, 3, 4].map((n) =>
      makeSkill(`sr${n}`, { discipline: 'MAG', apparatus: 'SR', codeNumber: `II.${n}`, elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
    );
    const srRes = calculateDScore(makeRoutine('MAG', 'SR', ['sr1', 'sr2', 'sr3', 'sr4']), srSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(srRes.warnings).toContain('SR_STRENGTH_CONSECUTIVE_CAP');
    expect(srRes.components?.countedCount).toBe(3);

    const pbSkills: Skill[] = [
      makeSkill('pb1', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { isStrengthHold: true } }),
      makeSkill('pb2', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.2', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('pb3', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.3', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('pb4', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.4', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isStrengthHold: true } }),
    ];
    const pbRes = calculateDScore(makeRoutine('MAG', 'PB', ['pb1', 'pb2', 'pb3', 'pb4']), pbSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(pbRes.warnings).toContain('PB_STRENGTH_TOTAL_CAP');
    expect(pbRes.components?.countedCount).toBe(3);
    // Keeps highest 3: 0.5 + 0.4 + 0.4 = 1.3
    expect(pbRes.components?.difficultyValueTotal).toBe(1.3);
  });

  it('enforces WAG BB/FX 3-Dance + 3-Acro balance and +0.20 D+ dismount bonus', () => {
    const bbSkills: Skill[] = [
      ...[1, 2, 3, 4, 5, 6].map((n) =>
        makeSkill(`a${n}`, { discipline: 'WAG', apparatus: 'BB', codeNumber: `5.${n}`, elementGroup: 5, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', isFlight: true, direction: 'BWD' } }),
      ),
      makeSkill('d1', { discipline: 'WAG', apparatus: 'BB', codeNumber: '1.1', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'DANCE', isSplit180: true } }),
      makeSkill('d2', { discipline: 'WAG', apparatus: 'BB', codeNumber: '3.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'DANCE', isTurn360: true } }),
      makeSkill('dmt', { discipline: 'WAG', apparatus: 'BB', codeNumber: '6.1', elementGroup: 6, difficultyLetter: 'D', difficultyValue: 0.4, isDismount: true, copMeta: { category: 'DISMOUNT', isFlight: true, direction: 'BWD' } }),
    ];
    const bbRoutine = makeRoutine('WAG', 'BB', ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'd1', 'd2', 'dmt']);
    const res = calculateDScore(bbRoutine, bbSkills, { discipline: 'WAG', category: 'SENIOR' });

    expect(res.warnings).toContain('WAG_DANCE_ACRO_IMBALANCE');
    // Max 5 Acro (incl. dismount) + 2 Dance = 7 counted
    expect(res.components?.countedCount).toBe(7);
    expect(res.components?.dismountBonus).toBe(0.2);

    // Fall withholds dismount bonus
    const withFall = calculateDScore(bbRoutine, bbSkills, { discipline: 'WAG', category: 'SENIOR', hasFall: true });
    expect(withFall.components?.dismountBonus).toBe(0);
  });
});
