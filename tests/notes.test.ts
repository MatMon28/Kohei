import { describe, expect, it } from 'vitest';
import {
  addDailyNote,
  deleteDailyNote,
  deleteDayMeta,
  restoreDailyNote,
  toggleDailyNotePinned,
  updateDailyNote,
} from '../src/context/actions/training';
import { emptyState } from '../src/context/appStorage';
import { translations } from '../src/i18n/translations';
import type { CoachAthlete, CoachGroup, CoachNote, DailyNote, TrainingDayMeta } from '../src/types';
import { buildDailyLogRows } from '../src/utils/excelExportSheets';
import {
  countCoachTileNotes,
  formatDailyMetaNotesForExport,
  getAllDailyNotes,
  getDayOwnNotes,
  getVisibleCoachNotesForDate,
  getVisibleDailyNotesForDate,
  LEGACY_DAILY_NOTE_ID,
  matchesNotesPeriod,
  resolveCoachNoteTarget,
  type NotesPeriodFilterState,
} from '../src/utils/notes';

const makeGroup = (overrides?: Partial<CoachGroup>): CoachGroup => ({
  id: 'g-1',
  name: 'Senior MAG',
  discipline: 'MAG',
  categoryIds: [],
  tone: 'FX',
  coachIds: [],
  trainingDays: ['mon', 'wed', 'fri'],
  startTime: '16:00',
  endTime: '19:00',
  subgroups: [{ id: 'sg-1', name: 'Group A', short: 'A' }],
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const makeAthlete = (overrides?: Partial<CoachAthlete>): CoachAthlete => ({
  id: 'a-1',
  name: 'Luca Rossi',
  discipline: 'MAG',
  groupIds: ['g-1'],
  subgroupByGroup: { 'g-1': 'sg-1' },
  skillsToLearn: [],
  notes: '',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const makeCoachNote = (overrides?: Partial<CoachNote>): CoachNote => ({
  id: 'cn-1',
  date: '2026-12-10',
  loggedAt: '2026-12-10T17:00:00.000Z',
  groupId: 'g-1',
  text: 'Focus on landings',
  updatedAt: '2026-12-10T17:00:00.000Z',
  ...overrides,
});

const makeDailyNote = (overrides?: Partial<DailyNote>): DailyNote => ({
  id: 'dn-1',
  date: '2026-12-10',
  loggedAt: '2026-12-10T18:00:00.000Z',
  text: 'Keep shoulders tight',
  pinned: false,
  updatedAt: '2026-12-10T18:00:00.000Z',
  ...overrides,
});

describe('getVisibleCoachNotesForDate', () => {
  const group = makeGroup();
  const groupAthleteIds = new Set(['a-1']);

  it('keeps pinned group, subgroup, and athlete notes visible on creation and following dates only', () => {
    const notes: CoachNote[] = [
      makeCoachNote({ id: 'p-grp', date: '2026-12-10', loggedAt: '2026-12-10T16:00:00.000Z', pinned: true }),
      makeCoachNote({ id: 'p-sg', date: '2026-12-10', loggedAt: '2026-12-10T16:10:00.000Z', subgroupId: 'sg-1', pinned: true }),
      makeCoachNote({ id: 'p-ath', date: '2026-12-10', loggedAt: '2026-12-10T16:20:00.000Z', athleteId: 'a-1', pinned: true }),
    ];

    expect(getVisibleCoachNotesForDate(notes, group, groupAthleteIds, '2026-12-09', true)).toEqual([]);
    expect(getVisibleCoachNotesForDate(notes, group, groupAthleteIds, '2026-12-10', true).map((n) => n.id)).toEqual([
      'p-ath',
      'p-sg',
      'p-grp',
    ]);
    expect(getVisibleCoachNotesForDate(notes, group, groupAthleteIds, '2026-12-15', true).map((n) => n.id)).toEqual([
      'p-ath',
      'p-sg',
      'p-grp',
    ]);
  });

  it('shows unpinned notes only on their exact date', () => {
    const notes: CoachNote[] = [
      makeCoachNote({ id: 'u-1', date: '2026-12-10', pinned: false }),
      makeCoachNote({ id: 'u-other-group', date: '2026-12-10', groupId: 'g-2', pinned: false }),
    ];

    expect(getVisibleCoachNotesForDate(notes, group, groupAthleteIds, '2026-12-09', true)).toEqual([]);
    expect(getVisibleCoachNotesForDate(notes, group, groupAthleteIds, '2026-12-10', true).map((n) => n.id)).toEqual(['u-1']);
    expect(getVisibleCoachNotesForDate(notes, group, groupAthleteIds, '2026-12-11', true)).toEqual([]);
  });

  it('hides all athlete notes when showAthleteNotes is false while keeping group and subgroup notes', () => {
    const notes: CoachNote[] = [
      makeCoachNote({ id: 'grp-day', date: '2026-12-12', loggedAt: '2026-12-12T10:00:00.000Z' }),
      makeCoachNote({ id: 'sg-pin', date: '2026-12-10', loggedAt: '2026-12-10T10:00:00.000Z', subgroupId: 'sg-1', pinned: true }),
      makeCoachNote({ id: 'ath-day', date: '2026-12-12', loggedAt: '2026-12-12T11:00:00.000Z', athleteId: 'a-1' }),
      makeCoachNote({ id: 'ath-pin', date: '2026-12-09', loggedAt: '2026-12-09T11:00:00.000Z', athleteId: 'a-1', pinned: true }),
    ];

    expect(getVisibleCoachNotesForDate(notes, group, groupAthleteIds, '2026-12-12', false).map((n) => n.id)).toEqual([
      'sg-pin',
      'grp-day',
    ]);
  });

  it('sorts pinned notes before unpinned notes, newest loggedAt first within each tier', () => {
    const notes: CoachNote[] = [
      makeCoachNote({ id: 'u-old', date: '2026-12-12', loggedAt: '2026-12-12T08:00:00.000Z', pinned: false }),
      makeCoachNote({ id: 'p-old', date: '2026-12-10', loggedAt: '2026-12-10T09:00:00.000Z', pinned: true }),
      makeCoachNote({ id: 'u-new', date: '2026-12-12', loggedAt: '2026-12-12T19:00:00.000Z', pinned: false }),
      makeCoachNote({ id: 'p-new', date: '2026-12-11', loggedAt: '2026-12-11T15:00:00.000Z', pinned: true }),
    ];

    expect(getVisibleCoachNotesForDate(notes, group, groupAthleteIds, '2026-12-12', true).map((n) => n.id)).toEqual([
      'p-new',
      'p-old',
      'u-new',
      'u-old',
    ]);
  });
});

describe('resolveCoachNoteTarget', () => {
  const group = makeGroup({ id: 'g-1', name: 'Senior MAG', tone: 'PB', subgroups: [{ id: 'sg-1', name: 'Squad A', short: 'A' }] });
  const athleteMap = new Map<string, CoachAthlete>([['a-1', makeAthlete()]]);

  it('resolves group, subgroup, athlete, and deleted-subgroup fallback', () => {
    expect(resolveCoachNoteTarget(makeCoachNote(), group, athleteMap, 'Deleted')).toEqual({
      kind: 'GROUP',
      label: 'Senior MAG',
      tone: 'PB',
    });

    expect(resolveCoachNoteTarget(makeCoachNote({ subgroupId: 'sg-1' }), group, athleteMap, 'Deleted')).toEqual({
      kind: 'SUBGROUP',
      label: 'Squad A',
      tone: 'PB',
    });

    expect(resolveCoachNoteTarget(makeCoachNote({ athleteId: 'a-1' }), group, athleteMap, 'Deleted')).toEqual({
      kind: 'ATHLETE',
      label: 'Luca Rossi',
      tone: 'SR',
    });

    expect(resolveCoachNoteTarget(makeCoachNote({ subgroupId: 'sg-deleted' }), group, athleteMap, 'Deleted')).toEqual({
      kind: 'GROUP',
      label: 'Senior MAG',
      tone: 'PB',
    });

    expect(resolveCoachNoteTarget(makeCoachNote({ athleteId: 'a-missing' }), group, athleteMap, 'Deleted')).toEqual({
      kind: 'ATHLETE',
      label: 'Deleted',
      tone: 'SR',
    });
  });
});

describe('countCoachTileNotes', () => {
  it('counts pinned + today, pinned-only, unpinned-only, and empty states', () => {
    const today = '2026-12-12';
    const pinnedOld = makeCoachNote({ id: 'p-1', date: '2026-12-10', pinned: true });
    const pinnedToday = makeCoachNote({ id: 'p-2', date: today, pinned: true });
    const dayOnly = makeCoachNote({ id: 'd-1', date: today, pinned: false });
    const otherDayUnpinned = makeCoachNote({ id: 'd-2', date: '2026-12-11', pinned: false });

    expect(countCoachTileNotes([pinnedOld, pinnedToday, dayOnly, otherDayUnpinned], today)).toEqual({
      pinnedCount: 2,
      dayOnlyCount: 1,
      totalCount: 4,
    });
    expect(countCoachTileNotes([pinnedOld], today)).toEqual({
      pinnedCount: 1,
      dayOnlyCount: 0,
      totalCount: 1,
    });
    expect(countCoachTileNotes([dayOnly], today)).toEqual({
      pinnedCount: 0,
      dayOnlyCount: 1,
      totalCount: 1,
    });
    expect(countCoachTileNotes([], today)).toEqual({
      pinnedCount: 0,
      dayOnlyCount: 0,
      totalCount: 0,
    });
  });
});

describe('daily note actions and selectors', () => {
  const earlierDate = '2026-12-10';
  const today = '2026-12-12';
  const laterDate = '2026-12-14';

  it('adds, edits, toggles pin, deletes, and restores daily notes with pinned propagation on date >= note.date', () => {
    let state = emptyState();
    const note = makeDailyNote({
      id: 'dn-1',
      date: earlierDate,
      loggedAt: '2026-12-10T18:00:00.000Z',
      text: 'Initial note',
      pinned: false,
    });

    state = addDailyNote(state, earlierDate, note);
    expect(getVisibleDailyNotesForDate(state.dayMeta, earlierDate).map((n) => n.id)).toEqual(['dn-1']);
    expect(getVisibleDailyNotesForDate(state.dayMeta, today)).toEqual([]);

    state = toggleDailyNotePinned(state, earlierDate, 'dn-1', '2026-12-10T18:05:00.000Z');
    expect(getVisibleDailyNotesForDate(state.dayMeta, '2026-12-09')).toEqual([]);
    expect(getVisibleDailyNotesForDate(state.dayMeta, earlierDate).map((n) => n.pinned)).toEqual([true]);
    expect(getVisibleDailyNotesForDate(state.dayMeta, today).map((n) => n.id)).toEqual(['dn-1']);
    expect(getVisibleDailyNotesForDate(state.dayMeta, laterDate).map((n) => n.id)).toEqual(['dn-1']);

    state = updateDailyNote(state, earlierDate, 'dn-1', '  Updated note  ', '2026-12-10T18:10:00.000Z');
    expect(getVisibleDailyNotesForDate(state.dayMeta, today)[0]?.text).toBe('Updated note');

    const removed = getDayOwnNotes(state.dayMeta.find((m) => m.date === earlierDate))[0];
    state = deleteDailyNote(state, earlierDate, 'dn-1');
    expect(state.dayMeta).toEqual([]);
    expect(getVisibleDailyNotesForDate(state.dayMeta, today)).toEqual([]);

    state = restoreDailyNote(state, earlierDate, removed);
    expect(getVisibleDailyNotesForDate(state.dayMeta, today).map((n) => n.text)).toEqual(['Updated note']);
  });

  it('surfaces legacy dayNotes via getDayOwnNotes, promotes cleanly on edit or pin, and restores on undo', () => {
    const legacyMeta: TrainingDayMeta = { date: earlierDate, dayNotes: 'Legacy diary entry' };
    let state = { ...emptyState(), dayMeta: [legacyMeta] };

    const own = getDayOwnNotes(state.dayMeta[0]);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ id: LEGACY_DAILY_NOTE_ID, text: 'Legacy diary entry', pinned: false });
    expect(getAllDailyNotes(state.dayMeta).map((n) => n.text)).toEqual(['Legacy diary entry']);

    // Delete & restore legacy note directly
    const deleted = deleteDailyNote(state, earlierDate, LEGACY_DAILY_NOTE_ID);
    expect(deleted.dayMeta).toEqual([]);
    const restored = restoreDailyNote(deleted, earlierDate, own[0]);
    expect(restored.dayMeta[0]?.dayNotes).toBe('Legacy diary entry');

    // Promote on edit
    const edited = updateDailyNote(state, earlierDate, LEGACY_DAILY_NOTE_ID, 'Edited legacy', '2026-12-10T19:00:00.000Z', 'promoted-edit');
    expect(edited.dayMeta[0]?.dayNotes).toBeUndefined();
    expect(edited.dayMeta[0]?.notes).toEqual([
      {
        id: 'promoted-edit',
        date: earlierDate,
        loggedAt: '2026-12-10T19:00:00.000Z',
        text: 'Edited legacy',
        pinned: false,
        updatedAt: '2026-12-10T19:00:00.000Z',
      },
    ]);

    // Promote on pin
    state = toggleDailyNotePinned(state, earlierDate, LEGACY_DAILY_NOTE_ID, '2026-12-10T19:05:00.000Z', 'promoted-pin');
    expect(state.dayMeta[0]?.dayNotes).toBeUndefined();
    expect(state.dayMeta[0]?.notes?.[0]).toMatchObject({
      id: 'promoted-pin',
      text: 'Legacy diary entry',
      pinned: true,
    });
    expect(getVisibleDailyNotesForDate(state.dayMeta, today).map((n) => n.id)).toEqual(['promoted-pin']);
  });

  it('deleteDayMeta removes today ratings, durations, and same-day notes while preserving earlier pinned notes', () => {
    const pinnedEarlier = makeDailyNote({ id: 'pin-prev', date: earlierDate, text: 'Stick the dismount', pinned: true });
    const todayNote = makeDailyNote({ id: 'today-note', date: today, text: 'Felt tired', pinned: false });
    const state = {
      ...emptyState(),
      dayMeta: [
        { date: earlierDate, notes: [pinnedEarlier] },
        {
          date: today,
          totalDurationMinutes: 120,
          energyBefore: 4 as const,
          satisfaction: 3 as const,
          soreness: 2 as const,
          sorenessAreas: ['WRISTS'],
          notes: [todayNote],
        },
      ],
    };

    const next = deleteDayMeta(state, today);
    expect(next.dayMeta.find((m) => m.date === today)).toBeUndefined();
    expect(getVisibleDailyNotesForDate(next.dayMeta, today).map((n) => n.id)).toEqual(['pin-prev']);
  });
});

describe('matchesNotesPeriod', () => {
  const baseFilter: NotesPeriodFilterState = {
    mode: 'ALL',
    dayDate: '2026-12-12',
    monthYear: 2026,
    monthIndex: 11, // December
    customFrom: '2026-12-05',
    customTo: '2026-12-15',
  };

  it('matches ALL, DAY, MONTH, and CUSTOM periods accurately', () => {
    expect(matchesNotesPeriod('2025-01-01', { ...baseFilter, mode: 'ALL' })).toBe(true);

    expect(matchesNotesPeriod('2026-12-12', { ...baseFilter, mode: 'DAY' })).toBe(true);
    expect(matchesNotesPeriod('2026-12-11', { ...baseFilter, mode: 'DAY' })).toBe(false);

    expect(matchesNotesPeriod('2026-12-01', { ...baseFilter, mode: 'MONTH' })).toBe(true);
    expect(matchesNotesPeriod('2026-12-31', { ...baseFilter, mode: 'MONTH' })).toBe(true);
    expect(matchesNotesPeriod('2026-11-30', { ...baseFilter, mode: 'MONTH' })).toBe(false);
    expect(matchesNotesPeriod('2027-01-01', { ...baseFilter, mode: 'MONTH' })).toBe(false);

    expect(matchesNotesPeriod('2026-12-05', { ...baseFilter, mode: 'CUSTOM' })).toBe(true);
    expect(matchesNotesPeriod('2026-12-10', { ...baseFilter, mode: 'CUSTOM' })).toBe(true);
    expect(matchesNotesPeriod('2026-12-15', { ...baseFilter, mode: 'CUSTOM' })).toBe(true);
    expect(matchesNotesPeriod('2026-12-04', { ...baseFilter, mode: 'CUSTOM' })).toBe(false);
    expect(matchesNotesPeriod('2026-12-16', { ...baseFilter, mode: 'CUSTOM' })).toBe(false);
  });
});

describe('formatDailyMetaNotesForExport and buildDailyLogRows', () => {
  it('combines discrete notes and legacy dayNotes cleanly', () => {
    const both: TrainingDayMeta = {
      date: '2026-12-12',
      notes: [
        makeDailyNote({ id: 'n-1', text: '  First note  ' }),
        makeDailyNote({ id: 'n-2', text: '   ' }),
        makeDailyNote({ id: 'n-3', text: 'Second note' }),
      ],
      dayNotes: '  Legacy note  ',
    };
    const empty: TrainingDayMeta = { date: '2026-12-11', notes: [makeDailyNote({ text: '  ' })], dayNotes: '   ' };

    expect(formatDailyMetaNotesForExport(both)).toBe('First note | Second note | Legacy note');
    expect(formatDailyMetaNotesForExport(empty)).toBeNull();
    expect(formatDailyMetaNotesForExport({ date: '2026-12-10' })).toBeNull();

    const state = { ...emptyState(), dayMeta: [empty, both] };
    const { rows } = buildDailyLogRows(state, undefined, (ap) => ap, translations.en);
    expect(rows).toHaveLength(2);
    expect(rows[0][7]).toBeNull();
    expect(rows[1][7]).toBe('First note | Second note | Legacy note');
  });
});
