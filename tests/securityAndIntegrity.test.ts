import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import {
  deleteCoachAthlete,
  deleteCoachCategory,
  deleteCoachGroup,
  deleteCoachInjury,
  deleteCoachPerson,
  deleteCoachPlace,
  deleteMusicAssignment,
  deleteMusicFolder,
} from '../src/context/actions';
import {
  restoreCoachAthleteBundle,
  restoreCoachBlockDelete,
  restoreCoachCategoryBundle,
  restoreCoachGroupBundle,
  restoreCoachInjury,
  restoreCoachPersonBundle,
  restoreCoachPlaceBundle,
  restoreMusicAssignmentBundle,
  restoreMusicFolderBundle,
  snapshotCoachAthleteDelete,
  snapshotCoachBlockDelete,
  snapshotCoachCategoryDelete,
  snapshotCoachGroupDelete,
  snapshotCoachPersonDelete,
  snapshotCoachPlaceDelete,
  snapshotMusicAssignmentDelete,
  snapshotMusicFolderDelete,
} from '../src/context/coachUndoActions';
import { deleteProfileData, listProfiles, loadStateForProfile, saveProfileState, wipeStorage } from '../src/storage/repository';
import { readUiState, writeUiState } from '../src/storage/uiState';
import type { CoachGroup } from '../src/types';
import { applyUiPreferences, BACKUP_FORMAT, BACKUP_VERSION, collectUiPreferences, parseBackupJson } from '../src/utils/backup';
import { deleteCoachBlockFromDay } from '../src/utils/coachSchedule';
import { sanitizeLocalMediaPath } from '../src/utils/mediaPath';
import { buildZip, crc32, parseZip } from '../src/utils/zipStore';

function buildDeflateZip(name: string, plain: Uint8Array): ArrayBuffer {
  const compressed = new Uint8Array(deflateRawSync(plain));
  const nameBytes = new TextEncoder().encode(name);
  const crc = crc32(plain);

  const local = new Uint8Array(30 + nameBytes.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(8, 8, true); // DEFLATE
  lv.setUint32(14, crc, true);
  lv.setUint32(18, compressed.length, true);
  lv.setUint32(22, plain.length, true);
  lv.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);

  const centralOffset = local.length + compressed.length;
  const central = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint16(10, 8, true); // DEFLATE
  cv.setUint32(16, crc, true);
  cv.setUint32(20, compressed.length, true);
  cv.setUint32(24, plain.length, true);
  cv.setUint16(28, nameBytes.length, true);
  cv.setUint32(42, 0, true);
  central.set(nameBytes, 46);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, centralOffset, true);

  const out = new Uint8Array(centralOffset + central.length + eocd.length);
  out.set(local, 0);
  out.set(compressed, local.length);
  out.set(central, centralOffset);
  out.set(eocd, centralOffset + central.length);
  return out.buffer;
}

describe('zipStore hardening', () => {
  it('rejects Zip Slip path traversal, absolute paths, and backslashes', async () => {
    for (const badName of ['../evil.mp3', 'audio/../../evil.mp3', '/etc/passwd', 'audio\\evil.mp3']) {
      const zip = buildZip([{ name: badName, data: new Uint8Array([1, 2, 3]) }]);
      await expect(parseZip(zip.buffer as ArrayBuffer)).rejects.toThrow();
    }
  });

  it('rejects truncated or out-of-bounds ZIP headers cleanly', async () => {
    const valid = buildZip([{ name: 'manifest.json', data: new TextEncoder().encode('{}') }]);
    const truncated = valid.slice(0, 18);
    await expect(parseZip(truncated.buffer as ArrayBuffer)).rejects.toThrow();

    // Corrupt centralOffset in EOCD to point past buffer end
    const corrupted = valid.slice();
    const view = new DataView(corrupted.buffer);
    view.setUint32(corrupted.length - 6, corrupted.length + 500, true);
    await expect(parseZip(corrupted.buffer as ArrayBuffer)).rejects.toThrow();
  });

  it('enforces DEFLATE uncompressed-size cap incrementally', async () => {
    const bigPayload = new Uint8Array(2048).fill(65);
    const buf = buildDeflateZip('manifest.json', bigPayload);

    // Succeeds when within cap
    const ok = await parseZip(buf, { maxEntryBytes: 4096, maxTotalBytes: 4096 });
    expect(ok).toHaveLength(1);
    expect(ok[0].data.byteLength).toBe(2048);

    // Rejects when uncompressed stream exceeds cap
    await expect(parseZip(buf, { maxEntryBytes: 512, maxTotalBytes: 4096 })).rejects.toThrow(/exceeds maximum/);
  });
});

