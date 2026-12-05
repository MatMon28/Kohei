import type { AppState, GymnastProfile, Settings } from '../types';
import { emptyState } from '../context/appStorage';
import { clearAllAudioBinaries, clearShareInboxDb } from './audioStore';
import { clearBootCache, FALLBACK_KEY, readBootCache } from './bootCache';
import { clearFocusSession } from './focusSession';
import { clearUiState } from './uiState';
import {
  deleteDatabase, ENTITY_STORES, openDb, requestResult, STORE_META, STORE_PROFILES, STORE_SETTINGS, withStores,
  type EntityStore,
} from './idb';
import { migrate, SCHEMA_VERSION } from './migrations';

/** Key of a record inside its store. Day logs and day plans are keyed by day, week plans by weekStart, everything else by id. */
const recordKey = (store: EntityStore, record: unknown): string => {
  if (store === 'dayMeta' || store === 'dayPlans') return (record as { date: string }).date;
  if (store === 'weekPlans') return (record as { weekStart: string }).weekStart;
  return (record as { id: string }).id;
};

let idbAvailable = true;

interface FallbackMultiStore {
  activeProfileId?: string;
  profiles: Record<string, AppState>;
}

function readFallbackStore(): FallbackMultiStore {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return { profiles: {} };
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && 'profiles' in parsed && !('schemaVersion' in parsed)) {
      const multi = parsed as FallbackMultiStore;
      return {
        activeProfileId: multi.activeProfileId,
        profiles: multi.profiles ?? {},
      };
    }
    const legacy = parsed as AppState;
    if (legacy?.profile?.id) {
      return { activeProfileId: legacy.profile.id, profiles: { [legacy.profile.id]: legacy } };
    }
    return { profiles: {} };
  } catch {
    return { profiles: {} };
  }
}

function writeFallbackStore(store: FallbackMultiStore): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(store));
  } catch { /* quota: keep session alive */ }
}

/** Reads the active profile's whole state. Resolves an empty state (onboarding) when nothing is stored. */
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
      return readProfileStateInTx(tx, activeId, version ?? SCHEMA_VERSION);
    });
  } catch (error) {
    console.error('Could not read the diary from IndexedDB', error);
    return emptyState(readBootCache());
  }
}

async function readProfileStateInTx(tx: IDBTransaction, profileId: string, version: number): Promise<AppState> {
  const [profile, settingsRow] = await Promise.all([
    requestResult<GymnastProfile | undefined>(tx.objectStore(STORE_PROFILES).get(profileId)),
    requestResult<(Settings & { profileId: string }) | undefined>(tx.objectStore(STORE_SETTINGS).get(profileId)),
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
      tx.objectStore(name).index('profileId').getAll(profileId),
    );
    (state[name] as unknown[]) = rows.map((row) => row.value);
  }));
  return migrate(state, version);
}

function loadFallback(profileId?: string): AppState {
  const store = readFallbackStore();
  const targetId = profileId ?? store.activeProfileId;
  if (!targetId || !store.profiles[targetId]) return emptyState(readBootCache());
  const stored = store.profiles[targetId];
  return migrate({ ...emptyState(readBootCache()), ...stored }, stored.schemaVersion ?? 1);
}

let queue: Promise<void> = Promise.resolve();

/** Awaits all pending write-through persistence operations. */
export async function flushPersistence(): Promise<void> {
  await queue;
}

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
    if (!next.profile) return;
    const store = readFallbackStore();
    store.activeProfileId = next.profile.id;
    store.profiles[next.profile.id] = next;
    writeFallbackStore(store);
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

/** Lists all profiles stored in IndexedDB (or fallback). */
export async function listProfiles(): Promise<GymnastProfile[]> {
  const db = await openDb();
  if (!db) {
    const store = readFallbackStore();
    return Object.values(store.profiles)
      .map((s) => s.profile)
      .filter((p): p is GymnastProfile => Boolean(p));
  }
  try {
    return await withStores([STORE_PROFILES], 'readonly', (tx) =>
      requestResult<GymnastProfile[]>(tx.objectStore(STORE_PROFILES).getAll()),
    );
  } catch {
    return [];
  }
}

/** Loads a specific profile's AppState without changing `activeProfileId`. */
export async function loadStateForProfile(profileId: string): Promise<AppState | null> {
  await queue;
  const db = await openDb();
  if (!db) {
    const store = readFallbackStore();
    if (!store.profiles[profileId]) return null;
    return loadFallback(profileId);
  }
  try {
    return await withStores([STORE_META, STORE_PROFILES, STORE_SETTINGS, ...ENTITY_STORES], 'readonly', async (tx) => {
      const version = (await requestResult<number | undefined>(tx.objectStore(STORE_META).get('schemaVersion'))) ?? SCHEMA_VERSION;
      const profile = await requestResult<GymnastProfile | undefined>(tx.objectStore(STORE_PROFILES).get(profileId));
      if (!profile) return null;
      return readProfileStateInTx(tx, profileId, version);
    });
  } catch {
    return null;
  }
}

