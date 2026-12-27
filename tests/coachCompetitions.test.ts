import { describe, expect, it } from 'vitest';
import {
  countDeletableRecords,
  cycleCoachCompetitionParticipantStatus,
  deleteCategoriesForRole,
  deleteCoachAthlete,
  deleteCoachCompetition,
  deleteCoachGroup,
  deleteDataSubsections,
  removeCoachCompetitionParticipant,
  restoreCoachCompetition,
  restoreGroupCompetitionsTraining,
  upsertCoachCompetition,
} from '../src/context/actions';
import { emptyState } from '../src/context/appStorage';
import {
  restoreCoachAthleteBundle,
  restoreCoachGroupBundle,
  snapshotCoachAthleteDelete,
  snapshotCoachGroupDelete,
} from '../src/context/coachUndoActions';
import type { AppState, CoachAthlete, CoachCompetition, CoachGroup } from '../src/types';
import {
  formatCoachCompetitionCountdown,
  nextCoachCompetitionStatus,
  partitionCoachCompetitions,
  type CoachCompetitionCountdownLabels,
} from '../src/utils/coachCompetitions';

const COUNTDOWN_LABELS: CoachCompetitionCountdownLabels = {
  today: 'Today',
  daysLeftOne: '1 day',
  daysLeft: '{n} days',
  weeksShort: '{w}w',
  weeksDaysShort: '{w}w {d}d',
};

