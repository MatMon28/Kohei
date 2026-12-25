import { defaultSettings, emptyState } from '../context/appStorage';
import type { Apparatus, AppState, GymnastProfile, Routine, RoutineAttempt, RoutineSlot } from '../types';
import { todayKey } from '../utils/dates';
import { isCoachPreviewSection, type PreviewConfig } from '../utils/previewMode';
import { buildCoachDemoState, seedCoachDemoAudio } from './coachDemoData';
import { loadCopCatalog } from './copCatalog';
import { buildDemoState } from './demoData';
import { loadFgiCatalogs } from './fgiCatalogLoader';

export const PREVIEW_COP_ROUTINE_ID = 'preview_cop_routine';

const MAG_FX_COP_CODES = ['I.2', 'II.14', 'III.3', 'IV.3'] as const;
const MAG_FX_SILVER_CODES = ['I.2', 'II.14', 'III.2', 'IV.2'] as const;
const WAG_BB_CODES = ['1.201', '5.204', '5.304', '6.301'] as const;

function buildGymnastProfile(config: PreviewConfig): GymnastProfile {
  const { discipline, lang, program } = config;
  const base: GymnastProfile = {
    id: `preview_gym_${discipline.toLowerCase()}`,
    role: 'GYMNAST',
    name: lang === 'it' ? 'Alex' : 'Alex',
    discipline,
    category: 'SENIOR',
    language: lang,
    onboardingCompleted: true,
  };
  if (program === 'COP') {
    return { ...base, regionalProgram: 'NONE', track: 'GOLD' };
  }
  if (program === 'FGI_GOLD') {
    return { ...base, regionalProgram: 'FGI', track: 'GOLD' };
  }
  // FGI Silver (LC) for both MAG and WAG so program-aware D-Score differences show clearly.
  return discipline === 'MAG'
    ? {
        ...base,
        regionalProgram: 'FGI',
        track: 'SILVER',
        gamSilverLevel: 'LC',
        gamSilverAgeGroup: 'SENIOR',
      }
    : {
        ...base,
        regionalProgram: 'FGI',
        track: 'SILVER',
        silverLevel: 'LC_BASE',
        silverAgeGroup: 'SENIOR',
      };
}

/**
 * Builds an isolated, in-memory AppState for a live embedded preview frame using Kohei's real
 * `buildDemoState()` / `buildCoachDemoState()` builders, real CoP elements, and in-memory audio.
 */
