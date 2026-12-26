export type Discipline = 'MAG' | 'WAG';
export type RegionalProgram = 'FGI' | 'NONE';
export type Category = 'SENIOR' | 'JUNIOR' | 'ALLIEVE';
export type CompetitionTrack = 'GOLD' | 'SILVER';
export type SilverBaseLevel = 'LA' | 'LB' | 'LC' | 'LD' | 'LE';
export type SilverTier = 'BASE' | 'AVANZATO';
export type SilverApparatusMode = 3 | 4;
export type SilverLevelId =
  | 'LA3_BASE' | 'LA3_AVANZATO' | 'LA_BASE' | 'LA_AVANZATO'
  | 'LB3_BASE' | 'LB3_AVANZATO' | 'LB_BASE' | 'LB_AVANZATO'
  | 'LC3_BASE' | 'LC3_AVANZATO' | 'LC_BASE' | 'LC_AVANZATO'
  | 'LD3_BASE' | 'LD3_AVANZATO' | 'LD_BASE' | 'LD_AVANZATO'
  | 'LE3_BASE' | 'LE3_AVANZATO' | 'LE_BASE' | 'LE_AVANZATO';
export type SilverAgeGroup = 'A1' | 'A2' | 'A3_A5' | 'JUNIOR' | 'SENIOR';
export type GamGoldLevel = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6';
export type GamSilverLevel = 'LA' | 'LB' | 'LC' | 'ECCELLENZA';
export type GamSilverAgeGroup = 'A1' | 'A2' | 'A3' | 'J1' | 'J2' | 'SENIOR';
export type Language = 'en' | 'it';
/** Internal apparatus ids are the FIG short codes. Localised codes (IT: CL, CM, AN, ...) are display only. */
export type Apparatus = 'FX' | 'PH' | 'SR' | 'VT' | 'PB' | 'HB' | 'UB' | 'SB' | 'BB' | 'MT';
export type NailedRule = 'NO_FALL' | 'SCORE_4' | 'STUCK';
export type ThemeId = 'classic' | 'angular' | 'aurora' | 'pop' | 'playful' | 'minimal' | 'mono' | 'glass' | 'material';
export type ColorMode = 'light' | 'lite-dark' | 'dark' | 'system';
export type ResolvedMode = 'light' | 'lite-dark' | 'dark';
export type AnimationStyle = 'normal' | 'fast';
export type TrainingTileLayout = 'GRID' | 'LIST' | 'EXPANDED';
export type DockButton = Apparatus | 'DAILY_LOG' | `PREP:${string}`;
export type FocusWidgetId = 'timer' | 'counter' | 'challenge';

export type RoutineType = 'FULL' | 'FIRST_HALF' | 'SECOND_HALF' | 'LONG' | 'HALF';
export type Landing = 'STUCK' | 'SMALL_STEP' | 'BIG_STEP' | 'BIG_ERROR' | 'FALL';
export type EnvironmentTag = 'COMP_SURFACE' | 'SOFT_MAT' | 'FOAM_PIT' | 'SPOTTED' | 'IN_ROUTINE';
export type LearningStatus = 'WISHLIST' | 'LEARNING' | 'COMPETITION_READY' | 'ARCHIVED';
export type ElementIconId = 'SALTO' | 'TWIST' | 'STRENGTH' | 'SWING' | 'CIRCLE' | 'FLIGHT' | 'DANCE' | 'DISMOUNT';
export type SorenessArea = 'WRISTS' | 'SHOULDERS' | 'ELBOWS' | 'LOWER_BACK' | 'UPPER_BACK' | 'HIPS' | 'KNEES' | 'ANKLES';
export type DifficultyLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
export type Rating = 1 | 2 | 3 | 4 | 5;
export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type GymnastTabId = 'training' | 'routines' | 'plan' | 'prep' | 'competition' | 'stats';
export type CoachTabId = 'training' | 'schedule' | 'plan' | 'prep' | 'groups' | 'music' | 'stats';
export type TabId = GymnastTabId | CoachTabId;
