// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import {
  audioExtensionForMime,
  clearAllAudioBlobs,
  clearPendingPwaAudioImports,
  deleteAudioBlob,
  garbageCollectOrphanAudioBinaries,
  getAudioBlob,
  hasAudioBlob,
  listAudioBlobIds,
  peekPendingPwaAudioImports,
  saveAudioBlob,
} from '../src/storage/audioStore';
import { BOOT_KEY, FALLBACK_KEY, readBootCache, writeBootCache } from '../src/storage/bootCache';
import { buildEmergencyBackup } from '../src/storage/emergencyBackup';
import { closeDb, openDb, STORE_META, STORE_PROFILES, STORE_SETTINGS } from '../src/storage/idb';
import { SCHEMA_VERSION } from '../src/storage/migrations';
import {
  deleteProfileData,
  flushPersistence,
  getPersistenceError,
  hasPendingWrites,
  listProfiles,
  loadState,
  loadStateDetailed,
  loadStateForProfile,
  persistState,
  saveProfileState,
  switchActiveProfile,
  updateProfileSettings,
  wipeStorage,
} from '../src/storage/repository';
import type { AppState, Skill } from '../src/types';
import { parseBackupJson } from '../src/utils/backup';

function makeProfileState(id: string, role: 'GYMNAST' | 'COACH' = 'GYMNAST', name = 'Alex'): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id,
      role,
      name,
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
  };
}

function makeSkill(id: string, nameEn: string): Skill {
  return {
    id,
    source: 'CUSTOM',
    discipline: 'MAG',
    apparatus: 'FX',
    nameEn,
    difficultyValue: 0.2,
    hasLanding: true,
    shorthandSvgPath: null,
    tags: [],
    createdAt: '2026-01-01T00:00:00Z',
  };
}

describe('repository writeDiff, multi-profile switching, fallback mode & load errors', () => {
  beforeEach(async () => {
    await wipeStorage();
    localStorage.clear();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    closeDb();
    await wipeStorage();
    localStorage.clear();
  });

  it('persists incremental add, update, and delete diffs across stores and flushes sequentially', async () => {
    const s0 = emptyState();
    const s1: AppState = { ...makeProfileState('p1'), skills: [makeSkill('sk1', 'Whip'), makeSkill('sk2', 'Tuck')] };
    const s2: AppState = { ...s1, skills: [makeSkill('sk1', 'Whip Updated'), makeSkill('sk3', 'Pike')] };

    const p1 = persistState(s0, s1);
    const p2 = persistState(s1, s2);
    expect(hasPendingWrites()).toBe(true);
    await Promise.all([p1, p2]);
    await flushPersistence();
    expect(hasPendingWrites()).toBe(false);

    const loaded = await loadState();
    expect(loaded.skills.map((s) => [s.id, s.nameEn]).sort()).toEqual([
      ['sk1', 'Whip Updated'],
      ['sk3', 'Pike'],
    ]);
  });

  it('supports dual-profile switchActiveProfile and updateProfileSettings without clobbering entity stores', async () => {
    const gym: AppState = { ...makeProfileState('gym-1', 'GYMNAST', 'Marco'), skills: [makeSkill('sk1', 'Scale')] };
    const coach = makeProfileState('coach-1', 'COACH', 'Coach Sara');

    await saveProfileState(gym, { setActive: true, replaceAll: true });
    await saveProfileState(coach, { setActive: false, replaceAll: true });

    expect((await listProfiles()).map((p) => p.id).sort()).toEqual(['coach-1', 'gym-1']);

    await updateProfileSettings('gym-1', { ...gym.settings, colorMode: 'dark' });
    const reloadedGym = await loadStateForProfile('gym-1');
    expect(reloadedGym?.settings.colorMode).toBe('dark');
    expect(reloadedGym?.skills).toHaveLength(1);

    const switched = await switchActiveProfile('coach-1');
    expect(switched?.profile?.id).toBe('coach-1');
    expect((await loadState()).profile?.id).toBe('coach-1');
    expect(await switchActiveProfile('missing-id')).toBeNull();
  });

  it('detects legacy quota error codes (22 / NS_ERROR_DOM_QUOTA_REACHED) in persistence error state', async () => {
    const s1 = makeProfileState('p-quota');
    await persistState(emptyState(), s1);

    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw { name: 'NS_ERROR_DOM_QUOTA_REACHED', message: 'Storage full' };
    });
    const s2: AppState = { ...s1, skills: [makeSkill('sk-q', 'Full')] };
    await persistState(s1, s2);
    expect(getPersistenceError()?.isQuota).toBe(true);
  });

  it('falls back to localStorage multi-profile storage when IndexedDB is unavailable and flags loadError if boot cache exists', async () => {
    const gym = makeProfileState('fb-gym', 'GYMNAST', 'Fallback Athlete');
    writeBootCache(gym);
    expect(localStorage.getItem(BOOT_KEY)).not.toBeNull();
    expect(readBootCache().profile?.id).toBe('fb-gym');

    closeDb();
    vi.stubGlobal('indexedDB', undefined);

    // Boot cache indicates completed onboarding but fallback store is empty -> loadError reported
    const emptyRes = await loadStateDetailed();
    expect(emptyRes.loadError).toContain('IndexedDB');

    // Legacy single-AppState fallback record upgrades automatically
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(gym));
    const legacyLoaded = await loadStateDetailed();
    expect(legacyLoaded.loadError).toBeUndefined();
    expect(legacyLoaded.state.profile?.id).toBe('fb-gym');

    // Multi-profile save, settings update, switch, and delete all work in fallback mode
    const coach = makeProfileState('fb-coach', 'COACH', 'Fallback Coach');
    await saveProfileState(coach, { setActive: true, replaceAll: true });
    expect((await listProfiles()).map((p) => p.id).sort()).toEqual(['fb-coach', 'fb-gym']);
    await updateProfileSettings('fb-coach', { ...coach.settings, theme: 'pop' });
    expect((await loadStateForProfile('fb-coach'))?.settings.theme).toBe('pop');

    const backToGym = await switchActiveProfile('fb-gym');
    expect(backToGym?.profile?.name).toBe('Fallback Athlete');

    await deleteProfileData('fb-gym');
    expect((await listProfiles()).map((p) => p.id)).toEqual(['fb-coach']);
  });
});

