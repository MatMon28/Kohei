import { describe, expect, it } from 'vitest';
import { calculateDScore, computeMeetRoutineDScore, effectiveDScore, validateTwoVaults } from '../../src/engine/dscore';
import { evaluateConnections } from '../../src/engine/dscore/connections';
import type { ResolvedSlot } from '../../src/engine/dscore/selection';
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

  it('allows MAG FX odd-half-twist BWD->FWD links while keeping pure counter-saltos at 0 CV', () => {
    const skills: Skill[] = [
      makeSkill('b52', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'IV.10', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: 'BWD', hasOddHalfTwist: true } }),
      makeSkill('bLayout', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'III.2', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', direction: 'BWD' } }),
      makeSkill('fLayout', { discipline: 'MAG', apparatus: 'FX', codeNumber: 'II.14', elementGroup: 2, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'ACRO', direction: 'FWD' } }),
    ];
    const oddHalfRoutine: Routine = {
      id: 'mfx-half', name: 'Odd Half', discipline: 'MAG', category: 'SENIOR', apparatus: 'FX', isVault: false,
      slots: [
        { slotId: 's1', skillId: 'b52', order: 0, connectedToNext: true },
        { slotId: 's2', skillId: 'fLayout', order: 1 },
      ],
      notes: '', isArchived: false, updatedAt: '',
    };
    expect(calculateDScore(oddHalfRoutine, skills, { discipline: 'MAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0.1);

    const counterRoutine: Routine = {
      ...oddHalfRoutine,
      slots: [
        { slotId: 's1', skillId: 'bLayout', order: 0, connectedToNext: true },
        { slotId: 's2', skillId: 'fLayout', order: 1 },
      ],
    };
    expect(calculateDScore(counterRoutine, skills, { discipline: 'MAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0);
  });

  it('excludes MAG HB EG IV dismounts from non-flight + flight CV while allowing EG III', () => {
    const hbSkills: Skill[] = [
      makeSkill('hbFlD', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'II.1', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true } }),
      makeSkill('hbDmtD', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'IV.1', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, isDismount: true }),
      makeSkill('hbEg3D', { discipline: 'MAG', apparatus: 'HB', codeNumber: 'III.1', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4 }),
    ];
    const dismountConn: Routine = {
      id: 'hb-dmt', name: 'HB DMT', discipline: 'MAG', category: 'SENIOR', apparatus: 'HB', isVault: false,
      slots: [
        { slotId: 's1', skillId: 'hbFlD', order: 0, connectedToNext: true },
        { slotId: 's2', skillId: 'hbDmtD', order: 1 },
      ],
      notes: '', isArchived: false, updatedAt: '',
    };
    expect(calculateDScore(dismountConn, hbSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0);

    const eg3Conn: Routine = {
      ...dismountConn,
      slots: [
        { slotId: 's1', skillId: 'hbEg3D', order: 0, connectedToNext: true },
        { slotId: 's2', skillId: 'hbFlD', order: 1 },
      ],
    };
    expect(calculateDScore(eg3Conn, hbSkills, { discipline: 'MAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0.1);
  });

  it('excludes WAG UB elements capped by UB_ROOT_SKILL_CAP from CV and chain bridging', () => {
    const flD = makeSkill('ubFlD', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.405', elementGroup: 3, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { isFlight: true, flightDirection: 'SAME_BAR' } });
    const flE = makeSkill('ubFlE', { discipline: 'WAG', apparatus: 'UB', codeNumber: '3.501', elementGroup: 3, difficultyLetter: 'E', difficultyValue: 0.5, copMeta: { isFlight: true, flightDirection: 'SAME_BAR' } });
    const resolved: ResolvedSlot[] = [
      { index: 0, overrideStatus: 'CREDITED', slot: { slotId: 'u1', skillId: flD.id, order: 0, connectedToNext: true }, skill: flD, effectiveDV: 0.4, counted: true, isSelectedDismount: false },
      { index: 1, overrideStatus: 'CREDITED', slot: { slotId: 'u2', skillId: flE.id, order: 1, connectedToNext: true }, skill: flE, effectiveDV: 0.5, counted: false, isSelectedDismount: false, excludedReason: 'UB_ROOT_SKILL_CAP' },
      { index: 2, overrideStatus: 'CREDITED', slot: { slotId: 'u3', skillId: flD.id, order: 2 }, skill: flD, effectiveDV: 0.4, counted: true, isSelectedDismount: false },
    ];
    expect(evaluateConnections('WAG', 'UB', resolved).connectionTotal).toBe(0);
  });

  it('enforces WAG BB B(BWD)+D direction, excludes prone turn 3.108, and requires consecutive elements for SB', () => {
    const bbSkills: Skill[] = [
      makeSkill('bFwd', { discipline: 'WAG', apparatus: 'BB', codeNumber: '4.201', elementGroup: 4, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'ACRO', isFlight: true, direction: 'FWD' } }),
      makeSkill('bBwd', { discipline: 'WAG', apparatus: 'BB', codeNumber: '5.201', elementGroup: 5, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'ACRO', isFlight: true, direction: 'BWD' } }),
      makeSkill('dBwd', { discipline: 'WAG', apparatus: 'BB', codeNumber: '5.401', elementGroup: 5, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', isFlight: true, isSalto: true, direction: 'BWD' } }),
      makeSkill('aTurnProne', { discipline: 'WAG', apparatus: 'BB', codeNumber: '3.108', elementGroup: 3, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'DANCE', isOneLegTurn: false } }),
      makeSkill('cTurn', { discipline: 'WAG', apparatus: 'BB', codeNumber: '3.301', elementGroup: 3, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'DANCE' } }),
      makeSkill('aJump', { discipline: 'WAG', apparatus: 'BB', codeNumber: '2.101', elementGroup: 2, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'DANCE' } }),
      makeSkill('bDance', { discipline: 'WAG', apparatus: 'BB', codeNumber: '2.201', elementGroup: 2, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'DANCE' } }),
      makeSkill('bDance2', { discipline: 'WAG', apparatus: 'BB', codeNumber: '2.202', elementGroup: 2, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'DANCE' } }),
      makeSkill('cDance', { discipline: 'WAG', apparatus: 'BB', codeNumber: '2.301', elementGroup: 2, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'DANCE' } }),
    ];
    const base: Routine = {
      id: 'bb-rules', name: 'BB Rules', discipline: 'WAG', category: 'SENIOR', apparatus: 'BB', isVault: false,
      slots: [], notes: '', isArchived: false, updatedAt: '',
    };

    // B (FWD) + D (BWD) = 0 CV; B (BWD) + D = +0.10
    expect(calculateDScore({ ...base, slots: [
      { slotId: 's1', skillId: 'bFwd', order: 0, connectedToNext: true },
      { slotId: 's2', skillId: 'dBwd', order: 1 },
    ] }, bbSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0);
    expect(calculateDScore({ ...base, slots: [
      { slotId: 's1', skillId: 'bBwd', order: 0, connectedToNext: true },
      { slotId: 's2', skillId: 'dBwd', order: 1 },
    ] }, bbSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0.1);

    // Prone turn 3.108 excluded from A + C turn CV
    expect(calculateDScore({ ...base, slots: [
      { slotId: 's1', skillId: 'aTurnProne', order: 0, connectedToNext: true },
      { slotId: 's2', skillId: 'cTurn', order: 1 },
    ] }, bbSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0);

    // Non-consecutive B + A + B + C does NOT earn SB; consecutive B + B + C earns +0.10 SB
    expect(calculateDScore({ ...base, slots: [
      { slotId: 's1', skillId: 'bDance', order: 0, connectedToNext: true },
      { slotId: 's2', skillId: 'aJump', order: 1, connectedToNext: true },
      { slotId: 's3', skillId: 'bDance2', order: 2, connectedToNext: true },
      { slotId: 's4', skillId: 'cDance', order: 3 },
    ] }, bbSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.seriesBonusTotal).toBe(0);
    expect(calculateDScore({ ...base, slots: [
      { slotId: 's1', skillId: 'bDance', order: 0, connectedToNext: true },
      { slotId: 's2', skillId: 'bDance2', order: 1, connectedToNext: true },
      { slotId: 's3', skillId: 'cDance', order: 2 },
    ] }, bbSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.seriesBonusTotal).toBe(0.1);
  });

  it('excludes WAG FX indirect saltos separated by a Dance element and back spin 2.208 turn CV', () => {
    const fxSkills: Skill[] = [
      makeSkill('cSalto', { discipline: 'WAG', apparatus: 'FX', codeNumber: '5.301', elementGroup: 5, difficultyLetter: 'C', difficultyValue: 0.3, copMeta: { category: 'ACRO', isSalto: true, direction: 'BWD' } }),
      makeSkill('dSalto', { discipline: 'WAG', apparatus: 'FX', codeNumber: '4.401', elementGroup: 4, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'ACRO', isSalto: true, direction: 'FWD' } }),
      makeSkill('danceStep', { discipline: 'WAG', apparatus: 'FX', codeNumber: '1.101', elementGroup: 1, difficultyLetter: 'A', difficultyValue: 0.1, copMeta: { category: 'DANCE' } }),
      makeSkill('dTurn', { discipline: 'WAG', apparatus: 'FX', codeNumber: '2.401', elementGroup: 2, difficultyLetter: 'D', difficultyValue: 0.4, copMeta: { category: 'DANCE' } }),
      makeSkill('backSpin', { discipline: 'WAG', apparatus: 'FX', codeNumber: '2.208', elementGroup: 2, difficultyLetter: 'B', difficultyValue: 0.2, copMeta: { category: 'DANCE', isOneLegTurn: false } }),
    ];
    const base: Routine = {
      id: 'fx-rules', name: 'FX Rules', discipline: 'WAG', category: 'SENIOR', apparatus: 'FX', isVault: false,
      slots: [], notes: '', isArchived: false, updatedAt: '',
    };

    expect(calculateDScore({ ...base, slots: [
      { slotId: 's1', skillId: 'cSalto', order: 0, connectedToNext: true },
      { slotId: 's2', skillId: 'danceStep', order: 1, connectedToNext: true },
      { slotId: 's3', skillId: 'dSalto', order: 2 },
    ] }, fxSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0);

    expect(calculateDScore({ ...base, slots: [
      { slotId: 's1', skillId: 'dTurn', order: 0, connectedToNext: true },
      { slotId: 's2', skillId: 'backSpin', order: 1 },
    ] }, fxSkills, { discipline: 'WAG', category: 'SENIOR' }).components?.connectionTotal).toBe(0);
  });

  it('flags identical vault numbers for Senior/Junior and denies MAG VT stick bonus for non-salto vaults', () => {
    expect(validateTwoVaults(4, 4, 'WAG', 'SENIOR', '4.30', '4.30')).toEqual(['VT_IDENTICAL_VAULT_WARNING']);
    expect(validateTwoVaults(4, 4, 'WAG', 'JUNIOR', '4.30', '4.30')).toEqual(['VT_IDENTICAL_VAULT_WARNING']);
    expect(validateTwoVaults(4, 4, 'WAG', 'JUNIOR', '4.30', '4.20')).toEqual([]);

    const nonSaltoVt = makeSkill('cop-mag-VT-1.01', {
      discipline: 'MAG', apparatus: 'VT', codeNumber: '1.01', elementGroup: 1, difficultyValue: 2.0, copMeta: { vaultGroup: 1, isSalto: false },
    });
    const vtRoutine: Routine = {
      id: 'vt-nonsalto', name: 'Handspring', discipline: 'MAG', category: 'SENIOR', apparatus: 'VT', isVault: true,
      vaultGroup: 1, slots: [{ slotId: 'vts1', skillId: nonSaltoVt.id, order: 0 }], notes: '', isArchived: false, updatedAt: '',
    };
    const res = calculateDScore(vtRoutine, [nonSaltoVt], { discipline: 'MAG', category: 'SENIOR', stuckLanding: true });
    expect(res.components?.dismountBonus).toBe(0);
    expect(res.total).toBe(2.0);
  });
});
