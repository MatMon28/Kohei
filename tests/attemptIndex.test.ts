import { describe, expect, it } from 'vitest';
import { addAttempt, patchDayMeta, saveSkill, upsertDayPlan } from '../src/context/actions';
import { emptyState } from '../src/context/appStorage';
import type { AppState, Skill } from '../src/types';
import { getAttemptIndex, lastLoggedByTarget, unifiedAttempts } from '../src/utils/attempts';

function baseState(): AppState {
  return emptyState({
    theme: 'classic',
    colorMode: 'light',
    language: 'en',
    trainingDockButtons: ['FX', 'PH', 'SR', 'VT', 'PB', 'HB'],
    profile: {
      id: 'p1',
      name: 'Kohei',
      discipline: 'MAG',
      onboardingCompleted: true,
    },
  });
}

const makeSkill = (id: string, hasLanding = false): Skill => ({
  id,
  source: 'CUSTOM',
  discipline: 'MAG',
  apparatus: 'FX',
  nameEn: `Skill ${id}`,
  hasLanding,
  shorthandSvgPath: null,
  tags: [],
  createdAt: '2026-01-01T10:00:00.000Z',
});

describe('getAttemptIndex', () => {
  it('reuses the cached AttemptIndex when unrelated state slices change and invalidates on attempt or skill changes', () => {
    let state = baseState();
    const skill = makeSkill('s1', true);
    state = saveSkill(state, skill, { status: 'LEARNING', environmentTags: [], notes: '' }, 'ls-1');
    state = addAttempt(state, {
      id: 'r1',
      kind: 'routine',
      apparatus: 'FX',
      targetId: 'rout-1',
      date: '2026-02-01',
      loggedAt: '2026-02-01T10:00:00.000Z',
      nailed: true,
      routineType: 'FULL',
    });

    const initialIndex = getAttemptIndex(state);

    // Unrelated slices: dayMeta, dayPlans, settings
    const withMeta = patchDayMeta(state, '2026-02-01', { dayNotes: 'Solid session', energyBefore: 4 });
    expect(getAttemptIndex(withMeta)).toBe(initialIndex);

    const withPlan = upsertDayPlan(withMeta, {
      date: '2026-02-02',
      isRest: false,
      sessions: [{ id: 'sess-1', name: 'Morning', durationMinutes: 90, blocks: [{ id: 'b1', kind: 'APPARATUS', apparatus: 'FX', minutes: 30, routines: [], skills: [] }] }],
    });
    expect(getAttemptIndex(withPlan)).toBe(initialIndex);

    const withSettings = {
      ...withPlan,
      settings: { ...withPlan.settings, theme: 'pop' as const },
    };
    expect(getAttemptIndex(withSettings)).toBe(initialIndex);

    // Invalidate on routineAttempts change
    const withRoutineAttempt = addAttempt(withSettings, {
      id: 'r2',
      kind: 'routine',
      apparatus: 'HB',
      targetId: 'rout-2',
      date: '2026-02-02',
      loggedAt: '2026-02-02T11:00:00.000Z',
      nailed: false,
      routineType: 'HALF',
    });
    const afterRoutine = getAttemptIndex(withRoutineAttempt);
    expect(afterRoutine).not.toBe(initialIndex);

    // Invalidate on vaultAttempts change
    const withVaultAttempt = addAttempt(withRoutineAttempt, {
      id: 'v1',
      kind: 'vault',
      apparatus: 'VT',
      targetId: 'vault-1',
      date: '2026-02-02',
      loggedAt: '2026-02-02T12:00:00.000Z',
      nailed: true,
    });
    const afterVault = getAttemptIndex(withVaultAttempt);
    expect(afterVault).not.toBe(afterRoutine);

    // Invalidate on skillAttempts change
    const withSkillAttempt = addAttempt(withVaultAttempt, {
      id: 'sa1',
      kind: 'skill',
      apparatus: 'FX',
      targetId: 's1',
      date: '2026-02-03',
      loggedAt: '2026-02-03T09:00:00.000Z',
      nailed: true,
    });
    const afterSkillAttempt = getAttemptIndex(withSkillAttempt);
    expect(afterSkillAttempt).not.toBe(afterVault);

    // Invalidate on skills change
    const withUpdatedSkills = {
      ...withSkillAttempt,
      skills: withSkillAttempt.skills.map((s) => (s.id === 's1' ? { ...s, hasLanding: false } : s)),
    };
    const afterSkills = getAttemptIndex(withUpdatedSkills);
    expect(afterSkills).not.toBe(afterSkillAttempt);
    expect(afterSkills.byTargetId.get('s1')?.[0].scorable).toBe(false);
  });

  it('indexes byDate, byApparatus, byTargetId, lastLoggedByTarget, and loggedDates consistently with unifiedAttempts', () => {
    let state = baseState();
    state = saveSkill(state, makeSkill('s1', true), { status: 'LEARNING', environmentTags: [], notes: '' }, 'ls-1');

    state = addAttempt(state, {
      id: 'a-late',
      kind: 'routine',
      apparatus: 'FX',
      targetId: 'r1',
      date: '2026-03-02',
      loggedAt: '2026-03-02T18:00:00.000Z',
      nailed: true,
      routineType: 'FULL',
    });
    state = addAttempt(state, {
      id: 'a-early',
      kind: 'routine',
      apparatus: 'FX',
      targetId: 'r1',
      date: '2026-03-01',
      loggedAt: '2026-03-01T09:00:00.000Z',
      nailed: false,
      routineType: 'HALF',
    });
    state = addAttempt(state, {
      id: 'v1',
      kind: 'vault',
      apparatus: 'VT',
      targetId: 'vt1',
      date: '2026-03-02',
      loggedAt: '2026-03-02T10:00:00.000Z',
      nailed: true,
    });
    state = addAttempt(state, {
      id: 's-att',
      kind: 'skill',
      apparatus: 'FX',
      targetId: 's1',
      date: '2026-03-01',
      loggedAt: '2026-03-01T11:30:00.000Z',
      nailed: true,
    });

    const index = getAttemptIndex(state);
    const all = unifiedAttempts(state);
    expect(index.all).toBe(all);
    expect(all.map((a) => a.id)).toEqual(['a-early', 's-att', 'v1', 'a-late']);

    expect(index.byDate.get('2026-03-01')?.map((a) => a.id)).toEqual(['a-early', 's-att']);
    expect(index.byDate.get('2026-03-02')?.map((a) => a.id)).toEqual(['v1', 'a-late']);
    expect(index.byDate.get('2026-03-03')).toBeUndefined();

    expect(index.byApparatus.get('FX')?.map((a) => a.id)).toEqual(['a-early', 's-att', 'a-late']);
    expect(index.byApparatus.get('VT')?.map((a) => a.id)).toEqual(['v1']);

    expect(index.byTargetId.get('r1')?.map((a) => a.id)).toEqual(['a-early', 'a-late']);
    expect(index.byTargetId.get('vt1')?.map((a) => a.id)).toEqual(['v1']);
    expect(index.byTargetId.get('s1')?.map((a) => a.id)).toEqual(['s-att']);

    expect(index.lastLoggedByTarget).toBe(lastLoggedByTarget(state));
    expect(index.lastLoggedByTarget.get('r1')).toBe('2026-03-02T18:00:00.000Z');
    expect(index.lastLoggedByTarget.get('vt1')).toBe('2026-03-02T10:00:00.000Z');
    expect(index.lastLoggedByTarget.get('s1')).toBe('2026-03-01T11:30:00.000Z');

    expect([...index.loggedDates].sort()).toEqual(['2026-03-01', '2026-03-02']);
  });
});
