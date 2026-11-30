import { describe, expect, it } from 'vitest';
import { addAttempt, saveSkill } from '../src/context/actions';
import { emptyState } from '../src/context/appStorage';
import type { AppState, Routine, Skill } from '../src/types';
import { yesterdaySuggestions } from '../src/utils/attempts';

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

const makeRoutine = (id: string, isArchived = false): Routine => ({
  id,
  name: `Routine ${id}`,
  discipline: 'MAG',
  category: 'SENIOR',
  apparatus: 'FX',
  isVault: false,
  slots: [],
  notes: '',
  isArchived,
  updatedAt: '2026-01-01T10:00:00.000Z',
});

const makeSkill = (id: string): Skill => ({
  id,
  source: 'CUSTOM',
  discipline: 'MAG',
  apparatus: 'FX',
  nameEn: `Skill ${id}`,
  hasLanding: true,
  shorthandSvgPath: null,
  tags: [],
  createdAt: '2026-01-01T10:00:00.000Z',
});

describe('yesterdaySuggestions', () => {
  it('groups unlogged targets from shiftDay(date, -1) and excludes already-logged today targets', () => {
    let state = baseState();
    const r1 = makeRoutine('r1');
    const r2 = makeRoutine('r2');
    const s1 = makeSkill('s1');
    state = { ...state, routines: [r1, r2] };
    state = saveSkill(state, s1, { status: 'LEARNING', environmentTags: [], notes: '' }, 'ls-1');

    // Logged yesterday (2026-01-09)
    state = addAttempt(state, { id: 'a1', kind: 'routine', apparatus: 'FX', targetId: 'r1', date: '2026-01-09', loggedAt: '2026-01-09T10:00:00.000Z', nailed: true, routineType: 'FULL' });
    state = addAttempt(state, { id: 'a2', kind: 'routine', apparatus: 'FX', targetId: 'r1', date: '2026-01-09', loggedAt: '2026-01-09T10:05:00.000Z', nailed: false, routineType: 'HALF' });
    state = addAttempt(state, { id: 'a3', kind: 'routine', apparatus: 'FX', targetId: 'r2', date: '2026-01-09', loggedAt: '2026-01-09T10:10:00.000Z', nailed: true, routineType: 'FULL' });
    state = addAttempt(state, { id: 'a4', kind: 'skill', apparatus: 'FX', targetId: 's1', date: '2026-01-09', loggedAt: '2026-01-09T10:15:00.000Z', nailed: true });

    // Logged today (2026-01-10): only r1 FULL
    state = addAttempt(state, { id: 'a5', kind: 'routine', apparatus: 'FX', targetId: 'r1', date: '2026-01-10', loggedAt: '2026-01-10T09:00:00.000Z', nailed: true, routineType: 'FULL' });

    const result = yesterdaySuggestions(state, 'FX', '2026-01-10');
    expect(result.routines.map((g) => g.key)).toEqual(['routine:r1:HALF', 'routine:r2:FULL']);
    expect(result.skills.map((g) => g.key)).toEqual(['skill:s1']);
  });

  it('filters out deleted or archived routines and skills', () => {
    let state = baseState();
    const activeR = makeRoutine('r-active', false);
    const archivedR = makeRoutine('r-arch', true);
    const activeS = makeSkill('s-active');
    const archivedS = makeSkill('s-arch');
    state = { ...state, routines: [activeR, archivedR] };
    state = saveSkill(state, activeS, { status: 'LEARNING', environmentTags: [], notes: '' }, 'ls-a');
    state = saveSkill(state, archivedS, { status: 'ARCHIVED', environmentTags: [], notes: '' }, 'ls-b');

    state = addAttempt(state, { id: 'a1', kind: 'routine', apparatus: 'FX', targetId: 'r-active', date: '2026-01-09', loggedAt: '2026-01-09T10:00:00.000Z', nailed: true, routineType: 'FULL' });
    state = addAttempt(state, { id: 'a2', kind: 'routine', apparatus: 'FX', targetId: 'r-arch', date: '2026-01-09', loggedAt: '2026-01-09T10:05:00.000Z', nailed: true, routineType: 'FULL' });
    state = addAttempt(state, { id: 'a3', kind: 'routine', apparatus: 'FX', targetId: 'r-deleted', date: '2026-01-09', loggedAt: '2026-01-09T10:10:00.000Z', nailed: true, routineType: 'FULL' });
    state = addAttempt(state, { id: 'a4', kind: 'skill', apparatus: 'FX', targetId: 's-active', date: '2026-01-09', loggedAt: '2026-01-09T10:15:00.000Z', nailed: true });
    state = addAttempt(state, { id: 'a5', kind: 'skill', apparatus: 'FX', targetId: 's-arch', date: '2026-01-09', loggedAt: '2026-01-09T10:20:00.000Z', nailed: true });
    state = addAttempt(state, { id: 'a6', kind: 'skill', apparatus: 'FX', targetId: 's-deleted', date: '2026-01-09', loggedAt: '2026-01-09T10:25:00.000Z', nailed: true });

    const result = yesterdaySuggestions(state, 'FX', '2026-01-10');
    expect(result.routines.map((g) => g.targetId)).toEqual(['r-active']);
    expect(result.skills.map((g) => g.targetId)).toEqual(['s-active']);
  });
});
