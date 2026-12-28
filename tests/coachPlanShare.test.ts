import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  AppState,
  CoachGroup,
  CoachPerson,
  CoachPlace,
  PrepCategory,
  PrepPlan,
  SharedPlanBundle,
} from '../src/types';
import { SHARED_PLAN_FORMAT, SHARED_PLAN_VERSION } from '../src/types';
import {
  SAFE_PLAN_LINK_MAX_CHARS,
  buildCoachSharedPlanBundle,
  buildSharePlanLink,
  decodeSharedPlanToken,
  encodeSharedPlanToken,
  isShareLinkTooLarge,
  parseSharedPlanInput,
  serializeSharedPlanJson,
  sharedPlanFilename,
} from '../src/utils/coachPlanShare';
import {
  applySharedPlanImport,
  computeSharedPlanImportDefaults,
} from '../src/utils/coachPlanShareImport';

const NOW = '2026-12-20T10:00:00.000Z';
const WEEK_START = '2026-12-21'; // Monday
const MON = '2026-12-21';
const TUE = '2026-12-22';
const WED = '2026-12-23';

function makeBaseState(overrides: Partial<AppState> = {}): AppState {
  return {
    schemaVersion: 1,
    profile: null,
    settings: {
      theme: 'classic',
      monoHue: '#3b82f6',
      colorMode: 'light',
      animationStyle: 'normal',
      hapticsEnabled: false,
      weekStartsOnMonday: true,
      trainingDockButtons: ['FX', 'PH', 'SR', 'VT', 'PB', 'HB'],
      visiblePrepCategories: [],
      defaultSessionDurationMinutes: 120,
      defaultApparatusDurationMinutes: {},
      lastLogPreferences: { byApparatus: {}, byTarget: {} },
    },
    skills: [],
    learningSkills: [],
    routines: [],
    routineAttempts: [],
    vaultAttempts: [],
    skillAttempts: [],
    prepCategories: [],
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
    coachPlaces: [],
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

function makeSenderFixture(): { state: AppState; group: CoachGroup } {
  const placeMain: CoachPlace = {
    id: 'place-main',
    name: 'Palestra Nord',
    tone: 'FX',
    order: 0,
    updatedAt: NOW,
  };
  const placeAux: CoachPlace = {
    id: 'place-aux',
    name: 'Sala Elastici',
    tone: 'VT',
    order: 1,
    updatedAt: NOW,
  };
  const placeUnused: CoachPlace = {
    id: 'place-unused',
    name: 'Outdoor Track',
    order: 2,
    updatedAt: NOW,
  };

  const coachHead: CoachPerson = {
    id: 'coach-head',
    name: 'Marco Rossi',
    initials: 'MR',
    role: 'Head Coach',
    tone: 'FX',
    isMe: true,
    updatedAt: NOW,
  };
  const coachGuest: CoachPerson = {
    id: 'coach-guest',
    name: 'Giulia Bianchi',
    initials: 'GB',
    role: 'Assistant',
    tone: 'PB',
    isMe: false,
    updatedAt: NOW,
  };
  const coachUnused: CoachPerson = {
    id: 'coach-unused',
    name: 'Unused Coach',
    initials: 'UC',
    role: 'Guest',
    tone: 'NEUTRAL',
    isMe: false,
    updatedAt: NOW,
  };

  const builtinCat: PrepCategory = {
    id: 'conditioning',
    nameEn: 'Conditioning',
    icon: 'FLAME',
    tone: 'COND',
    isBuiltin: true,
    order: 0,
  };
  const customCat: PrepCategory = {
    id: 'cat-prehab',
    nameEn: 'Prehab',
    nameIt: 'Prevenzione',
    icon: 'SHIELD',
    tone: 'CORAL',
    isBuiltin: false,
    order: 1,
  };
  const unusedCustomCat: PrepCategory = {
    id: 'cat-unused',
    nameEn: 'Unused Cat',
    icon: 'ZAP',
    tone: 'LIME',
    isBuiltin: false,
    order: 2,
  };

  const savedPlan: PrepPlan = {
    id: 'prep-core',
    categoryId: 'cat-prehab',
    name: 'Core Stability',
    mode: 'SETS_REPS',
    groupIds: ['grp-src'],
    items: [
      {
        id: 'ex-1',
        name: 'Hollow Hold',
        sets: [
          {
            reps: 10,
            holdSeconds: 30,
            weightKg: 5,
            restSeconds: 45,
            status: 'DONE',
            achievedReps: 8,
            achievedHoldSeconds: 25,
            actualWeightKg: 4,
            note: 'Good form',
          },
        ],
      },
    ],
    isArchived: false,
    updatedAt: NOW,
  };

  const inlinePlan: PrepPlan = {
    id: 'prep-inline',
    categoryId: 'conditioning',
    name: 'Quick Warmup',
    mode: 'SIMPLE',
    items: [{ id: 'ex-2', name: 'Jumping Jacks', reps: 40 }],
    isArchived: false,
    updatedAt: NOW,
  };

  const group: CoachGroup = {
    id: 'grp-src',
    name: 'Élite GAM',
    discipline: 'MAG',
    categoryIds: [],
    tone: 'FX',
    coachIds: ['coach-head'],
    defaultPlaceId: 'place-main',
    trainingDays: ['mon', 'wed'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [
      { id: 'sg-a', name: 'Group A', short: 'A' },
      { id: 'sg-b', name: 'Group B', short: 'B' },
    ],
    updatedAt: NOW,
  };

  const state = makeBaseState({
    coachPlaces: [placeMain, placeAux, placeUnused],
    coachPeople: [coachHead, coachGuest, coachUnused],
    prepCategories: [builtinCat, customCat, unusedCustomCat],
    prepPlans: [savedPlan],
    coachGroups: [group],
    coachDayPlans: [
      {
        id: `${MON}:grp-src`,
        date: MON,
        groupId: 'grp-src',
        isRest: false,
        sessions: [
          {
            id: 'sess-mon',
            groupId: 'grp-src',
            startTime: '16:00',
            endTime: '18:00',
            name: 'Monday Session',
            isRest: false,
            blocks: [
              {
                id: 'blk-prep',
                kind: 'PREP',
                startTime: '16:00',
                endTime: '16:30',
                minutes: 30,
                placeId: 'place-aux',
                coachIdOverride: 'coach-guest',
                splitBySubgroup: false,
                activity: 'cat-prehab',
                prepPlanId: 'prep-core',
                title: 'Core Circuit',
              },
              {
                id: 'blk-split',
                kind: 'APPARATUS',
                startTime: '16:30',
                endTime: '18:00',
                minutes: 90,
                splitBySubgroup: true,
                activity: 'FX',
                bySubgroup: {
                  'sg-a': {
                    kind: 'APPARATUS',
                    activity: 'FX',
                    laneName: 'Seniors',
                  },
                  'sg-b': {
                    kind: 'PREP',
                    activity: 'conditioning',
                    inlinePrepPlan: inlinePlan,
                    laneName: 'Juniors',
                  },
                },
              },
            ],
          },
        ],
        updatedAt: NOW,
      },
      {
        id: `${WED}:grp-src`,
        date: WED,
        groupId: 'grp-src',
        isRest: true,
        sessions: [],
        updatedAt: NOW,
      },
    ],
  });

  return { state, group };
}

function makeSampleBundle(): SharedPlanBundle {
  const { state, group } = makeSenderFixture();
  return buildCoachSharedPlanBundle(state, group, {
    scope: 'MULTI_DAY',
    weekStart: WEEK_START,
    dates: [WED, MON, MON],
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('coachPlanShare codec & bundle builder', () => {
  it('builds a deduplicated, chronologically sorted bundle with only referenced metadata and sanitized PrepPlans', () => {
    const bundle = makeSampleBundle();

    expect(bundle.format).toBe(SHARED_PLAN_FORMAT);
    expect(bundle.version).toBe(SHARED_PLAN_VERSION);
    expect(bundle.kind).toBe('COACH_PLAN');
    expect(bundle.days.map((d) => d.sourceDate)).toEqual([MON, WED]);
    expect(bundle.days.map((d) => d.weekday)).toEqual(['mon', 'wed']);

    // Only used places (default place-main via session + place-aux via block)
    expect(bundle.places.map((p) => p.id).sort()).toEqual(['place-aux', 'place-main']);
    // Only used coaches (group.coachIds + block override)
    expect(bundle.coaches.map((c) => c.id).sort()).toEqual(['coach-guest', 'coach-head']);
    // Only non-builtin referenced prep categories
    expect(bundle.prepCategories.map((c) => c.id)).toEqual(['cat-prehab']);

    // Both saved and inline PrepPlans collected once at top level
    expect(bundle.prepPlans.map((p) => p.id).sort()).toEqual(['prep-core', 'prep-inline']);
    const exportedCore = bundle.prepPlans.find((p) => p.id === 'prep-core');
    expect(exportedCore?.groupIds).toBeUndefined();
    const exportedSet = exportedCore?.items[0].sets?.[0];
    expect(exportedSet).toEqual({ reps: 10, holdSeconds: 30, weightKg: 5, restSeconds: 45 });
    expect(exportedSet?.status).toBeUndefined();
    expect(exportedSet?.achievedReps).toBeUndefined();
    expect(exportedSet?.achievedHoldSeconds).toBeUndefined();
    expect(exportedSet?.actualWeightKg).toBeUndefined();
    expect(exportedSet?.note).toBeUndefined();

    // Inline prep plan promoted to prepPlanId and removed from day block lane
    const splitLaneB = bundle.days[0].sessions[0].blocks[1].bySubgroup?.['sg-b'];
    expect(splitLaneB?.prepPlanId).toBe('prep-inline');
    expect(splitLaneB?.inlinePrepPlan).toBeUndefined();
  });

  it('round-trips encodeSharedPlanToken and decodeSharedPlanToken (compressed and uncompressed fallback)', async () => {
    const bundle = makeSampleBundle();

    const compressedToken = await encodeSharedPlanToken(bundle);
    expect(compressedToken.startsWith('KP1:')).toBe(true);
    const decodedCompressed = await decodeSharedPlanToken(compressedToken);
    expect(decodedCompressed).toEqual(bundle);

    // Simulate missing CompressionStream -> KP1U: fallback
    vi.stubGlobal('CompressionStream', undefined);
    const rawToken = await encodeSharedPlanToken(bundle);
    expect(rawToken.startsWith('KP1U:')).toBe(true);
    const decodedRaw = await decodeSharedPlanToken(rawToken);
    expect(decodedRaw).toEqual(bundle);
  });

  it('parses links from #plan=, ?plan=, kohei://plan?p=, messenger text, encoded colons, and raw JSON', async () => {
    const bundle = makeSampleBundle();
    const token = await encodeSharedPlanToken(bundle);

    expect(await parseSharedPlanInput(`https://kohei.app/app/#plan=${token}`)).toEqual(bundle);
    expect(await parseSharedPlanInput(`https://kohei.app/app/?plan=${encodeURIComponent(token)}&foo=1`)).toEqual(bundle);
    expect(await parseSharedPlanInput(`kohei://plan?p=${token}`)).toEqual(bundle);
    expect(await parseSharedPlanInput(`kohei://plan#${token}`)).toEqual(bundle);
    expect(
      await parseSharedPlanInput(`Ciao! Ecco il piano della settimana:\nkohei://plan?p=${token}\nBuon lavoro!`),
    ).toEqual(bundle);
    expect(
      await parseSharedPlanInput(`Check this token: ${token.replace(':', '%3A')} thanks`),
    ).toEqual(bundle);
    expect(await parseSharedPlanInput(serializeSharedPlanJson(bundle))).toEqual(bundle);
  });

  it('rejects invalid inputs cleanly', async () => {
    await expect(parseSharedPlanInput('')).rejects.toThrow();
    await expect(parseSharedPlanInput('hello world')).rejects.toThrow();
    await expect(decodeSharedPlanToken('BAD:abc')).rejects.toThrow();
    await expect(decodeSharedPlanToken('KP1:!!!invalid!!!')).rejects.toThrow();
    await expect(parseSharedPlanInput('{"format":"wrong","version":1}')).rejects.toThrow();
    await expect(
      parseSharedPlanInput(JSON.stringify({ ...makeSampleBundle(), version: 99 })),
    ).rejects.toThrow();
    await expect(
      parseSharedPlanInput(
        JSON.stringify({ ...makeSampleBundle(), group: { ...makeSampleBundle().group, name: '   ' } }),
      ),
    ).rejects.toThrow();
  });

  it('builds environment-aware links, checks size threshold, and sanitizes filenames', () => {
    expect(buildSharePlanLink('KP1:abc')).toBe('kohei://plan?p=KP1:abc');
    expect(isShareLinkTooLarge('x'.repeat(SAFE_PLAN_LINK_MAX_CHARS))).toBe(false);
    expect(isShareLinkTooLarge('x'.repeat(SAFE_PLAN_LINK_MAX_CHARS + 1))).toBe(true);

    vi.stubGlobal('window', {
      location: {
        protocol: 'https:',
        hostname: 'kohei.example.com',
        origin: 'https://kohei.example.com',
        pathname: '/app/',
      },
    });
    expect(buildSharePlanLink('KP1:abc')).toBe('https://kohei.example.com/app/#plan=KP1:abc');

    vi.stubGlobal('window', {
      location: {
        protocol: 'http:',
        hostname: 'localhost',
        origin: 'http://localhost:5173',
        pathname: '/',
      },
    });
    expect(buildSharePlanLink('KP1:abc')).toBe('kohei://plan?p=KP1:abc');

    const bundle = makeSampleBundle();
    expect(sharedPlanFilename(bundle)).toBe(`kohei-plan-elite-gam-${MON}.kohei-plan.json`);
  });
});

describe('coachPlanShareImport defaults & application engine', () => {
  it('defaults to TEMPORARY when no exact group match exists, excludes temp groups, and ranks similar groups first', () => {
    const bundle = makeSampleBundle(); // group.name = 'Élite GAM'
    const state = makeBaseState({
      coachGroups: [
        {
          id: 'g-other',
          name: 'Baby Gym',
          discipline: 'BOTH',
          categoryIds: [],
          tone: 'LIME',
          coachIds: [],
          trainingDays: [],
          startTime: '15:00',
          endTime: '16:00',
          subgroups: [],
          updatedAt: NOW,
        },
        {
          id: 'g-temp',
          name: 'Élite GAM',
          discipline: 'MAG',
          categoryIds: [],
          tone: 'FX',
          coachIds: [],
          trainingDays: [],
          startTime: '16:00',
          endTime: '18:00',
          subgroups: [],
          isTemporary: true,
          updatedAt: NOW,
        },
        {
          id: 'g-sim',
          name: 'Elite GAM Junior',
          discipline: 'MAG',
          categoryIds: [],
          tone: 'PH',
          coachIds: [],
          trainingDays: [],
          startTime: '16:00',
          endTime: '18:00',
          subgroups: [],
          updatedAt: NOW,
        },
      ],
      coachPlaces: [
        // Distinct place sharing only one word ("Palestra") should default to NEW
        { id: 'local-south', name: 'Palestra Sud', order: 0 },
      ],
      coachPeople: [
        { id: 'local-marco', name: 'Marco Rossi', initials: 'MR', role: 'Coach', tone: 'FX', isMe: true, updatedAt: NOW },
      ],
    });

    const defaults = computeSharedPlanImportDefaults(state, bundle, WEEK_START);

    expect(defaults.targetGroup).toEqual({ mode: 'TEMPORARY' });
    expect(defaults.exactGroupMatchId).toBeUndefined();
    expect(defaults.rankedGroupIds).toEqual(['g-sim', 'g-other']);
    expect(defaults.applyMode).toBe('OVERRIDE');
    expect(defaults.saveAsTemplate).toBe(false);
    expect(defaults.savePrepPlanIds).toEqual([]);
    expect(defaults.placeMappings['place-main']).toEqual({ mode: 'NEW' });
    expect(defaults.placeMappings['place-aux']).toEqual({ mode: 'NEW' });
    expect(defaults.coachMappings['coach-head']).toEqual({ mode: 'EXISTING', id: 'local-marco' });
    expect(defaults.coachMappings['coach-guest']).toEqual({ mode: 'NEW' });
    expect(defaults.dayAssignments).toEqual({ mon: 0, wed: 1 });
  });

  it('selects EXISTING group automatically on exact normalized name match', () => {
    const bundle = makeSampleBundle();
    const state = makeBaseState({
      coachGroups: [
        {
          id: 'g-exact',
          name: '  élite   gam ',
          discipline: 'MAG',
          categoryIds: [],
          tone: 'FX',
          coachIds: [],
          trainingDays: [],
          startTime: '16:00',
          endTime: '18:00',
          subgroups: [],
          updatedAt: NOW,
        },
      ],
    });

    const defaults = computeSharedPlanImportDefaults(state, bundle, WEEK_START);
    expect(defaults.targetGroup).toEqual({ mode: 'EXISTING', groupId: 'g-exact' });
    expect(defaults.exactGroupMatchId).toBe('g-exact');
  });

  it('creates a temporary group, forces OVERRIDE, keeps PrepPlans inline by default, reorders days, and omits template groupId', () => {
    const bundle = makeSampleBundle();
    const baseState = makeBaseState();

    const result = applySharedPlanImport(baseState, bundle, {
      targetGroup: { mode: 'TEMPORARY' },
      targetWeekStart: WEEK_START,
      applyMode: 'RECURRING', // must be forced to OVERRIDE for temporary groups
      saveAsTemplate: true,
      templateName: 'Guest Week',
      savePrepPlanIds: [],
      placeMappings: {
        'place-main': { mode: 'NEW' },
        'place-aux': { mode: 'NONE' },
      },
      coachMappings: {
        'coach-head': { mode: 'NEW' },
        'coach-guest': { mode: 'NONE' },
      },
      dayAssignments: {
        tue: 0, // reorder Monday source day onto Tuesday
        mon: null,
        wed: 1,
      },
    });

    // Pure: baseState untouched
    expect(baseState.coachGroups).toHaveLength(0);
    expect(baseState.coachDayPlans).toHaveLength(0);

    // Temporary group created
    const createdGroup = result.state.coachGroups.find((g) => g.id === result.targetGroupId);
    expect(createdGroup?.isTemporary).toBe(true);
    expect(createdGroup?.name).toBe('Élite GAM');

    // Forced OVERRIDE (no recurring plans created)
    expect(result.state.coachRecurringPlans).toHaveLength(0);
    expect(result.state.coachDayPlans.map((d) => d.date).sort()).toEqual([TUE, WED]);
    expect(result.focusDate).toBe(TUE);

    // Custom prep category appended
    expect(result.state.prepCategories.map((c) => c.nameEn)).toEqual(['Prehab']);

    // Prep plans kept inline (not saved to state.prepPlans)
    expect(result.state.prepPlans).toHaveLength(0);
    const tuePlan = result.state.coachDayPlans.find((d) => d.date === TUE);
    const tueSession = tuePlan?.sessions[0];
    const prepBlock = tueSession?.blocks[0];
    expect(prepBlock?.prepPlanId).toBeUndefined();
    expect(prepBlock?.inlinePrepPlan?.name).toBe('Core Stability');
    expect(prepBlock?.placeId).toBeUndefined(); // NONE mapping
    expect(prepBlock?.coachIdOverride).toBeUndefined(); // NONE mapping

    // Session place created as NEW
    expect(result.state.coachPlaces).toHaveLength(1);
    expect(tueSession?.placeId).toBe(result.state.coachPlaces[0].id);

    // Inline plan inside split lane preserved
    const splitLanes = Object.values(tueSession?.blocks[1].bySubgroup ?? {});
    const laneWithInline = splitLanes.find((l) => l.inlinePrepPlan?.name === 'Quick Warmup');
    expect(laneWithInline).toBeDefined();
    expect(laneWithInline?.prepPlanId).toBeUndefined();

    // Template saved without groupId because target is temporary
    expect(result.state.coachPlanTemplates).toHaveLength(1);
    expect(result.state.coachPlanTemplates[0].name).toBe('Guest Week');
    expect(result.state.coachPlanTemplates[0].groupId).toBeUndefined();

    // Re-importing into TEMPORARY reuses the existing temporary group
    const second = applySharedPlanImport(result.state, bundle, {
      targetGroup: { mode: 'TEMPORARY' },
      targetWeekStart: WEEK_START,
      applyMode: 'OVERRIDE',
      saveAsTemplate: false,
      savePrepPlanIds: [],
      placeMappings: {
        'place-main': { mode: 'EXISTING', id: result.state.coachPlaces[0].id },
        'place-aux': { mode: 'NONE' },
      },
      coachMappings: {
        'coach-head': { mode: 'EXISTING', id: result.state.coachPeople[0].id },
        'coach-guest': { mode: 'NONE' },
      },
      dayAssignments: { mon: 0 },
    });
    expect(second.state.coachGroups).toHaveLength(1);
    expect(second.targetGroupId).toBe(result.targetGroupId);
  });

  it('saves selected PrepPlans to library, maps EXISTING entities, remaps subgroup lanes by position, and supports RECURRING mode', () => {
    const bundle = makeSampleBundle();
    const targetGroup: CoachGroup = {
      id: 'target-grp',
      name: 'Senior MAG',
      discipline: 'MAG',
      categoryIds: [],
      tone: 'SR',
      coachIds: ['local-coach'],
      trainingDays: ['mon', 'wed'],
      startTime: '17:00',
      endTime: '19:00',
      subgroups: [
        { id: 't-sg-1', name: 'Red', short: 'R' },
        { id: 't-sg-2', name: 'Blue', short: 'B' },
      ],
      updatedAt: NOW,
    };
    const baseState = makeBaseState({
      coachGroups: [targetGroup],
      coachPlaces: [{ id: 'local-place', name: 'Main Hall', order: 0 }],
      coachPeople: [
        { id: 'local-coach', name: 'Elena Vance', initials: 'EV', role: 'Coach', tone: 'PB', isMe: true, updatedAt: NOW },
      ],
    });

    const result = applySharedPlanImport(baseState, bundle, {
      targetGroup: { mode: 'EXISTING', groupId: 'target-grp' },
      targetWeekStart: WEEK_START,
      applyMode: 'RECURRING',
      saveAsTemplate: true,
      savePrepPlanIds: ['prep-core'],
      placeMappings: {
        'place-main': { mode: 'EXISTING', id: 'local-place' },
        'place-aux': { mode: 'EXISTING', id: 'local-place' },
      },
      coachMappings: {
        'coach-head': { mode: 'EXISTING', id: 'local-coach' },
        'coach-guest': { mode: 'EXISTING', id: 'local-coach' },
      },
      dayAssignments: { mon: 0, wed: 1 },
    });

    // Recurring plans saved
    expect(result.state.coachRecurringPlans.map((r) => r.weekday).sort()).toEqual(['mon', 'wed']);
    expect(result.state.coachDayPlans).toHaveLength(0);

    // Selected PrepPlan saved to state.prepPlans with groupIds tagged
    expect(result.state.prepPlans).toHaveLength(1);
    const savedCore = result.state.prepPlans[0];
    expect(savedCore.name).toBe('Core Stability');
    expect(savedCore.groupIds).toEqual(['target-grp']);

    const monRec = result.state.coachRecurringPlans.find((r) => r.weekday === 'mon');
    const prepBlock = monRec?.sessions[0].blocks[0];
    expect(prepBlock?.prepPlanId).toBe(savedCore.id);
    expect(prepBlock?.inlinePrepPlan).toBeUndefined();
    expect(prepBlock?.placeId).toBe('local-place');
    expect(prepBlock?.coachIdOverride).toBe('local-coach');

    // Split lanes remapped to target group's subgroup ids by position with laneName preserved
    const bySub = monRec?.sessions[0].blocks[1].bySubgroup;
    expect(Object.keys(bySub ?? {}).sort()).toEqual(['t-sg-1', 't-sg-2']);
    expect(bySub?.['t-sg-1']?.laneName).toBe('Seniors');
    expect(bySub?.['t-sg-2']?.laneName).toBe('Juniors');
    expect(bySub?.['t-sg-2']?.inlinePrepPlan?.name).toBe('Quick Warmup');

    // Template linked to target group
    expect(result.state.coachPlanTemplates[0].groupId).toBe('target-grp');
    expect(result.state.coachPlanTemplates[0].name).toBe('Élite GAM');
  });
});