describe('backup validation, media path allowlist, and coach UI prefs', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('sanitizes local media paths and rejects external/CSS-injection payloads', () => {
    expect(sanitizeLocalMediaPath('./cop-media/mag/fx/skill_1.svg')).toBe('./cop-media/mag/fx/skill_1.svg');
    expect(sanitizeLocalMediaPath('./cop-media/skills/wag/VT/VT_1.00.svg')).toBe('./cop-media/skills/wag/VT/VT_1.00.svg');
    expect(sanitizeLocalMediaPath('./cop-media/skills/wag/VT/VT_1.00.webp')).toBe('./cop-media/skills/wag/VT/VT_1.00.webp');
    expect(sanitizeLocalMediaPath('./cop-media/shorthands/wag/BB/BB_1.101.svg')).toBe('./cop-media/shorthands/wag/BB/BB_1.101.svg');
    expect(sanitizeLocalMediaPath('./cop-media/wag/.hidden.svg')).toBeNull();
    expect(sanitizeLocalMediaPath('./cop-media/./a.svg')).toBeNull();
    expect(sanitizeLocalMediaPath('https://evil.example/a.svg')).toBeNull();
    expect(sanitizeLocalMediaPath('data:image/svg+xml,<svg/>')).toBeNull();
    expect(sanitizeLocalMediaPath('./cop-media/../secret.svg')).toBeNull();
    expect(sanitizeLocalMediaPath('./cop-media/a");background:red;(".svg')).toBeNull();
    expect(sanitizeLocalMediaPath(null)).toBeNull();

    for (const file of ['public/data/cop-wag-2025.json', 'public/data/cop-mag-2025.json']) {
      const entries = JSON.parse(readFileSync(resolve(process.cwd(), file), 'utf-8')) as Array<{
        id: string;
        skillImagePath?: string | null;
        shorthandSvgPath?: string | null;
      }>;
      for (const entry of entries) {
        if (entry.skillImagePath) {
          expect(sanitizeLocalMediaPath(entry.skillImagePath), `${file} ${entry.id} skillImagePath`).toBe(entry.skillImagePath);
        }
        if (entry.shorthandSvgPath) {
          expect(sanitizeLocalMediaPath(entry.shorthandSvgPath), `${file} ${entry.id} shorthandSvgPath`).toBe(entry.shorthandSvgPath);
        }
      }
    }
  });

  it('filters malformed store records and strips unsafe skill media paths during parseBackupJson', () => {
    const base = emptyState();
    base.profile = {
      id: 'p1',
      role: 'GYMNAST',
      name: 'Alex',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      defaultNailedRule: 'NO_FALL',
      onboardingCompleted: true,
    };
    const envelope = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      schemaVersion: base.schemaVersion,
      exportedAt: new Date().toISOString(),
      state: {
        ...base,
        skills: [
          null,
          'bad',
          { name: 'Missing id' },
          {
            id: 'sk1',
            name: 'Valid',
            apparatus: 'FX',
            elementGroup: 1,
            difficultyLetter: 'A',
            difficultyValue: 0.1,
            shorthandSvgPath: 'https://evil.com/x.svg',
            skillImagePath: './cop-media/mag/fx/good_1.svg',
            customIconId: null,
            tags: [],
            createdAt: '2026-01-01T00:00:00Z',
          },
        ],
        dayMeta: [null, { note: 'missing date' }, { date: '2026-01-02', note: 'ok' }],
        weekPlans: [{ note: 'missing weekStart' }, { weekStart: '2026-01-05', goal: 'clean' }],
      },
    };

    const parsed = parseBackupJson(JSON.stringify(envelope));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.skills).toHaveLength(1);
    expect(parsed.state.skills[0].id).toBe('sk1');
    expect(parsed.state.skills[0].shorthandSvgPath).toBeNull();
    expect(parsed.state.skills[0].skillImagePath).toBe('./cop-media/mag/fx/good_1.svg');
    expect(parsed.state.dayMeta).toHaveLength(1);
    expect(parsed.state.dayMeta[0].date).toBe('2026-01-02');
    expect(parsed.state.weekPlans).toHaveLength(1);
    expect(parsed.state.weekPlans[0].weekStart).toBe('2026-01-05');
  });

  it('preserves whitelisted Coach UI preferences in collectUiPreferences and applyUiPreferences', () => {
    writeUiState({
      activeTab: 'plan',
      coachQuickStartDismissed: true,
      seenCoachTours: ['plan', 'music'],
      coachFilters: {
        schedule: { scope: 'MY', groupFilterId: 'g1', placeFilterId: 'p1' },
        music: { query: 'floor', showArchived: false },
      },
    });
    const collected = collectUiPreferences();
    expect(collected.coachQuickStartDismissed).toBe(true);
    expect(collected.seenCoachTours).toEqual(['plan', 'music']);
    expect(collected.coachFilters?.schedule).toEqual({ scope: 'MY', groupFilterId: 'g1', placeFilterId: 'p1' });

    localStorage.clear();
    const ok = applyUiPreferences({
      ...collected,
      seenCoachTours: ['plan', 'not_a_real_tab'],
    });
    expect(ok).toBe(true);
    const restored = readUiState();
    expect(restored.coachQuickStartDismissed).toBe(true);
    expect(restored.seenCoachTours).toEqual(['plan']);
    expect(restored.coachFilters?.music).toEqual({ query: 'floor', showArchived: false });
  });
});

