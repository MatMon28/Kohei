import type { CoachGroupModeSettings } from '../types';
import { backupFilename, createBackupJson, createMultiAccountBackupJson } from '../utils/backup';
import { stripCoachPinSecrets } from '../utils/coachPin';
import { ENTITY_STORES, openDb, requestResult, STORE_META, STORE_PROFILES, STORE_SETTINGS } from './idb';
import { FALLBACK_KEY } from './bootCache';
import { listProfiles, loadState, loadStateForProfile } from './repository';

export type EmergencyBackupSource = 'state' | 'indexeddb-raw' | 'localstorage-raw';

export interface EmergencyBackup {
  json: string;
  filename: string;
  source: EmergencyBackupSource;
}

function sanitizeRawSettingsRow(row: unknown): unknown {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const settings = row as Record<string, unknown>;
  const coach = settings.coach;
  if (!coach || typeof coach !== 'object' || Array.isArray(coach)) return row;
  const coachObj = coach as Record<string, unknown>;
  const groupMode = coachObj.groupMode;
  if (!groupMode || typeof groupMode !== 'object' || Array.isArray(groupMode)) return row;
  return {
    ...settings,
    coach: {
      ...coachObj,
      groupMode: stripCoachPinSecrets(groupMode as CoachGroupModeSettings),
    },
  };
}

/** Dumps every non-audio IndexedDB store (stripping local Coach PIN/recovery secrets), so the diary survives even when `loadState()` or migrations throw. */
async function dumpRawIndexedDb(): Promise<string | null> {
  const db = await openDb();
  if (!db) return null;
  const names = [STORE_META, STORE_PROFILES, STORE_SETTINGS, ...ENTITY_STORES];
  const stores: Record<string, unknown[]> = {};
  const tx = db.transaction(names, 'readonly');
  let rows = 0;
  for (const name of names) {
    if (name === STORE_META) {
      const store = tx.objectStore(name);
      const [keys, vals] = await Promise.all([
        requestResult<IDBValidKey[]>(store.getAllKeys()),
        requestResult<unknown[]>(store.getAll()),
      ]);
      stores[name] = keys.map((k, idx) => ({ key: String(k), value: vals[idx] }));
      rows += keys.length;
    } else {
      const all = await requestResult<unknown[]>(tx.objectStore(name).getAll());
      stores[name] = name === STORE_SETTINGS ? all.map(sanitizeRawSettingsRow) : all;
      rows += all.length;
    }
  }
  if (rows === 0) return null;
  return JSON.stringify({ format: 'kohei-emergency-raw-dump', exportedAt: new Date().toISOString(), stores }, null, 2);
}

/**
 * Builds the best available backup without relying on React or the app providers:
 * 1. a normal (single or multi-account) backup envelope from `loadState()` + `listProfiles()`;
 * 2. a raw IndexedDB dump; 3. the raw `localStorage` fallback copy.
 * Throws when nothing recoverable exists.
 */
export async function buildEmergencyBackup(): Promise<EmergencyBackup> {
  try {
    const state = await loadState();
    const profiles = typeof listProfiles === 'function' ? await listProfiles().catch(() => []) : [];
    if (profiles.length > 1) {
      const gymProf = profiles.find((p) => p.role !== 'COACH');
      const coachProf = profiles.find((p) => p.role === 'COACH');
      const gymnast = gymProf ? (gymProf.id === state.profile?.id ? state : (await loadStateForProfile(gymProf.id)) ?? undefined) : undefined;
      const coach = coachProf ? (coachProf.id === state.profile?.id ? state : (await loadStateForProfile(coachProf.id)) ?? undefined) : undefined;
      if (gymnast || coach) {
        const activeRole = state.profile?.role === 'COACH' ? 'COACH' : 'GYMNAST';
        return {
          json: createMultiAccountBackupJson({ gymnast, coach }, 'BOTH', activeRole),
          filename: backupFilename(),
          source: 'state',
        };
      }
    }
    if (state.profile) return { json: createBackupJson(state), filename: backupFilename(), source: 'state' };
  } catch (error) {
    console.error('Emergency backup: loadState failed, trying raw sources', error);
  }
  try {
    const dump = await dumpRawIndexedDb();
    if (dump) return { json: dump, filename: 'kohei_emergency_raw_dump.json', source: 'indexeddb-raw' };
  } catch (error) {
    console.error('Emergency backup: raw IndexedDB dump failed', error);
  }
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (raw) return { json: raw, filename: 'kohei_emergency_local_fallback.json', source: 'localstorage-raw' };
  } catch (error) {
    console.error('Emergency backup: localStorage read failed', error);
  }
  throw new Error('No saved data found to back up.');
}
