import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { saveSkill } from '../src/context/actions/routines';
import {
  buildSilverLevelId,
  formatSilverLevelLabel,
  getSilverSkillById,
  getSilverSkillsForApparatus,
  getSilverVaultSpec,
  isSilverLevelAllowedForAge,
  parseSilverLevel,
  SILVER_BASE_LEVELS,
  SILVER_GAF_2026_SKILLS,
  SILVER_GRID_BASE_LEVELS,
  SILVER_LEVEL_IDS,
} from '../src/data/silverCatalog';
import { calculateDScore, computeMeetRoutineDScore, effectiveDScore } from '../src/engine/dscore';
import type { Apparatus, Routine, RoutineSlot, SilverLevelId } from '../src/types';
import { skillLabel } from '../src/utils/attempts';
import { createBackupJson, parseBackupJson } from '../src/utils/backup';

function makeSilverRoutine(
  apparatus: Apparatus,
  skillIds: string[],
  silverLevel: SilverLevelId = 'LC_AVANZATO',
): Routine {
  const slots: RoutineSlot[] = skillIds.map((skillId, order) => ({
    slotId: `slot-${order + 1}`,
    skillId,
    order,
  }));
  return {
    id: `r-silver-${apparatus.toLowerCase()}`,
    name: `Silver ${apparatus}`,
    discipline: 'WAG',
    category: 'ALLIEVE',
    apparatus,
    isVault: apparatus === 'VT',
    track: 'SILVER',
    silverLevel,
    slots,
    notes: '',
    isArchived: false,
    updatedAt: '2026-09-01T10:00:00.000Z',
  };
}

const wagCtx = { discipline: 'WAG' as const, category: 'ALLIEVE' as const };

describe('FGI Silver GAF 2026 level helpers & vault specs', () => {
  it('round-trips all 20 SilverLevelIds through parseSilverLevel and buildSilverLevelId', () => {
    expect(SILVER_LEVEL_IDS).toHaveLength(20);
    for (const id of SILVER_LEVEL_IDS) {
      const parsed = parseSilverLevel(id);
      expect(buildSilverLevelId(parsed.baseLevel, parsed.tier, parsed.apparatusMode)).toBe(id);
      const label = formatSilverLevelLabel(id);
      expect(label).toContain(parsed.baseLevel);
      expect(label).toContain(parsed.tier === 'BASE' ? 'Base' : 'Avanzato');
      if (parsed.apparatusMode === 3) {
        expect(label).toContain(`${parsed.baseLevel}3`);
      }
    }
    expect(formatSilverLevelLabel('LC3_AVANZATO')).toBe('LC3 Avanzato');
    expect(formatSilverLevelLabel('LA_BASE')).toBe('LA Base');
  });

  it('enforces Note 7 age restrictions for A1 and A2', () => {
    // A1: only LA, LB allowed
    expect(isSilverLevelAllowedForAge('LA', 'A1')).toBe(true);
    expect(isSilverLevelAllowedForAge('LB', 'A1')).toBe(true);
    expect(isSilverLevelAllowedForAge('LC', 'A1')).toBe(false);
    expect(isSilverLevelAllowedForAge('LD', 'A1')).toBe(false);
    expect(isSilverLevelAllowedForAge('LE', 'A1')).toBe(false);

    // A2: LA, LB, LC allowed; LD and LE disallowed
    expect(isSilverLevelAllowedForAge('LA', 'A2')).toBe(true);
    expect(isSilverLevelAllowedForAge('LB', 'A2')).toBe(true);
    expect(isSilverLevelAllowedForAge('LC', 'A2')).toBe(true);
    expect(isSilverLevelAllowedForAge('LD', 'A2')).toBe(false);
    expect(isSilverLevelAllowedForAge('LE', 'A2')).toBe(false);

    // A3_A5: LA–LD allowed; LE disallowed (Junior/Senior only)
    for (const lvl of SILVER_GRID_BASE_LEVELS) {
      expect(isSilverLevelAllowedForAge(lvl, 'A3_A5')).toBe(true);
    }
    expect(isSilverLevelAllowedForAge('LE', 'A3_A5')).toBe(false);

    // JUNIOR, SENIOR: all levels allowed
    for (const age of ['JUNIOR', 'SENIOR'] as const) {
      for (const lvl of SILVER_BASE_LEVELS) {
        expect(isSilverLevelAllowedForAge(lvl, age)).toBe(true);
      }
    }
  });

  it('returns official mat heights, supplementary mat, and run-up limits for Vault', () => {
    expect(getSilverVaultSpec('LA')).toEqual({
      matHeightCm: 60, supplementaryMatCm: null, supplementaryMatDescIt: null, maxRunUpMeters: 20,
    });
    expect(getSilverVaultSpec('LB', 'SENIOR')).toEqual({
      matHeightCm: 60, supplementaryMatCm: null, supplementaryMatDescIt: null, maxRunUpMeters: 20,
    });
    expect(getSilverVaultSpec('LC', 'A2')).toEqual({
      matHeightCm: 80, supplementaryMatCm: null, supplementaryMatDescIt: null, maxRunUpMeters: 25,
    });
    expect(getSilverVaultSpec('LD', 'A3_A5')).toEqual({
      matHeightCm: 80, supplementaryMatCm: null, supplementaryMatDescIt: null, maxRunUpMeters: 25,
    });

    const ldJunior = getSilverVaultSpec('LD', 'JUNIOR');
    expect(ldJunior.matHeightCm).toBe(80);
    expect(ldJunior.supplementaryMatCm).toBe(40);
    expect(ldJunior.maxRunUpMeters).toBe(25);
    expect(ldJunior.supplementaryMatDescIt).toContain('40 cm');

    const ldSenior = getSilverVaultSpec('LD', 'SENIOR');
    expect(ldSenior.supplementaryMatCm).toBe(40);
  });
});