function makeGroup(overrides: Partial<CoachGroup> = {}): CoachGroup {
  return {
    id: 'g1',
    name: 'Senior MAG',
    discipline: 'MAG',
    categoryIds: [],
    tone: 'INDIGO',
    coachIds: [],
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '17:00',
    endTime: '19:30',
    subgroups: [],
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeAthlete(overrides: Partial<CoachAthlete> = {}): CoachAthlete {
  return {
    id: 'a1',
    name: 'Marco',
    discipline: 'MAG',
    groupIds: ['g1'],
    subgroupByGroup: {},
    skillsToLearn: [],
    notes: '',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeCompetition(overrides: Partial<CoachCompetition> = {}): CoachCompetition {
  return {
    id: 'c1',
    groupId: 'g1',
    name: 'Regional Open',
    date: '2026-12-20',
    competitionContext: 'INDIVIDUAL',
    participants: [
      { athleteId: 'a1', status: 'COMPETING' },
      { athleteId: 'a2', status: 'RESERVE' },
    ],
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    ...emptyState(),
    ...overrides,
  };
}

describe('coachCompetitions helpers', () => {
  it('cycles participant status COMPETING -> MAYBE -> RESERVE -> COMPETING', () => {
    expect(nextCoachCompetitionStatus('COMPETING')).toBe('MAYBE');
    expect(nextCoachCompetitionStatus('MAYBE')).toBe('RESERVE');
    expect(nextCoachCompetitionStatus('RESERVE')).toBe('COMPETING');
  });

  it('partitions competitions into sorted upcoming and past lists for a group', () => {
    const comps: CoachCompetition[] = [
      makeCompetition({ id: 'past-old', date: '2026-11-01', name: 'Autumn Cup' }),
      makeCompetition({ id: 'past-new-b', date: '2026-12-09', name: 'Zulu Test' }),
      makeCompetition({ id: 'past-new-a', date: '2026-12-09', name: 'Alpha Test' }),
      makeCompetition({ id: 'today', date: '2026-12-10', name: 'Today Meet' }),
      makeCompetition({ id: 'up-b', date: '2026-12-20', name: 'Beta Meet' }),
      makeCompetition({ id: 'up-a', date: '2026-12-20', name: 'Alpha Meet' }),
      makeCompetition({ id: 'other-group', groupId: 'g2', date: '2026-12-15', name: 'Other Group' }),
    ];

    const { upcoming, past } = partitionCoachCompetitions(comps, 'g1', '2026-12-10');
    expect(upcoming.map((c) => c.id)).toEqual(['today', 'up-a', 'up-b']);
    expect(past.map((c) => c.id)).toEqual(['past-new-a', 'past-new-b', 'past-old']);
  });

  it('formats plain countdown strings without an "in" prefix', () => {
    expect(formatCoachCompetitionCountdown('2026-12-10', '2026-12-10', COUNTDOWN_LABELS)).toBe('Today');
    expect(formatCoachCompetitionCountdown('2026-12-11', '2026-12-10', COUNTDOWN_LABELS)).toBe('1 day');
    expect(formatCoachCompetitionCountdown('2026-12-15', '2026-12-10', COUNTDOWN_LABELS)).toBe('5 days');
    expect(formatCoachCompetitionCountdown('2026-12-24', '2026-12-10', COUNTDOWN_LABELS)).toBe('14 days · 2w');
    expect(formatCoachCompetitionCountdown('2026-12-27', '2026-12-10', COUNTDOWN_LABELS)).toBe('17 days · 2w 3d');
    expect(formatCoachCompetitionCountdown('2026-12-09', '2026-12-10', COUNTDOWN_LABELS)).toBeNull();

    const futureText = formatCoachCompetitionCountdown('2026-12-15', '2026-12-10', COUNTDOWN_LABELS);
    expect(futureText?.toLowerCase().startsWith('in ')).toBe(false);
  });
});

describe('coach competition actions', () => {
  it('supports upsert, delete, and idempotent restore', () => {
    const comp = makeCompetition();
    let state = upsertCoachCompetition(makeState(), comp);
    expect(state.coachCompetitions).toEqual([comp]);

    const updated = { ...comp, name: 'Regional Finals', location: 'Milan' };
    state = upsertCoachCompetition(state, updated);
    expect(state.coachCompetitions).toEqual([updated]);

    state = deleteCoachCompetition(state, comp.id);
    expect(state.coachCompetitions).toEqual([]);

    state = restoreCoachCompetition(state, updated);
    expect(state.coachCompetitions).toEqual([updated]);

    const afterDuplicateRestore = restoreCoachCompetition(state, updated);
    expect(afterDuplicateRestore.coachCompetitions).toHaveLength(1);
  });

  it('cycles participant status and bumps updatedAt, no-oping when missing', () => {
    const comp = makeCompetition({ updatedAt: '2026-12-01T00:00:00.000Z' });
    const other = makeCompetition({ id: 'c2', updatedAt: '2026-12-01T00:00:00.000Z' });
    const state = makeState({ coachCompetitions: [comp, other] });

    expect(cycleCoachCompetitionParticipantStatus(state, 'missing', 'a1')).toBe(state);
    expect(cycleCoachCompetitionParticipantStatus(state, 'c1', 'missing')).toBe(state);

    const once = cycleCoachCompetitionParticipantStatus(state, 'c1', 'a1');
    expect(once.coachCompetitions[0].participants).toEqual([
      { athleteId: 'a1', status: 'MAYBE' },
      { athleteId: 'a2', status: 'RESERVE' },
    ]);
    expect(once.coachCompetitions[0].updatedAt).not.toBe(comp.updatedAt);
    expect(once.coachCompetitions[1]).toBe(other);

    const twice = cycleCoachCompetitionParticipantStatus(once, 'c1', 'a1');
    expect(twice.coachCompetitions[0].participants[0].status).toBe('RESERVE');
  });

  it('removes a participant and bumps updatedAt, no-oping when missing', () => {
    const comp = makeCompetition({ updatedAt: '2026-12-01T00:00:00.000Z' });
    const state = makeState({ coachCompetitions: [comp] });

    expect(removeCoachCompetitionParticipant(state, 'missing', 'a1')).toBe(state);
    expect(removeCoachCompetitionParticipant(state, 'c1', 'missing')).toBe(state);

    const next = removeCoachCompetitionParticipant(state, 'c1', 'a1');
    expect(next.coachCompetitions[0].participants).toEqual([{ athleteId: 'a2', status: 'RESERVE' }]);
    expect(next.coachCompetitions[0].updatedAt).not.toBe(comp.updatedAt);
  });

  it('restores group training for matching cancelling competitions on a date', () => {
    const matching = makeCompetition({
      id: 'c-match',
      groupId: 'g1',
      date: '2026-12-20',
      cancelGroupTraining: true,
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const notCancelling = makeCompetition({
      id: 'c-false',
      groupId: 'g1',
      date: '2026-12-20',
      cancelGroupTraining: false,
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const otherDate = makeCompetition({
      id: 'c-date',
      groupId: 'g1',
      date: '2026-12-21',
      cancelGroupTraining: true,
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const otherGroup = makeCompetition({
      id: 'c-group',
      groupId: 'g2',
      date: '2026-12-20',
      cancelGroupTraining: true,
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    const state = makeState({
      coachCompetitions: [matching, notCancelling, otherDate, otherGroup],
    });

    const next = restoreGroupCompetitionsTraining(state, 'g1', '2026-12-20');
    expect(next.coachCompetitions[0].cancelGroupTraining).toBe(false);
    expect(next.coachCompetitions[0].updatedAt).not.toBe(matching.updatedAt);
    expect(next.coachCompetitions[1]).toBe(notCancelling);
    expect(next.coachCompetitions[2]).toBe(otherDate);
    expect(next.coachCompetitions[3]).toBe(otherGroup);

    expect(restoreGroupCompetitionsTraining(next, 'g1', '2026-12-20')).toBe(next);
  });
});

describe('delete cascades and undo bundles', () => {
  it('cascades group deletion to competitions and restores them via undo bundle', () => {
    const g1 = makeGroup({ id: 'g1' });
    const g2 = makeGroup({ id: 'g2' });
    const c1 = makeCompetition({ id: 'c1', groupId: 'g1' });
    const c2 = makeCompetition({ id: 'c2', groupId: 'g2' });
    const state = makeState({
      coachGroups: [g1, g2],
      coachCompetitions: [c1, c2],
    });

    const snap = snapshotCoachGroupDelete(state, 'g1');
    expect(snap).not.toBeNull();
    expect(snap?.competitions).toEqual([c1]);

    const afterDelete = deleteCoachGroup(state, 'g1');
    expect(afterDelete.coachCompetitions).toEqual([c2]);

    const restored = restoreCoachGroupBundle(afterDelete, snap!);
    expect(restored.coachCompetitions).toEqual([c2, c1]);
  });

  it('strips deleted athlete from competitions, preserves unaffected refs, and restores via undo bundle', () => {
    const a1 = makeAthlete({ id: 'a1' });
    const a2 = makeAthlete({ id: 'a2' });
    const affected = makeCompetition({
      id: 'c-affected',
      participants: [
        { athleteId: 'a1', status: 'MAYBE' },
        { athleteId: 'a2', status: 'COMPETING' },
      ],
    });
    const unaffected = makeCompetition({
      id: 'c-unaffected',
      participants: [{ athleteId: 'a2', status: 'RESERVE' }],
    });
    const state = makeState({
      coachAthletes: [a1, a2],
      coachCompetitions: [affected, unaffected],
    });

    const snap = snapshotCoachAthleteDelete(state, 'a1');
    expect(snap).not.toBeNull();
    expect(snap?.competitionParticipants).toEqual([
      { competitionId: 'c-affected', participant: { athleteId: 'a1', status: 'MAYBE' } },
    ]);

    const afterDelete = deleteCoachAthlete(state, 'a1');
    expect(afterDelete.coachCompetitions[0].participants).toEqual([{ athleteId: 'a2', status: 'COMPETING' }]);
    expect(afterDelete.coachCompetitions[1]).toBe(unaffected);

    const restored = restoreCoachAthleteBundle(afterDelete, snap!);
    expect(restored.coachCompetitions[0].participants).toEqual([
      { athleteId: 'a2', status: 'COMPETING' },
      { athleteId: 'a1', status: 'MAYBE' },
    ]);
    expect(restored.coachCompetitions[1]).toBe(unaffected);

    const restoredTwice = restoreCoachAthleteBundle(restored, snap!);
    expect(restoredTwice.coachCompetitions[0].participants).toHaveLength(2);
  });
});

describe('selective data deletion for coach competitions', () => {
  it('exposes competitions in COACH delete categories and counts both gymnast and coach meets', () => {
    expect(deleteCategoriesForRole('COACH').has('competitions')).toBe(true);

    const state = makeState({
      competitions: [
        {
          id: 'gm1',
          name: 'Gymnast Meet',
          date: '2026-12-10',
          discipline: 'MAG',
          category: 'JUNIOR',
          competitionContext: 'INDIVIDUAL',
          events: [],
          allAroundTotal: 0,
        },
      ],
      coachCompetitions: [
        makeCompetition({ id: 'cc-in', date: '2026-12-12' }),
        makeCompetition({ id: 'cc-out', date: '2026-12-25' }),
      ],
    });

    expect(countDeletableRecords(state).competitions).toBe(3);
    expect(countDeletableRecords(state, { from: '2026-12-01', to: '2026-12-15' }).competitions).toBe(2);
  });

  it('deletes coachCompetitions by competitions category (with/without range) and full coachRoster clear', () => {
    const cIn = makeCompetition({ id: 'cc-in', date: '2026-12-12' });
    const cOut = makeCompetition({ id: 'cc-out', date: '2026-12-25' });
    const state = makeState({
      coachGroups: [makeGroup()],
      coachCompetitions: [cIn, cOut],
    });

    const ranged = deleteDataSubsections(
      state,
      { competitions: true },
      { from: '2026-12-01', to: '2026-12-15' },
    );
    expect(ranged.coachCompetitions).toEqual([cOut]);

    const allCompetitions = deleteDataSubsections(state, { competitions: true });
    expect(allCompetitions.coachCompetitions).toEqual([]);

    const rosterRanged = deleteDataSubsections(
      state,
      { coachRoster: true },
      { from: '2026-12-01', to: '2026-12-15' },
    );
    expect(rosterRanged.coachCompetitions).toEqual([cIn, cOut]);

    const rosterAll = deleteDataSubsections(state, { coachRoster: true });
    expect(rosterAll.coachCompetitions).toEqual([]);
  });
});
