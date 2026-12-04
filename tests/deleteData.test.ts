import { describe, expect, it } from 'vitest';
import { countDeletableRecords, deleteDataSubsections } from '../src/context/actions';
import { defaultSettings, emptyState } from '../src/context/appStorage';
import { BUILTIN_PREP_CATEGORIES } from '../src/data/prepCategories';
import type { AppState } from '../src/types';

function makeRichState(): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'p1',
      name: 'Elena',
      discipline: 'WAG',
      category: 'JUNIOR',
      language: 'it',
      defaultNailedRule: 'SCORE_4',
      onboardingCompleted: true,
    },
    settings: {
      ...defaultSettings('WAG'),
      theme: 'pop',
      visiblePrepCategories: ['conditioning', 'custom_mob'],
      trainingDockButtons: ['VT', 'UB', 'PREP:custom_mob'],
      prepDockButtons: ['conditioning', 'custom_mob'],
      hiddenPrepCategories: ['custom_mob'],
      recentPrepCategories: ['custom_mob'],
    },
    skills: [
      {
        id: 'sk1',
        source: 'CUSTOM',
        discipline: 'WAG',
        apparatus: 'FX',
        nameEn: 'Back tuck',
        hasLanding: true,
        shorthandSvgPath: null,
        tags: [],
        createdAt: '2026-11-01T10:00:00.000Z',
      },
    ],
    learningSkills: [
      { id: 'ls1', skillId: 'sk1', status: 'LEARNING', environmentTags: [], notes: '' },
    ],
    routines: [
      {
        id: 'r1',
        name: 'Floor Set',
        discipline: 'WAG',
        category: 'JUNIOR',
        apparatus: 'FX',
        isVault: false,
        slots: [],
        notes: '',
        isArchived: false,
        updatedAt: '2026-11-01T10:00:00.000Z',
      },
      {
        id: 'v1',
        name: 'Yurchenko',
        discipline: 'WAG',
        category: 'JUNIOR',
        apparatus: 'VT',
        isVault: true,
        vaultGroup: 4,
        slots: [],
        notes: '',
        isArchived: false,
        updatedAt: '2026-11-01T10:00:00.000Z',
      },
    ],
    routineAttempts: [
      { id: 'ra1', date: '2026-11-05', loggedAt: '2026-11-05T10:00:00.000Z', apparatus: 'FX', routineId: 'r1', routineType: 'FULL', nailed: true },
      { id: 'ra2', date: '2026-11-20', loggedAt: '2026-11-20T10:00:00.000Z', apparatus: 'FX', routineId: 'r1', routineType: 'FULL', nailed: false },
    ],
    vaultAttempts: [
      { id: 'va1', date: '2026-11-05', loggedAt: '2026-11-05T10:15:00.000Z', vaultRoutineId: 'v1', vaultName: 'Yurchenko', nailed: true },
    ],
    skillAttempts: [
      { id: 'sa1', date: '2026-11-20', loggedAt: '2026-11-20T10:20:00.000Z', apparatus: 'FX', skillId: 'sk1', nailed: true },
    ],
    dayMeta: [
      { date: '2026-11-05', totalDurationMinutes: 90, energyBefore: 4 },
      { date: '2026-11-20', totalDurationMinutes: 120, energyBefore: 5 },
    ],
    dayPlans: [
      { date: '2026-11-05', isRest: false, sessions: [{ id: 's1', name: 'S1', durationMinutes: 90, blocks: [{ id: 'b1', kind: 'PREP', categoryId: 'custom_mob', title: 'Mob', mode: 'SIMPLE', durationMinutes: 10, items: [] }] }] },
      { date: '2026-11-20', isRest: true, sessions: [] },
    ],
    weekPlans: [
      { weekStart: '2026-11-02', targetSessions: 4 },
      { weekStart: '2026-11-16', targetSessions: 5 },
    ],
    planTemplates: [
      { id: 'tpl1', name: 'Template', discipline: 'WAG', shape: 'N_DAYS', days: [{ label: 'Day 1', sessions: [{ id: 's2', name: 'S', durationMinutes: 60, blocks: [{ id: 'b2', kind: 'PREP', categoryId: 'custom_mob', title: 'Mob', mode: 'SIMPLE', durationMinutes: 10, items: [] }] }] }], updatedAt: '2026-11-01T00:00:00.000Z' },
    ],
    prepCategories: [
      ...BUILTIN_PREP_CATEGORIES,
      { id: 'custom_mob', nameEn: 'Mobility', icon: 'STRETCH', tone: 'VT', isBuiltin: false, order: 7 },
    ],
    prepPlans: [
      { id: 'pp1', categoryId: 'custom_mob', name: 'Hip flow', mode: 'SIMPLE', items: [], isArchived: false, updatedAt: '2026-11-01T00:00:00.000Z' },
    ],
    prepLogs: [
      { id: 'pl1', date: '2026-11-05', loggedAt: '2026-11-05T11:00:00.000Z', categoryId: 'custom_mob', title: 'Mob', mode: 'SIMPLE', items: [] },
      { id: 'pl2', date: '2026-11-20', loggedAt: '2026-11-20T11:00:00.000Z', categoryId: 'conditioning', title: 'Core', mode: 'SIMPLE', items: [] },
    ],
    focusCounterLogs: [
      { id: 'fc1', date: '2026-11-05', loggedAt: '2026-11-05T12:00:00.000Z', count: 10 },
    ],
    focusChallengeLogs: [
      { id: 'fch1', date: '2026-11-20', loggedAt: '2026-11-20T12:00:00.000Z', title: 'Sticks', mode: 'FIXED_ATTEMPTS', rankingRule: 'HIGHEST_TOTAL', results: [] },
    ],
    competitions: [
      {
        id: 'c1',
        name: 'Cup 1',
        date: '2026-11-05',
        discipline: 'WAG',
        category: 'JUNIOR',
        competitionContext: 'INDIVIDUAL',
        events: [{ apparatus: 'FX', finalScore: 12.5, fallCount: 0, routineMode: 'SAVED', routineId: 'r1', skillOverrides: [] }],
        allAroundTotal: 12.5,
      },
      {
        id: 'c2',
        name: 'Cup 2',
        date: '2026-11-20',
        discipline: 'WAG',
        category: 'JUNIOR',
        competitionContext: 'TEAM',
        events: [{ apparatus: 'VT', finalScore: 13.0, fallCount: 0, routineMode: 'NONE', skillOverrides: [], vaults: [{ vaultRoutineId: 'v1', score: 13.0 }] }],
        allAroundTotal: 13.0,
      },
    ],
  };
}