export async function buildPreviewState(config: PreviewConfig): Promise<AppState> {
  const nowIso = new Date().toISOString();

  if (isCoachPreviewSection(config.section)) {
    const profile: GymnastProfile = {
      id: 'preview_coach',
      role: 'COACH',
      name: config.lang === 'it' ? 'Coach Elena' : 'Coach Elena',
      discipline: 'MAG',
      category: 'SENIOR',
      language: config.lang,
      onboardingCompleted: true,
    };
    const settings = {
      ...defaultSettings('MAG'),
      theme: 'classic' as const,
      colorMode: config.mode,
      lastBackupAt: nowIso,
    };
    const base: AppState = { ...emptyState(), profile, settings };
    const demo = await seedCoachDemoAudio(buildCoachDemoState(base));
    return {
      ...demo,
      settings: {
        ...demo.settings,
        theme: 'classic',
        colorMode: config.mode,
        lastBackupAt: nowIso,
      },
    };
  }

  const profile = buildGymnastProfile(config);
  const settings = {
    ...defaultSettings(config.discipline),
    theme: 'classic' as const,
    colorMode: config.mode,
    lastBackupAt: nowIso,
  };
  const base: AppState = { ...emptyState(), profile, settings };
  const demo = buildDemoState(base);

  // Load real FIG CoP catalog (and FGI catalogs when needed) so D-Score engines calculate authentically.
  const [copSkills, fgiSkills] = await Promise.all([
    loadCopCatalog(config.discipline).catch(() => []),
    config.program !== 'COP' ? loadFgiCatalogs(config.discipline).catch(() => []) : Promise.resolve([]),
  ]);

  const primaryAp: Apparatus = config.discipline === 'MAG' ? 'FX' : 'BB';
  const secondaryAp: Apparatus = config.discipline === 'MAG' ? 'PH' : 'UB';
  const apCop = copSkills.filter((s) => s.apparatus === primaryAp);

  let picked: Array<{ id: string }> = [];
  if (config.program === 'FGI_SILVER' && config.discipline === 'WAG') {
    const silverBb = fgiSkills.filter((s) => s.source === 'FGI_SILVER_2026' && s.apparatus === 'BB');
    picked = silverBb.slice(0, 4);
  } else {
    const wantedCodes =
      config.discipline === 'MAG'
        ? (config.program === 'FGI_SILVER' ? MAG_FX_SILVER_CODES : MAG_FX_COP_CODES)
        : WAG_BB_CODES;
    picked = wantedCodes
      .map((code) => apCop.find((s) => s.codeNumber === code))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }

  const fallbackPicked = picked.length >= 3 ? picked : apCop.slice(0, 4);
  const slots: RoutineSlot[] = fallbackPicked.map((skill, idx) => ({
    slotId: `prev_slot_${idx + 1}`,
    skillId: skill.id,
    order: idx,
    connectedToNext: idx === 1 && fallbackPicked.length > 2,
  }));

  const copRoutineName = config.lang === 'it'
    ? (config.discipline === 'MAG' ? 'Corpo Libero 2026' : 'Trave 2026')
    : (config.discipline === 'MAG' ? 'Floor Routine 2026' : 'Beam Routine 2026');

  const copRoutine: Routine = {
    id: PREVIEW_COP_ROUTINE_ID,
    name: copRoutineName,
    discipline: config.discipline,
    regionalProgram: profile.regionalProgram,
    category: profile.category,
    apparatus: primaryAp,
    isVault: false,
    track: profile.track,
    ...(profile.silverLevel ? { silverLevel: profile.silverLevel, silverAgeGroup: profile.silverAgeGroup } : {}),
    ...(profile.gamSilverLevel ? { gamSilverLevel: profile.gamSilverLevel, gamSilverAgeGroup: profile.gamSilverAgeGroup } : {}),
    slots,
    notes: '',
    isArchived: false,
    updatedAt: nowIso,
  };

  // Seed fresh today attempts so TrainingView shows live counts and marks immediately on mount.
  const today = todayKey();
  const makeAttempt = (idx: number, apparatus: Apparatus, routineId: string, nailed: boolean, score?: 1 | 2 | 3 | 4 | 5): RoutineAttempt => ({
    id: `prev_att_${apparatus}_${idx}`,
    date: today,
    loggedAt: new Date(Date.now() - (5 - idx) * 180_000).toISOString(),
    apparatus,
    routineId,
    routineType: 'FULL',
    nailed,
    execution: score,
    environmentTag: 'COMP_SURFACE',
    notes: '',
  });

  const secondaryRoutine = demo.routines.find((r) => r.apparatus === secondaryAp && !r.isArchived);
  const todayAttempts: RoutineAttempt[] = [
    makeAttempt(1, primaryAp, copRoutine.id, true, 4),
    makeAttempt(2, primaryAp, copRoutine.id, true, 5),
    makeAttempt(3, primaryAp, copRoutine.id, false, 3),
    makeAttempt(4, primaryAp, copRoutine.id, true, 4),
    ...(secondaryRoutine
      ? [
          makeAttempt(5, secondaryAp, secondaryRoutine.id, true, 4),
          makeAttempt(6, secondaryAp, secondaryRoutine.id, false, 3),
        ]
      : []),
  ];

  // Put our real CoP routine first so Training/Apparatus open directly on it.
  const routines = [copRoutine, ...demo.routines.filter((r) => r.id !== copRoutine.id)];
  const routineAttempts = [
    ...demo.routineAttempts.filter((a) => a.date !== today),
    ...todayAttempts,
  ];

  return {
    ...demo,
    routines,
    routineAttempts,
    settings: {
      ...demo.settings,
      theme: 'classic',
      colorMode: config.mode,
      lastBackupAt: nowIso,
      lastLogPreferences: {
        ...demo.settings.lastLogPreferences,
        byApparatus: {
          ...demo.settings.lastLogPreferences.byApparatus,
          [primaryAp]: { kind: 'ROUTINE', targetId: PREVIEW_COP_ROUTINE_ID },
        },
      },
    },
  };
}
