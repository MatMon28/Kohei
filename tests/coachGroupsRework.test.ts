import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import {
  addAthleteToCoachGroup,
  archiveCoachGroup,
  moveCoachGroupAthlete,
  reorderCoachGroupAthletes,
  unarchiveCoachGroup,
} from '../src/context/actions/coach';
import { buildCoachDemoState } from '../src/data/coachDemoData';
import type {
  AppState,
  CoachAthlete,
  CoachGroup,
  CoachMusicAssignment,
  CoachMusicTrack,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachRecurringPlan,
} from '../src/types';
import { sortGroupAthletesForRoster } from '../src/utils/coachGroupMode';
import {
  groupScheduleChanged,
  moveGroupAthleteToSubgroup,
  orderGroupAthletes,
  reorderGroupSubgroupAthletes,
  resolveGroupDefaultSessions,
  syncGroupScheduleToRecurringPlans,
} from '../src/utils/coachGroups';
import { resolveEffectiveGroupDay } from '../src/utils/coachScheduleCore';
import { computeGroupAttendanceMatrix } from '../src/utils/coachStats';
import { buildGymnastGroupQueue } from '../src/utils/musicQueue';

const NOW = '2026-12-27T10:00:00.000Z';

// 2026-12-21 = mon, 22 = tue, 23 = wed, 24 = thu, 25 = fri, 26 = sat, 27 = sun
const MON = '2026-12-21';
const TUE = '2026-12-22';
const WED = '2026-12-23';
const THU = '2026-12-24';

function makeGroup(overrides: Partial<CoachGroup> = {}): CoachGroup {
  return {
    id: 'grp_1',
    name: 'Senior MAG',
    discipline: 'MAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: ['coach_1'],
    defaultPlaceId: 'place_main',
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '16:00',
    endTime: '19:00',
    subgroups: [],
    updatedAt: NOW,
    ...overrides,
  };
}

function makeAthlete(id: string, name: string, overrides: Partial<CoachAthlete> = {}): CoachAthlete {
  return {
    id,
    name,
    discipline: 'MAG',
    groupIds: ['grp_1'],
    subgroupByGroup: {},
    skillsToLearn: [],
    notes: '',
    updatedAt: NOW,
    ...overrides,
  };
}

function makeBlock(id: string, startTime: string, endTime: string, minutes: number, activity = 'FX'): CoachPlannedBlock {
  return {
    id,
    kind: 'APPARATUS',
    startTime,
    endTime,
    minutes,
    splitBySubgroup: false,
    activity,
  };
}

