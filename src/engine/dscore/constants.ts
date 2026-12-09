import type { DifficultyLetter } from '../../types';

export const LETTER_VALUE: Record<DifficultyLetter, number> = {
  A: 0.1,
  B: 0.2,
  C: 0.3,
  D: 0.4,
  E: 0.5,
  F: 0.6,
  G: 0.7,
  H: 0.8,
  I: 0.9,
  J: 1.0,
};

const LETTERS: DifficultyLetter[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

export const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const round2 = (n: number): number => Math.round(n * 100) / 100;

export function valueToLetter(value: number | null | undefined): DifficultyLetter | undefined {
  if (value === null || value === undefined) return undefined;
  const idx = Math.round(value * 10) - 1;
  return LETTERS[idx];
}

export function downgradeDV(value: number, downgradedTo?: DifficultyLetter): number {
  if (downgradedTo) return LETTER_VALUE[downgradedTo];
  return Math.max(0.1, round2(value - 0.1));
}

export type DScoreWarningCode =
  | 'DUPLICATE_ELEMENT'
  | 'MISSING_DISMOUNT'
  | 'MISSING_FX_DISMOUNT'
  | 'SR_STRENGTH_CONSECUTIVE_CAP'
  | 'SPECIAL_REPETITION_CAP'
  | 'WAG_DANCE_ACRO_IMBALANCE'
  | 'CUSTOM_MISSING_DV'
  | 'MISSING_SKILL_REF'
  | 'VT_SAME_GROUP_WARNING'
  | 'SILVER_DUPLICATE_ROW'
  | 'SILVER_VAULT_NEEDS_TWO'
  | 'SILVER_COMPOSITION_CAP';

export type SilverDeductionCode =
  | 'SILVER_MISSING_DISMOUNT'
  | 'SILVER_FOUR_CELLS'
  | 'SILVER_THREE_OR_FEWER_CELLS';

export interface SilverDeduction {
  code: SilverDeductionCode;
  penalty: number;
}

export interface SilverCompositionSummary {
  countedCells: number;
  maxCells: number;
  maxDScore: number;
  artisticCount?: number;
  artisticMax?: number;
  acroCount?: number;
  acroMax?: number;
  nonExitCount?: number;
  nonExitMax?: number;
  hasDismount?: boolean;
  dismountRequired?: boolean;
  vault1D?: number | null;
  vault2D?: number | null;
}
