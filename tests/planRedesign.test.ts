import { describe, expect, it } from 'vitest';
import type {
  AppState,
  CoachDayPlan,
  CoachGroup,
  CoachPerson,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachRecurringPlan,
} from '../src/types';
import { normalizeCoachSettings, normalizeSettings } from '../src/context/appStorage';
import { computeCoachDayHours } from '../src/utils/coachHours';
import {
  computeCoachSessionEndTime,
  resolveEffectiveGroupDay,
} from '../src/utils/coachSchedule';
import {
  addSplitLane,
  createSplitBlock,
  getBlockSubgroupLanes,
  joinNoteLines,
  parseNoteLines,
  removeSplitLane,
  updateSplitLane,
} from '../src/utils/coachScheduleSplit';

function makeGroup(overrides: Partial<CoachGroup> = {}): CoachGroup {
  return {
    id: 'grp-1',
    name: 'Silver',
    discipline: 'MAG',
    categoryIds: [],
    tone: 'INDIGO',
    coachIds: ['coach-1'],
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeBlock(overrides: Partial<CoachPlannedBlock> = {}): CoachPlannedBlock {
  return {
    id: 'blk-1',
    kind: 'APPARATUS',
    startTime: '16:00',
    endTime: '16:30',
    minutes: 30,
    splitBySubgroup: false,
    activity: 'FX',
    title: 'Tumbling',
    notes: 'Focus landings',
    ...overrides,
  };
}

describe('coachScheduleSplit', () => {
  it('createSplitBlock clones apparatus/prep identically across targetCount lanes for no-subgroup and permanent-subgroup groups', () => {
    const baseBlock = makeBlock({
      kind: 'PREP',
      activity: 'conditioning',
      prepPlanId: 'prep-1',
      title: 'Core Circuit',
    });

    const noSubGroup = makeGroup({ subgroups: [] });
    const split3 = createSplitBlock(baseBlock, noSubGroup, 3);
    expect(split3.splitBySubgroup).toBe(true);
    const lanes3 = getBlockSubgroupLanes(split3, noSubGroup);
    expect(lanes3.map((l) => l.id)).toEqual(['1', '2', '3']);
    expect(lanes3.map((l) => l.label)).toEqual(['#1', '#2', '#3']);
    for (const lane of lanes3) {
      expect(lane.isPermanent).toBe(false);
      expect(lane.detail).toEqual({
        kind: 'PREP',
        activity: 'conditioning',
        prepPlanId: 'prep-1',
        title: 'Core Circuit',
        notes: 'Focus landings',
      });
    }

    const permGroup = makeGroup({
      subgroups: [
        { id: 'sg-a', name: 'Junior', short: 'JR', defaultCoachId: 'c1' },
        { id: 'sg-b', name: 'Senior', short: 'SR', defaultCoachId: 'c2' },
      ],
    });
    const split4 = createSplitBlock(makeBlock({ activity: 'VT' }), permGroup, 4);
    const lanes4 = getBlockSubgroupLanes(split4, permGroup);
    expect(lanes4.map((l) => l.id)).toEqual(['sg-a', 'sg-b', '1', '2']);
    expect(lanes4[0].isPermanent).toBe(true);
    expect(lanes4[1].isPermanent).toBe(true);
    expect(lanes4[2].isPermanent).toBe(false);
    expect(lanes4[3].isPermanent).toBe(false);
    for (const lane of lanes4) {
      expect(lane.detail?.activity).toBe('VT');
    }

    const split2 = createSplitBlock(makeBlock({ activity: 'PB' }), permGroup, 2);
    expect(getBlockSubgroupLanes(split2, permGroup)).toHaveLength(2);
  });

  it('addSplitLane, updateSplitLane (laneName), and removeSplitLane (3->2 stays split, 2->1 reverts)', () => {
    const group = makeGroup({ subgroups: [] });
    const initial = createSplitBlock(makeBlock({ activity: 'FX' }), group, 2);

    // Add 3rd lane
    const added = addSplitLane(initial, group);
    expect(added.laneId).toBe('3');
    expect(added.laneCount).toBe(3);

    // Rename 3rd lane
    const renamed = updateSplitLane(added.block, '3', {
      laneName: 'Vault Squad',
      activity: 'VT',
    });
    const lanesAfterRename = getBlockSubgroupLanes(renamed, group);
    expect(lanesAfterRename[2].label).toBe('Vault Squad');
    expect(lanesAfterRename[2].short).toBe('Vault Sq');
    expect(lanesAfterRename[2].detail?.activity).toBe('VT');

    // Adding a 4th lane from renamed lane should not copy laneName
    const added4 = addSplitLane(renamed, group, renamed.bySubgroup?.['3']);
    expect(added4.block.bySubgroup?.[added4.laneId]?.laneName).toBeUndefined();

    // Update lane 2 activity before testing 3 -> 2 -> 1 removal
    const withLane2Updated = updateSplitLane(renamed, '2', { activity: 'PH' });
    const removed3to2 = removeSplitLane(withLane2Updated, group, '1');
    expect(removed3to2.remainingCount).toBe(2);
    expect(removed3to2.block.splitBySubgroup).toBe(true);
    expect(Object.keys(removed3to2.block.bySubgroup ?? {})).toEqual(['2', '3']);

    // 2 -> 1 reverts to unsplit single block preserving remaining lane's activity
    const removed2to1 = removeSplitLane(removed3to2.block, group, '3');
    expect(removed2to1.remainingCount).toBe(1);
    expect(removed2to1.block.splitBySubgroup).toBe(false);
    expect(removed2to1.block.bySubgroup).toBeUndefined();
    expect(removed2to1.block.activity).toBe('PH');
  });

  it('updateSplitLane preserves trailing and internal spaces while typing and deletes laneName when empty', () => {
    const group = makeGroup({ subgroups: [] });
    const initial = createSplitBlock(makeBlock({ activity: 'FX' }), group, 2);

    const typingSpace = updateSplitLane(initial, '1', { laneName: 'Sub ' });
    expect(typingSpace.bySubgroup?.['1']?.laneName).toBe('Sub ');

    const completed = updateSplitLane(typingSpace, '1', { laneName: 'Sub A' });
    expect(completed.bySubgroup?.['1']?.laneName).toBe('Sub A');
    expect(getBlockSubgroupLanes(completed, group)[0].label).toBe('Sub A');

    const cleared = updateSplitLane(completed, '1', { laneName: '' });
    expect('laneName' in (cleared.bySubgroup?.['1'] ?? {})).toBe(false);
    expect(cleared.bySubgroup?.['1']?.laneName).toBeUndefined();
  });

  it('parseNoteLines and joinNoteLines round-trip multi-line notes, ignore blank lines, and return undefined when empty', () => {
    expect(parseNoteLines(undefined)).toEqual([]);
    expect(parseNoteLines('  \n\r\n  ')).toEqual([]);
    expect(parseNoteLines('Warmup 10m\r\n  \n  Stick landings  \n')).toEqual([
      'Warmup 10m',
      'Stick landings',
    ]);

    expect(joinNoteLines([])).toBeUndefined();
    expect(joinNoteLines(['   ', '\t'])).toBeUndefined();
    expect(joinNoteLines(['  Warmup 10m ', '', '  Stick landings  '])).toBe(
      'Warmup 10m\nStick landings',
    );

    const raw = 'Line 1\nLine 2\nLine 3';
    expect(joinNoteLines(parseNoteLines(raw))).toBe(raw);
  });
});

describe('resolveEffectiveGroupDay PREVIOUS_WEEK inheritance', () => {
  const group = makeGroup({ id: 'grp-1', trainingDays: ['mon'] });
  const prevSession: CoachPlannedSession = {
    id: 'sess-prev',
    groupId: 'grp-1',
    startTime: '16:00',
    endTime: '17:00',
    name: 'Monday',
    isRest: false,
    blocks: [makeBlock()],
  };

  const prevDayPlan: CoachDayPlan = {
    id: '2026-01-05:grp-1',
    date: '2026-01-05', // Monday
    groupId: 'grp-1',
    isRest: false,
    sessions: [prevSession],
    updatedAt: '2026-01-05T10:00:00.000Z',
  };

  it('inherits most recent prior same-weekday plan when group has no recurring plans', () => {
    const state = {
      coachDayPlans: [prevDayPlan],
      coachRecurringPlans: [] as CoachRecurringPlan[],
    };
    const resolved = resolveEffectiveGroupDay(state, group, '2026-01-12'); // Next Monday
    expect(resolved.source).toBe('PREVIOUS_WEEK');
    expect(resolved.isRest).toBe(false);
    expect(resolved.sessions).toHaveLength(1);
    expect(resolved.sessions[0].id).toBe('sess-prev');
  });

  it('stops PREVIOUS_WEEK inheritance once the group has a recurring plan', () => {
    const wedRecurring: CoachRecurringPlan = {
      id: 'grp-1:wed',
      groupId: 'grp-1',
      weekday: 'wed',
      isRest: false,
      sessions: [],
      updatedAt: '2026-01-06T00:00:00.000Z',
    };
    const state = {
      coachDayPlans: [prevDayPlan],
      coachRecurringPlans: [wedRecurring],
    };
    // Monday has no recurring plan, but group has a recurring plan on Wednesday -> falls back to GROUP_DEFAULT
    const resolved = resolveEffectiveGroupDay(state, group, '2026-01-12');
    expect(resolved.source).toBe('GROUP_DEFAULT');
  });

  it('prefers exact OVERRIDE over PREVIOUS_WEEK', () => {
    const overridePlan: CoachDayPlan = {
      id: '2026-01-12:grp-1',
      date: '2026-01-12',
      groupId: 'grp-1',
      isRest: true,
      sessions: [],
      updatedAt: '2026-01-12T08:00:00.000Z',
    };
    const state = {
      coachDayPlans: [prevDayPlan, overridePlan],
      coachRecurringPlans: [] as CoachRecurringPlan[],
    };
    const resolved = resolveEffectiveGroupDay(state, group, '2026-01-12');
    expect(resolved.source).toBe('OVERRIDE');
    expect(resolved.isRest).toBe(true);
  });
});

describe('manual Coach session duration & hours', () => {
  it('computeCoachSessionEndTime and computeCoachDayHours reflect isDurationManual longer than block sum', () => {
    const session: CoachPlannedSession = {
      id: 'sess-1',
      groupId: 'grp-1',
      startTime: '16:00',
      endTime: '18:30',
      name: 'Evening',
      isRest: false,
      isDurationManual: true,
      blocks: [
        makeBlock({
          startTime: '16:00',
          endTime: '16:30',
          minutes: 30,
        }),
      ],
    };

    expect(computeCoachSessionEndTime(session)).toBe('18:30');

    const coach: CoachPerson = {
      id: 'coach-1',
      name: 'Coach A',
      initials: 'CA',
      role: 'Head',
      tone: 'INDIGO',
      isMe: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const group = makeGroup({ coachIds: ['coach-1'] });
    const dayPlan: CoachDayPlan = {
      id: '2026-01-12:grp-1',
      date: '2026-01-12',
      groupId: 'grp-1',
      isRest: false,
      sessions: [session],
      updatedAt: '2026-01-12T00:00:00.000Z',
    };

    const state: Pick<AppState, 'coachPeople' | 'coachGroups' | 'coachRecurringPlans' | 'coachDayPlans'> = {
      coachPeople: [coach],
      coachGroups: [group],
      coachRecurringPlans: [],
      coachDayPlans: [dayPlan],
    };

    const result = computeCoachDayHours(state, 'coach-1', '2026-01-12');
    expect(result.source).toBe('AUTO');
    expect(result.hours).toBe(2.5);
  });
});

describe('appStorage settings normalization', () => {
  it('defaults planBlockTapBehavior to ADD and preserves TOGGLE', () => {
    expect(normalizeSettings({}, 'MAG').planBlockTapBehavior).toBe('ADD');
    expect(normalizeSettings({ planBlockTapBehavior: 'TOGGLE' }, 'MAG').planBlockTapBehavior).toBe('TOGGLE');
    expect(normalizeSettings({ planBlockTapBehavior: 'ADD' }, 'MAG').planBlockTapBehavior).toBe('ADD');
  });

  it('normalizes lastSplitCount only when finite >= 2 and omits otherwise', () => {
    expect('lastSplitCount' in normalizeCoachSettings()).toBe(false);
    expect('lastSplitCount' in normalizeCoachSettings({ lastSplitCount: 1 })).toBe(false);
    expect('lastSplitCount' in normalizeCoachSettings({ lastSplitCount: Number.NaN })).toBe(false);
    expect(normalizeCoachSettings({ lastSplitCount: 3.6 }).lastSplitCount).toBe(4);
  });
});
