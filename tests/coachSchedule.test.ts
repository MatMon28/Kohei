import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import type { CoachGroup, CoachPlannedBlock } from '../src/types';
import {
  applyCoachPlanTemplate,
  clearCoachDayOverride,
  copyCoachWeekFromPast,
  resolveEffectiveGroupDay,
  saveCoachWeekAsTemplate,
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
