import { getCachedLocale } from '../i18n/loader';
import type {
  Apparatus, CoachDiscipline, CoachTabId, CompetitionTrack, Discipline, DifficultyLetter, ElementIconId, EnvironmentTag,
  GamGoldLevel, GamSilverAgeGroup, GamSilverLevel, GymnastTabId, Landing, Language, LearningStatus, RoutineType, Settings,
  SorenessArea, TabId, Category,
} from '../types';

/**
 * Apparatus registry (`code` holds FIG short codes in English and FGI codes in Italian for accessible labels,
 * modal eyebrows, and copy; apparatus icons/chips/badges always render `<ApparatusIcon />` drawings).
 * Colours are not here: `data-tone="<id>"` selects the `--apparatus-<id>-*` tokens (src/styles/theme-tokens.css).
 */
export const APPARATUS: Record<Apparatus, { code: Record<Language, string>; name: Record<Language, string> }> = {
  FX: { code: { en: 'FX', it: 'CL' }, name: { en: 'Floor', it: 'Corpo Libero' } },
  PH: { code: { en: 'PH', it: 'CM' }, name: { en: 'Pommel Horse', it: 'Cavallo con Maniglie' } },
  SR: { code: { en: 'SR', it: 'AN' }, name: { en: 'Still Rings', it: 'Anelli' } },
  VT: { code: { en: 'VT', it: 'VT' }, name: { en: 'Vault', it: 'Volteggio' } },
  PB: { code: { en: 'PB', it: 'PP' }, name: { en: 'Parallel Bars', it: 'Parallele Pari' } },
  HB: { code: { en: 'HB', it: 'SB' }, name: { en: 'Horizontal Bar', it: 'Sbarra' } },
  UB: { code: { en: 'UB', it: 'PA' }, name: { en: 'Uneven Bars', it: 'Parallele Asimmetriche' } },
  SB: { code: { en: 'SB', it: 'CI' }, name: { en: 'Strap Bar', it: 'Cinghietti' } },
  BB: { code: { en: 'BB', it: 'TR' }, name: { en: 'Balance Beam', it: 'Trave' } },
  MT: { code: { en: 'MT', it: 'MT' }, name: { en: 'Mini-Trampoline', it: 'Mini Trampolino' } },
};

/** Olympic order per discipline. */
export const DISCIPLINE_APPARATUS: Record<Discipline, Apparatus[]> = {
  MAG: ['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'SB', 'MT'],
  WAG: ['VT', 'UB', 'SB', 'BB', 'FX'],
};

export const ALL_APPARATUS: Apparatus[] = ['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'UB', 'SB', 'BB', 'MT'];

export interface ContextualApparatusAlias {
  id: 'FUNGHETTO' | 'CSM' | 'LOW_BAR';
  code: string;
  name: string;
  badge: string;
}

export interface ApparatusAliasContext {
  discipline?: Discipline;
  category?: Category;
  track?: CompetitionTrack;
  gamGoldLevel?: GamGoldLevel;
  gamSilverLevel?: GamSilverLevel;
  gamSilverAgeGroup?: GamSilverAgeGroup;
  gamPhNoPommels?: boolean;
}

/**
 * Contextual MAG apparatus aliases per FGI GAM 2026:
 * - PH -> Funghetto / Fungo (Gold A1, Silver LB/LC)
 * - PH -> Cavallo senza maniglie (Gold A2-A4, Gold A5 with `gamPhNoPommels`, Eccellenza A3 with `gamPhNoPommels`)
 * - HB -> Sbarra bassa (Silver LB/LC)
 */
export function getContextualApparatusAlias(
  apparatus: Apparatus,
  profileOrRoutine: ApparatusAliasContext | null | undefined,
  lang: Language,
): ContextualApparatusAlias | null {
  if (!profileOrRoutine || profileOrRoutine.discipline !== 'MAG') return null;

  const track = profileOrRoutine.track ?? 'GOLD';
  const isSilver = track === 'SILVER';
  const isGoldAllievi = !isSilver && (profileOrRoutine.category === undefined || profileOrRoutine.category === 'ALLIEVE');
  const aliases = getCachedLocale(lang).gam.apparatusAliases;

  if (apparatus === 'PH') {
    if (
      (isGoldAllievi && profileOrRoutine.gamGoldLevel === 'A1') ||
      (isSilver && (profileOrRoutine.gamSilverLevel === 'LB' || profileOrRoutine.gamSilverLevel === 'LC'))
    ) {
      const label = isSilver ? aliases.fungo : aliases.funghetto;
      return {
        id: 'FUNGHETTO',
        code: APPARATUS.PH.code[lang],
        name: label,
        badge: label,
      };
    }

    const isCsmGold =
      isGoldAllievi &&
      (profileOrRoutine.gamGoldLevel === 'A2' ||
        profileOrRoutine.gamGoldLevel === 'A3' ||
        profileOrRoutine.gamGoldLevel === 'A4' ||
        (profileOrRoutine.gamGoldLevel === 'A5' && Boolean(profileOrRoutine.gamPhNoPommels)));
    const isCsmEccA3 =
      isSilver &&
      profileOrRoutine.gamSilverLevel === 'ECCELLENZA' &&
      profileOrRoutine.gamSilverAgeGroup === 'A3' &&
      Boolean(profileOrRoutine.gamPhNoPommels);

    if (isCsmGold || isCsmEccA3) {
      return {
        id: 'CSM',
        code: APPARATUS.PH.code[lang],
        name: aliases.csm,
        badge: lang === 'it' ? 'CSM' : 'No Pommels',
      };
    }
  }

  if (apparatus === 'HB' && isSilver && (profileOrRoutine.gamSilverLevel === 'LB' || profileOrRoutine.gamSilverLevel === 'LC')) {
    return {
      id: 'LOW_BAR',
      code: APPARATUS.HB.code[lang],
      name: aliases.lowBar,
      badge: aliases.lowBar,
    };
  }

  return null;
}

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

export const ROUTINE_TYPES: RoutineType[] = ['FULL', 'FIRST_HALF', 'SECOND_HALF', 'LONG'];
export const LANDINGS: Landing[] = ['STUCK', 'SMALL_STEP', 'BIG_STEP', 'BIG_ERROR', 'FALL'];
export const ENVIRONMENTS: EnvironmentTag[] = ['COMP_SURFACE', 'SOFT_MAT', 'FOAM_PIT', 'SPOTTED', 'IN_ROUTINE'];
export const LEARNING_STATUSES: LearningStatus[] = ['WISHLIST', 'LEARNING', 'COMPETITION_READY', 'ARCHIVED'];
export const ELEMENT_ICONS: ElementIconId[] = ['SALTO', 'TWIST', 'STRENGTH', 'SWING', 'CIRCLE', 'FLIGHT', 'DANCE', 'DISMOUNT'];
export const SORENESS_AREAS: SorenessArea[] = ['WRISTS', 'SHOULDERS', 'ELBOWS', 'LOWER_BACK', 'UPPER_BACK', 'HIPS', 'KNEES', 'ANKLES'];
export const DIFFICULTY_LETTERS: DifficultyLetter[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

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
