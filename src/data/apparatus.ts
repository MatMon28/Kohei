import type {
  Apparatus, CoachDiscipline, CoachTabId, Discipline, DifficultyLetter, ElementIconId, EnvironmentTag, GymnastTabId,
  Landing, Language, LearningStatus, NailedRule, RoutineType, Settings, SorenessArea, TabId,
} from '../types';

/**
 * Apparatus registry. `code` is the only label shown on tiles: FIG short codes in English, FGI codes in Italian.
 * Colours are not here: `data-tone="<id>"` selects the `--apparatus-<id>-*` tokens (src/styles/theme-tokens.css).
 */
export const APPARATUS: Record<Apparatus, { code: Record<Language, string>; name: Record<Language, string> }> = {
  FX: { code: { en: 'FX', it: 'CL' }, name: { en: 'Floor Exercise', it: 'Corpo Libero' } },
  PH: { code: { en: 'PH', it: 'CM' }, name: { en: 'Pommel Horse', it: 'Cavallo con Maniglie' } },
  SR: { code: { en: 'SR', it: 'AN' }, name: { en: 'Still Rings', it: 'Anelli' } },
  VT: { code: { en: 'VT', it: 'VT' }, name: { en: 'Vault', it: 'Volteggio' } },
  PB: { code: { en: 'PB', it: 'PP' }, name: { en: 'Parallel Bars', it: 'Parallele Pari' } },
  HB: { code: { en: 'HB', it: 'SB' }, name: { en: 'Horizontal Bar', it: 'Sbarra' } },
  UB: { code: { en: 'UB', it: 'PA' }, name: { en: 'Uneven Bars', it: 'Parallele Asimmetriche' } },
  BB: { code: { en: 'BB', it: 'TR' }, name: { en: 'Balance Beam', it: 'Trave' } },
};

/** Olympic order per discipline. */
export const DISCIPLINE_APPARATUS: Record<Discipline, Apparatus[]> = {
  MAG: ['FX', 'PH', 'SR', 'VT', 'PB', 'HB'],
  WAG: ['VT', 'UB', 'BB', 'FX'],
};

export const ALL_APPARATUS: Apparatus[] = ['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'UB', 'BB'];

export function apparatusForCoachDiscipline(discipline: CoachDiscipline): Apparatus[] {
  if (discipline === 'MAG') return DISCIPLINE_APPARATUS.MAG;
  if (discipline === 'WAG') return DISCIPLINE_APPARATUS.WAG;
  return ALL_APPARATUS;
}

export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'] as const;

/**
 * Vault groups (structure groups I-V of the vault table). Short descriptive names only; the official vault
 * catalogue itself is deferred (docs/roadmap.md) and nothing here invents a vault or a value.
 */
export const VAULT_GROUPS: { group: 1 | 2 | 3 | 4 | 5; name: Record<Language, string> }[] = [
  { group: 1, name: { en: 'Direct / no salto', it: 'Diretti / senza salto' } },
  { group: 2, name: { en: 'Handspring salto', it: 'Ribaltata con salto' } },
  { group: 3, name: { en: 'Tsukahara / Kasamatsu', it: 'Tsukahara / Kasamatsu' } },
  { group: 4, name: { en: 'Yurchenko', it: 'Yurchenko' } },
  { group: 5, name: { en: 'Round-off ½ on', it: 'Rondata ½ giro' } },
];

export const ROUTINE_TYPES: RoutineType[] = ['FULL', 'HALF', 'LONG'];
export const LANDINGS: Landing[] = ['STUCK', 'SMALL_STEP', 'BIG_STEP', 'BIG_ERROR', 'FALL'];
export const ENVIRONMENTS: EnvironmentTag[] = ['COMP_SURFACE', 'SOFT_MAT', 'FOAM_PIT', 'SPOTTED', 'IN_ROUTINE'];
export const LEARNING_STATUSES: LearningStatus[] = ['WISHLIST', 'LEARNING', 'COMPETITION_READY', 'ARCHIVED'];
export const ELEMENT_ICONS: ElementIconId[] = ['SALTO', 'TWIST', 'STRENGTH', 'SWING', 'CIRCLE', 'FLIGHT', 'DANCE', 'DISMOUNT'];
export const SORENESS_AREAS: SorenessArea[] = ['WRISTS', 'SHOULDERS', 'ELBOWS', 'LOWER_BACK', 'UPPER_BACK', 'HIPS', 'KNEES', 'ANKLES'];
export const DIFFICULTY_LETTERS: DifficultyLetter[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
export const NAILED_RULES: NailedRule[] = ['NO_FALL', 'SCORE_4', 'STUCK'];

/** Learning status -> tone used by its tag. */
export const STATUS_TONE: Record<LearningStatus, string> = {
  WISHLIST: 'HB',
  LEARNING: 'VT',
  COMPETITION_READY: 'FX',
  ARCHIVED: 'NEUTRAL',
};

export const GYMNAST_TABS: GymnastTabId[] = ['training', 'routines', 'plan', 'prep', 'competition', 'stats'];
export const COACH_TABS: CoachTabId[] = ['training', 'schedule', 'plan', 'prep', 'groups', 'music', 'stats'];

export function getOrderedGymnastTabs(settings?: Settings): GymnastTabId[] {
  const rawOrder = settings?.pageOrder ?? [];
  const valid = rawOrder.filter((id): id is GymnastTabId => (GYMNAST_TABS as readonly string[]).includes(id));
  const seen = new Set(valid);
  return [...valid, ...GYMNAST_TABS.filter((id) => !seen.has(id))];
}

export function getVisibleGymnastTabs(settings?: Settings): GymnastTabId[] {
  const ordered = getOrderedGymnastTabs(settings);
  const hidden = new Set(settings?.hiddenPages ?? []);
  // Training is always visible in Gymnast Mode, though it can be reordered anywhere.
  return ordered.filter((id) => id === 'training' || !hidden.has(id));
}

export function getOrderedCoachTabs(settings?: Settings): CoachTabId[] {
  const rawOrder = settings?.pageOrder ?? [];
  const valid = rawOrder.filter((id): id is CoachTabId => (COACH_TABS as readonly string[]).includes(id));
  const seen = new Set(valid);
  return [...valid, ...COACH_TABS.filter((id) => !seen.has(id))];
}

export function getVisibleCoachTabs(settings?: Settings): CoachTabId[] {
  const ordered = getOrderedCoachTabs(settings);
  const hidden = new Set(settings?.hiddenPages ?? []);
  if (settings?.coachMusicPageEnabled === false) hidden.add('music');
  const visible = ordered.filter((id) => !hidden.has(id));
  return visible.length > 0 ? visible : [ordered[0]];
}

export function getCoachTabs(settings?: Settings): CoachTabId[] {
  return getVisibleCoachTabs(settings);
}
export const TABS: GymnastTabId[] = GYMNAST_TABS;
/** Tone of each tab's indicator in the pill bar. */
export const TAB_TONE: Record<TabId, string> = {
  training: 'FX',
  routines: 'SR',
  schedule: 'SR',
  plan: 'HB',
  prep: 'COND',
  competition: 'PB',
  groups: 'PB',
  music: 'PH',
  stats: 'VT',
};
