import { describe, expect, it } from 'vitest';
import { normalizeDock } from '../src/context/appStorage';
import { BUILTIN_PREP_CATEGORIES, ensureBuiltinPrepCategories, sortPrepCategories } from '../src/data/prepCategories';
import { emptyState } from '../src/context/appStorage';
import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
import type { PlannedSession, PrepCategory, PrepLog } from '../src/types';
import { computeSessionCalculatedMinutes } from '../src/utils/planning';
import {
  arePrepSetsUniform,
  buildUniformPrepSets,
  computePrepCompletionPct,
  computePrepDurationMinutes,
  extractNextFlexibleTabataRun,
  formatPrepSet,
  formatPrepSetOutcome,
  isTimeOnlySet,
  markPrepSet,
  prepPlanToLog,
  prepRestAfterSet,
  restBeforePrepStep,
  setPrepSetAchieved,
} from '../src/utils/prep';
import { prepStats, previousRange, resolveRange } from '../src/utils/stats';

describe('prep duration & formatting', () => {
  it('computes TABATA duration from rounds, items, work, rest, and restBetweenRounds', () => {
    const mins = computePrepDurationMinutes({
      mode: 'TABATA',
      items: [
        { id: '1', name: 'Hollow' },
        { id: '2', name: 'Arch' },
        { id: '3', name: 'V-up' },
      ],
      tabata: { workSeconds: 40, restSeconds: 20, rounds: 4, restBetweenRoundsSeconds: 60 },
    });
    // 4 * 3 * 60 = 720s + 3 * 60 = 180s -> 900s = 15 min
    expect(mins).toBe(15);
  });

  it('computes TIMED and CIRCUIT durations accurately', () => {
    expect(computePrepDurationMinutes({
      mode: 'TIMED',
      items: [
        { id: '1', name: 'Jog', durationSeconds: 300 },
        { id: '2', name: 'Handstands', durationSeconds: 240, restSeconds: 60 },
      ],
    })).toBe(10);

    expect(computePrepDurationMinutes({
      mode: 'CIRCUIT',
      circuit: { rounds: 3, restBetweenRoundsSeconds: 60 },
      items: [
        { id: '1', name: 'Pull-ups', reps: 10, durationSeconds: 40 },
        { id: '2', name: 'Push-ups', reps: 15, durationSeconds: 40 },
      ],
    })).toBe(6);
  });

  it('uses explicit durationMinutes for DURATION_FOCUS', () => {
    expect(computePrepDurationMinutes({
      mode: 'DURATION_FOCUS',
      items: [],
      durationMinutes: 25,
    })).toBe(25);
  });

  it('formats PrepSet with reps only, hold only, or both together', () => {
    expect(formatPrepSet({ reps: 10 })).toBe('10');
    expect(formatPrepSet({ holdSeconds: 30 })).toBe('30s');
    expect(formatPrepSet({ reps: 8, holdSeconds: 15, weightKg: 5, restSeconds: 60 })).toBe('8 · 15s +5kg (60s)');
    expect(formatPrepSet({ reps: 10, weightKg: -10 })).toBe('10 -10kg');
  });

  it('computes session calculated minutes from apparatus + prep blocks', () => {
    const session: PlannedSession = {
      id: 's1',
      name: 'Training',
      durationMinutes: 120,
      blocks: [
        { id: 'b1', kind: 'APPARATUS', apparatus: 'FX', minutes: 35, routines: [], skills: [] },
        { id: 'b2', kind: 'PREP', categoryId: 'conditioning', title: 'Core', mode: 'TABATA', durationMinutes: 15, items: [] },
        { id: 'b3', kind: 'PREP', categoryId: 'warmup', title: 'Warm-up', mode: 'TIMED', durationMinutes: 20, items: [] },
      ],
    };
    expect(computeSessionCalculatedMinutes(session)).toBe(70);
  });

  it('seeds all 7 built-in prep categories and normalizes legacy CONDITIONING dock button', () => {
    const cats = ensureBuiltinPrepCategories([]);
    expect(cats).toHaveLength(BUILTIN_PREP_CATEGORIES.length);
    expect(cats.map((c) => c.id)).toContain('injury_prevention');

    const dock = normalizeDock(['FX', 'CONDITIONING', 'DAILY_LOG'], 'MAG');
    expect(dock).toEqual(['FX', 'PREP:conditioning', 'DAILY_LOG']);
  });

  it('aggregates physical prep logs by range, delta, duration, and category', () => {
    const cats = ensureBuiltinPrepCategories([]);
    const range = resolveRange('week', { from: '2026-11-27', to: '2026-12-03' }, '2026-12-03');
    const prev = previousRange(range);
    const logs: PrepLog[] = [
      {
        id: 'p1', date: '2026-12-01', loggedAt: '2026-12-01T10:00:00Z',
        categoryId: 'conditioning', title: 'Core', mode: 'TABATA', items: [], durationMinutes: 20,
      },
      {
        id: 'p2', date: '2026-12-03', loggedAt: '2026-12-03T10:00:00Z',
        categoryId: 'conditioning', title: 'Legs', mode: 'CIRCUIT', items: [], durationMinutes: 35,
      },
      {
        id: 'p0', date: '2026-11-24', loggedAt: '2026-11-24T10:00:00Z',
        categoryId: 'warmup', title: 'Warm-up', mode: 'TIMED', items: [], durationMinutes: 15,
      },
    ];

    const stats = prepStats(logs, cats, range, prev);
    expect(stats.totalSessions).toBe(2);
    expect(stats.prevSessions).toBe(1);
    expect(stats.deltaSessions).toBe(1);
    expect(stats.totalMinutes).toBe(55);
    expect([...stats.dates]).toEqual(['2026-12-03', '2026-12-01']);
    const cond = stats.byCategory.find((c) => c.category.id === 'conditioning');
    expect(cond?.count).toBe(2);
    expect(cond?.minutes).toBe(55);
  });

  it('sorts Prep categories in canonical colour order (Warm-up 1st, Conditioning 2nd) and migrates v7 -> v8', () => {
    const custom: PrepCategory = {
      id: 'custom_sr', nameEn: 'Custom Sky', nameIt: 'Personalizzata', icon: 'ZAP', tone: 'SR', isBuiltin: false, order: 99,
    };
    const sorted = sortPrepCategories([...BUILTIN_PREP_CATEGORIES, custom]);
    expect(sorted[0].id).toBe('warmup');
    expect(sorted[0].tone).toBe('FX');
    expect(sorted[1].id).toBe('conditioning');
    expect(sorted[1].tone).toBe('COND');
    const flexIdx = sorted.findIndex((c) => c.id === 'flexibility');
    const customIdx = sorted.findIndex((c) => c.id === 'custom_sr');
    expect(customIdx).toBe(flexIdx + 1);

    const legacy = emptyState();
    legacy.schemaVersion = 7;
    legacy.prepCategories = [
      { id: 'conditioning', nameEn: 'Conditioning', nameIt: 'Preparazione fisica', icon: 'DUMBBELL', tone: 'COND', isBuiltin: true, order: 0 },
      { id: 'warmup', nameEn: 'Warm-up', nameIt: 'Riscaldamento', icon: 'FLAME', tone: 'DAILY', isBuiltin: true, order: 2 },
      { id: 'rehab', nameEn: 'Rehab', nameIt: 'Riabilitazione', icon: 'HEART_PULSE', tone: 'FX', isBuiltin: true, order: 5 },
      custom,
    ];
    const migrated = migrate(legacy, 7);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated.prepCategories[0].id).toBe('warmup');
    expect(migrated.prepCategories[0].tone).toBe('FX');
    expect(migrated.prepCategories.find((c) => c.id === 'rehab')?.tone).toBe('PH');
    expect(migrated.prepCategories.some((c) => c.id === 'custom_sr')).toBe(true);
  });
});

