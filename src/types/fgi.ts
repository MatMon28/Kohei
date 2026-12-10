import type { DifficultyLetter } from './core';

export type GoldProgram = 'BASE' | 'AVANZATO';
export type GoldBaseLevel = 'L3' | 'L4' | 'L5';
export type GoldAvanzatoLevel = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
export type GoldLevelId =
  | 'BASE_L3'
  | 'BASE_L4'
  | 'BASE_L5'
  | 'AVANZATO_L1'
  | 'AVANZATO_L2'
  | 'AVANZATO_L3'
  | 'AVANZATO_L4'
  | 'AVANZATO_L5';

export interface GoldBaseSkillMeta {
  level: GoldBaseLevel;
  apparatus: 'VT' | 'UB' | 'SB' | 'BB' | 'FX';
  row: 1 | 2 | 3 | 4 | 5 | 6;
  column: '0.50' | '1.00' | '1.50' | '4.00' | '5.00';
  isMandatory: boolean;
  isArtisticInterpretation?: boolean;
  alternatives: string[];
  expandedIt: string;
}

export interface GoldCopSlotRequirement {
  label: string;
  minLetter?: DifficultyLetter;
  exactLetter?: DifficultyLetter;
  category?: 'ACRO' | 'DANCE' | 'DISMOUNT' | 'TURN' | 'MOUNT' | 'FLIGHT' | 'ANY';
  singleLegTakeoff?: boolean;
  twoFootTakeoff?: boolean;
  direction?: 'FWD' | 'BWD' | 'SIDE';
  noHands?: boolean;
}

export type GoldAvanzatoTierGroup = 'L1' | 'L2' | 'L3' | 'L1_L2' | 'L3_L5' | 'L4_L5';
export type GoldAvanzatoCol = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';

export interface GoldAvanzatoSkillMeta {
  tierGroup: GoldAvanzatoTierGroup;
  apparatus: 'VT' | 'UB' | 'SB' | 'BB' | 'FX';
  row: number;
  rowLabel: string;
  column: GoldAvanzatoCol;
  isGrey?: boolean;
  hasBonusB?: boolean;
  isNotaA?: boolean;
  isEcRow?: boolean;
  isDismountRow?: boolean;
  isFinalRow?: boolean;
  isKippeSI?: boolean;
  isKippeSS?: boolean;
  isKippeBreve?: boolean;
  isGiroDiPianta?: boolean;
  alternatives: string[];
  expandedIt: string;
  copRequirements?: GoldCopSlotRequirement[];
}

export interface GoldL5Bonus {
  copCrCount: number;
  copCvCount: number;
}

export type GamSkillSource = 'FGI_GAM_GOLD_2026' | 'FGI_GAM_SILVER_2026';

export interface GamSkillMeta {
  program: 'GOLD_A1' | 'GOLD_FREE' | 'SILVER_FREE' | 'SILVER_ECCELLENZA';
  kind: 'COMPULSORY_ROW' | 'PREP' | 'VAULT' | 'MT_JUMP' | 'BONUS';
  apparatus: 'FX' | 'PH' | 'SR' | 'VT' | 'PB' | 'HB' | 'MT';
  elementGroup?: 1 | 2 | 3 | 4;
  compulsoryRow?: number;
  noDismount?: boolean;
  noDismountExceptLA?: boolean;
  phVariant?: 'FUNGHETTO' | 'CSM' | 'CCM';
  mtMatrix?: 1 | 2 | 3 | 4;
  vaultGroup?: 'P' | 'A' | 'B' | 'C' | 'D';
  allowedLevels?: string[];
  bonusGroup?: string;
  bonusHighlightedLevels?: string[];
  countsAsElements?: number;
  expandedIt: string;
}

export interface GamBonusDefinition {
  id: string;
  program: 'GOLD_A1' | 'GOLD_FREE' | 'SILVER_FREE' | 'SILVER_ECCELLENZA';
  apparatus: 'FX' | 'PH' | 'SR' | 'VT' | 'PB' | 'HB' | 'MT';
  group: string;
  labelIt: string;
  valueNote: string;
  allowedLevels: string[];
  phVariant?: 'FUNGHETTO' | 'CSM' | 'CCM';
}