describe('repository REPLACE integrity & wipeStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('removes the replaced profile and its records when REPLACE restores a different profile.id', async () => {
    const oldState = emptyState();
    oldState.profile = {
      id: 'old-prof',
      role: 'GYMNAST',
      name: 'Old',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      defaultNailedRule: 'NO_FALL',
      onboardingCompleted: true,
    };
    await saveProfileState(oldState, { setActive: true, replaceAll: true });

    const newState = emptyState();
    newState.profile = {
      id: 'new-prof',
      role: 'GYMNAST',
      name: 'New',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      defaultNailedRule: 'NO_FALL',
      onboardingCompleted: true,
    };
    await saveProfileState(newState, { setActive: true, replaceAll: true, replacedProfileId: 'old-prof' });

    const profiles = await listProfiles();
    expect(profiles.map((p) => p.id)).toEqual(['new-prof']);
    expect(await loadStateForProfile('old-prof')).toBeNull();

    await deleteProfileData('new-prof');
    expect(await listProfiles()).toEqual([]);
  });

  it('wipeStorage clears kohei-share-inbox and localStorage keys', async () => {
    localStorage.setItem('kohei_boot', 'x');
    localStorage.setItem('kohei_coach_widgets', 'y');
    const deletedDbs: string[] = [];
    const fakeIdb = {
      deleteDatabase: (name: string) => {
        deletedDbs.push(name);
        const req: { onsuccess: (() => void) | null } = { onsuccess: null };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };
    vi.stubGlobal('indexedDB', fakeIdb);

    await wipeStorage();
    expect(localStorage.getItem('kohei_boot')).toBeNull();
    expect(localStorage.getItem('kohei_coach_widgets')).toBeNull();
    expect(deletedDbs).toContain('kohei-share-inbox');
    expect(deletedDbs).toContain('kohei');
  });
});

