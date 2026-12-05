import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { getVisibleCoachTabs, getVisibleGymnastTabs } from '../src/data/apparatus';
import { getCoachTourPreview } from '../src/data/coachTourPreview';
import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
import type { CoachGroup, CoachPlannedBlock, Settings } from '../src/types';
import { getBlockSubgroupLanes, reorderCoachSessionBlocks } from '../src/utils/coachSchedule';

describe('Pages visibility, ordering, and migration', () => {
  it('keeps Training visible and movable in Gymnast Mode', () => {
    const base = emptyState().settings;
    const settings: Settings = {
      ...base,
      pageOrder: ['stats', 'training', 'plan', 'routines', 'prep', 'competition'],
      hiddenPages: ['training', 'prep', 'competition'],
    };
    const visible = getVisibleGymnastTabs(settings);
    expect(visible).toEqual(['stats', 'training', 'plan', 'routines']);
  });

  it('guarantees at least 1 visible tab in Coach Mode', () => {
    const base = emptyState().settings;
    const settings: Settings = {
      ...base,
      pageOrder: ['schedule', 'training', 'plan', 'prep', 'groups', 'music', 'stats'],
      hiddenPages: ['training', 'schedule', 'plan', 'prep', 'groups', 'music', 'stats'],
    };
    const visible = getVisibleCoachTabs(settings);
    expect(visible).toEqual(['schedule']);
  });

  it('migrates legacy coachMusicPageEnabled === false into hiddenPages at SCHEMA_VERSION', () => {
    const base = emptyState();
    const legacy = {
      ...base,
      schemaVersion: 10,
      settings: {
        ...base.settings,
        coachMusicPageEnabled: false,
      },
    };
    const migrated = migrate(legacy, 10);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated.settings.hiddenPages).toContain('music');
    expect(getVisibleCoachTabs(migrated.settings)).not.toContain('music');
  });
});

describe('Coach schedule reordering and ad-hoc parallel lanes', () => {
  it('recalculates sequential startTime/endTime while preserving block durations', () => {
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

  it('resolves ad-hoc parallel lanes when group.subgroups is empty', () => {
    const group: CoachGroup = {
      id: 'g1',
      name: 'Senior',
      discipline: 'MAG',
      categoryIds: [],
      tone: 'FX',
      coachIds: [],
      trainingDays: ['mon'],
      startTime: '16:00',
      endTime: '18:00',
      subgroups: [],
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const block: CoachPlannedBlock = {
      id: 'b1',
      kind: 'APPARATUS',
      startTime: '16:00',
      endTime: '16:30',
      minutes: 30,
      splitBySubgroup: true,
      activity: 'FX',
      bySubgroup: {
        '1': { kind: 'APPARATUS', activity: 'FX' },
        '2': { kind: 'APPARATUS', activity: 'VT' },
      },
    };
    const lanes = getBlockSubgroupLanes(block, group);
    expect(lanes).toHaveLength(2);
    expect(lanes.map((l) => l.short)).toEqual(['1', '2']);
    expect(lanes.map((l) => l.detail?.activity)).toEqual(['FX', 'VT']);
  });
});

describe('Coach tour preview isolation', () => {
  it('returns localized read-only preview data without mutating AppState', () => {
    const state = emptyState();
    const before = JSON.stringify(state);
    const previewEn = getCoachTourPreview('en');
    const previewIt = getCoachTourPreview('it');
    expect(previewEn.athletes.length).toBeGreaterThan(0);
    expect(previewIt.athletes.length).toBeGreaterThan(0);
    expect(previewEn.group.name).not.toBe(previewIt.group.name);
    expect(JSON.stringify(state)).toBe(before);
  });
});
