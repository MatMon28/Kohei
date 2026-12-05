import { registerPlugin } from '@capacitor/core';
import { isAndroidApp } from '../utils/android';
import { isIosDevice } from '../utils/pwaInstall';
import { requestResult, STORE_AUDIO_BLOBS, withStores } from './idb';

export interface NativePendingAudioImport {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  durationSeconds: number;
  sizeBytes: number;
  nativeFilePath: string;
}

export interface NativeMusicBundleExportResult {
  bytes: number;
  cancelled?: boolean;
  trackCount?: number;
}

export interface NativeMusicBundleImportResult {
  manifestJson: string;
  importedTracks: Array<{
    trackId: string;
    nativeFilePath: string;
    sizeBytes: number;
    durationSeconds: number;
  }>;
}

interface KoheiMusicImportPlugin {
  takePendingImports(): Promise<{ items: NativePendingAudioImport[] }>;
  deleteAudioFile(options: { relativePath: string }): Promise<void>;
  clearAllAudioFiles(): Promise<void>;
  saveAudioFile(options: { trackId: string; ext: string; base64: string }): Promise<{ nativeFilePath: string }>;
  getAudioFileUri(options: { relativePath: string }): Promise<{ uri: string }>;
  exportMusicBundleZip(options: {
    manifestJson: string;
    filename: string;
    tracks: Array<{ id: string; nativeFilePath: string; entryName: string }>;
    language?: string;
  }): Promise<NativeMusicBundleExportResult>;
  importMusicBundleZip(options: { base64?: string; existingTrackIds: string[] }): Promise<NativeMusicBundleImportResult>;
  addListener(eventName: 'musicImportPending', listenerFunc: () => void): Promise<{ remove: () => Promise<void> }>;
}

const KoheiMusicImport = registerPlugin<KoheiMusicImportPlugin>('KoheiMusicImport');

const SHARE_INBOX_DB = 'kohei-share-inbox';
const SHARE_INBOX_STORE = 'pendingAudioImports';

const MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'application/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/webm': 'webm',
  'audio/flac': 'flac',
};

export function audioExtensionForMime(mimeType: string, filename?: string): string {
  const normalized = mimeType.toLowerCase().split(';')[0].trim();
  if (MIME_TO_EXT[normalized]) return MIME_TO_EXT[normalized];
  if (filename) {
    const dot = filename.lastIndexOf('.');
    if (dot >= 0 && dot < filename.length - 1) {
      const ext = filename.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (ext) return ext;
    }
  }
  return 'mp3';
}

export function isIosBrowser(): boolean {
  return !isAndroidApp() && isIosDevice();
}

export async function saveAudioBlob(trackId: string, blob: Blob): Promise<void> {
  await withStores([STORE_AUDIO_BLOBS], 'readwrite', (tx) => {
    tx.objectStore(STORE_AUDIO_BLOBS).put(blob, trackId);
  });
}

export async function getAudioBlob(trackId: string): Promise<Blob | null> {
  try {
    return await withStores([STORE_AUDIO_BLOBS], 'readonly', async (tx) => {
      const result = await requestResult(tx.objectStore(STORE_AUDIO_BLOBS).get(trackId) as IDBRequest<Blob | undefined>);
      return result ?? null;
    });
  } catch {
    return null;
  }
}

export async function deleteAudioBlob(trackId: string): Promise<void> {
  try {
    await withStores([STORE_AUDIO_BLOBS], 'readwrite', (tx) => {
      tx.objectStore(STORE_AUDIO_BLOBS).delete(trackId);
    });
  } catch {
    /* ignore */
  }
}

export async function clearAllAudioBlobs(): Promise<void> {
  try {
    await withStores([STORE_AUDIO_BLOBS], 'readwrite', (tx) => {
      tx.objectStore(STORE_AUDIO_BLOBS).clear();
    });
  } catch {
    /* ignore */
  }
}

export async function listAudioBlobIds(): Promise<string[]> {
  try {
    return await withStores([STORE_AUDIO_BLOBS], 'readonly', async (tx) => {
      const keys = await requestResult(tx.objectStore(STORE_AUDIO_BLOBS).getAllKeys());
      return keys.map(String);
    });
  } catch {
    return [];
  }
}