describe('emergencyBackup 3-tier recovery waterfall', () => {
  beforeEach(async () => {
    await wipeStorage();
    localStorage.clear();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    closeDb();
    await wipeStorage();
    localStorage.clear();
  });

  it('tier 1 exports dual-account backup when both Gymnast and Coach profiles exist', async () => {
    const gym: AppState = { ...makeProfileState('g1', 'GYMNAST', 'Marco'), skills: [makeSkill('sk1', 'Roll')] };
    const coach = makeProfileState('c1', 'COACH', 'Coach Anna');
    await saveProfileState(gym, { setActive: true, replaceAll: true });
    await saveProfileState(coach, { setActive: false, replaceAll: true });

    const backup = await buildEmergencyBackup();
    expect(backup.source).toBe('state');
    const parsed = parseBackupJson(backup.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.accounts.gymnast?.skills).toHaveLength(1);
    expect(parsed.accounts.coach?.profile?.name).toBe('Coach Anna');
  });

  it('tier 2 raw IndexedDB dump round-trips back through parseBackupJson when activeProfileId is missing', async () => {
    // Seed profile + skill directly in IDB WITHOUT activeProfileId so loadState() returns empty profile
    const gym = makeProfileState('raw-p1', 'GYMNAST', 'Recovered');
    const db = await openDb();
    expect(db).not.toBeNull();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction([STORE_META, STORE_PROFILES, STORE_SETTINGS, 'skills'], 'readwrite');
      tx.objectStore(STORE_META).put(SCHEMA_VERSION, 'schemaVersion');
      tx.objectStore(STORE_PROFILES).put(gym.profile!);
      tx.objectStore(STORE_SETTINGS).put({
        ...gym.settings,
        profileId: 'raw-p1',
        coach: {
          enabledWidgets: ['timer1'],
          defaultBlockMinutes: 30,
          groupMode: {
            lockApparatusTab: true,
            keepScreenAwake: false,
            androidPinScreen: false,
            pin: '9999',
            pinHash: 'v1:0123456789abcdef0123456789abcdef:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
            recoveryQuestion: 'Gym?',
            recoveryAnswerHash: 'v1:0123456789abcdef0123456789abcdef:abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
          },
        },
      });
      tx.objectStore('skills').put({ key: 'raw-p1:sk1', profileId: 'raw-p1', value: makeSkill('sk1', 'Recovered Skill') });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const backup = await buildEmergencyBackup();
    expect(backup.source).toBe('indexeddb-raw');
    expect(backup.filename).toBe('kohei_emergency_raw_dump.json');
    expect(backup.json).not.toContain('9999');
    expect(backup.json).not.toContain('pinHash');
    expect(backup.json).not.toContain('recoveryQuestion');
    expect(backup.json).not.toContain('recoveryAnswerHash');

    const parsed = parseBackupJson(backup.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.profile?.name).toBe('Recovered');
    expect(parsed.state.skills.map((s) => s.nameEn)).toEqual(['Recovered Skill']);
  });

  it('tier 3 falls back to raw localStorage when IDB is unavailable, and throws when nothing is stored', async () => {
    closeDb();
    vi.stubGlobal('indexedDB', undefined);

    localStorage.setItem(FALLBACK_KEY, JSON.stringify({ corrupt: true }));
    const backup = await buildEmergencyBackup();
    expect(backup.source).toBe('localstorage-raw');
    expect(backup.filename).toBe('kohei_emergency_local_fallback.json');

    localStorage.removeItem(FALLBACK_KEY);
    await expect(buildEmergencyBackup()).rejects.toThrow(/No saved data/i);
  });
});

