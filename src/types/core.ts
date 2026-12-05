export type Discipline = 'MAG' | 'WAG';
export type Category = 'SENIOR' | 'JUNIOR';
export type Language = 'en' | 'it';
/** Internal apparatus ids are the FIG short codes. Localised codes (IT: CL, CM, AN, ...) are display only. */
export type Apparatus = 'FX' | 'PH' | 'SR' | 'VT' | 'PB' | 'HB' | 'UB' | 'BB';
export type NailedRule = 'NO_FALL' | 'SCORE_4' | 'STUCK';
export type ThemeId = 'classic' | 'angular' | 'aurora' | 'pop' | 'playful' | 'minimal' | 'mono' | 'glass' | 'material';
export type ColorMode = 'light' | 'lite-dark' | 'dark';
export type ResolvedMode = 'light' | 'lite-dark' | 'dark';
export type TrainingTileLayout = 'GRID' | 'LIST' | 'EXPANDED';
export type DockButton = Apparatus | 'DAILY_LOG' | `PREP:${string}`;
export type FocusWidgetId = 'timer' | 'counter' | 'challenge';

export type RoutineType = 'FULL' | 'HALF' | 'LONG';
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
