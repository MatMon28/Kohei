import type {
  GamSkillMeta,
  GamSkillSource,
  GoldAvanzatoSkillMeta,
  GoldBaseSkillMeta,
  GoldL5Bonus,
  GoldLevelId,
  GoldProgram,
} from './fgi';
import type { ProfileRole } from './coach';
import type {
  Apparatus,
  Category,
  CompetitionTrack,
  DifficultyLetter,
  Discipline,
  ElementIconId,
  EnvironmentTag,
  GamGoldLevel,
  GamSilverAgeGroup,
  GamSilverLevel,
  Landing,
  Language,
  LearningStatus,
  NailedRule,
  Rating,
  RegionalProgram,
  RoutineType,
  SilverAgeGroup,
  SilverBaseLevel,
  SilverLevelId,
} from './core';

export interface GymnastProfile {
  id: string;
  role?: ProfileRole;
  name: string;
  discipline: Discipline;
  regionalProgram?: RegionalProgram;
  category: Category;
  language: Language;
  defaultNailedRule?: NailedRule;
  track?: CompetitionTrack;
  silverLevel?: SilverLevelId;
  silverAgeGroup?: SilverAgeGroup;
  goldProgram?: GoldProgram;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  onboardingCompleted: boolean;
}

export type AppProfile = GymnastProfile;

export interface CopMeta {
  category?: 'ACRO' | 'DANCE' | 'NON_ACRO' | 'STRENGTH' | 'SWING' | 'FLIGHT' | 'DISMOUNT';
  direction?: 'FWD' | 'BWD' | 'SIDE' | 'NONE';
  isFlight?: boolean;
  flightDirection?: 'HB_TO_LB' | 'LB_TO_HB' | 'SAME_BAR';
  isSalto?: boolean;
  hasFullTwistOrMore?: boolean;
  hasDoubleTwistOrMore?: boolean;
  isMultipleSalto?: boolean;
  isSplit180?: boolean;
  isTurn360?: boolean;
  isGripOrCloseCircle360?: boolean;
  isGripChange?: boolean;
  isNonFlightTurn360?: boolean;
  isStrengthHold?: boolean;
  vaultGroup?: 1 | 2 | 3 | 4 | 5;
  repetitionGroups?: string[];
  ubRootSkill?: string;
  srFinalPosition?: string;
  isSrSwingToHandstand?: boolean;
  isFxBalanceScale?: boolean;
  hasOddHalfTwist?: boolean;
  juniorProhibited?: boolean;
  isOneLegTurn?: boolean;
  isHoldOrHandstand?: boolean;
  isIndirectPrep?: boolean;
  isAerial?: boolean;
}

export interface SilverSkillMeta {
  baseLevel: SilverBaseLevel;
  apparatus: 'VT' | 'UB' | 'BB' | 'FX';
  row: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  column: 'A' | 'B';
  /** Grouped "o" alternatives from the official FGI cell (1 item for single cells, 2-3 for "o" cells). */
  alternatives: string[];
  /** Expanded Italian description (abbreviations expanded; never translated to English). */
  expandedIt: string;
  /** Cell category for Silver composition rules. */
  role: 'ARTISTIC' | 'ACRO' | 'DISMOUNT' | 'ELEMENT' | 'VAULT';
}

export interface Skill {
  id: string;
  source: 'CUSTOM' | 'COP_2025_2028' | 'FGI_SILVER_2026' | 'FGI_GOLD_BASE_2026' | 'FGI_GOLD_AVANZATO_2026' | GamSkillSource;
  discipline: Discipline;
  apparatus: Apparatus;
  codeNumber?: string;
  elementGroup?: 1 | 2 | 3 | 4 | 5 | 6;
  nameEn: string;
  nameIt?: string;
  eponym?: string;
  difficultyLetter?: DifficultyLetter;
  difficultyValue?: number;
  isDismount?: boolean;
  /** User-editable only when `source === 'CUSTOM'`. */
  hasLanding: boolean;
  shorthandSvgPath: string | null;
  skillImagePath?: string | null;
  skillImageMultiColor?: boolean;
  customIconId?: ElementIconId;
  copMeta?: CopMeta;
  silverMeta?: SilverSkillMeta;
  goldBaseMeta?: GoldBaseSkillMeta;
  goldAvanzatoMeta?: GoldAvanzatoSkillMeta;
  gamMeta?: GamSkillMeta;
  tags: string[];
  createdAt: string;
}

export interface CopCatalogSkill {
  id: string;
  source: 'COP_2025_2028';
  discipline: Discipline;
  apparatus: Apparatus;
  codeNumber: string;
  elementGroup: 1 | 2 | 3 | 4 | 5 | 6;
  nameEn: string;
  nameIt: string;
  eponym?: string;
  difficultyLetter?: DifficultyLetter;
  difficultyValue: number;
  isDismount: boolean;
  hasLanding: boolean;
  shorthandSvgPath: string | null;
  skillImagePath?: string | null;
  skillImageMultiColor?: boolean;
  copMeta?: CopMeta;
}

export interface LearningSkill {
  id: string;
  skillId: string;
  customName?: string;
  selectedAlternativeIndex?: number;
  status: LearningStatus;
  environmentTags: EnvironmentTag[];
  notes: string;
}

