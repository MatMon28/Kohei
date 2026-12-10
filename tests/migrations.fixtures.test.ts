import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultSettings, normalizeSettings } from '../src/context/appStorage';
import { loadState, saveProfileState, wipeStorage } from '../src/storage/repository';
import { SCHEMA_VERSION } from '../src/storage/migrations';
import { ENTITY_STORES } from '../src/storage/storeRegistry';
import type { AppState } from '../src/types';
import { createBackupJson, parseBackupJson } from '../src/utils/backup';

const FIXTURE_DIR = join(__dirname, 'fixtures');
const fixtureNames = readdirSync(FIXTURE_DIR).filter((f) => /^backup-.*\.json$/.test(f)).sort();
const read = (name: string): string => readFileSync(join(FIXTURE_DIR, name), 'utf8');

function parseOk(name: string) {
  const result = parseBackupJson(read(name));
  if (!result.ok) throw new Error(`${name} failed to parse: ${result.error}`);
  return result;
}

const counts = (state: AppState): Record<string, number> =>
  Object.fromEntries(ENTITY_STORES.map((store) => [store, (state[store] as unknown[]).length]));

describe('frozen historical backup fixtures', () => {
  it('ships fixtures for every historical step', () => {
    expect(fixtureNames).toEqual(['backup-v1.json', 'backup-v10-dual.json', 'backup-v11.json', 'backup-v12.json', 'backup-v13.json', 'backup-v14.json', 'backup-v5.json', 'backup-v8.json']);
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

    it('round-trips through IndexedDB and a new backup without losing records', async () => {
      const result = parseOk(name);
      const states = [result.accounts.gymnast, result.accounts.coach].filter((s): s is AppState => Boolean(s));
      for (const original of states) {
        await wipeStorage();
        await saveProfileState(original, { setActive: true, replaceAll: true });
        const loaded = await loadState();
        expect(counts(loaded)).toEqual(counts(original));
        const reparsed = parseBackupJson(createBackupJson(loaded));
        expect(reparsed.ok).toBe(true);
        if (!reparsed.ok) return;
        expect(reparsed.state.schemaVersion).toBe(SCHEMA_VERSION);
        expect(counts(reparsed.state)).toEqual(counts(original));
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

  it('v5: legacy plan blocks are stripped, builtin Prep categories seeded, "system" colour mode normalised', () => {
    const { state } = parseOk('backup-v5.json');
    expect(state.dayPlans[0].sessions[0].blocks.map((b) => b.kind)).toEqual(['APPARATUS']);
    expect(state.planTemplates[0].days[0].sessions[0].blocks.map((b) => b.kind)).toEqual(['APPARATUS']);
    expect(state.prepCategories.some((c) => c.isBuiltin)).toBe(true);
    expect(state.settings.colorMode).toBe('light');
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

  it('v11: upgrades old default focusTimerPresets [30, 60, 120] to [30, 60, 120, 300]', () => {
    const { state } = parseOk('backup-v11.json');
    expect(state.settings.focusTimerPresets).toEqual([30, 60, 120, 300]);
  });

  it('v11: preserves custom or empty focusTimerPresets', () => {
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

  it('v14: hides Mini-Trampoline (MT) by default for existing non-Silver-LA-LC MAG profiles', () => {
    const { state } = parseOk('backup-v14.json');
    expect(state.settings.hiddenApparatus).toContain('MT');
  });

  it('defaultSettings stays a valid baseline for the fixtures', () => {
    expect(defaultSettings('MAG').colorMode).toBe('light');
  });
});