describe('enhanced prep sets, completion %, and mixed Flexible Tabata planning', () => {
  it('generates uniform sets, detects per-set overrides, and includes restAfterExerciseSeconds in duration', () => {
    const uniform = buildUniformPrepSets(3, { reps: 10, weightKg: 5, restSeconds: 45 });
    expect(uniform).toHaveLength(3);
    expect(arePrepSetsUniform(uniform)).toBe(true);
    expect(uniform[0]).toEqual({ reps: 10, weightKg: 5, restSeconds: 45 });

    const pyramid = [...uniform.slice(0, 2), { reps: 8, weightKg: 10, restSeconds: 60 }];
    expect(arePrepSetsUniform(pyramid)).toBe(false);

    const mins = computePrepDurationMinutes({
      mode: 'SETS_REPS',
      items: [
        {
          id: 'e1',
          name: 'Hollow hold',
          sets: [{ holdSeconds: 30, restSeconds: 30 }, { holdSeconds: 30, restSeconds: 30 }],
          restAfterExerciseSeconds: 120,
        },
      ],
    });
    // 2*(30+30) + 120 = 240s = 4 min
    expect(mins).toBe(4);
  });

  it('handles 1-tap verdicts, pre-filled target-1 on fail, exceeding target, skipped, and non-mutating weight override', () => {
    const plan = {
      id: 'pl1',
      categoryId: 'conditioning',
      name: 'Pull-ups & Holds',
      mode: 'SETS_REPS' as const,
      items: [
        {
          id: 'i1',
          name: 'Pull-ups',
          sets: [{ reps: 10, weightKg: 5, restSeconds: 60 }, { reps: 10, weightKg: 5, restSeconds: 60 }],
          restAfterExerciseSeconds: 90,
        },
      ],
      isArchived: false,
      updatedAt: '2026-12-01T10:00:00Z',
    };

    const log = prepPlanToLog(plan, '2026-12-05', 'log1', '2026-12-05T10:00:00Z');
    const s0 = markPrepSet(log.items[0].sets![0], 'DONE');
    expect(s0.status).toBe('DONE');
    expect(s0.achievedReps).toBe(10);

    const s1Failed = markPrepSet(log.items[0].sets![1], 'FAILED');
    expect(s1Failed.status).toBe('FAILED');
    expect(s1Failed.achievedReps).toBe(9);
    expect(formatPrepSetOutcome(s1Failed)).toBe('9/10');

    const s1Exceeded = setPrepSetAchieved(s1Failed, 12);
    expect(s1Exceeded.status).toBe('DONE');
    expect(s1Exceeded.achievedReps).toBe(12);
    expect(formatPrepSetOutcome(s1Exceeded)).toBe('12/10');

    const s1Skipped = markPrepSet(s1Failed, 'SKIPPED');
    expect(s1Skipped.status).toBe('SKIPPED');
    expect(s1Skipped.achievedReps).toBe(0);

    // Applying weight override on log never mutates saved PrepPlan
    log.items[0].sets![0] = { ...s0, actualWeightKg: 10 };
    expect(plan.items[0].sets![0].weightKg).toBe(5);
    expect(plan.items[0].sets![0].actualWeightKg).toBeUndefined();

    // Rest lookup: set rest between sets, restAfterExerciseSeconds after final set
    expect(prepRestAfterSet(plan.items[0], 0)).toBe(60);
    expect(prepRestAfterSet(plan.items[0], 1)).toBe(90);
  });

  it('computes set-level completion % (capping exceeded sets at 100%) and averages in prepStats', () => {
    expect(computePrepCompletionPct([{ id: '1', name: 'A', sets: [{ reps: 10 }] }])).toBeUndefined();

    const pct = computePrepCompletionPct([
      {
        id: '1',
        name: 'Pull-ups',
        sets: [
          { reps: 10, status: 'DONE', achievedReps: 12 },    // capped at 1.0
          { reps: 10, status: 'FAILED', achievedReps: 8 },   // 0.8
          { reps: 10, status: 'SKIPPED', achievedReps: 0 },  // 0.0
        ],
      },
      {
        id: '2',
        name: 'Plank',
        sets: [
          { holdSeconds: 30, status: 'FAILED', achievedHoldSeconds: 15 }, // 0.5
        ],
      },
    ]);
    // (1.0 + 0.8 + 0 + 0.5) / 4 = 2.3 / 4 = 57.5% -> 58%
    expect(pct).toBe(58);

    const cats = ensureBuiltinPrepCategories([]);
    const range = resolveRange('week', { from: '2026-12-01', to: '2026-12-07' }, '2026-12-05');
    const prev = previousRange(range);
    const stats = prepStats([
      {
        id: 'l1', date: '2026-12-05', loggedAt: '2026-12-05T10:00:00Z',
        categoryId: 'conditioning', title: 'Sets 1', mode: 'SETS_REPS',
        items: [{ id: 'a', name: 'A', sets: [{ reps: 10, status: 'DONE', achievedReps: 10 }] }],
      },
      {
        id: 'l2', date: '2026-12-05', loggedAt: '2026-12-05T11:00:00Z',
        categoryId: 'conditioning', title: 'Sets 2', mode: 'SETS_REPS',
        items: [{ id: 'b', name: 'B', sets: [{ reps: 10, status: 'FAILED', achievedReps: 5 }] }],
      },
      {
        id: 'l3', date: '2026-12-05', loggedAt: '2026-12-05T12:00:00Z',
        categoryId: 'warmup', title: 'Simple', mode: 'SIMPLE',
        items: [{ id: 'c', name: 'Jog' }],
      },
    ], cats, range, prev);

    expect(stats.trackedSessions).toBe(2);
    expect(stats.avgCompletionPct).toBe(75);
  });

  it('builds mixed time -> rep -> time Flexible Tabata segments accurately', () => {
    expect(isTimeOnlySet({ holdSeconds: 30 })).toBe(true);
    expect(isTimeOnlySet({ reps: 5, holdSeconds: 10 })).toBe(false);

    const items = [
      {
        id: 'ex1',
        name: 'Hollow Hold',
        sets: [{ holdSeconds: 30, restSeconds: 15 }, { holdSeconds: 40, restSeconds: 15 }],
        restAfterExerciseSeconds: 45,
      },
      {
        id: 'ex2',
        name: 'V-ups',
        sets: [{ reps: 15, restSeconds: 30 }],
        restAfterExerciseSeconds: 50,
      },
      {
        id: 'ex3',
        name: 'Arch Hold',
        sets: [{ holdSeconds: 25, restSeconds: 10 }],
      },
    ];

    const run1 = extractNextFlexibleTabataRun(items);
    expect(run1).toEqual({
      kind: 'TIME_RUN',
      hasFollowingReps: true,
      steps: [
        { exerciseIndex: 0, setIndex: 0, exerciseName: 'Hollow Hold', workSeconds: 30, restSeconds: 15 },
        { exerciseIndex: 0, setIndex: 1, exerciseName: 'Hollow Hold', workSeconds: 40, restSeconds: 45 },
      ],
    });

    // After Hollow Hold finishes, V-ups (rep-based) is next
    const afterTime1 = items.map((it, idx) => idx === 0
      ? { ...it, sets: it.sets.map((s) => markPrepSet(s, 'DONE')) }
      : it);
    const waitReps = extractNextFlexibleTabataRun(afterTime1);
    expect(waitReps).toEqual({
      kind: 'WAIT_REPS',
      nextTimeStep: { exerciseIndex: 2, setIndex: 0 },
    });

    // After V-ups is marked, Arch Hold resumes with V-ups' restAfterExerciseSeconds (50s)
    const afterReps = afterTime1.map((it, idx) => idx === 1
      ? { ...it, sets: it.sets.map((s) => markPrepSet(s, 'DONE')) }
      : it);
    const run2 = extractNextFlexibleTabataRun(afterReps);
    expect(run2).toEqual({
      kind: 'TIME_RUN',
      hasFollowingReps: false,
      steps: [
        { exerciseIndex: 2, setIndex: 0, exerciseName: 'Arch Hold', workSeconds: 25, restSeconds: 10 },
      ],
    });
    expect(restBeforePrepStep(afterReps, { exerciseIndex: 2, setIndex: 0 })).toBe(50);
  });
});
