import { describe, expect, it } from 'vitest';
import { formatInjuryLabel, isInjuryActiveOnDate } from '../src/context/actions/coach';
import {
  addMusicAssignmentMark,
  copyMusicAssignment,
  deleteMusicAssignmentMark,
  forkUpdateAssignmentTrim,
} from '../src/context/actions/music';
import { emptyState } from '../src/context/appStorage';
import { buildCoachDemoState, generateDemoWavBlob } from '../src/data/coachDemoData';
import type {
  AppState,
  CoachGroup,
  CoachInjury,
  CoachMusicAssignment,
  CoachMusicTrack,
} from '../src/types';
import { computeGroupAttendanceMatrix } from '../src/utils/coachStats';
import { buildMusicBundleManifest, planMusicBundleImport } from '../src/utils/musicBundle';
import {
  effectiveDurationOf,
  preAudioDurationOf,
  START_BEEP_TOTAL_SEC,
} from '../src/utils/musicQueue';

function asciiAt(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += String.fromCharCode(view.getUint8(offset + i));
  return out;
}

function makeInjury(overrides: Partial<CoachInjury> = {}): CoachInjury {
  return {
    id: 'inj-1',
    athleteId: 'ath-1',
    title: 'Wrist soreness',
    bodyParts: ['WRISTS'],
    restrictedApparatus: ['PH'],
    fromDate: '2026-12-01',
    archived: false,
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function seedMusicState(): AppState {
  const base = emptyState();
  const now = '2026-12-10T10:00:00.000Z';
  const track: CoachMusicTrack = {
    id: 'tr-floor',
    title: 'Floor Mix',
    mimeType: 'audio/mpeg',
    durationSeconds: 90,
    sizeBytes: 120000,
    createdAt: now,
  };
  const assignment: CoachMusicAssignment = {
    id: 'asg-1',
    trackId: 'tr-floor',
    targetType: 'GYMNAST',
    targetId: 'ath-1',
    trimStartSec: 0,
    trimEndSec: 90,
    leadInSilenceSec: 2,
    startBeep: true,
    marks: [
      { id: 'mk-1', timeSec: 10.5, label: 'Opening pass' },
      { id: 'mk-2', timeSec: 80, label: 'Final tumble' },
    ],
    isPrimary: true,
    archived: false,
    order: 0,
    addedAt: now,
  };
  return {
    ...base,
    coachAthletes: [
      {
        id: 'ath-1',
        name: 'Alice Rossi',
        discipline: 'WAG',
        groupIds: ['grp-1'],
        subgroupByGroup: {},
        skillsToLearn: [],
        notes: '',
        updatedAt: now,
      },
    ],
    coachGroups: [
      {
        id: 'grp-1',
        name: 'Gold',
        discipline: 'WAG',
        categoryIds: [],
        tone: 'FX',
        coachIds: [],
        trainingDays: ['mon', 'tue', 'wed'],
        startTime: '16:00',
        endTime: '19:00',
        subgroups: [],
        updatedAt: now,
      },
    ],
    coachMusicTracks: [track],
    coachMusicAssignments: [assignment],
  };
}

describe('Coach UI, Music Timeline & Attendance Helpers', () => {
  describe('isInjuryActiveOnDate & formatInjuryLabel', () => {
    it('tracks active, archived, historical, and pre-start dates accurately', () => {
      const active = makeInjury({ fromDate: '2026-12-01', archived: false });
      expect(isInjuryActiveOnDate(active, '2026-11-30')).toBe(false);
      expect(isInjuryActiveOnDate(active, '2026-12-01')).toBe(true);
      expect(isInjuryActiveOnDate(active, '2026-12-15')).toBe(true);
      expect(isInjuryActiveOnDate(active, '2027-02-01')).toBe(true);

      const archived = makeInjury({ fromDate: '2026-12-01', toDate: '2026-12-10', archived: true });
      expect(isInjuryActiveOnDate(archived, '2026-11-30')).toBe(false);
      expect(isInjuryActiveOnDate(archived, '2026-12-01')).toBe(true);
      expect(isInjuryActiveOnDate(archived, '2026-12-09')).toBe(true);
      expect(isInjuryActiveOnDate(archived, '2026-12-10')).toBe(false);
      expect(isInjuryActiveOnDate(archived, '2026-12-12')).toBe(false);

      const boundedActive = makeInjury({ fromDate: '2026-12-01', toDate: '2026-12-05', archived: false });
      expect(isInjuryActiveOnDate(boundedActive, '2026-12-05')).toBe(true);
      expect(isInjuryActiveOnDate(boundedActive, '2026-12-06')).toBe(false);
    });

    it('uses trimmed title when present and falls back to localized bodyParts labels', () => {
      const areaLabels = { WRISTS: 'Polsi', ANKLES: 'Caviglie' };
      expect(formatInjuryLabel(makeInjury({ title: '  Left wrist pain  ', bodyParts: ['WRISTS'] }), areaLabels)).toBe(
        'Left wrist pain',
      );
      expect(formatInjuryLabel(makeInjury({ title: '   ', bodyParts: ['WRISTS', 'ANKLES'] }), areaLabels)).toBe(
        'Polsi, Caviglie',
      );
      expect(formatInjuryLabel(makeInjury({ title: '', bodyParts: ['WRISTS', 'ELBOW'] }), areaLabels)).toBe(
        'Polsi, ELBOW',
      );
    });
  });

  describe('computeGroupAttendanceMatrix', () => {
    it('filters out rest days, defaults unrecorded slots to PRESENT, and computes exact stats', () => {
      const now = '2026-12-10T10:00:00.000Z';
      const group: CoachGroup = {
        id: 'grp-1',
        name: 'Team A',
        discipline: 'WAG',
        categoryIds: [],
        tone: 'FX',
        coachIds: [],
        trainingDays: ['mon', 'tue', 'wed'],
        startTime: '16:00',
        endTime: '18:00',
        subgroups: [],
        updatedAt: now,
      };
      const base = emptyState();
      // 2026-12-07 Mon, 2026-12-08 Tue, 2026-12-09 Wed (day-plan rest), 2026-12-13 Sun (rest)
      const state: AppState = {
        ...base,
        coachGroups: [group],
        coachAthletes: [
          {
            id: 'ath-b',
            name: 'Bianca',
            discipline: 'WAG',
            groupIds: ['grp-1'],
            subgroupByGroup: {},
            skillsToLearn: [],
            notes: '',
            updatedAt: now,
          },
          {
            id: 'ath-a',
            name: 'Alice',
            discipline: 'WAG',
            groupIds: ['grp-1'],
            subgroupByGroup: {},
            skillsToLearn: [],
            notes: '',
            updatedAt: now,
          },
        ],
        coachRecurringPlans: [
          {
            id: 'grp-1:mon',
            groupId: 'grp-1',
            weekday: 'mon',
            isRest: false,
            sessions: [
              { id: 's-mon', groupId: 'grp-1', startTime: '16:00', endTime: '18:00', name: 'Mon', isRest: false, blocks: [] },
            ],
            updatedAt: now,
          },
          {
            id: 'grp-1:tue',
            groupId: 'grp-1',
            weekday: 'tue',
            isRest: false,
            sessions: [
              { id: 's-tue', groupId: 'grp-1', startTime: '16:00', endTime: '18:00', name: 'Tue', isRest: false, blocks: [] },
            ],
            updatedAt: now,
          },
          {
            id: 'grp-1:wed',
            groupId: 'grp-1',
            weekday: 'wed',
            isRest: false,
            sessions: [
              { id: 's-wed', groupId: 'grp-1', startTime: '16:00', endTime: '18:00', name: 'Wed', isRest: false, blocks: [] },
            ],
            updatedAt: now,
          },
          {
            id: 'grp-1:sun',
            groupId: 'grp-1',
            weekday: 'sun',
            isRest: true,
            sessions: [],
            updatedAt: now,
          },
        ],
        coachDayPlans: [
          {
            id: '2026-12-09:grp-1',
            date: '2026-12-09',
            groupId: 'grp-1',
            isRest: true,
            sessions: [],
            updatedAt: now,
          },
        ],
        coachAttendance: [
          { id: '2026-12-07:grp-1:ath-a', date: '2026-12-07', groupId: 'grp-1', athleteId: 'ath-a', status: 'ABSENT', updatedAt: now },
          { id: '2026-12-08:grp-1:ath-b', date: '2026-12-08', groupId: 'grp-1', athleteId: 'ath-b', status: 'LATE', updatedAt: now },
          // Ignored because 2026-12-09 is overridden as rest
          { id: '2026-12-09:grp-1:ath-a', date: '2026-12-09', groupId: 'grp-1', athleteId: 'ath-a', status: 'ABSENT', updatedAt: now },
        ],
      };

      const matrix = computeGroupAttendanceMatrix(state, group, [
        '2026-12-07',
        '2026-12-08',
        '2026-12-09',
        '2026-12-13',
      ]);

      expect(matrix.scheduledDates).toEqual(['2026-12-07', '2026-12-08']);
      expect(matrix.present).toBe(2);
      expect(matrix.late).toBe(1);
      expect(matrix.absent).toBe(1);
      expect(matrix.attended).toBe(3);
      expect(matrix.total).toBe(4);
      expect(matrix.pct).toBe(75);
      expect(matrix.rows).toEqual([
        {
          athleteId: 'ath-a',
          name: 'Alice',
          present: 1,
          late: 0,
          absent: 1,
          total: 2,
          pct: 50,
          statuses: ['ABSENT', 'PRESENT'],
        },
        {
          athleteId: 'ath-b',
          name: 'Bianca',
          present: 1,
          late: 1,
          absent: 0,
          total: 2,
          pct: 100,
          statuses: ['PRESENT', 'LATE'],
        },
      ]);
    });
  });

  describe('preAudioDurationOf & effectiveDurationOf', () => {
    it('computes exact START_BEEP_TOTAL_SEC + leadIn + active trim length', () => {
      expect(START_BEEP_TOTAL_SEC).toBe(1.45);
      expect(preAudioDurationOf({ startBeep: true, leadInSilenceSec: 2.5 })).toBeCloseTo(3.95, 5);
      expect(preAudioDurationOf({ startBeep: false, leadInSilenceSec: 2.5 })).toBeCloseTo(2.5, 5);
      expect(preAudioDurationOf({ startBeep: false, leadInSilenceSec: -3 })).toBe(0);

      // Beep + lead-in are added AFTER trim is applied to the source track
      const trimmed = {
        startBeep: true,
        leadInSilenceSec: 2.5,
        trimStartSec: 12,
        trimEndSec: 52,
        durationSeconds: 90,
      };
      expect(effectiveDurationOf(trimmed)).toBeCloseTo(1.45 + 2.5 + (52 - 12), 5);
      expect(effectiveDurationOf({ ...trimmed, startBeep: false })).toBeCloseTo(2.5 + 40, 5);
      expect(effectiveDurationOf({ ...trimmed, trimStartSec: 0, trimEndSec: 0 })).toBeCloseTo(1.45 + 2.5 + 90, 5);
    });
  });

  describe('music marks, copy, fork trim clamping & bundle round-trip', () => {
    it('adds sorted rounded marks, deletes marks, and clears array when last mark is removed', () => {
      let state = seedMusicState();
      state = addMusicAssignmentMark(state, 'asg-1', { id: 'mk-early', timeSec: 2.36, label: '  Pose  ' });
      state = addMusicAssignmentMark(state, 'asg-1', { id: 'mk-neg', timeSec: -5, label: 'Start' });
      const marks = state.coachMusicAssignments[0].marks!;
      expect(marks.map((m) => [m.id, m.timeSec, m.label])).toEqual([
        ['mk-neg', 0, 'Start'],
        ['mk-early', 2.4, 'Pose'],
        ['mk-1', 10.5, 'Opening pass'],
        ['mk-2', 80, 'Final tumble'],
      ]);

      state = deleteMusicAssignmentMark(state, 'asg-1', 'mk-neg');
      state = deleteMusicAssignmentMark(state, 'asg-1', 'mk-early');
      state = deleteMusicAssignmentMark(state, 'asg-1', 'mk-1');
      expect(state.coachMusicAssignments[0].marks).toEqual([{ id: 'mk-2', timeSec: 80, label: 'Final tumble' }]);

      state = deleteMusicAssignmentMark(state, 'asg-1', 'mk-2');
      expect(state.coachMusicAssignments[0].marks).toBeUndefined();
    });

    it('copies startBeep and deep-copies marks without mutating source', () => {
      const state = seedMusicState();
      const copied = copyMusicAssignment(state, 'asg-1', 'GYMNAST', 'ath-1', 'asg-copy', '2026-12-10T12:00:00.000Z');
      const src = copied.coachMusicAssignments.find((a) => a.id === 'asg-1')!;
      const dst = copied.coachMusicAssignments.find((a) => a.id === 'asg-copy')!;
      expect(dst.startBeep).toBe(true);
      expect(dst.marks).toEqual(src.marks);
      expect(dst.marks).not.toBe(src.marks);
      expect(dst.marks![0]).not.toBe(src.marks![0]);
    });

    it('clamps marks when forkUpdateAssignmentTrim shrinks effective duration', () => {
      const state = seedMusicState();
      // Disable beep (0), leadIn 1.5, active 30 - 10 = 20 -> effective 21.5
      const shrunk = forkUpdateAssignmentTrim(state, 'asg-1', {
        trimStartSec: 10,
        trimEndSec: 30,
        leadInSilenceSec: 1.5,
        startBeep: false,
      });
      const updated = shrunk.coachMusicAssignments[0];
      expect(updated.startBeep).toBe(false);
      expect(updated.marks?.map((m) => m.timeSec)).toEqual([10.5, 21.5]);

      // Turning beep back on extends effective duration by START_BEEP_TOTAL_SEC (1.45)
      const withBeep = forkUpdateAssignmentTrim(state, 'asg-1', {
        trimStartSec: 0,
        trimEndSec: 50,
        leadInSilenceSec: 1,
        startBeep: true,
      });
      expect(withBeep.coachMusicAssignments[0].marks?.map((m) => m.timeSec)).toEqual([10.5, 52.45]);

      // Replacing marks atomically sorts, clamps, trims labels, and clears when empty
      const withReplaced = forkUpdateAssignmentTrim(state, 'asg-1', {
        trimStartSec: 0,
        trimEndSec: 30,
        leadInSilenceSec: 0,
        startBeep: false,
        marks: [
          { id: 'm-late', timeSec: 45, label: '  Finish  ' },
          { id: 'm-early', timeSec: 4.24, label: 'Start' },
          { id: 'm-blank', timeSec: 10, label: '   ' },
        ],
      });
      expect(withReplaced.coachMusicAssignments[0].marks).toEqual([
        { id: 'm-early', timeSec: 4.2, label: 'Start' },
        { id: 'm-late', timeSec: 30, label: 'Finish' },
      ]);

      const cleared = forkUpdateAssignmentTrim(withReplaced, 'asg-1', {
        trimStartSec: 0,
        trimEndSec: 30,
        leadInSilenceSec: 0,
        startBeep: false,
        marks: [],
      });
      expect(cleared.coachMusicAssignments[0].marks).toBeUndefined();
    });

    it('round-trips startBeep and marks through buildMusicBundleManifest and planMusicBundleImport', () => {
      const source = seedMusicState();
      const manifest = buildMusicBundleManifest(source);
      expect(manifest.assignments[0].startBeep).toBe(true);
      expect(manifest.assignments[0].marks).toEqual([
        { id: 'mk-1', timeSec: 10.5, label: 'Opening pass' },
        { id: 'mk-2', timeSec: 80, label: 'Final tumble' },
      ]);

      // Fresh state with same athlete matched by case-insensitive name fallback
      const target = emptyState();
      target.coachAthletes = [
        {
          id: 'ath-new-id',
          name: 'alice rossi',
          discipline: 'WAG',
          groupIds: [],
          subgroupByGroup: {},
          skillsToLearn: [],
          notes: '',
          updatedAt: '2026-12-11T00:00:00.000Z',
        },
      ];
      const plan = planMusicBundleImport(target, manifest, 'Imported Bundle', '2026-12-11T00:00:00.000Z');
      expect(plan.summary.addedTracks).toBe(1);
      expect(plan.summary.addedAssignments).toBe(1);
      expect(plan.summary.unmatchedCount).toBe(0);
      expect(plan.assignments[0].targetType).toBe('GYMNAST');
      expect(plan.assignments[0].targetId).toBe('ath-new-id');
      expect(plan.assignments[0].startBeep).toBe(true);
      expect(plan.assignments[0].marks).toEqual([
        { id: 'mk-1', timeSec: 10.5, label: 'Opening pass' },
        { id: 'mk-2', timeSec: 80, label: 'Final tumble' },
      ]);
    });
  });

  describe('generateDemoWavBlob & buildCoachDemoState', () => {
    it('synthesizes non-empty audio/wav blobs with valid RIFF/WAVE headers', async () => {
      for (const preset of ['floor_upbeat', 'floor_lyrical', 'warmup_beat'] as const) {
        const blob = generateDemoWavBlob(preset);
        expect(blob.type).toBe('audio/wav');
        expect(blob.size).toBeGreaterThan(44);
        const view = new DataView(await blob.arrayBuffer());
        expect(asciiAt(view, 0, 4)).toBe('RIFF');
        expect(asciiAt(view, 8, 4)).toBe('WAVE');
      }
    });

    it('seeds demo tracks, folders, assignments with marks/beep, body-part injuries, and historical attendance', () => {
      const demo = buildCoachDemoState(emptyState());
      expect(demo.coachMusicTracks.length).toBeGreaterThanOrEqual(3);
      expect(demo.coachMusicFolders.length).toBeGreaterThanOrEqual(2);
      expect(demo.coachMusicAssignments.some((a) => Boolean(a.startBeep) && (a.marks?.length ?? 0) > 0)).toBe(true);
      expect(demo.coachInjuries.length).toBeGreaterThanOrEqual(2);
      expect(demo.coachInjuries.every((inj) => (inj.bodyParts?.length ?? 0) > 0)).toBe(true);
      expect(demo.coachAttendance.length).toBeGreaterThan(0);
    });
  });
});
