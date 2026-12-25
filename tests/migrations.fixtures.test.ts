import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultSettings, emptyState, normalizeSettings } from '../src/context/appStorage';
import { loadState, saveProfileState, wipeStorage } from '../src/storage/repository';
import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
import { ENTITY_STORES, recordKey } from '../src/storage/storeRegistry';
import type { AppState, GymnastProfile } from '../src/types';
import { createBackupJson, parseBackupJson } from '../src/utils/backup';

const FIXTURE_DIR = join(__dirname, 'fixtures');
const fixtureNames = readdirSync(FIXTURE_DIR).filter((f) => /^backup-.*\.json$/.test(f)).sort();
const read = (name: string): string => readFileSync(join(FIXTURE_DIR, name), 'utf8');

function parseOk(name: string) {
  const result = parseBackupJson(read(name));
  if (!result.ok) throw new Error(`${name} failed to parse: ${result.error}`);
  return result;
}

/** Normalizes entity store ordering by primary key so deep equality ignores IDB index iteration order. */
function canonicalState(state: AppState): Record<string, unknown> {
  const normalized: Record<string, unknown> = {
    schemaVersion: state.schemaVersion,
    profile: state.profile,
    settings: state.settings,
  };
  for (const store of ENTITY_STORES) {
    const list = [...(state[store] as unknown[])].sort((a, b) =>
      recordKey(store, a).localeCompare(recordKey(store, b)),
    );
    normalized[store] = list;
  }
  return normalized;
}

