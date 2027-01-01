import { describe, expect, it } from 'vitest';
import { calculateDScore, validateTwoVaults } from '../../src/engine/dscore';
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

function makeRoutine(
  discipline: Discipline,
  apparatus: Apparatus,
  skillIds: string[],
  category: 'SENIOR' | 'JUNIOR' = 'SENIOR',
  connectedIndices: number[] = [],
): Routine {
  const connected = new Set(connectedIndices);
  return {
    id: 'r1',
    name: 'Test routine',
    discipline,
    category,
    apparatus,
    isVault: false,
    slots: skillIds.map((skillId, order) => ({
      slotId: `s-${order}`,
      skillId,
      order,
      ...(connected.has(order) ? { connectedToNext: true } : {}),
    })),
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
    const routine = makeRoutine('MAG', 'HB', ['s1', 's2', 's3', 's3', 's4', 's5', 's6', 's7', 's8', 'dmt']);
    const res = calculateDScore(routine, skills, { discipline: 'MAG', category: 'SENIOR' });

    expect(res.status).toBe('OK');
    expect(res.warnings).toContain('DUPLICATE_ELEMENT');
    expect(res.components?.countedCount).toBe(8);
    expect(res.components?.difficultyValueTotal).toBe(3.0);
    expect(res.components?.elementGroupTotal).toBe(2.0);
    expect(res.total).toBe(5.0);
  });

  it('caps MAG Senior EG IV dismount at 0.50 (FIG EC / MTC NL #3), keeps Junior scaling, and awards +0.10 stick bonus', () => {
    const fxSkills: Skill[] = [
      makeSkill('fx1', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'I.1', elementGroup: 1, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'NON_ACRO' } }),
      makeSkill('fx2', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', direction: 'FWD' } }),
      makeSkill('fx3', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: 'BWD', isMultipleSalto: true } }),
    ];
    const fxRoutine = makeRoutine('MAG', 'FX', ['fx1', 'fx2', 'fx3']);
    const seniorFx = calculateDScore(fxRoutine, fxSkills, { discipline: 'MAG', category: 'SENIOR', stuckLanding: true });
    const juniorFx = calculateDScore(fxRoutine, fxSkills, { discipline: 'MAG', category: 'JUNIOR' });

    expect(seniorFx.components?.elementGroupTotal).toBe(1.3);
    expect(seniorFx.components?.dismountBonus).toBe(0.1);
    expect(juniorFx.components?.elementGroupTotal).toBe(1.5);

    const hbSkills: Skill[] = [
      makeSkill('dmtB', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.B', elementGroup: 4, difficultyLetter: 'B', difficultyValue: 0.2, isDismount: true }),
      makeSkill('dmtD', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.D', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, isDismount: true }),
      makeSkill('dmtE', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.E', elementGroup: 4, difficultyLetter: 'E', difficultyValue: 0.5, isDismount: true }),
      makeSkill('dmtG', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.G', elementGroup: 4, difficultyLetter: 'G', difficultyValue: 0.7, isDismount: true }),
    ];
    expect(calculateDScore(makeRoutine('MAG', 'HB', ['dmtB']), hbSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.elementGroupTotal).toBe(0.2);
    expect(calculateDScore(makeRoutine('MAG', 'HB', ['dmtB']), hbSkills, { discipline: 'MAG', category: 'JUNIOR' }).components?.elementGroupTotal).toBe(0.3);
    expect(calculateDScore(makeRoutine('MAG', 'HB', ['dmtD']), hbSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.elementGroupTotal).toBe(0.4);
    expect(calculateDScore(makeRoutine('MAG', 'HB', ['dmtE']), hbSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.elementGroupTotal).toBe(0.5);
    // Senior G dismount capped at 0.50 EG IV + 0.10 stick bonus when stuck
    const seniorG = calculateDScore(makeRoutine('MAG', 'HB', ['dmtG']), hbSkills, { discipline: 'MAG', category: 'SENIOR', stuckLanding: true });
    expect(seniorG.components?.elementGroupTotal).toBe(0.5);
    expect(seniorG.components?.dismountBonus).toBe(0.1);
    // PH never gets stick bonus
    const phDmt = makeSkill('phDmt', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'IV.1', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, isDismount: true });
    expect(calculateDScore(makeRoutine('MAG', 'PH', ['phDmt']), [phDmt], { discipline: 'MAG', category: 'SENIOR', stuckLanding: true }).components?.dismountBonus).toBe(0);
  });

  it('enforces MAG SR consecutive strength cap (kip does not reset) and PB/FX special repetition caps', () => {
    const srSkills: Skill[] = [
      makeSkill('sr1', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('sr2', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.2', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('sr3', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('kip', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.49', elementGroup: 1, difficultyLetter: 'B', difficultyValue: 0.2, nameEn: 'Kip to support' }),
      makeSkill('sr4', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.4', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('swingB', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.20', elementGroup: 1, difficultyLetter: 'B', difficultyValue: 0.2, nameEn: 'Swing forward through handstand' }),
      makeSkill('sr5', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.5', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isStrengthHold: true } }),
    ];
    // Kip does NOT reset the 3-consecutive run, so sr4 is excluded; swingB (EG I B+ non-kip) DOES reset, so sr5 counts!
    const srRes = calculateDScore(makeRoutine('MAG', 'SR', ['sr1', 'sr2', 'sr3', 'kip', 'sr4', 'swingB', 'sr5']), srSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(srRes.warnings).toContain('SR_STRENGTH_CONSECUTIVE_CAP');
    expect(srRes.components?.countedCount).toBe(6);

    // MAG PB allows >3 general strength holds, but caps Giant Swings through HSTD at 2 (Art. 14.2.2.4)
    const pbSkills: Skill[] = [
      makeSkill('g1', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.21', elementGroup: 3, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('g2', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.22', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4 }),
      makeSkill('g3', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.29', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5 }),
      makeSkill('hold1', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'II.7', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('hold2', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'II.8', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
    ];
    const pbRes = calculateDScore(makeRoutine('MAG', 'PB', ['g1', 'g2', 'g3', 'hold1', 'hold2']), pbSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(pbRes.warnings).toContain('SPECIAL_REPETITION_CAP');
    expect(pbRes.components?.countedCount).toBe(4);
    expect(pbRes.components?.difficultyValueTotal).toBe(1.7); // 0.4 + 0.5 + 0.4 + 0.4
  });

  it('breaks MAG equal-DV ties to the benefit of the gymnast & allows 5th HB flight when connected', () => {
    const hbSkills: Skill[] = [
      makeSkill('f1', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('f2', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.2', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('f3', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.3', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('f4', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.4', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('f5', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.5', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('g1a', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'I.1', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('g1b', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'I.2', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('g3a', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('dmt', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.1', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, isDismount: true }),
    ];
    // f1+f2 connected -> 5 flights permitted; between g1b (EG1 already covered) and g3a (EG3 missing), g3a is chosen!
    const routine = makeRoutine('MAG', 'HB', ['f1', 'f2', 'f3', 'f4', 'f5', 'g1a', 'g1b', 'g3a', 'dmt'], 'SENIOR', [0]);
    const res = calculateDScore(routine, hbSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(res.components?.countedCount).toBe(8);
    expect(res.components?.elementGroups.find((g) => g.group === 3)?.satisfied).toBe(true);
  });

  it('enforces WAG BB/FX 3-Dance + 3-Acro balance, Junior 0.50 cap, CRs over all eligible, and no Junior DMT bonus', () => {
    const bbSkills: Skill[] = [
      ...[1, 2, 3, 4, 5, 6].map((n) =>
        makeSkill(`a${n}`, { discipline: 'WAG', apparatus: 'BB', codeNumber: `5.${n}`, elementGroup: 5, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', isFlight: true, direction: 'BWD' } }),
      ),
      makeSkill('d1', { discipline: 'WAG', apparatus: 'BB', codeNumber: '2.101', elementGroup: 2, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'DANCE', isSplit180: true } }),
      makeSkill('d2', { discipline: 'WAG', apparatus: 'BB', codeNumber: '3.401', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'DANCE', isTurn360: true } }),
      makeSkill('dmt', { discipline: 'WAG', apparatus: 'BB', codeNumber: '6.601', elementGroup: 6, difficultyLetter: 'F', difficultyValue: 0.6, isDismount: true, copMeta: { category: 'DISMOUNT', isFlight: true, direction: 'BWD' } }),
    ];
    const bbRoutine = makeRoutine('WAG', 'BB', ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'd1', 'd2', 'dmt']);
    const senior = calculateDScore(bbRoutine, bbSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(senior.warnings).toContain('WAG_DANCE_ACRO_IMBALANCE');
    expect(senior.components?.countedCount).toBe(7);
    expect(senior.components?.dismountBonus).toBe(0.2);

    // Junior: F dismount capped at 0.50, no DMT bonus
    const junior = calculateDScore(bbRoutine, bbSkills, { discipline: 'WAG', category: 'JUNIOR' });
    expect(junior.components?.dismountBonus).toBe(0);
    const dmtBreakdown = junior.breakdown.find((b) => b.skillId === 'dmt');
    expect(dmtBreakdown?.difficultyValue).toBe(0.5);

    // Fall withholds dismount bonus
    const withFall = calculateDScore(bbRoutine, bbSkills, { discipline: 'WAG', category: 'SENIOR', hasFall: true });
    expect(withFall.components?.dismountBonus).toBe(0);
  });

  it('caps WAG FX at 7 elements when only 1 acro line is performed & evaluates FX CRs accurately', () => {
    const fxSkills: Skill[] = [
      makeSkill('l1', { discipline: 'WAG', apparatus: 'FX', codeNumber: '1.201', elementGroup: 1, difficultyLetter: 'B', difficultyValue: 0.2, nameEn: 'Switch leap', copMeta: { category: 'DANCE', isSplit180: true } }),
      makeSkill('l2', { discipline: 'WAG', apparatus: 'FX', codeNumber: '1.302', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3, nameEn: 'Tour jete', copMeta: { category: 'DANCE', isSplit180: true } }),
      makeSkill('d3', { discipline: 'WAG', apparatus: 'FX', codeNumber: '2.301', elementGroup: 2, difficultyLetter: 'C', difficultyValue: 0.3, nameEn: 'Double turn', copMeta: { category: 'DANCE', isTurn360: true } }),
      makeSkill('s1', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.501', elementGroup: 5, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { category: 'ACRO', isSalto: true, isMultipleSalto: true, direction: 'BWD' } }),
      makeSkill('s2', { discipline: 'WAG', apparatus: 'FX', codeNumber: '4.401', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', isSalto: true, hasFullTwistOrMore: true, direction: 'FWD' } }),
      makeSkill('s3', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.301', elementGroup: 5, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('s4', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.201', elementGroup: 5, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('s5', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.101', elementGroup: 5, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
    ];
    // 1 acro line (just s1, others not in separate lines? Wait: unlinked saltos each form a 1-slot line unless connected; link s1+s2+s3+s4+s5 into 1 line!)
    const oneLine = makeRoutine('WAG', 'FX', ['l1', 'l2', 'd3', 's1', 's2', 's3', 's4', 's5'], 'SENIOR', [3, 4, 5, 6]);
    const resOne = calculateDScore(oneLine, fxSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(resOne.warnings).toContain('MISSING_DISMOUNT');
    expect(resOne.components?.countedCount).toBe(7);
    expect(resOne.components?.dismountBonus).toBe(0);
    // All 4 CRs satisfied
    expect(resOne.components?.elementGroupTotal).toBe(2.0);
  });

  it('evaluates WAG UB CR1-CR4 (excluding casts/mounts/flights), 7+1 cap, and Senior vs Junior dismount bonus', () => {
    const ubSkills: Skill[] = [
      makeSkill('mount', { discipline: 'WAG', apparatus: 'UB', codeNumber: '1.301', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { isFlight: true, isGripChange: true, isNonFlightTurn360: true } }),
      makeSkill('cast', { discipline: 'WAG', apparatus: 'UB', codeNumber: '2.201', elementGroup: 2, nameEn: 'Cast handstand 1/2', difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { isGripChange: true } }),
      makeSkill('pak', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.404', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true, flightDirection: 'HB_TO_LB' } }),
      makeSkill('tkachev', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.405', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true, flightDirection: 'SAME_BAR' } }),
      makeSkill('grip', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.302', elementGroup: 4, nameEn: 'Clear hip reverse grip', difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { isGripChange: true } }),
      makeSkill('pirouette', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.403', elementGroup: 4, nameEn: 'Giant 1/1', difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isNonFlightTurn360: true } }),
      makeSkill('extra1', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.305', elementGroup: 4, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('extra2', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.306', elementGroup: 4, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('dmtD', { discipline: 'WAG', apparatus: 'UB', codeNumber: '6.401', elementGroup: 6, difficultyLetter: 'D', difficultyValue: 0.4, isDismount: true }),
    ];

    // Mount & cast alone must NOT satisfy CR3 or CR4
    const mountCastOnly = calculateDScore(makeRoutine('WAG', 'UB', ['mount', 'cast']), ubSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(mountCastOnly.components?.elementGroupTotal).toBe(0);

    // Full UB routine: 9 skills -> top 7 non-dismount + dismount = 8 counted, all 4 CRs = 2.0, Senior D dismount bonus = +0.2
    const fullRoutine = makeRoutine('WAG', 'UB', ['mount', 'cast', 'pak', 'tkachev', 'grip', 'pirouette', 'extra1', 'extra2', 'dmtD']);
    const senior = calculateDScore(fullRoutine, ubSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(senior.components?.countedCount).toBe(8);
    expect(senior.components?.elementGroupTotal).toBe(2.0);
    expect(senior.components?.dismountBonus).toBe(0.2);

    // Junior gets no dismount bonus; Senior with fall loses dismount bonus
    expect(calculateDScore(fullRoutine, ubSkills, { discipline: 'WAG', category: 'JUNIOR' }).components?.dismountBonus).toBe(0);
    expect(calculateDScore(fullRoutine, ubSkills, { discipline: 'WAG', category: 'SENIOR', hasFall: true }).components?.dismountBonus).toBe(0);

    // Without dismount, UB caps at 7 counted elements
    const noDmt = calculateDScore(makeRoutine('WAG', 'UB', ['mount', 'cast', 'pak', 'tkachev', 'grip', 'pirouette', 'extra1', 'extra2']), ubSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(noDmt.components?.countedCount).toBe(7);
    expect(noDmt.warnings).toContain('MISSING_DISMOUNT');
  });

  it('caps 5 unconnected MAG HB flights at 4 and handles empty routines and missing skill refs', () => {
    const flights = [1, 2, 3, 4, 5].map((n) =>
      makeSkill(`uf${n}`, { discipline: 'MAG', apparatus: 'HB', codeNumber: `II.${n}`, elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
    );
    const dmt = makeSkill('dmt', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.1', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, isDismount: true });
    const unconnected = calculateDScore(makeRoutine('MAG', 'HB', ['uf1', 'uf2', 'uf3', 'uf4', 'uf5', 'dmt']), [...flights, dmt], { discipline: 'MAG', category: 'SENIOR' });
    expect(unconnected.components?.countedCount).toBe(5); // 4 flights + 1 dismount
    expect(unconnected.breakdown.find((b) => b.skillId === 'uf5')?.counted).toBe(false);

    const connected = calculateDScore(makeRoutine('MAG', 'HB', ['uf1', 'uf2', 'uf3', 'uf4', 'uf5', 'dmt'], 'SENIOR', [0]), [...flights, dmt], { discipline: 'MAG', category: 'SENIOR' });
    expect(connected.components?.countedCount).toBe(6); // 5th flight unlocked when 2 flights are connected

    const emptyRes = calculateDScore(makeRoutine('MAG', 'HB', []), [], { discipline: 'MAG', category: 'SENIOR' });
    expect(emptyRes.total).toBeNull();

    const missingRefRes = calculateDScore(makeRoutine('MAG', 'HB', ['nonexistent-id']), [], { discipline: 'MAG', category: 'SENIOR' });
    expect(missingRefRes.warnings).toContain('MISSING_SKILL_REF');
  });

  it('enforces MAG PH special repetitions (3/3 travels, Russian dismount-first/end/pommel, handstands, spindles, flairs, Busnari)', () => {
    const phSkills: Skill[] = [
      makeSkill('ct1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { repetitionGroups: ['PH_CROSS_TRAVEL_33'] } }),
      makeSkill('ct2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'III.2', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_CROSS_TRAVEL_33'] } }),
      makeSkill('ct3', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'III.3', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_CROSS_TRAVEL_33'] } }),
      makeSkill('ruEnd1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.10', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_RUSSIAN_END', 'PH_RUSSIAN_TOTAL'] } }),
      makeSkill('ruDmt', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'IV.10', elementGroup: 4, difficultyLetter: 'C', difficultyValue: 0.3, isDismount: true, copMeta: { repetitionGroups: ['PH_RUSSIAN_END', 'PH_RUSSIAN_TOTAL'] } }),
      makeSkill('ruPom1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.11', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_RUSSIAN_POMMEL', 'PH_RUSSIAN_TOTAL'] } }),
      makeSkill('ruPom2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.12', elementGroup: 2, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { repetitionGroups: ['PH_RUSSIAN_POMMEL', 'PH_RUSSIAN_TOTAL'] } }),
    ];
    const res = calculateDScore(
      makeRoutine('MAG', 'PH', ['ct1', 'ct2', 'ct3', 'ruEnd1', 'ruPom1', 'ruPom2', 'ruDmt']),
      phSkills,
      { discipline: 'MAG', category: 'SENIOR' },
    );
    expect(res.warnings).toContain('PH_CROSS_TRAVEL_CAP');
    expect(res.warnings).toContain('PH_RUSSIAN_CAP');
    // Lowest cross travel (ct1) excluded
    expect(res.breakdown.find((b) => b.skillId === 'ct1')?.counted).toBe(false);
    // Russian dismount (ruDmt, C) takes priority over non-dismount end Russian (ruEnd1, E)
    expect(res.breakdown.find((b) => b.skillId === 'ruDmt')?.counted).toBe(true);
    expect(res.breakdown.find((b) => b.skillId === 'ruEnd1')?.counted).toBe(false);
    // Higher pommel Russian (ruPom1, D) kept over lower (ruPom2, B)
    expect(res.breakdown.find((b) => b.skillId === 'ruPom1')?.counted).toBe(true);
    expect(res.breakdown.find((b) => b.skillId === 'ruPom2')?.counted).toBe(false);

    const extraPh: Skill[] = [
      makeSkill('h1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'I.1', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { repetitionGroups: ['PH_HANDSTAND'] } }),
      makeSkill('h2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'I.2', elementGroup: 1, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_HANDSTAND'] } }),
      makeSkill('h3', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'I.3', elementGroup: 1, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_HANDSTAND'] } }),
      makeSkill('rt1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'III.10', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_TRAVEL_TONG_FEI'] } }),
      makeSkill('rt2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'III.11', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_TRAVEL_TONG_FEI'] } }),
      makeSkill('st1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'III.12', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_TRAVEL_NIN_REYES'] } }),
      makeSkill('st2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'III.13', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_TRAVEL_NIN_REYES'] } }),
      makeSkill('fs1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.20', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_FULL_SPINDLE'] } }),
      makeSkill('fs2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.21', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_FULL_SPINDLE'] } }),
      makeSkill('fs3', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.22', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_FULL_SPINDLE'] } }),
      makeSkill('bz1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.30', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_BEZUGO_SOHN'] } }),
      makeSkill('bz2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.31', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_BEZUGO_SOHN'] } }),
      makeSkill('bz3', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.32', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_BEZUGO_SOHN'] } }),
      makeSkill('fl1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.40', elementGroup: 2, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { repetitionGroups: ['PH_FLAIR'] } }),
      makeSkill('fl2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.41', elementGroup: 2, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { repetitionGroups: ['PH_FLAIR'] } }),
      makeSkill('fl3', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.42', elementGroup: 2, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { repetitionGroups: ['PH_FLAIR'] } }),
      makeSkill('fl4', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.43', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PH_FLAIR'] } }),
      makeSkill('fl5', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.44', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_FLAIR'] } }),
      makeSkill('bu1', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.50', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PH_BUSNARI'] } }),
      makeSkill('bu2', { discipline: 'MAG', apparatus: 'PH', codeNumber: 'II.51', elementGroup: 2, difficultyLetter: 'F', difficultyValue: 0.6, copMeta: { repetitionGroups: ['PH_BUSNARI'] } }),
    ];
    const res2 = calculateDScore(
      makeRoutine('MAG', 'PH', extraPh.map((s) => s.id)),
      extraPh,
      { discipline: 'MAG', category: 'SENIOR' },
    );
    expect(res2.warnings).toContain('PH_HANDSTAND_CAP');
    expect(res2.warnings).toContain('PH_RUSSIAN_TRAVEL_CAP');
    expect(res2.warnings).toContain('PH_SPINDLE_TRAVEL_CAP');
    expect(res2.warnings).toContain('PH_FULL_SPINDLE_CAP');
    expect(res2.warnings).toContain('PH_BEZUGO_SOHN_CAP');
    expect(res2.warnings).toContain('PH_FLAIR_CAP');
    expect(res2.warnings).toContain('PH_BUSNARI_CAP');
  });

  it('enforces MAG SR final strength position cap, 2-pass consecutive-3 reset, Yamawaki upgrade & missing swing-HSTD warning', () => {
    const srSkills: Skill[] = [
      makeSkill('fp1', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.10', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true, srFinalPosition: 'SWALLOW' } }),
      makeSkill('fp2', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.11', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isStrengthHold: true, srFinalPosition: 'SWALLOW' } }),
      makeSkill('yam', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.44', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3 }),
      makeSkill('swHstd', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.22', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { isSrSwingToHandstand: true } }),
      makeSkill('srA', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.20', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('srB', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.21', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('srC', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'III.20', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('srD', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'III.21', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isStrengthHold: true } }),
      makeSkill('srE', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'II.22', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isStrengthHold: true } }),
      makeSkill('lowReset', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.25', elementGroup: 1, difficultyLetter: 'B', difficultyValue: 0.2, nameEn: 'Swing backward' }),
      makeSkill('srDmt', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'IV.1', elementGroup: 4, difficultyLetter: 'E', difficultyValue: 0.5, isDismount: true }),
    ];

    // Final strength position cap keeps higher DV (fp2) and excludes fp1; Yamawaki connected to swHstd upgrades C (0.3) -> D (0.4)
    const upgRes = calculateDScore(
      makeRoutine('MAG', 'SR', ['fp1', 'fp2', 'yam', 'swHstd', 'srDmt'], 'SENIOR', [2]),
      srSkills,
      { discipline: 'MAG', category: 'SENIOR' },
    );
    expect(upgRes.warnings).toContain('SR_FINAL_STRENGTH_CAP');
    expect(upgRes.warnings).not.toContain('MAG_SR_MISSING_SWING_HSTD');
    expect(upgRes.breakdown.find((b) => b.skillId === 'fp1')?.counted).toBe(false);
    expect(upgRes.breakdown.find((b) => b.skillId === 'yam')?.difficultyValue).toBe(0.4);
    expect(upgRes.warnings).toContain('COP_SHORT_EXERCISE');

    // Missing swing to handstand emits MAG_SR_MISSING_SWING_HSTD
    const noSwRes = calculateDScore(
      makeRoutine('MAG', 'SR', ['srA', 'srB', 'srDmt']),
      srSkills,
      { discipline: 'MAG', category: 'SENIOR' },
    );
    expect(noSwRes.warnings).toContain('MAG_SR_MISSING_SWING_HSTD');

    // 2-pass consecutive-3: lowReset (B=0.2) won't make the counting 8, so it cannot reset srA+srB+srC+srD
    const resetSkills: Skill[] = [
      ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((id, i) =>
        makeSkill(id, { discipline: 'MAG', apparatus: 'SR', codeNumber: `II.${30 + i}`, elementGroup: i < 3 ? 2 : 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isStrengthHold: true } }),
      ),
      makeSkill('rLow', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.26', elementGroup: 1, difficultyLetter: 'B', difficultyValue: 0.2, nameEn: 'Swing to support' }),
      makeSkill('hi1', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.27', elementGroup: 1, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isSrSwingToHandstand: true } }),
      makeSkill('hi2', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.28', elementGroup: 1, difficultyLetter: 'D', difficultyValue: 0.4 }),
      makeSkill('hi3', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.29', elementGroup: 1, difficultyLetter: 'D', difficultyValue: 0.4 }),
      makeSkill('hi4', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'I.30', elementGroup: 1, difficultyLetter: 'D', difficultyValue: 0.4 }),
      makeSkill('dmtS', { discipline: 'MAG', apparatus: 'SR', codeNumber: 'IV.2', elementGroup: 4, difficultyLetter: 'E', difficultyValue: 0.5, isDismount: true }),
    ];
    const twoPassRes = calculateDScore(
      makeRoutine('MAG', 'SR', ['h1', 'h2', 'h3', 'rLow', 'h4', 'h5', 'h6', 'hi1', 'hi2', 'hi3', 'hi4', 'dmtS']),
      resetSkills,
      { discipline: 'MAG', category: 'SENIOR' },
    );
    expect(twoPassRes.warnings).toContain('SR_STRENGTH_CONSECUTIVE_CAP');
    expect(twoPassRes.breakdown.find((b) => b.skillId === 'rLow')?.counted).toBe(false);
    expect(twoPassRes.breakdown.find((b) => b.skillId === 'h4')?.counted).toBe(false);
  });

  it('enforces MAG FX balance warning, PB salto variation cap, and HB Adler/grip/flight/C+C 5th-flight rules', () => {
    const fxSkills: Skill[] = [
      makeSkill('b1', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'I.61', elementGroup: 1, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'NON_ACRO', isFxBalanceScale: true } }),
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
        makeSkill(`fxa${n}`, { discipline: 'MAG', apparatus: 'FX', codeNumber: `II.${n}`, elementGroup: n <= 4 ? 2 : 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: n <= 4 ? 'FWD' : 'BWD' } }),
      ),
    ];
    // Balance scale outside counting 8 still satisfies mandatory requirement
    const fxWithBal = calculateDScore(makeRoutine('MAG', 'FX', ['b1', 'fxa1', 'fxa2', 'fxa3', 'fxa4', 'fxa5', 'fxa6', 'fxa7', 'fxa8']), fxSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(fxWithBal.warnings).not.toContain('MAG_FX_MISSING_BALANCE');
    const fxNoBal = calculateDScore(makeRoutine('MAG', 'FX', ['fxa1', 'fxa2', 'fxa3', 'fxa4']), fxSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(fxNoBal.warnings).toContain('MAG_FX_MISSING_BALANCE');
    expect(fxNoBal.warnings).toContain('COP_SHORT_EXERCISE');

    const pbSkills: Skill[] = [
      makeSkill('ps1', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.50', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['PB_SALTO_TUCK'] } }),
      makeSkill('ps2', { discipline: 'MAG', apparatus: 'PB', codeNumber: 'III.51', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['PB_SALTO_TUCK'] } }),
    ];
    const pbRes = calculateDScore(makeRoutine('MAG', 'PB', ['ps1', 'ps2']), pbSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(pbRes.warnings).toContain('PB_SALTO_VARIATION_CAP');
    expect(pbRes.breakdown.find((b) => b.skillId === 'ps1')?.counted).toBe(false);

    const hbRepSkills: Skill[] = [
      makeSkill('ad1', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'I.40', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { repetitionGroups: ['HB_ADLER'] } }),
      makeSkill('ad2', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'I.41', elementGroup: 1, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['HB_ADLER'] } }),
      makeSkill('ad3', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'I.42', elementGroup: 1, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['HB_ADLER'] } }),
      makeSkill('gr1', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'III.10', elementGroup: 3, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { repetitionGroups: ['HB_GRIP_ELGRIP'] } }),
      makeSkill('gr2', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'III.11', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['HB_GRIP_ELGRIP'] } }),
      makeSkill('fl1', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.10', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['HB_FLIGHT_TKATCHEV'] } }),
      makeSkill('fl2', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.11', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { repetitionGroups: ['HB_FLIGHT_TKATCHEV'] } }),
      makeSkill('fl3', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.12', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { repetitionGroups: ['HB_FLIGHT_TKATCHEV'] } }),
    ];
    const hbRepRes = calculateDScore(makeRoutine('MAG', 'HB', hbRepSkills.map((s) => s.id)), hbRepSkills, { discipline: 'MAG', category: 'SENIOR' });
    expect(hbRepRes.warnings).toContain('HB_ADLER_CAP');
    expect(hbRepRes.warnings).toContain('HB_GRIP_VARIATION_CAP');
    expect(hbRepRes.warnings).toContain('HB_FLIGHT_FAMILY_CAP');

    // HB 5th flight requires min C+C (B+B does NOT unlock 5th flight)
    const hbBB: Skill[] = [
      makeSkill('fb1', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { isFlight: true } }),
      makeSkill('fb2', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.2', elementGroup: 2, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { isFlight: true } }),
      makeSkill('fd3', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.3', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('fd4', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.4', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('fd5', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.5', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('hdmt', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.1', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, isDismount: true }),
    ];
    const bbRes = calculateDScore(makeRoutine('MAG', 'HB', ['fb1', 'fb2', 'fd3', 'fd4', 'fd5', 'hdmt'], 'SENIOR', [0]), hbBB, { discipline: 'MAG', category: 'SENIOR' });
    expect(bbRes.components?.countedCount).toBe(5); // 4 flights + 1 dismount (B+B does NOT unlock 5th)
  });

  it('enforces WAG UB 3-root-skill, Tkatchev-row, and Jaeger chronological caps (losing DV & CR)', () => {
    const ubSkills: Skill[] = [
      makeSkill('r1', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.301', elementGroup: 4, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { ubRootSkill: 'STALDER' } }),
      makeSkill('r2', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.401', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { ubRootSkill: 'STALDER' } }),
      makeSkill('r3', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.402', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { ubRootSkill: 'STALDER' } }),
      makeSkill('r4', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.501', elementGroup: 4, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { ubRootSkill: 'STALDER', isNonFlightTurn360: true } }),
      makeSkill('tk1', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.401', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true, flightDirection: 'SAME_BAR', repetitionGroups: ['UB_TKATCHEV_4'] } }),
      makeSkill('tk2', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.501', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isFlight: true, flightDirection: 'SAME_BAR', repetitionGroups: ['UB_TKATCHEV_4'] } }),
      makeSkill('jg1', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.402', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true, repetitionGroups: ['UB_JAEGER'] } }),
      makeSkill('jg2', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.502', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isFlight: true, repetitionGroups: ['UB_JAEGER'] } }),
    ];
    const res = calculateDScore(makeRoutine('WAG', 'UB', ubSkills.map((s) => s.id)), ubSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(res.warnings).toContain('UB_ROOT_SKILL_CAP');
    expect(res.warnings).toContain('UB_TKATCHEV_ROW_CAP');
    expect(res.warnings).toContain('UB_JAEGER_CAP');
    // Chronological: r4 (4th Stalder) excluded even though highest DV, so CR4 is NOT satisfied
    expect(res.breakdown.find((b) => b.skillId === 'r4')?.counted).toBe(false);
    expect(res.components?.elementGroups.find((g) => g.group === 4)?.satisfied).toBe(false);
    expect(res.breakdown.find((b) => b.skillId === 'tk2')?.counted).toBe(false);
    expect(res.breakdown.find((b) => b.skillId === 'jg2')?.counted).toBe(false);
  });

  it('enforces WAG BB/FX Wolf turn cap, BB on-beam CR exclusion of Group 1 mounts, and FX 4-line/aerial/duplicate-last-line rules', () => {
    const bbSkills: Skill[] = [
      makeSkill('m1', { discipline: 'WAG', apparatus: 'BB', codeNumber: '1.301', elementGroup: 1, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', isFlight: true, isSalto: true, direction: 'FWD' } }),
      makeSkill('ac1', { discipline: 'WAG', apparatus: 'BB', codeNumber: '5.301', elementGroup: 5, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', isFlight: true, direction: 'BWD' } }),
      makeSkill('wt1', { discipline: 'WAG', apparatus: 'BB', codeNumber: '3.405', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'DANCE', isTurn360: true, repetitionGroups: ['WAG_WOLF_TURN'] } }),
      makeSkill('wt2', { discipline: 'WAG', apparatus: 'BB', codeNumber: '3.505', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { category: 'DANCE', isTurn360: true, repetitionGroups: ['WAG_WOLF_TURN'] } }),
    ];
    const bbRes = calculateDScore(makeRoutine('WAG', 'BB', ['m1', 'ac1', 'wt1', 'wt2'], 'SENIOR', [0]), bbSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(bbRes.warnings).toContain('WAG_WOLF_TURN_CAP');
    expect(bbRes.breakdown.find((b) => b.skillId === 'wt2')?.counted).toBe(false);
    // Group 1 mount m1 cannot satisfy CR3 or CR4
    expect(bbRes.components?.elementGroups.find((g) => g.group === 3)?.satisfied).toBe(false);
    expect(bbRes.components?.elementGroups.find((g) => g.group === 4)?.satisfied).toBe(false);

    const fxSkills: Skill[] = [
      makeSkill('l1', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.201', elementGroup: 5, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('l2', { discipline: 'WAG', apparatus: 'FX', codeNumber: '4.301', elementGroup: 4, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', isSalto: true, isAerial: true, direction: 'FWD' } }),
      makeSkill('l3', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.301', elementGroup: 5, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('l4', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.401', elementGroup: 5, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('l5', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.501', elementGroup: 5, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('wf1', { discipline: 'WAG', apparatus: 'FX', codeNumber: '2.401', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'DANCE', isTurn360: true, repetitionGroups: ['WAG_WOLF_TURN'] } }),
      makeSkill('wf2', { discipline: 'WAG', apparatus: 'FX', codeNumber: '2.501', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { category: 'DANCE', isTurn360: true, repetitionGroups: ['WAG_WOLF_TURN'] } }),
    ];
    // 5 acro lines -> 5th line excluded; l2 is an aerial so CR4 not satisfied; wf2 excluded by WAG_WOLF_TURN_CAP
    const fx5Res = calculateDScore(makeRoutine('WAG', 'FX', ['l1', 'l2', 'l3', 'l4', 'l5', 'wf1', 'wf2']), fxSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(fx5Res.warnings).toContain('FX_MAX_ACRO_LINES');
    expect(fx5Res.warnings).toContain('WAG_WOLF_TURN_CAP');
    expect(fx5Res.breakdown.find((b) => b.skillId === 'l5')?.counted).toBe(false);
    expect(fx5Res.components?.elementGroups.find((g) => g.group === 4)?.satisfied).toBe(false);

    // Duplicate last line -> MISSING_DISMOUNT, no DMT bonus, capped at 7 elements
    const fxDupRes = calculateDScore(
      makeRoutine('WAG', 'FX', ['l1', 'l3', 'l4', 'l4', 'wf1']),
      fxSkills,
      { discipline: 'WAG', category: 'SENIOR' },
    );
    expect(fxDupRes.warnings).toContain('DUPLICATE_ELEMENT');
    expect(fxDupRes.warnings).toContain('MISSING_DISMOUNT');
    expect(fxDupRes.components?.dismountBonus).toBe(0);
  });

  it('emits JUNIOR_PROHIBITED_ELEMENT warn-only without excluding DV and validates identical vaults', () => {
    const prohSkill = makeSkill('jp1', {
      discipline: 'WAG',
      apparatus: 'FX',
      codeNumber: '5.509',
      elementGroup: 5,
      difficultyLetter: 'E',
      difficultyValue: 0.5,
      copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD', juniorProhibited: true },
    });
    const jrRes = calculateDScore(makeRoutine('WAG', 'FX', ['jp1'], 'JUNIOR'), [prohSkill], { discipline: 'WAG', category: 'JUNIOR' });
    expect(jrRes.warnings).toContain('JUNIOR_PROHIBITED_ELEMENT');
    expect(jrRes.components?.difficultyValueTotal).toBe(0.5); // DV still counted

    const srRes = calculateDScore(makeRoutine('WAG', 'FX', ['jp1'], 'SENIOR'), [prohSkill], { discipline: 'WAG', category: 'SENIOR' });
    expect(srRes.warnings).not.toContain('JUNIOR_PROHIBITED_ELEMENT');

    expect(validateTwoVaults(1, 1, 'WAG', 'JUNIOR', '4.30', '4.30')).toEqual(['VT_IDENTICAL_VAULT_WARNING']);
    expect(validateTwoVaults(1, 1, 'MAG', 'SENIOR', '1.20', '1.20')).toEqual(['VT_IDENTICAL_VAULT_WARNING']);
    expect(validateTwoVaults(1, 1, 'WAG', 'JUNIOR', '4.30', '4.40')).toEqual([]);
    expect(validateTwoVaults(1, 1, 'WAG', 'SENIOR', '4.30', '4.40')).toEqual(['VT_SAME_GROUP_WARNING']);
  });
});
