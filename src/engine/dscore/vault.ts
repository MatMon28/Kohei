import type { Category, Discipline, Routine, Skill } from '../../types';
import { round3, type DScoreWarningCode } from './constants';
import { getSkillMap, type DScoreContext, type DScoreResult } from './index';

export function calculateVaultDScore(
  routine: Routine,
  skills: readonly Skill[],
  context?: DScoreContext,
): DScoreResult {
  const byId = getSkillMap(skills);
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

  const warnings: DScoreWarningCode[] = [];
  if (context?.category === 'JUNIOR' && vaultSkill?.copMeta?.juniorProhibited) {
    warnings.push('JUNIOR_PROHIBITED_ELEMENT');
  }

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
    warnings,
  };
}

export function validateTwoVaults(
  v1Group?: number,
  v2Group?: number,
  discipline?: Discipline,
  category?: Category,
  v1Code?: string,
  v2Code?: string,
): DScoreWarningCode[] {
  if (v1Code !== undefined && v2Code !== undefined && v1Code === v2Code) {
    return ['VT_IDENTICAL_VAULT_WARNING'];
  }
  if (discipline === 'WAG' && category === 'JUNIOR') {
    return [];
  }
  if (v1Group !== undefined && v2Group !== undefined && v1Group === v2Group) {
    return ['VT_SAME_GROUP_WARNING'];
  }
  return [];
}
