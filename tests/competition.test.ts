import { describe, expect, it } from 'vitest';
import { computeDisciplinePersonalBests } from '../src/components/competition/EventScoreGrid';
import type { Apparatus, Competition, CompetitionEvent, Routine } from '../src/types';
import type { AttemptIndex, UAttempt } from '../src/utils/attempts';
import { diffDays } from '../src/utils/dates';
import {
  computeCompetitionEventTracking,
  getCompetitionCountdown,
  hasCompetitionScores,
  sortCompetitionsForDisplay,
} from '../src/utils/itemStats';

function makeEvent(overrides: Partial<CompetitionEvent> = {}): CompetitionEvent {
  return {
    apparatus: 'FX',
    fallCount: 0,
    routineMode: 'NONE',
    skillOverrides: [],
    ...overrides,
  };
}

function makeCompetition(overrides: Partial<Competition> = {}): Competition {
  return {
    id: 'meet-1',
    name: 'Regional Cup',
    date: '2026-06-20',
    discipline: 'WAG',
    category: 'SENIOR',
    competitionContext: 'INDIVIDUAL',
    events: [],
    allAroundTotal: 0,
    ...overrides,
  };
}

function makeRoutine(overrides: Partial<Routine> = {}): Routine {
  return {
    id: 'r-fx',
    name: 'Floor Competition',
    discipline: 'WAG',
    category: 'SENIOR',
    apparatus: 'FX',
    isVault: false,
    slots: [],
    notes: '',
    isArchived: false,
    updatedAt: '2026-05-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeAttempt(overrides: Partial<UAttempt> = {}): UAttempt {
  return {
    kind: 'routine',
    id: 'a-1',
    date: '2026-05-20',
    loggedAt: '2026-05-20T16:00:00.000Z',
    apparatus: 'FX',
    targetId: 'r-fx',
    routineType: 'FULL',
    nailed: true,
    scorable: true,
    ...overrides,
  };
}

function buildAttemptIndex(all: UAttempt[]): AttemptIndex {
  const byDate = new Map<string, UAttempt[]>();
  const byApparatus = new Map<Apparatus, UAttempt[]>();
  const byTargetId = new Map<string, UAttempt[]>();
  const lastLoggedByTarget = new Map<string, string>();
  const loggedDates = new Set<string>();

  for (const a of all) {
    loggedDates.add(a.date);
    const dList = byDate.get(a.date) ?? [];
    dList.push(a);
    byDate.set(a.date, dList);

    const apList = byApparatus.get(a.apparatus) ?? [];
    apList.push(a);
    byApparatus.set(a.apparatus, apList);

    if (a.targetId) {
      const tList = byTargetId.get(a.targetId) ?? [];
      tList.push(a);
      byTargetId.set(a.targetId, tList);
      lastLoggedByTarget.set(a.targetId, a.loggedAt);
    }
  }

  return { all, byDate, byApparatus, byTargetId, lastLoggedByTarget, loggedDates };
}

describe('diffDays', () => {
  it('returns 0 for the same day', () => {
    expect(diffDays('2026-05-10', '2026-05-10')).toBe(0);
  });

  it('returns positive and negative signed differences', () => {
    expect(diffDays('2026-05-10', '2026-05-24')).toBe(14);
    expect(diffDays('2026-05-24', '2026-05-10')).toBe(-14);
  });

  it('is DST-safe across spring and fall transitions', () => {
    expect(diffDays('2026-03-28', '2026-03-30')).toBe(2);
    expect(diffDays('2026-10-24', '2026-10-26')).toBe(2);
    expect(diffDays('2026-03-07', '2026-03-09')).toBe(2);
    expect(diffDays('2026-10-31', '2026-11-02')).toBe(2);
  });

  it('handles leap years and non-leap years accurately', () => {
    expect(diffDays('2024-02-28', '2024-03-01')).toBe(2);
    expect(diffDays('2026-02-28', '2026-03-01')).toBe(1);
    expect(diffDays('2024-01-01', '2025-01-01')).toBe(366);
  });
});

describe('hasCompetitionScores', () => {
  it('returns false for empty events', () => {
    expect(hasCompetitionScores({ events: [] })).toBe(false);
  });

  it('returns false for upcoming events with linked routines only', () => {
    const events = [
      makeEvent({ apparatus: 'FX', routineMode: 'SAVED', routineId: 'r-fx' }),
      makeEvent({ apparatus: 'VT', routineMode: 'SAVED', vaults: [{ vaultRoutineId: 'v-1' }] }),
    ];
    expect(hasCompetitionScores({ events })).toBe(false);
  });

  it('returns true when a non-VT event has finalScore, dScore, or eScore', () => {
    expect(hasCompetitionScores({ events: [makeEvent({ finalScore: 13.2 })] })).toBe(true);
    expect(hasCompetitionScores({ events: [makeEvent({ dScore: 5.1 })] })).toBe(true);
    expect(hasCompetitionScores({ events: [makeEvent({ eScore: 8.1 })] })).toBe(true);
  });

  it('returns true for scored 1-vault and 2-vault VT events', () => {
    expect(
      hasCompetitionScores({
        events: [makeEvent({ apparatus: 'VT', vaults: [{ vaultRoutineId: 'v-1', score: 13.4 }] })],
      }),
    ).toBe(true);
    expect(
      hasCompetitionScores({
        events: [
          makeEvent({
            apparatus: 'VT',
            vaults: [{ vaultRoutineId: 'v-1' }, { vaultRoutineId: 'v-2', dScore: 4.6 }],
          }),
        ],
      }),
    ).toBe(true);
    expect(
      hasCompetitionScores({
        events: [
          makeEvent({
            apparatus: 'VT',
            vaults: [{ vaultRoutineId: 'v-1', eScore: 8.9 }],
          }),
        ],
      }),
    ).toBe(true);
  });
});

describe('getCompetitionCountdown', () => {
  it('formats upcoming exact weeks', () => {
    expect(getCompetitionCountdown('2026-06-14', '2026-05-31')).toEqual({
      phase: 'UPCOMING',
      daysLeft: 14,
      weeks: 2,
      remDays: 0,
    });
  });

  it('formats upcoming weeks and remaining days', () => {
    expect(getCompetitionCountdown('2026-06-17', '2026-05-31')).toEqual({
      phase: 'UPCOMING',
      daysLeft: 17,
      weeks: 2,
      remDays: 3,
    });
  });

  it('handles 1 day left', () => {
    expect(getCompetitionCountdown('2026-06-01', '2026-05-31')).toEqual({
      phase: 'UPCOMING',
      daysLeft: 1,
      weeks: 0,
      remDays: 1,
    });
  });

  it('handles today and past dates', () => {
    expect(getCompetitionCountdown('2026-05-31', '2026-05-31')).toEqual({
      phase: 'TODAY',
      daysLeft: 0,
      weeks: 0,
      remDays: 0,
    });
    expect(getCompetitionCountdown('2026-05-26', '2026-05-31')).toEqual({
      phase: 'PAST',
      daysLeft: -5,
      weeks: 0,
      remDays: 0,
    });
  });
});

describe('sortCompetitionsForDisplay', () => {
  it('orders soonest upcoming first, then today and most recent past first, without mutating input', () => {
    const meets = [
      makeCompetition({ id: 'past-old', name: 'Winter Classic', date: '2026-02-10' }),
      makeCompetition({ id: 'up-late-b', name: 'Beta Cup', date: '2026-07-01' }),
      makeCompetition({ id: 'up-soon', name: 'June Open', date: '2026-06-05' }),
      makeCompetition({ id: 'today', name: 'Today Meet', date: '2026-05-31' }),
      makeCompetition({ id: 'past-new', name: 'May Meet', date: '2026-05-15' }),
      makeCompetition({ id: 'up-late-a', name: 'Alpha Cup', date: '2026-07-01' }),
    ];
    const snapshot = meets.map((m) => m.id);

    const sorted = sortCompetitionsForDisplay(meets, '2026-05-31');

    expect(sorted.map((m) => m.id)).toEqual([
      'up-soon',
      'up-late-a',
      'up-late-b',
      'today',
      'past-new',
      'past-old',
    ]);
    expect(meets.map((m) => m.id)).toEqual(snapshot);
  });
});

describe('computeCompetitionEventTracking', () => {
  const today = '2026-05-31';

  it('handles an unlinked routine', () => {
    const result = computeCompetitionEventTracking(
      { date: '2026-06-15' },
      makeEvent({ apparatus: 'FX', routineMode: 'NONE' }),
      buildAttemptIndex([]),
      new Map(),
      today,
    );

    expect(result.hasLinkedRoutine).toBe(false);
    expect(result.linkedRoutineNames).toEqual([]);
    expect(result.nailed).toBe(0);
    expect(result.total).toBe(0);
    expect(result.pct).toBeNull();
    expect(result.granularity).toBe('daily');
    expect(result.buckets).toHaveLength(30);
    expect(result.series).toEqual([]);
  });

  it('handles a linked routine with 0 attempts', () => {
    const fx = makeRoutine({ id: 'r-fx', name: 'Floor Routine', apparatus: 'FX' });
    const result = computeCompetitionEventTracking(
      { date: '2026-06-15' },
      makeEvent({ apparatus: 'FX', routineMode: 'SAVED', routineId: 'r-fx' }),
      buildAttemptIndex([]),
      new Map([[fx.id, fx]]),
      today,
    );

    expect(result.hasLinkedRoutine).toBe(true);
    expect(result.linkedRoutineNames).toEqual(['Floor Routine']);
    expect(result.nailed).toBe(0);
    expect(result.total).toBe(0);
    expect(result.pct).toBeNull();
    expect(result.series).toHaveLength(1);
    expect(result.series[0].routineId).toBe('r-fx');
    expect(result.series[0].dashed).toBeUndefined();
    expect(result.series[0].values).toHaveLength(30);
    expect(result.series[0].values.every((v) => v === null)).toBe(true);
  });

  it('computes hit rate and daily series within the 30-day window', () => {
    const fx = makeRoutine({ id: 'r-fx', name: 'Floor Routine', apparatus: 'FX' });
    const index = buildAttemptIndex([
      makeAttempt({ id: 'old', date: '2026-05-01', loggedAt: '2026-05-01T10:00:00Z', nailed: false }),
      makeAttempt({ id: 'skill', kind: 'skill', date: '2026-05-20', loggedAt: '2026-05-20T10:00:00Z', nailed: false }),
      makeAttempt({ id: 'a1', date: '2026-05-20', loggedAt: '2026-05-20T11:00:00Z', nailed: true }),
      makeAttempt({ id: 'a2', date: '2026-05-20', loggedAt: '2026-05-20T12:00:00Z', nailed: false }),
      makeAttempt({ id: 'a3', date: '2026-05-31', loggedAt: '2026-05-31T10:00:00Z', nailed: true }),
    ]);

    const result = computeCompetitionEventTracking(
      { date: '2026-06-15' },
      makeEvent({ apparatus: 'FX', routineMode: 'SAVED', routineId: 'r-fx' }),
      index,
      new Map([[fx.id, fx]]),
      today,
    );

    expect(result.granularity).toBe('daily');
    expect(result.buckets[0].from).toBe('2026-05-02');
    expect(result.buckets[29].to).toBe('2026-05-31');
    expect(result.nailed).toBe(2);
    expect(result.total).toBe(3);
    expect(result.pct).toBe(67);
    const may20Idx = result.buckets.findIndex((b) => b.key === '2026-05-20');
    expect(result.series[0].values[may20Idx]).toBe(50);
    expect(result.series[0].values[29]).toBe(100);
  });

  it('caps the tracking window at meet.date for past unlogged meets', () => {
    const bb = makeRoutine({ id: 'r-bb', name: 'Beam Routine', apparatus: 'BB' });
    const index = buildAttemptIndex([
      makeAttempt({ id: 'before', apparatus: 'BB', targetId: 'r-bb', date: '2026-05-10', nailed: true }),
      makeAttempt({ id: 'after', apparatus: 'BB', targetId: 'r-bb', date: '2026-05-20', nailed: false }),
    ]);

    const result = computeCompetitionEventTracking(
      { date: '2026-05-15' },
      makeEvent({ apparatus: 'BB', routineMode: 'SAVED', routineId: 'r-bb' }),
      index,
      new Map([[bb.id, bb]]),
      today,
    );

    expect(result.buckets[result.buckets.length - 1].to).toBe('2026-05-15');
    expect(result.nailed).toBe(1);
    expect(result.total).toBe(1);
    expect(result.pct).toBe(100);
  });

  it('extends window to weekly buckets when trackingStartedAt is earlier than 30 days', () => {
    const ub = makeRoutine({ id: 'r-ub', name: 'Bars Routine', apparatus: 'UB' });
    const index = buildAttemptIndex([
      makeAttempt({ id: 'early', apparatus: 'UB', targetId: 'r-ub', date: '2026-04-20', nailed: false }),
      makeAttempt({ id: 'recent', apparatus: 'UB', targetId: 'r-ub', date: '2026-05-28', nailed: true }),
    ]);

    const result = computeCompetitionEventTracking(
      { date: '2026-06-15', trackingStartedAt: '2026-04-15' },
      makeEvent({ apparatus: 'UB', routineMode: 'SAVED', routineId: 'r-ub' }),
      index,
      new Map([[ub.id, ub]]),
      today,
    );

    expect(result.granularity).toBe('weekly');
    expect(result.buckets[0].from).toBe('2026-04-15');
    expect(result.buckets[result.buckets.length - 1].to).toBe('2026-05-31');
    expect(result.nailed).toBe(1);
    expect(result.total).toBe(2);
    expect(result.pct).toBe(50);
  });

  it('produces 2 series with combined % for 2-vault VT events', () => {
    const v1 = makeRoutine({ id: 'v-1', name: 'Yurchenko Full', apparatus: 'VT', isVault: true });
    const v2 = makeRoutine({ id: 'v-2', name: 'Tsukahara Tuck', apparatus: 'VT', isVault: true });
    const index = buildAttemptIndex([
      makeAttempt({ id: 'vt1', kind: 'vault', apparatus: 'VT', targetId: 'v-1', date: '2026-05-25', nailed: true }),
      makeAttempt({ id: 'vt2', kind: 'vault', apparatus: 'VT', targetId: 'v-1', date: '2026-05-26', nailed: true }),
      makeAttempt({ id: 'vt3', kind: 'routine', apparatus: 'VT', targetId: 'v-2', date: '2026-05-25', nailed: false }),
      makeAttempt({ id: 'vt4', kind: 'vault', apparatus: 'VT', targetId: 'v-2', date: '2026-05-27', nailed: true }),
    ]);

    const result = computeCompetitionEventTracking(
      { date: '2026-06-10' },
      makeEvent({
        apparatus: 'VT',
        routineMode: 'SAVED',
        vaults: [{ vaultRoutineId: 'v-1' }, { vaultRoutineId: 'v-2' }],
      }),
      index,
      new Map([
        [v1.id, v1],
        [v2.id, v2],
      ]),
      today,
    );

    expect(result.hasLinkedRoutine).toBe(true);
    expect(result.linkedRoutineNames).toEqual(['Yurchenko Full', 'Tsukahara Tuck']);
    expect(result.nailed).toBe(3);
    expect(result.total).toBe(4);
    expect(result.pct).toBe(75);
    expect(result.series).toHaveLength(2);
    expect(result.series[0].id).toBe('v-1');
    expect(result.series[0].dashed).toBeUndefined();
    expect(result.series[1].id).toBe('v-2');
    expect(result.series[1].dashed).toBe(true);
  });

  it('falls back to event.routineId on VT when vaults has no vaultRoutineId', () => {
    const v1 = makeRoutine({ id: 'v-fallback', name: 'Yurchenko Layout', apparatus: 'VT', isVault: true });
    const index = buildAttemptIndex([
      makeAttempt({ id: 'vf1', kind: 'vault', apparatus: 'VT', targetId: 'v-fallback', date: '2026-05-25', nailed: true }),
    ]);

    const result = computeCompetitionEventTracking(
      { date: '2026-06-10' },
      makeEvent({ apparatus: 'VT', routineMode: 'SAVED', routineId: 'v-fallback', vaults: [] }),
      index,
      new Map([[v1.id, v1]]),
      today,
    );

    expect(result.hasLinkedRoutine).toBe(true);
    expect(result.linkedRoutineNames).toEqual(['Yurchenko Layout']);
    expect(result.nailed).toBe(1);
    expect(result.total).toBe(1);
    expect(result.pct).toBe(100);
    expect(result.series).toHaveLength(1);
    expect(result.series[0].dashed).toBeUndefined();
  });

  it('treats deleted routines as unlinked', () => {
    const result = computeCompetitionEventTracking(
      { date: '2026-06-10' },
      makeEvent({ apparatus: 'FX', routineMode: 'SAVED', routineId: 'deleted-id' }),
      buildAttemptIndex([
        makeAttempt({ id: 'a1', targetId: 'deleted-id', date: '2026-05-20', nailed: true }),
      ]),
      new Map(),
      today,
    );

    expect(result.hasLinkedRoutine).toBe(false);
    expect(result.linkedRoutineNames).toEqual([]);
    expect(result.series).toEqual([]);
    expect(result.nailed).toBe(0);
    expect(result.total).toBe(0);
    expect(result.pct).toBeNull();
  });
});

describe('computeDisciplinePersonalBests', () => {
  it('ignores unlogged meets when only one scored meet exists', () => {
    const scored = makeCompetition({
      id: 'scored-1',
      date: '2026-04-10',
      events: [
        makeEvent({ apparatus: 'FX', finalScore: 13.1 }),
        makeEvent({ apparatus: 'BB', finalScore: 12.4 }),
      ],
    });
    const upcoming = makeCompetition({
      id: 'upcoming-1',
      date: '2026-07-01',
      allAroundTotal: 99,
      events: [
        makeEvent({ apparatus: 'FX', routineMode: 'SAVED', routineId: 'r-fx' }),
        makeEvent({ apparatus: 'BB', routineMode: 'SAVED', routineId: 'r-bb' }),
      ],
    });

    const result = computeDisciplinePersonalBests([scored, upcoming]);

    expect(result.bestAAMeetId).toBeNull();
    expect(result.pbByApparatus.get('FX')).toBe(13.1);
    expect(result.pbByApparatus.get('BB')).toBe(12.4);
  });

  it('computes bestAAMeetId and pbByApparatus only across scored meets', () => {
    const meetA = makeCompetition({
      id: 'scored-a',
      date: '2026-03-10',
      events: [
        makeEvent({ apparatus: 'FX', finalScore: 13.0 }),
        makeEvent({ apparatus: 'BB', finalScore: 12.8 }),
      ],
    });
    const meetB = makeCompetition({
      id: 'scored-b',
      date: '2026-05-10',
      events: [
        makeEvent({ apparatus: 'FX', finalScore: 13.4 }),
        makeEvent({ apparatus: 'BB', finalScore: 12.1 }),
      ],
    });
    const unlogged = makeCompetition({
      id: 'unlogged-past',
      date: '2026-05-20',
      allAroundTotal: 60,
      events: [makeEvent({ apparatus: 'FX', routineMode: 'SAVED', routineId: 'r-fx' })],
    });

    const result = computeDisciplinePersonalBests([meetA, meetB, unlogged]);

    expect(result.bestAAMeetId).toBe('scored-a');
    expect(result.pbByApparatus.get('FX')).toBe(13.4);
    expect(result.pbByApparatus.get('BB')).toBe(12.8);
  });

  it('returns null bestAAMeetId and empty map when no meets are scored', () => {
    const upcoming = makeCompetition({
      id: 'upcoming-only',
      date: '2026-07-01',
      events: [makeEvent({ apparatus: 'VT', routineMode: 'SAVED', vaults: [{ vaultRoutineId: 'v-1' }] })],
    });

    const result = computeDisciplinePersonalBests([upcoming]);

    expect(result.bestAAMeetId).toBeNull();
    expect(result.pbByApparatus.size).toBe(0);
  });
});
