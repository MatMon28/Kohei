import { beforeEach, describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { getVisibleCoachTabs, getVisibleGymnastTabs } from '../src/data/apparatus';
import { clearUiState, patchCoachFilters, readUiState } from '../src/storage/uiState';
import type { CoachGroup, CoachPlannedBlock, CoachPlannedSession, Settings } from '../src/types';
import {
  applyCoachPlanTemplate,
  blockMatchesCoachFilter,
  blockMatchesPlaceFilter,
  clearCoachDayOverride,
  copyCoachWeekFromPast,
  isBlockActiveNow,
  moveCoachBlockBetweenGroups,
  reorderCoachSessionBlocks,
  resolveEffectiveGroupDay,
  saveCoachDayOverride,
  saveCoachWeekAsTemplate,
  shiftCoachSessionTimes,
  upsertCoachBlockInDay,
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
    endTime: '18:30',
    subgroups: [
      { id: 'sg_a', name: 'Subgroup A', short: 'A', defaultCoachId: 'coach_1' },
      { id: 'sg_b', name: 'Subgroup B', short: 'B', defaultCoachId: 'coach_2' },
    ],
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

describe('Coach recurring schedule & Schedule↔Plan single source of truth', () => {
  it('propagates recurring weekly plans automatically to future weeks until overridden', () => {
    const group = makeGroup();
    let state = { ...emptyState(), coachGroups: [group] };

    const block: CoachPlannedBlock = {
      id: 'blk_1',
      kind: 'APPARATUS',
      startTime: '16:00',
      endTime: '17:00',
      minutes: 60,
      splitBySubgroup: false,
      activity: 'FX',
    };

    // Edit on Monday 2026-12-07 with RECURRING scope
    state = upsertCoachBlockInDay(state, group, '2026-12-07', undefined, block, 'RECURRING');

    // Next Monday 2026-12-14 and 3 weeks ahead 2026-12-28 inherit automatically
    const dec14 = resolveEffectiveGroupDay(state, group, '2026-12-14');
    expect(dec14.source).toBe('RECURRING');
    expect(dec14.sessions[0].blocks).toHaveLength(1);
    expect(dec14.sessions[0].blocks[0].activity).toBe('FX');

    const dec28 = resolveEffectiveGroupDay(state, group, '2026-12-28');
    expect(dec28.source).toBe('RECURRING');
    expect(dec28.sessions[0].blocks[0].id).toBe('blk_1');

    // Day override on 2026-12-14 affects only 2026-12-14, not 2026-12-28
    const overrideBlock: CoachPlannedBlock = { ...block, id: 'blk_1', activity: 'HB' };
    state = upsertCoachBlockInDay(state, group, '2026-12-14', dec14.sessions[0].id, overrideBlock, 'DAY');
    expect(resolveEffectiveGroupDay(state, group, '2026-12-14').source).toBe('OVERRIDE');
    expect(resolveEffectiveGroupDay(state, group, '2026-12-14').sessions[0].blocks[0].activity).toBe('HB');
    expect(resolveEffectiveGroupDay(state, group, '2026-12-28').sessions[0].blocks[0].activity).toBe('FX');

    // Clearing override falls back to recurring
    state = clearCoachDayOverride(state, group.id, '2026-12-14');
    expect(resolveEffectiveGroupDay(state, group, '2026-12-14').source).toBe('RECURRING');
    expect(resolveEffectiveGroupDay(state, group, '2026-12-14').sessions[0].blocks[0].activity).toBe('FX');
  });

  it('supports split-by-subgroup blocks, templates, and copying from past weeks', () => {
    const group = makeGroup();
    let state = { ...emptyState(), coachGroups: [group] };

    const splitBlock: CoachPlannedBlock = {
      id: 'blk_split',
      kind: 'APPARATUS',
      startTime: '17:00',
      endTime: '18:00',
      minutes: 60,
      splitBySubgroup: true,
      activity: 'FX',
      bySubgroup: {
        sg_a: { kind: 'APPARATUS', activity: 'SR', notes: 'Rings strength' },
        sg_b: { kind: 'APPARATUS', activity: 'PH', notes: 'Circles' },
      },
    };
    state = upsertCoachBlockInDay(state, group, '2026-12-07', undefined, splitBlock, 'DAY');

    const tpl = saveCoachWeekAsTemplate(state, group, '2026-12-07', 'Comp Period');
    expect(tpl.days).toHaveLength(7);

    state = applyCoachPlanTemplate(state, group, tpl, '2026-12-21', 'OVERRIDE');
    const dec21 = resolveEffectiveGroupDay(state, group, '2026-12-21');
    expect(dec21.sessions[0].blocks[0].splitBySubgroup).toBe(true);
    expect(dec21.sessions[0].blocks[0].bySubgroup?.sg_a.activity).toBe('SR');

    state = copyCoachWeekFromPast(state, group, '2026-12-07', '2027-01-04');
    const jan4 = resolveEffectiveGroupDay(state, group, '2027-01-04');
    expect(jan4.sessions[0].blocks[0].bySubgroup?.sg_b.activity).toBe('PH');
  });
});

function makeGroupWithSubgroups(
  id: string,
  subgroupCount: number,
  overrides: Partial<CoachGroup> = {},
): CoachGroup {
  const subgroups = Array.from({ length: subgroupCount }, (_, i) => ({
    id: `${id}_sg_${i}`,
    name: `Subgroup ${i + 1}`,
    short: `S${i + 1}`,
    defaultCoachId: `coach_${id}_${i}`,
  }));
  return {
    id,
    name: `Group ${id}`,
    discipline: 'MAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: [`coach_${id}_main`],
    defaultPlaceId: `place_${id}`,
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups,
    updatedAt: '2026-12-01T10:00:00.000Z',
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

describe('shiftCoachSessionTimes', () => {
  it('shifts session and block times by +15, -30, +60 while preserving gaps', () => {
    const group = makeGroup();
    const date = '2026-12-07';
    let state = { ...emptyState(), coachGroups: [group] };
    const session: CoachPlannedSession = {
      id: 'sess_1',
      groupId: group.id,
      startTime: '16:00',
      endTime: '18:00',
      name: 'Afternoon',
      isRest: false,
      blocks: [
        makeBlock('b1', '16:00', '16:45', 45, 'FX'),
        // 15-minute gap between b1 and b2
        makeBlock('b2', '17:00', '18:00', 60, 'PH'),
      ],
    };
    state = saveCoachDayOverride(state, group.id, date, false, [session]);

    // +15 minutes
    state = shiftCoachSessionTimes(state, group, date, 'sess_1', 15, 'DAY');
    let res = resolveEffectiveGroupDay(state, group, date).sessions[0];
    expect(res.startTime).toBe('16:15');
    expect(res.endTime).toBe('18:15');
    expect(res.blocks[0].startTime).toBe('16:15');
    expect(res.blocks[0].endTime).toBe('17:00');
    expect(res.blocks[1].startTime).toBe('17:15');
    expect(res.blocks[1].endTime).toBe('18:15');

    // -30 minutes
    state = shiftCoachSessionTimes(state, group, date, 'sess_1', -30, 'DAY');
    res = resolveEffectiveGroupDay(state, group, date).sessions[0];
    expect(res.startTime).toBe('15:45');
    expect(res.endTime).toBe('17:45');
    expect(res.blocks[0].startTime).toBe('15:45');
    expect(res.blocks[1].startTime).toBe('16:45');

    // +60 minutes
    state = shiftCoachSessionTimes(state, group, date, 'sess_1', 60, 'DAY');
    res = resolveEffectiveGroupDay(state, group, date).sessions[0];
    expect(res.startTime).toBe('16:45');
    expect(res.endTime).toBe('18:45');
  });

  it('clamps shift at 00:00 and 24:00 boundaries', () => {
    const group = makeGroup();
    const date = '2026-12-07';
    let state = { ...emptyState(), coachGroups: [group] };
    state = saveCoachDayOverride(state, group.id, date, false, [
      {
        id: 'sess_early',
        groupId: group.id,
        startTime: '00:20',
        endTime: '01:20',
        name: 'Early',
        isRest: false,
        blocks: [makeBlock('b_early', '00:20', '01:20', 60)],
      },
    ]);

    state = shiftCoachSessionTimes(state, group, date, 'sess_early', -45, 'DAY');
    const earlyRes = resolveEffectiveGroupDay(state, group, date).sessions[0];
    expect(earlyRes.startTime).toBe('00:00');
    expect(earlyRes.endTime).toBe('01:00');
    expect(earlyRes.blocks[0].startTime).toBe('00:00');
    expect(earlyRes.blocks[0].endTime).toBe('01:00');

    state = saveCoachDayOverride(state, group.id, date, false, [
      {
        id: 'sess_late',
        groupId: group.id,
        startTime: '22:30',
        endTime: '23:45',
        name: 'Late',
        isRest: false,
        blocks: [makeBlock('b_late', '22:30', '23:45', 75)],
      },
    ]);

    state = shiftCoachSessionTimes(state, group, date, 'sess_late', 30, 'DAY');
    const lateRes = resolveEffectiveGroupDay(state, group, date).sessions[0];
    expect(lateRes.startTime).toBe('22:45');
    expect(lateRes.endTime).toBe('24:00');
    expect(lateRes.blocks[0].endTime).toBe('24:00');
  });

  it('persists RECURRING shifts across future weeks while DAY stays local', () => {
    const group = makeGroup();
    const dec07 = '2026-12-07';
    const dec14 = '2026-12-14';
    let state = { ...emptyState(), coachGroups: [group] };

    state = upsertCoachBlockInDay(
      state,
      group,
      dec07,
      undefined,
      makeBlock('b1', '16:00', '17:00', 60),
      'RECURRING',
    );
    const sessionId = resolveEffectiveGroupDay(state, group, dec07).sessions[0].id;

    state = shiftCoachSessionTimes(state, group, dec07, sessionId, 30, 'RECURRING');
    expect(resolveEffectiveGroupDay(state, group, dec07).sessions[0].startTime).toBe('16:30');
    expect(resolveEffectiveGroupDay(state, group, dec14).source).toBe('RECURRING');
    expect(resolveEffectiveGroupDay(state, group, dec14).sessions[0].startTime).toBe('16:30');

    state = shiftCoachSessionTimes(state, group, dec07, sessionId, 15, 'DAY');
    expect(resolveEffectiveGroupDay(state, group, dec07).source).toBe('OVERRIDE');
    expect(resolveEffectiveGroupDay(state, group, dec07).sessions[0].startTime).toBe('16:45');
    expect(resolveEffectiveGroupDay(state, group, dec14).sessions[0].startTime).toBe('16:30');
  });
});

describe('moveCoachBlockBetweenGroups', () => {
  it('reorders blocks within the same group', () => {
    const group = makeGroupWithSubgroups('g1', 0);
    const date = '2026-12-07';
    let state = { ...emptyState(), coachGroups: [group] };
    state = saveCoachDayOverride(state, group.id, date, false, [
      {
        id: 's1',
        groupId: group.id,
        startTime: '16:00',
        endTime: '17:30',
        name: group.name,
        isRest: false,
        blocks: [
          makeBlock('b1', '16:00', '16:30', 30, 'FX'),
          makeBlock('b2', '16:30', '17:30', 60, 'HB'),
        ],
      },
    ]);

    state = moveCoachBlockBetweenGroups(state, {
      date,
      fromGroup: group,
      fromSessionId: 's1',
      blockId: 'b2',
      toGroup: group,
      toSessionId: 's1',
      toIndex: 0,
      scope: 'DAY',
    });

    const blocks = resolveEffectiveGroupDay(state, group, date).sessions[0].blocks;
    expect(blocks.map((b) => b.id)).toEqual(['b2', 'b1']);
    expect(blocks[0].startTime).toBe('16:00');
    expect(blocks[0].endTime).toBe('17:00');
    expect(blocks[1].startTime).toBe('17:00');
    expect(blocks[1].endTime).toBe('17:30');
  });

  it('moves a single block across groups and recalculates times', () => {
    const g1 = makeGroupWithSubgroups('g1', 0);
    const g2 = makeGroupWithSubgroups('g2', 0);
    const date = '2026-12-07';
    let state = { ...emptyState(), coachGroups: [g1, g2] };
    state = saveCoachDayOverride(state, g1.id, date, false, [
      {
        id: 's1',
        groupId: g1.id,
        startTime: '16:00',
        endTime: '17:30',
        name: g1.name,
        isRest: false,
        blocks: [
          makeBlock('b1', '16:00', '16:30', 30, 'FX'),
          makeBlock('b2', '16:30', '17:30', 60, 'VT'),
        ],
      },
    ]);
    state = saveCoachDayOverride(state, g2.id, date, false, [
      {
        id: 's2',
        groupId: g2.id,
        startTime: '17:00',
        endTime: '17:45',
        name: g2.name,
        isRest: false,
        blocks: [makeBlock('b3', '17:00', '17:45', 45, 'PB')],
      },
    ]);

    state = moveCoachBlockBetweenGroups(state, {
      date,
      fromGroup: g1,
      fromSessionId: 's1',
      blockId: 'b1',
      toGroup: g2,
      toSessionId: 's2',
      toIndex: 0,
      scope: 'DAY',
    });

    const fromBlocks = resolveEffectiveGroupDay(state, g1, date).sessions[0].blocks;
    expect(fromBlocks).toHaveLength(1);
    expect(fromBlocks[0].id).toBe('b2');
    expect(fromBlocks[0].startTime).toBe('16:00');
    expect(fromBlocks[0].endTime).toBe('17:00');

    const toBlocks = resolveEffectiveGroupDay(state, g2, date).sessions[0].blocks;
    expect(toBlocks).toHaveLength(2);
    expect(toBlocks[0].activity).toBe('FX');
    expect(toBlocks[0].id).not.toBe('b1');
    expect(toBlocks[0].startTime).toBe('17:00');
    expect(toBlocks[0].endTime).toBe('17:30');
    expect(toBlocks[1].id).toBe('b3');
    expect(toBlocks[1].startTime).toBe('17:30');
    expect(toBlocks[1].endTime).toBe('18:15');
  });

  it('adapts split blocks across groups (2→2, 3→2, 2→0) and moves into an empty/rest target group', () => {
    const g2a = makeGroupWithSubgroups('g2a', 2);
    const g2b = makeGroupWithSubgroups('g2b', 2);
    const g3 = makeGroupWithSubgroups('g3', 3);
    const g0 = makeGroupWithSubgroups('g0', 0, { trainingDays: [] });
    const date = '2026-12-07';

    const split2: CoachPlannedBlock = {
      id: 'split_2',
      kind: 'APPARATUS',
      startTime: '16:00',
      endTime: '17:00',
      minutes: 60,
      splitBySubgroup: true,
      activity: 'FX',
      bySubgroup: {
        g2a_sg_0: { kind: 'APPARATUS', activity: 'SR', title: 'Rings', coachIdOverride: 'c_sr' },
        g2a_sg_1: { kind: 'APPARATUS', activity: 'PH', notes: 'Circles' },
      },
    };
    const split3: CoachPlannedBlock = {
      id: 'split_3',
      kind: 'APPARATUS',
      startTime: '16:00',
      endTime: '16:45',
      minutes: 45,
      splitBySubgroup: true,
      activity: 'FX',
      bySubgroup: {
        g3_sg_0: { kind: 'APPARATUS', activity: 'FX' },
        g3_sg_1: { kind: 'APPARATUS', activity: 'VT' },
        g3_sg_2: { kind: 'APPARATUS', activity: 'HB' },
      },
    };

    let state = { ...emptyState(), coachGroups: [g2a, g2b, g3, g0] };
    state = saveCoachDayOverride(state, g2a.id, date, false, [
      { id: 'sa', groupId: g2a.id, startTime: '16:00', endTime: '17:00', name: g2a.name, isRest: false, blocks: [split2] },
    ]);
    state = saveCoachDayOverride(state, g3.id, date, false, [
      { id: 's3', groupId: g3.id, startTime: '16:00', endTime: '16:45', name: g3.name, isRest: false, blocks: [split3] },
    ]);

    // 2 → 2
    state = moveCoachBlockBetweenGroups(state, {
      date,
      fromGroup: g2a,
      fromSessionId: 'sa',
      blockId: 'split_2',
      toGroup: g2b,
      toIndex: 0,
    });
    const moved2to2 = resolveEffectiveGroupDay(state, g2b, date).sessions[0].blocks[0];
    expect(moved2to2.splitBySubgroup).toBe(true);
    expect(moved2to2.bySubgroup?.g2b_sg_0.activity).toBe('SR');
    expect(moved2to2.bySubgroup?.g2b_sg_1.activity).toBe('PH');

    // 3 → 2 keeps first 2 lanes
    state = moveCoachBlockBetweenGroups(state, {
      date,
      fromGroup: g3,
      fromSessionId: 's3',
      blockId: 'split_3',
      toGroup: g2b,
      toIndex: 1,
    });
    const moved3to2 = resolveEffectiveGroupDay(state, g2b, date).sessions[0].blocks[1];
    expect(moved3to2.splitBySubgroup).toBe(true);
    expect(Object.keys(moved3to2.bySubgroup ?? {})).toEqual(['g2b_sg_0', 'g2b_sg_1']);
    expect(moved3to2.bySubgroup?.g2b_sg_0.activity).toBe('FX');
    expect(moved3to2.bySubgroup?.g2b_sg_1.activity).toBe('VT');

    // 2 → 0 (empty/rest target group) collapses to single lane 0
    state = moveCoachBlockBetweenGroups(state, {
      date,
      fromGroup: g2b,
      fromSessionId: resolveEffectiveGroupDay(state, g2b, date).sessions[0].id,
      blockId: moved2to2.id,
      toGroup: g0,
      toIndex: 0,
    });
    const g0Day = resolveEffectiveGroupDay(state, g0, date);
    expect(g0Day.isRest).toBe(false);
    expect(g0Day.sessions).toHaveLength(1);
    const collapsed = g0Day.sessions[0].blocks[0];
    expect(collapsed.splitBySubgroup).toBe(false);
    expect(collapsed.bySubgroup).toBeUndefined();
    expect(collapsed.activity).toBe('SR');
    expect(collapsed.title).toBe('Rings');
    expect(collapsed.coachIdOverride).toBe('c_sr');
  });
});

describe('schedule filter helpers & live-now detection', () => {
  it('matches place filter using block -> session -> group fallback', () => {
    const group = makeGroupWithSubgroups('g1', 0, { defaultPlaceId: 'p_group' });
    const session: CoachPlannedSession = {
      id: 's1',
      groupId: group.id,
      placeId: 'p_session',
      startTime: '16:00',
      endTime: '18:00',
      name: 'Session',
      isRest: false,
      blocks: [],
    };
    const blockWithPlace: CoachPlannedBlock = { ...makeBlock('b1', '16:00', '17:00', 60), placeId: 'p_block' };
    const blockFallback = makeBlock('b2', '17:00', '18:00', 60);

    expect(blockMatchesPlaceFilter(blockWithPlace, session, group, [])).toBe(true);
    expect(blockMatchesPlaceFilter(blockWithPlace, session, group, ['p_block'])).toBe(true);
    expect(blockMatchesPlaceFilter(blockWithPlace, session, group, ['p_session'])).toBe(false);
    expect(blockMatchesPlaceFilter(blockFallback, session, group, ['p_session'])).toBe(true);
    expect(
      blockMatchesPlaceFilter(blockFallback, { ...session, placeId: undefined }, group, ['p_group']),
    ).toBe(true);
  });

  it('matches coach filter across shared blocks, split lanes, and group fallback', () => {
    const group = makeGroupWithSubgroups('g1', 2, { coachIds: ['c_group'] });
    const shared = makeBlock('b1', '16:00', '17:00', 60);
    const sharedOverride: CoachPlannedBlock = { ...shared, coachIdOverride: 'c_override' };
    const splitBlock: CoachPlannedBlock = {
      ...shared,
      splitBySubgroup: true,
      bySubgroup: {
        g1_sg_0: { kind: 'APPARATUS', activity: 'FX', coachIdOverride: 'c_lane_override' },
        g1_sg_1: { kind: 'APPARATUS', activity: 'PH' },
      },
    };
    const adHocNoCoach: CoachPlannedBlock = {
      ...shared,
      splitBySubgroup: true,
      bySubgroup: { '1': { kind: 'APPARATUS', activity: 'FX' } },
    };

    expect(blockMatchesCoachFilter(shared, group, [])).toBe(true);
    expect(blockMatchesCoachFilter(shared, group, ['c_group'])).toBe(true);
    expect(blockMatchesCoachFilter(sharedOverride, group, ['c_override'])).toBe(true);
    expect(blockMatchesCoachFilter(sharedOverride, group, ['c_group'])).toBe(false);
    expect(blockMatchesCoachFilter(splitBlock, group, ['c_lane_override'])).toBe(true);
    // Second lane has defaultCoachId 'coach_g1_1'
    expect(blockMatchesCoachFilter(splitBlock, group, ['coach_g1_1'])).toBe(true);
    expect(blockMatchesCoachFilter(splitBlock, group, ['c_group'])).toBe(false);
    // Group with no subgroups falls back to group.coachIds when ad-hoc lanes have no coaches
    expect(blockMatchesCoachFilter(adHocNoCoach, { ...group, subgroups: [] }, ['c_group'])).toBe(true);
  });

  it('detects live active blocks only on todayDate within [startTime, endTime)', () => {
    const block = makeBlock('b1', '16:00', '17:00', 60);
    expect(isBlockActiveNow(block, '2026-12-11', 16 * 60, '2026-12-11')).toBe(true);
    expect(isBlockActiveNow(block, '2026-12-11', 16 * 60 + 59, '2026-12-11')).toBe(true);
    expect(isBlockActiveNow(block, '2026-12-11', 17 * 60, '2026-12-11')).toBe(false);
    expect(isBlockActiveNow(block, '2026-12-11', 15 * 60 + 59, '2026-12-11')).toBe(false);
    expect(isBlockActiveNow(block, '2026-12-12', 16 * 60 + 30, '2026-12-11')).toBe(false);
  });
});

describe('PersistedCoachFilters schedule sanitization', () => {
  beforeEach(() => {
    clearUiState();
  });

  it('preserves explicit empty selectedGroupIds, placeIds, coachIds, viewMode, and layoutMode', () => {
    patchCoachFilters('schedule', {
      scope: 'ALL',
      selectedGroupIds: [],
      placeIds: ['p1', 'p2'],
      coachIds: ['c1'],
      viewMode: 'WEEK',
      layoutMode: 'TIMELINE',
    });

    const loaded = readUiState().coachFilters?.schedule;
    expect(loaded).toEqual({
      scope: 'ALL',
      selectedGroupIds: [],
      placeIds: ['p1', 'p2'],
      coachIds: ['c1'],
      viewMode: 'WEEK',
      layoutMode: 'TIMELINE',
    });
  });

  it('reorders session blocks while preserving durations and recalculating sequential times', () => {
    const blocks: CoachPlannedBlock[] = [
      { id: 'b1', kind: 'APPARATUS', startTime: '16:00', endTime: '16:20', minutes: 20, splitBySubgroup: false, activity: 'FX' },
      { id: 'b2', kind: 'APPARATUS', startTime: '16:20', endTime: '16:50', minutes: 30, splitBySubgroup: false, activity: 'PH' },
      { id: 'b3', kind: 'APPARATUS', startTime: '16:50', endTime: '17:05', minutes: 15, splitBySubgroup: false, activity: 'SR' },
    ];
    const reordered = reorderCoachSessionBlocks(blocks, 2, 0);
    expect(reordered.map((b) => b.id)).toEqual(['b3', 'b1', 'b2']);
    expect(reordered.map((b) => [b.startTime, b.endTime, b.minutes])).toEqual([
      ['16:00', '16:15', 15],
      ['16:15', '16:35', 20],
      ['16:35', '17:05', 30],
    ]);
  });

  it('keeps Training visible in Gymnast Mode and guarantees at least one visible tab in Coach Mode', () => {
    const base = emptyState().settings;
    const gymnastSettings: Settings = {
      ...base,
      pageOrder: ['stats', 'training', 'plan', 'routines', 'prep', 'competition'],
      hiddenPages: ['training', 'prep', 'competition'],
    };
    expect(getVisibleGymnastTabs(gymnastSettings)).toEqual(['stats', 'training', 'plan', 'routines']);

    const coachSettings: Settings = {
      ...base,
      pageOrder: ['schedule', 'training', 'plan', 'prep', 'groups', 'music', 'stats'],
      hiddenPages: ['training', 'schedule', 'plan', 'prep', 'groups', 'music', 'stats'],
    };
    expect(getVisibleCoachTabs(coachSettings)).toEqual(['schedule']);
  });
});
