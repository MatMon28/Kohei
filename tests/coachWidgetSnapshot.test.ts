import { describe, expect, it } from 'vitest';
import type { AppState, CoachGroup, CoachPlannedBlock } from '../src/types';
import {
  buildCoachWidgetSnapshot,
  createDefaultWidgetTimerSnapshot,
  DEFAULT_WIDGET_TABATA_PRESETS,
  DEFAULT_WIDGET_TIMER_PRESETS_SEC,
  fallbackClassicPalette,
  toOuterArgb,
  WIDGET_TONE_KEYS,
} from '../src/utils/coachWidgetSnapshot';
import { getContrastRatio } from '../src/utils/themes';

function createBaseState(overrides: Partial<AppState> = {}): AppState {
  return {
    schemaVersion: 1,
    profile: null,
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
    prepCategories: [
      { id: 'conditioning', nameEn: 'Conditioning', icon: 'FLAME', tone: 'COND', order: 0 },
    ],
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
    coachIds: [],
    defaultPlaceId: 'p1',
    trainingDays: ['mon', 'wed'],
    startTime: '17:00',
    endTime: '19:00',
    subgroups: [
      { id: 'sg-a', name: 'Group A', short: 'A' },
      { id: 'sg-b', name: 'Group B', short: 'B' },
    ],
    updatedAt: '2026-12-19T10:00:00.000Z',
    ...overrides,
  };
}

function makeBlock(overrides: Partial<CoachPlannedBlock> = {}): CoachPlannedBlock {
  return {
    id: 'b1',
    kind: 'APPARATUS',
    startTime: '17:00',
    endTime: '17:40',
    minutes: 40,
    splitBySubgroup: false,
    activity: 'FX',
    ...overrides,
  };
}