describe('targeted coach Undo inverse transitions preserve concurrent edits', () => {
  it('preserves concurrent edits across athlete, group, person, injury, music, and block undo', () => {
    const base = emptyState();
    const now = '2026-01-01T00:00:00Z';
    const group: CoachGroup = {
      id: 'g1',
      name: 'Squad A',
      discipline: 'MAG',
      categoryIds: [],
      tone: 'FX',
      coachIds: ['p1'],
      trainingDays: ['mon'],
      startTime: '16:00',
      endTime: '18:00',
      subgroups: [{ id: 'sg1', name: 'Sub 1', short: 'S1', defaultCoachId: 'p1' }],
      updatedAt: now,
    };
    base.coachPeople = [{ id: 'p1', name: 'Coach One', initials: 'CO', role: 'Head', tone: 'FX', isMe: true, updatedAt: now }];
    base.coachGroups = [group];
    base.coachAthletes = [
      {
        id: 'a1',
        name: 'Athlete One',
        discipline: 'MAG',
        groupIds: ['g1'],
        subgroupByGroup: { g1: 'sg1' },
        skillsToLearn: [],
        notes: '',
        updatedAt: now,
      },
    ];
    base.coachInjuries = [
      {
        id: 'inj1',
        athleteId: 'a1',
        title: 'Ankle',
        restrictedApparatus: ['FX'],
        fromDate: '2026-01-01',
        archived: false,
        updatedAt: now,
      },
    ];
    base.coachDayPlans = [
      {
        id: '2026-01-05:g1',
        date: '2026-01-05',
        groupId: 'g1',
        isRest: false,
        sessions: [
          {
            id: 's1',
            groupId: 'g1',
            name: 'PM',
            isRest: false,
            startTime: '16:00',
            endTime: '18:00',
            blocks: [{ id: 'b1', kind: 'APPARATUS', activity: 'FX', startTime: '16:00', endTime: '17:00', minutes: 60, splitBySubgroup: false }],
          },
        ],
        updatedAt: now,
      },
    ];
    base.coachMusicTracks = [
      {
        id: 't1',
        title: 'Track 1',
        mimeType: 'audio/mpeg',
        durationSeconds: 60,
        sizeBytes: 1024,
        createdAt: now,
      },
    ];
    base.coachMusicFolders = [{ id: 'f1', name: 'Warmup', tone: 'FX', createdAt: now, updatedAt: now }];
    base.coachMusicAssignments = [
      {
        id: 'ma1',
        trackId: 't1',
        targetType: 'GYMNAST',
        targetId: 'a1',
        trimStartSec: 0,
        trimEndSec: 60,
        leadInSilenceSec: 0,
        isPrimary: true,
        order: 0,
        archived: false,
        addedAt: now,
      },
      {
        id: 'ma2',
        trackId: 't1',
        targetType: 'FOLDER',
        targetId: 'f1',
        trimStartSec: 0,
        trimEndSec: 60,
        leadInSilenceSec: 0,
        isPrimary: false,
        order: 0,
        archived: false,
        addedAt: now,
      },
    ];

    const makeNote = (id: string, text: string) => ({
      id,
      date: '2026-01-05',
      loggedAt: '2026-01-05T10:00:00Z',
      groupId: 'g1',
      text,
      updatedAt: '2026-01-05T10:00:00Z',
    });

    // 1. Injury delete + concurrent note added + undo
    const deletedInjury = base.coachInjuries[0];
    const afterInj = deleteCoachInjury(base, 'inj1');
    const withConcurrentNote = {
      ...afterInj,
      coachNotes: [makeNote('n-concurrent', 'Keep me')],
    };
    const undoneInj = restoreCoachInjury(withConcurrentNote, deletedInjury);
    expect(undoneInj.coachInjuries).toHaveLength(1);
    expect(undoneInj.coachNotes.some((n) => n.id === 'n-concurrent')).toBe(true);

    // 2. Athlete delete + concurrent group edit + undo
    const athSnap = snapshotCoachAthleteDelete(base, 'a1')!;
    const afterAth = deleteCoachAthlete(base, 'a1');
    const withConcurrentGroup = { ...afterAth, coachGroups: [{ ...group, name: 'Squad A Edited' }] };
    const undoneAth = restoreCoachAthleteBundle(withConcurrentGroup, athSnap);
    expect(undoneAth.coachAthletes).toHaveLength(1);
    expect(undoneAth.coachInjuries).toHaveLength(1);
    expect(undoneAth.coachGroups[0].name).toBe('Squad A Edited');

    // 3. Group delete + concurrent person added + undo
    const grpSnap = snapshotCoachGroupDelete(base, 'g1')!;
    const afterGrp = deleteCoachGroup(base, 'g1');
    const withConcurrentPerson = {
      ...afterGrp,
      coachPeople: [...afterGrp.coachPeople, { id: 'p2', name: 'Coach Two', initials: 'CT', role: 'Assistant', tone: 'PH' as const, isMe: false, updatedAt: '2026-01-05T00:00:00Z' }],
    };
    const undoneGrp = restoreCoachGroupBundle(withConcurrentPerson, grpSnap);
    expect(undoneGrp.coachGroups).toHaveLength(1);
    expect(undoneGrp.coachAthletes[0].groupIds).toContain('g1');
    expect(undoneGrp.coachPeople).toHaveLength(2);

    // 4. Person delete + concurrent edit + undo
    const personSnap = snapshotCoachPersonDelete(base, 'p1')!;
    const afterPerson = deleteCoachPerson(base, 'p1');
    const undonePerson = restoreCoachPersonBundle(afterPerson, personSnap);
    expect(undonePerson.coachPeople).toHaveLength(1);
    expect(undonePerson.coachGroups[0].coachIds).toContain('p1');
    expect(undonePerson.coachGroups[0].subgroups[0].defaultCoachId).toBe('p1');

    // 5. Block delete + concurrent note added + undo
    const blkSnap = snapshotCoachBlockDelete(base, 'g1', '2026-01-05', 'DAY');
    const afterBlk = deleteCoachBlockFromDay(base, group, '2026-01-05', 's1', 'b1', 'DAY');
    const undoneBlk = restoreCoachBlockDelete({ ...afterBlk, coachNotes: [makeNote('n2', 'Concurrent')] }, blkSnap);
    expect(undoneBlk.coachDayPlans[0].sessions[0].blocks).toHaveLength(1);
    expect(undoneBlk.coachNotes).toHaveLength(1);

    // 6. Music assignment & folder delete + undo
    const { state: afterAssign, orphanedTracks: orphanA } = deleteMusicAssignment(base, 'ma1');
    const assignSnap = snapshotMusicAssignmentDelete(base, 'ma1', orphanA)!;
    const undoneAssign = restoreMusicAssignmentBundle(afterAssign, assignSnap);
    expect(undoneAssign.coachMusicAssignments.some((a) => a.id === 'ma1')).toBe(true);

    const { state: afterFolder, orphanedTracks: orphanF } = deleteMusicFolder(base, 'f1');
    const folderSnap = snapshotMusicFolderDelete(base, 'f1', orphanF)!;
    const undoneFolder = restoreMusicFolderBundle(afterFolder, folderSnap);
    expect(undoneFolder.coachMusicFolders).toHaveLength(1);
    expect(undoneFolder.coachMusicAssignments.some((a) => a.id === 'ma2')).toBe(true);

    // 7. Place delete + concurrent note added + undo
    const withPlace = {
      ...base,
      coachPlaces: [{ id: 'pl1', name: 'Main Gym', tone: 'FX' as const, order: 0, updatedAt: now }],
      coachGroups: [{ ...group, defaultPlaceId: 'pl1' }],
    };
    const placeSnap = snapshotCoachPlaceDelete(withPlace, 'pl1')!;
    const afterPlace = deleteCoachPlace(withPlace, 'pl1');
    expect(afterPlace.coachPlaces).toHaveLength(0);
    expect(afterPlace.coachGroups[0].defaultPlaceId).toBeUndefined();
    const withConcurrentPlaceNote = {
      ...afterPlace,
      coachNotes: [makeNote('n-place', 'Keep place note')],
    };
    const undonePlace = restoreCoachPlaceBundle(withConcurrentPlaceNote, placeSnap);
    expect(undonePlace.coachPlaces).toHaveLength(1);
    expect(undonePlace.coachPlaces[0].id).toBe('pl1');
    expect(undonePlace.coachGroups[0].defaultPlaceId).toBe('pl1');
    expect(undonePlace.coachNotes.some((n) => n.id === 'n-place')).toBe(true);

    // 8. Category delete + concurrent note added + undo
    const withCat = {
      ...base,
      coachCategories: [
        { id: 'cat-custom', name: 'Junior Elite', order: 0, isBuiltin: false, updatedAt: now },
      ],
      coachGroups: [{ ...group, categoryIds: ['cat-custom'] }],
      coachAthletes: [{ ...base.coachAthletes[0], categoryId: 'cat-custom' }],
    };
    const catSnap = snapshotCoachCategoryDelete(withCat, 'cat-custom')!;
    const afterCat = deleteCoachCategory(withCat, 'cat-custom');
    expect(afterCat.coachCategories).toHaveLength(0);
    expect(afterCat.coachGroups[0].categoryIds).toEqual([]);
    expect(afterCat.coachAthletes[0].categoryId).toBeUndefined();
    const withConcurrentCatNote = {
      ...afterCat,
      coachNotes: [makeNote('n-cat', 'Keep cat note')],
    };
    const undoneCat = restoreCoachCategoryBundle(withConcurrentCatNote, catSnap);
    expect(undoneCat.coachCategories).toHaveLength(1);
    expect(undoneCat.coachCategories[0].id).toBe('cat-custom');
    expect(undoneCat.coachGroups[0].categoryIds).toContain('cat-custom');
    expect(undoneCat.coachAthletes[0].categoryId).toBe('cat-custom');
    expect(undoneCat.coachNotes.some((n) => n.id === 'n-cat')).toBe(true);
  });
});