/** Saves a complete AppState for a profile (used when creating a second profile or restoring). */
export async function saveProfileState(
  state: AppState,
  options: { setActive?: boolean; replaceAll?: boolean; replacedProfileId?: string } = {},
): Promise<void> {
  await queue;
  const profile = state.profile;
  if (!profile) return;
  const replacedId =
    options.replaceAll && options.replacedProfileId && options.replacedProfileId !== profile.id
      ? options.replacedProfileId
      : undefined;
  const db = await openDb();
  if (!db) {
    const store = readFallbackStore();
    if (replacedId) delete store.profiles[replacedId];
    if (options.setActive) store.activeProfileId = profile.id;
    store.profiles[profile.id] = state;
    writeFallbackStore(store);
    return;
  }
  await withStores([STORE_META, STORE_PROFILES, STORE_SETTINGS, ...ENTITY_STORES], 'readwrite', async (tx) => {
    if (replacedId) {
      tx.objectStore(STORE_PROFILES).delete(replacedId);
      tx.objectStore(STORE_SETTINGS).delete(replacedId);
    }
    tx.objectStore(STORE_PROFILES).put(profile);
    tx.objectStore(STORE_SETTINGS).put({ ...state.settings, profileId: profile.id });
    if (options.setActive) {
      tx.objectStore(STORE_META).put(profile.id, 'activeProfileId');
    }
    tx.objectStore(STORE_META).put(state.schemaVersion, 'schemaVersion');

    for (const name of ENTITY_STORES) {
      const store = tx.objectStore(name);
      if (replacedId) {
        const oldKeys = await requestResult<IDBValidKey[]>(store.index('profileId').getAllKeys(replacedId));
        for (const k of oldKeys) store.delete(k);
      }
      if (options.replaceAll) {
        const existingKeys = await requestResult<IDBValidKey[]>(store.index('profileId').getAllKeys(profile.id));
        for (const k of existingKeys) store.delete(k);
      }
      for (const record of state[name] as unknown[]) {
        const id = recordKey(name, record);
        store.put({ key: `${profile.id}:${id}`, profileId: profile.id, value: record });
      }
    }
  });
}

/** Deletes a profile and all of its settings and entity records (used when REPLACE restore changes profile.id). */
export async function deleteProfileData(profileId: string): Promise<void> {
  if (!profileId) return;
  await queue;
  const db = await openDb();
  if (!db) {
    const store = readFallbackStore();
    delete store.profiles[profileId];
    if (store.activeProfileId === profileId) {
      store.activeProfileId = Object.keys(store.profiles)[0] ?? null;
    }
    writeFallbackStore(store);
    return;
  }
  await withStores([STORE_META, STORE_PROFILES, STORE_SETTINGS, ...ENTITY_STORES], 'readwrite', async (tx) => {
    tx.objectStore(STORE_PROFILES).delete(profileId);
    tx.objectStore(STORE_SETTINGS).delete(profileId);
    const active = await requestResult<string | undefined>(tx.objectStore(STORE_META).get('activeProfileId'));
    if (active === profileId) {
      tx.objectStore(STORE_META).delete('activeProfileId');
    }
    for (const name of ENTITY_STORES) {
      const store = tx.objectStore(name);
      const existingKeys = await requestResult<IDBValidKey[]>(store.index('profileId').getAllKeys(profileId));
      for (const k of existingKeys) store.delete(k);
    }
  });
}

/** Switches `activeProfileId` and returns the loaded AppState for the target profile. */
export async function switchActiveProfile(profileId: string): Promise<AppState | null> {
  await queue;
  const db = await openDb();
  if (!db) {
    const store = readFallbackStore();
    if (!store.profiles[profileId]) return null;
    store.activeProfileId = profileId;
    writeFallbackStore(store);
    return loadFallback(profileId);
  }
  try {
    return await withStores([STORE_META, STORE_PROFILES, STORE_SETTINGS, ...ENTITY_STORES], 'readwrite', async (tx) => {
      const profile = await requestResult<GymnastProfile | undefined>(tx.objectStore(STORE_PROFILES).get(profileId));
      if (!profile) return null;
      tx.objectStore(STORE_META).put(profileId, 'activeProfileId');
      const version = (await requestResult<number | undefined>(tx.objectStore(STORE_META).get('schemaVersion'))) ?? SCHEMA_VERSION;
      return readProfileStateInTx(tx, profileId, version);
    });
  } catch {
    return null;
  }
}

/** Deletes every stored byte: the database, audio binaries, share inbox, bootstrap cache, and fallback copy. */
export async function wipeStorage(): Promise<void> {
  await queue;
  clearBootCache();
  clearUiState();
  clearFocusSession();
  try { localStorage.removeItem('kohei_coach_widgets'); } catch { /* ignore */ }
  await clearAllAudioBinaries();
  await clearShareInboxDb();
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
