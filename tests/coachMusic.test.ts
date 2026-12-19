import { describe, expect, it } from 'vitest';
import {
  copyMusicAssignment,
  deleteMusicAssignment,
  forkUpdateAssignmentTrim,
  setMusicAssignmentArchived,
} from '../src/context/actions';
import { emptyState } from '../src/context/appStorage';
import type { AppState, CoachMusicAssignment, CoachMusicTrack } from '../src/types';
import { isExternalAudioMuted, playCountdownBeep, setExternalAudioMuted } from '../src/utils/focusAudio';
import { buildMusicBundleManifest, planMusicBundleImport } from '../src/utils/musicBundle';
import {
  applyStickyGroupSelection,
  createDraftImportItems,
  defaultBatchFolderName,
} from '../src/utils/musicImportLogic';
import {
  advanceQueueOnTrackEnd,
  buildGymnastGroupQueue,
  buildPrepPlanQueue,
  swapGymnastQueueSong,
} from '../src/utils/musicQueue';
import { buildZip, parseZip } from '../src/utils/zipStore';

function seedMusicState(): AppState {
  const base = emptyState();
  const now = '2026-12-04T10:00:00.000Z';
  const track1: CoachMusicTrack = {
    id: 'tr-1',
    title: 'Floor Routine A',
    mimeType: 'audio/mpeg',
    durationSeconds: 90,
    sizeBytes: 120000,
    createdAt: now,
  };
  const track2: CoachMusicTrack = {
    id: 'tr-2',
    title: 'Floor Routine B',
    mimeType: 'audio/mpeg',
    durationSeconds: 85,
    sizeBytes: 110000,
    createdAt: now,
  };
  const track3: CoachMusicTrack = {
    id: 'tr-3',
    title: 'Warmup Beat',
    mimeType: 'audio/mpeg',
    durationSeconds: 180,
    sizeBytes: 240000,
    createdAt: now,
  };

  return {
    ...base,
    coachGroups: [
      {
        id: 'grp-1',
        name: 'Gold Squad',
        discipline: 'WAG',
        categoryIds: [],
        tone: 'FX',
        coachIds: [],
        trainingDays: ['mon'],
        startTime: '16:00',
        endTime: '19:00',
        subgroups: [],
        updatedAt: now,
      },
    ],
    coachAthletes: [
      {
        id: 'ath-1',
        name: 'Alice',
        discipline: 'WAG',
        groupIds: ['grp-1'],
        subgroupByGroup: {},
        skillsToLearn: [],
        notes: '',
        updatedAt: now,
      },
      {
        id: 'ath-2',
        name: 'Bianca',
        discipline: 'WAG',
        groupIds: ['grp-1'],
        subgroupByGroup: {},
        skillsToLearn: [],
        notes: '',
        updatedAt: now,
      },
    ],
    prepPlans: [
      {
        id: 'plan-1',
        categoryId: 'warmup',
        name: 'Dynamic Warmup',
        mode: 'SIMPLE',
        items: [],
        isArchived: false,
        updatedAt: now,
      },
    ],
    coachMusicTracks: [track1, track2, track3],
    coachMusicAssignments: [
      {
        id: 'asg-1',
        trackId: 'tr-1',
        targetType: 'GYMNAST',
        targetId: 'ath-1',
        trimStartSec: 0,
        trimEndSec: 90,
        leadInSilenceSec: 2,
        isPrimary: true,
        archived: false,
        order: 0,
        addedAt: now,
      },
      {
        id: 'asg-2',
        trackId: 'tr-2',
        targetType: 'GYMNAST',
        targetId: 'ath-1',
        trimStartSec: 0,
        trimEndSec: 85,
        leadInSilenceSec: 0,
        isPrimary: false,
        archived: false,
        order: 1,
        addedAt: now,
      },
      {
        id: 'asg-3',
        trackId: 'tr-2',
        targetType: 'GYMNAST',
        targetId: 'ath-2',
        trimStartSec: 0,
        trimEndSec: 85,
        leadInSilenceSec: 0,
        isPrimary: true,
        archived: false,
        order: 0,
        addedAt: now,
      },
      {
        id: 'asg-4',
        trackId: 'tr-3',
        targetType: 'PREP_PLAN',
        targetId: 'plan-1',
        trimStartSec: 0,
        trimEndSec: 180,
        leadInSilenceSec: 0,
        archived: false,
        order: 0,
        addedAt: now,
      },
      {
        id: 'asg-5',
        trackId: 'tr-1',
        targetType: 'PREP_PLAN',
        targetId: 'plan-1',
        trimStartSec: 0,
        trimEndSec: 90,
        leadInSilenceSec: 0,
        archived: false,
        order: 1,
        addedAt: now,
      },
    ],
    settings: {
      ...base.settings,
      coachGymnastMusicOrder: {
        'grp-1': ['ath-2', 'ath-1'],
      },
    },
  };
}

