import type { AppState, GymnastProfile, Settings } from '../types';
import { emptyState } from '../context/appStorage';
import { clearBootCache, FALLBACK_KEY, readBootCache } from './bootCache';
import { clearFocusSession } from './focusSession';
import { clearUiState } from './uiState';
import {
  deleteDatabase, ENTITY_STORES, openDb, requestResult, STORE_META, STORE_PROFILES, STORE_SETTINGS, withStores,
  type EntityStore,
} from './idb';
import { migrate, SCHEMA_VERSION } from './migrations';

/** Key of a record inside its store. Day logs and day plans are keyed by day, week plans by weekStart, everything else by UUID. */
const recordKey = (store: EntityStore, record: unknown): string => {
  if (store === 'dayMeta' || store === 'dayPlans') return (record as { date: string }).date;
  if (store === 'weekPlans') return (record as { weekStart: string }).weekStart;
  return (record as { id: string }).id;
};

let idbAvailable = true;

/** Reads the athlete's whole state. Resolves an empty state (onboarding) when nothing is stored. */
export async function loadState(): Promise<AppState> {
  const db = await openDb();
  if (!db) {
    idbAvailable = false;
    return loadFallback();
  }
  try {
    return await withStores([STORE_META, STORE_PROFILES, STORE_SETTINGS, ...ENTITY_STORES], 'readonly', async (tx) => {
      const meta = tx.objectStore(STORE_META);
      const [version, activeId] = await Promise.all([
        requestResult<number | undefined>(meta.get('schemaVersion')),
        requestResult<string | undefined>(meta.get('activeProfileId')),
      ]);
      if (!activeId) return emptyState(readBootCache());
      const [profile, settingsRow] = await Promise.all([
        requestResult<GymnastProfile | undefined>(tx.objectStore(STORE_PROFILES).get(activeId)),
        requestResult<(Settings & { profileId: string }) | undefined>(tx.objectStore(STORE_SETTINGS).get(activeId)),
      ]);
      if (!profile) return emptyState(readBootCache());
      const base = emptyState(readBootCache());
      const state: AppState = { ...base, profile };
      if (settingsRow) {
        const { profileId: _profileId, ...settings } = settingsRow;
        state.settings = settings as Settings;
      }
      await Promise.all(ENTITY_STORES.map(async (name) => {
        const rows = await requestResult<Array<{ profileId: string; key: string; value: unknown }>>(
          tx.objectStore(name).index('profileId').getAll(activeId),
        );
        (state[name] as unknown[]) = rows.map((row) => row.value);
      }));
      return migrate(state, version ?? SCHEMA_VERSION);
    });
  } catch (error) {
    console.error('Could not read the diary from IndexedDB', error);
    return emptyState(readBootCache());
  }
}

function loadFallback(): AppState {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return emptyState(readBootCache());
    const stored = JSON.parse(raw) as AppState;
    return migrate({ ...emptyState(readBootCache()), ...stored }, stored.schemaVersion ?? SCHEMA_VERSION);
  } catch {
    return emptyState(readBootCache());
  }
}

let queue: Promise<void> = Promise.resolve();

/**
 * Write-through persistence: compares two state objects by reference and writes only the records that changed,
 * in one transaction. Calls are chained so writes land in the order the changes were made.
 */
export function persistState(prev: AppState, next: AppState): Promise<void> {
  queue = queue.then(() => writeDiff(prev, next)).catch((error) => { console.error('Could not save the diary', error); });
  return queue;
}

async function writeDiff(prev: AppState, next: AppState): Promise<void> {
  if (!idbAvailable) {
    try { localStorage.setItem(FALLBACK_KEY, JSON.stringify(next)); } catch { /* quota: keep the session alive */ }
    return;
  }
  const profile = next.profile;
  if (!profile) return; // nothing is stored before onboarding is completed
  const profileChanged = prev.profile !== profile;
  const firstWrite = prev.profile?.id !== profile.id;
  const settingsChanged = firstWrite || prev.settings !== next.settings;
  const changedStores = ENTITY_STORES.filter((name) => firstWrite || prev[name] !== next[name]);
  if (!profileChanged && !settingsChanged && !changedStores.length) return;

  await withStores([STORE_META, STORE_PROFILES, STORE_SETTINGS, ...changedStores], 'readwrite', (tx) => {
    if (profileChanged || firstWrite) {
      tx.objectStore(STORE_PROFILES).put(profile);
      tx.objectStore(STORE_META).put(profile.id, 'activeProfileId');
      tx.objectStore(STORE_META).put(next.schemaVersion, 'schemaVersion');
    }
    if (settingsChanged) tx.objectStore(STORE_SETTINGS).put({ ...next.settings, profileId: profile.id });
    for (const name of changedStores) {
      const store = tx.objectStore(name);
      const before = new Map<string, unknown>();
      if (!firstWrite) for (const record of prev[name] as unknown[]) before.set(recordKey(name, record), record);
      for (const record of next[name] as unknown[]) {
        const id = recordKey(name, record);
        if (before.get(id) !== record) store.put({ key: `${profile.id}:${id}`, profileId: profile.id, value: record });
        before.delete(id);
      }
      for (const id of before.keys()) store.delete(`${profile.id}:${id}`);
    }
  });
}

/** Deletes every stored byte: the database, the bootstrap cache and the fallback copy. */
export async function wipeStorage(): Promise<void> {
  await queue;
  clearBootCache();
  clearUiState();
  clearFocusSession();
  await deleteDatabase();
}

export interface StorageInfo { usedBytes?: number; quotaBytes?: number; persistent?: boolean; engine: 'IndexedDB' | 'localStorage' }

export async function getStorageInfo(): Promise<StorageInfo> {
  const info: StorageInfo = { engine: idbAvailable ? 'IndexedDB' : 'localStorage' };
  try {
    const estimate = await navigator.storage?.estimate?.();
    info.usedBytes = estimate?.usage;
    info.quotaBytes = estimate?.quota;
    info.persistent = await navigator.storage?.persisted?.();
  } catch { /* estimate is optional */ }
  return info;
}