describe('coachWidgetSnapshot', () => {
  it('converts #RRGGBB to Android #AARRGGBB via toOuterArgb', () => {
    expect(toOuterArgb('#fbf8f2', '2e')).toBe('#2EFBF8F2');
    expect(toOuterArgb('#13151A', '#1a')).toBe('#1A13151A');
    expect(toOuterArgb('#abc', '2E')).toBe('#2EAABBCC');
    expect(toOuterArgb('rgb(10, 20, 30)', '2E')).toBe('#2E0A141E');
  });

  it('builds Classic fallback palettes across light, lite-dark, and dark keeping pastel tiles with dark ink', () => {
    for (const mode of ['light', 'lite-dark', 'dark'] as const) {
      const palette = fallbackClassicPalette(mode);
      expect(palette.themeId).toBe('classic');
      expect(palette.resolvedMode).toBe(mode);
      expect(palette.isDark).toBe(mode !== 'light');
      expect(palette.outerBgArgb.startsWith('#2E')).toBe(true);
      expect(palette.outerBorderArgb.startsWith('#1A')).toBe(true);
      for (const key of WIDGET_TONE_KEYS) {
        expect(palette.tones[key]).toBeDefined();
      }
      // Tiles remain pastel with high-contrast dark ink even in dark/lite-dark modes
      expect(palette.tones.FX.bg).toBe('#C9EFD3');
      expect(palette.tones.FX.ink).toBe('#17432A');
      expect(palette.tones.PH.bg).toBe('#F6D0D0');
      expect(palette.tones.PH.ink).toBe('#702D32');
      expect(getContrastRatio(palette.tones.FX.ink, palette.tones.FX.bg)).toBeGreaterThan(7);
      expect(getContrastRatio(palette.tones.PH.ink, palette.tones.PH.bg)).toBeGreaterThan(4.5);
    }

    expect(fallbackClassicPalette('light').card).toBe('#FBF8F2');
    expect(fallbackClassicPalette('lite-dark').card).toBe('#323642');
    expect(fallbackClassicPalette('dark').card).toBe('#1B1E26');
  });

  it('produces chronological blocks with iconKey, times, minutes, and popup lines', () => {
    const group = makeGroup();
    const state = createBaseState({
      coachGroups: [group],
      prepPlans: [
        {
          id: 'prep-1',
          categoryId: 'conditioning',
          name: 'Core Circuit',
          mode: 'SIMPLE',
          items: [
            { id: 'i1', name: 'Hollow Hold', durationSeconds: 30 },
            { id: 'i2', name: 'V-Ups', reps: 15 },
          ],
          isArchived: false,
          updatedAt: '2026-12-19T10:00:00.000Z',
        },
      ],
      coachDayPlans: [
        {
          id: '2026-12-21:g1',
          date: '2026-12-21',
          groupId: 'g1',
          isRest: false,
          updatedAt: '2026-12-19T10:00:00.000Z',
          sessions: [
            {
              id: 's1',
              groupId: 'g1',
              placeId: 'p1',
              startTime: '17:00',
              endTime: '18:30',
              name: 'Monday',
              isRest: false,
              blocks: [
                makeBlock({
                  id: 'b-late',
                  kind: 'PREP',
                  activity: 'conditioning',
                  prepPlanId: 'prep-1',
                  startTime: '17:45',
                  endTime: '18:15',
                  minutes: 30,
                  notes: 'Keep tension tight',
                }),
                makeBlock({
                  id: 'b-early',
                  kind: 'APPARATUS',
                  activity: 'VT',
                  startTime: '17:00',
                  endTime: '17:45',
                  minutes: 45,
                  notes: 'Yurchenko drills\nStick landings',
                }),
              ],
            },
          ],
        },
      ],
    });

    const snapshot = buildCoachWidgetSnapshot({
      state,
      dateKey: '2026-12-21',
      isCoachProfile: true,
      theme: fallbackClassicPalette('light'),
      timer: createDefaultWidgetTimerSnapshot(1234),
      musicPlaying: false,
    });

    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.defaultGroupId).toBe('g1');
    expect(snapshot.groups).toHaveLength(1);
    const groupSchedule = snapshot.groups[0];
    expect(groupSchedule.hasTrainingToday).toBe(true);
    expect(groupSchedule.blocks.map((b) => b.id)).toEqual(['b-early', 'b-late']);

    expect(groupSchedule.blocks[0]).toMatchObject({
      iconKey: 'VT',
      tone: 'VT',
      startTime: '17:00',
      endTime: '17:45',
      minutes: 45,
      placeName: 'Main Hall',
      lines: ['Yurchenko drills', 'Stick landings'],
    });
    expect(groupSchedule.blocks[1]).toMatchObject({
      iconKey: 'PREP',
      tone: 'COND',
      startTime: '17:45',
      endTime: '18:15',
      minutes: 30,
      lines: ['Hollow Hold (30s)', 'V-Ups (15)', 'Keep tension tight'],
    });
  });

  it('produces split A/B lanes with individual subgroup notes', () => {
    const group = makeGroup();
    const state = createBaseState({
      coachGroups: [group],
      coachDayPlans: [
        {
          id: '2026-12-21:g1',
          date: '2026-12-21',
          groupId: 'g1',
          isRest: false,
          updatedAt: '2026-12-19T10:00:00.000Z',
          sessions: [
            {
              id: 's1',
              groupId: 'g1',
              startTime: '17:00',
              endTime: '18:00',
              name: 'Split',
              isRest: false,
              blocks: [
                makeBlock({
                  id: 'b-split',
                  splitBySubgroup: true,
                  startTime: '17:00',
                  endTime: '17:40',
                  minutes: 40,
                  bySubgroup: {
                    'sg-a': {
                      kind: 'APPARATUS',
                      activity: 'PH',
                      notes: 'Circles on mushroom\nScissor sets',
                    },
                    'sg-b': {
                      kind: 'APPARATUS',
                      activity: 'SR',
                      notes: 'Iron cross holds',
                    },
                  },
                }),
              ],
            },
          ],
        },
      ],
    });

    const snapshot = buildCoachWidgetSnapshot({
      state,
      dateKey: '2026-12-21',
      isCoachProfile: true,
      theme: fallbackClassicPalette('dark'),
      timer: createDefaultWidgetTimerSnapshot(500),
    });

    const block = snapshot.groups[0].blocks[0];
    expect(block.isSplit).toBe(true);
    expect(block.lanes).toHaveLength(2);
    expect(block.lanes[0]).toMatchObject({
      subgroupId: 'sg-a',
      tag: 'A',
      iconKey: 'PH',
      tone: 'PH',
      coachNote: 'Circles on mushroom\nScissor sets',
      lines: ['Circles on mushroom', 'Scissor sets'],
    });
    expect(block.lanes[1]).toMatchObject({
      subgroupId: 'sg-b',
      tag: 'B',
      iconKey: 'SR',
      tone: 'SR',
      coachNote: 'Iron cross holds',
      lines: ['Iron cross holds'],
    });
  });

  it('sets hasTrainingToday=false and resolves nextFutureBlock on rest days', () => {
    const group = makeGroup();
    const state = createBaseState({
      coachGroups: [group],
      coachRecurringPlans: [
        {
          id: 'g1:wed',
          groupId: 'g1',
          weekday: 'wed',
          isRest: false,
          updatedAt: '2026-12-19T10:00:00.000Z',
          sessions: [
            {
              id: 'sw',
              groupId: 'g1',
              startTime: '18:00',
              endTime: '19:00',
              name: 'Wed',
              isRest: false,
              blocks: [makeBlock({ id: 'b-wed', activity: 'HB', startTime: '18:00', endTime: '18:45', minutes: 45 })],
            },
          ],
        },
      ],
      coachDayPlans: [
        {
          id: '2026-12-22:g1',
          date: '2026-12-22', // Tuesday
          groupId: 'g1',
          isRest: true,
          sessions: [],
          updatedAt: '2026-12-19T10:00:00.000Z',
        },
      ],
    });

    const snapshot = buildCoachWidgetSnapshot({
      state,
      dateKey: '2026-12-22',
      isCoachProfile: true,
      theme: fallbackClassicPalette('light'),
      timer: createDefaultWidgetTimerSnapshot(999),
    });

    const schedule = snapshot.groups[0];
    expect(schedule.hasTrainingToday).toBe(false);
    expect(schedule.blocks).toEqual([]);
    expect(schedule.nextFutureBlock).toBeDefined();
    expect(schedule.nextFutureBlock?.id).toBe('b-wed');
    expect(schedule.nextFutureBlock?.iconKey).toBe('HB');
    expect(schedule.nextFutureBlock?.dayLabel).toBe('Wed');
  });

  it('builds groupQueues with only nativeFilePath tracks preserving coachGymnastMusicOrder', () => {
    const group = makeGroup();
    const state = createBaseState({
      coachGroups: [group],
      settings: {
        ...createBaseState().settings,
        coachGymnastMusicOrder: { g1: ['a2', 'a1', 'a3'] },
      },
      coachAthletes: [
        { id: 'a1', name: 'Alice', discipline: 'WAG', groupIds: ['g1'], subgroupByGroup: {}, skillsToLearn: [], notes: '', updatedAt: '' },
        { id: 'a2', name: 'Bianca', discipline: 'WAG', groupIds: ['g1'], subgroupByGroup: {}, skillsToLearn: [], notes: '', updatedAt: '' },
        { id: 'a3', name: 'Clara', discipline: 'WAG', groupIds: ['g1'], subgroupByGroup: {}, skillsToLearn: [], notes: '', updatedAt: '' },
      ],
      coachMusicTracks: [
        { id: 't1', title: 'Floor A', mimeType: 'audio/mpeg', durationSeconds: 90, sizeBytes: 1000, nativeFilePath: 'audio/t1.mp3', createdAt: '' },
        { id: 't2', title: 'Floor B', mimeType: 'audio/mpeg', durationSeconds: 88, sizeBytes: 1000, nativeFilePath: 'audio/t2.mp3', createdAt: '' },
        { id: 't3', title: 'Web Only', mimeType: 'audio/mpeg', durationSeconds: 75, sizeBytes: 1000, createdAt: '' },
      ],
      coachMusicAssignments: [
        { id: 'as1', trackId: 't1', targetType: 'GYMNAST', targetId: 'a1', trimStartSec: 1, trimEndSec: 85, leadInSilenceSec: 2, isPrimary: true, archived: false, order: 0, addedAt: '' },
        { id: 'as2', trackId: 't2', targetType: 'GYMNAST', targetId: 'a2', trimStartSec: 0, trimEndSec: 0, leadInSilenceSec: 0, isPrimary: true, archived: false, order: 0, addedAt: '' },
        { id: 'as3', trackId: 't3', targetType: 'GYMNAST', targetId: 'a3', trimStartSec: 0, trimEndSec: 0, leadInSilenceSec: 0, isPrimary: true, archived: false, order: 0, addedAt: '' },
      ],
    });

    const snapshot = buildCoachWidgetSnapshot({
      state,
      dateKey: '2026-12-21',
      isCoachProfile: true,
      theme: fallbackClassicPalette('light'),
      timer: createDefaultWidgetTimerSnapshot(100),
    });

    const queue = snapshot.groupQueues.g1;
    expect(queue).toHaveLength(2);
    expect(queue.map((t) => t.targetLabel)).toEqual(['Bianca', 'Alice']);
    expect(queue[0].relativePath).toBe('audio/t2.mp3');
    expect(queue[0].trimEndSec).toBe(88);
    expect(queue[1]).toMatchObject({
      assignmentId: 'as1',
      relativePath: 'audio/t1.mp3',
      trimStartSec: 1,
      trimEndSec: 85,
      leadInSilenceSec: 2,
      durationSec: 90,
    });
  });

  it('fills valid default timer presets when empty and returns empty groups for non-Coach profiles', () => {
    const state = createBaseState({ coachGroups: [makeGroup()] });
    const emptyTimer = {
      ...createDefaultWidgetTimerSnapshot(777),
      presetsSec: [],
      tabataPresets: [],
    };

    const snapshot = buildCoachWidgetSnapshot({
      state,
      dateKey: '2026-12-21',
      isCoachProfile: false,
      theme: fallbackClassicPalette('lite-dark'),
      timer: emptyTimer,
    });

    expect(snapshot.isCoachProfile).toBe(false);
    expect(snapshot.groups).toEqual([]);
    expect(snapshot.groupQueues).toEqual({});
    expect(snapshot.defaultGroupId).toBeNull();
    expect(snapshot.timer.presetsSec).toEqual([...DEFAULT_WIDGET_TIMER_PRESETS_SEC]);
    expect(snapshot.timer.tabataPresets).toEqual([...DEFAULT_WIDGET_TABATA_PRESETS]);
  });
});
