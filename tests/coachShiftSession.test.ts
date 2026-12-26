import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import type { CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../src/types';
import {
  moveCoachSessionToDay,
  resolveEffectiveGroupDay,
  saveCoachDayOverride,
  saveCoachRecurringDay,
} from '../src/utils/coachSchedule';

function makeGroup(): CoachGroup {
  return {
    id: 'grp_1',
    name: 'Senior MAG',
    discipline: 'MAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: ['coach_1'],
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [],
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function makeBlock(overrides: Partial<CoachPlannedBlock> = {}): CoachPlannedBlock {
  return {
    id: 'blk_1',
    kind: 'APPARATUS',
    startTime: '16:00',
    endTime: '17:00',
    minutes: 60,
    splitBySubgroup: false,
    activity: 'FX',
    ...overrides,
  };
}

function makeSession(overrides: Partial<CoachPlannedSession> = {}): CoachPlannedSession {
  return {
    id: 'ses_1',
    groupId: 'grp_1',
    startTime: '16:00',
    endTime: '18:00',
    name: 'Main Session',
    isRest: false,
    blocks: [
      makeBlock({ id: 'blk_1', startTime: '16:00', endTime: '17:00', minutes: 60, activity: 'FX' }),
      makeBlock({ id: 'blk_2', startTime: '17:00', endTime: '18:00', minutes: 60, activity: 'PH' }),
    ],
    ...overrides,
  };
}

describe('moveCoachSessionToDay', () => {
  it('moves the only session from a recurring day to a free day, marks source as Rest, and preserves recurring plans', () => {
    const group = makeGroup();
    const session = makeSession();
    let state = { ...emptyState(), coachGroups: [group] };
    state = saveCoachRecurringDay(state, group.id, 'mon', false, [session], '2026-12-07');
    const recurringSnapshot = structuredClone(state.coachRecurringPlans);

    const next = moveCoachSessionToDay(state, group, '2026-12-07', session.id, '2026-12-08');

    // Source day is now a Rest override
    const fromResolved = resolveEffectiveGroupDay(next, group, '2026-12-07');
    expect(fromResolved.isRest).toBe(true);
    expect(fromResolved.sessions).toHaveLength(0);

    // Target day has the moved session with fresh IDs
    const toResolved = resolveEffectiveGroupDay(next, group, '2026-12-08');
    expect(toResolved.isRest).toBe(false);
    expect(toResolved.sessions).toHaveLength(1);
    expect(toResolved.sessions[0].id).not.toBe(session.id);
    expect(toResolved.sessions[0].blocks).toHaveLength(2);
    expect(toResolved.sessions[0].blocks[0].id).not.toBe(session.blocks[0].id);
    expect(toResolved.sessions[0].startTime).toBe('16:00');
    expect(toResolved.sessions[0].endTime).toBe('18:00');

    // Recurring plans remain completely untouched
    expect(next.coachRecurringPlans).toEqual(recurringSnapshot);
  });

  it('shifts session bounds and every block when deltaMinutes is non-zero and clamps within 00:00..24:00', () => {
    const group = makeGroup();
    const session = makeSession({
      startTime: '22:00',
      endTime: '23:30',
      blocks: [
        makeBlock({ id: 'blk_a', startTime: '22:00', endTime: '22:45', minutes: 45 }),
        makeBlock({ id: 'blk_b', startTime: '22:45', endTime: '23:30', minutes: 45 }),
      ],
    });
    let state = { ...emptyState(), coachGroups: [group] };
    state = saveCoachDayOverride(state, group.id, '2026-12-07', false, [session]);

    // +60 should clamp to +30 so endTime hits 24:00
    const next = moveCoachSessionToDay(state, group, '2026-12-07', session.id, '2026-12-08', 60);
    const moved = resolveEffectiveGroupDay(next, group, '2026-12-08').sessions[0];
    expect(moved.startTime).toBe('22:30');
    expect(moved.endTime).toBe('24:00');
    expect(moved.blocks[0].startTime).toBe('22:30');
    expect(moved.blocks[0].endTime).toBe('23:15');
    expect(moved.blocks[1].startTime).toBe('23:15');
    expect(moved.blocks[1].endTime).toBe('24:00');

    // -1500 should clamp to -1320 so startTime hits 00:00
    const earlier = moveCoachSessionToDay(state, group, '2026-12-07', session.id, '2026-12-09', -1500);
    const movedEarly = resolveEffectiveGroupDay(earlier, group, '2026-12-09').sessions[0];
    expect(movedEarly.startTime).toBe('00:00');
    expect(movedEarly.endTime).toBe('01:30');
    expect(movedEarly.blocks[0].startTime).toBe('00:00');
    expect(movedEarly.blocks[0].endTime).toBe('00:45');
    expect(movedEarly.blocks[1].startTime).toBe('00:45');
    expect(movedEarly.blocks[1].endTime).toBe('01:30');
  });

  it('replaces an existing target day session when replaceTarget is true', () => {
    const group = makeGroup();
    const sourceSession = makeSession({
      id: 'ses_src',
      name: 'Source Session',
      blocks: [makeBlock({ id: 'blk_src', activity: 'VT' })],
    });
    const targetSession = makeSession({
      id: 'ses_tgt',
      name: 'Existing Target',
      blocks: [makeBlock({ id: 'blk_tgt', activity: 'SR' })],
    });
    let state = { ...emptyState(), coachGroups: [group] };
    state = saveCoachDayOverride(state, group.id, '2026-12-07', false, [sourceSession]);
    state = saveCoachDayOverride(state, group.id, '2026-12-09', false, [targetSession]);

    const next = moveCoachSessionToDay(state, group, '2026-12-07', sourceSession.id, '2026-12-09', 0, true);
    const toResolved = resolveEffectiveGroupDay(next, group, '2026-12-09');
    expect(toResolved.isRest).toBe(false);
    expect(toResolved.sessions).toHaveLength(1);
    expect(toResolved.sessions[0].name).toBe('Source Session');
    expect(toResolved.sessions[0].blocks[0].activity).toBe('VT');
  });

  it('keeps the source day non-rest with the remaining session when moving one session off a 2-session day', () => {
    const group = makeGroup();
    const morning = makeSession({
      id: 'ses_am',
      name: 'Morning',
      startTime: '09:00',
      endTime: '11:00',
      blocks: [makeBlock({ id: 'blk_am', startTime: '09:00', endTime: '11:00', minutes: 120, activity: 'FX' })],
    });
    const afternoon = makeSession({
      id: 'ses_pm',
      name: 'Afternoon',
      startTime: '16:00',
      endTime: '18:00',
      blocks: [makeBlock({ id: 'blk_pm', startTime: '16:00', endTime: '18:00', minutes: 120, activity: 'HB' })],
    });
    let state = { ...emptyState(), coachGroups: [group] };
    state = saveCoachDayOverride(state, group.id, '2026-12-07', false, [morning, afternoon]);

    const next = moveCoachSessionToDay(state, group, '2026-12-07', morning.id, '2026-12-08');
    const fromResolved = resolveEffectiveGroupDay(next, group, '2026-12-07');
    expect(fromResolved.isRest).toBe(false);
    expect(fromResolved.sessions).toHaveLength(1);
    expect(fromResolved.sessions[0].id).toBe('ses_pm');

    const toResolved = resolveEffectiveGroupDay(next, group, '2026-12-08');
    expect(toResolved.isRest).toBe(false);
    expect(toResolved.sessions).toHaveLength(1);
    expect(toResolved.sessions[0].name).toBe('Morning');
  });

  it('returns the state unchanged when toDate equals fromDate', () => {
    const group = makeGroup();
    const session = makeSession();
    let state = { ...emptyState(), coachGroups: [group] };
    state = saveCoachDayOverride(state, group.id, '2026-12-07', false, [session]);

    const next = moveCoachSessionToDay(state, group, '2026-12-07', session.id, '2026-12-07', 30);
    expect(next).toBe(state);
  });
});
