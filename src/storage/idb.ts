/** Minimal promise wrapper around IndexedDB (no dependency). One database, one object store per entity. */
export const DB_NAME = 'kohei';
export const DB_VERSION = 6;

export const STORE_META = 'meta';         // out-of-line keys: schemaVersion, activeProfileId
export const STORE_PROFILES = 'profiles'; // keyPath `id`
export const STORE_SETTINGS = 'settings'; // keyPath `profileId`
export const STORE_AUDIO_BLOBS = 'audioBlobs'; // out-of-line key = trackId, value = Blob
/** Entity stores: keyPath `key`, every record carries `profileId` (namespaced for multi-athlete support). */
export const ENTITY_STORES = [
  'skills', 'learningSkills', 'routines', 'routineAttempts', 'vaultAttempts', 'skillAttempts',
  'prepCategories', 'prepPlans', 'prepLogs', 'dayMeta', 'competitions', 'dayPlans', 'weekPlans', 'planTemplates',
  'focusCounterLogs', 'focusChallengeLogs',
  'coachPeople', 'coachCategories', 'coachPlaces', 'coachGroups', 'coachAthletes', 'coachInjuries',
  'coachAttendance', 'coachNotes', 'coachRecurringPlans', 'coachDayPlans', 'coachPlanTemplates',
  'coachMusicTracks', 'coachMusicFolders', 'coachMusicAssignments',
] as const;
export type EntityStore = (typeof ENTITY_STORES)[number];

let dbPromise: Promise<IDBDatabase | null> | null = null;

/** Resolves `null` when IndexedDB is missing or blocked (private mode, old webviews): callers fall back. */
export function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    let request: IDBOpenDBRequest;
    try { request = indexedDB.open(DB_NAME, DB_VERSION); } catch { resolve(null); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META);
      if (!db.objectStoreNames.contains(STORE_PROFILES)) db.createObjectStore(STORE_PROFILES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) db.createObjectStore(STORE_SETTINGS, { keyPath: 'profileId' });
      if (!db.objectStoreNames.contains(STORE_AUDIO_BLOBS)) db.createObjectStore(STORE_AUDIO_BLOBS);
      for (const name of ENTITY_STORES) {
        if (db.objectStoreNames.contains(name)) continue;
        db.createObjectStore(name, { keyPath: 'key' }).createIndex('profileId', 'profileId', { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
  return dbPromise;
}

export const requestResult = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });

/** Runs `work` in one transaction and resolves when it has COMMITTED (not merely when the requests were queued). */
export async function withStores<T>(names: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T> | T): Promise<T> {
  const db = await openDb();
  if (!db) throw new DOMException('IndexedDB is unavailable', 'NotFoundError');
  return new Promise<T>((resolve, reject) => {
    let result: T;
    let tx: IDBTransaction;
    try { tx = db.transaction(names, mode); } catch (error) { reject(error); return; }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
    Promise.resolve(work(tx)).then((value) => { result = value; }, (error) => { try { tx.abort(); } catch { /* already done */ } reject(error); });
  });
}

/** Closes the connection and deletes the whole database (Settings > Reset). */
export async function deleteDatabase(): Promise<void> {
  const db = await openDb();
  db?.close();
  dbPromise = null;
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    try {
      const request = indexedDB.deleteDatabase(DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    } catch { resolve(); }
  });
}
