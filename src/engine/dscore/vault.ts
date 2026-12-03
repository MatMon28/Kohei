import type { Category, Discipline, Routine, Skill } from '../../types';
import { round3, type DScoreWarningCode } from './constants';
import type { DScoreContext, DScoreResult } from './index';

export function calculateVaultDScore(
  routine: Routine,
  skills: readonly Skill[],
  context?: DScoreContext,
): DScoreResult {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const slot = routine.slots[0];
  const vaultSkill = slot ? byId.get(slot.skillId) : undefined;
  const dValue = vaultSkill?.difficultyValue ?? routine.manualDScore ?? null;
  const dismountBonus =
    context?.discipline === 'MAG' &&
    context.stuckLanding &&
    !context.hasFall &&
    dValue !== null &&
    vaultSkill?.copMeta?.isSalto
      ? 0.1
      : 0;
  const total = dValue !== null ? round3(dValue + dismountBonus) : null;

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: dValue ?? 0,
      countedCount: dValue !== null ? 1 : 0,
      maxCounted: 1,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus,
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

export function validateTwoVaults(
  v1Group?: number,
  v2Group?: number,
  discipline?: Discipline,
  category?: Category,
): DScoreWarningCode[] {
  if (discipline === 'WAG' && category === 'JUNIOR') {
    return [];
  }
  if (v1Group !== undefined && v2Group !== undefined && v1Group === v2Group) {
    return ['VT_SAME_GROUP_WARNING'];
  }
  return [];
}
