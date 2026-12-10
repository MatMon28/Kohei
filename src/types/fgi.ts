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
