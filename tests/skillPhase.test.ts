import { describe, expect, it } from 'vitest';
import { addAttempt, changeSkillPhase, saveSkill } from '../src/context/actions';
import { emptyState } from '../src/context/appStorage';
import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
import type { AppState, Skill } from '../src/types';
import { unifiedAttempts } from '../src/utils/attempts';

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

const sampleSkill: Skill = {
  id: 'sk-1',
  source: 'CUSTOM',
  discipline: 'MAG',
  apparatus: 'FX',
  nameEn: 'Double back tuck',
  hasLanding: true,
  shorthandSvgPath: null,
  tags: [],
  createdAt: '2026-01-01T10:00:00.000Z',
};

describe('Skill phase tracking and historical tagging', () => {
  it('records the current LearningStatus when logging a skill attempt', () => {
    let state = baseState();
    state = saveSkill(state, sampleSkill, { status: 'LEARNING', environmentTags: [], notes: '' }, 'ls-1');
    state = addAttempt(state, {
      id: 'att-1',
      kind: 'skill',
      apparatus: 'FX',
      targetId: sampleSkill.id,
      date: '2026-01-02',
      loggedAt: '2026-01-02T10:00:00.000Z',
      nailed: true,
    });

    expect(state.skillAttempts[0]?.learningStatus).toBe('LEARNING');
    expect(unifiedAttempts(state)[0]?.learningStatus).toBe('LEARNING');
  });

  it('backfills untagged historical skill attempts when changing phase via changeSkillPhase', () => {
    let state = baseState();
    state = saveSkill(state, sampleSkill, { status: 'LEARNING', environmentTags: [], notes: '' }, 'ls-1');
    state = {
      ...state,
      skillAttempts: [
        {
          id: 'old-untagged',
          date: '2026-01-01',
          loggedAt: '2026-01-01T09:00:00.000Z',
          apparatus: 'FX',
          skillId: sampleSkill.id,
          nailed: false,
        },
        {
          id: 'old-wishlist',
          date: '2025-12-20',
          loggedAt: '2025-12-20T09:00:00.000Z',
          apparatus: 'FX',
          skillId: sampleSkill.id,
          nailed: false,
          learningStatus: 'WISHLIST',
        },
      ],
    };

    const next = changeSkillPhase(state, sampleSkill.id, 'COMPETITION_READY', 'ls-new');
    expect(next.learningSkills.find((ls) => ls.skillId === sampleSkill.id)?.status).toBe('COMPETITION_READY');
    expect(next.skillAttempts.find((a) => a.id === 'old-untagged')?.learningStatus).toBe('LEARNING');
    expect(next.skillAttempts.find((a) => a.id === 'old-wishlist')?.learningStatus).toBe('WISHLIST');
  });

  it('backfills untagged historical skill attempts when changing phase via saveSkill', () => {
    let state = baseState();
    state = saveSkill(state, sampleSkill, { status: 'WISHLIST', environmentTags: [], notes: '' }, 'ls-1');
    state = {
      ...state,
      skillAttempts: [
        {
          id: 'legacy-1',
          date: '2026-01-01',
          loggedAt: '2026-01-01T09:00:00.000Z',
          apparatus: 'FX',
          skillId: sampleSkill.id,
          nailed: true,
        },
      ],
    };

    const next = saveSkill(state, sampleSkill, { status: 'LEARNING', environmentTags: [], notes: '' }, 'ls-1');
    expect(next.skillAttempts[0]?.learningStatus).toBe('WISHLIST');
    expect(next.learningSkills[0]?.status).toBe('LEARNING');
  });

  it('migrates v2 state to SCHEMA_VERSION 3 non-destructively', () => {
    const state = { ...baseState(), schemaVersion: 2 };
    const migrated = migrate(state, 2);
    expect(SCHEMA_VERSION).toBe(3);
    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.skillAttempts).toEqual([]);
  });
});