function makeSession(overrides: Partial<CoachPlannedSession> = {}): CoachPlannedSession {
  return {
    id: 'sess_1',
    groupId: 'grp_1',
    placeId: 'place_main',
    startTime: '16:00',
    endTime: '19:00',
    name: 'Senior MAG',
    isRest: false,
    blocks: [],
    ...overrides,
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  return { ...emptyState(), ...overrides };
}

function makeTrack(id: string, title: string): CoachMusicTrack {
  return {
    id,
    title,
    mimeType: 'audio/wav',
    durationSeconds: 90,
    sizeBytes: 1024,
    createdAt: NOW,
  };
}

function makeGymnastMusicAssignment(id: string, athleteId: string, trackId: string, order = 0): CoachMusicAssignment {
  return {
    id,
    trackId,
    targetType: 'GYMNAST',
    targetId: athleteId,
    trimStartSec: 0,
    trimEndSec: 90,
    leadInSilenceSec: 0,
    isPrimary: true,
    archived: false,
    order,
    addedAt: NOW,
  };
}

describe('resolveGroupDefaultSessions & resolveEffectiveGroupDay', () => {
  it('returns default single session when daySchedules has no entry for weekday', () => {
    const group = makeGroup();
    const sessions = resolveGroupDefaultSessions(group, 'mon');

    expect(sessions).toEqual([
      {
        id: 'default:grp_1:mon',
        groupId: 'grp_1',
        placeId: 'place_main',
        startTime: '16:00',
        endTime: '19:00',
        name: 'Senior MAG',
        isRest: false,
        blocks: [],
      },
    ]);
    expect(resolveGroupDefaultSessions(group, 'tue')).toEqual([]);

    const resolved = resolveEffectiveGroupDay(makeState({ coachGroups: [group] }), group, MON);
    expect(resolved.source).toBe('GROUP_DEFAULT');
    expect(resolved.isRest).toBe(false);
    expect(resolved.sessions).toEqual(sessions);
  });

  it('preserves custom per-day time and multi-session array with custom names', () => {
    const group = makeGroup({
      daySchedules: {
        mon: [{ id: 'mon_custom', startTime: '17:30', endTime: '20:00' }],
        wed: [
          { id: 'wed_am', startTime: '08:30', endTime: '10:30', name: 'Morning' },
          { id: 'wed_pm', startTime: '16:00', endTime: '19:00', name: 'Afternoon' },
        ],
        fri: [
          { id: 'fri_1', startTime: '09:00', endTime: '11:00' },
          { id: 'fri_2', startTime: '15:00', endTime: '17:00', name: 'Technical' },
        ],
      },
    });

    const monSessions = resolveGroupDefaultSessions(group, 'mon');
    expect(monSessions).toHaveLength(1);
    expect(monSessions[0]).toMatchObject({
      id: 'default:grp_1:mon:mon_custom',
      startTime: '17:30',
      endTime: '20:00',
      name: 'Senior MAG',
      isRest: false,
      blocks: [],
    });

    const wedSessions = resolveGroupDefaultSessions(group, 'wed');
    expect(wedSessions).toHaveLength(2);
    expect(wedSessions[0]).toMatchObject({
      id: 'default:grp_1:wed:wed_am',
      startTime: '08:30',
      endTime: '10:30',
      name: 'Morning',
    });
    expect(wedSessions[1]).toMatchObject({
      id: 'default:grp_1:wed:wed_pm',
      startTime: '16:00',
      endTime: '19:00',
      name: 'Afternoon',
    });

    const friSessions = resolveGroupDefaultSessions(group, 'fri');
    expect(friSessions[0].name).toBe('');
    expect(friSessions[1].name).toBe('Technical');

    const resolvedWed = resolveEffectiveGroupDay(makeState({ coachGroups: [group] }), group, WED);
    expect(resolvedWed.source).toBe('GROUP_DEFAULT');
    expect(resolvedWed.sessions.map((s) => s.name)).toEqual(['Morning', 'Afternoon']);
  });

  it('enforces archivedAt cutoff while preserving historical sessions before archivedAt', () => {
    const group = makeGroup({ archived: true, archivedAt: WED });
    const recurringMon: CoachRecurringPlan = {
      id: 'grp_1:mon',
      groupId: 'grp_1',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession({ id: 'rec_mon', startTime: '16:00', endTime: '18:00' })],
      updatedAt: NOW,
    };
    const recurringWed: CoachRecurringPlan = {
      id: 'grp_1:wed',
      groupId: 'grp_1',
      weekday: 'wed',
      isRest: false,
      sessions: [makeSession({ id: 'rec_wed', startTime: '16:00', endTime: '18:00' })],
      updatedAt: NOW,
    };
    const overrideThu = {
      id: `${THU}:grp_1`,
      date: THU,
      groupId: 'grp_1',
      isRest: false,
      sessions: [makeSession({ id: 'ovr_thu' })],
      updatedAt: NOW,
    };
    const state = makeState({
      coachGroups: [group],
      coachRecurringPlans: [recurringMon, recurringWed],
      coachDayPlans: [overrideThu],
    });

    // Historical date strictly before archivedAt remains active
    const before = resolveEffectiveGroupDay(state, group, MON);
    expect(before.source).toBe('RECURRING');
    expect(before.isRest).toBe(false);
    expect(before.sessions.map((s) => s.id)).toEqual(['rec_mon']);

    // Date equal to or after archivedAt returns NONE / rest
    expect(resolveEffectiveGroupDay(state, group, WED)).toEqual({
      source: 'NONE',
      isRest: true,
      sessions: [],
    });
    expect(resolveEffectiveGroupDay(state, group, THU)).toEqual({
      source: 'NONE',
      isRest: true,
      sessions: [],
    });

    // Archived group without archivedAt is never active
    const legacyArchived = makeGroup({ archived: true, archivedAt: undefined });
    expect(resolveEffectiveGroupDay(state, legacyArchived, MON)).toEqual({
      source: 'NONE',
      isRest: true,
      sessions: [],
    });
  });
});

