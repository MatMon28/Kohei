import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { restoreGroupCompetitionsTraining } from '../src/context/actions';
import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
import type {
  AppState,
  CoachAthlete,
  CoachAthleteDayPlan,
  CoachAthleteRecurringPlan,
  CoachCompetition,
  CoachDayPlan,
  CoachGroup,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachRecurringPlan,
} from '../src/types';
import {
  createBackupJson,
  mergeAppStates,
  parseBackupJson,
  shouldShowBackupReminder,
} from '../src/utils/backup';
import {
  hasUnderlyingGroupTraining,
  resolveEffectiveAthleteDay,
  resolveEffectiveGroupDay,
  resolveLiveCoachRotations,
  resolveScheduleDayForGroup,
  saveCoachDayOverride,
} from '../src/utils/coachSchedule';

function createCoachState(overrides: Partial<AppState> = {}): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      id: 'coach-1',
      role: 'COACH',
      name: 'Coach Ada',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    settings: {
      theme: 'classic',
      monoHue: '#64748b',
      colorMode: 'light',
      animationStyle: 'normal',
      hapticsEnabled: false,
      weekStartsOnMonday: true,
      trainingDockButtons: [],
      visiblePrepCategories: [],
      trainingTileLayout: 'GRID',
      defaultSessionDurationMinutes: 120,
      defaultApparatusDurationMinutes: {},
      lastLogPreferences: { byApparatus: {}, byTarget: {} },
      coach: { enabledWidgets: ['timer1'], defaultBlockMinutes: 30 },
    },
    skills: [],
    learningSkills: [],
    routines: [],
    routineAttempts: [],
    vaultAttempts: [],
    skillAttempts: [],
    prepCategories: [],
    prepPlans: [],
    prepLogs: [],
    dayMeta: [],
    competitions: [],
    dayPlans: [],
    weekPlans: [],
    planTemplates: [],
    focusCounterLogs: [],
    focusChallengeLogs: [],
    coachPeople: [],
    coachCategories: [],
    coachPlaces: [{ id: 'p1', name: 'Main Hall', order: 0 }],
    coachGroups: [],
    coachAthletes: [],
    coachInjuries: [],
    coachAttendance: [],
    coachNotes: [],
    coachRecurringPlans: [],
    coachDayPlans: [],
    coachAthleteRecurringPlans: [],
    coachAthleteDayPlans: [],
    coachPlanTemplates: [],
    coachMusicTracks: [],
    coachMusicFolders: [],
    coachMusicAssignments: [],
    coachAthleteDiaries: [],
    coachCompetitions: [],
    ...overrides,
  };
}

