import { describe, expect, it } from 'vitest';
import {
  calculateDScore,
  hasAnyScoreOverride,
  normalizeDScoreOverrides,
  partitionCompatibleSlots,
  resolveScoreTileCoherence,
} from '../src/engine/dscore';
import type { Routine, Skill } from '../src/types';

function makeCopSkill(overrides: Partial<Skill> & Pick<Skill, 'id' | 'apparatus' | 'difficultyLetter' | 'difficultyValue'>): Skill {
  return {
    source: 'COP_2025_2028',
    discipline: 'WAG',
    nameEn: overrides.id,
    hasLanding: false,
    shorthandSvgPath: null,
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeRoutine(overrides: Partial<Routine> = {}): Routine {
  return {
    id: 'r1',
    name: 'Test Routine',
    discipline: 'WAG',
    category: 'SENIOR',
    apparatus: 'BB',
    isVault: false,
    slots: [],
    notes: '',
    isArchived: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('routineDScoreOverrides', () => {
  it('normalizes overrides and checks hasAnyScoreOverride', () => {
    expect(normalizeDScoreOverrides(undefined)).toBeUndefined();
    expect(normalizeDScoreOverrides({ dv: undefined, elementGroups: { 1: undefined } })).toBeUndefined();
    expect(normalizeDScoreOverrides({ dv: 2.5, eg: undefined, elementGroups: { 2: 0.5, 3: undefined } })).toEqual({
      dv: 2.5,
      elementGroups: { 2: 0.5 },
    });

    expect(hasAnyScoreOverride(makeRoutine())).toBe(false);
    expect(hasAnyScoreOverride(makeRoutine({ useManualDScore: true, manualDScore: 5.0 }))).toBe(true);
    expect(hasAnyScoreOverride(makeRoutine({ useManualDScore: false, manualDScore: 5.0 }))).toBe(false);
    expect(hasAnyScoreOverride(makeRoutine({ dScoreOverrides: { cv: 0.2 } }))).toBe(true);
    expect(hasAnyScoreOverride(makeRoutine({ dScoreOverrides: { elementGroups: { 1: undefined } } }))).toBe(false);
  });

  it('applies CoP DV, EG, CV, and Group I-IV overrides and recalculates total', () => {
    const skills: Skill[] = [
      makeCopSkill({ id: 'bb1', apparatus: 'BB', elementGroup: 1, difficultyLetter: 'B', difficultyValue: 0.2 }),
      makeCopSkill({ id: 'bb2', apparatus: 'BB', elementGroup: 2, difficultyLetter: 'C', difficultyValue: 0.3 }),
    ];
    const routine = makeRoutine({
      slots: [
        { slotId: 's1', skillId: 'bb1', order: 0 },
        { slotId: 's2', skillId: 'bb2', order: 1 },
      ],
    });
    const ctx = { discipline: 'WAG' as const, category: 'SENIOR' as const };
    const base = calculateDScore(routine, skills, ctx);
    expect(base.total).not.toBeNull();

    // Group override updates EG sum and total
    const withGroup = calculateDScore(
      { ...routine, dScoreOverrides: { elementGroups: { 1: 0.5, 2: 0.5, 3: 0.5, 4: 0.5 } } },
      skills,
      ctx,
    );
    expect(withGroup.components?.elementGroupTotal).toBe(2.0);
    expect(withGroup.components?.elementGroups.every((g) => g.satisfied && g.awarded === 0.5)).toBe(true);
    expect(withGroup.total).toBe(2.5);

    // DV + EG + CV overrides recalculate total directly
    const withAll = calculateDScore(
      { ...routine, dScoreOverrides: { dv: 3.1, eg: 1.5, cv: 0.4 } },
      skills,
      ctx,
    );
    expect(withAll.components?.difficultyValueTotal).toBe(3.1);
    expect(withAll.components?.elementGroupTotal).toBe(1.5);
    expect(withAll.components?.connectionTotal).toBe(0.4);
    expect(withAll.components?.seriesBonusTotal).toBe(0);
    expect(withAll.total).toBe(5.0);
  });

  it('computes non-null total for an empty CoP routine with component overrides', () => {
    const ctx = { discipline: 'WAG' as const, category: 'SENIOR' as const };
    const emptyBase = calculateDScore(makeRoutine(), [], ctx);
    expect(emptyBase.total).toBeNull();

    const withDv = calculateDScore(makeRoutine({ dScoreOverrides: { dv: 2.0, cv: 0.3 } }), [], ctx);
    expect(withDv.total).toBe(2.3);

    const withGroups = calculateDScore(
      makeRoutine({ dScoreOverrides: { elementGroups: { 1: 0.5, 4: 0.5 } } }),
      [],
      ctx,
    );
    expect(withGroups.components?.elementGroupTotal).toBe(1.0);
    expect(withGroups.total).toBe(1.0);
  });

  it('resolves tile coherence for manual D-Score and manual EG', () => {
    const ctx = { discipline: 'WAG' as const, category: 'SENIOR' as const };
    const baseRoutine = makeRoutine({ dScoreOverrides: { dv: 2.0, elementGroups: { 1: 0.5, 2: 0.5 } } });
    const baseResult = calculateDScore(baseRoutine, [], ctx);

    // Coherent manual D-Score matches calculated 3.0
    expect(
      resolveScoreTileCoherence({ ...baseRoutine, useManualDScore: true, manualDScore: 3.0 }, baseResult),
    ).toEqual({ totalIncoherent: false, egIncoherent: false });

    // Incoherent manual D-Score differs from calculated 3.0
    expect(
      resolveScoreTileCoherence({ ...baseRoutine, useManualDScore: true, manualDScore: 4.5 }, baseResult),
    ).toEqual({ totalIncoherent: true, egIncoherent: false });

    // Incoherent manual EG differs from sum of element groups (1.0)
    const egMismatchRoutine = makeRoutine({
      dScoreOverrides: { dv: 2.0, eg: 1.5, elementGroups: { 1: 0.5, 2: 0.5 } },
    });
    const egMismatchResult = calculateDScore(egMismatchRoutine, [], ctx);
    expect(resolveScoreTileCoherence(egMismatchRoutine, egMismatchResult)).toEqual({
      totalIncoherent: false,
      egIncoherent: true,
    });

    // Coherent manual EG matches sum of element groups (1.0)
    const egMatchRoutine = makeRoutine({
      dScoreOverrides: { dv: 2.0, eg: 1.0, elementGroups: { 1: 0.5, 2: 0.5 } },
    });
    const egMatchResult = calculateDScore(egMatchRoutine, [], ctx);
    expect(resolveScoreTileCoherence(egMatchRoutine, egMatchResult)).toEqual({
      totalIncoherent: false,
      egIncoherent: false,
    });
  });

  it('recomputes Silver pair vault average D-Score with vault1 and vault2 overrides', () => {
    const skills: Skill[] = [
      {
        id: 'sv1',
        source: 'FGI_SILVER_2026',
        discipline: 'WAG',
        apparatus: 'VT',
        nameEn: 'Vault 1',
        difficultyValue: 2.0,
        hasLanding: true,
        shorthandSvgPath: null,
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        silverMeta: {
          baseLevel: 'LC',
          apparatus: 'VT',
          row: 1,
          column: 'A',
          alternatives: ['Salto 1'],
          expandedIt: 'Salto 1',
          role: 'VAULT',
        },
      },
      {
        id: 'sv2',
        source: 'FGI_SILVER_2026',
        discipline: 'WAG',
        apparatus: 'VT',
        nameEn: 'Vault 2',
        difficultyValue: 2.4,
        hasLanding: true,
        shorthandSvgPath: null,
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        silverMeta: {
          baseLevel: 'LC',
          apparatus: 'VT',
          row: 2,
          column: 'A',
          alternatives: ['Salto 2'],
          expandedIt: 'Salto 2',
          role: 'VAULT',
        },
      },
    ];
    const routine = makeRoutine({
      track: 'SILVER',
      silverLevel: 'LC_BASE',
      apparatus: 'VT',
      isVault: true,
      slots: [
        { slotId: 's1', skillId: 'sv1', order: 0 },
        { slotId: 's2', skillId: 'sv2', order: 1 },
      ],
    });
    const ctx = { discipline: 'WAG' as const, category: 'SENIOR' as const };
    const overridden = calculateDScore({ ...routine, dScoreOverrides: { vault1: 3.0, vault2: 2.6 } }, skills, ctx);
    expect(overridden.silverComposition?.vault1D).toBe(3.0);
    expect(overridden.silverComposition?.vault2D).toBe(2.6);
    expect(overridden.total).toBe(2.8);

    const partial = calculateDScore({ ...routine, dScoreOverrides: { vault1: 3.0 } }, skills, ctx);
    expect(partial.silverComposition?.vault1D).toBe(3.0);
    expect(partial.silverComposition?.vault2D).toBe(2.4);
    expect(partial.total).toBe(2.7);
  });

  it('applies GAM VE (dv) and Bonus (bonus) overrides while preserving deductions', () => {
    const skills: Skill[] = [
      makeCopSkill({
        id: 'gam_fx1',
        discipline: 'MAG',
        apparatus: 'FX',
        elementGroup: 1,
        difficultyLetter: 'A',
        difficultyValue: 0.1,
      }),
    ];
    const routine = makeRoutine({
      discipline: 'MAG',
      category: 'ALLIEVE',
      track: 'GOLD',
      gamGoldLevel: 'A2',
      apparatus: 'FX',
      isVault: false,
      slots: [{ slotId: 's1', skillId: 'gam_fx1', order: 0 }],
    });
    const ctx = { discipline: 'MAG' as const, category: 'ALLIEVE' as const };
    const base = calculateDScore(routine, skills, ctx);
    expect(base.fgiMeta?.program).toBe('GAM_GOLD_FREE');
    const deductionsSum = Math.round((base.fgiDeductions ?? []).reduce((s, d) => s + d.penalty, 0) * 1000) / 1000;
    expect(deductionsSum).toBeGreaterThan(0);

    const overridden = calculateDScore(
      { ...routine, dScoreOverrides: { dv: 2.0, bonus: 0.5 } },
      skills,
      ctx,
    );
    expect(overridden.fgiDeductions).toEqual(base.fgiDeductions);
    expect(overridden.fgiMeta?.gamVeTotal).toBe(2.0);
    expect(overridden.fgiMeta?.gamBonusTotal).toBe(0.5);
    expect(overridden.components?.difficultyValueTotal).toBe(2.0);
    const expected = Math.max(
      0,
      Math.round(
        (2.0 +
          (overridden.components?.elementGroupTotal ?? 0) +
          (overridden.components?.dismountBonus ?? 0) +
          0.5 -
          deductionsSum) *
          1000,
      ) / 1000,
    );
    expect(overridden.total).toBe(expected);
  });

  it('partitions compatible slots across Silver, Gold Base, GAM Gold, and CoP while keeping CUSTOM skills', () => {
    const skills: Skill[] = [
      makeCopSkill({ id: 'custom1', source: 'CUSTOM', apparatus: 'FX', difficultyLetter: 'A', difficultyValue: 0.1 }),
      makeCopSkill({ id: 'cop_a', apparatus: 'FX', difficultyLetter: 'A', difficultyValue: 0.1 }),
      makeCopSkill({ id: 'cop_e', apparatus: 'FX', difficultyLetter: 'E', difficultyValue: 0.5 }),
      makeCopSkill({ id: 'silver1', source: 'FGI_SILVER_2026', apparatus: 'FX', difficultyLetter: 'A', difficultyValue: 0.1 }),
      makeCopSkill({
        id: 'gbase1',
        source: 'FGI_GOLD_BASE_2026',
        apparatus: 'FX',
        difficultyLetter: 'A',
        difficultyValue: 0.1,
      }),
      makeCopSkill({
        id: 'gam_g1',
        source: 'FGI_GAM_GOLD_2026',
        discipline: 'MAG',
        apparatus: 'FX',
        difficultyLetter: 'A',
        difficultyValue: 0.1,
        gamMeta: { program: 'GOLD_FREE', kind: 'PREP', apparatus: 'FX', expandedIt: 'Elemento test' },
      }),
    ];
    const byId = new Map(skills.map((s) => [s.id, s]));
    const resolve = (id: string) => byId.get(id);
    const slots = skills.map((s) => ({ skillId: s.id }));

    // WAG Silver Grid keeps CUSTOM + FGI_SILVER_2026
    expect(
      partitionCompatibleSlots(slots, resolve, {
        discipline: 'WAG',
        category: 'SENIOR',
        track: 'SILVER',
        apparatus: 'FX',
        silverLevel: 'LC_BASE',
      }),
    ).toEqual({
      compatible: [{ skillId: 'custom1' }, { skillId: 'silver1' }],
      incompatibleCount: 4,
    });

    // WAG Gold Base keeps CUSTOM + FGI_GOLD_BASE_2026
    expect(
      partitionCompatibleSlots(slots, resolve, {
        discipline: 'WAG',
        category: 'ALLIEVE',
        track: 'GOLD',
        apparatus: 'FX',
        goldProgram: 'BASE',
      }),
    ).toEqual({
      compatible: [{ skillId: 'custom1' }, { skillId: 'gbase1' }],
      incompatibleCount: 4,
    });

    // MAG GAM Gold Free (A2) keeps CUSTOM + FGI_GAM_GOLD_2026 + allowed CoP (A, not E)
    expect(
      partitionCompatibleSlots(slots, resolve, {
        discipline: 'MAG',
        category: 'ALLIEVE',
        track: 'GOLD',
        apparatus: 'FX',
        gamGoldLevel: 'A2',
      }),
    ).toEqual({
      compatible: [{ skillId: 'custom1' }, { skillId: 'cop_a' }, { skillId: 'gam_g1' }],
      incompatibleCount: 3,
    });

    // FIG CoP keeps CUSTOM + all COP_2025_2028
    expect(
      partitionCompatibleSlots(slots, resolve, {
        discipline: 'WAG',
        category: 'SENIOR',
        track: 'GOLD',
        apparatus: 'FX',
      }),
    ).toEqual({
      compatible: [{ skillId: 'custom1' }, { skillId: 'cop_a' }, { skillId: 'cop_e' }],
      incompatibleCount: 3,
    });
  });
});