describe('syncGroupScheduleToRecurringPlans', () => {
  it('marks recurring plan rest on removed weekday and creates active plan on added weekday', () => {
    const prevGroup = makeGroup({ trainingDays: ['mon', 'wed'] });
    const nextGroup = makeGroup({
      trainingDays: ['wed', 'thu'],
      daySchedules: {
        thu: [{ id: 'thu_slot', startTime: '14:30', endTime: '16:30', name: 'Open Gym' }],
      },
    });
    const state = makeState({
      coachGroups: [prevGroup],
      coachRecurringPlans: [
        {
          id: 'grp_1:mon',
          groupId: 'grp_1',
          weekday: 'mon',
          isRest: false,
          sessions: [makeSession({ id: 'sess_mon', blocks: [makeBlock('b1', '16:00', '16:45', 45)] })],
          updatedAt: NOW,
        },
        {
          id: 'grp_1:wed',
          groupId: 'grp_1',
          weekday: 'wed',
          isRest: false,
          sessions: [makeSession({ id: 'sess_wed' })],
          updatedAt: NOW,
        },
      ],
    });

    expect(groupScheduleChanged(prevGroup, nextGroup)).toBe(true);
    expect(groupScheduleChanged(prevGroup, makeGroup({ trainingDays: ['mon', 'wed'] }))).toBe(false);

    const synced = syncGroupScheduleToRecurringPlans(state, prevGroup, nextGroup);
    const mon = synced.coachRecurringPlans.find((p) => p.groupId === 'grp_1' && p.weekday === 'mon');
    const thu = synced.coachRecurringPlans.find((p) => p.groupId === 'grp_1' && p.weekday === 'thu');

    expect(mon?.isRest).toBe(true);
    expect(mon?.sessions).toEqual([]);

    expect(thu).toBeDefined();
    expect(thu?.id).toBe('grp_1:thu');
    expect(thu?.isRest).toBe(false);
    expect(thu?.sessions).toHaveLength(1);
    expect(thu?.sessions[0]).toMatchObject({
      startTime: '14:30',
      endTime: '16:30',
      name: 'Open Gym',
      blocks: [],
    });
  });

  it('shifts block timestamps when startTime changes and preserves existing blocks', () => {
    const prevGroup = makeGroup({ trainingDays: ['mon'], startTime: '16:00', endTime: '17:30' });
    const nextGroup = makeGroup({ trainingDays: ['mon'], startTime: '17:00', endTime: '18:30' });
    const existingBlocks = [
      makeBlock('b1', '16:00', '16:40', 40, 'FX'),
      makeBlock('b2', '16:40', '17:30', 50, 'PH'),
    ];
    const state = makeState({
      coachGroups: [prevGroup],
      coachRecurringPlans: [
        {
          id: 'grp_1:mon',
          groupId: 'grp_1',
          weekday: 'mon',
          isRest: false,
          sessions: [
            makeSession({
              id: 'sess_mon',
              startTime: '16:00',
              endTime: '17:30',
              blocks: existingBlocks,
            }),
          ],
          updatedAt: NOW,
        },
      ],
    });

    const synced = syncGroupScheduleToRecurringPlans(state, prevGroup, nextGroup);
    const mon = synced.coachRecurringPlans.find((p) => p.groupId === 'grp_1' && p.weekday === 'mon');
    const sess = mon?.sessions[0];

    expect(sess?.startTime).toBe('17:00');
    expect(sess?.endTime).toBe('18:30');
    expect(sess?.blocks.map((b) => [b.id, b.activity, b.startTime, b.endTime, b.minutes])).toEqual([
      ['b1', 'FX', '17:00', '17:40', 40],
      ['b2', 'PH', '17:40', '18:30', 50],
    ]);
  });

  it('appends a 2nd named session on an existing recurring day without losing the 1st session', () => {
    const prevGroup = makeGroup({ trainingDays: ['wed'], startTime: '16:00', endTime: '18:00' });
    const nextGroup = makeGroup({
      trainingDays: ['wed'],
      daySchedules: {
        wed: [
          { id: 'wed_am', startTime: '08:30', endTime: '10:30', name: 'Morning' },
          { id: 'wed_pm', startTime: '16:00', endTime: '18:30', name: 'Afternoon' },
        ],
      },
    });
    const firstBlocks = [makeBlock('b1', '16:00', '17:00', 60, 'VT')];
    const state = makeState({
      coachGroups: [prevGroup],
      coachRecurringPlans: [
        {
          id: 'grp_1:wed',
          groupId: 'grp_1',
          weekday: 'wed',
          isRest: false,
          sessions: [
            makeSession({
              id: 'sess_existing',
              startTime: '16:00',
              endTime: '17:00',
              blocks: firstBlocks,
            }),
          ],
          updatedAt: NOW,
        },
      ],
    });

    const synced = syncGroupScheduleToRecurringPlans(state, prevGroup, nextGroup);
    const wed = synced.coachRecurringPlans.find((p) => p.groupId === 'grp_1' && p.weekday === 'wed');

    expect(wed?.sessions).toHaveLength(2);
    expect(wed?.sessions[0]).toMatchObject({
      id: 'sess_existing',
      name: 'Morning',
      startTime: '08:30',
      endTime: '09:30',
    });
    expect(wed?.sessions[0].blocks[0]).toMatchObject({
      id: 'b1',
      startTime: '08:30',
      endTime: '09:30',
      minutes: 60,
    });
    expect(wed?.sessions[1]).toMatchObject({
      name: 'Afternoon',
      startTime: '16:00',
      endTime: '18:30',
      blocks: [],
    });
  });
});