function makeGroup(overrides: Partial<CoachGroup> = {}): CoachGroup {
  return {
    id: 'g1',
    name: 'Senior MAG',
    discipline: 'MAG',
    categoryIds: [],
    tone: 'FX',
    coachIds: ['c1'],
    defaultPlaceId: 'p1',
    trainingDays: ['mon', 'wed'],
    startTime: '17:00',
    endTime: '19:00',
    subgroups: [],
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeBlock(overrides: Partial<CoachPlannedBlock> = {}): CoachPlannedBlock {
  return {
    id: 'b1',
    kind: 'APPARATUS',
    splitBySubgroup: false,
    activity: 'FX',
    startTime: '17:00',
    endTime: '18:00',
    minutes: 60,
    ...overrides,
  };
}

function makeSession(overrides: Partial<CoachPlannedSession> = {}): CoachPlannedSession {
  return {
    id: 's1',
    groupId: 'g1',
    placeId: 'p1',
    startTime: '17:00',
    endTime: '19:00',
    name: 'Senior MAG',
    isRest: false,
    blocks: [makeBlock()],
    ...overrides,
  };
}

function makeCompetition(overrides: Partial<CoachCompetition> = {}): CoachCompetition {
  return {
    id: 'comp-1',
    groupId: 'g1',
    name: 'Regional Cup',
    date: '2026-12-21', // Monday
    competitionContext: 'INDIVIDUAL',
    participants: [{ athleteId: 'a1', status: 'COMPETING' }],
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

const MONDAY = '2026-12-21';
const TUESDAY = '2026-12-22';

describe('coach schedule competition conflict resolution', () => {
  it('suppresses recurring, override, and default training when cancelGroupTraining is true', () => {
    const group = makeGroup();
    const cancelComp = makeCompetition({ date: MONDAY, cancelGroupTraining: true });

    const recurring: CoachRecurringPlan = {
      id: 'g1:mon',
      groupId: 'g1',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession()],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const override: CoachDayPlan = {
      id: `${MONDAY}:g1`,
      date: MONDAY,
      groupId: 'g1',
      isRest: false,
      sessions: [makeSession({ id: 's-override' })],
      updatedAt: '2026-12-02T10:00:00.000Z',
    };

    expect(
      resolveEffectiveGroupDay(
        { coachRecurringPlans: [recurring], coachDayPlans: [], coachCompetitions: [cancelComp] },
        group,
        MONDAY,
      ),
    ).toEqual({ source: 'NONE', isRest: true, sessions: [] });

    expect(
      resolveEffectiveGroupDay(
        { coachRecurringPlans: [recurring], coachDayPlans: [override], coachCompetitions: [cancelComp] },
        group,
        MONDAY,
      ),
    ).toEqual({ source: 'NONE', isRest: true, sessions: [] });

    expect(
      resolveEffectiveGroupDay(
        { coachRecurringPlans: [], coachDayPlans: [], coachCompetitions: [cancelComp] },
        group,
        MONDAY,
      ),
    ).toEqual({ source: 'NONE', isRest: true, sessions: [] });
  });

  it('keeps training when cancelGroupTraining is false or undefined, or for another group/date', () => {
    const group = makeGroup();
    const recurring: CoachRecurringPlan = {
      id: 'g1:mon',
      groupId: 'g1',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession()],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };

    const nonCancel = makeCompetition({ cancelGroupTraining: false });
    const undefinedCancel = makeCompetition({ cancelGroupTraining: undefined });
    const otherGroupCancel = makeCompetition({ groupId: 'g2', cancelGroupTraining: true });
    const otherDateCancel = makeCompetition({ date: TUESDAY, cancelGroupTraining: true });

    for (const comp of [nonCancel, undefinedCancel, otherGroupCancel, otherDateCancel]) {
      const resolved = resolveEffectiveGroupDay(
        { coachRecurringPlans: [recurring], coachDayPlans: [], coachCompetitions: [comp] },
        group,
        MONDAY,
      );
      expect(resolved.source).toBe('RECURRING');
      expect(resolved.isRest).toBe(false);
      expect(resolved.sessions).toHaveLength(1);
    }

    // Backward-compatible call without coachCompetitions
    const withoutComps = resolveEffectiveGroupDay(
      { coachRecurringPlans: [recurring], coachDayPlans: [] },
      group,
      MONDAY,
    );
    expect(withoutComps.source).toBe('RECURRING');
    expect(withoutComps.isRest).toBe(false);
  });

  it('hasUnderlyingGroupTraining ignores cancelGroupTraining suppression and reports rest/off days accurately', () => {
    const group = makeGroup({ trainingDays: ['mon'] });
    const recurring: CoachRecurringPlan = {
      id: 'g1:mon',
      groupId: 'g1',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession()],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const restOverride: CoachDayPlan = {
      id: `${MONDAY}:g1`,
      date: MONDAY,
      groupId: 'g1',
      isRest: true,
      sessions: [],
      updatedAt: '2026-12-02T10:00:00.000Z',
    };

    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [recurring], coachDayPlans: [] },
        group,
        MONDAY,
      ),
    ).toBe(true);

    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [], coachDayPlans: [] },
        group,
        MONDAY,
      ),
    ).toBe(true);

    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [recurring], coachDayPlans: [restOverride] },
        group,
        MONDAY,
      ),
    ).toBe(false);

    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [recurring], coachDayPlans: [] },
        group,
        TUESDAY,
      ),
    ).toBe(false);

    const inactiveGroup = makeGroup({ trainingDays: ['mon'], archived: true, archivedAt: MONDAY });
    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [recurring], coachDayPlans: [] },
        inactiveGroup,
        MONDAY,
      ),
    ).toBe(false);

    const restRecurring: CoachRecurringPlan = {
      id: 'g1:mon',
      groupId: 'g1',
      weekday: 'mon',
      isRest: true,
      sessions: [],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [restRecurring], coachDayPlans: [] },
        group,
        MONDAY,
      ),
    ).toBe(false);

    const tuesdayOverride: CoachDayPlan = {
      id: `${TUESDAY}:g1`,
      date: TUESDAY,
      groupId: 'g1',
      isRest: false,
      sessions: [makeSession({ id: 's-tue' })],
      updatedAt: '2026-12-02T10:00:00.000Z',
    };
    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [], coachDayPlans: [tuesdayOverride] },
        group,
        TUESDAY,
      ),
    ).toBe(true);

    const emptyOverride: CoachDayPlan = {
      id: `${TUESDAY}:g1`,
      date: TUESDAY,
      groupId: 'g1',
      isRest: false,
      sessions: [],
      updatedAt: '2026-12-02T10:00:00.000Z',
    };
    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [], coachDayPlans: [emptyOverride] },
        group,
        TUESDAY,
      ),
    ).toBe(false);

    const dayScheduleGroup = makeGroup({
      trainingDays: ['mon'],
      daySchedules: {
        mon: [{ id: 'ds-1', startTime: '16:00', endTime: '18:00', name: 'Evening' }],
      },
    });
    expect(
      hasUnderlyingGroupTraining(
        { coachRecurringPlans: [], coachDayPlans: [] },
        dayScheduleGroup,
        MONDAY,
      ),
    ).toBe(true);
  });

  it('cancels group training when any same-day competition sets cancelGroupTraining, and restores when cleared', () => {
    const group = makeGroup();
    const recurring: CoachRecurringPlan = {
      id: 'g1:mon',
      groupId: 'g1',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession()],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const keepComp = makeCompetition({ id: 'c-keep', date: MONDAY, cancelGroupTraining: false });
    const cancelComp = makeCompetition({ id: 'c-cancel', date: MONDAY, cancelGroupTraining: true });

    const state = createCoachState({
      coachGroups: [group],
      coachRecurringPlans: [recurring],
      coachCompetitions: [keepComp, cancelComp],
    });

    expect(resolveEffectiveGroupDay(state, group, MONDAY)).toEqual({
      source: 'NONE',
      isRest: true,
      sessions: [],
    });

    const restored = restoreGroupCompetitionsTraining(state, group.id, MONDAY);
    expect(restored.coachCompetitions.every((c) => !c.cancelGroupTraining)).toBe(true);
    expect(resolveEffectiveGroupDay(restored, group, MONDAY).source).toBe('RECURRING');
  });

  it('preserves individual athlete overrides while suppressing group fallback on cancelled competition days', () => {
    const group = makeGroup();
    const alice: CoachAthlete = {
      id: 'a-alice',
      name: 'Alice',
      discipline: 'MAG',
      groupIds: ['g1'],
      subgroupByGroup: {},
      skillsToLearn: [],
      notes: '',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const bob: CoachAthlete = {
      id: 'a-bob',
      name: 'Bob',
      discipline: 'MAG',
      groupIds: ['g1'],
      subgroupByGroup: {},
      skillsToLearn: [],
      notes: '',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const cara: CoachAthlete = {
      id: 'a-cara',
      name: 'Cara',
      discipline: 'MAG',
      groupIds: ['g1'],
      subgroupByGroup: {},
      skillsToLearn: [],
      notes: '',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const groupRec: CoachRecurringPlan = {
      id: 'g1:mon',
      groupId: 'g1',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession({ id: 's-group' })],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const aliceOverride: CoachAthleteDayPlan = {
      id: `${MONDAY}:g1:a-alice`,
      date: MONDAY,
      groupId: 'g1',
      athleteId: 'a-alice',
      isRest: false,
      sessions: [makeSession({ id: 's-alice', blocks: [makeBlock({ id: 'b-alice', startTime: '17:00', endTime: '18:00' })] })],
      updatedAt: '2026-12-02T10:00:00.000Z',
    };
    const bobRecurring: CoachAthleteRecurringPlan = {
      id: 'g1:a-bob:mon',
      groupId: 'g1',
      athleteId: 'a-bob',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession({ id: 's-bob', blocks: [makeBlock({ id: 'b-bob', startTime: '18:00', endTime: '19:00' })] })],
      updatedAt: '2026-12-02T10:00:00.000Z',
    };
    const cancelComp = makeCompetition({ date: MONDAY, cancelGroupTraining: true });

    const state = {
      coachAthletes: [alice, bob, cara],
      coachRecurringPlans: [groupRec],
      coachDayPlans: [],
      coachAthleteDayPlans: [aliceOverride],
      coachAthleteRecurringPlans: [bobRecurring],
      coachCompetitions: [cancelComp],
    };

    expect(resolveEffectiveAthleteDay(state, group, 'a-alice', MONDAY).source).toBe('ATHLETE_OVERRIDE');
    expect(resolveEffectiveAthleteDay(state, group, 'a-bob', MONDAY).source).toBe('ATHLETE_RECURRING');
    expect(resolveEffectiveAthleteDay(state, group, 'a-cara', MONDAY)).toEqual({
      source: 'GROUP',
      groupSource: 'NONE',
      isRest: true,
      sessions: [],
    });

    const scheduleSessions = resolveScheduleDayForGroup(state, group, MONDAY);
    expect(scheduleSessions.map((s) => s.athleteId)).toEqual(['a-alice', 'a-bob']);
  });

  it('defaults newly added training on a non-cancelled competition day to keep training', () => {
    const group = makeGroup({ trainingDays: [] });
    const compOnOffDay = makeCompetition({ date: TUESDAY, cancelGroupTraining: false });
    const initial = createCoachState({
      coachGroups: [group],
      coachCompetitions: [compOnOffDay],
    });
    expect(resolveEffectiveGroupDay(initial, group, TUESDAY).isRest).toBe(true);

    const afterAdd = saveCoachDayOverride(initial, group.id, TUESDAY, false, [makeSession({ id: 's-added' })]);
    expect(afterAdd.coachCompetitions[0].cancelGroupTraining).toBe(false);
    expect(resolveEffectiveGroupDay(afterAdd, group, TUESDAY).sessions).toHaveLength(1);
  });

  it('resolveLiveCoachRotations and resolveScheduleDayForGroup omit cancelled training while keeping non-cancelled training', () => {
    const groupA = makeGroup({ id: 'g1', name: 'Group 1', coachIds: ['c1'] });
    const groupB = makeGroup({ id: 'g2', name: 'Group 2', coachIds: ['c1'] });
    const recA: CoachRecurringPlan = {
      id: 'g1:mon',
      groupId: 'g1',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession({ id: 's-a', groupId: 'g1', blocks: [makeBlock({ id: 'b-a' })] })],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const recB: CoachRecurringPlan = {
      id: 'g2:mon',
      groupId: 'g2',
      weekday: 'mon',
      isRest: false,
      sessions: [makeSession({ id: 's-b', groupId: 'g2', blocks: [makeBlock({ id: 'b-b' })] })],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const competitions: CoachCompetition[] = [
      makeCompetition({ id: 'c-cancel', groupId: 'g1', date: MONDAY, cancelGroupTraining: true }),
      makeCompetition({ id: 'c-keep', groupId: 'g2', date: MONDAY, cancelGroupTraining: false }),
    ];

    const state = {
      coachGroups: [groupA, groupB],
      coachRecurringPlans: [recA, recB],
      coachDayPlans: [],
      coachCompetitions: competitions,
      coachAthletes: [],
      coachAthleteRecurringPlans: [],
      coachAthleteDayPlans: [],
    };

    const rotations = resolveLiveCoachRotations(state, MONDAY, 17 * 60 + 30);
    expect(rotations.map((r) => r.group.id)).toEqual(['g2']);
    expect(rotations[0].currentBlock?.id).toBe('b-b');

    const myRotations = resolveLiveCoachRotations(state, MONDAY, 17 * 60 + 30, 'c1');
    expect(myRotations.map((r) => r.group.id)).toEqual(['g2']);

    expect(resolveScheduleDayForGroup(state, groupA, MONDAY)).toEqual([]);
    const groupBSessions = resolveScheduleDayForGroup(state, groupB, MONDAY);
    expect(groupBSessions).toHaveLength(1);
    expect(groupBSessions[0].session.id).toBe('s-b');
  });
});

describe('coachCompetitions backup validation, reminders, and merge', () => {
  it('round-trips valid coachCompetitions and drops malformed entries missing groupId, date, or participants', () => {
    const valid = makeCompetition({ id: 'valid-1', cancelGroupTraining: true });
    const state = createCoachState({ coachCompetitions: [valid] });

    const roundTrip = parseBackupJson(createBackupJson(state));
    expect(roundTrip.ok).toBe(true);
    if (!roundTrip.ok) return;
    expect(roundTrip.state.coachCompetitions).toEqual([valid]);
    expect(roundTrip.droppedRecords).toBe(0);

    const parsedRaw = JSON.parse(createBackupJson(state)) as Record<string, unknown>;
    delete parsedRaw.checksum;
    const rawState = parsedRaw.state as Record<string, unknown>;
    rawState.coachCompetitions = [
      valid,
      { id: '', groupId: 'g1', date: MONDAY, participants: [] },
      { id: 'bad-group', groupId: '', date: MONDAY, participants: [] },
      { id: 'bad-date', groupId: 'g1', participants: [] },
      { id: 'bad-parts', groupId: 'g1', date: MONDAY, participants: 'nope' },
    ];
    delete parsedRaw.accounts;

    const sanitized = parseBackupJson(JSON.stringify(parsedRaw));
    expect(sanitized.ok).toBe(true);
    if (!sanitized.ok) return;
    expect(sanitized.state.coachCompetitions).toEqual([valid]);
    expect(sanitized.droppedRecords).toBe(4);
  });

  it('migrates v17 state to v18 and parses the frozen backup-v18.json fixture', () => {
    const v17 = createCoachState({ schemaVersion: 17 });
    const legacyState = { ...v17 } as Partial<AppState>;
    delete legacyState.coachCompetitions;

    const migrated = migrate(legacyState as AppState, 17);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated.coachCompetitions).toEqual([]);

    const fixturePath = path.resolve(__dirname, 'fixtures/backup-v18.json');
    const fixtureJson = fs.readFileSync(fixturePath, 'utf8');
    const parsed = parseBackupJson(fixtureJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(parsed.state.coachCompetitions).toHaveLength(1);
    expect(parsed.state.coachCompetitions[0].cancelGroupTraining).toBe(true);
  });

  it('merges coachCompetitions by id respecting priority', () => {
    const sharedLocal = makeCompetition({ id: 'c1', name: 'Local Meet', cancelGroupTraining: false });
    const sharedBackup = makeCompetition({ id: 'c1', name: 'Backup Meet', cancelGroupTraining: true });
    const onlyLocal = makeCompetition({ id: 'c2', name: 'Local Only' });
    const onlyBackup = makeCompetition({ id: 'c3', name: 'Backup Only' });

    const local = createCoachState({ coachCompetitions: [sharedLocal, onlyLocal] });
    const incoming = createCoachState({ coachCompetitions: [sharedBackup, onlyBackup] });

    const deviceWins = mergeAppStates(local, incoming, 'device');
    expect(deviceWins.coachCompetitions.map((c) => c.id).sort()).toEqual(['c1', 'c2', 'c3']);
    expect(deviceWins.coachCompetitions.find((c) => c.id === 'c1')?.name).toBe('Local Meet');

    const backupWins = mergeAppStates(local, incoming, 'backup');
    expect(backupWins.coachCompetitions.map((c) => c.id).sort()).toEqual(['c1', 'c2', 'c3']);
    expect(backupWins.coachCompetitions.find((c) => c.id === 'c1')?.name).toBe('Backup Meet');
    expect(backupWins.coachCompetitions.find((c) => c.id === 'c1')?.cancelGroupTraining).toBe(true);
  });

  it('counts coachCompetitions toward backup reminders', () => {
    const state = createCoachState({
      coachCompetitions: [makeCompetition({ date: '2026-12-01' })],
    });
    const nowMs = Date.parse('2026-12-20T12:00:00.000Z');
    expect(shouldShowBackupReminder(state, false, nowMs)).toBe(true);
  });
});
