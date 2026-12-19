// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteDataSubsections } from '../src/context/actions/deleteData';
import { emptyState } from '../src/context/appStorage';
import { clearAllAudioBinaries, saveAudioBlob } from '../src/storage/audioStore';
import { buildEmergencyBackup } from '../src/storage/emergencyBackup';
import { getPersistenceError, loadState, persistState, retryPersistence, saveProfileState, wipeStorage } from '../src/storage/repository';
import { SCHEMA_VERSION } from '../src/storage/migrations';
import type { AppState } from '../src/types';
import { createBackupJson, parseBackupJson } from '../src/utils/backup';
import { formatDay, formatMonth, rangeDays, weekdayKeyOf, weekdayLabels } from '../src/utils/dates';
import { clearAllRemovals, offerRemovalUndo, setActiveUndoProfileId, undoRemoval } from '../src/utils/undoRemoval';
import { buildWorkbook } from '../src/utils/xlsxWriter';
import { buildZip, parseZip } from '../src/utils/zipStore';

function makeAthleteState(id = 'prof_1'): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id,
      role: 'GYMNAST',
      name: 'Alex',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
  };
}

describe('Phase 4 data safety & performance regressions', () => {
  beforeEach(async () => {
    clearAllRemovals(false);
    setActiveUndoProfileId(undefined);
    await wipeStorage();
  });

  it('zipStore verifies payload CRC-32 and uncompressed size on parseZip', async () => {
    const raw = new TextEncoder().encode('hello-kohei-zip-payload');
    const zipped = buildZip([{ name: 'manifest.json', data: raw }]);
    const parsed = await parseZip(zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer);
    expect(parsed).toHaveLength(1);
    expect(new TextDecoder().decode(parsed[0].data)).toBe('hello-kohei-zip-payload');

    // Corrupt a byte inside the stored file payload (past the 30-byte + filename local header)
    const corrupted = zipped.slice();
    corrupted[30 + 'manifest.json'.length + 2] ^= 0xff;
    await expect(
      parseZip(corrupted.buffer.slice(corrupted.byteOffset, corrupted.byteOffset + corrupted.byteLength) as ArrayBuffer),
    ).rejects.toThrow(/CRC/i);
  });

  it('backup validates canonical CRC-32 checksum, rejects future schemaVersion, and round-trips real emergency raw IDB dumps', async () => {
    const state: AppState = {
      ...makeAthleteState(),
      skills: [{
        id: 'sk1',
        discipline: 'MAG',
        apparatus: 'FX',
        nameEn: 'Tuck',
        source: 'CUSTOM',
        difficultyValue: 0.1,
        hasLanding: true,
        shorthandSvgPath: null,
        tags: [],
        createdAt: '2026-01-01T00:00:00Z',
      }],
    };
    const json = createBackupJson(state);
    const env = JSON.parse(json) as { checksum?: string; schemaVersion: number; state: AppState };
    expect(typeof env.checksum).toBe('string');
    expect(parseBackupJson(json).ok).toBe(true);

    // Mutate name without recomputing checksum -> CORRUPT_CHECKSUM
    env.state.profile!.name = 'Tampered';
    const tamperedRes = parseBackupJson(JSON.stringify(env));
    expect(tamperedRes.ok).toBe(false);
    if (!tamperedRes.ok) {
      expect(tamperedRes.error).toBe('CORRUPT_CHECKSUM');
    }

    // Future schemaVersion -> UNSUPPORTED_VERSION (even without checksum mismatch)
    const futureObj = JSON.parse(json) as Record<string, unknown>;
    delete futureObj.checksum;
    futureObj.schemaVersion = SCHEMA_VERSION + 1;
    const futureRes = parseBackupJson(JSON.stringify(futureObj));
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) {
      expect(futureRes.error).toBe('UNSUPPORTED_VERSION');
    }

    // Real emergency backup round-trip from IndexedDB -> parseBackupJson
    await saveProfileState(state, { setActive: true, replaceAll: true });
    const emergency = await buildEmergencyBackup();
    expect(emergency.source).toBe('state');
    const emergencyRes = parseBackupJson(emergency.json);
    expect(emergencyRes.ok).toBe(true);
    if (emergencyRes.ok) {
      expect(emergencyRes.state.profile?.id).toBe('prof_1');
      expect(emergencyRes.state.skills).toHaveLength(1);
    }
  });

  it('xlsxWriter guards invalid Date cells without emitting NaN XML', async () => {
    const blob = buildWorkbook([
      {
        name: 'TestSheet',
        header: ['Date', 'Label'],
        rows: [
          [{ date: 'not-a-valid-date' }, 'Bad'],
          [{ date: '2026-05-10' }, 'Good'],
        ],
      },
    ]);
    expect(blob.size).toBeGreaterThan(0);
    const buf = await blob.arrayBuffer();
    const entries = await parseZip(buf);
    const sheetXml = new TextDecoder().decode(entries.find((e) => e.name.endsWith('sheet1.xml'))!.data);
    expect(sheetXml).not.toContain('>NaN<');
    expect(sheetXml).toContain('Bad');
  });

  it('deleteDataSubsections removes dangling foreign-key references across plans, meets, routines, and coach state', () => {
    const base = makeAthleteState();
    const populated: AppState = {
      ...base,
      skills: [{
        id: 'sk_1',
        discipline: 'MAG',
        apparatus: 'FX',
        nameEn: 'Whip',
        source: 'CUSTOM',
        difficultyValue: 0.1,
        hasLanding: true,
        shorthandSvgPath: null,
        tags: [],
        createdAt: '2026-01-01T00:00:00Z',
      }],
      learningSkills: [{ id: 'ls_1', skillId: 'sk_1', status: 'LEARNING', environmentTags: [], notes: '' }],
      routines: [{
        id: 'rt_1',
        discipline: 'MAG',
        category: 'SENIOR',
        apparatus: 'FX',
        isVault: false,
        name: 'FX 1',
        slots: [
          { slotId: 'slot_1', skillId: 'sk_1', order: 0 },
          { slotId: 'slot_2', skillId: 'cop_keep', order: 1 },
        ],
        notes: '',
        isArchived: false,
        updatedAt: '2026-01-01T00:00:00Z',
      }],
      dayPlans: [{
        date: '2026-02-01',
        isRest: false,
        sessions: [{
          id: 's1',
          name: 'AM',
          durationMinutes: 50,
          blocks: [
            { id: 'b1', kind: 'APPARATUS', apparatus: 'FX', minutes: 30, routines: [], skills: [{ id: 'st1', skillId: 'sk_1', label: 'Whip', countMode: 'ATTEMPTS', target: 3 }] },
            { id: 'b2', kind: 'PREP', categoryId: 'prep_custom', planId: 'pp1', title: 'Stretch', mode: 'CIRCUIT', durationMinutes: 20, items: [] },
          ],
        }],
      }],
      competitions: [{
        id: 'm1',
        name: 'Meet',
        date: '2026-02-10',
        discipline: 'MAG',
        category: 'SENIOR',
        competitionContext: 'INDIVIDUAL',
        allAroundTotal: 0,
        events: [{
          apparatus: 'FX',
          fallCount: 0,
          routineMode: 'SAVED',
          routineId: 'rt_1',
          skillOverrides: [
            { slotId: 'slot_1', skillId: 'sk_1', status: 'CREDITED' },
            { slotId: 'slot_2', skillId: 'cop_keep', status: 'CREDITED' },
          ],
        }],
      }],
      prepCategories: [{ id: 'prep_custom', nameEn: 'Flex', nameIt: 'Flex', icon: 'STRETCH', tone: 'COND', isBuiltin: false, order: 7 }],
      prepPlans: [{ id: 'pp1', name: 'Stretch', categoryId: 'prep_custom', mode: 'CIRCUIT', items: [], isArchived: false, updatedAt: '2026-01-01T00:00:00Z' }],
      prepLogs: [{ id: 'pl1', date: '2026-02-01', loggedAt: '2026-02-01T10:00:00Z', categoryId: 'prep_custom', planId: 'pp1', title: 'Stretch', mode: 'CIRCUIT', items: [] }],
      coachPeople: [{ id: 'c1', name: 'Coach A', initials: 'CA', role: 'Head', tone: 'FX', isMe: true, updatedAt: '2026-01-01T00:00:00Z' }],
      coachGroups: [{ id: 'g1', name: 'G1', tone: 'FX', discipline: 'MAG', categoryIds: [], coachIds: ['c1'], trainingDays: ['mon'], startTime: '16:00', endTime: '18:00', subgroups: [{ id: 'sg1', name: 'S1', short: 'S1', defaultCoachId: 'c1' }], updatedAt: '2026-01-01T00:00:00Z' }],
      coachAthletes: [{ id: 'a1', name: 'A1', discipline: 'MAG', groupIds: ['g1'], subgroupByGroup: {}, skillsToLearn: [], notes: '', updatedAt: '2026-01-01T00:00:00Z' }],
      coachAttendance: [{ id: 'att1', date: '2026-02-01', groupId: 'g1', athleteId: 'a1', status: 'PRESENT', updatedAt: '2026-01-01T00:00:00Z' }],
      coachInjuries: [{ id: 'inj1', athleteId: 'a1', title: 'Ankle', restrictedApparatus: [], fromDate: '2026-02-01', archived: false, updatedAt: '2026-01-01T00:00:00Z' }],
    };

    const afterSkills = deleteDataSubsections(populated, { skills: true });
    expect(afterSkills.routines[0].slots.map((sl) => sl.skillId)).toEqual(['cop_keep']);
    expect(afterSkills.competitions[0].events[0].skillOverrides?.map((ov) => ov.skillId)).toEqual(['cop_keep']);
    expect((afterSkills.dayPlans[0].sessions[0].blocks[0] as Extract<typeof afterSkills.dayPlans[0]['sessions'][0]['blocks'][0], { kind: 'APPARATUS' }>).skills[0].skillId).toBeUndefined();

    const afterPrep = deleteDataSubsections(afterSkills, { prepPlansAndCategories: true });
    const prepBlock = afterPrep.dayPlans[0].sessions[0].blocks.find((b) => b.kind === 'PREP');
    expect(prepBlock?.kind === 'PREP' ? prepBlock.categoryId : null).toBe('other');
    expect(prepBlock?.kind === 'PREP' ? prepBlock.planId : null).toBeUndefined();
    expect(afterPrep.prepPlans).toHaveLength(0);
    expect(afterPrep.prepLogs[0].planId).toBeUndefined();
    expect(afterPrep.prepLogs[0].categoryId).toBe('other');

    const afterCoachRoster = deleteDataSubsections(afterPrep, { coachRoster: true });
    expect(afterCoachRoster.coachGroups).toHaveLength(0);
    expect(afterCoachRoster.coachAthletes).toHaveLength(0);
    expect(afterCoachRoster.coachPeople).toHaveLength(0);
    expect(afterCoachRoster.coachAttendance).toHaveLength(0);
    expect(afterCoachRoster.coachInjuries).toHaveLength(0);
  });

  it('undoRemoval isolates active profile queue and runs onExpire on clearAllRemovals(true)', () => {
    const restoreP1 = vi.fn();
    const expireP1 = vi.fn();
    setActiveUndoProfileId('p1');
    const id = offerRemovalUndo(restoreP1, { label: 'Item 1', onExpire: expireP1 });

    // Switching profile discards old queued undo callbacks rather than applying them to p2
    setActiveUndoProfileId('p2');
    undoRemoval(id);
    expect(restoreP1).not.toHaveBeenCalled();

    const expireP2 = vi.fn();
    offerRemovalUndo(vi.fn(), { label: 'Item 2', onExpire: expireP2 });
    clearAllRemovals(true);
    expect(expireP2).toHaveBeenCalledTimes(1);
  });

  it('dates helpers keep exact parity across cached formatters and optimized rangeDays', () => {
    expect(rangeDays('2026-01-30', '2026-02-02')).toEqual([
      '2026-01-30',
      '2026-01-31',
      '2026-02-01',
      '2026-02-02',
    ]);
    expect(rangeDays('2026-02-05', '2026-02-01')).toEqual([]);
    expect(weekdayKeyOf('2026-12-18')).toBe('fri');
    expect(weekdayLabels('en', true)).toHaveLength(7);
    expect(weekdayLabels('it', false)).toHaveLength(7);
    expect(formatDay('2026-05-04', 'en', 'short')).toContain('2026');
    expect(formatMonth(2026, 4, 'it').toLowerCase()).toContain('2026');
  });

  it('repository preserves failedBaseline and flushes uncommitted diffs on retryPersistence', async () => {
    const s1 = makeAthleteState('prof_retry');
    await persistState(emptyState(), s1);

    // Induce IDB store failure during next persistState
    const putSpy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });
    const s2: AppState = {
      ...s1,
      skills: [{
        id: 'sk_pending',
        discipline: 'MAG',
        apparatus: 'FX',
        nameEn: 'Pending',
        source: 'CUSTOM',
        difficultyValue: 0.2,
        hasLanding: true,
        shorthandSvgPath: null,
        tags: [],
        createdAt: '2026-01-01T00:00:00Z',
      }],
    };
    await persistState(s1, s2);
    expect(getPersistenceError()?.isQuota).toBe(true);
    putSpy.mockRestore();

    const recovered = await retryPersistence();
    expect(recovered).toBe(true);
    expect(getPersistenceError()).toBeNull();

    const reloaded = await loadState();
    expect(reloaded.skills.some((sk) => sk.id === 'sk_pending')).toBe(true);

    // Ensure audio cleanup works without error
    await saveAudioBlob('tmp_track', new Blob([new Uint8Array([1, 2, 3])]));
    await clearAllAudioBinaries();
  });
});