describe('Coach Music System', () => {
  it('supports zero-duplication copy/link and fork-on-edit trim/silence independence', () => {
    const initial = seedMusicState();
    const copied = copyMusicAssignment(
      initial,
      'asg-1',
      'PREP_PLAN',
      'plan-1',
      'asg-copy',
      '2026-12-04T11:00:00.000Z',
    );

    // Track count stays 3 (zero binary duplication), new assignment inherits trim/silence
    expect(copied.coachMusicTracks).toHaveLength(3);
    const linked = copied.coachMusicAssignments.find((a) => a.id === 'asg-copy')!;
    expect(linked.trackId).toBe('tr-1');
    expect(linked.leadInSilenceSec).toBe(2);

    // Fork-on-edit: modifying trim/silence on asg-copy leaves asg-1 untouched
    const edited = forkUpdateAssignmentTrim(copied, 'asg-copy', {
      trimStartSec: 5,
      trimEndSec: 70,
      leadInSilenceSec: 4,
    });
    const orig = edited.coachMusicAssignments.find((a) => a.id === 'asg-1')!;
    const forked = edited.coachMusicAssignments.find((a) => a.id === 'asg-copy')!;
    expect(orig.trimStartSec).toBe(0);
    expect(orig.trimEndSec).toBe(90);
    expect(orig.leadInSilenceSec).toBe(2);
    expect(forked.trimStartSec).toBe(5);
    expect(forked.trimEndSec).toBe(70);
    expect(forked.leadInSilenceSec).toBe(4);
  });

  it('archives per-assignment only and garbage-collects tracks only on permanent delete of last reference', () => {
    const initial = seedMusicState();
    // Archiving asg-1 (tr-1 on Alice) does not archive asg-5 (tr-1 on plan-1)
    const archived = setMusicAssignmentArchived(initial, 'asg-1', true);
    expect(archived.coachMusicAssignments.find((a) => a.id === 'asg-1')?.archived).toBe(true);
    expect(archived.coachMusicAssignments.find((a) => a.id === 'asg-5')?.archived).toBe(false);
    expect(archived.coachMusicTracks.some((t) => t.id === 'tr-1')).toBe(true);

    // Deleting asg-1 keeps tr-1 because asg-5 still references it
    const afterFirstDel = deleteMusicAssignment(archived, 'asg-1');
    expect(afterFirstDel.orphanedTracks).toHaveLength(0);
    expect(afterFirstDel.state.coachMusicTracks.some((t) => t.id === 'tr-1')).toBe(true);

    // Deleting asg-5 (the last reference to tr-1) removes tr-1 and reports it for binary GC
    const afterSecondDel = deleteMusicAssignment(afterFirstDel.state, 'asg-5');
    expect(afterSecondDel.orphanedTracks.map((t) => t.id)).toEqual(['tr-1']);
    expect(afterSecondDel.state.coachMusicTracks.some((t) => t.id === 'tr-1')).toBe(false);
  });

  it('queues Gymnast group in last-used order, cues next paused, and swaps gymnast songs', () => {
    const state = seedMusicState();
    const q = buildGymnastGroupQueue(state, 'grp-1')!;
    expect(q.items.map((i) => i.athleteId)).toEqual(['ath-2', 'ath-1']);
    expect(q.currentIndex).toBe(0);

    // On track end, Gymnast group cues next gymnast PAUSED (no auto-start)
    const afterEnd = advanceQueueOnTrackEnd(q);
    expect(afterEnd.currentIndex).toBe(1);
    expect(afterEnd.cuedPaused).toBe(true);
    expect(afterEnd.shouldAutoPlay).toBe(false);

    // Alice has 2 songs (asg-1 primary, asg-2 alternate); swapping switches to asg-2
    expect(afterEnd.items[1].assignmentId).toBe('asg-1');
    const swapped = swapGymnastQueueSong(state, afterEnd, 1);
    expect(swapped.items[1].assignmentId).toBe('asg-2');
  });

  it('auto-advances Prep Plan sequences continuously on track end', () => {
    const state = seedMusicState();
    const q = buildPrepPlanQueue(state, 'plan-1')!;
    expect(q.items).toHaveLength(2);
    const next = advanceQueueOnTrackEnd(q);
    expect(next.currentIndex).toBe(1);
    expect(next.shouldAutoPlay).toBe(true);
    expect(next.cuedPaused).toBe(false);
  });

  it('applies sticky group memory on multi-track import and formats batch folder name', () => {
    const drafts = createDraftImportItems([
      { tempId: '1', filename: 'a.mp3', mimeType: 'audio/mpeg', sizeBytes: 100, durationSeconds: 60 },
      { tempId: '2', filename: 'b.mp3', mimeType: 'audio/mpeg', sizeBytes: 100, durationSeconds: 60 },
      { tempId: '3', filename: 'c.mp3', mimeType: 'audio/mpeg', sizeBytes: 100, durationSeconds: 60 },
    ]);
    expect(drafts.every((d) => d.assignMode === 'folder')).toBe(true);

    // Selecting grp-1 on track 0 propagates to tracks 1 & 2
    const step1 = applyStickyGroupSelection(drafts, 0, 'grp-1');
    expect(step1.map((d) => d.groupId)).toEqual(['grp-1', 'grp-1', 'grp-1']);

    // Explicitly changing track 1 to grp-2 propagates to track 2, leaving track 0 at grp-1
    const step2 = applyStickyGroupSelection(step1, 1, 'grp-2');
    expect(step2.map((d) => d.groupId)).toEqual(['grp-1', 'grp-2', 'grp-2']);

    const folderLabel = defaultBatchFolderName('whatsapp', new Date('2026-12-04T12:00:00Z'), 'en');
    expect(folderLabel).toContain('WhatsApp');
  });

  it('round-trips ZIP store and plans Music Bundle import with deduplication & fallback folder', async () => {
    const state = seedMusicState();
    const manifest = buildMusicBundleManifest(state);
    const bytes = buildZip([
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest)) },
      { name: 'audio/tr-1.mp3', data: new Uint8Array([1, 2, 3, 4]) },
    ]);
    const parsed = await parseZip(bytes.buffer as ArrayBuffer);
    expect(parsed.map((e) => e.name)).toEqual(['manifest.json', 'audio/tr-1.mp3']);

    // Target device has Alice by name (different id), no Bianca, no plan-1
    const targetDevice = emptyState();
    targetDevice.coachAthletes = [
      {
        id: 'ath-local-alice',
        name: 'Alice',
        discipline: 'WAG',
        groupIds: [],
        subgroupByGroup: {},
        skillsToLearn: [],
        notes: '',
        updatedAt: '2026-12-04T00:00:00Z',
      },
    ];
    const plan = planMusicBundleImport(targetDevice, manifest, 'Imported Bundle');
    expect(plan.summary.addedTracks).toBe(3);
    expect(plan.summary.addedAssignments).toBe(5);
    // Alice's 2 assignments matched by exact name; Bianca (1) + Prep Plan (2) = 3 unmatched routed to fallback folder
    expect(plan.summary.unmatchedCount).toBe(3);
    expect(plan.summary.fallbackFolderId).toBeTruthy();
    const aliceAssignments = plan.assignments.filter(
      (a: CoachMusicAssignment) => a.targetType === 'GYMNAST' && a.targetId === 'ath-local-alice',
    );
    expect(aliceAssignments).toHaveLength(2);
  });

  it('suppresses timer countdown beeps when external audio is muted unless ignoreExternalMute is set', () => {
    let oscillatorStarts = 0;
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      createGain() {
        return {
          gain: { value: 1, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
        };
      }
      createOscillator() {
        return {
          type: 'triangle',
          frequency: { setValueAtTime: () => {} },
          connect: () => {},
          start: () => { oscillatorStarts += 1; },
          stop: () => {},
        };
      }
    }

    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { AudioContext: FakeAudioContext };
    try {
      setExternalAudioMuted(false);
      expect(isExternalAudioMuted()).toBe(false);
      playCountdownBeep(false);
      expect(oscillatorStarts).toBe(1);

      // External Coach Music playback mutes normal timer cues
      setExternalAudioMuted(true);
      expect(isExternalAudioMuted()).toBe(true);
      playCountdownBeep(false);
      expect(oscillatorStarts).toBe(1);

      // Music delay countdown bypasses external mute via ignoreExternalMute: true
      playCountdownBeep(false, true);
      expect(oscillatorStarts).toBe(2);

      // Explicit user mute still suppresses even with ignoreExternalMute: true
      playCountdownBeep(true, true);
      expect(oscillatorStarts).toBe(2);
    } finally {
      setExternalAudioMuted(false);
      if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = prevWindow;
    }
  });
});
