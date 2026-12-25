import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { deleteCoachAthlete, deleteCoachGroup, deleteDataSubsections } from '../src/context/actions';
import {
  restoreCoachAthleteBundle,
  restoreCoachGroupBundle,
  snapshotCoachAthleteDelete,
  snapshotCoachGroupDelete,
} from '../src/context/coachUndoActions';
import { en } from '../src/i18n/en';
import type { AppState, CoachAthlete, CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../src/types';
import {
  buildAthleteDayPlanFromCoach,
  computeGroupRecapMatrix,
  resolveGroupLiveBlocks,
} from '../src/utils/coachGroupMode';
import { buildCoachPdfModel } from '../src/utils/coachPdfModel';
import {
  athleteHasWeekOverride,
  copyAthleteWeekPlan,
  resetCoachAthleteDayToGroup,
  resolveEffectiveAthleteDay,
  resolveScheduleDayForGroup,
  saveCoachAthleteDayOverride,
  saveCoachAthleteRecurringDay,
  saveCoachDayOverride,
  saveCoachRecurringDay,
} from '../src/utils/coachSchedule';
import { computePlannedHoursStats } from '../src/utils/coachStats';

function makeBlock(
  id: string,
  kind: 'APPARATUS' | 'PREP',
  activity: string,
  startTime: string,
  endTime: string,
  minutes: number,
  extra: Partial<CoachPlannedBlock> = {},
): CoachPlannedBlock {
  return {
    id,
    kind,
    activity,
    startTime,
    endTime,
    minutes,
    splitBySubgroup: false,
    ...extra,
  };
}

function makeSession(
  id: string,
  groupId: string,
  startTime: string,
  endTime: string,
  blocks: CoachPlannedBlock[],
): CoachPlannedSession {
  return {
    id,
    groupId,
    startTime,
    endTime,
    name: 'Session',
    isRest: false,
    blocks,
  };
}

function createBaseFixture(): {
  state: AppState;
  group: CoachGroup;
  alice: CoachAthlete;
  beatrice: CoachAthlete;
  clara: CoachAthlete;
} {
  const group: CoachGroup = {
    id: 'grp-1',
    name: 'WAG Senior',
    discipline: 'WAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: [],
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [
      { id: 'sg-a', name: 'Group A', short: 'A' },
      { id: 'sg-b', name: 'Group B', short: 'B' },
    ],
    updatedAt: '2026-12-21T08:00:00.000Z',
  };
  const alice: CoachAthlete = {
    id: 'ath-alice',
    name: 'Alice',
    discipline: 'WAG',
    groupIds: ['grp-1'],
    subgroupByGroup: { 'grp-1': 'sg-a' },
    skillsToLearn: [],
    notes: '',
    updatedAt: '2026-12-21T08:00:00.000Z',
  };
  const beatrice: CoachAthlete = {
    id: 'ath-beatrice',
    name: 'Beatrice',
    discipline: 'WAG',
    groupIds: ['grp-1'],
    subgroupByGroup: { 'grp-1': 'sg-b' },
    skillsToLearn: [],
    notes: '',
    updatedAt: '2026-12-21T08:00:00.000Z',
  };
  const clara: CoachAthlete = {
    id: 'ath-clara',
    name: 'Clara',
    discipline: 'WAG',
    groupIds: ['grp-1'],
    subgroupByGroup: { 'grp-1': 'sg-a' },
    skillsToLearn: [],
    notes: '',
    updatedAt: '2026-12-21T08:00:00.000Z',
  };

  let state: AppState = {
    ...emptyState(),
    coachGroups: [group],
    coachAthletes: [clara, beatrice, alice], // intentionally unsorted to test alphabetical sorting
  };

  // Monday 2026-12-21 recurring group plan: 16:00-17:00 VT, 17:00-18:00 UB
  state = saveCoachRecurringDay(state, group.id, 'mon', false, [
    makeSession('sess-grp-mon', group.id, '16:00', '18:00', [
      makeBlock('blk-vt', 'APPARATUS', 'VT', '16:00', '17:00', 60),
      makeBlock('blk-ub', 'APPARATUS', 'UB', '17:00', '18:00', 60),
    ]),
  ]);

  return { state, group, alice, beatrice, clara };
}

describe('resolveEffectiveAthleteDay precedence & CRUD', () => {
  it('follows ATHLETE_OVERRIDE -> ATHLETE_RECURRING -> GROUP and resets cleanly to group', () => {
    const { state: base, group, alice } = createBaseFixture();
    const mon = '2026-12-21'; // Monday
    const nextMon = '2026-12-28';

    // 1. Default falls back to GROUP
    const fromGroup = resolveEffectiveAthleteDay(base, group, alice.id, mon);
    expect(fromGroup.source).toBe('GROUP');
    expect(fromGroup.isRest).toBe(false);
    expect(fromGroup.sessions[0].blocks.map((b) => b.activity)).toEqual(['VT', 'UB']);

    // 2. Recurring override takes precedence over GROUP on all Mondays
    const recSess = makeSession('sess-rec', group.id, '16:00', '17:00', [
      makeBlock('blk-bb', 'APPARATUS', 'BB', '16:00', '17:00', 60),
    ]);
    let state = saveCoachAthleteRecurringDay(base, group.id, alice.id, 'mon', false, [recSess]);
    const fromRec = resolveEffectiveAthleteDay(state, group, alice.id, mon);
    expect(fromRec.source).toBe('ATHLETE_RECURRING');
    expect(fromRec.sessions[0].blocks.map((b) => b.activity)).toEqual(['BB']);
    expect(resolveEffectiveAthleteDay(state, group, alice.id, nextMon).source).toBe('ATHLETE_RECURRING');

    // 3. Date override takes precedence over recurring override on that specific Monday
    const ovSess = makeSession('sess-ov', group.id, '16:00', '17:00', [
      makeBlock('blk-fx', 'APPARATUS', 'FX', '16:00', '17:00', 60),
    ]);
    state = saveCoachAthleteDayOverride(state, group.id, alice.id, mon, false, [ovSess]);
    const fromOv = resolveEffectiveAthleteDay(state, group, alice.id, mon);
    expect(fromOv.source).toBe('ATHLETE_OVERRIDE');
    expect(fromOv.sessions[0].blocks.map((b) => b.activity)).toEqual(['FX']);
    // Next Monday still uses recurring override
    expect(resolveEffectiveAthleteDay(state, group, alice.id, nextMon).source).toBe('ATHLETE_RECURRING');
    expect(athleteHasWeekOverride(state, group.id, alice.id, [mon])).toBe(true);

    // 4. Reset to group clears both day override and recurring override for that day
    state = resetCoachAthleteDayToGroup(state, group.id, alice.id, mon);
    const afterReset = resolveEffectiveAthleteDay(state, group, alice.id, mon);
    expect(afterReset.source).toBe('GROUP');
    expect(afterReset.sessions[0].blocks.map((b) => b.activity)).toEqual(['VT', 'UB']);
    expect(athleteHasWeekOverride(state, group.id, alice.id, [mon])).toBe(false);
  });

  it('flattens group splitBySubgroup blocks to the athlete subgroup on GROUP fallback', () => {
    const { state: base, group, alice, beatrice } = createBaseFixture();
    const wed = '2026-12-23';
    const splitBlock = makeBlock('blk-split', 'APPARATUS', 'VT', '16:00', '17:00', 60, {
      splitBySubgroup: true,
      bySubgroup: {
        'sg-a': { kind: 'APPARATUS', activity: 'BB' },
        'sg-b': { kind: 'APPARATUS', activity: 'FX' },
      },
    });
    const state = saveCoachDayOverride(base, group.id, wed, false, [
      makeSession('sess-split', group.id, '16:00', '17:00', [splitBlock]),
    ]);

    const aliceDay = resolveEffectiveAthleteDay(state, group, alice.id, wed);
    const beatriceDay = resolveEffectiveAthleteDay(state, group, beatrice.id, wed);
    expect(aliceDay.sessions[0].blocks[0].splitBySubgroup).toBe(false);
    expect(aliceDay.sessions[0].blocks[0].activity).toBe('BB');
    expect(beatriceDay.sessions[0].blocks[0].activity).toBe('FX');
  });
});

describe('resolveScheduleDayForGroup display rules', () => {
  it('shows group plan + non-overlapping individual plan, hiding overlapping individuals and resolving collisions alphabetically', () => {
    const { state: base, group, alice, beatrice, clara } = createBaseFixture();
    const mon = '2026-12-21'; // Group has 16:00-18:00 (VT, UB)

    // Alice has non-overlapping 10:00-11:00 (BB) AND overlapping 16:00-17:00 (FX)
    let state = saveCoachAthleteDayOverride(base, group.id, alice.id, mon, false, [
      makeSession('s-alice', group.id, '10:00', '17:00', [
        makeBlock('a-bb', 'APPARATUS', 'BB', '10:00', '11:00', 60),
        makeBlock('a-fx', 'APPARATUS', 'FX', '16:00', '17:00', 60),
      ]),
    ]);
    // Beatrice collides with Alice at 10:00-11:00 (UB), and has free 11:00-12:00 (FX)
    state = saveCoachAthleteDayOverride(state, group.id, beatrice.id, mon, false, [
      makeSession('s-bea', group.id, '10:00', '12:00', [
        makeBlock('b-ub', 'APPARATUS', 'UB', '10:00', '11:00', 60),
        makeBlock('b-fx', 'APPARATUS', 'FX', '11:00', '12:00', 60),
      ]),
    ]);
    // Clara only overlaps group 16:30-17:30
    state = saveCoachAthleteDayOverride(state, group.id, clara.id, mon, false, [
      makeSession('s-clara', group.id, '16:30', '17:30', [
        makeBlock('c-bb', 'APPARATUS', 'BB', '16:30', '17:30', 60),
      ]),
    ]);

    const display = resolveScheduleDayForGroup(state, group, mon);
    expect(display).toHaveLength(3);
    // Group session first
    expect(display[0].athleteId).toBeUndefined();
    expect(display[0].session.blocks.map((b) => b.id)).toEqual(['blk-vt', 'blk-ub']);
    // Alice's non-overlapping 10:00-11:00 block (her 16:00-17:00 overlaps group so excluded)
    expect(display[1].athleteName).toBe('Alice');
    expect(display[1].session.blocks.map((b) => b.id)).toEqual(['a-bb']);
    // Beatrice's 10:00-11:00 lost alphabetically to Alice, her 11:00-12:00 is non-overlapping so shown
    expect(display[2].athleteName).toBe('Beatrice');
    expect(display[2].session.blocks.map((b) => b.id)).toEqual(['b-fx']);
  });

  it('on a group rest/empty day: shows single athlete plan, resolves overlapping 2+ alphabetically, and shows all non-overlapping', () => {
    const { state: base, group, alice, beatrice, clara } = createBaseFixture();
    const tue = '2026-12-22'; // Tuesday = group rest (not in trainingDays)

    // Case A: Single athlete
    const singleState = saveCoachAthleteDayOverride(base, group.id, beatrice.id, tue, false, [
      makeSession('s-b', group.id, '15:00', '16:00', [
        makeBlock('b-vt', 'APPARATUS', 'VT', '15:00', '16:00', 60),
      ]),
    ]);
    const singleDisplay = resolveScheduleDayForGroup(singleState, group, tue);
    expect(singleDisplay).toHaveLength(1);
    expect(singleDisplay[0].athleteName).toBe('Beatrice');
    expect(singleDisplay[0].session.blocks.map((b) => b.activity)).toEqual(['VT']);

    // Case B: Overlapping 2+ athletes -> alphabetical first (Alice before Beatrice)
    let multiState = saveCoachAthleteDayOverride(singleState, group.id, alice.id, tue, false, [
      makeSession('s-a', group.id, '15:30', '16:30', [
        makeBlock('a-bb', 'APPARATUS', 'BB', '15:30', '16:30', 60),
      ]),
    ]);
    // Case C: Non-overlapping 3rd athlete (Clara at 17:00-18:00) -> shown alongside Alice
    multiState = saveCoachAthleteDayOverride(multiState, group.id, clara.id, tue, false, [
      makeSession('s-c', group.id, '17:00', '18:00', [
        makeBlock('c-fx', 'APPARATUS', 'FX', '17:00', '18:00', 60),
      ]),
    ]);

    const multiDisplay = resolveScheduleDayForGroup(multiState, group, tue);
    expect(multiDisplay.map((d) => d.athleteName)).toEqual(['Alice', 'Clara']);
    expect(multiDisplay[0].session.blocks.map((b) => b.activity)).toEqual(['BB']);
    expect(multiDisplay[1].session.blocks.map((b) => b.activity)).toEqual(['FX']);
  });
});

describe('Group Mode, Coach Stats, Copy & PDF sync', () => {
  it('syncs Group Mode buildAthleteDayPlanFromCoach, resolveGroupLiveBlocks, and Group Recap Matrix with overrides', () => {
    const { state: base, group, alice, beatrice } = createBaseFixture();
    const mon = '2026-12-21';

    // Override Alice on Monday to BB (16:00-17:00) + Prep conditioning (17:00-17:30)
    const state = saveCoachAthleteDayOverride(base, group.id, alice.id, mon, false, [
      makeSession('s-a-ov', group.id, '16:00', '17:30', [
        makeBlock('a-bb', 'APPARATUS', 'BB', '16:00', '17:00', 60),
        makeBlock('a-prep', 'PREP', 'conditioning', '17:00', '17:30', 30),
      ]),
    ]);

    // Alice gets her overridden plan; Beatrice still gets group plan (VT, UB)
    const aliceAdapted = buildAthleteDayPlanFromCoach(state, group, alice, mon);
    const beaAdapted = buildAthleteDayPlanFromCoach(state, group, beatrice, mon);
    expect(aliceAdapted.dayPlan?.sessions[0].blocks.map((b) => (b.kind === 'APPARATUS' ? b.apparatus : b.categoryId))).toEqual([
      'BB',
      'conditioning',
    ]);
    expect(beaAdapted.dayPlan?.sessions[0].blocks.map((b) => (b.kind === 'APPARATUS' ? b.apparatus : b.categoryId))).toEqual([
      'VT',
      'UB',
    ]);

    // Live rotation at 16:30 shows BB -> conditioning for Alice, VT -> UB for Beatrice
    const aliceLive = resolveGroupLiveBlocks(state, group, mon, 16 * 60 + 30, alice.id);
    const beaLive = resolveGroupLiveBlocks(state, group, mon, 16 * 60 + 30, beatrice.id);
    expect(aliceLive.nowActivities[0]?.activity).toBe('BB');
    expect(aliceLive.nextActivities[0]?.activity).toBe('conditioning');
    expect(beaLive.nowActivities[0]?.activity).toBe('VT');
    expect(beaLive.nextActivities[0]?.activity).toBe('UB');

    // Group Recap Matrix counts 1 planned Prep block for Alice and 0 for Beatrice
    const recap = computeGroupRecapMatrix(state, group, 'TODAY', mon);
    const rows = recap.sections.flatMap((s) => s.rows);
    expect(rows.find((r) => r.athlete.id === alice.id)?.prep.plannedCount).toBe(1);
    expect(rows.find((r) => r.athlete.id === beatrice.id)?.prep.plannedCount).toBe(0);
  });

  it('computes athlete-filtered planned hours from resolveEffectiveAthleteDay in Coach Stats', () => {
    const { state: base, group, alice, beatrice } = createBaseFixture();
    const mon = '2026-12-21';
    const state = saveCoachAthleteDayOverride(base, group.id, alice.id, mon, false, [
      makeSession('s-a-ov', group.id, '16:00', '17:30', [
        makeBlock('a-bb', 'APPARATUS', 'BB', '16:00', '17:00', 60),
        makeBlock('a-prep', 'PREP', 'conditioning', '17:00', '17:30', 30),
      ]),
    ]);

    const aliceHours = computePlannedHoursStats(state, [mon], group.id, alice.id);
    expect(aliceHours.totalHours).toBe(1.5);
    expect(aliceHours.apparatusHours).toEqual([{ apparatus: 'BB', hours: 1 }]);
    expect(aliceHours.prepHours).toEqual([{ categoryId: 'conditioning', hours: 0.5 }]);

    const beaHours = computePlannedHoursStats(state, [mon], group.id, beatrice.id);
    expect(beaHours.totalHours).toBe(2);
    expect(beaHours.apparatusHours).toEqual([
      { apparatus: 'VT', hours: 1 },
      { apparatus: 'UB', hours: 1 },
    ]);
  });

  it('copies another gymnast week plan and builds individual athlete PDF model cleanly', () => {
    const { state: base, group, alice, beatrice } = createBaseFixture();
    const weekStart = '2026-12-21';
    const mon = '2026-12-21';

    let state = saveCoachAthleteDayOverride(base, group.id, alice.id, mon, false, [
      makeSession('s-a', group.id, '16:00', '17:00', [
        makeBlock('a-bb', 'APPARATUS', 'BB', '16:00', '17:00', 60, { notes: 'Beam series' }),
      ]),
    ]);

    state = copyAthleteWeekPlan(state, group, beatrice.id, weekStart, {
      kind: 'ATHLETE',
      fromAthleteId: alice.id,
    });
    const beaMon = resolveEffectiveAthleteDay(state, group, beatrice.id, mon);
    expect(beaMon.source).toBe('ATHLETE_OVERRIDE');
    expect(beaMon.sessions[0].blocks[0].activity).toBe('BB');
    expect(beaMon.sessions[0].blocks[0].id).not.toBe('a-bb');

    const pdfModel = buildCoachPdfModel(state, 'en', en, {
      mode: 'DAY',
      date: mon,
      groupIds: [group.id],
      athleteId: beatrice.id,
      hideDate: false,
      separateTimetablePerGroup: false,
      showRestDays: false,
      includeLocation: false,
      includeCoach: false,
    });
    expect(pdfModel.totalRotations).toBe(1);
    expect(pdfModel.timetablePages[0].groups[0].name).toBe('WAG Senior · Beatrice');
    expect(pdfModel.planCards).toHaveLength(1);
    expect(pdfModel.planCards[0].activity).toBe('BB');
  });

  it('cleans up athlete override stores on athlete delete, group delete, selective delete, and restores on undo', () => {
    const { state: base, group, alice } = createBaseFixture();
    const mon = '2026-12-21';
    let state = saveCoachAthleteDayOverride(base, group.id, alice.id, mon, false, [
      makeSession('s-a', group.id, '16:00', '17:00', [makeBlock('a-bb', 'APPARATUS', 'BB', '16:00', '17:00', 60)]),
    ]);
    state = saveCoachAthleteRecurringDay(state, group.id, alice.id, 'wed', true, []);

    // Athlete delete + undo restore
    const athSnap = snapshotCoachAthleteDelete(state, alice.id)!;
    const afterAthDelete = deleteCoachAthlete(state, alice.id);
    expect(afterAthDelete.coachAthleteDayPlans).toHaveLength(0);
    expect(afterAthDelete.coachAthleteRecurringPlans).toHaveLength(0);
    const restoredAth = restoreCoachAthleteBundle(afterAthDelete, athSnap);
    expect(restoredAth.coachAthleteDayPlans).toHaveLength(1);
    expect(restoredAth.coachAthleteRecurringPlans).toHaveLength(1);

    // Group delete + undo restore
    const grpSnap = snapshotCoachGroupDelete(state, group.id)!;
    const afterGrpDelete = deleteCoachGroup(state, group.id);
    expect(afterGrpDelete.coachAthleteDayPlans).toHaveLength(0);
    expect(afterGrpDelete.coachAthleteRecurringPlans).toHaveLength(0);
    const restoredGrp = restoreCoachGroupBundle(afterGrpDelete, grpSnap);
    expect(restoredGrp.coachAthleteDayPlans).toHaveLength(1);
    expect(restoredGrp.coachAthleteRecurringPlans).toHaveLength(1);

    // Selective delete of plans
    const afterPlanDelete = deleteDataSubsections(state, { plans: true });
    expect(afterPlanDelete.coachAthleteDayPlans).toHaveLength(0);
    expect(afterPlanDelete.coachAthleteRecurringPlans).toHaveLength(0);
  });
});