describe('frozen historical backup fixtures', () => {
  it('ships frozen fixtures starting from schemaVersion 1', () => {
    expect(fixtureNames).toContain('backup-v1.json');
    expect(fixtureNames.length).toBeGreaterThanOrEqual(8);
  });

  describe.each(fixtureNames)('%s', (name) => {
    it('parses, upgrades to the current schema and fills every store', () => {
      const result = parseOk(name);
      const states = [result.state, result.accounts.gymnast, result.accounts.coach].filter((s): s is AppState => Boolean(s));
      for (const state of states) {
        expect(state.schemaVersion).toBe(SCHEMA_VERSION);
        for (const store of ENTITY_STORES) expect(Array.isArray(state[store])).toBe(true);
        const discipline = state.profile?.discipline ?? 'MAG';
        const normalized = normalizeSettings(state.settings, discipline, state.prepCategories.map((c) => c.id));
        expect(normalized.colorMode).toBe(state.settings.colorMode);
        expect(state.prepCategories.length).toBeGreaterThan(0);
        expect(state.coachCategories.length).toBeGreaterThan(0);
      }
    });

    it('round-trips through IndexedDB and a new backup with deep record parity', async () => {
      const result = parseOk(name);
      const states = [result.accounts.gymnast, result.accounts.coach].filter((s): s is AppState => Boolean(s));
      for (const original of states) {
        await wipeStorage();
        await saveProfileState(original, { setActive: true, replaceAll: true });
        const loaded = await loadState();
        expect(canonicalState(loaded)).toEqual(canonicalState(original));
        const reparsed = parseBackupJson(createBackupJson(loaded));
        expect(reparsed.ok).toBe(true);
        if (!reparsed.ok) return;
        expect(reparsed.state.schemaVersion).toBe(SCHEMA_VERSION);
        expect(canonicalState(reparsed.state)).toEqual(canonicalState(original));
      }
    });
  });

  it('v1: a manual-D-score routine without slots gets useManualDScore', () => {
    const { state } = parseOk('backup-v1.json');
    expect(state.routines[0].useManualDScore).toBe(true);
    expect(state.skillAttempts).toHaveLength(1);
    expect(state.competitions).toHaveLength(1);
    expect(state.dayPlans).toEqual([]);
    expect(state.coachGroups).toEqual([]);
  });

  it('v5: legacy plan blocks are stripped, builtin Prep categories seeded, "system" colour mode preserved', () => {
    const { state } = parseOk('backup-v5.json');
    expect(state.dayPlans[0].sessions[0].blocks.map((b) => b.kind)).toEqual(['APPARATUS']);
    expect(state.planTemplates[0].days[0].sessions[0].blocks.map((b) => b.kind)).toEqual(['APPARATUS']);
    expect(state.prepCategories.some((c) => c.isBuiltin)).toBe(true);
    expect(state.settings.colorMode).toBe('system');
  });

  it('v7 -> v8: remaps builtin Prep tones/order (warmup -> FX, rehab -> PH) while keeping custom categories', () => {
    const legacy = emptyState();
    legacy.schemaVersion = 7;
    legacy.prepCategories = [
      { id: 'conditioning', nameEn: 'Conditioning', nameIt: 'Preparazione fisica', icon: 'DUMBBELL', tone: 'COND', isBuiltin: true, order: 0 },
      { id: 'warmup', nameEn: 'Warm-up', nameIt: 'Riscaldamento', icon: 'FLAME', tone: 'DAILY', isBuiltin: true, order: 2 },
      { id: 'rehab', nameEn: 'Rehab', nameIt: 'Riabilitazione', icon: 'HEART_PULSE', tone: 'FX', isBuiltin: true, order: 5 },
      { id: 'custom_sr', nameEn: 'Ring strength', icon: 'DUMBBELL', tone: 'SR', isBuiltin: false, order: 99 },
    ];
    const migrated = migrate(legacy, 7);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated.prepCategories[0].id).toBe('warmup');
    expect(migrated.prepCategories[0].tone).toBe('FX');
    expect(migrated.prepCategories.find((c) => c.id === 'rehab')?.tone).toBe('PH');
    expect(migrated.prepCategories.some((c) => c.id === 'custom_sr')).toBe(true);
  });

  it('v8: keeps Prep data and initialises Coach and Music stores', () => {
    const { state } = parseOk('backup-v8.json');
    expect(state.prepCategories.some((c) => c.id === 'prep-custom')).toBe(true);
    expect(state.prepLogs).toHaveLength(1);
    for (const store of ['coachPeople', 'coachGroups', 'coachAthletes', 'coachMusicTracks', 'coachMusicFolders', 'coachMusicAssignments'] as const) {
      expect(state[store]).toEqual([]);
    }
    expect(state.settings.coach).toBeDefined();
    expect(state.settings.hiddenPages).not.toContain('music');
  });

  it('v10 dual: keeps both accounts and migrates the disabled music page into hiddenPages', () => {
    const { accounts } = parseOk('backup-v10-dual.json');
    expect(accounts.gymnast?.skills).toHaveLength(1);
    expect(accounts.coach?.coachGroups).toHaveLength(1);
    expect(accounts.coach?.coachAthletes).toHaveLength(1);
    expect(accounts.coach?.coachMusicTracks).toHaveLength(1);
    expect(accounts.coach?.settings.hiddenPages).toContain('music');
    expect(accounts.gymnast?.settings.hiddenPages).not.toContain('music');
  });

  it('v11: upgrades old default focusTimerPresets [30, 60, 120] to [30, 60, 120, 300] while preserving custom or empty lists', () => {
    const { state } = parseOk('backup-v11.json');
    expect(state.settings.focusTimerPresets).toEqual([30, 60, 120, 300]);

    const rawCustom = JSON.parse(read('backup-v11.json')) as { state: AppState };
    rawCustom.state.settings.focusTimerPresets = [45, 90];
    const parsedCustom = parseBackupJson(JSON.stringify(rawCustom));
    expect(parsedCustom.ok && parsedCustom.state.settings.focusTimerPresets).toEqual([45, 90]);

    const rawEmpty = JSON.parse(read('backup-v11.json')) as { state: AppState };
    rawEmpty.state.settings.focusTimerPresets = [];
    const parsedEmpty = parseBackupJson(JSON.stringify(rawEmpty));
    expect(parsedEmpty.ok && parsedEmpty.state.settings.focusTimerPresets).toEqual([]);
  });

  it('v13: hides Strap Bar (SB) by default for non-Gold-Allieve profiles', () => {
    const { state } = parseOk('backup-v13.json');
    expect(state.settings.hiddenApparatus).toContain('SB');
  });

  it('v14 -> v15: hides MT for non-Silver-LA-LC MAG profiles, keeps MT visible for Silver LA-LC, and preserves GAM fields in backups', () => {
    const { state } = parseOk('backup-v14.json');
    expect(state.settings.hiddenApparatus).toContain('MT');

    const silverProfile: GymnastProfile = {
      id: 'mag-silver',
      name: 'Marco',
      discipline: 'MAG',
      category: 'ALLIEVE',
      track: 'SILVER',
      gamSilverLevel: 'LB',
      gamSilverAgeGroup: 'A2',
      language: 'it',
      onboardingCompleted: true,
    };
    const silverV14: AppState = {
      ...emptyState(),
      schemaVersion: 14,
      profile: silverProfile,
      settings: { ...defaultSettings('MAG'), hiddenApparatus: ['SB'] },
    };
    const migratedSilver = migrate(silverV14, 14);
    expect(migratedSilver.settings.hiddenApparatus).not.toContain('MT');

    const reparsed = parseBackupJson(createBackupJson(migratedSilver));
    expect(reparsed.ok).toBe(true);
    if (reparsed.ok) {
      expect(reparsed.state.profile?.gamSilverLevel).toBe('LB');
      expect(reparsed.state.profile?.gamSilverAgeGroup).toBe('A2');
    }
  });

  it('v15 -> v16: adds coachAthleteDiaries store and preserves Group Mode PIN settings & athlete diaries across backup round-trip', async () => {
    const { state } = parseOk('backup-v15.json');
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.coachAthleteDiaries).toEqual([]);
    expect(state.coachGroups).toHaveLength(1);

    const withDiary: AppState = {
      ...state,
      settings: {
        ...state.settings,
        coach: {
          enabledWidgets: ['timer1', 'timer2', 'counter', 'challenge'],
          defaultBlockMinutes: 30,
          groupMode: {
            pin: '0420',
            lockApparatusTab: true,
            keepScreenAwake: true,
            androidPinScreen: false,
            lastGroupId: 'grp-v15',
          },
        },
      },
      coachAthleteDiaries: [
        {
          id: 'ath-v15-1',
          athleteId: 'ath-v15-1',
          skills: [
            {
              id: 'sk-1',
              source: 'CUSTOM',
              discipline: 'WAG',
              apparatus: 'BB',
              nameEn: 'Back handspring',
              hasLanding: false,
              shorthandSvgPath: 'https://evil.example/x.svg',
              tags: [],
              createdAt: '2026-12-20T10:00:00.000Z',
            },
          ],
          learningSkills: [],
          routines: [],
          routineAttempts: [],
          vaultAttempts: [],
          skillAttempts: [
            {
              id: 'att-1',
              date: '2026-12-20',
              loggedAt: '2026-12-20T10:05:00.000Z',
              apparatus: 'BB',
              skillId: 'sk-1',
              nailed: true,
            },
          ],
          prepLogs: [],
          dayMeta: [],
          counter: { mode: 'TAP', count: 7, entries: [], note: '' },
          updatedAt: '2026-12-20T10:05:00.000Z',
        },
      ],
    };

    const reparsed = parseBackupJson(createBackupJson(withDiary));
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;
    expect(reparsed.state.settings.coach?.groupMode?.pin).toBeUndefined();
    expect(reparsed.state.settings.coach?.groupMode?.pinHash).toBeUndefined();
    expect(reparsed.state.settings.coach?.groupMode?.recoveryQuestion).toBeUndefined();
    expect(reparsed.state.settings.coach?.groupMode?.recoveryAnswerHash).toBeUndefined();
    expect(reparsed.state.settings.coach?.groupMode?.lastGroupId).toBe('grp-v15');
    expect(reparsed.state.settings.coach?.groupMode?.lockApparatusTab).toBe(true);
    expect(reparsed.state.coachAthleteDiaries).toHaveLength(1);
    expect(reparsed.state.coachAthleteDiaries[0].skills[0].shorthandSvgPath).toBeNull();
    expect(reparsed.state.coachAthleteDiaries[0].skillAttempts).toHaveLength(1);
    expect(reparsed.state.coachAthleteDiaries[0].counter?.count).toBe(7);

    await wipeStorage();
    await saveProfileState(reparsed.state, { setActive: true, replaceAll: true });
    const reloaded = await loadState();
    expect(canonicalState(reloaded)).toEqual(canonicalState(reparsed.state));
  });

  it('v16 -> v17: adds coachAthleteDayPlans and coachAthleteRecurringPlans stores and round-trips through backup and IDB', async () => {
    const { state } = parseOk('backup-v16.json');
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.coachAthleteDayPlans).toEqual([]);
    expect(state.coachAthleteRecurringPlans).toEqual([]);

    const withOverrides: AppState = {
      ...state,
      coachAthleteDayPlans: [
        {
          id: '2026-12-24:grp-v16:ath-v16-1',
          date: '2026-12-24',
          groupId: 'grp-v16',
          athleteId: 'ath-v16-1',
          isRest: false,
          sessions: [
            {
              id: 'sess-ath-1',
              groupId: 'grp-v16',
              startTime: '16:30',
              endTime: '17:30',
              name: 'WAG Gold',
              isRest: false,
              blocks: [
                {
                  id: 'blk-ath-1',
                  kind: 'APPARATUS',
                  startTime: '16:30',
                  endTime: '17:30',
                  minutes: 60,
                  splitBySubgroup: false,
                  activity: 'BB',
                  notes: 'Modified beam',
                },
              ],
            },
          ],
          updatedAt: '2026-12-24T10:00:00.000Z',
        },
      ],
      coachAthleteRecurringPlans: [
        {
          id: 'grp-v16:ath-v16-1:wed',
          groupId: 'grp-v16',
          athleteId: 'ath-v16-1',
          weekday: 'wed',
          isRest: true,
          sessions: [],
          updatedAt: '2026-12-24T10:00:00.000Z',
        },
      ],
    };

    const reparsed = parseBackupJson(createBackupJson(withOverrides));
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;
    expect(reparsed.state.coachAthleteDayPlans).toHaveLength(1);
    expect(reparsed.state.coachAthleteRecurringPlans).toHaveLength(1);

    await wipeStorage();
    await saveProfileState(reparsed.state, { setActive: true, replaceAll: true });
    const reloaded = await loadState();
    expect(canonicalState(reloaded)).toEqual(canonicalState(reparsed.state));
  });
});