describe('selective data deletion (deleteDataSubsections)', () => {
  it('counts records accurately for all dates vs date range', () => {
    const state = makeRichState();
    expect(countDeletableRecords(state)).toEqual({
      attempts: 4,
      dayMeta: 2,
      routines: 2,
      skills: 1,
      plans: 5,
      prepLogs: 2,
      prepPlansAndCategories: 2,
      focusHistory: 2,
      competitions: 2,
      music: 0,
      settings: 1,
    });

    expect(countDeletableRecords(state, { from: '2026-11-01', to: '2026-11-10' })).toEqual({
      attempts: 2,
      dayMeta: 1,
      routines: 0,
      skills: 0,
      plans: 2,
      prepLogs: 1,
      prepPlansAndCategories: 0,
      focusHistory: 1,
      competitions: 1,
      music: 0,
      settings: 0,
    });
  });

  it('filters dated categories by date range and ignores non-dated libraries and planTemplates', () => {
    const state = makeRichState();
    const next = deleteDataSubsections(
      state,
      {
        attempts: true,
        dayMeta: true,
        routines: true,
        skills: true,
        plans: true,
        prepLogs: true,
        prepPlansAndCategories: true,
        focusHistory: true,
        competitions: true,
        settings: true,
      },
      { from: '2026-11-01', to: '2026-11-10' },
    );

    expect(next.routineAttempts.map((a) => a.id)).toEqual(['ra2']);
    expect(next.vaultAttempts).toEqual([]);
    expect(next.skillAttempts.map((a) => a.id)).toEqual(['sa1']);
    expect(next.dayMeta.map((m) => m.date)).toEqual(['2026-11-20']);
    expect(next.dayPlans.map((d) => d.date)).toEqual(['2026-11-20']);
    expect(next.weekPlans.map((w) => w.weekStart)).toEqual(['2026-11-16']);
    expect(next.planTemplates).toHaveLength(1);
    expect(next.prepLogs.map((l) => l.id)).toEqual(['pl2']);
    expect(next.focusCounterLogs).toEqual([]);
    expect(next.focusChallengeLogs.map((l) => l.id)).toEqual(['fch1']);
    expect(next.competitions.map((c) => c.id)).toEqual(['c2']);

    // Libraries & settings remain untouched under a date range
    expect(next.routines).toHaveLength(2);
    expect(next.skills).toHaveLength(1);
    expect(next.prepPlans).toHaveLength(1);
    expect(next.settings.theme).toBe('pop');
  });

  it('detaches routine links on remaining attempts & meets when deleting routines', () => {
    const state = makeRichState();
    const next = deleteDataSubsections(state, { routines: true });

    expect(next.routines).toEqual([]);
    expect(next.routineAttempts).toHaveLength(2);
    expect(next.routineAttempts.every((a) => a.routineId === undefined)).toBe(true);
    expect(next.vaultAttempts[0].vaultRoutineId).toBeUndefined();
    expect(next.vaultAttempts[0].vaultName).toBe('Yurchenko');
    expect(next.competitions[0].events[0].routineId).toBeUndefined();
    expect(next.competitions[0].events[0].routineMode).toBe('NONE');
    expect(next.competitions[1].events[0].vaults?.[0].vaultRoutineId).toBeUndefined();
  });

  it('reassigns deleted custom prep categories to other and cleans up settings dock/visibility', () => {
    const state = makeRichState();
    const next = deleteDataSubsections(state, { prepPlansAndCategories: true });

    expect(next.prepPlans).toEqual([]);
    expect(next.prepCategories.some((c) => c.id === 'custom_mob')).toBe(false);
    expect(next.prepCategories.length).toBe(BUILTIN_PREP_CATEGORIES.length);
    expect(next.prepLogs.find((l) => l.id === 'pl1')?.categoryId).toBe('other');
    expect(next.dayPlans[0].sessions[0].blocks[0].kind === 'PREP' && next.dayPlans[0].sessions[0].blocks[0].categoryId).toBe('other');
    expect(next.planTemplates[0].days[0].sessions[0].blocks[0].kind === 'PREP' && next.planTemplates[0].days[0].sessions[0].blocks[0].categoryId).toBe('other');
    expect(next.settings.visiblePrepCategories).toEqual(['conditioning']);
    expect(next.settings.trainingDockButtons).toEqual(['VT', 'UB']);
    expect(next.settings.prepDockButtons).toEqual(['conditioning']);
    expect(next.settings.hiddenPrepCategories).toEqual([]);
    expect(next.settings.recentPrepCategories).toEqual([]);
  });

  it('deletes skills, plans, and resets settings while preserving diary data', () => {
    const state = makeRichState();
    const next = deleteDataSubsections(state, { skills: true, plans: true, settings: true });

    expect(next.skills).toEqual([]);
    expect(next.learningSkills).toEqual([]);
    expect(next.dayPlans).toEqual([]);
    expect(next.weekPlans).toEqual([]);
    expect(next.planTemplates).toEqual([]);
    expect(next.settings.theme).toBe('classic');
    expect(next.settings.trainingDockButtons).toEqual(['VT', 'UB', 'BB', 'FX']);
    // Diary data remains
    expect(next.routineAttempts).toHaveLength(2);
    expect(next.competitions).toHaveLength(2);
  });
});