describe('FGI Silver GAF 2026 element catalog completeness', () => {
  it('contains all 184 official cells across LA–LD × VT/UB/BB/FX with valid metadata and values', () => {
    expect(SILVER_GAF_2026_SKILLS).toHaveLength(184);

    const ids = new Set<string>();
    for (const baseLevel of SILVER_GRID_BASE_LEVELS) {
      expect(getSilverSkillsForApparatus('VT', { baseLevel })).toHaveLength(4);
      expect(getSilverSkillsForApparatus('VT', { baseLevel, tier: 'BASE' })).toHaveLength(2);
      for (const ap of ['UB', 'BB', 'FX'] as const) {
        expect(getSilverSkillsForApparatus(ap, { baseLevel })).toHaveLength(14);
        expect(getSilverSkillsForApparatus(ap, { baseLevel, tier: 'BASE' })).toHaveLength(8);
      }
    }

    for (const skill of SILVER_GAF_2026_SKILLS) {
      expect(ids.has(skill.id)).toBe(false);
      ids.add(skill.id);
      expect(skill.source).toBe('FGI_SILVER_2026');
      expect(skill.discipline).toBe('WAG');
      expect(skill.nameEn).toBe(skill.nameIt);
      expect(skill.nameEn.trim().length).toBeGreaterThan(0);

      const meta = skill.silverMeta;
      expect(meta).toBeDefined();
      if (!meta) continue;

      expect(skill.id).toBe(`silver:2026:${meta.baseLevel}:${meta.apparatus}:R${meta.row}:${meta.column}`);
      expect(getSilverSkillById(skill.id)).toBe(skill);
      expect(meta.expandedIt.trim().length).toBeGreaterThan(0);
      expect(meta.alternatives.length).toBeGreaterThanOrEqual(1);

      if (meta.apparatus === 'VT') {
        expect(skill.difficultyValue).toBe(meta.column === 'A' ? 6.0 : 9.0);
        expect(meta.role).toBe('VAULT');
        expect(skill.hasLanding).toBe(true);
      } else {
        expect(skill.difficultyValue).toBe(meta.column === 'A' ? 1.0 : 1.5);
        if (meta.row === 7 || meta.row === 8) {
          expect(meta.column).toBe('A');
        }
        const expectedDismount = (meta.apparatus === 'UB' || meta.apparatus === 'BB') && meta.row === 6;
        expect(Boolean(skill.isDismount)).toBe(expectedDismount);
      }
    }
  });

  it('splits grouped "o" alternatives accurately', () => {
    const threeAlt = getSilverSkillById('silver:2026:LC:FX:R3:A');
    expect(threeAlt?.silverMeta?.alternatives).toHaveLength(3);

    const twoAlt = getSilverSkillById('silver:2026:LD:BB:R6:B');
    expect(twoAlt?.silverMeta?.alternatives).toHaveLength(2);

    const single = getSilverSkillById('silver:2026:LA:FX:R6:A');
    expect(single?.silverMeta?.alternatives).toEqual(['Ruota']);
  });
});