describe('within-subgroup ordering & propagation', () => {
  const subgroups = [
    { id: 'sg_a', name: 'Subgroup A', short: 'A' },
    { id: 'sg_b', name: 'Subgroup B', short: 'B' },
  ];

  const a1 = makeAthlete('a1', 'Alice', { subgroupByGroup: { grp_1: 'sg_a' } });
  const a2 = makeAthlete('a2', 'Aaron', { subgroupByGroup: { grp_1: 'sg_a' } });
  const b1 = makeAthlete('b1', 'Bella', { subgroupByGroup: { grp_1: 'sg_b' } });
  const b2 = makeAthlete('b2', 'Ben', { subgroupByGroup: { grp_1: 'sg_b' } });
  const u1 = makeAthlete('u1', 'Zoe', { subgroupByGroup: {} });
  const u2 = makeAthlete('u2', 'Yuri', { subgroupByGroup: {} });
  const members = [a1, a2, b1, b2, u1, u2];

  it('reorders strictly inside the targeted subgroup without disturbing others', () => {
    const group = makeGroup({
      subgroups,
      athleteOrder: ['a2', 'a1', 'b1', 'b2', 'u2', 'u1'],
    });

    const nextIds = reorderGroupSubgroupAthletes(group, members, 'sg_a', 0, 1);
    expect(nextIds).toEqual(['a1', 'a2', 'b1', 'b2', 'u2', 'u1']);

    const nextUnassigned = reorderGroupSubgroupAthletes(
      { ...group, athleteOrder: nextIds },
      members,
      '__unassigned__',
      1,
      0,
    );
    expect(nextUnassigned).toEqual(['a1', 'a2', 'b1', 'b2', 'u1', 'u2']);

    const flatGroup = makeGroup({ subgroups: [], athleteOrder: ['u1', 'u2'] });
    expect(reorderGroupSubgroupAthletes(flatGroup, [u1, u2], '__all__', 0, 1)).toEqual(['u2', 'u1']);
  });

  it('updates group.athleteOrder and clears stale coachGymnastMusicOrder[groupId]', () => {
    const group = makeGroup({ subgroups, athleteOrder: ['a1', 'a2'] });
    const base = makeState({
      coachGroups: [group],
      settings: {
        ...emptyState().settings,
        coachGymnastMusicOrder: {
          grp_1: ['a2', 'a1'],
          grp_other: ['x1', 'x2'],
        },
      },
    });

    const updated = reorderCoachGroupAthletes(base, 'grp_1', ['a2', 'a1', 'b2', 'b1']);
    expect(updated.coachGroups[0].athleteOrder).toEqual(['a2', 'a1', 'b2', 'b1']);
    expect(updated.settings.coachGymnastMusicOrder?.grp_1).toBeUndefined();
    expect(updated.settings.coachGymnastMusicOrder?.grp_other).toEqual(['x1', 'x2']);
  });

  it('propagates custom order to Attendance matrix, Group Mode roster, and Music queue', () => {
    const group = makeGroup({
      subgroups,
      athleteOrder: ['a1', 'a2', 'b1', 'b2', 'u1', 'u2'],
    });
    const tracks = [makeTrack('t1', 'Song 1'), makeTrack('t2', 'Song 2'), makeTrack('t3', 'Song 3')];
    const assignments = [
      makeGymnastMusicAssignment('m1', 'a1', 't1'),
      makeGymnastMusicAssignment('m2', 'a2', 't2'),
      makeGymnastMusicAssignment('m3', 'b1', 't3'),
    ];
    let state = makeState({
      coachGroups: [group],
      coachAthletes: members,
      coachAttendance: [
        {
          id: `${MON}:grp_1:a2`,
          date: MON,
          groupId: 'grp_1',
          athleteId: 'a2',
          status: 'ABSENT',
          updatedAt: NOW,
        },
      ],
      coachMusicTracks: tracks,
      coachMusicAssignments: assignments,
      settings: {
        ...emptyState().settings,
        coachGymnastMusicOrder: {
          grp_1: ['b1', 'a2', 'a1'],
        },
      },
    });

    // Reorder within sg_a (a1, a2 -> a2, a1) and sg_b (b1, b2 -> b2, b1)
    const reorderedA = reorderGroupSubgroupAthletes(group, members, 'sg_a', 0, 1);
    const reorderedAB = reorderGroupSubgroupAthletes(
      { ...group, athleteOrder: reorderedA },
      members,
      'sg_b',
      0,
      1,
    );
    state = reorderCoachGroupAthletes(state, 'grp_1', reorderedAB);
    const updatedGroup = state.coachGroups[0];

    expect(orderGroupAthletes(updatedGroup, members).map((a) => a.id)).toEqual([
      'a2',
      'a1',
      'b2',
      'b1',
      'u1',
      'u2',
    ]);

    // Attendance matrix preserves order and subgroupId
    const matrix = computeGroupAttendanceMatrix(state, updatedGroup, [MON, TUE, WED]);
    expect(matrix.rows.map((r) => [r.athleteId, r.subgroupId])).toEqual([
      ['a2', 'sg_a'],
      ['a1', 'sg_a'],
      ['b2', 'sg_b'],
      ['b1', 'sg_b'],
      ['u1', undefined],
      ['u2', undefined],
    ]);

    // Group Mode roster respects custom order within sections and moves ABSENT to bottom
    const roster = sortGroupAthletesForRoster(updatedGroup, members, state.coachAttendance, MON);
    expect(roster.sections.map((s) => [s.id, s.athletes.map((a) => a.id)])).toEqual([
      ['sg_a', ['a1']],
      ['sg_b', ['b2', 'b1']],
      ['__unassigned__', ['u1', 'u2']],
    ]);
    expect(roster.absent.map((a) => a.id)).toEqual(['a2']);

    // Music queue follows new group.athleteOrder after stale coachGymnastMusicOrder was cleared
    const queue = buildGymnastGroupQueue(state, 'grp_1');
    expect(queue?.items.map((item) => item.athleteId)).toEqual(['a2', 'a1', 'b1']);
  });
});

