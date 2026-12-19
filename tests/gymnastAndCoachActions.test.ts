import { describe, expect, it } from 'vitest';
import {
  archiveCoachInjury,
  clonePrepItemParameters,
  cycleCoachAttendance,
  deleteCoachCategory,
  deletePrepCategory,
  deleteRoutine,
  ensureLearningSkill,
  patchAttempt,
  patchDayMeta,
  recordPrepMru,
  rememberLog,
  restorePrepCategoryBundle,
  restoreRoutineBundle,
  restoreSkillBundle,
  snapshotPrepCategoryDelete,
  snapshotRoutineDelete,
  snapshotSkillDelete,
  unarchiveCoachInjury,
  upsertCoachInjury,
} from '../src/context/actions';
import { emptyState } from '../src/context/appStorage';
import { BUILTIN_PREP_CATEGORIES } from '../src/data/prepCategories';
import type { AppState, CoachGroup, CoachInjury, CoachPerson, PrepCategory, Routine, Skill } from '../src/types';
import {
  computeAttendanceStats,
  computeCoachedHoursStats,
  computeInjuryStats,
  computePlannedHoursStats,
} from '../src/utils/coachStats';

describe('Gymnast pure actions & inverse-only Undo bundles', () => {
  it('deleteRoutine detaches linked meets & vaults and restoreRoutineBundle preserves concurrent edits', () => {
    const base = emptyState();
    const routine: Routine = {
      id: 'r1',
      name: 'FX Comp',
      discipline: 'MAG',
      category: 'SENIOR',
      apparatus: 'FX',
      isVault: false,
      slots: [],
      notes: '',
      isArchived: false,
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const state: AppState = {
      ...base,
      routines: [routine],
      routineAttempts: [
        { id: 'ra1', date: '2026-05-01', loggedAt: '2026-05-01T10:00:00Z', apparatus: 'FX', routineId: 'r1', routineType: 'FULL', nailed: true },
        { id: 'ra-other', date: '2026-05-01', loggedAt: '2026-05-01T10:05:00Z', apparatus: 'PH', routineId: 'r-other', routineType: 'FULL', nailed: true },
      ],
      competitions: [{
        id: 'm1',
        name: 'Cup',
        date: '2026-05-02',
        discipline: 'MAG',
        category: 'SENIOR',
        competitionContext: 'INDIVIDUAL',
        allAroundTotal: 13.5,
        events: [{
          apparatus: 'FX',
          fallCount: 0,
          routineMode: 'SAVED',
          routineId: 'r1',
          skillOverrides: [{ slotId: 's1', skillId: 'sk1', status: 'CREDITED' }],
        }],
      }],
    };

    const snap = snapshotRoutineDelete(state, 'r1')!;
    const afterDelete = deleteRoutine(state, 'r1');
    expect(afterDelete.routines).toEqual([]);
    expect(afterDelete.routineAttempts.map((a) => a.id)).toEqual(['ra-other']);
    expect(afterDelete.competitions[0].events[0].routineId).toBeUndefined();
    expect(afterDelete.competitions[0].events[0].routineMode).toBe('NONE');
    expect(afterDelete.competitions[0].events[0].skillOverrides).toEqual([]);

    // Concurrent edit: add another routine before clicking Undo
    const withConcurrent: AppState = {
      ...afterDelete,
      routines: [{ ...routine, id: 'r2', name: 'New PH Routine', apparatus: 'PH' }],
    };
    const undone = restoreRoutineBundle(withConcurrent, snap);
    expect(undone.routines.map((r) => r.id).sort()).toEqual(['r1', 'r2']);
    expect(undone.routineAttempts.map((a) => a.id).sort()).toEqual(['ra-other', 'ra1']);
    expect(undone.competitions[0].events[0].routineId).toBe('r1');
    expect(undone.competitions[0].events[0].routineMode).toBe('SAVED');
  });

  it('snapshotSkillDelete/restoreSkillBundle and ensureLearningSkill handle custom skills and alternative index updates', () => {
    const skill: Skill = {
      id: 'sk1',
      source: 'CUSTOM',
      discipline: 'MAG',
      apparatus: 'FX',
      nameEn: 'Double back',
      difficultyValue: 0.4,
      hasLanding: true,
      shorthandSvgPath: null,
      tags: [],
      createdAt: '2026-01-01T00:00:00Z',
    };
    let state: AppState = { ...emptyState(), skills: [skill] };
    state = ensureLearningSkill(state, 'sk1', 'ls1', 0);
    expect(state.learningSkills).toHaveLength(1);
    expect(ensureLearningSkill(state, 'sk1', 'ls2', 0)).toBe(state); // idempotent
    state = ensureLearningSkill(state, 'sk1', 'ls2', 2);
    expect(state.learningSkills[0].selectedAlternativeIndex).toBe(2);

    const snap = snapshotSkillDelete(state, 'sk1')!;
    const cleared: AppState = { ...state, skills: [], learningSkills: [] };
    const restored = restoreSkillBundle(cleared, snap);
    expect(restored.skills.map((s) => s.id)).toEqual(['sk1']);
    expect(restored.learningSkills.map((l) => l.id)).toEqual(['ls1']);
  });

  it('deletePrepCategory blocks builtins, reassigns custom plans/logs to other, and Undo restores exact dock positions', () => {
    const customCat: PrepCategory = {
      id: 'cat_mob',
      nameEn: 'Mobility',
      icon: 'STRETCH',
      tone: 'VT',
      isBuiltin: false,
      order: 7,
    };
    const base = emptyState();
    const state: AppState = {
      ...base,
      prepCategories: [...BUILTIN_PREP_CATEGORIES, customCat],
      prepPlans: [{ id: 'pp1', categoryId: 'cat_mob', name: 'Hips', mode: 'SIMPLE', items: [], isArchived: false, updatedAt: '2026-01-01T00:00:00Z' }],
      prepLogs: [{ id: 'pl1', date: '2026-05-01', loggedAt: '2026-05-01T10:00:00Z', categoryId: 'cat_mob', title: 'Hips', mode: 'SIMPLE', items: [] }],
      settings: {
        ...base.settings,
        visiblePrepCategories: ['conditioning', 'cat_mob'],
        trainingDockButtons: ['FX', 'PREP:cat_mob', 'PH'],
        prepDockButtons: ['conditioning', 'cat_mob'],
        recentPrepCategories: ['cat_mob'],
      },
    };

    // Builtin category cannot be deleted
    expect(deletePrepCategory(state, 'conditioning')).toBe(state);
    expect(snapshotPrepCategoryDelete(state, 'conditioning')).toBeNull();

    const snap = snapshotPrepCategoryDelete(state, 'cat_mob')!;
    const afterDel = deletePrepCategory(state, 'cat_mob');
    expect(afterDel.prepCategories.some((c) => c.id === 'cat_mob')).toBe(false);
    expect(afterDel.prepPlans[0].categoryId).toBe('other');
    expect(afterDel.prepLogs[0].categoryId).toBe('other');
    expect(afterDel.settings.trainingDockButtons).toEqual(['FX', 'PH']);

    const restored = restorePrepCategoryBundle(afterDel, snap);
    expect(restored.prepCategories.some((c) => c.id === 'cat_mob')).toBe(true);
    expect(restored.prepPlans[0].categoryId).toBe('cat_mob');
    expect(restored.prepLogs[0].categoryId).toBe('cat_mob');
    expect(restored.settings.trainingDockButtons).toEqual(['FX', 'PREP:cat_mob', 'PH']);

    const mru = recordPrepMru(restored.settings, 'warmup', 'TABATA');
    expect(mru.recentPrepCategories?.[0]).toBe('warmup');
    expect(mru.recentPrepModes?.[0]).toBe('TABATA');

    // clonePrepItemParameters strips execution statuses from SETS_REPS sets
    const cloned = clonePrepItemParameters(
      'SETS_REPS',
      { id: 'old', name: 'Pull-ups', sets: [{ reps: 10, status: 'DONE', achievedReps: 10 }], restAfterExerciseSeconds: 90 },
      'new',
    );
    expect(cloned).toEqual({ id: 'new', name: '', sets: [{ reps: 10 }], restAfterExerciseSeconds: 90 });
  });

  it('patchDayMeta clears sorenessAreas with soreness and prunes empty rows; patchAttempt strips routineType on skills; rememberLog clears env with null', () => {
    let state = emptyState();
    state = patchDayMeta(state, '2026-05-01', { soreness: 3, sorenessAreas: ['WRISTS'] });
    expect(state.dayMeta).toHaveLength(1);
    state = patchDayMeta(state, '2026-05-01', { soreness: undefined });
    expect(state.dayMeta).toEqual([]); // pruned completely once empty

    state = {
      ...state,
      skillAttempts: [{ id: 'sa1', date: '2026-05-01', loggedAt: '2026-05-01T10:00:00Z', apparatus: 'FX', skillId: 'sk1', nailed: false }],
    };
    state = patchAttempt(state, 'skill', 'sa1', { nailed: true, routineType: 'HALF' });
    expect(state.skillAttempts[0].nailed).toBe(true);
    expect('routineType' in state.skillAttempts[0]).toBe(false);

    state = rememberLog(state, 'FX', 'ROUTINE', 'r1', { routineType: 'FULL', environmentTag: 'FOAM_PIT' });
    expect(state.settings.lastLogPreferences.byTarget.r1?.environmentTag).toBe('FOAM_PIT');
    state = rememberLog(state, 'FX', 'ROUTINE', 'r1', { environmentTag: null });
    expect(state.settings.lastLogPreferences.byTarget.r1?.environmentTag).toBeUndefined();
  });
});

describe('Coach pure actions & Coach analytics (coachStats)', () => {
  it('cycles attendance PRESENT -> ABSENT -> LATE -> PRESENT (pruning default) and guards builtin coach categories', () => {
    let state = emptyState();
    state.coachCategories = [
      { id: 'cat-builtin', name: 'Senior', isBuiltin: true, order: 0 },
      { id: 'cat-custom', name: 'Academy', isBuiltin: false, order: 1 },
    ];
    expect(deleteCoachCategory(state, 'cat-builtin')).toBe(state);
    expect(deleteCoachCategory(state, 'cat-custom').coachCategories).toHaveLength(1);

    state = cycleCoachAttendance(state, '2026-05-04', 'g1', 'a1');
    expect(state.coachAttendance[0]?.status).toBe('ABSENT');
    state = cycleCoachAttendance(state, '2026-05-04', 'g1', 'a1');
    expect(state.coachAttendance[0]?.status).toBe('LATE');
    state = cycleCoachAttendance(state, '2026-05-04', 'g1', 'a1');
    expect(state.coachAttendance).toEqual([]);
  });

  it('archives coach injury setting toDate and keeps all fields editable afterward', () => {
    const injury: CoachInjury = {
      id: 'inj_1',
      athleteId: 'ath_1',
      title: 'Wrist sprain',
      restrictedApparatus: ['PH', 'PB'],
      fromDate: '2026-11-20',
      notes: 'Tape before pommel',
      archived: false,
      updatedAt: '2026-11-20T10:00:00.000Z',
    };

    let state = upsertCoachInjury(emptyState(), injury);
    state = archiveCoachInjury(state, 'inj_1', '2026-12-04');
    expect(state.coachInjuries[0].archived).toBe(true);
    expect(state.coachInjuries[0].toDate).toBe('2026-12-04');

    state = upsertCoachInjury(state, {
      ...state.coachInjuries[0],
      title: 'Right wrist sprain (resolved)',
      toDate: '2026-12-03',
      restrictedApparatus: ['PH'],
    });
    expect(state.coachInjuries[0].archived).toBe(true);
    expect(state.coachInjuries[0].toDate).toBe('2026-12-03');

    state = unarchiveCoachInjury(state, 'inj_1');
    expect(state.coachInjuries[0].archived).toBe(false);
  });

  it('computes Coach attendance, injury recovery, subgroup-split planned hours, and coached hours analytics accurately', () => {
    const now = '2026-05-01T10:00:00Z';
    const c1: CoachPerson = { id: 'c1', name: 'Head', initials: 'HD', role: 'Head', tone: 'FX', isMe: true, updatedAt: now };
    const c2: CoachPerson = { id: 'c2', name: 'Asst', initials: 'AS', role: 'Asst', tone: 'PH', isMe: false, hourOverrides: { '2026-05-04': '5' }, updatedAt: now };
    const group: CoachGroup = {
      id: 'g1',
      name: 'Gold MAG',
      discipline: 'MAG',
      categoryIds: [],
      tone: 'FX',
      coachIds: ['c1'],
      trainingDays: ['mon', 'wed'], // 2026-05-04 is Mon, 2026-05-05 is Tue (rest), 2026-05-06 is Wed
      startTime: '16:00',
      endTime: '18:00',
      subgroups: [
        { id: 'sg1', name: 'A', short: 'A', defaultCoachId: 'c1' },
        { id: 'sg2', name: 'B', short: 'B', defaultCoachId: 'c2' },
      ],
      updatedAt: now,
    };

    const state: AppState = {
      ...emptyState(),
      coachPeople: [c1, c2],
      coachGroups: [group],
      coachAthletes: [
        { id: 'a1', name: 'Leo', discipline: 'MAG', groupIds: ['g1'], subgroupByGroup: {}, skillsToLearn: [], notes: '', updatedAt: now },
        { id: 'a2', name: 'Sam', discipline: 'MAG', groupIds: ['g1'], subgroupByGroup: {}, skillsToLearn: [], notes: '', updatedAt: now },
      ],
      coachAttendance: [
        // Mon 2026-05-04: a1 implicit PRESENT, a2 ABSENT -> 50%
        { id: '2026-05-04:g1:a2', date: '2026-05-04', groupId: 'g1', athleteId: 'a2', status: 'ABSENT', updatedAt: now },
        // Wed 2026-05-06: a1 LATE (counts as present), a2 implicit PRESENT -> 100%
        { id: '2026-05-06:g1:a1', date: '2026-05-06', groupId: 'g1', athleteId: 'a1', status: 'LATE', updatedAt: now },
      ],
      coachInjuries: [
        { id: 'i1', athleteId: 'a1', title: 'Ankle', restrictedApparatus: ['FX', 'VT'], fromDate: '2026-05-01', archived: false, updatedAt: now },
        { id: 'i2', athleteId: 'a2', title: 'Wrist', restrictedApparatus: ['FX'], fromDate: '2026-04-01', toDate: '2026-04-11', archived: true, updatedAt: now },
      ],
      coachDayPlans: [{
        id: '2026-05-04:g1',
        date: '2026-05-04',
        groupId: 'g1',
        isRest: false,
        sessions: [{
          id: 's1',
          groupId: 'g1',
          name: 'PM',
          isRest: false,
          startTime: '16:00',
          endTime: '18:00',
          blocks: [
            { id: 'b1', kind: 'PREP', activity: 'warmup', startTime: '16:00', endTime: '16:30', minutes: 30, splitBySubgroup: false },
            {
              id: 'b2',
              kind: 'APPARATUS',
              activity: 'FX',
              startTime: '16:30',
              endTime: '17:30',
              minutes: 60,
              splitBySubgroup: true,
              bySubgroup: {
                sg1: { kind: 'APPARATUS', activity: 'FX' },
                sg2: { kind: 'APPARATUS', activity: 'PH' },
              },
            },
          ],
        }],
        updatedAt: now,
      }],
    };

    const dates = ['2026-05-04', '2026-05-05', '2026-05-06'];

    const att = computeAttendanceStats(state, dates);
    expect(att.totalSlots).toBe(4);
    expect(att.present).toBe(2);
    expect(att.late).toBe(1);
    expect(att.absent).toBe(1);
    expect(att.pct).toBe(75);
    expect(att.dailyPctSeries).toEqual([50, null, 100]);
    expect(att.byAthlete.map((a) => [a.athleteId, a.pct])).toEqual([
      ['a2', 50],
      ['a1', 100],
    ]);

    const inj = computeInjuryStats(state);
    expect(inj.activeCount).toBe(1);
    expect(inj.archivedCount).toBe(1);
    expect(inj.avgRecoveryDays).toBe(10);
    expect(inj.byApparatus[0]).toEqual({ apparatus: 'FX', count: 2 });

    const planned = computePlannedHoursStats(state, ['2026-05-04']);
    expect(planned.totalHours).toBe(1.5); // 30m warmup + 60m split block
    expect(planned.prepHours).toEqual([{ categoryId: 'warmup', hours: 0.5 }]);
    expect(planned.apparatusHours).toEqual([
      { apparatus: 'FX', hours: 0.5 }, // 60 / 2 lanes = 30m each
      { apparatus: 'PH', hours: 0.5 },
    ]);

    const coached = computeCoachedHoursStats(state, ['2026-05-04']);
    expect(coached[0]).toMatchObject({ coachId: 'c2', hours: 5, hasManualOverride: true });
    expect(coached[1]).toMatchObject({ coachId: 'c1', hasManualOverride: false });
    expect(coached[1].hours).toBeGreaterThan(0);
  });
});
