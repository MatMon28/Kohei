/** Minimal promise wrapper around IndexedDB (no dependency). One database, one object store per entity. */
const DB_NAME = 'kohei';
const DB_VERSION = 6;

export const STORE_META = 'meta';         // out-of-line keys: schemaVersion, activeProfileId
export const STORE_PROFILES = 'profiles'; // keyPath `id`
export const STORE_SETTINGS = 'settings'; // keyPath `profileId`
export const STORE_AUDIO_BLOBS = 'audioBlobs'; // out-of-line key = trackId, value = Blob
/** Entity stores: keyPath `key`, every record carries `profileId`. The list lives in `storeRegistry.ts` (single source of truth). */
import { ENTITY_STORES } from './storeRegistry';
export { ENTITY_STORES };
export type { EntityStore } from './storeRegistry';

let dbPromise: Promise<IDBDatabase | null> | null = null;
let openDbInstance: IDBDatabase | null = null;

/** Closes any open IndexedDB handle and clears the cached connection promise. */
export function closeDb(): void {
  try {
    openDbInstance?.close();
  } catch { /* already closed */ }
  openDbInstance = null;
  dbPromise = null;
}

/** Resolves `null` when IndexedDB is missing or blocked (private mode, old webviews): callers fall back. */
export function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { dbPromise = null; resolve(null); return; }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      dbPromise = null;
      resolve(null);
      return;
    }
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
      openDbInstance = db;
      db.onversionchange = () => {
        if (openDbInstance === db) openDbInstance = null;
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        if (openDbInstance === db) openDbInstance = null;
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => { dbPromise = null; resolve(null); };
    request.onblocked = () => { dbPromise = null; resolve(null); };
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

/** Closes the connection and deletes the whole database (Settings > Reset). Returns true if deleted cleanly. */
export async function deleteDatabase(): Promise<boolean> {
  const db = await openDb();
  try {
    db?.close();
  } catch { /* already closed */ }
  openDbInstance = null;
  dbPromise = null;
  if (typeof indexedDB === 'undefined') return true;

  const attemptDelete = () =>
    new Promise<'ok' | 'blocked' | 'error'>((resolve) => {
      try {
        const request = indexedDB.deleteDatabase(DB_NAME);
        request.onsuccess = () => resolve('ok');
        request.onerror = () => resolve('error');
        request.onblocked = () => resolve('blocked');
      } catch {
        resolve('error');
      }
    });

  const first = await attemptDelete();
  if (first === 'ok') return true;
  if (first === 'blocked') {
    await new Promise((r) => setTimeout(r, 80));
    const retry = await attemptDelete();
    return retry === 'ok';
  }
  return false;
}