describe('archiveCoachGroup / unarchiveCoachGroup', () => {
  it('preserves athletes, recurring plans, attendance, and athleteOrder across archive & unarchive', () => {
    const group = makeGroup({ athleteOrder: ['a2', 'a1'] });
    const athletes = [makeAthlete('a1', 'Alice'), makeAthlete('a2', 'Aaron')];
    const recurringPlans: CoachRecurringPlan[] = [
      {
        id: 'grp_1:mon',
        groupId: 'grp_1',
        weekday: 'mon',
        isRest: false,
        sessions: [makeSession()],
        updatedAt: NOW,
      },
    ];
    const attendance = [
      {
        id: `${MON}:grp_1:a1`,
        date: MON,
        groupId: 'grp_1',
        athleteId: 'a1',
        status: 'LATE' as const,
        updatedAt: NOW,
      },
    ];
    const state = makeState({
      coachGroups: [group],
      coachAthletes: athletes,
      coachRecurringPlans: recurringPlans,
      coachAttendance: attendance,
    });

    const archived = archiveCoachGroup(state, 'grp_1', WED);
    expect(archived.coachGroups[0].archived).toBe(true);
    expect(archived.coachGroups[0].archivedAt).toBe(WED);
    expect(archived.coachGroups[0].athleteOrder).toEqual(['a2', 'a1']);
    expect(archived.coachAthletes).toBe(athletes);
    expect(archived.coachRecurringPlans).toBe(recurringPlans);
    expect(archived.coachAttendance).toBe(attendance);

    const restored = unarchiveCoachGroup(archived, 'grp_1');
    expect(restored.coachGroups[0].archived).toBe(false);
    expect(restored.coachGroups[0].archivedAt).toBeUndefined();
    expect(restored.coachGroups[0].athleteOrder).toEqual(['a2', 'a1']);
    expect(restored.coachAthletes).toBe(athletes);
    expect(restored.coachRecurringPlans).toBe(recurringPlans);
    expect(restored.coachAttendance).toBe(attendance);
  });
});

