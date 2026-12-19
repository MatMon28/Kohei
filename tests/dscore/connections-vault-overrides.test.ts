import { describe, expect, it } from 'vitest';
import { calculateDScore, computeMeetRoutineDScore, effectiveDScore, validateTwoVaults } from '../../src/engine/dscore';
import type { Apparatus, DifficultyLetter, Discipline, Routine, Skill } from '../../src/types';

function makeSkill(
  id: string,
  opts: Partial<Skill> & { apparatus: Apparatus; discipline: Discipline; difficultyValue: number; difficultyLetter?: DifficultyLetter },
): Skill {
  return {
    id,
    source: 'COP_2025_2028',
    nameEn: id,
    hasLanding: true,
    shorthandSvgPath: null,
    tags: [],
    createdAt: '',
    ...opts,
  };
}

describe('D-Score Engine: Connections (CV/SB), Vault, Overrides & Migration', () => {
  it('calculates WAG BB Direct Acro CV, 3-element Series Bonus, chronological repetition & manualConnectionOverride', () => {
    const skills: Skill[] = [
      makeSkill('bhs', { discipline: 'WAG', apparatus: 'BB', codeNumber: '5.201', elementGroup: 5, nameEn: 'Flic-flac', difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'ACRO', isFlight: true, direction: 'BWD' } }),
      makeSkill('loso', { discipline: 'WAG', apparatus: 'BB', codeNumber: '5.301', elementGroup: 5, nameEn: 'Salto bwd', difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', isFlight: true, isSalto: true, direction: 'BWD' } }),
      makeSkill('layout', { discipline: 'WAG', apparatus: 'BB', codeNumber: '5.401', elementGroup: 5, nameEn: 'Salto bwd stretched', difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', isFlight: true, isSalto: true, direction: 'BWD' } }),
    ];

    const routine: Routine = {
      id: 'bb1',
      name: 'BB Series',
      discipline: 'WAG',
      category: 'SENIOR',
      apparatus: 'BB',
      isVault: false,
      slots: [
        { slotId: 's1', skillId: 'bhs', order: 0, connectedToNext: true },
        { slotId: 's2', skillId: 'loso', order: 1, connectedToNext: true },
        { slotId: 's3', skillId: 'layout', order: 2 },
      ],
      notes: '',
      isArchived: false,
      updatedAt: '',
    };

    const res = calculateDScore(routine, skills, { discipline: 'WAG', category: 'SENIOR' });
    // B+C = 0, C+D = +0.20, 3-element SB = +0.10 -> CV 0.20 + SB 0.10 = 0.30
    expect(res.components?.connectionTotal).toBe(0.2);
    expect(res.components?.seriesBonusTotal).toBe(0.1);
    expect(res.components?.elementGroups.find((g) => g.group === 3)?.satisfied).toBe(true);

    // Unlinking breaks CV & SB
    const unlinked: Routine = {
      ...routine,
      slots: routine.slots.map((s, i) => (i === 1 ? { ...s, connectedToNext: false } : s)),
    };
    const resUnlinked = calculateDScore(unlinked, skills, { discipline: 'WAG', category: 'SENIOR' });
    expect(resUnlinked.components?.connectionTotal).toBe(0);
    expect(resUnlinked.components?.seriesBonusTotal).toBe(0);

    // Manual CV override takes precedence over auto CV
    const manualCv: Routine = {
      ...routine,
      slots: [
        { slotId: 's1', skillId: 'bhs', order: 0, connectedToNext: true, manualConnectionOverride: { enabled: true, value: 0.3 } },
        { slotId: 's2', skillId: 'loso', order: 1, connectedToNext: true },
        { slotId: 's3', skillId: 'layout', order: 2 },
      ],
    };
    const resManual = calculateDScore(manualCv, skills, { discipline: 'WAG', category: 'SENIOR' });
    expect(resManual.components?.connectionTotal).toBe(0.5); // 0.30 manual + 0.20 auto
  });

  it('calculates WAG FX Indirect Acro CV, 3-salto SB, Mixed CV (D salto + B dance), chronological repetition, and excludes MAG counter-saltos', () => {
    const wagFxSkills: Skill[] = [
      makeSkill('ro', { discipline: 'WAG', apparatus: 'FX', codeNumber: '3.101', elementGroup: 3, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'ACRO', isFlight: true } }),
      makeSkill('aSalto1', { discipline: 'WAG', apparatus: 'FX', codeNumber: '4.101', elementGroup: 4, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'ACRO', isSalto: true, direction: 'FWD' } }),
      makeSkill('aSalto2', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.101', elementGroup: 5, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('cSalto', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.301', elementGroup: 5, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('dSalto', { discipline: 'WAG', apparatus: 'FX', codeNumber: '4.401', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', isSalto: true, direction: 'FWD' } }),
      makeSkill('eSalto', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.501', elementGroup: 5, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('bDance', { discipline: 'WAG', apparatus: 'FX', codeNumber: '1.201', elementGroup: 1, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'DANCE', isSplit180: true } }),
    ];

    // 1. Indirect C + D (+0.20); repeated dSalto -> bDance in next chain is blocked by 7.4.2a
    const indirectRoutine: Routine = {
      id: 'wfx', name: 'WAG FX', discipline: 'WAG', category: 'SENIOR', apparatus: 'FX', isVault: false,
      slots: [
        { slotId: 's1', skillId: 'cSalto', order: 0, connectedToNext: true },
        { slotId: 's2', skillId: 'ro', order: 1, connectedToNext: true },
        { slotId: 's3', skillId: 'dSalto', order: 2 },
        { slotId: 's4', skillId: 'dSalto', order: 3, connectedToNext: true },
        { slotId: 's5', skillId: 'bDance', order: 4 },
      ],
      notes: '', isArchived: false, updatedAt: '',
    };
    expect(calculateDScore(indirectRoutine, wagFxSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0.2);

    // 2. Mixed CV: unrepeated D salto + B dance = +0.10; reverse order (B dance + D salto) = 0
    const mixedForward: Routine = {
      ...indirectRoutine,
      slots: [
        { slotId: 'm1', skillId: 'dSalto', order: 0, connectedToNext: true },
        { slotId: 'm2', skillId: 'bDance', order: 1 },
      ],
    };
    expect(calculateDScore(mixedForward, wagFxSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0.1);
    const mixedReverse: Routine = {
      ...indirectRoutine,
      slots: [
        { slotId: 'm1', skillId: 'bDance', order: 0, connectedToNext: true },
        { slotId: 'm2', skillId: 'dSalto', order: 1 },
      ],
    };
    expect(calculateDScore(mixedReverse, wagFxSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0);

    // 3. 3-salto indirect series with zero pairwise CV: max D -> +0.10 SB, max E -> +0.20 SB
    const sbD: Routine = {
      ...indirectRoutine,
      slots: [
        { slotId: 'sb1', skillId: 'aSalto1', order: 0, connectedToNext: true },
        { slotId: 'sb2', skillId: 'ro', order: 1, connectedToNext: true },
        { slotId: 'sb3', skillId: 'aSalto2', order: 2, connectedToNext: true },
        { slotId: 'sb4', skillId: 'ro', order: 3, connectedToNext: true },
        { slotId: 'sb5', skillId: 'dSalto', order: 4 },
      ],
    };
    expect(calculateDScore(sbD, wagFxSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.seriesBonusTotal).toBe(0.1);

    const sbE: Routine = {
      ...sbD,
      slots: sbD.slots.map((s) => (s.slotId === 'sb5' ? { ...s, skillId: 'eSalto' } : s)),
    };
    expect(calculateDScore(sbE, wagFxSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.seriesBonusTotal).toBe(0.2);

    // 4. MAG FX: D fwd + D bwd = counter-salto -> 0 CV (Art. 10.2.2.5)
    const magFxSkills: Skill[] = [
      makeSkill('f1', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: 'FWD' } }),
      makeSkill('f2', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: 'BWD', isMultipleSalto: true } }),
    ];
    const magCounter: Routine = {
      id: 'mfx', name: 'Counter', discipline: 'MAG', category: 'SENIOR', apparatus: 'FX', isVault: false,
      slots: [
        { slotId: 's1', skillId: 'f1', order: 0, connectedToNext: true },
        { slotId: 's2', skillId: 'f2', order: 1 },
      ],
      notes: '', isArchived: false, updatedAt: '',
    };
    expect(calculateDScore(magCounter, magFxSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0);
  });

  it('calculates WAG UB and MAG HB connection matrices and zeroes auto CV on hasFall while keeping manual overrides', () => {
    // WAG UB: E+E w/ flight (+0.2), D+F flight+flight (+0.2), mount EG1 excluded from flight CV
    const ubSkills: Skill[] = [
      makeSkill('mE', { discipline: 'WAG', apparatus: 'UB', codeNumber: '1.501', elementGroup: 1, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isFlight: true } }),
      makeSkill('nonFlE', { discipline: 'WAG', apparatus: 'UB', codeNumber: '4.501', elementGroup: 4, difficultyLetter: 'E', difficultyValue: 0.5 }),
      makeSkill('flD', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.405', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true, flightDirection: 'SAME_BAR' } }),
      makeSkill('flF', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.601', elementGroup: 3, difficultyLetter: 'F', difficultyValue: 0.6, copMeta: { isFlight: true, flightDirection: 'HB_TO_LB' } }),
      makeSkill('flE', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.501', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isFlight: true, flightDirection: 'SAME_BAR' } }),
    ];
    // Mount (EG1) + nonFlight E -> mount does not count as flight, so 0 CV for flight-requiring E+E (falls through to D/E rule only if both >=0.5 -> +0.1!)
    const ubMountRoutine: Routine = {
      id: 'ub-m', name: 'UB Mount', discipline: 'WAG', category: 'SENIOR', apparatus: 'UB', isVault: false,
      slots: [
        { slotId: 'u1', skillId: 'mE', order: 0, connectedToNext: true },
        { slotId: 'u2', skillId: 'nonFlE', order: 1 },
      ],
      notes: '', isArchived: false, updatedAt: '',
    };
    expect(calculateDScore(ubMountRoutine, ubSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0.1);

    // D+F flight+flight (+0.2) + F->E flight (+0.2) = 0.4; with hasFall, auto CV drops to 0 while manual override remains
    const ubFlights: Routine = {
      ...ubMountRoutine,
      slots: [
        { slotId: 'u1', skillId: 'flD', order: 0, connectedToNext: true },
        { slotId: 'u2', skillId: 'flF', order: 1, connectedToNext: true, manualConnectionOverride: { enabled: true, value: 0.1 } },
        { slotId: 'u3', skillId: 'flE', order: 2 },
      ],
    };
    const ubNoFall = calculateDScore(ubFlights, ubSkills, { discipline: 'WAG', category: 'SENIOR' });
    expect(ubNoFall.components?.connectionTotal).toBe(0.3); // 0.2 auto (u1->u2) + 0.1 manual (u2->u3)
    const ubFall = calculateDScore(ubFlights, ubSkills, { discipline: 'WAG', category: 'SENIOR', hasFall: true });
    expect(ubFall.components?.connectionTotal).toBe(0.1); // auto zeroed, manual preserved

    // MAG HB: Flight(D) + Flight(E) = +0.2; NonFlight(D) + Flight(D) = +0.1
    const hbSkills: Skill[] = [
      makeSkill('hbFlD', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('hbFlE', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.2', elementGroup: 2, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isFlight: true } }),
      makeSkill('hbNonD', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4 }),
      makeSkill('hbFlD2', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.3', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
    ];
    const hbRoutine: Routine = {
      id: 'hb-cv', name: 'HB CV', discipline: 'MAG', category: 'SENIOR', apparatus: 'HB', isVault: false,
      slots: [
        { slotId: 'h1', skillId: 'hbFlD', order: 0, connectedToNext: true },
        { slotId: 'h2', skillId: 'hbFlE', order: 1 },
        { slotId: 'h3', skillId: 'hbNonD', order: 2, connectedToNext: true },
        { slotId: 'h4', skillId: 'hbFlD2', order: 3 },
      ],
      notes: '', isArchived: false, updatedAt: '',
    };
    expect(calculateDScore(hbRoutine, hbSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0.3);
  });

  it('evaluates Competition skillOverrides (NOT_EXECUTED breaks CV chain; DOWNGRADED reduces DV by 0.10)', () => {
    const skills: Skill[] = [
      makeSkill('b1', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: 'BWD' } }),
      makeSkill('b2', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'III.2', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: 'BWD', isMultipleSalto: true } }),
    ];
    const routine: Routine = {
      id: 'fx1',
      name: 'FX Pass',
      discipline: 'MAG',
      category: 'SENIOR',
      apparatus: 'FX',
      isVault: false,
      slots: [
        { slotId: 's1', skillId: 'b1', order: 0, connectedToNext: true },
        { slotId: 's2', skillId: 'b2', order: 1 },
      ],
      notes: '',
      isArchived: false,
      updatedAt: '',
    };

    const baseline = calculateDScore(routine, skills, { discipline: 'MAG', category: 'SENIOR' });
    // DV: 0.8 + EG(III=0.5)=0.5 + CV(D+D=0.2) = 1.5
    expect(baseline.total).toBe(1.5);

    const downgraded = calculateDScore(routine, skills, {
      discipline: 'MAG',
      category: 'SENIOR',
      overrides: [{ slotId: 's1', skillId: 'b1', status: 'DOWNGRADED' }],
    });
    // b1 becomes C (0.3): DV=0.7, EG(III=0.5)=0.5, CV(D+C=0.1) = 1.3
    expect(downgraded.total).toBe(1.3);

    const notExec = calculateDScore(routine, skills, {
      discipline: 'MAG',
      category: 'SENIOR',
      overrides: [{ slotId: 's1', skillId: 'b1', status: 'NOT_EXECUTED' }],
    });
    // b1 excluded & CV broken: DV=0.4, EG(III=0.5)=0.5, CV=0 -> 0.9
    expect(notExec.total).toBe(0.9);
  });

  it('handles VT single-vault D-Value, MAG VT stick bonus, Junior 2-vault same-group allowance, and useManualDScore', () => {
    const vtSkill = makeSkill('cop-wag-VT-4.30', {
      discipline: 'WAG', apparatus: 'VT', codeNumber: '4.30', elementGroup: 4, difficultyValue: 6.4, copMeta: { vaultGroup: 4, isSalto: true },
    });
    const vtRoutine: Routine = {
      id: 'vt1', name: 'Biles II', discipline: 'WAG', category: 'SENIOR', apparatus: 'VT', isVault: true,
      vaultGroup: 4, slots: [{ slotId: 'vts1', skillId: vtSkill.id, order: 0 }], notes: '', isArchived: false, updatedAt: '',
    };

    const vtRes = calculateDScore(vtRoutine, [vtSkill], { discipline: 'WAG', category: 'SENIOR' });
    expect(vtRes.total).toBe(6.4);
    expect(vtRes.components?.maxCounted).toBe(1);

    // MAG VT salto stick bonus (+0.10)
    const magVtRes = calculateDScore(vtRoutine, [vtSkill], { discipline: 'MAG', category: 'SENIOR', stuckLanding: true });
    expect(magVtRes.components?.dismountBonus).toBe(0.1);
    expect(magVtRes.total).toBe(6.5);

    expect(validateTwoVaults(4, 4, 'WAG', 'SENIOR')).toEqual(['VT_SAME_GROUP_WARNING']);
    expect(validateTwoVaults(4, 4, 'WAG', 'JUNIOR')).toEqual([]);
    expect(validateTwoVaults(4, 1, 'WAG', 'SENIOR')).toEqual([]);

    const manualRoutine: Routine = {
      id: 'm1', name: 'FGI Silver', discipline: 'WAG', category: 'JUNIOR', apparatus: 'UB', isVault: false,
      manualDScore: 3.2, useManualDScore: true, slots: [], notes: '', isArchived: false, updatedAt: '',
    };
    expect(effectiveDScore(manualRoutine, [], { discipline: 'WAG', category: 'JUNIOR' })).toBe(3.2);
  });

  it('adjusts manual D-score by engine delta when meet skill overrides apply and floors at 0', () => {
    const s1 = makeSkill('s1', { discipline: 'MAG', apparatus: 'FX', difficultyLetter: 'D', difficultyValue: 0.4, elementGroup: 1 });
    const s2 = makeSkill('s2', { discipline: 'MAG', apparatus: 'FX', difficultyLetter: 'C', difficultyValue: 0.3, elementGroup: 2 });
    const routine: Routine = {
      id: 'r-manual',
      name: 'National Manual',
      discipline: 'MAG',
      category: 'SENIOR',
      apparatus: 'FX',
      isVault: false,
      manualDScore: 4.5,
      useManualDScore: true,
      slots: [
        { slotId: 'slot1', skillId: 's1', order: 0 },
        { slotId: 'slot2', skillId: 's2', order: 1 },
      ],
      notes: '',
      isArchived: false,
      updatedAt: '',
    };

    // Baseline: returns manualDScore unchanged
    expect(computeMeetRoutineDScore(routine, [s1, s2], [], 0)).toBe(4.5);

    // NOT_RECOGNIZED on s1 (-0.4 DV and -0.5 EG1 = -0.9 delta) -> 4.5 - 0.9 = 3.6
    const noCredit = computeMeetRoutineDScore(
      routine,
      [s1, s2],
      [{ slotId: 'slot1', skillId: 's1', status: 'NOT_RECOGNIZED' }],
      0,
    );
    expect(noCredit).toBe(3.6);

    // Explicit downgradedTo letter ('D' -> 'B' = -0.2 delta) -> 4.3
    const downgradedToB = computeMeetRoutineDScore(
      routine,
      [s1, s2],
      [{ slotId: 'slot1', skillId: 's1', status: 'DOWNGRADED', downgradedTo: 'B' }],
      0,
    );
    expect(downgradedToB).toBe(4.3);

    // Floors at 0 when delta exceeds manualDScore
    const lowManual: Routine = { ...routine, manualDScore: 0.5 };
    expect(
      computeMeetRoutineDScore(lowManual, [s1, s2], [{ slotId: 'slot1', skillId: 's1', status: 'NOT_RECOGNIZED' }], 0),
    ).toBe(0);
  });
});
