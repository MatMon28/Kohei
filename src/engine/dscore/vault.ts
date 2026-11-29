import type { Routine, Skill } from '../../types';
import type { DScoreWarningCode } from './constants';
import type { DScoreResult } from './index';

export function calculateVaultDScore(routine: Routine, skills: readonly Skill[]): DScoreResult {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const slot = routine.slots[0];
  const vaultSkill = slot ? byId.get(slot.skillId) : undefined;
  const dValue = vaultSkill?.difficultyValue ?? routine.manualDScore ?? null;

  return {
    status: 'OK',
    total: dValue,
    components: {
      difficultyValueTotal: dValue ?? 0,
      countedCount: dValue !== null ? 1 : 0,
      maxCounted: 1,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: 0,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown: slot
      ? [{
        slotId: slot.slotId,
        skillId: slot.skillId,
        counted: true,
        difficultyValue: dValue,
        connectionValue: 0,
        autoConnectionBonus: 0,
        effectiveConnectionBonus: 0,
      }]
      : [],
    warnings: [],
  };
}

export function validateTwoVaults(v1Group?: number, v2Group?: number): DScoreWarningCode[] {
  if (v1Group !== undefined && v2Group !== undefined && v1Group === v2Group) {
    return ['VT_SAME_GROUP_WARNING'];
  }
  return [];
}
