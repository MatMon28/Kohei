import { describe, expect, it } from 'vitest';
import {
  copyApparatusFromPastDay, copyFromPastDay, copyFromPastWeek, toggleRestDay, upsertDayPlan, upsertWeekPlanMeta,
} from '../src/context/actions';
import { emptyState, weekdayDefaultMinutes } from '../src/context/appStorage';
import type { DayPlan, PlannedBlock, PlanTemplate, Routine, Skill, WeekPlanMeta } from '../src/types';
import { unifiedAttempts } from '../src/utils/attempts';
import {
  aggregateWeekPlan, allocateApparatusSessionProgress, applyPlanTemplateToDays, collectGenericSlots, countMatchingRoutineAttempts,
  countMatchingSkillAttempts, isPlanBlockModified, orderPlannedTrainingTiles, routineTargetKey, skillTargetKey, summarizeDayPlan, weekDaysOf, weekStartOf,
} from '../src/utils/planning';

function makeBaseState() {
  const state = emptyState();
  state.profile = {
    id: 'p1',
    name: 'Kohei',
    discipline: 'MAG',
    category: 'SENIOR',
    language: 'en',
    defaultNailedRule: 'NO_FALL',
    onboardingCompleted: true,
  };
  return state;
}

const fxRoutineA: Routine = {
  id: 'r-fx-1',
  name: 'Competition set',
  discipline: 'MAG',
  category: 'SENIOR',
  apparatus: 'FX',
  isVault: false,
  slots: [],
  notes: '',
  isArchived: false,
  updatedAt: '2026-11-01T10:00:00.000Z',
};

const fxRoutineB: Routine = {
  id: 'r-fx-2',
  name: 'Upgrade set',
  discipline: 'MAG',
  category: 'SENIOR',
  apparatus: 'FX',
  isVault: false,
  slots: [],
  notes: '',
  isArchived: false,
  updatedAt: '2026-11-01T10:00:00.000Z',
};

const fxSkillA: Skill = {
  id: 's-fx-1',
  source: 'CUSTOM',
  discipline: 'MAG',
  apparatus: 'FX',
  nameEn: 'Double back tuck',
  hasLanding: true,
  shorthandSvgPath: null,
  tags: [],
  createdAt: '2026-11-01T10:00:00.000Z',
};

const fxSkillB: Skill = {
  id: 's-fx-2',
  source: 'CUSTOM',
  discipline: 'MAG',
  apparatus: 'FX',
  nameEn: 'Full twist',
  hasLanding: true,
  shorthandSvgPath: null,
  tags: [],
  createdAt: '2026-11-01T10:00:00.000Z',
};

