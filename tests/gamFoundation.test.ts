import { describe, expect, it } from 'vitest';
import {
  formatGamSilverLevelLabel,
  gamAgeGroupToCategory,
  isGamSilverLevelAllowedForAge,
} from '../src/components/common/GamProfileFields';
import {
  defaultDock,
  defaultSettings,
  isGamGoldAllieviProfile,
  isGamSilverProfile,
  shouldShowMiniTrampoline,
} from '../src/context/appStorage';
import { ALL_APPARATUS, APPARATUS, DISCIPLINE_APPARATUS, getContextualApparatusAlias } from '../src/data/apparatus';
import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
import type { AppState, GymnastProfile } from '../src/types';
import { createBackupJson, parseBackupJson } from '../src/utils/backup';

function makeMagProfile(overrides: Partial<GymnastProfile> = {}): GymnastProfile {
  return {
    id: 'mag-1',
    name: 'Marco',
    discipline: 'MAG',
    category: 'SENIOR',
    language: 'it',
    onboardingCompleted: true,
    ...overrides,
  };
}

describe('Wave 1 GAM foundation', () => {
  it('registers MT in APPARATUS, ALL_APPARATUS, and DISCIPLINE_APPARATUS.MAG', () => {
    expect(APPARATUS.MT.code).toEqual({ en: 'MT', it: 'MT' });
    expect(APPARATUS.MT.name).toEqual({ en: 'Mini-Trampoline', it: 'Mini Trampolino' });
    expect(DISCIPLINE_APPARATUS.MAG).toEqual(['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'SB', 'MT']);
    expect(ALL_APPARATUS).toContain('MT');
    expect(DISCIPLINE_APPARATUS.WAG).not.toContain('MT');
  });

  it('evaluates GAM profile helpers and MT visibility rules', () => {
    const goldA2 = makeMagProfile({ track: 'GOLD', category: 'ALLIEVE', gamGoldLevel: 'A2' });
    const goldSenior = makeMagProfile({ track: 'GOLD', category: 'SENIOR' });
    const silverLa = makeMagProfile({ track: 'SILVER', category: 'ALLIEVE', gamSilverLevel: 'LA', gamSilverAgeGroup: 'A1' });
    const silverLb = makeMagProfile({ track: 'SILVER', category: 'ALLIEVE', gamSilverLevel: 'LB', gamSilverAgeGroup: 'A2' });
    const silverLc = makeMagProfile({ track: 'SILVER', category: 'JUNIOR', gamSilverLevel: 'LC', gamSilverAgeGroup: 'J1' });
    const silverEcc = makeMagProfile({ track: 'SILVER', category: 'SENIOR', gamSilverLevel: 'ECCELLENZA', gamSilverAgeGroup: 'SENIOR' });

    expect(isGamGoldAllieviProfile(goldA2)).toBe(true);
    expect(isGamGoldAllieviProfile(goldSenior)).toBe(false);
    expect(isGamSilverProfile(silverLa)).toBe(true);
    expect(isGamSilverProfile(goldA2)).toBe(false);

    expect(shouldShowMiniTrampoline(silverLa)).toBe(true);
    expect(shouldShowMiniTrampoline(silverLb)).toBe(true);
    expect(shouldShowMiniTrampoline(silverLc)).toBe(true);
    expect(shouldShowMiniTrampoline(silverEcc)).toBe(false);
    expect(shouldShowMiniTrampoline(goldA2)).toBe(false);
    expect(shouldShowMiniTrampoline(goldSenior)).toBe(false);

    expect(defaultSettings('MAG').hiddenApparatus).toEqual(['SB', 'MT']);
    expect(defaultSettings('MAG', false, true).hiddenApparatus).toEqual(['SB']);
    expect(defaultDock('MAG')).toEqual(['FX', 'PH', 'SR', 'VT', 'PB', 'HB']);
    expect(defaultDock('MAG', true)).toEqual(['FX', 'PH', 'VT', 'PB', 'HB', 'MT']);

    expect(isGamSilverLevelAllowedForAge('ECCELLENZA', 'A1')).toBe(false);
    expect(isGamSilverLevelAllowedForAge('ECCELLENZA', 'A2')).toBe(false);
    expect(isGamSilverLevelAllowedForAge('ECCELLENZA', 'A3')).toBe(true);
    expect(gamAgeGroupToCategory('J1')).toBe('JUNIOR');
    expect(formatGamSilverLevelLabel('ECCELLENZA')).toBe('Eccellenza');
  });

  it('resolves contextual apparatus aliases for PH and HB', () => {
    const goldA1 = makeMagProfile({ track: 'GOLD', category: 'ALLIEVE', gamGoldLevel: 'A1' });
    const goldA3 = makeMagProfile({ track: 'GOLD', category: 'ALLIEVE', gamGoldLevel: 'A3' });
    const goldA5 = makeMagProfile({ track: 'GOLD', category: 'ALLIEVE', gamGoldLevel: 'A5' });
    const silverLb = makeMagProfile({ track: 'SILVER', category: 'ALLIEVE', gamSilverLevel: 'LB', gamSilverAgeGroup: 'A2' });
    const eccA3 = makeMagProfile({ track: 'SILVER', category: 'ALLIEVE', gamSilverLevel: 'ECCELLENZA', gamSilverAgeGroup: 'A3' });

    expect(getContextualApparatusAlias('PH', goldA1, 'it')?.name).toBe('Funghetto');
    expect(getContextualApparatusAlias('PH', silverLb, 'it')?.name).toBe('Fungo');
    expect(getContextualApparatusAlias('PH', silverLb, 'en')?.name).toBe('Mushroom');
    expect(getContextualApparatusAlias('PH', goldA3, 'it')?.name).toBe('Cavallo senza maniglie');
    expect(getContextualApparatusAlias('PH', goldA5, 'it')).toBeNull();
    expect(getContextualApparatusAlias('PH', { ...goldA5, gamPhNoPommels: true }, 'it')?.name).toBe('Cavallo senza maniglie');
    expect(getContextualApparatusAlias('PH', eccA3, 'it')).toBeNull();
    expect(getContextualApparatusAlias('PH', { ...eccA3, gamPhNoPommels: true }, 'it')?.name).toBe('Cavallo senza maniglie');

    expect(getContextualApparatusAlias('HB', silverLb, 'it')?.name).toBe('Sbarra bassa');
    expect(getContextualApparatusAlias('HB', silverLb, 'en')?.name).toBe('Low Bar');
    expect(getContextualApparatusAlias('HB', eccA3, 'it')).toBeNull();
  });

  it('migrates v14 -> v15 hiding MT for MAG unless Silver LA–LC and preserves GAM profile fields in backups', () => {
    const baseState = (profile: GymnastProfile): AppState => ({
      schemaVersion: 14,
      profile,
      settings: { ...defaultSettings('MAG'), hiddenApparatus: ['SB'] },
      skills: [],
      learningSkills: [],
      routines: [],
      routineAttempts: [],
      vaultAttempts: [],
      skillAttempts: [],
      dayMeta: [],
      competitions: [],
      prepCategories: [],
      prepPlans: [],
      prepLogs: [],
      dayPlans: [],
      weekPlans: [],
      planTemplates: [],
      focusCounterLogs: [],
      focusChallengeLogs: [],
      coachPeople: [],
      coachCategories: [],
      coachPlaces: [],
      coachGroups: [],
      coachAthletes: [],
      coachInjuries: [],
      coachAttendance: [],
      coachNotes: [],
      coachRecurringPlans: [],
      coachDayPlans: [],
      coachPlanTemplates: [],
      coachMusicTracks: [],
      coachMusicFolders: [],
      coachMusicAssignments: [],
    });

    const migratedGold = migrate(baseState(makeMagProfile({ track: 'GOLD', category: 'ALLIEVE', gamGoldLevel: 'A4' })), 14);
    expect(migratedGold.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migratedGold.settings.hiddenApparatus).toContain('MT');

    const migratedSilverLb = migrate(baseState(makeMagProfile({ track: 'SILVER', category: 'ALLIEVE', gamSilverLevel: 'LB', gamSilverAgeGroup: 'A2' })), 14);
    expect(migratedSilverLb.settings.hiddenApparatus).not.toContain('MT');

    const parsed = parseBackupJson(createBackupJson(migratedGold));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.profile?.gamGoldLevel).toBe('A4');
    }
  });
});
