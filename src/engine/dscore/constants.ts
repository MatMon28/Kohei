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
  | 'SILVER_COMPOSITION_CAP'
  | 'ECC_VT_GROUP_1_ONLY'
  | 'ECC_VT_VALUE_EXCEEDED'
  | 'ECC_DV_CAPPED'
  | 'ECC_FX_SINGLE_ACRO_NO_DISMOUNT'
  | 'GOLD_BASE_OUT_OF_ORDER'
  | 'GOLD_BASE_COMPOSITION_CAP'
  | 'GOLD_AVZ_DUPLICATE_ROW'
  | 'GOLD_AVZ_COMPOSITION_CAP'
  | 'GOLD_AVZ_GREY_NOT_ALLOWED'
  | 'GOLD_AVZ_KIPPE_LIMIT'
  | 'GOLD_AVZ_GIRO_PIANTA_LIMIT'
  | 'GOLD_AVZ_NOTA_A_ORDER'
  | 'GOLD_AVZ_FINAL_ROW_ORDER'
  | 'GOLD_AVZ_VT_SAME_ROW'
  | 'GOLD_AVZ_VT_NEEDS_TWO'
  | 'GAM_MAX_DIFFICULTY_EXCEEDED'
  | 'GAM_BONUS_GROUP_DUPLICATE'
  | 'GAM_BONUS_CAP_EXCEEDED'
  | 'GAM_A5_NO_POMMELS_NO_BONUS'
  | 'GAM_VT_NEEDS_TWO_DIFFERENT_GROUPS'
  | 'GAM_MT_SAME_MATRIX'
  | 'GAM_MT_NEEDS_TWO'
  | 'GAM_ECC_VT_VALUE_EXCEEDED'
  | 'PH_CROSS_TRAVEL_CAP'
  | 'PH_RUSSIAN_CAP'
  | 'PH_HANDSTAND_CAP'
  | 'PH_RUSSIAN_TRAVEL_CAP'
  | 'PH_SPINDLE_TRAVEL_CAP'
  | 'PH_FULL_SPINDLE_CAP'
  | 'PH_BEZUGO_SOHN_CAP'
  | 'PH_FLAIR_CAP'
  | 'PH_BUSNARI_CAP'
  | 'SR_FINAL_STRENGTH_CAP'
  | 'PB_SALTO_VARIATION_CAP'
  | 'HB_ADLER_CAP'
  | 'HB_GRIP_VARIATION_CAP'
  | 'HB_FLIGHT_FAMILY_CAP'
  | 'UB_ROOT_SKILL_CAP'
  | 'UB_TKATCHEV_ROW_CAP'
  | 'UB_JAEGER_CAP'
  | 'WAG_WOLF_TURN_CAP'
  | 'FX_MAX_ACRO_LINES'
  | 'COP_SHORT_EXERCISE'
  | 'MAG_FX_MISSING_BALANCE'
  | 'MAG_SR_MISSING_SWING_HSTD'
  | 'JUNIOR_PROHIBITED_ELEMENT'
  | 'VT_IDENTICAL_VAULT_WARNING';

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

export type FgiDeductionCode =
  | 'ECC_SHORT_5_EL'
  | 'ECC_SHORT_3_4_EL'
  | 'ECC_SHORT_3_EL_AVZ'
  | 'ECC_SHORT_1_2_EL'
  | 'ECC_SHORT_0_EL'
  | 'GOLD_BASE_MISSING_MANDATORY'
  | 'GOLD_BASE_OUT_OF_ORDER_PENALTY'
  | 'GOLD_AVZ_MISSING_DISMOUNT'
  | 'GOLD_AVZ_SHORT_6_EL'
  | 'GOLD_AVZ_SHORT_5_EL'
  | 'GOLD_AVZ_SHORT_3_4_EL'
  | 'GOLD_AVZ_SHORT_1_2_EL'
  | 'GAM_SHORT_5_EL'
  | 'GAM_SHORT_4_EL'
  | 'GAM_SHORT_3_EL'
  | 'GAM_SHORT_2_EL'
  | 'GAM_SHORT_1_EL'
  | 'GAM_SHORT_0_EL'
  | 'GAM_A5_NO_POMMELS_PENALTY'
  | 'GAM_A1_MISSING_ROW';

export interface FgiDeduction {
  code: FgiDeductionCode;
  penalty: number;
  count?: number;
}

export interface FgiDScoreMeta {
  program: 'ECCELLENZA' | 'GOLD_BASE' | 'GOLD_AVANZATO' | 'GAM_GOLD_A1' | 'GAM_GOLD_FREE' | 'GAM_SILVER_FREE' | 'GAM_SILVER_ECCELLENZA';
  rawDvTotal?: number;
  dvCap?: number;
  ecTotal?: number;
  ecMax?: number;
  ecRows?: Array<{ row: number; satisfied: boolean }>;
  bonusTotal?: number;
  gamBonusTotal?: number;
  gamBonusCount?: number;
  gamMaxBonuses?: number;
  gamVeTotal?: number;
  gamMaxDifficulty?: DifficultyLetter;
  countedCells: number;
  maxCells: number;
  vault1D?: number | null;
  vault2D?: number | null;
  vtBonusAwarded?: boolean;
  sbLinkBonus?: number;
  l5CrBonus?: number;
  l5CvBonus?: number;
  mandatoryRows?: Array<{ row: number; satisfied: boolean }>;
  missingMandatoryCount?: number;
}