describe('planning helpers & actions', () => {
  it('computes weekday schedule defaults and week boundaries', () => {
    const state = makeBaseState();
    state.settings.defaultSessionDurationMinutes = 120;
    state.settings.weekdayScheduleDefaults = {
      tue: { mode: 'CUSTOM', customMinutes: 150 },
      thu: { mode: 'GENERIC', isRest: true },
    };

    expect(weekdayDefaultMinutes(state.settings, '2026-11-30')).toBe(120); // Mon
    expect(weekdayDefaultMinutes(state.settings, '2026-12-01')).toBe(150); // Tue
    expect(weekStartOf('2026-12-03', true)).toBe('2026-11-30');
    expect(weekDaysOf('2026-11-30')).toHaveLength(7);
  });

  it('counts matching routine and skill attempts for ATTEMPTS vs NAILED, length, environment, and generic label', () => {
    const state = makeBaseState();
    state.routines = [fxRoutineA, fxRoutineB];
    state.skills = [fxSkillA, fxSkillB];
    state.routineAttempts = [
      { id: 'ra1', date: '2026-11-30', loggedAt: '2026-11-30T10:00:00Z', apparatus: 'FX', routineId: 'r-fx-1', routineType: 'FULL', nailed: true },
      { id: 'ra2', date: '2026-11-30', loggedAt: '2026-11-30T10:05:00Z', apparatus: 'FX', routineId: 'r-fx-1', routineType: 'FULL', nailed: false },
      { id: 'ra3', date: '2026-11-30', loggedAt: '2026-11-30T10:10:00Z', apparatus: 'FX', routineId: 'r-fx-1', routineType: 'HALF', nailed: true },
    ];
    state.skillAttempts = [
      { id: 'sa1', date: '2026-11-30', loggedAt: '2026-11-30T11:00:00Z', apparatus: 'FX', skillId: 's-fx-1', nailed: true, environmentTag: 'SOFT_MAT' },
      { id: 'sa2', date: '2026-11-30', loggedAt: '2026-11-30T11:05:00Z', apparatus: 'FX', skillId: 's-fx-1', nailed: false, environmentTag: 'SOFT_MAT' },
      { id: 'sa3', date: '2026-11-30', loggedAt: '2026-11-30T11:10:00Z', apparatus: 'FX', skillId: 's-fx-1', nailed: true, environmentTag: 'COMP_SURFACE' },
    ];

    const attempts = unifiedAttempts(state);
    const dates = ['2026-11-30'];
    const resolveRoutineName = (id: string) => state.routines.find((r) => r.id === id)?.name;
    const resolveSkillName = (id: string) => state.skills.find((s) => s.id === id)?.nameEn;

    expect(countMatchingRoutineAttempts(
      attempts,
      { id: 't1', routineId: 'r-fx-1', label: 'Competition set', length: 'FULL', target: 3, countMode: 'ATTEMPTS' },
      'FX',
      dates,
    )).toBe(2);

    expect(countMatchingRoutineAttempts(
      attempts,
      { id: 't2', routineId: 'r-fx-1', label: 'Competition set', length: 'FULL', target: 3, countMode: 'NAILED' },
      'FX',
      dates,
    )).toBe(1);

    // Generic case-insensitive match by label
    expect(countMatchingRoutineAttempts(
      attempts,
      { id: 't3', label: 'competition set', length: 'HALF', target: 1, countMode: 'ATTEMPTS', isGeneric: true },
      'FX',
      dates,
      resolveRoutineName,
    )).toBe(1);

    // Skill environment + countMode
    expect(countMatchingSkillAttempts(
      attempts,
      { id: 'st1', skillId: 's-fx-1', label: 'Double back tuck', environmentTag: 'SOFT_MAT', target: 2, countMode: 'ATTEMPTS' },
      'FX',
      dates,
    )).toBe(2);

    expect(countMatchingSkillAttempts(
      attempts,
      { id: 'st2', skillId: 's-fx-1', label: 'Double back tuck', environmentTag: 'SOFT_MAT', target: 2, countMode: 'NAILED' },
      'FX',
      dates,
    )).toBe(1);

    expect(countMatchingSkillAttempts(
      attempts,
      { id: 'st3', label: 'DOUBLE BACK TUCK', environmentTag: 'COMP_SURFACE', target: 1, countMode: 'NAILED', isGeneric: true },
      'FX',
      dates,
      resolveSkillName,
    )).toBe(1);
  });

  it('aggregates weekly targets per individual routine and skill, merging extra targets and weekly-only items', () => {
    const state = makeBaseState();
    state.routines = [fxRoutineA, fxRoutineB];
    state.skills = [fxSkillA, fxSkillB];
    state.routineAttempts = [
      { id: 'ra1', date: '2026-11-30', loggedAt: '2026-11-30T10:00:00Z', apparatus: 'FX', routineId: 'r-fx-1', routineType: 'FULL', nailed: true },
      { id: 'ra2', date: '2026-12-02', loggedAt: '2026-12-02T10:00:00Z', apparatus: 'FX', routineId: 'r-fx-1', routineType: 'HALF', nailed: true },
    ];
    state.skillAttempts = [
      { id: 'sa1', date: '2026-11-30', loggedAt: '2026-11-30T11:00:00Z', apparatus: 'FX', skillId: 's-fx-1', nailed: true },
    ];

    const dayPlans: DayPlan[] = [
      {
        date: '2026-11-30',
        isRest: false,
        sessions: [{
          id: 'sess-1',
          name: 'Morning',
          durationMinutes: 120,
          blocks: [{
            id: 'blk-1',
            kind: 'APPARATUS',
            apparatus: 'FX',
            minutes: 30,
            routines: [
              { id: 'rt1', routineId: 'r-fx-1', label: 'Competition set', length: 'FULL', target: 2, countMode: 'ATTEMPTS' },
              { id: 'rt2', routineId: 'r-fx-1', label: 'Competition set', length: 'HALF', target: 2, countMode: 'ATTEMPTS' },
            ],
            skills: [
              { id: 'sk1', skillId: 's-fx-1', label: 'Double back tuck', target: 4, countMode: 'ATTEMPTS' },
            ],
          }],
        }],
      },
      {
        date: '2026-12-02',
        isRest: false,
        sessions: [{
          id: 'sess-2',
          name: 'Afternoon',
          durationMinutes: 90,
          blocks: [{
            id: 'blk-2',
            kind: 'APPARATUS',
            apparatus: 'FX',
            minutes: 30,
            routines: [
              { id: 'rt3', routineId: 'r-fx-1', label: 'Competition set', length: 'FULL', target: 1, countMode: 'ATTEMPTS' },
            ],
            skills: [],
          }],
        }],
      },
    ];

    const fullKey = routineTargetKey('FX', { routineId: 'r-fx-1', label: 'Competition set', length: 'FULL' });
    const skillKey = skillTargetKey('FX', { skillId: 's-fx-1', label: 'Double back tuck' });
    const weekMeta: WeekPlanMeta = {
      weekStart: '2026-11-30',
      targetSessions: 4,
      extraTargetByRoutineKey: { [fullKey]: 2 },
      extraTargetBySkillKey: { [skillKey]: 1 },
      weeklyOnlyRoutines: {
        FX: [{ id: 'w-r1', routineId: 'r-fx-2', label: 'Upgrade set', length: 'FULL', target: 2, countMode: 'NAILED' }],
      },
      weeklyOnlySkills: {
        FX: [{ id: 'w-s1', skillId: 's-fx-2', label: 'Full twist', target: 3, countMode: 'ATTEMPTS' }],
      },
    };

    const agg = aggregateWeekPlan('2026-11-30', dayPlans, weekMeta, unifiedAttempts(state), ['FX', 'HB']);
    expect(agg.scheduledSessions).toBe(2);
    expect(agg.targetSessions).toBe(4);

    const fx = agg.byApparatus.find((a) => a.apparatus === 'FX')!;
    // 3 separate routine rows: Comp set FULL, Comp set HALF, Upgrade set FULL (never lumped!)
    expect(fx.routines).toHaveLength(3);
    expect(fx.routines.find((r) => r.key === fullKey)).toMatchObject({ scheduled: 3, extra: 2, weeklyTarget: 5, done: 1 });
    expect(fx.routines.find((r) => r.target.length === 'HALF')).toMatchObject({ scheduled: 2, extra: 0, weeklyTarget: 2, done: 1 });
    expect(fx.routines.find((r) => r.target.routineId === 'r-fx-2')).toMatchObject({ scheduled: 0, extra: 2, weeklyTarget: 2, done: 0 });

    // 2 separate skill rows: Double back tuck (4+1=5) and Full twist (weekly-only 3)
    expect(fx.skills).toHaveLength(2);
    expect(fx.skills.find((s) => s.key === skillKey)).toMatchObject({ scheduled: 4, extra: 1, weeklyTarget: 5, done: 1 });

    expect(agg.totalRepsTarget).toBe(5 + 2 + 2 + 5 + 3);
    expect(agg.totalRepsDone).toBe(3);
  });

  it('toggles rest day silently while preserving sessions underneath', () => {
    let state = makeBaseState();
    const day: DayPlan = {
      date: '2026-12-01',
      isRest: false,
      sessions: [{
        id: 's1',
        name: 'Morning',
        durationMinutes: 120,
        blocks: [{ id: 'b1', kind: 'APPARATUS', apparatus: 'FX', minutes: 30, routines: [], skills: [] }],
      }],
    };
    state = upsertDayPlan(state, day);

    state = toggleRestDay(state, '2026-12-01');
    expect(state.dayPlans[0].isRest).toBe(true);
    expect(state.dayPlans[0].sessions).toHaveLength(1);

    state = toggleRestDay(state, '2026-12-01');
    expect(state.dayPlans[0].isRest).toBe(false);
    expect(state.dayPlans[0].sessions[0].name).toBe('Morning');

    // Empty-block sessions do not mark a day as planned and are pruned by upsertDayPlan.
    state = upsertDayPlan(state, {
      date: '2026-12-02',
      isRest: false,
      sessions: [{ id: 's2', name: 'Training', durationMinutes: 120, blocks: [] }],
    });
    expect(state.dayPlans.find((d) => d.date === '2026-12-02')).toBeUndefined();
    const emptySummary = summarizeDayPlan(
      { date: '2026-12-02', isRest: false, sessions: [{ id: 's2', name: 'Training', durationMinutes: 120, blocks: [] }] },
      [],
      ['FX'],
    );
    expect(emptySummary.hasPlan).toBe(false);
    expect(emptySummary.sessionCount).toBe(0);
  });

  it('enforces pull-only copy from past week, day, and apparatus', () => {
    let state = makeBaseState();
    state = upsertDayPlan(state, {
      date: '2026-11-23',
      isRest: false,
      sessions: [{
        id: 'old-sess',
        name: 'Morning',
        durationMinutes: 120,
        blocks: [
          { id: 'old-fx', kind: 'APPARATUS', apparatus: 'FX', minutes: 35, routines: [{ id: 'r1', label: 'Full', length: 'FULL', target: 2, countMode: 'ATTEMPTS', isGeneric: true }], skills: [] },
          { id: 'old-hb', kind: 'APPARATUS', apparatus: 'HB', minutes: 40, routines: [], skills: [] },
        ],
      }],
    });
    state = upsertWeekPlanMeta(state, { weekStart: '2026-11-23', targetSessions: 3 });

    // Copying from future or same week/day is rejected (pull-only)
    const unchangedWeek = copyFromPastWeek(state, '2026-11-30', '2026-11-23');
    expect(unchangedWeek).toBe(state);
    const unchangedDay = copyFromPastDay(state, '2026-11-30', '2026-11-23');
    expect(unchangedDay).toBe(state);

    // Valid pull from past week
    const copiedWeek = copyFromPastWeek(state, '2026-11-23', '2026-11-30');
    const nov30 = copiedWeek.dayPlans.find((d) => d.date === '2026-11-30');
    expect(nov30?.sessions).toHaveLength(1);
    expect(nov30?.sessions[0].id).not.toBe('old-sess');
    expect(copiedWeek.weekPlans.find((w) => w.weekStart === '2026-11-30')?.targetSessions).toBe(3);

    // Valid pull of single apparatus from past day
    const copiedAp = copyApparatusFromPastDay(state, '2026-11-23', '2026-12-01', 'FX');
    const dec01 = copiedAp.dayPlans.find((d) => d.date === '2026-12-01');
    expect(dec01?.sessions[0].blocks).toHaveLength(1);
    expect(dec01?.sessions[0].blocks[0].kind).toBe('APPARATUS');
    if (dec01?.sessions[0].blocks[0].kind === 'APPARATUS') {
      expect(dec01.sessions[0].blocks[0].apparatus).toBe('FX');
      expect(dec01.sessions[0].blocks[0].routines[0].label).toBe('Full');
    }
  });

  it('applies reusable plan templates with generic slot bindings in replace and merge modes', () => {
    const template: PlanTemplate = {
      id: 'tpl-1',
      name: 'Prep week',
      discipline: 'MAG',
      shape: 'WEEKDAYS',
      updatedAt: '2026-11-01T10:00:00Z',
      days: [{
        label: 'Monday',
        weekday: 'mon',
        sessions: [{
          id: 'tpl-s1',
          name: 'Morning',
          durationMinutes: 120,
          blocks: [{
            id: 'tpl-b1',
            kind: 'APPARATUS',
            apparatus: 'FX',
            minutes: 30,
            routines: [{ id: 'tpl-r1', label: 'Full routine', length: 'FULL', target: 2, countMode: 'ATTEMPTS', isGeneric: true }],
            skills: [{ id: 'tpl-sk1', label: 'Key dismount', target: 3, countMode: 'NAILED', isGeneric: true }],
          }],
        }],
      }],
    };

    const slots = collectGenericSlots(template);
    expect(slots).toHaveLength(2);

    const bindings: Record<string, string | undefined> = {
      [slots[0].slotKey]: fxRoutineA.id,
      [slots[1].slotKey]: undefined, // keep second slot generic
    };

    const existingDays: DayPlan[] = [{
      date: '2026-11-30',
      isRest: false,
      sessions: [{ id: 'existing-s', name: 'Early', durationMinutes: 60, blocks: [] }],
    }];

    const replaced = applyPlanTemplateToDays(existingDays, template, '2026-11-30', 'replace', bindings, [fxRoutineA], [fxSkillA]);
    const monReplaced = replaced.find((d) => d.date === '2026-11-30')!;
    expect(monReplaced.sessions).toHaveLength(1);
    const blk = monReplaced.sessions[0].blocks[0];
    expect(blk.kind).toBe('APPARATUS');
    if (blk.kind === 'APPARATUS') {
      expect(blk.routines[0].routineId).toBe(fxRoutineA.id);
      expect(blk.routines[0].label).toBe('Competition set');
      expect(blk.routines[0].isGeneric).toBe(false);
      expect(blk.skills[0].skillId).toBeUndefined();
      expect(blk.skills[0].label).toBe('Key dismount');
    }

    const merged = applyPlanTemplateToDays(existingDays, template, '2026-11-30', 'merge', bindings, [fxRoutineA], [fxSkillA]);
    const monMerged = merged.find((d) => d.date === '2026-11-30')!;
    expect(monMerged.sessions).toHaveLength(2);
  });

  it('allocates identical targets sequentially across Morning and Afternoon sessions', () => {
    const entries = [
      {
        sessionId: 'am',
        block: {
          id: 'b-am',
          kind: 'APPARATUS' as const,
          apparatus: 'FX' as const,
          minutes: 30,
          routines: [{ id: 'rt-am', routineId: 'r1', label: 'Comp Set', length: 'FULL' as const, target: 2, countMode: 'ATTEMPTS' as const }],
          skills: [{ id: 'st-am', skillId: 's1', label: 'Double Tuck', target: 2, countMode: 'ATTEMPTS' as const }],
        },
      },
      {
        sessionId: 'pm',
        block: {
          id: 'b-pm',
          kind: 'APPARATUS' as const,
          apparatus: 'FX' as const,
          minutes: 30,
          routines: [{ id: 'rt-pm', routineId: 'r1', label: 'Comp Set', length: 'FULL' as const, target: 2, countMode: 'ATTEMPTS' as const }],
          skills: [{ id: 'st-pm', skillId: 's1', label: 'Double Tuck', target: 2, countMode: 'ATTEMPTS' as const }],
        },
      },
    ];

    const state = makeBaseState();
    state.routineAttempts = [
      { id: 'a1', date: '2026-12-03', loggedAt: '2026-12-03T09:00:00Z', apparatus: 'FX', routineId: 'r1', routineType: 'FULL', nailed: true },
      { id: 'a2', date: '2026-12-03', loggedAt: '2026-12-03T09:10:00Z', apparatus: 'FX', routineId: 'r1', routineType: 'FULL', nailed: false },
      { id: 'a3', date: '2026-12-03', loggedAt: '2026-12-03T16:00:00Z', apparatus: 'FX', routineId: 'r1', routineType: 'FULL', nailed: true },
    ];
    state.skillAttempts = [
      { id: 'k1', date: '2026-12-03', loggedAt: '2026-12-03T09:20:00Z', apparatus: 'FX', skillId: 's1', learningStatus: 'COMPETITION_READY', nailed: true },
    ];

    const progress = allocateApparatusSessionProgress(entries, unifiedAttempts(state), 'FX', '2026-12-03');
    expect(progress.routines.get('am:b-am:rt-am')).toBe(2);
    expect(progress.routines.get('pm:b-pm:rt-pm')).toBe(1);
    expect(progress.skills.get('am:b-am:st-am')).toBe(1);
    expect(progress.skills.get('pm:b-pm:st-pm')).toBe(0);
  });

  it('orders planned Training tiles interleaving APPARATUS and PREP blocks and shifts to Session 2 when Session 1 completes', () => {
    const dayPlan: DayPlan = {
      date: '2026-12-03',
      isRest: false,
      sessions: [
        {
          id: 's1',
          name: 'Morning',
          durationMinutes: 90,
          blocks: [
            { id: 'b1', kind: 'PREP', categoryId: 'warmup', title: 'Warm-up', mode: 'SIMPLE', durationMinutes: 15, items: [], done: false },
            { id: 'b2', kind: 'APPARATUS', apparatus: 'FX', minutes: 30, routines: [{ id: 'rt1', routineId: 'r1', label: 'Comp', length: 'FULL', target: 1, countMode: 'ATTEMPTS' }], skills: [] },
          ],
        },
        {
          id: 's2',
          name: 'Afternoon',
          durationMinutes: 90,
          blocks: [
            { id: 'b3', kind: 'APPARATUS', apparatus: 'VT', minutes: 25, routines: [], skills: [] },
            { id: 'b4', kind: 'PREP', categoryId: 'conditioning', title: 'Core', mode: 'SIMPLE', durationMinutes: 20, items: [], done: false },
            { id: 'b5', kind: 'APPARATUS', apparatus: 'FX', minutes: 20, routines: [], skills: [] },
          ],
        },
      ],
    };

    const validCats = new Set(['warmup', 'conditioning']);
    const initialOrder = orderPlannedTrainingTiles(dayPlan, [], new Set(), validCats);
    expect(initialOrder).toEqual([
      { kind: 'PREP', categoryId: 'warmup' },
      { kind: 'APPARATUS', apparatus: 'FX' },
      { kind: 'APPARATUS', apparatus: 'VT' },
      { kind: 'PREP', categoryId: 'conditioning' },
    ]);

    // Complete Session 1: mark warmup done and log 1 FX routine attempt.
    const completedS1Plan: DayPlan = {
      ...dayPlan,
      sessions: dayPlan.sessions.map((s) => (s.id === 's1'
        ? {
            ...s,
            blocks: s.blocks.map((b) => (b.id === 'b1' ? { ...b, done: true } : b)),
          }
        : s)),
    };
    const state = makeBaseState();
    state.routineAttempts = [
      { id: 'a1', date: '2026-12-03', loggedAt: '2026-12-03T10:00:00Z', apparatus: 'FX', routineId: 'r1', routineType: 'FULL', nailed: true },
    ];
    const shiftedOrder = orderPlannedTrainingTiles(completedS1Plan, unifiedAttempts(state), new Set(), validCats);
    expect(shiftedOrder).toEqual([
      { kind: 'APPARATUS', apparatus: 'VT' },
      { kind: 'PREP', categoryId: 'conditioning' },
      { kind: 'APPARATUS', apparatus: 'FX' },
      { kind: 'PREP', categoryId: 'warmup' },
    ]);
  });

  it('summarizeDayPlan allocates attempts sequentially across 2 sessions with the same apparatus (no double-counting)', () => {
    const dayPlan: DayPlan = {
      date: '2026-12-03',
      isRest: false,
      sessions: [
        {
          id: 's1',
          name: 'Morning',
          durationMinutes: 60,
          blocks: [
            {
              id: 'b1',
              kind: 'APPARATUS',
              apparatus: 'FX',
              minutes: 30,
              routines: [{ id: 'rt1', routineId: 'r1', label: 'Full', length: 'FULL', target: 1, countMode: 'ATTEMPTS', isGeneric: false }],
              skills: [],
            },
          ],
        },
        {
          id: 's2',
          name: 'Afternoon',
          durationMinutes: 60,
          blocks: [
            {
              id: 'b2',
              kind: 'APPARATUS',
              apparatus: 'FX',
              minutes: 30,
              routines: [{ id: 'rt2', routineId: 'r1', label: 'Full', length: 'FULL', target: 1, countMode: 'ATTEMPTS', isGeneric: false }],
              skills: [],
            },
          ],
        },
      ],
    };

    const state = makeBaseState();
    state.routineAttempts = [
      { id: 'a1', date: '2026-12-03', loggedAt: '2026-12-03T10:00:00Z', apparatus: 'FX', routineId: 'r1', routineType: 'FULL', nailed: true },
    ];

    const summary = summarizeDayPlan(dayPlan, unifiedAttempts(state), ['FX']);
    // 1 attempt satisfies Session 1 (done: 1/1), leaving 0 for Session 2 (done: 0/1) -> repsDone = 1, repsTarget = 2, not 2/2.
    expect(summary.sessionCount).toBe(2);
    expect(summary.repsTarget).toBe(2);
    expect(summary.repsDone).toBe(1);
  });

  it('detects unmodified vs modified apparatus and prep plan blocks', () => {
    const baseApparatus: PlannedBlock = {
      id: 'b1',
      kind: 'APPARATUS',
      apparatus: 'FX',
      minutes: 30,
      routines: [],
      skills: [],
    };
    expect(isPlanBlockModified(baseApparatus, { apparatusMinutes: 30 })).toBe(false);
    expect(isPlanBlockModified({ ...baseApparatus, minutes: 35 }, { apparatusMinutes: 30 })).toBe(true);
    expect(
      isPlanBlockModified(
        {
          ...baseApparatus,
          routines: [{ id: 'rt1', label: 'Full', target: 1, countMode: 'ATTEMPTS', isGeneric: true }],
        },
        { apparatusMinutes: 30 },
      ),
    ).toBe(true);
    expect(
      isPlanBlockModified(
        {
          ...baseApparatus,
          skills: [{ id: 'sk1', label: 'Thomas', target: 3, countMode: 'ATTEMPTS', isGeneric: true }],
        },
        { apparatusMinutes: 30 },
      ),
    ).toBe(true);

    const basePrep: PlannedBlock = {
      id: 'b2',
      kind: 'PREP',
      categoryId: 'warmup',
      title: 'Warm-up',
      mode: 'SIMPLE',
      durationMinutes: 20,
      items: [],
    };
    expect(
      isPlanBlockModified(basePrep, {
        apparatusMinutes: 0,
        prepCategoryName: 'Warm-up',
        prepDefaultMinutes: 20,
      }),
    ).toBe(false);
    expect(
      isPlanBlockModified({ ...basePrep, title: 'Custom Warm-up' }, {
        apparatusMinutes: 0,
        prepCategoryName: 'Warm-up',
        prepDefaultMinutes: 20,
      }),
    ).toBe(true);
    expect(
      isPlanBlockModified({ ...basePrep, durationMinutes: 25 }, {
        apparatusMinutes: 0,
        prepCategoryName: 'Warm-up',
        prepDefaultMinutes: 20,
      }),
    ).toBe(true);
    expect(
      isPlanBlockModified({ ...basePrep, mode: 'TABATA' }, {
        apparatusMinutes: 0,
        prepCategoryName: 'Warm-up',
        prepDefaultMinutes: 20,
      }),
    ).toBe(true);
    expect(
      isPlanBlockModified({ ...basePrep, planId: 'plan-1' }, {
        apparatusMinutes: 0,
        prepCategoryName: 'Warm-up',
        prepDefaultMinutes: 20,
      }),
    ).toBe(true);
    expect(
      isPlanBlockModified({
        ...basePrep,
        items: [{ id: 'ex1', name: 'Jumping jacks', sets: [{ reps: 20 }] }],
      }, {
        apparatusMinutes: 0,
        prepCategoryName: 'Warm-up',
        prepDefaultMinutes: 20,
      }),
    ).toBe(true);
  });

  it('applies a 1-day template to multiple weekdays with unique cloned IDs via dayAssignments', () => {
    const singleTemplate: PlanTemplate = {
      id: 'tpl-single',
      name: 'Leg power day',
      discipline: 'MAG',
      shape: 'N_DAYS',
      updatedAt: '2026-12-01T10:00:00Z',
      days: [{
        label: 'Leg power day',
        sessions: [{
          id: 'tpl-s1',
          name: 'Morning',
          durationMinutes: 90,
          blocks: [{
            id: 'tpl-b1',
            kind: 'APPARATUS',
            apparatus: 'FX',
            minutes: 30,
            routines: [{ id: 'tpl-r1', routineId: fxRoutineA.id, label: fxRoutineA.name, length: 'FULL', target: 2, countMode: 'ATTEMPTS' }],
            skills: [{ id: 'tpl-sk1', skillId: fxSkillA.id, label: fxSkillA.nameEn, target: 3, countMode: 'NAILED' }],
          }],
        }],
      }],
    };

    const result = applyPlanTemplateToDays(
      [],
      singleTemplate,
      '2026-11-30',
      'replace',
      {},
      [fxRoutineA],
      [fxSkillA],
      undefined,
      [
        { date: '2026-11-30', templateDayIndex: 0 },
        { date: '2026-12-02', templateDayIndex: 0 },
        { date: '2026-12-04', templateDayIndex: 0 },
      ],
    );

    expect(result).toHaveLength(3);
    const mon = result.find((d) => d.date === '2026-11-30')!;
    const wed = result.find((d) => d.date === '2026-12-02')!;
    const fri = result.find((d) => d.date === '2026-12-04')!;
    expect(mon.sessions[0].id).not.toBe(wed.sessions[0].id);
    expect(wed.sessions[0].id).not.toBe(fri.sessions[0].id);
    expect(mon.sessions[0].blocks[0].id).not.toBe(fri.sessions[0].blocks[0].id);
  });

  it('applies reordered multi-day dayAssignments with skipped and repeated template days', () => {
    const multiTemplate: PlanTemplate = {
      id: 'tpl-multi',
      name: '3-day split',
      discipline: 'MAG',
      shape: 'N_DAYS',
      updatedAt: '2026-12-01T10:00:00Z',
      days: [
        {
          label: 'Day 1',
          sessions: [{ id: 's1', name: 'Session A', durationMinutes: 60, blocks: [] }],
        },
        {
          label: 'Day 2',
          sessions: [{ id: 's2', name: 'Session B', durationMinutes: 60, blocks: [] }],
        },
        {
          label: 'Day 3',
          sessions: [{ id: 's3', name: 'Session C', durationMinutes: 60, blocks: [] }],
        },
      ],
    };

    const existing: DayPlan[] = [{
      date: '2026-12-01',
      isRest: false,
      sessions: [{ id: 'keep-tue', name: 'Existing Tue', durationMinutes: 45, blocks: [] }],
    }];

    // Day 2 skipped; Day 3 -> Mon, Day 1 -> Wed & Fri (repeated), Tue untouched
    const result = applyPlanTemplateToDays(
      existing,
      multiTemplate,
      '2026-11-30',
      'replace',
      {},
      [],
      [],
      undefined,
      [
        { date: '2026-11-30', templateDayIndex: 2 },
        { date: '2026-12-02', templateDayIndex: 0 },
        { date: '2026-12-04', templateDayIndex: 0 },
      ],
    );

    expect(result.find((d) => d.date === '2026-11-30')?.sessions[0].name).toBe('Session C');
    expect(result.find((d) => d.date === '2026-12-01')?.sessions[0].name).toBe('Existing Tue');
    expect(result.find((d) => d.date === '2026-12-02')?.sessions[0].name).toBe('Session A');
    expect(result.find((d) => d.date === '2026-12-04')?.sessions[0].name).toBe('Session A');
    expect(result.find((d) => d.date === '2026-12-02')?.sessions[0].id).not.toBe(
      result.find((d) => d.date === '2026-12-04')?.sessions[0].id,
    );
  });

  it('persists selectedApparatus, selectedPrepCategories, and weeklyPrepPlans in WeekPlanMeta and prunes only when truly empty', () => {
    let state = makeBaseState();
    state = upsertWeekPlanMeta(state, { weekStart: '2026-11-30', selectedApparatus: ['FX'] });
    expect(state.weekPlans).toHaveLength(1);
    expect(state.weekPlans[0].selectedApparatus).toEqual(['FX']);

    state = upsertWeekPlanMeta(state, {
      weekStart: '2026-11-30',
      selectedPrepCategories: ['conditioning'],
    });
    expect(state.weekPlans[0].selectedPrepCategories).toEqual(['conditioning']);

    state = upsertWeekPlanMeta(state, {
      weekStart: '2026-11-30',
      weeklyPrepPlans: {
        conditioning: [{ id: 'wp-1', categoryId: 'conditioning', label: 'Core', target: 2 }],
      },
    });
    expect(state.weekPlans[0].weeklyPrepPlans?.conditioning).toHaveLength(1);

    const copied = copyFromPastWeek(state, '2026-11-30', '2026-12-07');
    const copiedPrep = copied.weekPlans.find((w) => w.weekStart === '2026-12-07')?.weeklyPrepPlans?.conditioning;
    expect(copiedPrep).toHaveLength(1);
    expect(copiedPrep?.[0].id).not.toBe('wp-1');

    state = upsertWeekPlanMeta(state, { weekStart: '2026-11-30' });
    expect(state.weekPlans).toHaveLength(0);
  });
});
