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
  getGroupCompetitionsForDate,
  hasCompetitionCancellingTraining,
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
    expect(formatCoachCompetitionCountdown('2026-12-17', '2026-12-10', COUNTDOWN_LABELS)).toBe('7 days · 1w');
    expect(formatCoachCompetitionCountdown('2026-12-18', '2026-12-10', COUNTDOWN_LABELS)).toBe('8 days · 1w 1d');
    expect(formatCoachCompetitionCountdown('2026-12-24', '2026-12-10', COUNTDOWN_LABELS)).toBe('14 days · 2w');
    expect(formatCoachCompetitionCountdown('2026-12-27', '2026-12-10', COUNTDOWN_LABELS)).toBe('17 days · 2w 3d');
    expect(formatCoachCompetitionCountdown('2026-12-09', '2026-12-10', COUNTDOWN_LABELS)).toBeNull();

    const futureText = formatCoachCompetitionCountdown('2026-12-15', '2026-12-10', COUNTDOWN_LABELS);
    expect(futureText?.toLowerCase().startsWith('in ')).toBe(false);

    const itLabels: CoachCompetitionCountdownLabels = {
      today: 'Oggi',
      daysLeftOne: '1 giorno',
      daysLeft: '{n} giorni',
      weeksShort: '{w} sett',
      weeksDaysShort: '{w} sett {d} g',
    };
    const itFuture = formatCoachCompetitionCountdown('2026-12-15', '2026-12-10', itLabels);
    expect(itFuture).toBe('5 giorni');
    expect(itFuture?.toLowerCase().startsWith('in ')).toBe(false);
    expect(itFuture?.toLowerCase().startsWith('tra ')).toBe(false);
  });

  it('looks up and sorts competitions for a specific group and date', () => {
    expect(getGroupCompetitionsForDate(undefined, 'g1', '2026-12-20')).toEqual([]);
    expect(getGroupCompetitionsForDate([], 'g1', '2026-12-20')).toEqual([]);

    const comps: CoachCompetition[] = [
      makeCompetition({ id: 'c-z', groupId: 'g1', date: '2026-12-20', name: 'Zeta Cup' }),
      makeCompetition({ id: 'c-a2', groupId: 'g1', date: '2026-12-20', name: 'Alpha Cup' }),
      makeCompetition({ id: 'c-a1', groupId: 'g1', date: '2026-12-20', name: 'Alpha Cup' }),
      makeCompetition({ id: 'c-other-date', groupId: 'g1', date: '2026-12-21', name: 'Other Day' }),
      makeCompetition({ id: 'c-other-group', groupId: 'g2', date: '2026-12-20', name: 'Other Group' }),
    ];

    expect(getGroupCompetitionsForDate(comps, 'g1', '2026-12-20').map((c) => c.id)).toEqual([
      'c-a1',
      'c-a2',
      'c-z',
    ]);
  });

  it('detects whether any matching competition cancels group training', () => {
    expect(hasCompetitionCancellingTraining(undefined, 'g1', '2026-12-20')).toBe(false);
    expect(hasCompetitionCancellingTraining([], 'g1', '2026-12-20')).toBe(false);

    const nonCancel: CoachCompetition[] = [
      makeCompetition({ id: 'c-keep', groupId: 'g1', date: '2026-12-20', cancelGroupTraining: false }),
      makeCompetition({ id: 'c-undef', groupId: 'g1', date: '2026-12-20', cancelGroupTraining: undefined }),
      makeCompetition({ id: 'c-other-group', groupId: 'g2', date: '2026-12-20', cancelGroupTraining: true }),
      makeCompetition({ id: 'c-other-date', groupId: 'g1', date: '2026-12-21', cancelGroupTraining: true }),
    ];
    expect(hasCompetitionCancellingTraining(nonCancel, 'g1', '2026-12-20')).toBe(false);

    const mixed: CoachCompetition[] = [
      ...nonCancel,
      makeCompetition({ id: 'c-cancel', groupId: 'g1', date: '2026-12-20', cancelGroupTraining: true }),
    ];
    expect(hasCompetitionCancellingTraining(mixed, 'g1', '2026-12-20')).toBe(true);
  });

  it('handles empty lists in partitionCoachCompetitions', () => {
    expect(partitionCoachCompetitions([], 'g1', '2026-12-10')).toEqual({ upcoming: [], past: [] });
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

    const afterMissingDelete = deleteCoachCompetition(state, 'missing');
    expect(afterMissingDelete.coachCompetitions).toEqual([updated]);
  });

  it('keeps multiple competitions on the same group and date independent', () => {
    const c1 = makeCompetition({ id: 'c1', name: 'Morning Session Meet' });
    const c2 = makeCompetition({ id: 'c2', name: 'Afternoon Finals' });
    let state = upsertCoachCompetition(makeState(), c1);
    state = upsertCoachCompetition(state, c2);
    expect(state.coachCompetitions).toHaveLength(2);

    state = deleteCoachCompetition(state, 'c1');
    expect(state.coachCompetitions).toEqual([c2]);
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

    const thrice = cycleCoachCompetitionParticipantStatus(twice, 'c1', 'a1');
    expect(thrice.coachCompetitions[0].participants[0].status).toBe('COMPETING');
  });

  it('removes a participant and bumps updatedAt, no-oping when missing', () => {
    const comp = makeCompetition({ updatedAt: '2026-12-01T00:00:00.000Z' });
    const state = makeState({ coachCompetitions: [comp] });

    expect(removeCoachCompetitionParticipant(state, 'missing', 'a1')).toBe(state);
    expect(removeCoachCompetitionParticipant(state, 'c1', 'missing')).toBe(state);

    const next = removeCoachCompetitionParticipant(state, 'c1', 'a1');
    expect(next.coachCompetitions[0].participants).toEqual([{ athleteId: 'a2', status: 'RESERVE' }]);
    expect(next.coachCompetitions[0].updatedAt).not.toBe(comp.updatedAt);

    const empty = removeCoachCompetitionParticipant(next, 'c1', 'a2');
    expect(empty.coachCompetitions[0].participants).toEqual([]);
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

    const twoCancelling = makeState({
      coachCompetitions: [
        makeCompetition({ id: 'c-1', groupId: 'g1', date: '2026-12-20', cancelGroupTraining: true }),
        makeCompetition({ id: 'c-2', groupId: 'g1', date: '2026-12-20', cancelGroupTraining: true }),
      ],
    });
    const restoredBoth = restoreGroupCompetitionsTraining(twoCancelling, 'g1', '2026-12-20');
    expect(restoredBoth.coachCompetitions.every((c) => c.cancelGroupTraining === false)).toBe(true);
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
