import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { setCoachHourOverride } from '../src/context/actions';
import type { CoachGroup, CoachPerson, CoachRecurringPlan } from '../src/types';
import { computeCoachDayHours, computeCoachRangeHours, mergeMinuteIntervals, parseHourOverride } from '../src/utils/coachHours';

describe('Coach auto-calculated gym hours & overrides', () => {
  const c1: CoachPerson = {
    id: 'c1',
    name: 'Head Coach',
    initials: 'HC',
    role: 'Head Coach',
    tone: 'FX',
    isMe: true,
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  const c2: CoachPerson = {
    id: 'c2',
    name: 'Assistant',
    initials: 'AC',
    role: 'Assistant',
    tone: 'UB',
    isMe: false,
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  const grp: CoachGroup = {
    id: 'g1',
    name: 'MAG',
    discipline: 'MAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: ['c1'],
    trainingDays: ['mon'],
    startTime: '16:00',
    endTime: '19:00',
    subgroups: [{ id: 'sg1', name: 'A', short: 'A', defaultCoachId: 'c1' }],
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  it('parses decimal and range hour overrides and merges overlapping intervals', () => {
    expect(parseHourOverride('3.5')).toBe(3.5);
    expect(parseHourOverride('2,25')).toBe(2.25);
    expect(parseHourOverride('16:00-19:30')).toBe(3.5);
    expect(parseHourOverride('bad')).toBeNull();
    // Overlapping [16:00-18:00] and [17:00-19:00] = 180 min (3h), not 4h
    expect(mergeMinuteIntervals([[960, 1080], [1020, 1140]])).toBe(180);
  });

  it('calculates auto hours from groups + block overrides, and respects manual overrides + reset', () => {
    const rec: CoachRecurringPlan = {
      id: 'g1:mon',
      groupId: 'g1',
      weekday: 'mon',
      isRest: false,
      sessions: [
        {
          id: 's1',
          groupId: 'g1',
          startTime: '16:00',
          endTime: '19:00',
          name: 'MAG',
          isRest: false,
          blocks: [
            {
              id: 'b1',
              kind: 'APPARATUS',
              startTime: '16:00',
              endTime: '17:30',
              minutes: 90,
              splitBySubgroup: false,
              activity: 'FX',
              coachIdOverride: 'c2', // assistant covers first 1.5h instead of c1
            },
            {
              id: 'b2',
              kind: 'APPARATUS',
              startTime: '17:30',
              endTime: '19:00',
              minutes: 90,
              splitBySubgroup: false,
              activity: 'PB',
            },
          ],
        },
      ],
      updatedAt: '2026-12-01T10:00:00.000Z',
    };

    let state = {
      ...emptyState(),
      coachPeople: [c1, c2],
      coachGroups: [grp],
      coachRecurringPlans: [rec],
    };

    // 2026-12-07 is a Monday
    expect(computeCoachDayHours(state, 'c1', '2026-12-07')).toEqual({ hours: 1.5, source: 'AUTO' });
    expect(computeCoachDayHours(state, 'c2', '2026-12-07')).toEqual({ hours: 1.5, source: 'AUTO' });

    // Manual weekday override
    state = setCoachHourOverride(state, 'c1', 'mon', '16:00-20:00');
    expect(computeCoachDayHours(state, 'c1', '2026-12-07')).toEqual({
      hours: 4,
      source: 'MANUAL_WEEKDAY',
      raw: '16:00-20:00',
    });

    const range = computeCoachRangeHours(state, 'c1', ['2026-12-07', '2026-12-08']);
    expect(range.totalHours).toBe(4);
    expect(range.hasManualOverride).toBe(true);

    // Reset to Auto
    state = setCoachHourOverride(state, 'c1', 'mon', undefined);
    expect(computeCoachDayHours(state, 'c1', '2026-12-07')).toEqual({ hours: 1.5, source: 'AUTO' });
  });
});