describe('FGI Silver GAF 2026 pure D-score & deduction engine', () => {
  it('scores Base (max 6.00) and Avanzato (max 9.00) routines on UB, BB, FX', () => {
    const ubBase = makeSilverRoutine('UB', [
      'silver:2026:LA:UB:R1:A',
      'silver:2026:LA:UB:R2:A',
      'silver:2026:LA:UB:R3:A',
      'silver:2026:LA:UB:R4:A',
      'silver:2026:LA:UB:R5:A',
      'silver:2026:LA:UB:R6:A',
    ], 'LA_BASE');
    const ubBaseRes = calculateDScore(ubBase, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(ubBaseRes.total).toBe(6.0);
    expect(ubBaseRes.silverComposition?.maxDScore).toBe(6.0);
    expect(ubBaseRes.silverComposition?.countedCells).toBe(6);
    expect(ubBaseRes.silverDeductions).toEqual([]);

    const fxAvanzato = makeSilverRoutine('FX', [
      'silver:2026:LC:FX:R1:B',
      'silver:2026:LC:FX:R2:B',
      'silver:2026:LC:FX:R3:B',
      'silver:2026:LC:FX:R4:B',
      'silver:2026:LC:FX:R5:B',
      'silver:2026:LC:FX:R6:B',
    ], 'LC_AVANZATO');
    const fxRes = calculateDScore(fxAvanzato, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(fxRes.total).toBe(9.0);
    expect(fxRes.silverComposition?.maxDScore).toBe(9.0);
    expect(fxRes.silverComposition?.artisticCount).toBe(3);
    expect(fxRes.silverComposition?.acroCount).toBe(3);
    expect(fxRes.silverDeductions).toEqual([]);
  });

  it('deduplicates same-row cells by keeping the highest value', () => {
    const routine = makeSilverRoutine('BB', [
      'silver:2026:LC:BB:R1:A', // 1.00 (duplicate row 1 -> excluded)
      'silver:2026:LC:BB:R1:B', // 1.50 (kept)
      'silver:2026:LC:BB:R2:B', // 1.50
      'silver:2026:LC:BB:R3:B', // 1.50
      'silver:2026:LC:BB:R4:B', // 1.50
      'silver:2026:LC:BB:R5:B', // 1.50
      'silver:2026:LC:BB:R6:B', // 1.50
    ], 'LC_AVANZATO');
    const res = calculateDScore(routine, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(res.total).toBe(9.0);
    expect(res.warnings).toContain('SILVER_DUPLICATE_ROW');
    expect(res.breakdown[0]?.counted).toBe(false);
    expect(res.breakdown[0]?.excludedReason).toBe('SILVER_DUPLICATE_ROW');
    expect(res.breakdown[1]?.counted).toBe(true);
  });

  it('enforces BB 3 Artistic + 2 Acro + 1 Uscita composition caps (picking highest values)', () => {
    const routine = makeSilverRoutine('BB', [
      'silver:2026:LC:BB:R1:B', // Artistic 1.5
      'silver:2026:LC:BB:R2:B', // Artistic 1.5
      'silver:2026:LC:BB:R3:B', // Artistic 1.5
      'silver:2026:LC:BB:R8:A', // 4th Artistic 1.0 -> excluded
      'silver:2026:LC:BB:R4:B', // Acro 1.5
      'silver:2026:LC:BB:R5:B', // Acro 1.5
      'silver:2026:LC:BB:R7:A', // 3rd Acro 1.0 -> excluded
      'silver:2026:LC:BB:R6:B', // Dismount 1.5
    ], 'LC_AVANZATO');
    const res = calculateDScore(routine, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(res.total).toBe(9.0);
    expect(res.silverComposition?.artisticCount).toBe(3);
    expect(res.silverComposition?.acroCount).toBe(2);
    expect(res.silverComposition?.hasDismount).toBe(true);
    expect(res.warnings).toContain('SILVER_COMPOSITION_CAP');
    expect(res.breakdown.find((b) => b.skillId === 'silver:2026:LC:BB:R8:A')?.counted).toBe(false);
    expect(res.breakdown.find((b) => b.skillId === 'silver:2026:LC:BB:R7:A')?.counted).toBe(false);
  });

  it('enforces FX 3 Artistic + 3 Acro composition caps (picking highest values)', () => {
    const routine = makeSilverRoutine('FX', [
      'silver:2026:LD:FX:R1:B', // Artistic 1.5
      'silver:2026:LD:FX:R2:B', // Artistic 1.5
      'silver:2026:LD:FX:R3:B', // Artistic 1.5
      'silver:2026:LD:FX:R8:A', // 4th Artistic 1.0 -> excluded
      'silver:2026:LD:FX:R4:B', // Acro 1.5
      'silver:2026:LD:FX:R5:B', // Acro 1.5
      'silver:2026:LD:FX:R6:B', // Acro 1.5
      'silver:2026:LD:FX:R7:A', // 4th Acro 1.0 -> excluded
    ], 'LD_AVANZATO');
    const res = calculateDScore(routine, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(res.total).toBe(9.0);
    expect(res.silverComposition?.artisticCount).toBe(3);
    expect(res.silverComposition?.acroCount).toBe(3);
    expect(res.silverDeductions).toEqual([]);
  });

  it('enforces UB 5 non-exit + 1 Uscita composition cap', () => {
    const routine = makeSilverRoutine('UB', [
      'silver:2026:LD:UB:R1:B', // 1.5
      'silver:2026:LD:UB:R2:B', // 1.5
      'silver:2026:LD:UB:R3:B', // 1.5
      'silver:2026:LD:UB:R4:B', // 1.5
      'silver:2026:LD:UB:R5:B', // 1.5
      'silver:2026:LD:UB:R7:A', // 6th non-exit 1.0 -> excluded
      'silver:2026:LD:UB:R6:A', // Dismount 1.0
    ], 'LD_AVANZATO');
    const res = calculateDScore(routine, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(res.total).toBe(8.5);
    expect(res.silverComposition?.nonExitCount).toBe(5);
    expect(res.silverComposition?.hasDismount).toBe(true);
    expect(res.breakdown.find((b) => b.skillId === 'silver:2026:LD:UB:R7:A')?.counted).toBe(false);
    expect(res.silverDeductions).toEqual([]);
  });

  it('reports exact Silver deductions without subtracting them from raw D-score', () => {
    // 5 cells with dismount -> 0 deductions
    const ub5WithExit = makeSilverRoutine('UB', [
      'silver:2026:LB:UB:R1:A',
      'silver:2026:LB:UB:R2:A',
      'silver:2026:LB:UB:R3:A',
      'silver:2026:LB:UB:R4:A',
      'silver:2026:LB:UB:R6:A',
    ], 'LB_BASE');
    const res5 = calculateDScore(ub5WithExit, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(res5.total).toBe(5.0);
    expect(res5.silverDeductions).toEqual([]);

    // 5 cells on UB without Row 6 -> -0.50 missing dismount only
    const ub5NoExit = makeSilverRoutine('UB', [
      'silver:2026:LB:UB:R1:A',
      'silver:2026:LB:UB:R2:A',
      'silver:2026:LB:UB:R3:A',
      'silver:2026:LB:UB:R4:A',
      'silver:2026:LB:UB:R5:A',
    ], 'LB_BASE');
    const res5NoExit = calculateDScore(ub5NoExit, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(res5NoExit.total).toBe(5.0);
    expect(res5NoExit.silverDeductions).toEqual([{ code: 'SILVER_MISSING_DISMOUNT', penalty: 0.5 }]);

    // 4 cells on BB without Row 6 -> -0.50 missing dismount AND -2.00 for 4 cells
    const bb4NoExit = makeSilverRoutine('BB', [
      'silver:2026:LB:BB:R1:A',
      'silver:2026:LB:BB:R2:A',
      'silver:2026:LB:BB:R4:A',
      'silver:2026:LB:BB:R5:A',
    ], 'LB_BASE');
    const res4 = calculateDScore(bb4NoExit, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(res4.total).toBe(4.0);
    expect(res4.silverDeductions).toEqual([
      { code: 'SILVER_MISSING_DISMOUNT', penalty: 0.5 },
      { code: 'SILVER_FOUR_CELLS', penalty: 2.0 },
    ]);

    // 3 cells on FX -> -3.00 only (no dismount requirement on FX)
    const fx3 = makeSilverRoutine('FX', [
      'silver:2026:LB:FX:R1:A',
      'silver:2026:LB:FX:R4:A',
      'silver:2026:LB:FX:R5:A',
    ], 'LB_BASE');
    const res3 = calculateDScore(fx3, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(res3.total).toBe(3.0);
    expect(res3.silverDeductions).toEqual([{ code: 'SILVER_THREE_OR_FEWER_CELLS', penalty: 3.0 }]);
  });

  it('recomputes Silver D-score and deductions dynamically with MeetModal overrides', () => {
    const routine = makeSilverRoutine('BB', [
      'silver:2026:LC:BB:R1:B', // slot-1 (1.5)
      'silver:2026:LC:BB:R2:B', // slot-2 (1.5)
      'silver:2026:LC:BB:R4:B', // slot-3 (1.5)
      'silver:2026:LC:BB:R5:A', // slot-4 (1.0)
      'silver:2026:LC:BB:R6:B', // slot-5 (1.5, dismount)
    ], 'LC_AVANZATO');

    expect(effectiveDScore(routine, SILVER_GAF_2026_SKILLS, wagCtx)).toBe(7.0);

    // Dismount NOT_EXECUTED -> counted drops from 5 to 4 and Row 6 missing
    const overrides = [{ slotId: 'slot-5', skillId: 'silver:2026:LC:BB:R6:B', status: 'NOT_EXECUTED' as const }];
    const overridden = calculateDScore(routine, SILVER_GAF_2026_SKILLS, { ...wagCtx, overrides });
    expect(overridden.total).toBe(5.5);
    expect(overridden.silverDeductions).toEqual([
      { code: 'SILVER_MISSING_DISMOUNT', penalty: 0.5 },
      { code: 'SILVER_FOUR_CELLS', penalty: 2.0 },
    ]);
    expect(computeMeetRoutineDScore(routine, SILVER_GAF_2026_SKILLS, overrides, 0)).toBe(5.5);

    // One more NOT_RECOGNIZED -> drops to 3 cells (-3.00)
    const twoOverrides = [
      ...overrides,
      { slotId: 'slot-4', skillId: 'silver:2026:LC:BB:R5:A', status: 'NOT_RECOGNIZED' as const },
    ];
    const overridden3 = calculateDScore(routine, SILVER_GAF_2026_SKILLS, { ...wagCtx, overrides: twoOverrides });
    expect(overridden3.total).toBe(4.5);
    expect(overridden3.silverDeductions).toEqual([
      { code: 'SILVER_MISSING_DISMOUNT', penalty: 0.5 },
      { code: 'SILVER_THREE_OR_FEWER_CELLS', penalty: 3.0 },
    ]);
  });

  it('computes 2-vault average on Silver VT (Base 6.00, Mixed 7.50, Avanzato 9.00, and single-vault warning)', () => {
    const vtBase = makeSilverRoutine('VT', [
      'silver:2026:LA:VT:R1:A', // 6.0
      'silver:2026:LA:VT:R2:A', // 6.0
    ], 'LA_BASE');
    const baseRes = calculateDScore(vtBase, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(baseRes.total).toBe(6.0);
    expect(baseRes.silverComposition).toEqual({
      countedCells: 2, maxCells: 2, maxDScore: 6.0, vault1D: 6.0, vault2D: 6.0,
    });
    expect(baseRes.warnings).toEqual([]);

    const vtMixed = makeSilverRoutine('VT', [
      'silver:2026:LC:VT:R1:A', // 6.0
      'silver:2026:LC:VT:R2:B', // 9.0
    ], 'LC_AVANZATO');
    const mixedRes = calculateDScore(vtMixed, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(mixedRes.total).toBe(7.5);
    expect(mixedRes.silverComposition).toEqual({
      countedCells: 2, maxCells: 2, maxDScore: 9.0, vault1D: 6.0, vault2D: 9.0,
    });

    const vtOne = makeSilverRoutine('VT', ['silver:2026:LD:VT:R1:B'], 'LD_AVANZATO');
    const oneRes = calculateDScore(vtOne, SILVER_GAF_2026_SKILLS, wagCtx);
    expect(oneRes.total).toBe(9.0);
    expect(oneRes.warnings).toContain('SILVER_VAULT_NEEDS_TWO');
    expect(oneRes.silverComposition?.vault1D).toBe(9.0);
    expect(oneRes.silverComposition?.vault2D).toBeNull();
  });
});

describe('FGI Silver storage, backup & helper integration', () => {
  it('preserves ALLIEVE category and Silver profile fields across backup export/import', () => {
    const base = emptyState();
    const state = {
      ...base,
      profile: {
        id: 'ath-silver',
        role: 'GYMNAST' as const,
        name: 'Sofia',
        discipline: 'WAG' as const,
        category: 'ALLIEVE' as const,
        language: 'it' as const,
        track: 'SILVER' as const,
        silverLevel: 'LC3_AVANZATO' as const,
        silverAgeGroup: 'A2' as const,
        onboardingCompleted: true,
      },
    };
    const parsed = parseBackupJson(createBackupJson(state));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.profile?.category).toBe('ALLIEVE');
    expect(parsed.state.profile?.track).toBe('SILVER');
    expect(parsed.state.profile?.silverLevel).toBe('LC3_AVANZATO');
    expect(parsed.state.profile?.silverAgeGroup).toBe('A2');
  });

  it('keeps FGI_SILVER_2026 skills read-only in saveSkill and resolves them in skillLabel', () => {
    const skill = getSilverSkillById('silver:2026:LC:BB:R4:B');
    expect(skill).toBeDefined();
    if (!skill) return;

    const state = saveSkill(
      emptyState(),
      skill,
      { status: 'LEARNING', environmentTags: [], notes: '' },
      'ls-silver-1',
    );
    expect(state.skills).toHaveLength(0);
    expect(state.learningSkills).toHaveLength(1);
    expect(skillLabel(state, skill.id, 'it')).toBe(skill.nameIt);
    expect(skillLabel(state, skill.id, 'en')).toBe(skill.nameEn);
  });
});