export interface RoutineSlot {
  slotId: string;
  skillId: string;
  order: number;
  selectedAlternativeIndex?: number;
  boundCopSkillIds?: string[];
  colJFaultOrFall?: boolean;
  connectedToNext?: boolean;
  autoConnectionBonus?: number;
  manualConnectionOverride?: { enabled: boolean; value: number };
}

export interface RoutineDScoreOverrides {
  dv?: number;
  eg?: number;
  cv?: number;
  bonus?: number;
  elementGroups?: Partial<Record<1 | 2 | 3 | 4, number>>;
  vault1?: number;
  vault2?: number;
}

/** Includes saved vaults (`isVault`, apparatus `VT`). */
export interface Routine {
  id: string;
  name: string;
  discipline: Discipline;
  regionalProgram?: RegionalProgram;
  category: Category;
  apparatus: Apparatus;
  isVault: boolean;
  track?: CompetitionTrack;
  silverLevel?: SilverLevelId;
  silverAgeGroup?: SilverAgeGroup;
  goldProgram?: GoldProgram;
  goldLevel?: GoldLevelId;
  goldL5Bonus?: GoldL5Bonus;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  gamBonusIds?: string[];
  gamA1BonusEnabled?: boolean;
  gamPhNoPommels?: boolean;
  gamNationalExtraBonus?: boolean;
  vaultGroup?: 1 | 2 | 3 | 4 | 5;
  vaultGroupName?: string;
  manualDScore?: number;
  useManualDScore?: boolean;
  dScoreOverrides?: RoutineDScoreOverrides;
  slots: RoutineSlot[];
  notes: string;
  isArchived: boolean;
  updatedAt: string;
}

export interface RoutineAttempt {
  id: string;
  date: string;
  loggedAt: string;
  apparatus: Apparatus;
  routineId?: string;
  routineType: RoutineType;
  nailed: boolean;
  landing?: Landing;
  execution?: Rating;
  environmentTag?: EnvironmentTag;
  notes?: string;
}

export interface VaultAttempt {
  id: string;
  date: string;
  loggedAt: string;
  vaultRoutineId?: string;
  vaultName?: string;
  vaultGroup?: number;
  dValue?: number;
  nailed: boolean;
  landing?: Landing;
  execution?: Rating;
  environmentTag?: EnvironmentTag;
  notes?: string;
}

export interface SkillAttempt {
  id: string;
  date: string;
  loggedAt: string;
  apparatus: Apparatus;
  skillId: string;
  nailed: boolean;
  /** Preparation phase active when this attempt was logged (or backfilled on phase change). */
  learningStatus?: LearningStatus;
  /** Only when `skill.hasLanding`. */
  landing?: Landing;
  /** Only when `skill.hasLanding`. */
  execution?: Rating;
  environmentTag?: EnvironmentTag;
  notes?: string;
}

export interface DailyNote {
  id: string;
  date: string;
  loggedAt: string;
  text: string;
  pinned?: boolean;
  updatedAt: string;
}

/** Daily log. Every field is optional. */
export interface TrainingDayMeta {
  date: string;
  totalDurationMinutes?: number;
  apparatusDurations?: Partial<Record<Apparatus, number>>;
  energyBefore?: Rating;
  satisfaction?: Rating;
  soreness?: Rating;
  sorenessAreas?: string[];
  /** Legacy single free-text daily note retained for backward compatibility. */
  dayNotes?: string;
  /** Discrete pinnable daily notes (newest first). */
  notes?: DailyNote[];
}

export type SkillOverrideStatus = 'CREDITED' | 'NOT_RECOGNIZED' | 'NOT_EXECUTED' | 'DOWNGRADED';
export interface SkillOverride { slotId: string; skillId: string; status: SkillOverrideStatus; downgradedTo?: DifficultyLetter }

export interface CompetitionVault {
  vaultRoutineId?: string;
  dScore?: number;
  eScore?: number;
  neutralDeduction?: number;
  score?: number;
}

export interface CompetitionEvent {
  apparatus: Apparatus;
  dScore?: number;
  eScore?: number;
  neutralDeduction?: number;
  finalScore?: number;
  fallCount: number;
  placement?: number;
  routineMode: 'NONE' | 'SAVED' | 'MODIFIED' | 'AD_HOC';
  routineId?: string;
  skillOverrides: SkillOverride[];
  /** VT only: 1 entry (all-around / qualification) or 2 (vault final, averaged). */
  vaults?: CompetitionVault[];
  notes?: string;
}

export interface Competition {
  id: string;
  name: string;
  date: string;
  location?: string;
  discipline: Discipline;
  regionalProgram?: RegionalProgram;
  category: Category;
  goldLevel?: GoldLevelId;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  /** Per meet, never per event and never in daily training logs. */
  competitionContext: 'INDIVIDUAL' | 'TEAM';
  events: CompetitionEvent[];
  allAroundTotal: number;
  allAroundPlacement?: number;
  /** When true, displays linked routine hit-rate % and trend charts until scores are entered. */
  trackRoutines?: boolean;
  /** Local YYYY-MM-DD date when routine tracking was enabled. */
  trackingStartedAt?: string;
}