/** Deletes binary audio for tracks removed permanently after undo expiration. */
export async function deleteTrackBinaries(tracks: Array<{ id: string; nativeFilePath?: string }>): Promise<void> {
  for (const track of tracks) {
    if (isAndroidApp() && track.nativeFilePath) {
      try {
        await KoheiMusicImport.deleteAudioFile({ relativePath: track.nativeFilePath });
      } catch {
        /* ignore */
      }
    } else {
      await deleteAudioBlob(track.id);
    }
  }
}

export async function clearAllAudioBinaries(): Promise<void> {
  if (isAndroidApp()) {
    try {
      await KoheiMusicImport.clearAllAudioFiles();
    } catch {
      /* ignore */
    }
  }
  await clearAllAudioBlobs();
}

/** Deletes the `kohei-share-inbox` IndexedDB used by the PWA share-target service worker. */
export async function clearShareInboxDb(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(SHARE_INBOX_DB);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Reads & clears files staged by the PWA Service Worker (`kohei-share-inbox`). */
export async function consumePendingPwaAudioImports(): Promise<File[]> {
  if (typeof indexedDB === 'undefined' || isAndroidApp()) return [];
  return new Promise((resolve) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(SHARE_INBOX_DB, 1);
    } catch {
      resolve([]);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_INBOX_STORE)) {
        db.createObjectStore(SHARE_INBOX_STORE, { autoIncrement: true });
      }
    };
    req.onerror = () => resolve([]);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_INBOX_STORE)) {
        db.close();
        resolve([]);
        return;
      }
      try {
        const tx = db.transaction(SHARE_INBOX_STORE, 'readwrite');
        const store = tx.objectStore(SHARE_INBOX_STORE);
        const getReq = store.getAll();
        getReq.onsuccess = () => {
          const rows = (getReq.result ?? []) as Array<{ name?: string; type?: string; blob?: Blob } | File>;
          store.clear();
          const files: File[] = [];
          for (const row of rows) {
            if (row instanceof File) {
              files.push(row);
            } else if (row && row.blob instanceof Blob) {
              files.push(new File([row.blob], row.name || 'audio.mp3', { type: row.type || row.blob.type || 'audio/mpeg' }));
            }
          }
          tx.oncomplete = () => { db.close(); resolve(files); };
          tx.onerror = () => { db.close(); resolve(files); };
        };
        getReq.onerror = () => { db.close(); resolve([]); };
      } catch {
        db.close();
        resolve([]);
      }
    };
  });
}

export async function takePendingNativeAudioImports(): Promise<NativePendingAudioImport[]> {
  if (!isAndroidApp()) return [];
  try {
    const res = await KoheiMusicImport.takePendingImports();
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

export function onNativeMusicImportPending(listener: () => void): () => void {
  if (!isAndroidApp()) return () => {};
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  void KoheiMusicImport.addListener('musicImportPending', listener)
    .then((h) => {
      if (removed) void h.remove();
      else handle = h;
    })
    .catch(() => {});
  return () => {
    removed = true;
    void handle?.remove();
  };
}

export async function saveNativeAudioFile(trackId: string, ext: string, base64: string): Promise<string> {
  const res = await KoheiMusicImport.saveAudioFile({ trackId, ext, base64 });
  return res.nativeFilePath;
}

export async function getNativeAudioFileUri(relativePath: string): Promise<string | null> {
  if (!isAndroidApp() || !relativePath) return null;
  try {
    const res = await KoheiMusicImport.getAudioFileUri({ relativePath });
    return res.uri || null;
  } catch {
    return null;
  }
}

export async function exportNativeMusicBundleZip(
  manifestJson: string,
  filename: string,
  tracks: Array<{ id: string; nativeFilePath: string; entryName: string }>,
  language?: string,
): Promise<NativeMusicBundleExportResult> {
  return KoheiMusicImport.exportMusicBundleZip({ manifestJson, filename, tracks, language });
}

export async function importNativeMusicBundleZip(
  base64: string,
  existingTrackIds: string[],
): Promise<NativeMusicBundleImportResult> {
  return KoheiMusicImport.importMusicBundleZip({ base64, existingTrackIds });
}

export function probeAudioDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(0);
      return;
    }
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    let settled = false;
    const finish = (sec: number) => {
      if (settled) return;
      settled = true;
      audio.src = '';
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(sec) && sec > 0 ? Math.round(sec * 100) / 100 : 0);
    };
    const timer = setTimeout(() => finish(0), 4000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      clearTimeout(timer);
      finish(audio.duration);
    };
    audio.onerror = () => {
      clearTimeout(timer);
      finish(0);
    };
    audio.src = url;
  });
}