describe('audioStore binary lifecycle, orphan GC & PWA share inbox', () => {
  beforeEach(async () => {
    await wipeStorage();
  });

  afterEach(async () => {
    await wipeStorage();
  });

  it('maps MIME types and filename extensions accurately', () => {
    expect(audioExtensionForMime('audio/mpeg; codecs=mp3')).toBe('mp3');
    expect(audioExtensionForMime('audio/mp4')).toBe('m4a');
    expect(audioExtensionForMime('application/octet-stream', 'routine.FLAC')).toBe('flac');
    expect(audioExtensionForMime('application/octet-stream')).toBe('mp3');
  });

  it('supports blob CRUD, orphan garbage collection, and clearAllAudioBlobs', async () => {
    const keepBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/mpeg' });
    const orphanBlob = new Blob([new Uint8Array([5, 6])], { type: 'audio/mpeg' });
    const emptyBlob = new Blob([], { type: 'audio/mpeg' });

    await saveAudioBlob('track-keep', keepBlob);
    await saveAudioBlob('track-orphan', orphanBlob);
    await saveAudioBlob('track-empty', emptyBlob);

    expect(await hasAudioBlob('track-keep')).toBe(true);
    expect(await hasAudioBlob('track-empty')).toBe(false);
    expect((await getAudioBlob('track-keep'))?.size).toBe(4);
    expect((await listAudioBlobIds()).sort()).toEqual(['track-empty', 'track-keep', 'track-orphan']);

    await garbageCollectOrphanAudioBinaries(new Set(['track-keep']), new Set());
    expect(await listAudioBlobIds()).toEqual(['track-keep']);

    await deleteAudioBlob('track-keep');
    expect(await getAudioBlob('track-keep')).toBeNull();

    await saveAudioBlob('track-a', keepBlob);
    await saveAudioBlob('track-b', keepBlob);
    await clearAllAudioBlobs();
    expect(await listAudioBlobIds()).toEqual([]);
  });

  it('reads and clears staged audio files from the kohei-share-inbox IDB store', async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('kohei-share-inbox', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('pendingAudioImports')) {
          req.result.createObjectStore('pendingAudioImports', { autoIncrement: true });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('pendingAudioImports', 'readwrite');
        tx.objectStore('pendingAudioImports').add({
          name: 'floor.mp3',
          type: 'audio/mpeg',
          blob: new Blob([new Uint8Array([9, 8, 7])], { type: 'audio/mpeg' }),
        });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
      req.onerror = () => reject(req.error);
    });

    const staged = await peekPendingPwaAudioImports();
    expect(staged).toHaveLength(1);
    expect(staged[0]).toBeInstanceOf(File);
    expect(staged[0].name).toBe('floor.mp3');
    expect(staged[0].type).toBe('audio/mpeg');
    expect(staged[0].size).toBeGreaterThan(0);

    await clearPendingPwaAudioImports();
    expect(await peekPendingPwaAudioImports()).toEqual([]);
  });
});

describe('tabSync cross-tab BroadcastChannel isolation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('suppresses self-echo, notifies subscribers on remote messages, and handles unsubscribe cleanly', async () => {
    vi.resetModules();
    const channels: FakeBroadcastChannel[] = [];
    class FakeBroadcastChannel {
      name: string;
      onmessage: ((event: MessageEvent) => void) | null = null;
      constructor(name: string) {
        this.name = name;
        channels.push(this);
      }
      postMessage(data: unknown) {
        for (const ch of channels) {
          ch.onmessage?.({ data } as MessageEvent);
        }
      }
    }

    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const { broadcastTabSync, subscribeTabSync } = await import('../src/storage/tabSync');
    const received: unknown[] = [];
    const unsubscribe = subscribeTabSync((msg) => received.push(msg));

    // Self-echo must be ignored
    broadcastTabSync({ type: 'state-committed', profileId: 'p1' });
    expect(received).toHaveLength(0);

    // Remote sender triggers listener (including wipe-requested closing IDB safely)
    channels[0]?.onmessage?.({ data: { type: 'profile-switched', profileId: 'p2', senderId: 'other-tab' } } as MessageEvent);
    channels[0]?.onmessage?.({ data: { type: 'wipe-requested', senderId: 'other-tab' } } as MessageEvent);
    expect(received).toHaveLength(2);

    unsubscribe();
    channels[0]?.onmessage?.({ data: { type: 'state-committed', profileId: 'p3', senderId: 'other-tab' } } as MessageEvent);
    expect(received).toHaveLength(2);
  });
});
