import type { Category, Discipline, Routine, Skill } from '../../types';

/**
 * D-score engine boundary (STUB in v1).
 *
 * The FIG 2025-2028 rules calculator (counting-element caps, repetition rules, element-group and dismount
 * credit, Junior modifications, auto-calculated connection value) is deferred: see docs/roadmap.md, item 2.
 * The UI already calls this interface, so the real engine only has to replace `calculateDScore`.
 * Strict no-fabrication rule: this stub never guesses a value. It reports the manual D-score and the manual
 * connection overrides the athlete typed in, nothing else.
 */
export interface DScoreContext {
  discipline: Discipline;
  category: Category;
}

export interface DScoreBreakdownLine {
  slotId: string;
  skillId: string;
  counted: boolean;
  difficultyValue: number | null;
  connectionValue: number;
}

export interface DScoreResult {
  status: 'NOT_IMPLEMENTED' | 'OK';
  /** Calculated D-score, or null while the rules engine is not installed. */
  total: number | null;
  /** Sum of the manual connection overrides entered on the routine's slots. */
  manualConnectionTotal: number;
  breakdown: DScoreBreakdownLine[];
  warnings: string[];
}

export const DSCORE_ENGINE_VERSION = 'stub-0';

export function calculateDScore(routine: Routine, skills: Skill[], _context: DScoreContext): DScoreResult {
  const byId = new Map(skills.map((skill) => [skill.id, skill]));
  const breakdown = [...routine.slots].sort((a, b) => a.order - b.order).map((slot): DScoreBreakdownLine => ({
    slotId: slot.slotId,
    skillId: slot.skillId,
    counted: false,
    difficultyValue: byId.get(slot.skillId)?.difficultyValue ?? null,
    connectionValue: slot.manualConnectionOverride?.enabled ? slot.manualConnectionOverride.value : 0,
  }));
  const manualConnectionTotal = Math.round(breakdown.reduce((sum, line) => sum + line.connectionValue, 0) * 1000) / 1000;
  return { status: 'NOT_IMPLEMENTED', total: null, manualConnectionTotal, breakdown, warnings: [] };
}

/** The D-score shown in the UI: the manual value in v1, the engine's value once it exists. */
export function effectiveDScore(routine: Routine, skills: Skill[], context: DScoreContext): number | undefined {
  const result = calculateDScore(routine, skills, context);
  return result.status === 'OK' && result.total !== null ? result.total : routine.manualDScore;
}
