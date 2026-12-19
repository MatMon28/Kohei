import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { ALL_APPARATUS } from '../src/data/apparatus';
import { BUILTIN_PREP_CATEGORIES, PREP_ICONS } from '../src/data/prepCategories';
import { translations } from '../src/i18n/translations';
import type {
  AppState,
  CoachGroup,
  CoachPerson,
  CoachPlace,
  CoachPlannedBlock,
  CoachPlannedSession,
  PrepPlan,
} from '../src/types';
import { buildCoachPdfModel, type CoachPdfExportOptions } from '../src/utils/coachPdfModel';
import {
  CLASSIC_LIGHT_PALETTE,
  drawApparatusIcon,
  drawBackArrowIcon,
  drawKoheiFooterLogo,
  drawPrepIcon,
  getClassicTone,
} from '../src/utils/coachPdfVectors';
import { formatDay } from '../src/utils/dates';
import { PdfDocument } from '../src/utils/pdfWriter';

const MON = '2026-12-07';
const TUE = '2026-12-08';
const WED = '2026-12-09';
const THU = '2026-12-10';

function makeGroup(id: string, name: string, tone: CoachGroup['tone'], overrides: Partial<CoachGroup> = {}): CoachGroup {
  return {
    id,
    name,
    discipline: 'MAG',
    categoryIds: ['senior'],
    tone,
    coachIds: ['coach_1'],
    defaultPlaceId: 'place_main',
    trainingDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [
      { id: `${id}_a`, name: 'Group A', short: 'A', defaultCoachId: 'coach_1' },
      { id: `${id}_b`, name: 'Group B', short: 'B', defaultCoachId: 'coach_2' },
    ],
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeBlock(id: string, startTime: string, endTime: string, overrides: Partial<CoachPlannedBlock> = {}): CoachPlannedBlock {
  return {
    id,
    kind: 'APPARATUS',
    startTime,
    endTime,
    minutes: 60,
    splitBySubgroup: false,
    activity: 'FX',
    ...overrides,
  };
}

function makeSession(groupId: string, blocks: CoachPlannedBlock[], overrides: Partial<CoachPlannedSession> = {}): CoachPlannedSession {
  return {
    id: `sess_${groupId}_${blocks[0]?.id ?? 'empty'}`,
    groupId,
    startTime: blocks[0]?.startTime ?? '16:00',
    endTime: blocks[blocks.length - 1]?.endTime ?? '18:00',
    name: 'Session',
    isRest: false,
    blocks,
    ...overrides,
  };
}

function makeBaseState(groups: CoachGroup[]): AppState {
  const people: CoachPerson[] = [
    { id: 'coach_1', name: 'Elena Rossi', initials: 'ER', role: 'Head', tone: 'FX', isMe: true, updatedAt: '2026-12-01T10:00:00.000Z' },
    { id: 'coach_2', name: 'Marco Bianchi', initials: 'MB', role: 'Assistant', tone: 'SR', isMe: false, updatedAt: '2026-12-01T10:00:00.000Z' },
  ];
  const places: CoachPlace[] = [
    { id: 'place_main', name: 'Main Hall', tone: 'PB', order: 0 },
    { id: 'place_pit', name: 'Foam Pit', tone: 'VT', order: 1 },
  ];
  const prepPlans: PrepPlan[] = [
    {
      id: 'pp_strength',
      categoryId: 'conditioning',
      name: 'Core Strength A',
      mode: 'SETS_REPS',
      items: [{ id: 'ex_1', name: 'Hollow Hold', durationSeconds: 30, sets: [{ holdSeconds: 30 }, { holdSeconds: 30 }] }],
      isArchived: false,
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'pp_archived',
      categoryId: 'conditioning',
      name: 'Old Warmup',
      mode: 'SIMPLE',
      items: [{ id: 'ex_2', name: 'Jog' }],
      isArchived: true,
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ];
  return {
    ...emptyState(),
    settings: { ...emptyState().settings, weekStartsOnMonday: true },
    prepCategories: BUILTIN_PREP_CATEGORIES,
    prepPlans,
    coachPeople: people,
    coachPlaces: places,
    coachGroups: groups,
  };
}

function defaultOptions(overrides: Partial<CoachPdfExportOptions> = {}): CoachPdfExportOptions {
  return {
    mode: 'WEEK',
    date: WED,
    groupIds: [],
    hideDate: false,
    separateTimetablePerGroup: false,
    showRestDays: true,
    includeLocation: false,
    includeCoach: false,
    ...overrides,
  };
}

function must<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Expected ${label}`);
  return value;
}

describe('buildCoachPdfModel', () => {
  it('paginates DAY mode up to 6 groups per page in coachGroups order', () => {
    const groups = Array.from({ length: 7 }, (_, i) =>
      makeGroup(`g${i + 1}`, `Group ${i + 1}`, i % 2 === 0 ? 'FX' : 'SR'),
    );
    const state: AppState = {
      ...makeBaseState(groups),
      coachDayPlans: [
        {
          id: `${MON}:g1`,
          date: MON,
          groupId: 'g1',
          isRest: false,
          sessions: [makeSession('g1', [makeBlock('b1', '16:10', '17:05')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    };

    const model = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({
        mode: 'DAY',
        date: MON,
        groupIds: groups.map((g) => g.id).reverse(),
      }),
    );

    expect(model.mode).toBe('DAY');
    expect(model.date).toBe(MON);
    expect(model.timetablePages).toHaveLength(2);
    expect(model.timetablePages[0].columns.map((c) => c.headerLabel)).toEqual([
      'Group 1', 'Group 2', 'Group 3', 'Group 4', 'Group 5', 'Group 6',
    ]);
    expect(model.timetablePages[1].columns.map((c) => c.headerLabel)).toEqual(['Group 7']);
    expect(model.timetablePages[0].columns[0].isRest).toBe(false);
    expect(model.timetablePages[0].columns[0].subHeaders).toEqual([{ label: 'A' }, { label: 'B' }]);
    expect(model.timetablePages[0].columns[1].isRest).toBe(true);
    // 16:10–17:05 rounds outward to 16:00–17:30.
    expect(model.timetablePages[0].minMin).toBe(16 * 60);
    expect(model.timetablePages[0].maxMin).toBe(17 * 60 + 30);
    // Empty page falls back to 08:00–12:00.
    expect(model.timetablePages[1].minMin).toBe(8 * 60);
    expect(model.timetablePages[1].maxMin).toBe(12 * 60);
    expect(model.totalRotations).toBe(1);
    expect(model.totalLinkedPlans).toBe(0);
    expect(model.planCards).toEqual([]);
  });

  it('builds a single-group WEEK timetable normalized to weekStart', () => {
    const g1 = makeGroup('g1', 'Senior', 'FX');
    const state: AppState = {
      ...makeBaseState([g1]),
      coachDayPlans: [
        {
          id: `${MON}:g1`,
          date: MON,
          groupId: 'g1',
          isRest: false,
          sessions: [makeSession('g1', [makeBlock('b1', '15:00', '16:30', { activity: 'PB' })])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    };

    const model = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ mode: 'WEEK', date: WED, groupIds: ['g1'], showRestDays: true }),
    );

    expect(model.date).toBe(MON);
    expect(model.weekStart).toBe(MON);
    expect(model.weekEnd).toBe('2026-12-13');
    expect(model.timetablePages).toHaveLength(1);
    const page = model.timetablePages[0];
    expect(page.isOverlapPacked).toBe(false);
    expect(page.columns).toHaveLength(7);
    expect(page.columns[0].isRest).toBe(false);
    expect(page.columns[0].subHeaders).toEqual([{ label: 'A' }, { label: 'B' }]);
    expect(page.columns[0].tiles[0]).toMatchObject({
      laneIndex: 0,
      laneCount: 1,
      showGroupTag: false,
      activity: 'PB',
      planCardId: undefined,
    });
    expect(page.columns[1].isRest).toBe(true);
    expect(page.columns[1].tiles).toEqual([]);
  });

  it('places 2 groups side by side on 1 shared WEEK page and respects separateTimetablePerGroup', () => {
    const g1 = makeGroup('g1', 'Junior', 'FX');
    const g2 = makeGroup('g2', 'Senior', 'SR');
    const state: AppState = {
      ...makeBaseState([g1, g2]),
      coachDayPlans: [
        {
          id: `${MON}:g1`,
          date: MON,
          groupId: 'g1',
          isRest: false,
          sessions: [makeSession('g1', [makeBlock('b1', '16:00', '17:00')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: `${MON}:g2`,
          date: MON,
          groupId: 'g2',
          isRest: false,
          sessions: [makeSession('g2', [makeBlock('b2', '16:00', '17:30')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    };

    const shared = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1', 'g2'], separateTimetablePerGroup: false }),
    );
    expect(shared.timetablePages).toHaveLength(1);
    expect(shared.timetablePages[0].isOverlapPacked).toBe(false);
    expect(shared.timetablePages[0].columns[0].subHeaders).toEqual([
      { label: 'Junior', tone: 'FX' },
      { label: 'Senior', tone: 'SR' },
    ]);
    const monTiles = shared.timetablePages[0].columns[0].tiles;
    expect(monTiles.find((t) => t.groupId === 'g1')).toMatchObject({ laneIndex: 0, laneCount: 2, showGroupTag: false });
    expect(monTiles.find((t) => t.groupId === 'g2')).toMatchObject({ laneIndex: 1, laneCount: 2, showGroupTag: false });

    const separated = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1', 'g2'], separateTimetablePerGroup: true }),
    );
    expect(separated.timetablePages).toHaveLength(2);
    expect(separated.timetablePages[0].groups.map((g) => g.id)).toEqual(['g1']);
    expect(separated.timetablePages[1].groups.map((g) => g.id)).toEqual(['g2']);
  });

  it('packs 3 groups with <=2 concurrent overlaps onto 1 shared page (treating back-to-back as non-overlapping)', () => {
    const g1 = makeGroup('g1', 'G1', 'FX');
    const g2 = makeGroup('g2', 'G2', 'SR');
    const g3 = makeGroup('g3', 'G3', 'PB');
    const state: AppState = {
      ...makeBaseState([g1, g2, g3]),
      coachDayPlans: [
        {
          id: `${MON}:g1`,
          date: MON,
          groupId: 'g1',
          isRest: false,
          sessions: [makeSession('g1', [makeBlock('b1', '16:00', '18:00')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: `${MON}:g2`,
          date: MON,
          groupId: 'g2',
          isRest: false,
          sessions: [makeSession('g2', [makeBlock('b2', '16:00', '17:00')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: `${MON}:g3`,
          date: MON,
          groupId: 'g3',
          isRest: false,
          sessions: [
            makeSession('g3', [
              makeBlock('b3a', '17:00', '18:00'),
              makeBlock('b3b', '18:30', '19:30'),
            ]),
          ],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    };

    const model = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1', 'g2', 'g3'], showRestDays: false }),
    );

    expect(model.timetablePages).toHaveLength(1);
    const page = model.timetablePages[0];
    expect(page.isOverlapPacked).toBe(true);
    expect(page.columns).toHaveLength(1);
    expect(page.columns[0].subHeaders).toEqual([]);

    const tiles = page.columns[0].tiles;
    const t1 = must(tiles.find((t) => t.groupId === 'g1'), 'g1 tile');
    const t2 = must(tiles.find((t) => t.groupId === 'g2'), 'g2 tile');
    const t3a = must(tiles.find((t) => t.id.endsWith(':b3a')), 'b3a tile');
    const t3b = must(tiles.find((t) => t.id.endsWith(':b3b')), 'b3b tile');

    expect(t1.showGroupTag).toBe(true);
    expect(t1.laneCount).toBe(2);
    expect(t2.laneCount).toBe(2);
    expect(t3a.laneCount).toBe(2);
    expect(t2.laneIndex).not.toBe(t1.laneIndex);
    expect(t3a.laneIndex).not.toBe(t1.laneIndex);
    // Non-overlapping evening block takes full column width.
    expect(t3b.laneIndex).toBe(0);
    expect(t3b.laneCount).toBe(1);
    expect(t3b.showGroupTag).toBe(true);
  });

  it('splits 3+ groups across pages when 3-way overlap occurs and packs compatible groups', () => {
    const g1 = makeGroup('g1', 'G1', 'FX');
    const g2 = makeGroup('g2', 'G2', 'SR');
    const g3 = makeGroup('g3', 'G3', 'PB');
    const g4 = makeGroup('g4', 'G4', 'VT');
    const state: AppState = {
      ...makeBaseState([g1, g2, g3, g4]),
      coachDayPlans: [
        {
          id: `${MON}:g1`, date: MON, groupId: 'g1', isRest: false,
          sessions: [makeSession('g1', [makeBlock('b1', '16:00', '18:00')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: `${MON}:g2`, date: MON, groupId: 'g2', isRest: false,
          sessions: [makeSession('g2', [makeBlock('b2', '16:00', '18:00')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: `${MON}:g3`, date: MON, groupId: 'g3', isRest: false,
          sessions: [makeSession('g3', [makeBlock('b3', '16:00', '18:00')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: `${MON}:g4`, date: MON, groupId: 'g4', isRest: false,
          sessions: [makeSession('g4', [makeBlock('b4', '19:00', '20:00')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    };

    const model = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1', 'g2', 'g3', 'g4'] }),
    );

    expect(model.timetablePages).toHaveLength(2);
    expect(model.timetablePages[0].groups.map((g) => g.id)).toEqual(['g1', 'g2', 'g4']);
    expect(model.timetablePages[0].isOverlapPacked).toBe(true);
    expect(model.timetablePages[1].groups.map((g) => g.id)).toEqual(['g3']);
    expect(model.timetablePages[1].isOverlapPacked).toBe(false);
  });

  it('handles showRestDays=false and hideDate toggling cleanly', () => {
    const g1 = makeGroup('g1', 'Senior', 'FX');
    const state: AppState = {
      ...makeBaseState([g1]),
      coachDayPlans: [
        {
          id: `${TUE}:g1`,
          date: TUE,
          groupId: 'g1',
          isRest: false,
          sessions: [makeSession('g1', [makeBlock('b1', '16:00', '17:00')])],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    };

    const withDate = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1'], showRestDays: false, hideDate: false }),
    );
    expect(withDate.timetablePages[0].columns).toHaveLength(1);
    expect(withDate.timetablePages[0].columns[0].headerLabel).toBe(formatDay(TUE, 'en', 'long'));

    const withoutDate = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1'], showRestDays: false, hideDate: true }),
    );
    expect(withoutDate.timetablePages[0].columns[0].headerLabel).toBe(translations.en.plan.weekdays.tue);

    // Completely empty week with showRestDays=false yields 0 columns and safe fallback bounds.
    const emptyWeek = buildCoachPdfModel(
      makeBaseState([g1]),
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1'], showRestDays: false }),
    );
    expect(emptyWeek.timetablePages[0].columns).toEqual([]);
    expect(emptyWeek.timetablePages[0].minMin).toBe(8 * 60);
    expect(emptyWeek.timetablePages[0].maxMin).toBe(12 * 60);
  });

  it('gates location/coach fields and connects only blocks/lanes with notes or PrepPlans', () => {
    const g1 = makeGroup('g1', 'G1', 'FX');
    const g2 = makeGroup('g2', 'G2', 'SR');
    const state: AppState = {
      ...makeBaseState([g1, g2]),
      coachDayPlans: [
        {
          id: `${THU}:g1`,
          date: THU,
          groupId: 'g1',
          isRest: false,
          sessions: [
            makeSession('g1', [
              makeBlock('b_unlinked', '16:00', '16:30', { notes: '   \n  ' }),
              makeBlock('b_split', '16:30', '17:30', {
                placeId: 'place_pit',
                splitBySubgroup: true,
                bySubgroup: {
                  g1_a: { kind: 'APPARATUS', activity: 'VT', notes: 'Stuck landings\nVideo check' },
                  g1_b: { kind: 'APPARATUS', activity: 'PB' },
                  g1_c: {
                    kind: 'PREP',
                    activity: 'conditioning',
                    title: 'core strength a',
                    laneName: 'Core',
                    coachIdOverride: 'coach_2',
                  },
                },
              }),
            ]),
          ],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: `${MON}:g2`,
          date: MON,
          groupId: 'g2',
          isRest: false,
          sessions: [
            makeSession('g2', [
              makeBlock('b_archived_fallback', '15:00', '15:30', {
                kind: 'PREP',
                activity: 'conditioning',
                title: 'Old Warmup',
              }),
              makeBlock('b_late', '18:00', '19:00', { notes: 'Evening bar sets' }),
              makeBlock('b_early', '16:00', '17:00', { notes: 'Early floor drills' }),
            ]),
          ],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: `${MON}:g1`,
          date: MON,
          groupId: 'g1',
          isRest: false,
          sessions: [
            makeSession('g1', [
              makeBlock('b_g1_mon', '19:00', '20:00', { prepPlanId: 'pp_archived' }),
            ]),
          ],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    };

    const minimal = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1', 'g2'], includeLocation: false, includeCoach: false }),
    );

    // Unlinked blocks and unlinked split lane have no planCardId.
    const thuTiles = must(minimal.timetablePages[0].columns.find((c) => c.date === THU), 'THU column').tiles;
    const unlinkedTile = must(thuTiles.find((t) => t.id.endsWith(':b_unlinked')), 'unlinked tile');
    expect(unlinkedTile.planCardId).toBeUndefined();

    const splitTile = must(thuTiles.find((t) => t.id.endsWith(':b_split')), 'split tile');
    expect(splitTile.isSplit).toBe(true);
    expect(splitTile.planCardId).toBeUndefined();
    expect(splitTile.lanes).toHaveLength(3);
    expect(splitTile.lanes[0].planCardId).toBeDefined();
    expect(splitTile.lanes[1].planCardId).toBeUndefined();
    expect(splitTile.lanes[2].planCardId).toBeDefined();

    // Archived prep plan does NOT match by title fallback.
    const monTiles = must(minimal.timetablePages[0].columns.find((c) => c.date === MON), 'MON column').tiles;
    expect(must(monTiles.find((t) => t.id.endsWith(':b_archived_fallback')), 'archived tile').planCardId).toBeUndefined();

    // Strict Day -> Group (g1 before g2) -> Time -> Subgroup lane order.
    expect(minimal.planCards.map((c) => c.id)).toEqual([
      `plan:${MON}:g1:b_g1_mon`,
      `plan:${MON}:g2:b_early`,
      `plan:${MON}:g2:b_late`,
      `plan:${THU}:g1:b_split:g1_a`,
      `plan:${THU}:g1:b_split:g1_c`,
    ]);
    expect(minimal.totalLinkedPlans).toBe(5);
    expect(minimal.planCards[3].subgroupLabel).toBe('Group A');
    expect(minimal.planCards[4].subgroupLabel).toBe('Core');
    expect(minimal.planCards[4].prepPlan?.name).toBe('Core Strength A');
    // Defaults omit location & coaches.
    expect(minimal.planCards[3].placeName).toBeUndefined();
    expect(minimal.planCards[3].placeTone).toBeUndefined();
    expect(minimal.planCards[3].coaches).toEqual([]);

    const detailed = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1', 'g2'], includeLocation: true, includeCoach: true }),
    );
    expect(detailed.planCards[3].placeName).toBe('Foam Pit');
    expect(detailed.planCards[3].placeTone).toBe('VT');
    expect(detailed.planCards[3].coaches).toEqual([{ name: 'Elena Rossi', tone: 'FX' }]);
    expect(detailed.planCards[4].coaches).toEqual([{ name: 'Marco Bianchi', tone: 'SR' }]);
  });

  it('separates warm-up tone from Floor green and omits duplicate prep plan customLabel', () => {
    const g1 = makeGroup('g1', 'G1', 'FX');
    const state: AppState = {
      ...makeBaseState([g1]),
      prepPlans: [
        {
          id: 'pp_warm',
          categoryId: 'warmup',
          name: 'General Warm-up 20′',
          mode: 'SIMPLE',
          items: [],
          isArchived: false,
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      coachDayPlans: [
        {
          id: `${MON}:g1`,
          date: MON,
          groupId: 'g1',
          isRest: false,
          sessions: [
            makeSession('g1', [
              makeBlock('b_warm', '16:00', '16:30', {
                kind: 'PREP',
                activity: 'warmup',
                title: 'General Warm-up 20′',
                prepPlanId: 'pp_warm',
              }),
            ]),
          ],
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    };

    const model = buildCoachPdfModel(
      state,
      'en',
      translations.en,
      defaultOptions({ groupIds: ['g1'], mode: 'DAY', date: MON }),
    );
    expect(model.timetablePages[0].columns[0].tiles[0].tone).toBe('CORAL');
    expect(model.planCards[0].tone).toBe('CORAL');
    expect(model.planCards[0].customLabel).toBeUndefined();
  });
});

describe('coachPdfVectors', () => {
  it('maps Classic Light tones and renders all apparatus/prep/navigation/logo vectors', () => {
    expect(CLASSIC_LIGHT_PALETTE.canvas).toEqual([0xef / 255, 0xe9 / 255, 0xdd / 255]);
    expect(getClassicTone('FX').ink).toEqual([0x17 / 255, 0x43 / 255, 0x2a / 255]);
    expect(getClassicTone('UNKNOWN_TONE').bg).toEqual(CLASSIC_LIGHT_PALETTE.inset);

    const doc = new PdfDocument();
    const page = doc.addPage();
    ALL_APPARATUS.forEach((app, i) => {
      drawApparatusIcon(page, app, 40 + i * 30, 40, 18, CLASSIC_LIGHT_PALETTE.ink);
    });
    PREP_ICONS.forEach((icon, i) => {
      drawPrepIcon(page, icon, 40 + i * 30, 80, 18, getClassicTone('COND').ink);
    });
    drawBackArrowIcon(page, 40, 120, 14, CLASSIC_LIGHT_PALETTE.ink);
    drawKoheiFooterLogo(page, 40, 160, 16);

    const bytes = doc.toUint8Array();
    expect(bytes.byteLength).toBeGreaterThan(1000);
  });
});