describe('addAthleteToCoachGroup', () => {
  it('leaves subgroup unassigned when adding a brand-new gymnast without subgroupId', () => {
    const group = makeGroup({
      discipline: 'BOTH',
      subgroups: [{ id: 'sg_a', name: 'Subgroup A', short: 'A' }],
      athleteOrder: ['existing_1'],
    });
    const state = makeState({ coachGroups: [group] });

    const next = addAthleteToCoachGroup(state, 'grp_1', { name: '  New Gymnast  ' });
    expect(next.coachAthletes).toHaveLength(1);
    const added = next.coachAthletes[0];
    expect(added.name).toBe('New Gymnast');
    expect(added.discipline).toBe('MAG');
    expect(added.groupIds).toEqual(['grp_1']);
    expect(added.subgroupByGroup.grp_1).toBeUndefined();
    expect(next.coachGroups[0].athleteOrder).toEqual(['existing_1', added.id]);
  });

  it('links an existing gymnast without overwriting other groups', () => {
    const g1 = makeGroup({ id: 'grp_1', subgroups: [{ id: 'sg_1', name: 'A', short: 'A' }] });
    const g2 = makeGroup({
      id: 'grp_2',
      name: 'Junior WAG',
      discipline: 'WAG',
      subgroups: [{ id: 'sg_2', name: 'Team 1', short: '1' }],
      athleteOrder: ['other_1'],
    });
    const existing = makeAthlete('ath_1', 'Maya', {
      discipline: 'WAG',
      groupIds: ['grp_1'],
      subgroupByGroup: { grp_1: 'sg_1' },
    });
    const state = makeState({ coachGroups: [g1, g2], coachAthletes: [existing] });

    const next = addAthleteToCoachGroup(state, 'grp_2', {
      existingAthleteId: 'ath_1',
      subgroupId: 'sg_2',
    });
    const updated = next.coachAthletes[0];
    expect(updated.groupIds).toEqual(['grp_1', 'grp_2']);
    expect(updated.subgroupByGroup).toEqual({ grp_1: 'sg_1', grp_2: 'sg_2' });
    expect(next.coachGroups.find((g) => g.id === 'grp_2')?.athleteOrder).toEqual(['other_1', 'ath_1']);
  });
});

describe('buildCoachDemoState', () => {
  it('seeds expanded active squads (>= 6 gymnasts each) and an archived sample group', () => {
    const demo = buildCoachDemoState(emptyState());
    const activeGroups = demo.coachGroups.filter((g) => !g.archived);
    const archivedGroups = demo.coachGroups.filter((g) => g.archived);

    expect(activeGroups.length).toBeGreaterThanOrEqual(3);
    for (const group of activeGroups) {
      const count = demo.coachAthletes.filter((a) => a.groupIds.includes(group.id)).length;
      expect(count, `${group.name} (${group.id}) should have at least 6 athletes`).toBeGreaterThanOrEqual(6);
    }

    expect(archivedGroups.length).toBeGreaterThanOrEqual(1);
    expect(archivedGroups.every((g) => Boolean(g.archivedAt))).toBe(true);

    const hasMultiSessionDay = activeGroups.some((g) =>
      Object.values(g.daySchedules ?? {}).some((slots) => (slots?.length ?? 0) >= 2),
    );
    expect(hasMultiSessionDay).toBe(true);
  });
});

describe('moveGroupAthleteToSubgroup & moveCoachGroupAthlete', () => {
  const makeSubgrouped = () =>
    makeGroup({
      id: 'grp_1',
      subgroups: [
        { id: 'sg_a', name: 'A', short: 'A' },
        { id: 'sg_b', name: 'B', short: 'B' },
        { id: 'sg_empty', name: 'C', short: 'C' },
      ],
      athleteOrder: ['a1', 'a2', 'b1'],
    });

  it('moves an athlete across subgroups and updates order', () => {
    const group = makeSubgrouped();
    const members = [
      makeAthlete('a1', 'Alice', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_a' } }),
      makeAthlete('a2', 'Bea', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_a' } }),
      makeAthlete('b1', 'Cara', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_b' } }),
    ];

    const res = moveGroupAthleteToSubgroup(group, members, 'a1', 'sg_b', 1);
    expect(res).toEqual({
      subgroupId: 'sg_b',
      nextOrder: ['a2', 'b1', 'a1'],
      changed: true,
    });
  });

  it('moves an athlete into an empty subgroup and into unassigned', () => {
    const group = makeSubgrouped();
    const members = [
      makeAthlete('a1', 'Alice', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_a' } }),
      makeAthlete('a2', 'Bea', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_a' } }),
      makeAthlete('b1', 'Cara', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_b' } }),
    ];

    const toEmpty = moveGroupAthleteToSubgroup(group, members, 'a2', 'sg_empty', 0);
    expect(toEmpty).toEqual({
      subgroupId: 'sg_empty',
      nextOrder: ['a1', 'b1', 'a2'],
      changed: true,
    });

    const toUnassigned = moveGroupAthleteToSubgroup(group, members, 'b1', '__unassigned__', 0);
    expect(toUnassigned).toEqual({
      subgroupId: undefined,
      nextOrder: ['a1', 'a2', 'b1'],
      changed: true,
    });
  });

  it('detects no-op when dropped back in the same slot', () => {
    const group = makeSubgrouped();
    const members = [
      makeAthlete('a1', 'Alice', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_a' } }),
      makeAthlete('a2', 'Bea', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_a' } }),
    ];

    const res = moveGroupAthleteToSubgroup(group, members, 'a1', 'sg_a', 0);
    expect(res.changed).toBe(false);
    expect(res.subgroupId).toBe('sg_a');
    expect(res.nextOrder).toEqual(['a1', 'a2']);
  });

  it('atomically updates subgroupByGroup, clears music order, and removes key when unassigned', () => {
    const group = makeSubgrouped();
    const a1 = makeAthlete('a1', 'Alice', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_a' } });
    const b1 = makeAthlete('b1', 'Cara', { groupIds: ['grp_1'], subgroupByGroup: { grp_1: 'sg_b' } });
    const base = makeState({
      coachGroups: [group],
      coachAthletes: [a1, b1],
      settings: {
        ...emptyState().settings,
        coachGymnastMusicOrder: { grp_1: ['b1', 'a1'], grp_other: ['x1'] },
      },
    });

    const moved = moveCoachGroupAthlete(base, 'grp_1', 'a1', 'sg_b', ['b1', 'a1']);
    expect(moved.coachAthletes.find((a) => a.id === 'a1')?.subgroupByGroup.grp_1).toBe('sg_b');
    expect(moved.coachGroups[0].athleteOrder).toEqual(['b1', 'a1']);
    expect(moved.settings.coachGymnastMusicOrder).toEqual({ grp_other: ['x1'] });

    const unassigned = moveCoachGroupAthlete(moved, 'grp_1', 'a1', undefined, ['b1', 'a1']);
    const updatedA1 = unassigned.coachAthletes.find((a) => a.id === 'a1');
    expect('grp_1' in (updatedA1?.subgroupByGroup ?? {})).toBe(false);
  });
});
