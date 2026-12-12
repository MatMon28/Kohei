=== tests/calendarAndWeekSwipe.test.tsx ===
   1 | import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
   2 | import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
   3 | import { CoachPlanView } from '../src/components/coach/CoachPlanView';
   4 | import { MonthCalendarModal } from '../src/components/common/MonthCalendarModal';
   5 | import { AppProvider } from '../src/context/AppContext';
   6 | import { emptyState } from '../src/context/appStorage';
   7 | import type { AppState } from '../src/types';
   8 | import { formatDay, formatMonth, shiftDay, todayKey } from '../src/utils/dates';
   9 | import { weekStartOf } from '../src/utils/planning';
  10 | 
  11 | function dispatchPointer(
  12 |   el: Element,
  13 |   type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  14 |   pointerId: number,
  15 |   clientX: number,
  16 |   clientY: number,
  17 | ) {
  18 |   const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
  19 |   Object.defineProperty(ev, 'pointerId', { value: pointerId });
  20 |   Object.defineProperty(ev, 'pointerType', { value: 'touch' });
  21 |   Object.defineProperty(ev, 'isPrimary', { value: true });
  22 |   el.dispatchEvent(ev);
  23 | }
  24 | 
  25 | function makeBaseState(role: 'GYMNAST' | 'COACH' = 'GYMNAST'): AppState {
  26 |   const base = emptyState();
  27 |   return {
  28 |     ...base,
  29 |     profile: {
  30 |       id: 'p1',
  31 |       role,
  32 |       name: 'Kohei',
  33 |       discipline: 'MAG',
  34 |       category: 'SENIOR',
  35 |       language: 'en',
  36 |       onboardingCompleted: true,
  37 |     },
  38 |     coachGroups: role === 'COACH'
  39 |       ? [{
  40 |           id: 'g1',
  41 |           name: 'Senior MAG',
  42 |           discipline: 'MAG',
  43 |           categoryIds: [],
  44 |           tone: 'FX',
  45 |           coachIds: [],
  46 |           trainingDays: ['mon', 'wed', 'fri'],
  47 |           startTime: '16:00',
  48 |           endTime: '19:00',
  49 |           subgroups: [],
  50 |           updatedAt: '2026-06-01T00:00:00.000Z',
  51 |         }]
  52 |       : [],
  53 |   };
  54 | }
  55 | 
  56 | describe('MonthCalendarModal & CoachPlanView swipe parity', () => {
  57 |   beforeEach(() => {
  58 |     localStorage.clear();
  59 |     vi.spyOn(console, 'error').mockImplementation(() => undefined);
  60 |   });
  61 | 
  62 |   afterEach(() => {
  63 |     cleanup();
  64 |     vi.restoreAllMocks();
  65 |   });
  66 | 
  67 |   it('swipes left to advance a month and swipes right to go back a month without selecting a day', () => {
  68 |     const onSelectDay = vi.fn();
  69 |     const onClose = vi.fn();
  70 | 
  71 |     render(
  72 |       <AppProvider initial={makeBaseState()}>
  73 |         <MonthCalendarModal
  74 |           mode="day"
  75 |           title="Pick day"
  76 |           anchorDate="2026-06-15"
  77 |           selectedDate="2026-06-15"
  78 |           markedDates={new Set()}
  79 |           prevLabel="Previous month"
  80 |           nextLabel="Next month"
  81 |           footerLabel="Today"
  82 |           onFooterClick={vi.fn()}
  83 |           onSelectDay={onSelectDay}
  84 |           onClose={onClose}
  85 |         />
  86 |       </AppProvider>,
  87 |     );
  88 | 
  89 |     const juneLabel = formatMonth(2026, 5, 'en');
  90 |     const julyLabel = formatMonth(2026, 6, 'en');
  91 |     expect(screen.getByText(juneLabel)).toBeTruthy();
  92 | 
  93 |     // Start swipe on a day button and swipe left -> advances to July, suppresses trailing click
  94 |     const day15Btn = screen.getByRole('button', { name: formatDay('2026-06-15', 'en') });
  95 |     act(() => {
  96 |       dispatchPointer(day15Btn, 'pointerdown', 1, 220, 140);
  97 |       dispatchPointer(day15Btn, 'pointermove', 1, 200, 141);
  98 |       dispatchPointer(day15Btn, 'pointermove', 1, 150, 142);
  99 |       dispatchPointer(day15Btn, 'pointerup', 1, 150, 142);
 100 |     });
 101 |     // Browser may emit a click on the button/grid right after pointerup
 102 |     fireEvent.click(day15Btn);
 103 | 
 104 |     expect(screen.getByText(julyLabel)).toBeTruthy();
 105 |     expect(onSelectDay).not.toHaveBeenCalled();
 106 |     expect(onClose).not.toHaveBeenCalled();
 107 | 
 108 |     const julyGrid = screen.getByRole('button', { name: formatDay('2026-07-10', 'en') }).closest('.anim-day-next');
 109 |     expect(julyGrid).toBeTruthy();
 110 | 
 111 |     // Swipe right on July grid -> returns to June with anim-day-prev
 112 |     const julyDayBtn = screen.getByRole('button', { name: formatDay('2026-07-10', 'en') });
 113 |     act(() => {
 114 |       dispatchPointer(julyDayBtn, 'pointerdown', 2, 120, 140);
 115 |       dispatchPointer(julyDayBtn, 'pointermove', 2, 140, 141);
 116 |       dispatchPointer(julyDayBtn, 'pointermove', 2, 190, 141);
 117 |       dispatchPointer(julyDayBtn, 'pointerup', 2, 190, 141);
 118 |     });
 119 |     fireEvent.click(julyDayBtn);
 120 | 
 121 |     expect(screen.getByText(juneLabel)).toBeTruthy();
 122 |     expect(onSelectDay).not.toHaveBeenCalled();
 123 |     const backJuneGrid = screen.getByRole('button', { name: formatDay('2026-06-15', 'en') }).closest('.anim-day-prev');
 124 |     expect(backJuneGrid).toBeTruthy();
 125 |   });
 126 | 
 127 |   it('allows normal tap on a day in MonthCalendarModal to select the day and close', () => {
 128 |     const onSelectDay = vi.fn();
 129 |     const onClose = vi.fn();
 130 | 
 131 |     render(
 132 |       <AppProvider initial={makeBaseState()}>
 133 |         <MonthCalendarModal
 134 |           mode="day"
 135 |           title="Pick day"
 136 |           anchorDate="2026-06-15"
 137 |           selectedDate="2026-06-15"
 138 |           markedDates={new Set()}
 139 |           prevLabel="Previous month"
 140 |           nextLabel="Next month"
 141 |           footerLabel="Today"
 142 |           onFooterClick={vi.fn()}
 143 |           onSelectDay={onSelectDay}
 144 |           onClose={onClose}
 145 |         />
 146 |       </AppProvider>,
 147 |     );
 148 | 
 149 |     const day20Btn = screen.getByRole('button', { name: formatDay('2026-06-20', 'en') });
 150 |     act(() => {
 151 |       dispatchPointer(day20Btn, 'pointerdown', 3, 100, 100);
 152 |       dispatchPointer(day20Btn, 'pointerup', 3, 101, 100);
 153 |     });
 154 |     fireEvent.click(day20Btn);
 155 | 
 156 |     expect(onSelectDay).toHaveBeenCalledTimes(1);
 157 |     expect(onSelectDay).toHaveBeenCalledWith('2026-06-20');
 158 |     expect(onClose).toHaveBeenCalledTimes(1);
 159 |   });
 160 | 
 161 |   it('swipes CoachPlanView week pill left/right to step weeks with directional animations', () => {
 162 |     const state = makeBaseState('COACH');
 163 |     render(
 164 |       <AppProvider initial={state}>
 165 |         <CoachPlanView />
 166 |       </AppProvider>,
 167 |     );
 168 | 
 169 |     const currentWs = weekStartOf(todayKey(), state.settings.weekStartsOnMonday);
 170 |     const nextWs = shiftDay(currentWs, 7);
 171 |     const formatRange = (ws: string) => `${formatDay(ws, 'en', 'short')} – ${formatDay(shiftDay(ws, 6), 'en', 'short')}`;
 172 | 
 173 |     const initialSpan = screen.getByText(formatRange(currentWs));
 174 |     const pill = initialSpan.closest('button') as HTMLElement;
 175 |     expect(pill.style.touchAction).toBe('pan-y');
 176 | 
 177 |     // Drag left live follow clamped and step forward 7 days
 178 |     act(() => {
 179 |       dispatchPointer(pill, 'pointerdown', 1, 200, 50);
 180 |       dispatchPointer(pill, 'pointermove', 1, 180, 51);
 181 |     });
 182 |     expect(pill.style.transform).toContain('translate3d(-11px');
 183 | 
 184 |     act(() => {
 185 |       dispatchPointer(pill, 'pointermove', 1, 0, 51);
 186 |     });
 187 |     expect(pill.style.transform).toContain('translate3d(-44px');
 188 | 
 189 |     act(() => {
 190 |       dispatchPointer(pill, 'pointerup', 1, 0, 51);
 191 |     });
 192 | 
 193 |     const nextSpan = screen.getByText(formatRange(nextWs));
 194 |     expect((nextSpan.parentElement as HTMLElement).className).toContain('anim-day-next');
 195 |     expect(pill.style.transform).toBe('');
 196 | 
 197 |     // Return to today's week sets anim-day-prev when jumping back from a future week
 198 |     const todayWeekBtn = screen.getByRole('button', { name: /Today.?s week/i });
 199 |     fireEvent.click(todayWeekBtn);
 200 |     expect((screen.getByText(formatRange(currentWs)).parentElement as HTMLElement).className).toContain('anim-day-prev');
 201 | 
 202 |     // Arrow buttons set anim-day-next / anim-day-prev
 203 |     fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
 204 |     expect((screen.getByText(formatRange(nextWs)).parentElement as HTMLElement).className).toContain('anim-day-next');
 205 | 
 206 |     // Swipe right steps back 7 days with anim-day-prev
 207 |     act(() => {
 208 |       dispatchPointer(pill, 'pointerdown', 2, 120, 50);
 209 |       dispatchPointer(pill, 'pointermove', 2, 140, 50);
 210 |       dispatchPointer(pill, 'pointermove', 2, 190, 50);
 211 |       dispatchPointer(pill, 'pointerup', 2, 190, 50);
 212 |     });
 213 | 
 214 |     const backSpan = screen.getByText(formatRange(currentWs));
 215 |     expect((backSpan.parentElement as HTMLElement).className).toContain('anim-day-prev');
 216 |   });
 217 | 
 218 |   it('supports horizontal swipe in MonthCalendarModal week mode without triggering onSelectDay', () => {
 219 |     const onSelectDay = vi.fn();
 220 |     const onClose = vi.fn();
 221 | 
 222 |     render(
 223 |       <AppProvider initial={makeBaseState()}>
 224 |         <MonthCalendarModal
 225 |           mode="week"
 226 |           title="Pick week"
 227 |           anchorDate="2026-06-15"
 228 |           selectedWeekStart="2026-06-15"
 229 |           markedDates={new Set()}
 230 |           prevLabel="Previous month"
 231 |           nextLabel="Next month"
 232 |           footerLabel="This week"
 233 |           onFooterClick={vi.fn()}
 234 |           onSelectDay={onSelectDay}
 235 |           onClose={onClose}
 236 |         />
 237 |       </AppProvider>,
 238 |     );
 239 | 
 240 |     expect(screen.getByText(formatMonth(2026, 5, 'en'))).toBeTruthy();
 241 | 
 242 |     const day15Btn = screen.getByRole('button', { name: formatDay('2026-06-15', 'en') });
 243 |     const gridWrapper = day15Btn.closest('[style*="touch-action"]') as HTMLElement;
 244 |     expect(gridWrapper).toBeTruthy();
 245 | 
 246 |     act(() => {
 247 |       dispatchPointer(day15Btn, 'pointerdown', 4, 240, 120);
 248 |       dispatchPointer(day15Btn, 'pointermove', 4, 40, 120);
 249 |     });
 250 |     expect(gridWrapper.style.transform).toContain('translate3d(-48px');
 251 | 
 252 |     act(() => {
 253 |       dispatchPointer(day15Btn, 'pointerup', 4, 40, 120);
 254 |     });
 255 |     fireEvent.click(day15Btn);
 256 | 
 257 |     expect(screen.getByText(formatMonth(2026, 6, 'en'))).toBeTruthy();
 258 |     expect(onSelectDay).not.toHaveBeenCalled();
 259 |     expect(onClose).not.toHaveBeenCalled();
 260 |   });
 261 | });
 262 | 

=== tests/coachHours.test.ts ===
   1 | import { describe, expect, it } from 'vitest';
   2 | import { emptyState } from '../src/context/appStorage';
   3 | import { setCoachHourOverride } from '../src/context/actions';
   4 | import type { CoachGroup, CoachPerson, CoachRecurringPlan } from '../src/types';
   5 | import { computeCoachDayHours, computeCoachRangeHours, mergeMinuteIntervals, parseHourOverride } from '../src/utils/coachHours';
   6 | 
   7 | describe('Coach auto-calculated gym hours & overrides', () => {
   8 |   const c1: CoachPerson = {
   9 |     id: 'c1',
  10 |     name: 'Head Coach',
  11 |     initials: 'HC',
  12 |     role: 'Head Coach',
  13 |     tone: 'FX',
  14 |     isMe: true,
  15 |     updatedAt: '2026-12-01T10:00:00.000Z',
  16 |   };
  17 |   const c2: CoachPerson = {
  18 |     id: 'c2',
  19 |     name: 'Assistant',
  20 |     initials: 'AC',
  21 |     role: 'Assistant',
  22 |     tone: 'UB',
  23 |     isMe: false,
  24 |     updatedAt: '2026-12-01T10:00:00.000Z',
  25 |   };
  26 |   const grp: CoachGroup = {
  27 |     id: 'g1',
  28 |     name: 'MAG',
  29 |     discipline: 'MAG',
  30 |     categoryIds: ['senior'],
  31 |     tone: 'FX',
  32 |     coachIds: ['c1'],
  33 |     trainingDays: ['mon'],
  34 |     startTime: '16:00',
  35 |     endTime: '19:00',
  36 |     subgroups: [{ id: 'sg1', name: 'A', short: 'A', defaultCoachId: 'c1' }],
  37 |     updatedAt: '2026-12-01T10:00:00.000Z',
  38 |   };
  39 | 
  40 |   it('parses decimal and range hour overrides and merges overlapping intervals', () => {
  41 |     expect(parseHourOverride('3.5')).toBe(3.5);
  42 |     expect(parseHourOverride('2,25')).toBe(2.25);
  43 |     expect(parseHourOverride('16:00-19:30')).toBe(3.5);
  44 |     expect(parseHourOverride('bad')).toBeNull();
  45 |     // Overlapping [16:00-18:00] and [17:00-19:00] = 180 min (3h), not 4h
  46 |     expect(mergeMinuteIntervals([[960, 1080], [1020, 1140]])).toBe(180);
  47 |   });
  48 | 
  49 |   it('calculates auto hours from groups + block overrides, and respects manual overrides + reset', () => {
  50 |     const rec: CoachRecurringPlan = {
  51 |       id: 'g1:mon',
  52 |       groupId: 'g1',
  53 |       weekday: 'mon',
  54 |       isRest: false,
  55 |       sessions: [
  56 |         {
  57 |           id: 's1',
  58 |           groupId: 'g1',
  59 |           startTime: '16:00',
  60 |           endTime: '19:00',
  61 |           name: 'MAG',
  62 |           isRest: false,
  63 |           blocks: [
  64 |             {
  65 |               id: 'b1',
  66 |               kind: 'APPARATUS',
  67 |               startTime: '16:00',
  68 |               endTime: '17:30',
  69 |               minutes: 90,
  70 |               splitBySubgroup: false,
  71 |               activity: 'FX',
  72 |               coachIdOverride: 'c2', // assistant covers first 1.5h instead of c1
  73 |             },
  74 |             {
  75 |               id: 'b2',
  76 |               kind: 'APPARATUS',
  77 |               startTime: '17:30',
  78 |               endTime: '19:00',
  79 |               minutes: 90,
  80 |               splitBySubgroup: false,
  81 |               activity: 'PB',
  82 |             },
  83 |           ],
  84 |         },
  85 |       ],
  86 |       updatedAt: '2026-12-01T10:00:00.000Z',
  87 |     };
  88 | 
  89 |     let state = {
  90 |       ...emptyState(),
  91 |       coachPeople: [c1, c2],
  92 |       coachGroups: [grp],
  93 |       coachRecurringPlans: [rec],
  94 |     };
  95 | 
  96 |     // 2026-12-07 is a Monday
  97 |     expect(computeCoachDayHours(state, 'c1', '2026-12-07')).toEqual({ hours: 1.5, source: 'AUTO' });
  98 |     expect(computeCoachDayHours(state, 'c2', '2026-12-07')).toEqual({ hours: 1.5, source: 'AUTO' });
  99 | 
 100 |     // Manual weekday override
 101 |     state = setCoachHourOverride(state, 'c1', 'mon', '16:00-20:00');
 102 |     expect(computeCoachDayHours(state, 'c1', '2026-12-07')).toEqual({
 103 |       hours: 4,
 104 |       source: 'MANUAL_WEEKDAY',
 105 |       raw: '16:00-20:00',
 106 |     });
 107 | 
 108 |     const range = computeCoachRangeHours(state, 'c1', ['2026-12-07', '2026-12-08']);
 109 |     expect(range.totalHours).toBe(4);
 110 |     expect(range.hasManualOverride).toBe(true);
 111 | 
 112 |     // Reset to Auto
 113 |     state = setCoachHourOverride(state, 'c1', 'mon', undefined);
 114 |     expect(computeCoachDayHours(state, 'c1', '2026-12-07')).toEqual({ hours: 1.5, source: 'AUTO' });
 115 |   });
 116 | });
 117 | 

=== tests/coachInjuries.test.ts ===
   1 | import { describe, expect, it } from 'vitest';
   2 | import { emptyState } from '../src/context/appStorage';
   3 | import { archiveCoachInjury, unarchiveCoachInjury, upsertCoachInjury } from '../src/context/actions';
   4 | import type { CoachInjury } from '../src/types';
   5 | 
   6 | describe('Coach injury archiving and post-archive editing', () => {
   7 |   it('auto-sets toDate to today on archive and keeps all fields editable afterward', () => {
   8 |     const injury: CoachInjury = {
   9 |       id: 'inj_1',
  10 |       athleteId: 'ath_1',
  11 |       title: 'Wrist sprain',
  12 |       restrictedApparatus: ['PH', 'PB'],
  13 |       fromDate: '2026-11-20',
  14 |       notes: 'Tape before pommel',
  15 |       archived: false,
  16 |       updatedAt: '2026-11-20T10:00:00.000Z',
  17 |     };
  18 | 
  19 |     let state = upsertCoachInjury(emptyState(), injury);
  20 |     state = archiveCoachInjury(state, 'inj_1', '2026-12-04');
  21 | 
  22 |     const archived = state.coachInjuries[0];
  23 |     expect(archived.archived).toBe(true);
  24 |     expect(archived.toDate).toBe('2026-12-04');
  25 | 
  26 |     // Post-archive edit preserves archived status and updates fields
  27 |     state = upsertCoachInjury(state, {
  28 |       ...archived,
  29 |       title: 'Right wrist sprain (resolved)',
  30 |       toDate: '2026-12-03',
  31 |       restrictedApparatus: ['PH'],
  32 |       notes: 'Cleared for PB',
  33 |     });
  34 |     const edited = state.coachInjuries[0];
  35 |     expect(edited.archived).toBe(true);
  36 |     expect(edited.title).toBe('Right wrist sprain (resolved)');
  37 |     expect(edited.toDate).toBe('2026-12-03');
  38 |     expect(edited.restrictedApparatus).toEqual(['PH']);
  39 | 
  40 |     state = unarchiveCoachInjury(state, 'inj_1');
  41 |     expect(state.coachInjuries[0].archived).toBe(false);
  42 |   });
  43 | });
  44 | 

=== tests/coachMusic.test.ts ===
   1 | import { describe, expect, it } from 'vitest';
   2 | import {
   3 |   copyMusicAssignment,
   4 |   deleteMusicAssignment,
   5 |   forkUpdateAssignmentTrim,
   6 |   setMusicAssignmentArchived,
   7 | } from '../src/context/actions';
   8 | import { emptyState } from '../src/context/appStorage';
   9 | import type { AppState, CoachMusicAssignment, CoachMusicTrack } from '../src/types';
  10 | import { isExternalAudioMuted, setExternalAudioMuted } from '../src/utils/focusAudio';
  11 | import { buildMusicBundleManifest, planMusicBundleImport } from '../src/utils/musicBundle';
  12 | import {
  13 |   applyStickyGroupSelection,
  14 |   createDraftImportItems,
  15 |   defaultBatchFolderName,
  16 | } from '../src/utils/musicImportLogic';
  17 | import {
  18 |   advanceQueueOnTrackEnd,
  19 |   buildGymnastGroupQueue,
  20 |   buildPrepPlanQueue,
  21 |   swapGymnastQueueSong,
  22 | } from '../src/utils/musicQueue';
  23 | import { buildZip, parseZip } from '../src/utils/zipStore';
  24 | 
  25 | function seedMusicState(): AppState {
  26 |   const base = emptyState();
  27 |   const now = '2026-12-04T10:00:00.000Z';
  28 |   const track1: CoachMusicTrack = {
  29 |     id: 'tr-1',
  30 |     title: 'Floor Routine A',
  31 |     mimeType: 'audio/mpeg',
  32 |     durationSeconds: 90,
  33 |     sizeBytes: 120000,
  34 |     createdAt: now,
  35 |   };
  36 |   const track2: CoachMusicTrack = {
  37 |     id: 'tr-2',
  38 |     title: 'Floor Routine B',
  39 |     mimeType: 'audio/mpeg',
  40 |     durationSeconds: 85,
  41 |     sizeBytes: 110000,
  42 |     createdAt: now,
  43 |   };
  44 |   const track3: CoachMusicTrack = {
  45 |     id: 'tr-3',
  46 |     title: 'Warmup Beat',
  47 |     mimeType: 'audio/mpeg',
  48 |     durationSeconds: 180,
  49 |     sizeBytes: 240000,
  50 |     createdAt: now,
  51 |   };
  52 | 
  53 |   return {
  54 |     ...base,
  55 |     coachGroups: [
  56 |       {
  57 |         id: 'grp-1',
  58 |         name: 'Gold Squad',
  59 |         discipline: 'WAG',
  60 |         categoryIds: [],
  61 |         tone: 'FX',
  62 |         coachIds: [],
  63 |         trainingDays: ['mon'],
  64 |         startTime: '16:00',
  65 |         endTime: '19:00',
  66 |         subgroups: [],
  67 |         updatedAt: now,
  68 |       },
  69 |     ],
  70 |     coachAthletes: [
  71 |       {
  72 |         id: 'ath-1',
  73 |         name: 'Alice',
  74 |         discipline: 'WAG',
  75 |         groupIds: ['grp-1'],
  76 |         subgroupByGroup: {},
  77 |         skillsToLearn: [],
  78 |         notes: '',
  79 |         updatedAt: now,
  80 |       },
  81 |       {
  82 |         id: 'ath-2',
  83 |         name: 'Bianca',
  84 |         discipline: 'WAG',
  85 |         groupIds: ['grp-1'],
  86 |         subgroupByGroup: {},
  87 |         skillsToLearn: [],
  88 |         notes: '',
  89 |         updatedAt: now,
  90 |       },
  91 |     ],
  92 |     prepPlans: [
  93 |       {
  94 |         id: 'plan-1',
  95 |         categoryId: 'warmup',
  96 |         name: 'Dynamic Warmup',
  97 |         mode: 'EXERCISE_LIST',
  98 |         items: [],
  99 |         isArchived: false,
 100 |         updatedAt: now,
 101 |       },
 102 |     ],
 103 |     coachMusicTracks: [track1, track2, track3],
 104 |     coachMusicAssignments: [
 105 |       {
 106 |         id: 'asg-1',
 107 |         trackId: 'tr-1',
 108 |         targetType: 'GYMNAST',
 109 |         targetId: 'ath-1',
 110 |         trimStartSec: 0,
 111 |         trimEndSec: 90,
 112 |         leadInSilenceSec: 2,
 113 |         isPrimary: true,
 114 |         archived: false,
 115 |         order: 0,
 116 |         addedAt: now,
 117 |       },
 118 |       {
 119 |         id: 'asg-2',
 120 |         trackId: 'tr-2',
 121 |         targetType: 'GYMNAST',
 122 |         targetId: 'ath-1',
 123 |         trimStartSec: 0,
 124 |         trimEndSec: 85,
 125 |         leadInSilenceSec: 0,
 126 |         isPrimary: false,
 127 |         archived: false,
 128 |         order: 1,
 129 |         addedAt: now,
 130 |       },
 131 |       {
 132 |         id: 'asg-3',
 133 |         trackId: 'tr-2',
 134 |         targetType: 'GYMNAST',
 135 |         targetId: 'ath-2',
 136 |         trimStartSec: 0,
 137 |         trimEndSec: 85,
 138 |         leadInSilenceSec: 0,
 139 |         isPrimary: true,
 140 |         archived: false,
 141 |         order: 0,
 142 |         addedAt: now,
 143 |       },
 144 |       {
 145 |         id: 'asg-4',
 146 |         trackId: 'tr-3',
 147 |         targetType: 'PREP_PLAN',
 148 |         targetId: 'plan-1',
 149 |         trimStartSec: 0,
 150 |         trimEndSec: 180,
 151 |         leadInSilenceSec: 0,
 152 |         archived: false,
 153 |         order: 0,
 154 |         addedAt: now,
 155 |       },
 156 |       {
 157 |         id: 'asg-5',
 158 |         trackId: 'tr-1',
 159 |         targetType: 'PREP_PLAN',
 160 |         targetId: 'plan-1',
 161 |         trimStartSec: 0,
 162 |         trimEndSec: 90,
 163 |         leadInSilenceSec: 0,
 164 |         archived: false,
 165 |         order: 1,
 166 |         addedAt: now,
 167 |       },
 168 |     ],
 169 |     settings: {
 170 |       ...base.settings,
 171 |       coachGymnastMusicOrder: {
 172 |         'grp-1': ['ath-2', 'ath-1'],
 173 |       },
 174 |     },
 175 |   };
 176 | }
 177 | 
 178 | describe('Coach Music System', () => {
 179 |   it('supports zero-duplication copy/link and fork-on-edit trim/silence independence', () => {
 180 |     const initial = seedMusicState();
 181 |     const copied = copyMusicAssignment(
 182 |       initial,
 183 |       'asg-1',
 184 |       'PREP_PLAN',
 185 |       'plan-1',
 186 |       'asg-copy',
 187 |       '2026-12-04T11:00:00.000Z',
 188 |     );
 189 | 
 190 |     // Track count stays 3 (zero binary duplication), new assignment inherits trim/silence
 191 |     expect(copied.coachMusicTracks).toHaveLength(3);
 192 |     const linked = copied.coachMusicAssignments.find((a) => a.id === 'asg-copy')!;
 193 |     expect(linked.trackId).toBe('tr-1');
 194 |     expect(linked.leadInSilenceSec).toBe(2);
 195 | 
 196 |     // Fork-on-edit: modifying trim/silence on asg-copy leaves asg-1 untouched
 197 |     const edited = forkUpdateAssignmentTrim(copied, 'asg-copy', {
 198 |       trimStartSec: 5,
 199 |       trimEndSec: 70,
 200 |       leadInSilenceSec: 4,
 201 |     });
 202 |     const orig = edited.coachMusicAssignments.find((a) => a.id === 'asg-1')!;
 203 |     const forked = edited.coachMusicAssignments.find((a) => a.id === 'asg-copy')!;
 204 |     expect(orig.trimStartSec).toBe(0);
 205 |     expect(orig.trimEndSec).toBe(90);
 206 |     expect(orig.leadInSilenceSec).toBe(2);
 207 |     expect(forked.trimStartSec).toBe(5);
 208 |     expect(forked.trimEndSec).toBe(70);
 209 |     expect(forked.leadInSilenceSec).toBe(4);
 210 |   });
 211 | 
 212 |   it('archives per-assignment only and garbage-collects tracks only on permanent delete of last reference', () => {
 213 |     const initial = seedMusicState();
 214 |     // Archiving asg-1 (tr-1 on Alice) does not archive asg-5 (tr-1 on plan-1)
 215 |     const archived = setMusicAssignmentArchived(initial, 'asg-1', true);
 216 |     expect(archived.coachMusicAssignments.find((a) => a.id === 'asg-1')?.archived).toBe(true);
 217 |     expect(archived.coachMusicAssignments.find((a) => a.id === 'asg-5')?.archived).toBe(false);
 218 |     expect(archived.coachMusicTracks.some((t) => t.id === 'tr-1')).toBe(true);
 219 | 
 220 |     // Deleting asg-1 keeps tr-1 because asg-5 still references it
 221 |     const afterFirstDel = deleteMusicAssignment(archived, 'asg-1');
 222 |     expect(afterFirstDel.orphanedTracks).toHaveLength(0);
 223 |     expect(afterFirstDel.state.coachMusicTracks.some((t) => t.id === 'tr-1')).toBe(true);
 224 | 
 225 |     // Deleting asg-5 (the last reference to tr-1) removes tr-1 and reports it for binary GC
 226 |     const afterSecondDel = deleteMusicAssignment(afterFirstDel.state, 'asg-5');
 227 |     expect(afterSecondDel.orphanedTracks.map((t) => t.id)).toEqual(['tr-1']);
 228 |     expect(afterSecondDel.state.coachMusicTracks.some((t) => t.id === 'tr-1')).toBe(false);
 229 |   });
 230 | 
 231 |   it('queues Gymnast group in last-used order, cues next paused, and swaps gymnast songs', () => {
 232 |     const state = seedMusicState();
 233 |     const q = buildGymnastGroupQueue(state, 'grp-1')!;
 234 |     expect(q.items.map((i) => i.athleteId)).toEqual(['ath-2', 'ath-1']);
 235 |     expect(q.currentIndex).toBe(0);
 236 | 
 237 |     // On track end, Gymnast group cues next gymnast PAUSED (no auto-start)
 238 |     const afterEnd = advanceQueueOnTrackEnd(q);
 239 |     expect(afterEnd.currentIndex).toBe(1);
 240 |     expect(afterEnd.cuedPaused).toBe(true);
 241 |     expect(afterEnd.shouldAutoPlay).toBe(false);
 242 | 
 243 |     // Alice has 2 songs (asg-1 primary, asg-2 alternate); swapping switches to asg-2
 244 |     expect(afterEnd.items[1].assignmentId).toBe('asg-1');
 245 |     const swapped = swapGymnastQueueSong(state, afterEnd, 1);
 246 |     expect(swapped.items[1].assignmentId).toBe('asg-2');
 247 |   });
 248 | 
 249 |   it('auto-advances Prep Plan sequences continuously on track end', () => {
 250 |     const state = seedMusicState();
 251 |     const q = buildPrepPlanQueue(state, 'plan-1')!;
 252 |     expect(q.items).toHaveLength(2);
 253 |     const next = advanceQueueOnTrackEnd(q);
 254 |     expect(next.currentIndex).toBe(1);
 255 |     expect(next.shouldAutoPlay).toBe(true);
 256 |     expect(next.cuedPaused).toBe(false);
 257 |   });
 258 | 
 259 |   it('applies sticky group memory on multi-track import and formats batch folder name', () => {
 260 |     const drafts = createDraftImportItems([
 261 |       { tempId: '1', filename: 'a.mp3', mimeType: 'audio/mpeg', sizeBytes: 100, durationSeconds: 60 },
 262 |       { tempId: '2', filename: 'b.mp3', mimeType: 'audio/mpeg', sizeBytes: 100, durationSeconds: 60 },
 263 |       { tempId: '3', filename: 'c.mp3', mimeType: 'audio/mpeg', sizeBytes: 100, durationSeconds: 60 },
 264 |     ]);
 265 |     expect(drafts.every((d) => d.assignMode === 'folder')).toBe(true);
 266 | 
 267 |     // Selecting grp-1 on track 0 propagates to tracks 1 & 2
 268 |     const step1 = applyStickyGroupSelection(drafts, 0, 'grp-1');
 269 |     expect(step1.map((d) => d.groupId)).toEqual(['grp-1', 'grp-1', 'grp-1']);
 270 | 
 271 |     // Explicitly changing track 1 to grp-2 propagates to track 2, leaving track 0 at grp-1
 272 |     const step2 = applyStickyGroupSelection(step1, 1, 'grp-2');
 273 |     expect(step2.map((d) => d.groupId)).toEqual(['grp-1', 'grp-2', 'grp-2']);
 274 | 
 275 |     const folderLabel = defaultBatchFolderName('whatsapp', new Date('2026-12-04T12:00:00Z'), 'en');
 276 |     expect(folderLabel).toContain('WhatsApp');
 277 |   });
 278 | 
 279 |   it('round-trips ZIP store and plans Music Bundle import with deduplication & fallback folder', async () => {
 280 |     const state = seedMusicState();
 281 |     const manifest = buildMusicBundleManifest(state);
 282 |     const bytes = buildZip([
 283 |       { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest)) },
 284 |       { name: 'audio/tr-1.mp3', data: new Uint8Array([1, 2, 3, 4]) },
 285 |     ]);
 286 |     const parsed = await parseZip(bytes.buffer as ArrayBuffer);
 287 |     expect(parsed.map((e) => e.name)).toEqual(['manifest.json', 'audio/tr-1.mp3']);
 288 | 
 289 |     // Target device has Alice by name (different id), no Bianca, no plan-1
 290 |     const targetDevice = emptyState();
 291 |     targetDevice.coachAthletes = [
 292 |       {
 293 |         id: 'ath-local-alice',
 294 |         name: 'Alice',
 295 |         discipline: 'WAG',
 296 |         groupIds: [],
 297 |         subgroupByGroup: {},
 298 |         skillsToLearn: [],
 299 |         notes: '',
 300 |         updatedAt: '2026-12-04T00:00:00Z',
 301 |       },
 302 |     ];
 303 |     const plan = planMusicBundleImport(targetDevice, manifest, 'Imported Bundle');
 304 |     expect(plan.summary.addedTracks).toBe(3);
 305 |     expect(plan.summary.addedAssignments).toBe(5);
 306 |     // Alice's 2 assignments matched by exact name; Bianca (1) + Prep Plan (2) = 3 unmatched routed to fallback folder
 307 |     expect(plan.summary.unmatchedCount).toBe(3);
 308 |     expect(plan.summary.fallbackFolderId).toBeTruthy();
 309 |     const aliceAssignments = plan.assignments.filter(
 310 |       (a: CoachMusicAssignment) => a.targetType === 'GYMNAST' && a.targetId === 'ath-local-alice',
 311 |     );
 312 |     expect(aliceAssignments).toHaveLength(2);
 313 |   });
 314 | 
 315 |   it('toggles external audio mute state cleanly for timer mutual exclusion', () => {
 316 |     setExternalAudioMuted(false);
 317 |     expect(isExternalAudioMuted()).toBe(false);
 318 |     setExternalAudioMuted(true);
 319 |     expect(isExternalAudioMuted()).toBe(true);
 320 |     setExternalAudioMuted(false);
 321 |     expect(isExternalAudioMuted()).toBe(false);
 322 |   });
 323 | });
 324 | 

=== tests/coachOverhaul.test.ts ===
   1 | import { describe, expect, it } from 'vitest';
   2 | import { emptyState } from '../src/context/appStorage';
   3 | import { getVisibleCoachTabs, getVisibleGymnastTabs } from '../src/data/apparatus';
   4 | import { getCoachTourPreview } from '../src/data/coachTourPreview';
   5 | import { migrate, SCHEMA_VERSION } from '../src/storage/migrations';
   6 | import type { CoachGroup, CoachPlannedBlock, Settings } from '../src/types';
   7 | import { getBlockSubgroupLanes, reorderCoachSessionBlocks } from '../src/utils/coachSchedule';
   8 | 
   9 | describe('Pages visibility, ordering, and migration', () => {
  10 |   it('keeps Training visible and movable in Gymnast Mode', () => {
  11 |     const base = emptyState().settings;
  12 |     const settings: Settings = {
  13 |       ...base,
  14 |       pageOrder: ['stats', 'training', 'plan', 'routines', 'prep', 'competition'],
  15 |       hiddenPages: ['training', 'prep', 'competition'],
  16 |     };
  17 |     const visible = getVisibleGymnastTabs(settings);
  18 |     expect(visible).toEqual(['stats', 'training', 'plan', 'routines']);
  19 |   });
  20 | 
  21 |   it('guarantees at least 1 visible tab in Coach Mode', () => {
  22 |     const base = emptyState().settings;
  23 |     const settings: Settings = {
  24 |       ...base,
  25 |       pageOrder: ['schedule', 'training', 'plan', 'prep', 'groups', 'music', 'stats'],
  26 |       hiddenPages: ['training', 'schedule', 'plan', 'prep', 'groups', 'music', 'stats'],
  27 |     };
  28 |     const visible = getVisibleCoachTabs(settings);
  29 |     expect(visible).toEqual(['schedule']);
  30 |   });
  31 | 
  32 |   it('migrates legacy coachMusicPageEnabled === false into hiddenPages at SCHEMA_VERSION', () => {
  33 |     const base = emptyState();
  34 |     const legacy = {
  35 |       ...base,
  36 |       schemaVersion: 10,
  37 |       settings: {
  38 |         ...base.settings,
  39 |         coachMusicPageEnabled: false,
  40 |       },
  41 |     };
  42 |     const migrated = migrate(legacy, 10);
  43 |     expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
  44 |     expect(migrated.settings.hiddenPages).toContain('music');
  45 |     expect(getVisibleCoachTabs(migrated.settings)).not.toContain('music');
  46 |   });
  47 | });
  48 | 
  49 | describe('Coach schedule reordering and ad-hoc parallel lanes', () => {
  50 |   it('recalculates sequential startTime/endTime while preserving block durations', () => {
  51 |     const blocks: CoachPlannedBlock[] = [
  52 |       { id: 'b1', kind: 'APPARATUS', startTime: '16:00', endTime: '16:20', minutes: 20, splitBySubgroup: false, activity: 'FX' },
  53 |       { id: 'b2', kind: 'APPARATUS', startTime: '16:20', endTime: '16:50', minutes: 30, splitBySubgroup: false, activity: 'PH' },
  54 |       { id: 'b3', kind: 'APPARATUS', startTime: '16:50', endTime: '17:05', minutes: 15, splitBySubgroup: false, activity: 'SR' },
  55 |     ];
  56 |     const reordered = reorderCoachSessionBlocks(blocks, 2, 0);
  57 |     expect(reordered.map((b) => b.id)).toEqual(['b3', 'b1', 'b2']);
  58 |     expect(reordered.map((b) => [b.startTime, b.endTime, b.minutes])).toEqual([
  59 |       ['16:00', '16:15', 15],
  60 |       ['16:15', '16:35', 20],
  61 |       ['16:35', '17:05', 30],
  62 |     ]);
  63 |   });
  64 | 
  65 |   it('resolves ad-hoc parallel lanes when group.subgroups is empty', () => {
  66 |     const group: CoachGroup = {
  67 |       id: 'g1',
  68 |       name: 'Senior',
  69 |       discipline: 'MAG',
  70 |       categoryIds: [],
  71 |       tone: 'FX',
  72 |       coachIds: [],
  73 |       trainingDays: ['mon'],
  74 |       startTime: '16:00',
  75 |       endTime: '18:00',
  76 |       subgroups: [],
  77 |       updatedAt: '2026-01-01T00:00:00Z',
  78 |     };
  79 |     const block: CoachPlannedBlock = {
  80 |       id: 'b1',
  81 |       kind: 'APPARATUS',
  82 |       startTime: '16:00',
  83 |       endTime: '16:30',
  84 |       minutes: 30,
  85 |       splitBySubgroup: true,
  86 |       activity: 'FX',
  87 |       bySubgroup: {
  88 |         '1': { kind: 'APPARATUS', activity: 'FX' },
  89 |         '2': { kind: 'APPARATUS', activity: 'VT' },
  90 |       },
  91 |     };
  92 |     const lanes = getBlockSubgroupLanes(block, group);
  93 |     expect(lanes).toHaveLength(2);
  94 |     expect(lanes.map((l) => l.short)).toEqual(['1', '2']);
  95 |     expect(lanes.map((l) => l.detail?.activity)).toEqual(['FX', 'VT']);
  96 |   });
  97 | });
  98 | 
  99 | describe('Coach tour preview isolation', () => {
 100 |   it('returns localized read-only preview data without mutating AppState', () => {
 101 |     const state = emptyState();
 102 |     const before = JSON.stringify(state);
 103 |     const previewEn = getCoachTourPreview('en');
 104 |     const previewIt = getCoachTourPreview('it');
 105 |     expect(previewEn.athletes.length).toBeGreaterThan(0);
 106 |     expect(previewIt.athletes.length).toBeGreaterThan(0);
 107 |     expect(previewEn.group.name).not.toBe(previewIt.group.name);
 108 |     expect(JSON.stringify(state)).toBe(before);
 109 |   });
 110 | });
 111 | 

=== tests/coachSchedule.test.ts ===
   1 | import { beforeEach, describe, expect, it } from 'vitest';
   2 | import { emptyState } from '../src/context/appStorage';
   3 | import { clearUiState, patchCoachFilters, readUiState } from '../src/storage/uiState';
   4 | import type { CoachGroup, CoachPlannedBlock, CoachPlannedSession } from '../src/types';
   5 | import {
   6 |   applyCoachPlanTemplate,
   7 |   blockMatchesCoachFilter,
   8 |   blockMatchesPlaceFilter,
   9 |   clearCoachDayOverride,
  10 |   copyCoachWeekFromPast,
  11 |   isBlockActiveNow,
  12 |   moveCoachBlockBetweenGroups,
  13 |   resolveEffectiveGroupDay,
  14 |   saveCoachDayOverride,
  15 |   saveCoachWeekAsTemplate,
  16 |   shiftCoachSessionTimes,
  17 |   upsertCoachBlockInDay,
  18 | } from '../src/utils/coachSchedule';
  19 | 
  20 | function makeGroup(): CoachGroup {
  21 |   return {
  22 |     id: 'grp_1',
  23 |     name: 'Senior MAG',
  24 |     discipline: 'MAG',
  25 |     categoryIds: ['senior'],
  26 |     tone: 'FX',
  27 |     coachIds: ['coach_1'],
  28 |     trainingDays: ['mon', 'wed', 'fri'],
  29 |     startTime: '16:00',
  30 |     endTime: '18:30',
  31 |     subgroups: [
  32 |       { id: 'sg_a', name: 'Subgroup A', short: 'A', defaultCoachId: 'coach_1' },
  33 |       { id: 'sg_b', name: 'Subgroup B', short: 'B', defaultCoachId: 'coach_2' },
  34 |     ],
  35 |     updatedAt: '2026-12-01T10:00:00.000Z',
  36 |   };
  37 | }
  38 | 
  39 | describe('Coach recurring schedule & Schedule↔Plan single source of truth', () => {
  40 |   it('propagates recurring weekly plans automatically to future weeks until overridden', () => {
  41 |     const group = makeGroup();
  42 |     let state = { ...emptyState(), coachGroups: [group] };
  43 | 
  44 |     const block: CoachPlannedBlock = {
  45 |       id: 'blk_1',
  46 |       kind: 'APPARATUS',
  47 |       startTime: '16:00',
  48 |       endTime: '17:00',
  49 |       minutes: 60,
  50 |       splitBySubgroup: false,
  51 |       activity: 'FX',
  52 |     };
  53 | 
  54 |     // Edit on Monday 2026-12-07 with RECURRING scope
  55 |     state = upsertCoachBlockInDay(state, group, '2026-12-07', undefined, block, 'RECURRING');
  56 | 
  57 |     // Next Monday 2026-12-14 and 3 weeks ahead 2026-12-28 inherit automatically
  58 |     const dec14 = resolveEffectiveGroupDay(state, group, '2026-12-14');
  59 |     expect(dec14.source).toBe('RECURRING');
  60 |     expect(dec14.sessions[0].blocks).toHaveLength(1);
  61 |     expect(dec14.sessions[0].blocks[0].activity).toBe('FX');
  62 | 
  63 |     const dec28 = resolveEffectiveGroupDay(state, group, '2026-12-28');
  64 |     expect(dec28.source).toBe('RECURRING');
  65 |     expect(dec28.sessions[0].blocks[0].id).toBe('blk_1');
  66 | 
  67 |     // Day override on 2026-12-14 affects only 2026-12-14, not 2026-12-28
  68 |     const overrideBlock: CoachPlannedBlock = { ...block, id: 'blk_1', activity: 'HB' };
  69 |     state = upsertCoachBlockInDay(state, group, '2026-12-14', dec14.sessions[0].id, overrideBlock, 'DAY');
  70 |     expect(resolveEffectiveGroupDay(state, group, '2026-12-14').source).toBe('OVERRIDE');
  71 |     expect(resolveEffectiveGroupDay(state, group, '2026-12-14').sessions[0].blocks[0].activity).toBe('HB');
  72 |     expect(resolveEffectiveGroupDay(state, group, '2026-12-28').sessions[0].blocks[0].activity).toBe('FX');
  73 | 
  74 |     // Clearing override falls back to recurring
  75 |     state = clearCoachDayOverride(state, group.id, '2026-12-14');
  76 |     expect(resolveEffectiveGroupDay(state, group, '2026-12-14').source).toBe('RECURRING');
  77 |     expect(resolveEffectiveGroupDay(state, group, '2026-12-14').sessions[0].blocks[0].activity).toBe('FX');
  78 |   });
  79 | 
  80 |   it('supports split-by-subgroup blocks, templates, and copying from past weeks', () => {
  81 |     const group = makeGroup();
  82 |     let state = { ...emptyState(), coachGroups: [group] };
  83 | 
  84 |     const splitBlock: CoachPlannedBlock = {
  85 |       id: 'blk_split',
  86 |       kind: 'APPARATUS',
  87 |       startTime: '17:00',
  88 |       endTime: '18:00',
  89 |       minutes: 60,
  90 |       splitBySubgroup: true,
  91 |       activity: 'FX',
  92 |       bySubgroup: {
  93 |         sg_a: { kind: 'APPARATUS', activity: 'SR', notes: 'Rings strength' },
  94 |         sg_b: { kind: 'APPARATUS', activity: 'PH', notes: 'Circles' },
  95 |       },
  96 |     };
  97 |     state = upsertCoachBlockInDay(state, group, '2026-12-07', undefined, splitBlock, 'DAY');
  98 | 
  99 |     const tpl = saveCoachWeekAsTemplate(state, group, '2026-12-07', 'Comp Period');
 100 |     expect(tpl.days).toHaveLength(7);
 101 | 
 102 |     state = applyCoachPlanTemplate(state, group, tpl, '2026-12-21', 'OVERRIDE');
 103 |     const dec21 = resolveEffectiveGroupDay(state, group, '2026-12-21');
 104 |     expect(dec21.sessions[0].blocks[0].splitBySubgroup).toBe(true);
 105 |     expect(dec21.sessions[0].blocks[0].bySubgroup?.sg_a.activity).toBe('SR');
 106 | 
 107 |     state = copyCoachWeekFromPast(state, group, '2026-12-07', '2027-01-04');
 108 |     const jan4 = resolveEffectiveGroupDay(state, group, '2027-01-04');
 109 |     expect(jan4.sessions[0].blocks[0].bySubgroup?.sg_b.activity).toBe('PH');
 110 |   });
 111 | });
 112 | 
 113 | function makeGroupWithSubgroups(
 114 |   id: string,
 115 |   subgroupCount: number,
 116 |   overrides: Partial<CoachGroup> = {},
 117 | ): CoachGroup {
 118 |   const subgroups = Array.from({ length: subgroupCount }, (_, i) => ({
 119 |     id: `${id}_sg_${i}`,
 120 |     name: `Subgroup ${i + 1}`,
 121 |     short: `S${i + 1}`,
 122 |     defaultCoachId: `coach_${id}_${i}`,
 123 |   }));
 124 |   return {
 125 |     id,
 126 |     name: `Group ${id}`,
 127 |     discipline: 'MAG',
 128 |     categoryIds: ['senior'],
 129 |     tone: 'FX',
 130 |     coachIds: [`coach_${id}_main`],
 131 |     defaultPlaceId: `place_${id}`,
 132 |     trainingDays: ['mon', 'wed', 'fri'],
 133 |     startTime: '16:00',
 134 |     endTime: '18:00',
 135 |     subgroups,
 136 |     updatedAt: '2026-12-01T10:00:00.000Z',
 137 |     ...overrides,
 138 |   };
 139 | }
 140 | 
 141 | function makeBlock(id: string, startTime: string, endTime: string, minutes: number, activity = 'FX'): CoachPlannedBlock {
 142 |   return {
 143 |     id,
 144 |     kind: 'APPARATUS',
 145 |     startTime,
 146 |     endTime,
 147 |     minutes,
 148 |     splitBySubgroup: false,
 149 |     activity,
 150 |   };
 151 | }
 152 | 
 153 | describe('shiftCoachSessionTimes', () => {
 154 |   it('shifts session and block times by +15, -30, +60 while preserving gaps', () => {
 155 |     const group = makeGroup();
 156 |     const date = '2026-12-07';
 157 |     let state = { ...emptyState(), coachGroups: [group] };
 158 |     const session: CoachPlannedSession = {
 159 |       id: 'sess_1',
 160 |       groupId: group.id,
 161 |       startTime: '16:00',
 162 |       endTime: '18:00',
 163 |       name: 'Afternoon',
 164 |       isRest: false,
 165 |       blocks: [
 166 |         makeBlock('b1', '16:00', '16:45', 45, 'FX'),
 167 |         // 15-minute gap between b1 and b2
 168 |         makeBlock('b2', '17:00', '18:00', 60, 'PH'),
 169 |       ],
 170 |     };
 171 |     state = saveCoachDayOverride(state, group.id, date, false, [session]);
 172 | 
 173 |     // +15 minutes
 174 |     state = shiftCoachSessionTimes(state, group, date, 'sess_1', 15, 'DAY');
 175 |     let res = resolveEffectiveGroupDay(state, group, date).sessions[0];
 176 |     expect(res.startTime).toBe('16:15');
 177 |     expect(res.endTime).toBe('18:15');
 178 |     expect(res.blocks[0].startTime).toBe('16:15');
 179 |     expect(res.blocks[0].endTime).toBe('17:00');
 180 |     expect(res.blocks[1].startTime).toBe('17:15');
 181 |     expect(res.blocks[1].endTime).toBe('18:15');
 182 | 
 183 |     // -30 minutes
 184 |     state = shiftCoachSessionTimes(state, group, date, 'sess_1', -30, 'DAY');
 185 |     res = resolveEffectiveGroupDay(state, group, date).sessions[0];
 186 |     expect(res.startTime).toBe('15:45');
 187 |     expect(res.endTime).toBe('17:45');
 188 |     expect(res.blocks[0].startTime).toBe('15:45');
 189 |     expect(res.blocks[1].startTime).toBe('16:45');
 190 | 
 191 |     // +60 minutes
 192 |     state = shiftCoachSessionTimes(state, group, date, 'sess_1', 60, 'DAY');
 193 |     res = resolveEffectiveGroupDay(state, group, date).sessions[0];
 194 |     expect(res.startTime).toBe('16:45');
 195 |     expect(res.endTime).toBe('18:45');
 196 |   });
 197 | 
 198 |   it('clamps shift at 00:00 and 24:00 boundaries', () => {
 199 |     const group = makeGroup();
 200 |     const date = '2026-12-07';
 201 |     let state = { ...emptyState(), coachGroups: [group] };
 202 |     state = saveCoachDayOverride(state, group.id, date, false, [
 203 |       {
 204 |         id: 'sess_early',
 205 |         groupId: group.id,
 206 |         startTime: '00:20',
 207 |         endTime: '01:20',
 208 |         name: 'Early',
 209 |         isRest: false,
 210 |         blocks: [makeBlock('b_early', '00:20', '01:20', 60)],
 211 |       },
 212 |     ]);
 213 | 
 214 |     state = shiftCoachSessionTimes(state, group, date, 'sess_early', -45, 'DAY');
 215 |     const earlyRes = resolveEffectiveGroupDay(state, group, date).sessions[0];
 216 |     expect(earlyRes.startTime).toBe('00:00');
 217 |     expect(earlyRes.endTime).toBe('01:00');
 218 |     expect(earlyRes.blocks[0].startTime).toBe('00:00');
 219 |     expect(earlyRes.blocks[0].endTime).toBe('01:00');
 220 | 
 221 |     state = saveCoachDayOverride(state, group.id, date, false, [
 222 |       {
 223 |         id: 'sess_late',
 224 |         groupId: group.id,
 225 |         startTime: '22:30',
 226 |         endTime: '23:45',
 227 |         name: 'Late',
 228 |         isRest: false,
 229 |         blocks: [makeBlock('b_late', '22:30', '23:45', 75)],
 230 |       },
 231 |     ]);
 232 | 
 233 |     state = shiftCoachSessionTimes(state, group, date, 'sess_late', 30, 'DAY');
 234 |     const lateRes = resolveEffectiveGroupDay(state, group, date).sessions[0];
 235 |     expect(lateRes.startTime).toBe('22:45');
 236 |     expect(lateRes.endTime).toBe('24:00');
 237 |     expect(lateRes.blocks[0].endTime).toBe('24:00');
 238 |   });
 239 | 
 240 |   it('persists RECURRING shifts across future weeks while DAY stays local', () => {
 241 |     const group = makeGroup();
 242 |     const dec07 = '2026-12-07';
 243 |     const dec14 = '2026-12-14';
 244 |     let state = { ...emptyState(), coachGroups: [group] };
 245 | 
 246 |     state = upsertCoachBlockInDay(
 247 |       state,
 248 |       group,
 249 |       dec07,
 250 |       undefined,
 251 |       makeBlock('b1', '16:00', '17:00', 60),
 252 |       'RECURRING',
 253 |     );
 254 |     const sessionId = resolveEffectiveGroupDay(state, group, dec07).sessions[0].id;
 255 | 
 256 |     state = shiftCoachSessionTimes(state, group, dec07, sessionId, 30, 'RECURRING');
 257 |     expect(resolveEffectiveGroupDay(state, group, dec07).sessions[0].startTime).toBe('16:30');
 258 |     expect(resolveEffectiveGroupDay(state, group, dec14).source).toBe('RECURRING');
 259 |     expect(resolveEffectiveGroupDay(state, group, dec14).sessions[0].startTime).toBe('16:30');
 260 | 
 261 |     state = shiftCoachSessionTimes(state, group, dec07, sessionId, 15, 'DAY');
 262 |     expect(resolveEffectiveGroupDay(state, group, dec07).source).toBe('OVERRIDE');
 263 |     expect(resolveEffectiveGroupDay(state, group, dec07).sessions[0].startTime).toBe('16:45');
 264 |     expect(resolveEffectiveGroupDay(state, group, dec14).sessions[0].startTime).toBe('16:30');
 265 |   });
 266 | });
 267 | 
 268 | describe('moveCoachBlockBetweenGroups', () => {
 269 |   it('reorders blocks within the same group', () => {
 270 |     const group = makeGroupWithSubgroups('g1', 0);
 271 |     const date = '2026-12-07';
 272 |     let state = { ...emptyState(), coachGroups: [group] };
 273 |     state = saveCoachDayOverride(state, group.id, date, false, [
 274 |       {
 275 |         id: 's1',
 276 |         groupId: group.id,
 277 |         startTime: '16:00',
 278 |         endTime: '17:30',
 279 |         name: group.name,
 280 |         isRest: false,
 281 |         blocks: [
 282 |           makeBlock('b1', '16:00', '16:30', 30, 'FX'),
 283 |           makeBlock('b2', '16:30', '17:30', 60, 'HB'),
 284 |         ],
 285 |       },
 286 |     ]);
 287 | 
 288 |     state = moveCoachBlockBetweenGroups(state, {
 289 |       date,
 290 |       fromGroup: group,
 291 |       fromSessionId: 's1',
 292 |       blockId: 'b2',
 293 |       toGroup: group,
 294 |       toSessionId: 's1',
 295 |       toIndex: 0,
 296 |       scope: 'DAY',
 297 |     });
 298 | 
 299 |     const blocks = resolveEffectiveGroupDay(state, group, date).sessions[0].blocks;
 300 |     expect(blocks.map((b) => b.id)).toEqual(['b2', 'b1']);
 301 |     expect(blocks[0].startTime).toBe('16:00');
 302 |     expect(blocks[0].endTime).toBe('17:00');
 303 |     expect(blocks[1].startTime).toBe('17:00');
 304 |     expect(blocks[1].endTime).toBe('17:30');
 305 |   });
 306 | 
 307 |   it('moves a single block across groups and recalculates times', () => {
 308 |     const g1 = makeGroupWithSubgroups('g1', 0);
 309 |     const g2 = makeGroupWithSubgroups('g2', 0);
 310 |     const date = '2026-12-07';
 311 |     let state = { ...emptyState(), coachGroups: [g1, g2] };
 312 |     state = saveCoachDayOverride(state, g1.id, date, false, [
 313 |       {
 314 |         id: 's1',
 315 |         groupId: g1.id,
 316 |         startTime: '16:00',
 317 |         endTime: '17:30',
 318 |         name: g1.name,
 319 |         isRest: false,
 320 |         blocks: [
 321 |           makeBlock('b1', '16:00', '16:30', 30, 'FX'),
 322 |           makeBlock('b2', '16:30', '17:30', 60, 'VT'),
 323 |         ],
 324 |       },
 325 |     ]);
 326 |     state = saveCoachDayOverride(state, g2.id, date, false, [
 327 |       {
 328 |         id: 's2',
 329 |         groupId: g2.id,
 330 |         startTime: '17:00',
 331 |         endTime: '17:45',
 332 |         name: g2.name,
 333 |         isRest: false,
 334 |         blocks: [makeBlock('b3', '17:00', '17:45', 45, 'PB')],
 335 |       },
 336 |     ]);
 337 | 
 338 |     state = moveCoachBlockBetweenGroups(state, {
 339 |       date,
 340 |       fromGroup: g1,
 341 |       fromSessionId: 's1',
 342 |       blockId: 'b1',
 343 |       toGroup: g2,
 344 |       toSessionId: 's2',
 345 |       toIndex: 0,
 346 |       scope: 'DAY',
 347 |     });
 348 | 
 349 |     const fromBlocks = resolveEffectiveGroupDay(state, g1, date).sessions[0].blocks;
 350 |     expect(fromBlocks).toHaveLength(1);
 351 |     expect(fromBlocks[0].id).toBe('b2');
 352 |     expect(fromBlocks[0].startTime).toBe('16:00');
 353 |     expect(fromBlocks[0].endTime).toBe('17:00');
 354 | 
 355 |     const toBlocks = resolveEffectiveGroupDay(state, g2, date).sessions[0].blocks;
 356 |     expect(toBlocks).toHaveLength(2);
 357 |     expect(toBlocks[0].activity).toBe('FX');
 358 |     expect(toBlocks[0].id).not.toBe('b1');
 359 |     expect(toBlocks[0].startTime).toBe('17:00');
 360 |     expect(toBlocks[0].endTime).toBe('17:30');
 361 |     expect(toBlocks[1].id).toBe('b3');
 362 |     expect(toBlocks[1].startTime).toBe('17:30');
 363 |     expect(toBlocks[1].endTime).toBe('18:15');
 364 |   });
 365 | 
 366 |   it('adapts split blocks across groups (2→2, 3→2, 2→0) and moves into an empty/rest target group', () => {
 367 |     const g2a = makeGroupWithSubgroups('g2a', 2);
 368 |     const g2b = makeGroupWithSubgroups('g2b', 2);
 369 |     const g3 = makeGroupWithSubgroups('g3', 3);
 370 |     const g0 = makeGroupWithSubgroups('g0', 0, { trainingDays: [] });
 371 |     const date = '2026-12-07';
 372 | 
 373 |     const split2: CoachPlannedBlock = {
 374 |       id: 'split_2',
 375 |       kind: 'APPARATUS',
 376 |       startTime: '16:00',
 377 |       endTime: '17:00',
 378 |       minutes: 60,
 379 |       splitBySubgroup: true,
 380 |       activity: 'FX',
 381 |       bySubgroup: {
 382 |         g2a_sg_0: { kind: 'APPARATUS', activity: 'SR', title: 'Rings', coachIdOverride: 'c_sr' },
 383 |         g2a_sg_1: { kind: 'APPARATUS', activity: 'PH', notes: 'Circles' },
 384 |       },
 385 |     };
 386 |     const split3: CoachPlannedBlock = {
 387 |       id: 'split_3',
 388 |       kind: 'APPARATUS',
 389 |       startTime: '16:00',
 390 |       endTime: '16:45',
 391 |       minutes: 45,
 392 |       splitBySubgroup: true,
 393 |       activity: 'FX',
 394 |       bySubgroup: {
 395 |         g3_sg_0: { kind: 'APPARATUS', activity: 'FX' },
 396 |         g3_sg_1: { kind: 'APPARATUS', activity: 'VT' },
 397 |         g3_sg_2: { kind: 'APPARATUS', activity: 'HB' },
 398 |       },
 399 |     };
 400 | 
 401 |     let state = { ...emptyState(), coachGroups: [g2a, g2b, g3, g0] };
 402 |     state = saveCoachDayOverride(state, g2a.id, date, false, [
 403 |       { id: 'sa', groupId: g2a.id, startTime: '16:00', endTime: '17:00', name: g2a.name, isRest: false, blocks: [split2] },
 404 |     ]);
 405 |     state = saveCoachDayOverride(state, g3.id, date, false, [
 406 |       { id: 's3', groupId: g3.id, startTime: '16:00', endTime: '16:45', name: g3.name, isRest: false, blocks: [split3] },
 407 |     ]);
 408 | 
 409 |     // 2 → 2
 410 |     state = moveCoachBlockBetweenGroups(state, {
 411 |       date,
 412 |       fromGroup: g2a,
 413 |       fromSessionId: 'sa',
 414 |       blockId: 'split_2',
 415 |       toGroup: g2b,
 416 |       toIndex: 0,
 417 |     });
 418 |     const moved2to2 = resolveEffectiveGroupDay(state, g2b, date).sessions[0].blocks[0];
 419 |     expect(moved2to2.splitBySubgroup).toBe(true);
 420 |     expect(moved2to2.bySubgroup?.g2b_sg_0.activity).toBe('SR');
 421 |     expect(moved2to2.bySubgroup?.g2b_sg_1.activity).toBe('PH');
 422 | 
 423 |     // 3 → 2 keeps first 2 lanes
 424 |     state = moveCoachBlockBetweenGroups(state, {
 425 |       date,
 426 |       fromGroup: g3,
 427 |       fromSessionId: 's3',
 428 |       blockId: 'split_3',
 429 |       toGroup: g2b,
 430 |       toIndex: 1,
 431 |     });
 432 |     const moved3to2 = resolveEffectiveGroupDay(state, g2b, date).sessions[0].blocks[1];
 433 |     expect(moved3to2.splitBySubgroup).toBe(true);
 434 |     expect(Object.keys(moved3to2.bySubgroup ?? {})).toEqual(['g2b_sg_0', 'g2b_sg_1']);
 435 |     expect(moved3to2.bySubgroup?.g2b_sg_0.activity).toBe('FX');
 436 |     expect(moved3to2.bySubgroup?.g2b_sg_1.activity).toBe('VT');
 437 | 
 438 |     // 2 → 0 (empty/rest target group) collapses to single lane 0
 439 |     state = moveCoachBlockBetweenGroups(state, {
 440 |       date,
 441 |       fromGroup: g2b,
 442 |       fromSessionId: resolveEffectiveGroupDay(state, g2b, date).sessions[0].id,
 443 |       blockId: moved2to2.id,
 444 |       toGroup: g0,
 445 |       toIndex: 0,
 446 |     });
 447 |     const g0Day = resolveEffectiveGroupDay(state, g0, date);
 448 |     expect(g0Day.isRest).toBe(false);
 449 |     expect(g0Day.sessions).toHaveLength(1);
 450 |     const collapsed = g0Day.sessions[0].blocks[0];
 451 |     expect(collapsed.splitBySubgroup).toBe(false);
 452 |     expect(collapsed.bySubgroup).toBeUndefined();
 453 |     expect(collapsed.activity).toBe('SR');
 454 |     expect(collapsed.title).toBe('Rings');
 455 |     expect(collapsed.coachIdOverride).toBe('c_sr');
 456 |   });
 457 | });
 458 | 
 459 | describe('schedule filter helpers & live-now detection', () => {
 460 |   it('matches place filter using block -> session -> group fallback', () => {
 461 |     const group = makeGroupWithSubgroups('g1', 0, { defaultPlaceId: 'p_group' });
 462 |     const session: CoachPlannedSession = {
 463 |       id: 's1',
 464 |       groupId: group.id,
 465 |       placeId: 'p_session',
 466 |       startTime: '16:00',
 467 |       endTime: '18:00',
 468 |       name: 'Session',
 469 |       isRest: false,
 470 |       blocks: [],
 471 |     };
 472 |     const blockWithPlace: CoachPlannedBlock = { ...makeBlock('b1', '16:00', '17:00', 60), placeId: 'p_block' };
 473 |     const blockFallback = makeBlock('b2', '17:00', '18:00', 60);
 474 | 
 475 |     expect(blockMatchesPlaceFilter(blockWithPlace, session, group, [])).toBe(true);
 476 |     expect(blockMatchesPlaceFilter(blockWithPlace, session, group, ['p_block'])).toBe(true);
 477 |     expect(blockMatchesPlaceFilter(blockWithPlace, session, group, ['p_session'])).toBe(false);
 478 |     expect(blockMatchesPlaceFilter(blockFallback, session, group, ['p_session'])).toBe(true);
 479 |     expect(
 480 |       blockMatchesPlaceFilter(blockFallback, { ...session, placeId: undefined }, group, ['p_group']),
 481 |     ).toBe(true);
 482 |   });
 483 | 
 484 |   it('matches coach filter across shared blocks, split lanes, and group fallback', () => {
 485 |     const group = makeGroupWithSubgroups('g1', 2, { coachIds: ['c_group'] });
 486 |     const shared = makeBlock('b1', '16:00', '17:00', 60);
 487 |     const sharedOverride: CoachPlannedBlock = { ...shared, coachIdOverride: 'c_override' };
 488 |     const splitBlock: CoachPlannedBlock = {
 489 |       ...shared,
 490 |       splitBySubgroup: true,
 491 |       bySubgroup: {
 492 |         g1_sg_0: { kind: 'APPARATUS', activity: 'FX', coachIdOverride: 'c_lane_override' },
 493 |         g1_sg_1: { kind: 'APPARATUS', activity: 'PH' },
 494 |       },
 495 |     };
 496 |     const adHocNoCoach: CoachPlannedBlock = {
 497 |       ...shared,
 498 |       splitBySubgroup: true,
 499 |       bySubgroup: { '1': { kind: 'APPARATUS', activity: 'FX' } },
 500 |     };
 501 | 
 502 |     expect(blockMatchesCoachFilter(shared, group, [])).toBe(true);
 503 |     expect(blockMatchesCoachFilter(shared, group, ['c_group'])).toBe(true);
 504 |     expect(blockMatchesCoachFilter(sharedOverride, group, ['c_override'])).toBe(true);
 505 |     expect(blockMatchesCoachFilter(sharedOverride, group, ['c_group'])).toBe(false);
 506 |     expect(blockMatchesCoachFilter(splitBlock, group, ['c_lane_override'])).toBe(true);
 507 |     // Second lane has defaultCoachId 'coach_g1_1'
 508 |     expect(blockMatchesCoachFilter(splitBlock, group, ['coach_g1_1'])).toBe(true);
 509 |     expect(blockMatchesCoachFilter(splitBlock, group, ['c_group'])).toBe(false);
 510 |     // Group with no subgroups falls back to group.coachIds when ad-hoc lanes have no coaches
 511 |     expect(blockMatchesCoachFilter(adHocNoCoach, { ...group, subgroups: [] }, ['c_group'])).toBe(true);
 512 |   });
 513 | 
 514 |   it('detects live active blocks only on todayDate within [startTime, endTime)', () => {
 515 |     const block = makeBlock('b1', '16:00', '17:00', 60);
 516 |     expect(isBlockActiveNow(block, '2026-12-11', 16 * 60, '2026-12-11')).toBe(true);
 517 |     expect(isBlockActiveNow(block, '2026-12-11', 16 * 60 + 59, '2026-12-11')).toBe(true);
 518 |     expect(isBlockActiveNow(block, '2026-12-11', 17 * 60, '2026-12-11')).toBe(false);
 519 |     expect(isBlockActiveNow(block, '2026-12-11', 15 * 60 + 59, '2026-12-11')).toBe(false);
 520 |     expect(isBlockActiveNow(block, '2026-12-12', 16 * 60 + 30, '2026-12-11')).toBe(false);
 521 |   });
 522 | });
 523 | 
 524 | describe('PersistedCoachFilters schedule sanitization', () => {
 525 |   beforeEach(() => {
 526 |     clearUiState();
 527 |   });
 528 | 
 529 |   it('preserves explicit empty selectedGroupIds, placeIds, coachIds, viewMode, and layoutMode', () => {
 530 |     patchCoachFilters('schedule', {
 531 |       scope: 'ALL',
 532 |       selectedGroupIds: [],
 533 |       placeIds: ['p1', 'p2'],
 534 |       coachIds: ['c1'],
 535 |       viewMode: 'WEEK',
 536 |       layoutMode: 'TIMELINE',
 537 |     });
 538 | 
 539 |     const loaded = readUiState().coachFilters?.schedule;
 540 |     expect(loaded).toEqual({
 541 |       scope: 'ALL',
 542 |       selectedGroupIds: [],
 543 |       placeIds: ['p1', 'p2'],
 544 |       coachIds: ['c1'],
 545 |       viewMode: 'WEEK',
 546 |       layoutMode: 'TIMELINE',
 547 |     });
 548 |   });
 549 | });
 550 | 

=== tests/exportAgentContext.test.ts ===
   1 | import fs from 'node:fs';
   2 | import os from 'node:os';
   3 | import path from 'node:path';
   4 | import { execFileSync } from 'node:child_process';
   5 | import { afterEach, describe, expect, it } from 'vitest';
   6 | import {
   7 |   DEFAULT_ROOT,
   8 |   MAX_BYTES,
   9 |   MODULES,
  10 |   classifyFile,
  11 |   exportContext,
  12 |   extractExportedSymbols,
  13 |   resolveModules,
  14 | } from '../scripts/export-agent-context.mjs';
  15 | 
  16 | const tempDirs: string[] = [];
  17 | 
  18 | function makeTempDir(): string {
  19 |   const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kohei-export-test-'));
  20 |   tempDirs.push(dir);
  21 |   return dir;
  22 | }
  23 | 
  24 | afterEach(() => {
  25 |   while (tempDirs.length > 0) {
  26 |     const dir = tempDirs.pop();
  27 |     if (dir) {
  28 |       fs.rmSync(dir, { recursive: true, force: true });
  29 |     }
  30 |   }
  31 | });
  32 | 
  33 | describe('export-agent-context', () => {
  34 |   it('maps every tracked file under src/, docs/, and android/app/src/main/java/ to exactly one module', () => {
  35 |     const { modules, uncategorized, duplicates } = resolveModules(DEFAULT_ROOT);
  36 | 
  37 |     expect(uncategorized, 'Uncategorized tracked files').toEqual([]);
  38 |     expect(duplicates, 'Files matched by multiple modules').toEqual([]);
  39 |     expect(modules).toHaveLength(MODULES.length);
  40 | 
  41 |     for (const mod of modules) {
  42 |       expect(mod.files.length, `Module "${mod.id}" should resolve at least one file`).toBeGreaterThan(0);
  43 |       expect(new Set(mod.files).size, `Module "${mod.id}" should not have duplicate paths`).toBe(mod.files.length);
  44 |     }
  45 |   });
  46 | 
  47 |   it('classifies representative paths deterministically and normalizes separators', () => {
  48 |     expect(classifyFile('src\\components\\focus\\FocusWorkspace.tsx')).toBe('focus');
  49 |     expect(classifyFile('./src/components/coach/CoachMusicView.tsx')).toBe('music');
  50 |     expect(classifyFile('src/components/coach/CoachScheduleView.tsx')).toBe('coach');
  51 |     expect(classifyFile('scripts/prepare-android.mjs')).toBe('android');
  52 |     expect(classifyFile('scripts/export-agent-context.mjs')).toBe('scripts-tests');
  53 |     expect(classifyFile('docs/file-map/app-shell.md')).toBe('docs');
  54 |     expect(classifyFile('src/utils/brandNewHelper.ts')).toBe('common-ui');
  55 |     expect(classifyFile('src/utils/coachNewHelper.ts')).toBe('coach');
  56 |     expect(classifyFile('src/utils/musicNewHelper.ts')).toBe('music');
  57 |     expect(classifyFile('src/utils/focusNewHelper.ts')).toBe('focus');
  58 |     expect(classifyFile('some/untracked/random.txt')).toBeNull();
  59 |   });
  60 | 
  61 |   it('exports only requested modules into a temp dir and deletes stale .txt files', () => {
  62 |     const outDir = makeTempDir();
  63 |     fs.writeFileSync(path.join(outDir, 'stale-previous.txt'), 'old content', 'utf8');
  64 |     fs.writeFileSync(path.join(outDir, 'coach.txt'), 'old coach export', 'utf8');
  65 | 
  66 |     const result = exportContext({
  67 |       rootDir: DEFAULT_ROOT,
  68 |       outDir,
  69 |       only: ['focus', 'types-storage'],
  70 |     });
  71 | 
  72 |     expect(result.ok).toBe(true);
  73 |     expect(result.deletedTxt.sort()).toEqual(['coach.txt', 'stale-previous.txt']);
  74 | 
  75 |     const files = fs.readdirSync(outDir).sort();
  76 |     expect(files).not.toContain('stale-previous.txt');
  77 |     expect(files).not.toContain('coach.txt');
  78 |     expect(files).toContain('CATALOG.md');
  79 |     expect(files).toContain('README.md');
  80 | 
  81 |     const txtFiles = files.filter((f) => f.endsWith('.txt'));
  82 |     expect(txtFiles.length).toBeGreaterThanOrEqual(2);
  83 |     for (const f of txtFiles) {
  84 |       expect(f.startsWith('focus') || f.startsWith('types-storage')).toBe(true);
  85 |       const size = fs.statSync(path.join(outDir, f)).size;
  86 |       expect(size).toBeLessThanOrEqual(MAX_BYTES);
  87 |     }
  88 | 
  89 |     const readme = fs.readFileSync(path.join(outDir, 'README.md'), 'utf8');
  90 |     expect(readme).toContain('focus, types-storage');
  91 |     expect(readme).not.toContain('coach.txt');
  92 |   });
  93 | 
  94 |   it('generates CATALOG.md containing all module IDs in --catalog mode without deleting .txt files', () => {
  95 |     const outDir = makeTempDir();
  96 |     fs.writeFileSync(path.join(outDir, 'keep-me.txt'), 'existing', 'utf8');
  97 | 
  98 |     const result = exportContext({
  99 |       rootDir: DEFAULT_ROOT,
 100 |       outDir,
 101 |       catalogOnly: true,
 102 |     });
 103 | 
 104 |     expect(result.ok).toBe(true);
 105 |     expect(fs.existsSync(path.join(outDir, 'keep-me.txt'))).toBe(true);
 106 |     expect(fs.existsSync(path.join(outDir, 'CATALOG.md'))).toBe(true);
 107 | 
 108 |     const catalog = fs.readFileSync(path.join(outDir, 'CATALOG.md'), 'utf8');
 109 |     for (const mod of MODULES) {
 110 |       expect(catalog).toContain(`\`${mod.id}\``);
 111 |     }
 112 |   });
 113 | 
 114 |   it('fails cleanly on unknown module IDs (both API and CLI)', () => {
 115 |     const outDir = makeTempDir();
 116 |     fs.writeFileSync(path.join(outDir, 'do-not-delete.txt'), 'keep', 'utf8');
 117 | 
 118 |     expect(() =>
 119 |       exportContext({
 120 |         rootDir: DEFAULT_ROOT,
 121 |         outDir,
 122 |         only: ['focus', 'nonexistent-module'],
 123 |       }),
 124 |     ).toThrow(/Unknown module ID\(s\): nonexistent-module/);
 125 | 
 126 |     // Must not delete existing files when validation fails
 127 |     expect(fs.existsSync(path.join(outDir, 'do-not-delete.txt'))).toBe(true);
 128 | 
 129 |     let exitCode = 0;
 130 |     let stderr = '';
 131 |     try {
 132 |       execFileSync(
 133 |         process.execPath,
 134 |         [path.join(DEFAULT_ROOT, 'scripts', 'export-agent-context.mjs'), '--only=nope'],
 135 |         { cwd: DEFAULT_ROOT, encoding: 'utf8', stdio: 'pipe' },
 136 |       );
 137 |     } catch (err) {
 138 |       const e = err as { status?: number; stderr?: string };
 139 |       exitCode = e.status ?? 1;
 140 |       stderr = e.stderr ?? '';
 141 |     }
 142 |     expect(exitCode).not.toBe(0);
 143 |     expect(stderr).toContain('Unknown module ID(s): nope');
 144 |   });
 145 | 
 146 |   it('extracts exported type, interface, function, and const symbols and includes them in CATALOG.md', () => {
 147 |     const sample = [
 148 |       'export type MyType = string | number;',
 149 |       'export interface MyInterface { id: string; }',
 150 |       'export async function myAsyncFn(): Promise<void> {}',
 151 |       'export default function MyComponent() { return null; }',
 152 |       'export const MY_CONST = 42;',
 153 |       'const internalOnly = true;',
 154 |     ].join('\n');
 155 | 
 156 |     expect(extractExportedSymbols(sample, 'sample.ts')).toEqual([
 157 |       'type MyType',
 158 |       'interface MyInterface',
 159 |       'function myAsyncFn',
 160 |       'function MyComponent',
 161 |       'const MY_CONST',
 162 |     ]);
 163 |     expect(extractExportedSymbols(sample, 'styles.css')).toEqual([]);
 164 | 
 165 |     const outDir = makeTempDir();
 166 |     exportContext({ rootDir: DEFAULT_ROOT, outDir, catalogOnly: true });
 167 |     const catalog = fs.readFileSync(path.join(outDir, 'CATALOG.md'), 'utf8');
 168 |     expect(catalog).toContain('`src/context/FocusContext.tsx`');
 169 |     expect(catalog).toContain('`function FocusProvider`');
 170 |     expect(catalog).toContain('`interface AppState`');
 171 |   });
 172 | 
 173 |   it('exports a single bundle with === path === separators and optional line numbers for --files / --bundle', () => {
 174 |     const outDir = makeTempDir();
 175 |     fs.writeFileSync(path.join(outDir, 'stale.txt'), 'old', 'utf8');
 176 |     fs.writeFileSync(path.join(outDir, 'old-bundle.md'), 'old md', 'utf8');
 177 | 
 178 |     const result = exportContext({
 179 |       rootDir: DEFAULT_ROOT,
 180 |       outDir,
 181 |       files: ['src/storage/storeRegistry.ts', 'src/types/focus.ts'],
 182 |       bundleFile: 'my-context.md',
 183 |       lineNumbers: true,
 184 |     });
 185 | 
 186 |     expect(result.ok).toBe(true);
 187 |     expect(result.outputs).toHaveLength(1);
 188 |     expect(result.outputs[0].fileName).toBe('my-context.md');
 189 |     expect(result.outputs[0].files).toEqual([
 190 |       'src/storage/storeRegistry.ts',
 191 |       'src/types/focus.ts',
 192 |     ]);
 193 | 
 194 |     const dirEntries = fs.readdirSync(outDir).sort();
 195 |     expect(dirEntries).toEqual(['CATALOG.md', 'README.md', 'my-context.md']);
 196 | 
 197 |     const bundle = fs.readFileSync(path.join(outDir, 'my-context.md'), 'utf8');
 198 |     expect(bundle).toContain('=== src/types/focus.ts ===');
 199 |     expect(bundle).toContain('=== src/storage/storeRegistry.ts ===');
 200 |     expect(bundle).toContain('```ts\n  1 | ');
 201 |     expect(bundle).not.toContain('FocusContext.tsx');
 202 |   });
 203 | 
 204 |   it('defaults --files to a single bundle.txt without line numbers when --bundle and --line-numbers are omitted', () => {
 205 |     const outDir = makeTempDir();
 206 |     const result = exportContext({
 207 |       rootDir: DEFAULT_ROOT,
 208 |       outDir,
 209 |       files: ['storeRegistry.ts'],
 210 |     });
 211 | 
 212 |     expect(result.ok).toBe(true);
 213 |     expect(result.outputs).toHaveLength(1);
 214 |     expect(result.outputs[0].fileName).toBe('bundle.txt');
 215 | 
 216 |     const bundle = fs.readFileSync(path.join(outDir, 'bundle.txt'), 'utf8');
 217 |     expect(bundle).toContain('=== src/storage/storeRegistry.ts ===');
 218 |     expect(bundle).not.toContain('  1 | ');
 219 |   });
 220 | });
 221 | 

=== tests/focusTimerControls.test.tsx ===
   1 | import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
   2 | import { useState, type ReactNode } from 'react';
   3 | import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
   4 | import { CoachTimerCard } from '../src/components/coach/widgets/CoachTimerCard';
   5 | import { FocusChallengeWidget } from '../src/components/focus/FocusChallengeWidget';
   6 | import { FocusCounterWidget } from '../src/components/focus/FocusCounterWidget';
   7 | import { FocusTimerWidget } from '../src/components/focus/FocusTimerWidget';
   8 | import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
   9 | import { PrepSetRunner } from '../src/components/prep/PrepSetRunner';
  10 | import { AppProvider, useApp } from '../src/context/AppContext';
  11 | import { emptyState } from '../src/context/appStorage';
  12 | import { CoachMusicProvider } from '../src/context/CoachMusicContext';
  13 | import { CoachWidgetsProvider, useCoachWidgets } from '../src/context/CoachWidgetsContext';
  14 | import { FocusProvider, useFocus } from '../src/context/FocusContext';
  15 | import type { AppState } from '../src/types';
  16 | import type { PrepRunnerItem } from '../src/utils/prep';
  17 | 
  18 | function makeAthleteState(): AppState {
  19 |   const base = emptyState();
  20 |   return {
  21 |     ...base,
  22 |     profile: {
  23 |       id: 'p1',
  24 |       role: 'GYMNAST',
  25 |       name: 'Alex',
  26 |       discipline: 'MAG',
  27 |       category: 'SENIOR',
  28 |       language: 'en',
  29 |       onboardingCompleted: true,
  30 |     },
  31 |     settings: {
  32 |       ...base.settings,
  33 |       focusTimerPresets: [30, 60, 120, 180],
  34 |       focusTabataPresets: [
  35 |         { id: 'tp1', name: 'Core 40/20', workSeconds: 40, restSeconds: 20, rounds: 4, prepSeconds: 10 },
  36 |         { id: 'tp2', name: 'Sprint 20/10', workSeconds: 20, restSeconds: 10, rounds: 8, prepSeconds: 5 },
  37 |         { id: 'tp3', name: 'Hold 30/30', workSeconds: 30, restSeconds: 30, rounds: 5, prepSeconds: 10 },
  38 |       ],
  39 |     },
  40 |   };
  41 | }
  42 | 
  43 | function makeCoachState(): AppState {
  44 |   const base = emptyState();
  45 |   return {
  46 |     ...base,
  47 |     profile: {
  48 |       id: 'c1',
  49 |       role: 'COACH',
  50 |       name: 'Coach Sam',
  51 |       discipline: 'MAG',
  52 |       category: 'SENIOR',
  53 |       language: 'en',
  54 |       onboardingCompleted: true,
  55 |     },
  56 |     settings: {
  57 |       ...base.settings,
  58 |       focusTimerPresets: [30, 60, 120],
  59 |       focusTabataPresets: [
  60 |         { id: 'tp1', name: 'Core 40/20', workSeconds: 40, restSeconds: 20, rounds: 4, prepSeconds: 10 },
  61 |         { id: 'tp2', name: 'Sprint 20/10', workSeconds: 20, restSeconds: 10, rounds: 8, prepSeconds: 5 },
  62 |       ],
  63 |     },
  64 |   };
  65 | }
  66 | 
  67 | function AthleteProbe() {
  68 |   const { state } = useApp();
  69 |   const focus = useFocus();
  70 |   return (
  71 |     <div>
  72 |       <div data-testid="last-tabata">{JSON.stringify(state.settings.focusLastTabataConfig ?? null)}</div>
  73 |       <div data-testid="focus-tabata">{JSON.stringify(focus.session.timer.tabataConfig)}</div>
  74 |       <button type="button" onClick={() => focus.setTabataConfig({ workSeconds: 45, restSeconds: 15, rounds: 6, prepSeconds: 5, earlyStartSeconds: 3 })}>
  75 |         Edit Tabata
  76 |       </button>
  77 |       <button type="button" onClick={() => focus.enterFocusMode()}>
  78 |         Enter Focus
  79 |       </button>
  80 |       <FocusTimerWidget size="HALF" />
  81 |     </div>
  82 |   );
  83 | }
  84 | 
  85 | function CoachProbe() {
  86 |   const { state } = useApp();
  87 |   const widgets = useCoachWidgets();
  88 |   return (
  89 |     <div>
  90 |       <div data-testid="coach-last-tabata">{JSON.stringify(state.settings.focusLastTabataConfig ?? null)}</div>
  91 |       <div data-testid="timer1-tabata">{JSON.stringify(widgets.timer1.tabataConfig)}</div>
  92 |       <div data-testid="timer2-tabata">{JSON.stringify(widgets.timer2.tabataConfig)}</div>
  93 |       <button
  94 |         type="button"
  95 |         onClick={() => widgets.setTabataConfig('timer1', { workSeconds: 50, restSeconds: 10, rounds: 5, prepSeconds: 3, earlyStartSeconds: 1 })}
  96 |       >
  97 |         Edit Timer1 Tabata
  98 |       </button>
  99 |       <CoachTimerCard slot="timer1" />
 100 |       <CoachTimerCard slot="timer2" />
 101 |     </div>
 102 |   );
 103 | }
 104 | 
 105 | function AthleteWrapper({ children }: { children: ReactNode }) {
 106 |   return (
 107 |     <AppProvider initial={makeAthleteState()}>
 108 |       <FocusProvider>{children}</FocusProvider>
 109 |     </AppProvider>
 110 |   );
 111 | }
 112 | 
 113 | function CoachWrapper({ children }: { children: ReactNode }) {
 114 |   return (
 115 |     <AppProvider initial={makeCoachState()}>
 116 |       <FocusProvider>
 117 |         <CoachMusicProvider>
 118 |           <CoachWidgetsProvider>{children}</CoachWidgetsProvider>
 119 |         </CoachMusicProvider>
 120 |       </FocusProvider>
 121 |     </AppProvider>
 122 |   );
 123 | }
 124 | 
 125 | describe('FocusTimerWidget & CoachTimerCard controls', () => {
 126 |   beforeEach(() => {
 127 |     localStorage.clear();
 128 |     vi.spyOn(console, 'error').mockImplementation(() => undefined);
 129 |   });
 130 | 
 131 |   afterEach(() => {
 132 |     cleanup();
 133 |     vi.restoreAllMocks();
 134 |   });
 135 | 
 136 |   it('persists unsaved Tabata edits to settings.focusLastTabataConfig in Athlete mode', async () => {
 137 |     render(<AthleteProbe />, { wrapper: AthleteWrapper });
 138 | 
 139 |     await waitFor(() => expect(screen.getByTestId('focus-tabata')).toBeTruthy());
 140 | 
 141 |     act(() => {
 142 |       fireEvent.click(screen.getByText('Edit Tabata'));
 143 |     });
 144 | 
 145 |     const saved = JSON.parse(screen.getByTestId('last-tabata').textContent || 'null');
 146 |     expect(saved).toEqual({
 147 |       workSeconds: 45,
 148 |       restSeconds: 15,
 149 |       rounds: 6,
 150 |       prepSeconds: 5,
 151 |       earlyStartSeconds: 3,
 152 |     });
 153 | 
 154 |     act(() => {
 155 |       fireEvent.click(screen.getByText('Enter Focus'));
 156 |     });
 157 | 
 158 |     const reEntered = JSON.parse(screen.getByTestId('focus-tabata').textContent || 'null');
 159 |     expect(reEntered).toEqual(saved);
 160 |   });
 161 | 
 162 |   it('shares Tabata config between Coach timer1 and timer2 and hides Auto-Rest while enabling Tabata presets', async () => {
 163 |     render(<CoachProbe />, { wrapper: CoachWrapper });
 164 | 
 165 |     await waitFor(() => expect(screen.getByTestId('timer1-tabata')).toBeTruthy());
 166 | 
 167 |     // Expand timer1 & timer2 from STRIP to HALF so full controls are visible
 168 |     const halfBtns = screen.getAllByRole('button', { name: 'Half screen' });
 169 |     act(() => {
 170 |       fireEvent.click(halfBtns[0]);
 171 |       fireEvent.click(halfBtns[1]);
 172 |     });
 173 | 
 174 |     // Coach timer2 is in COUNTDOWN mode and should not show Auto-Rest switch
 175 |     expect(screen.queryByRole('switch')).toBeNull();
 176 | 
 177 |     // Editing timer1 Tabata updates both timer1, timer2, and settings.focusLastTabataConfig
 178 |     act(() => {
 179 |       fireEvent.click(screen.getByText('Edit Timer1 Tabata'));
 180 |     });
 181 | 
 182 |     const expected = {
 183 |       workSeconds: 50,
 184 |       restSeconds: 10,
 185 |       rounds: 5,
 186 |       prepSeconds: 3,
 187 |       earlyStartSeconds: 1,
 188 |     };
 189 |     expect(JSON.parse(screen.getByTestId('coach-last-tabata').textContent || 'null')).toEqual(expected);
 190 |     expect(JSON.parse(screen.getByTestId('timer1-tabata').textContent || 'null')).toEqual(expected);
 191 |     expect(JSON.parse(screen.getByTestId('timer2-tabata').textContent || 'null')).toEqual(expected);
 192 | 
 193 |     // Switch timer1 to TABATA mode and verify Tabata presets are rendered
 194 |     const tabataTabs = screen.getAllByRole('button', { name: 'Tabata' });
 195 |     act(() => {
 196 |       fireEvent.click(tabataTabs[0]);
 197 |     });
 198 | 
 199 |     expect(screen.getAllByText('Core 40/20').length).toBeGreaterThan(0);
 200 |     expect(screen.getAllByText('Sprint 20/10').length).toBeGreaterThan(0);
 201 |   });
 202 | 
 203 |   it('re-compresses expanded Countdown and Tabata preset strips on Start and Reset', async () => {
 204 |     render(<AthleteProbe />, { wrapper: AthleteWrapper });
 205 | 
 206 |     // Switch to Countdown ('Timer')
 207 |     act(() => {
 208 |       fireEvent.click(screen.getByRole('button', { name: 'Timer' }));
 209 |     });
 210 | 
 211 |     // Auto-rest toggle is present in Athlete mode
 212 |     expect(screen.getByRole('switch')).toBeTruthy();
 213 | 
 214 |     // Expand Countdown presets via "..." button
 215 |     const expandCdBtn = screen.getByRole('button', { name: 'More presets' });
 216 |     expect(expandCdBtn.getAttribute('aria-expanded')).toBe('false');
 217 |     act(() => {
 218 |       fireEvent.click(expandCdBtn);
 219 |     });
 220 |     expect(screen.getByRole('button', { name: 'Collapse presets' }).getAttribute('aria-expanded')).toBe('true');
 221 |     expect(screen.getByRole('button', { name: 'Custom' })).toBeTruthy();
 222 | 
 223 |     // Start countdown -> auto-compresses (and hides stopped controls while running), Reset -> stays compressed
 224 |     act(() => {
 225 |       fireEvent.click(screen.getByRole('button', { name: 'Start' }));
 226 |     });
 227 |     act(() => {
 228 |       fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
 229 |     });
 230 |     expect(screen.getByRole('button', { name: 'More presets' })).toBeTruthy();
 231 |     expect(screen.queryByRole('button', { name: 'Collapse presets' })).toBeNull();
 232 | 
 233 |     // Switch to Tabata (3 presets -> "..." shown when containerWidth === 0)
 234 |     act(() => {
 235 |       fireEvent.click(screen.getByRole('button', { name: 'Tabata' }));
 236 |     });
 237 | 
 238 |     // Summary text like "40s / 20s · 4×" is removed
 239 |     expect(screen.queryByText(/40s \/ 20s/)).toBeNull();
 240 | 
 241 |     const expandTabBtn = screen.getByRole('button', { name: 'More presets' });
 242 |     act(() => {
 243 |       fireEvent.click(expandTabBtn);
 244 |     });
 245 |     expect(screen.getByRole('button', { name: 'Collapse presets' })).toBeTruthy();
 246 | 
 247 |     // Start Tabata -> Reset -> stays compressed
 248 |     act(() => {
 249 |       fireEvent.click(screen.getByRole('button', { name: 'Start' }));
 250 |     });
 251 |     act(() => {
 252 |       fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
 253 |     });
 254 |     act(() => {
 255 |       fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
 256 |     });
 257 |     expect(screen.getByRole('button', { name: 'More presets' })).toBeTruthy();
 258 |     expect(screen.queryByRole('button', { name: 'Collapse presets' })).toBeNull();
 259 |   });
 260 | 
 261 |   it('distinguishes horizontal swipe from tap in FocusCounterWidget without incrementing on swipe', async () => {
 262 |     const dispatchPointer = (el: Element, type: string, pointerId: number, clientX: number, clientY: number) => {
 263 |       const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
 264 |       Object.defineProperty(ev, 'pointerId', { value: pointerId });
 265 |       el.dispatchEvent(ev);
 266 |     };
 267 | 
 268 |     const { container } = render(
 269 |       <div data-no-swipe>
 270 |         <FocusCounterWidget size="HALF" />
 271 |       </div>,
 272 |       { wrapper: AthleteWrapper },
 273 |     );
 274 | 
 275 |     const tapZone = screen.getByRole('button', { name: 'Add 1 (0)' });
 276 |     const viewport = tapZone.closest('.overflow-x-hidden') as HTMLElement;
 277 |     const rail = container.querySelector('.kh-swipe-tabs-rail') as HTMLElement;
 278 |     const indicator = container.querySelector('.kh-swipe-tabs-indicator') as HTMLElement;
 279 |     Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });
 280 | 
 281 |     // Horizontal swipe starting directly on the +1 button drags rail & indicator live and ignores bubbling child lostpointercapture
 282 |     act(() => {
 283 |       dispatchPointer(tapZone, 'pointerdown', 1, 240, 100);
 284 |       dispatchPointer(tapZone, 'pointermove', 1, 220, 101);
 285 |       const childLost = new Event('lostpointercapture', { bubbles: true });
 286 |       Object.defineProperty(childLost, 'pointerId', { value: 1 });
 287 |       tapZone.dispatchEvent(childLost);
 288 |     });
 289 | 
 290 |     expect(rail.getAttribute('data-dragging')).toBe('true');
 291 |     expect(rail.style.transform).not.toBe('translate3d(0%, 0, 0)');
 292 |     expect(rail.style.transform).not.toBe('translate3d(-100%, 0, 0)');
 293 |     expect(indicator.style.transform).not.toBe('translate3d(0%, 0, 0)');
 294 |     expect(indicator.style.transform).not.toBe('translate3d(100%, 0, 0)');
 295 | 
 296 |     // A short ~55px swipe (matching PageSwiper threshold on 360px width) commits the switch without incrementing
 297 |     act(() => {
 298 |       dispatchPointer(tapZone, 'pointermove', 1, 185, 102);
 299 |       dispatchPointer(tapZone, 'pointerup', 1, 185, 102);
 300 |       fireEvent.click(tapZone, { detail: 1 });
 301 |     });
 302 | 
 303 |     expect(rail.getAttribute('data-dragging')).toBeNull();
 304 |     expect(screen.getByRole('button', { name: 'Sum' }).getAttribute('aria-pressed')).toBe('true');
 305 |     expect(screen.getByRole('button', { name: 'Add 1 (0)', hidden: true })).toBeTruthy();
 306 | 
 307 |     // Tapping Total opens keypad; short swipe back to Tap (+1) does not open keypad
 308 |     const totalZone = screen.getByRole('button', { name: 'Add value (0)' });
 309 |     act(() => {
 310 |       dispatchPointer(totalZone, 'pointerdown', 2, 120, 100);
 311 |       dispatchPointer(totalZone, 'pointermove', 2, 176, 100);
 312 |       dispatchPointer(totalZone, 'pointerup', 2, 176, 100);
 313 |       fireEvent.click(totalZone, { detail: 1 });
 314 |     });
 315 | 
 316 |     expect(screen.getByRole('button', { name: 'Tap (+1)' }).getAttribute('aria-pressed')).toBe('true');
 317 |     expect(screen.queryByRole('dialog')).toBeNull();
 318 | 
 319 |     // Real tap on +1 still increments normally
 320 |     act(() => {
 321 |       dispatchPointer(tapZone, 'pointerdown', 3, 150, 100);
 322 |       dispatchPointer(tapZone, 'pointerup', 3, 150, 100);
 323 |       fireEvent.click(tapZone, { detail: 1 });
 324 |     });
 325 |     expect(screen.getByRole('button', { name: 'Add 1 (1)' })).toBeTruthy();
 326 |   });
 327 | 
 328 |   it('swipes FocusTimerWidget across Stopwatch to Countdown inside [data-no-swipe] without starting Stopwatch', async () => {
 329 |     const dispatchPointer = (el: Element, type: string, pointerId: number, clientX: number, clientY: number) => {
 330 |       const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
 331 |       Object.defineProperty(ev, 'pointerId', { value: pointerId });
 332 |       el.dispatchEvent(ev);
 333 |     };
 334 | 
 335 |     const { container } = render(
 336 |       <div data-no-swipe>
 337 |         <FocusTimerWidget size="HALF" />
 338 |       </div>,
 339 |       { wrapper: AthleteWrapper },
 340 |     );
 341 | 
 342 |     const stopwatchStage = container.querySelector('.kh-timer-stage-wrap') as HTMLElement;
 343 |     const viewport = stopwatchStage.closest('.overflow-x-hidden') as HTMLElement;
 344 |     Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });
 345 | 
 346 |     act(() => {
 347 |       dispatchPointer(stopwatchStage, 'pointerdown', 4, 240, 100);
 348 |       dispatchPointer(stopwatchStage, 'pointermove', 4, 185, 100);
 349 |       dispatchPointer(stopwatchStage, 'pointerup', 4, 185, 100);
 350 |       fireEvent.click(stopwatchStage, { detail: 1 });
 351 |     });
 352 | 
 353 |     expect(screen.getByRole('button', { name: 'Timer' }).getAttribute('aria-pressed')).toBe('true');
 354 |   });
 355 | 
 356 |   it('marks inactive SwipeTabs panes inert and aria-hidden in FocusCounterWidget and FocusTimerWidget', () => {
 357 |     const { container: counterContainer } = render(<FocusCounterWidget size="HALF" />, { wrapper: AthleteWrapper });
 358 |     const counterPanes = counterContainer.querySelectorAll('.kh-swipe-tabs-pane');
 359 |     expect(counterPanes.length).toBe(2);
 360 |     expect(counterPanes[0].hasAttribute('inert')).toBe(false);
 361 |     expect(counterPanes[0].getAttribute('aria-hidden')).toBe('false');
 362 |     expect(counterPanes[1].hasAttribute('inert')).toBe(true);
 363 |     expect(counterPanes[1].getAttribute('aria-hidden')).toBe('true');
 364 | 
 365 |     cleanup();
 366 | 
 367 |     const { container: timerContainer } = render(<FocusTimerWidget size="HALF" />, { wrapper: AthleteWrapper });
 368 |     const timerPanes = timerContainer.querySelectorAll('.kh-swipe-tabs-pane');
 369 |     expect(timerPanes.length).toBe(3);
 370 |     expect(timerPanes[0].hasAttribute('inert')).toBe(false);
 371 |     expect(timerPanes[1].hasAttribute('inert')).toBe(true);
 372 |     expect(timerPanes[2].hasAttribute('inert')).toBe(true);
 373 |   });
 374 | 
 375 |   it('opens TabataSetupModal from HALF size without expanding to FULL, updates Early-start bell, and saves config', () => {
 376 |     function HalfSizeProbe() {
 377 |       const { session } = useFocus();
 378 |       return (
 379 |         <div>
 380 |           <div data-testid="timer-size">{session.toolSize.timer}</div>
 381 |           <div data-testid="early-start">{String(session.timer.tabataConfig.earlyStartSeconds ?? 0)}</div>
 382 |           <FocusTimerWidget size={session.toolSize.timer} />
 383 |         </div>
 384 |       );
 385 |     }
 386 | 
 387 |     render(<HalfSizeProbe />, { wrapper: AthleteWrapper });
 388 |     expect(screen.getByTestId('timer-size').textContent).toBe('HALF');
 389 | 
 390 |     act(() => {
 391 |       fireEvent.click(screen.getByRole('button', { name: 'Tabata' }));
 392 |     });
 393 |     act(() => {
 394 |       fireEvent.click(screen.getByRole('button', { name: 'Tabata setup' }));
 395 |     });
 396 | 
 397 |     expect(screen.getByRole('dialog')).toBeTruthy();
 398 |     expect(screen.getByTestId('timer-size').textContent).toBe('HALF');
 399 | 
 400 |     act(() => {
 401 |       fireEvent.click(screen.getByRole('button', { name: '3s' }));
 402 |     });
 403 |     act(() => {
 404 |       fireEvent.click(screen.getByRole('button', { name: 'Done' }));
 405 |     });
 406 | 
 407 |     expect(screen.queryByRole('dialog')).toBeNull();
 408 |     expect(screen.getByTestId('early-start').textContent).toBe('3');
 409 |     expect(screen.getByTestId('timer-size').textContent).toBe('HALF');
 410 |   });
 411 | 
 412 |   it('hides Full view button in FocusWidgetHeader when coexistCompact is true', () => {
 413 |     const { rerender } = render(<FocusTimerWidget size="HALF" coexistCompact />, { wrapper: AthleteWrapper });
 414 |     expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull();
 415 | 
 416 |     rerender(<FocusChallengeWidget size="HALF" coexistCompact />);
 417 |     expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull();
 418 |   });
 419 | 
 420 |   it('opens NumericKeypadModal on Edit time in TIMED Challenge mode and labels Strip Play/Pause button', () => {
 421 |     function TimedChallengeProbe() {
 422 |       const focus = useFocus();
 423 |       return (
 424 |         <div>
 425 |           <button
 426 |             type="button"
 427 |             onClick={() => {
 428 |               focus.updateChallengeSetup((prev) => ({ ...prev, mode: 'TIMED' }));
 429 |             }}
 430 |           >
 431 |             Set Timed
 432 |           </button>
 433 |           <button type="button" onClick={() => focus.startChallenge()}>
 434 |             Launch Challenge Probe
 435 |           </button>
 436 |           <FocusChallengeWidget size="HALF" />
 437 |           <FocusChallengeWidget size="STRIP" />
 438 |         </div>
 439 |       );
 440 |     }
 441 | 
 442 |     render(<TimedChallengeProbe />, { wrapper: AthleteWrapper });
 443 |     act(() => {
 444 |       fireEvent.click(screen.getByText('Set Timed'));
 445 |     });
 446 |     act(() => {
 447 |       fireEvent.click(screen.getByText('Launch Challenge Probe'));
 448 |     });
 449 | 
 450 |     // Strip Play/Pause button has accessible name 'Start'
 451 |     const startButtons = screen.getAllByRole('button', { name: 'Start' });
 452 |     expect(startButtons.length).toBeGreaterThanOrEqual(2);
 453 | 
 454 |     // Tapping Edit time opens NumericKeypadModal
 455 |     act(() => {
 456 |       fireEvent.click(screen.getByRole('button', { name: 'Edit time' }));
 457 |     });
 458 |     expect(screen.getByRole('dialog')).toBeTruthy();
 459 |   });
 460 | 
 461 |   it('shows UndoRemovalNotice and restores removed Countdown preset, Tabata preset, and SUM Counter entry', () => {
 462 |     render(
 463 |       <div>
 464 |         <FocusTimerWidget size="HALF" />
 465 |         <FocusCounterWidget size="HALF" />
 466 |         <UndoRemovalNotice floating />
 467 |       </div>,
 468 |       { wrapper: AthleteWrapper },
 469 |     );
 470 | 
 471 |     // 1. Countdown preset removal + Undo
 472 |     act(() => {
 473 |       fireEvent.click(screen.getByRole('button', { name: 'Timer' }));
 474 |     });
 475 |     act(() => {
 476 |       fireEvent.click(screen.getByRole('button', { name: 'More presets' }));
 477 |     });
 478 |     act(() => {
 479 |       fireEvent.click(screen.getByRole('button', { name: 'Remove 30s' }));
 480 |     });
 481 |     expect(screen.queryByRole('button', { name: '30s' })).toBeNull();
 482 |     act(() => {
 483 |       fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
 484 |     });
 485 |     expect(screen.getByRole('button', { name: '30s' })).toBeTruthy();
 486 | 
 487 |     // 2. Tabata preset deletion + Undo
 488 |     act(() => {
 489 |       fireEvent.click(screen.getByRole('button', { name: 'Tabata' }));
 490 |     });
 491 |     act(() => {
 492 |       fireEvent.click(screen.getByRole('button', { name: 'More presets' }));
 493 |     });
 494 |     act(() => {
 495 |       fireEvent.click(screen.getByRole('button', { name: 'Delete Core 40/20' }));
 496 |     });
 497 |     expect(screen.queryByText('Core 40/20')).toBeNull();
 498 |     act(() => {
 499 |       fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
 500 |     });
 501 |     expect(screen.getByText('Core 40/20')).toBeTruthy();
 502 | 
 503 |     // 3. SUM Counter entry removal + Undo
 504 |     act(() => {
 505 |       fireEvent.click(screen.getByRole('button', { name: 'Sum' }));
 506 |     });
 507 |     act(() => {
 508 |       fireEvent.click(screen.getByRole('button', { name: 'Add value (0)' }));
 509 |     });
 510 |     const dialog = screen.getByRole('dialog');
 511 |     act(() => {
 512 |       fireEvent.click(dialog.querySelector('button[aria-label="1"]') ?? screen.getByRole('button', { name: '1' }));
 513 |       fireEvent.click(dialog.querySelector('button[aria-label="5"]') ?? screen.getByRole('button', { name: '5' }));
 514 |     });
 515 |     act(() => {
 516 |       fireEvent.click(screen.getByRole('button', { name: 'Done' }));
 517 |     });
 518 |     expect(screen.getByRole('button', { name: 'Remove #1' })).toBeTruthy();
 519 |     act(() => {
 520 |       fireEvent.click(screen.getByRole('button', { name: 'Remove #1' }));
 521 |     });
 522 |     expect(screen.queryByRole('button', { name: 'Remove #1' })).toBeNull();
 523 |     act(() => {
 524 |       fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
 525 |     });
 526 |     expect(screen.getByRole('button', { name: 'Remove #1' })).toBeTruthy();
 527 |   });
 528 | 
 529 |   it('restores a cleared marked set in PrepSetRunner when clicking Undo', () => {
 530 |     const initialItems: PrepRunnerItem[] = [
 531 |       {
 532 |         id: 'ex1',
 533 |         name: 'Hollow hold',
 534 |         sets: [{ targetType: 'TIME', seconds: 30, status: 'DONE' }],
 535 |       },
 536 |     ];
 537 | 
 538 |     function RunnerProbe() {
 539 |       const [items, setItems] = useState<PrepRunnerItem[]>(initialItems);
 540 |       return (
 541 |         <div>
 542 |           <div data-testid="set-status">{items[0].sets[0].status ?? 'UNMARKED'}</div>
 543 |           <PrepSetRunner items={items} onChange={setItems} tone="PB" sourceKey="test-runner" />
 544 |           <UndoRemovalNotice floating />
 545 |         </div>
 546 |       );
 547 |     }
 548 | 
 549 |     render(<RunnerProbe />, { wrapper: AthleteWrapper });
 550 |     expect(screen.getByTestId('set-status').textContent).toBe('DONE');
 551 | 
 552 |     // Expand exercise row to reveal the Trash2 clear button for set #1
 553 |     act(() => {
 554 |       fireEvent.click(screen.getByText('Hollow hold'));
 555 |     });
 556 |     act(() => {
 557 |       fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
 558 |     });
 559 |     expect(screen.getByTestId('set-status').textContent).toBe('UNMARKED');
 560 | 
 561 |     act(() => {
 562 |       fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
 563 |     });
 564 |     expect(screen.getByTestId('set-status').textContent).toBe('DONE');
 565 |   });
 566 | });
 567 | 

=== tests/musicBundleModal.test.tsx ===
   1 | import { fireEvent, render, screen, waitFor } from '@testing-library/react';
   2 | import { describe, expect, it, vi } from 'vitest';
   3 | import { MusicBundleModal } from '../src/components/modals/MusicBundleModal';
   4 | import { en } from '../src/i18n/en';
   5 | 
   6 | const { mockCanShareFile, mockSaveLocalFile, mockExportMusicBundleZip } = vi.hoisted(() => ({
   7 |   mockCanShareFile: vi.fn(),
   8 |   mockSaveLocalFile: vi.fn(),
   9 |   mockExportMusicBundleZip: vi.fn(),
  10 | }));
  11 | 
  12 | vi.mock('../src/context/AppContext', () => ({
  13 |   useApp: () => ({
  14 |     state: {
  15 |       coachMusicTracks: [{ id: 'tr-1', title: 'Floor', durationSeconds: 90, createdAt: '2026-01-01' }],
  16 |       coachMusicFolders: [],
  17 |       coachMusicAssignments: [],
  18 |       settings: {},
  19 |     },
  20 |     mutate: vi.fn(),
  21 |     lang: 'en',
  22 |     t: en,
  23 |   }),
  24 | }));
  25 | 
  26 | vi.mock('../src/utils/fileExport', () => ({
  27 |   canShareFile: mockCanShareFile,
  28 |   saveLocalFile: mockSaveLocalFile,
  29 |   shareLocalFile: vi.fn(),
  30 | }));
  31 | 
  32 | vi.mock('../src/utils/musicBundle', () => ({
  33 |   exportMusicBundleZip: mockExportMusicBundleZip,
  34 |   importMusicBundleZip: vi.fn(),
  35 | }));
  36 | 
  37 | describe('MusicBundleModal', () => {
  38 |   it('calls canShareFile with (Blob, filename) when exporting a bundle', async () => {
  39 |     const zipBlob = new Blob(['zip-bytes'], { type: 'application/zip' });
  40 |     mockExportMusicBundleZip.mockResolvedValue({
  41 |       nativeHandled: false,
  42 |       blob: zipBlob,
  43 |       filename: 'kohei-music-bundle.zip',
  44 |       bytes: zipBlob.size,
  45 |       trackCount: 1,
  46 |     });
  47 |     mockCanShareFile.mockReturnValue(false);
  48 |     mockSaveLocalFile.mockResolvedValue({ bytes: zipBlob.size });
  49 | 
  50 |     render(<MusicBundleModal onClose={vi.fn()} />);
  51 | 
  52 |     fireEvent.click(screen.getByRole('button', { name: /Export Music Bundle/i }));
  53 | 
  54 |     await waitFor(() => {
  55 |       expect(mockCanShareFile).toHaveBeenCalledWith(zipBlob, 'kohei-music-bundle.zip');
  56 |     });
  57 |     expect(mockSaveLocalFile).toHaveBeenCalledWith(zipBlob, 'kohei-music-bundle.zip');
  58 |   });
  59 | });
  60 | 

=== tests/scrubGestures.test.tsx ===
   1 | import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
   2 | import { afterEach, describe, expect, it, vi } from 'vitest';
   3 | import { CoachMusicStrip, timelineSecFromClientX } from '../src/components/coach/CoachMusicStrip';
   4 | import { InteractiveLineChart, indexFromClientX } from '../src/components/stats/charts';
   5 | import { en } from '../src/i18n/en';
   6 | 
   7 | const { mockSeek } = vi.hoisted(() => ({
   8 |   mockSeek: vi.fn(),
   9 | }));
  10 | 
  11 | vi.mock('../src/context/AppContext', () => ({
  12 |   useApp: () => ({
  13 |     state: {
  14 |       coachMusicTracks: [{ id: 'tr-1', title: 'Floor Routine', durationSeconds: 120, createdAt: '2026-01-01' }],
  15 |       coachMusicFolders: [],
  16 |       coachMusicAssignments: [],
  17 |       coachAthletes: [],
  18 |       coachGroups: [],
  19 |       prepPlans: [],
  20 |       settings: {},
  21 |     },
  22 |     activeTab: 'training',
  23 |     openModal: vi.fn(),
  24 |     t: en,
  25 |   }),
  26 | }));
  27 | 
  28 | vi.mock('../src/context/CoachMusicContext', () => ({
  29 |   useCoachMusic: () => ({
  30 |     queue: {
  31 |       contextLabel: 'Morning Group',
  32 |       currentIndex: 0,
  33 |       items: [
  34 |         {
  35 |           assignmentId: 'as-1',
  36 |           trackId: 'tr-1',
  37 |           title: 'Floor Routine',
  38 |           targetLabel: 'Gymnast A',
  39 |           durationSeconds: 120,
  40 |           leadInSilenceSec: 0,
  41 |           trimStartSec: 0,
  42 |           trimEndSec: 120,
  43 |         },
  44 |       ],
  45 |     },
  46 |     currentItem: {
  47 |       assignmentId: 'as-1',
  48 |       trackId: 'tr-1',
  49 |       title: 'Floor Routine',
  50 |       targetLabel: 'Gymnast A',
  51 |       durationSeconds: 120,
  52 |       leadInSilenceSec: 0,
  53 |       trimStartSec: 0,
  54 |       trimEndSec: 120,
  55 |     },
  56 |     status: 'playing',
  57 |     isPlaying: true,
  58 |     delayRemainingSec: 0,
  59 |     effectiveTimeSec: 10,
  60 |     effectiveDurationSec: 120,
  61 |     cuedNextLabel: null,
  62 |     delayedStartEnabled: false,
  63 |     delayedStartSec: 5,
  64 |     widgetMode: 'full',
  65 |     setWidgetMode: vi.fn(),
  66 |     setDelayedStart: vi.fn(),
  67 |     playGymnast: vi.fn(),
  68 |     playPrepPlan: vi.fn(),
  69 |     playFolder: vi.fn(),
  70 |     togglePlayPause: vi.fn(),
  71 |     closeWidget: vi.fn(),
  72 |     next: vi.fn(),
  73 |     prev: vi.fn(),
  74 |     seek: mockSeek,
  75 |     jumpToQueueIndex: vi.fn(),
  76 |     swapCurrentGymnastSong: vi.fn(),
  77 |     swapQueueGymnastSong: vi.fn(),
  78 |     reorderQueue: vi.fn(),
  79 |   }),
  80 | }));
  81 | 
  82 | afterEach(() => {
  83 |   cleanup();
  84 |   vi.useRealTimers();
  85 |   mockSeek.mockReset();
  86 | });
  87 | 
  88 | function dispatchPointer(
  89 |   el: Element,
  90 |   type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  91 |   init: { pointerId?: number; clientX?: number; clientY?: number; pointerType?: string } = {},
  92 | ) {
  93 |   const event = new MouseEvent(type, {
  94 |     bubbles: true,
  95 |     cancelable: true,
  96 |     clientX: init.clientX ?? 0,
  97 |     clientY: init.clientY ?? 0,
  98 |     button: 0,
  99 |   });
 100 |   Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
 101 |   Object.defineProperty(event, 'isPrimary', { value: true });
 102 |   Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'touch' });
 103 |   el.dispatchEvent(event);
 104 | }
 105 | 
 106 | const SAMPLE_BUCKETS = [
 107 |   { key: 'b1', label: 'Day 1', shortLabel: 'D1' },
 108 |   { key: 'b2', label: 'Day 2', shortLabel: 'D2' },
 109 |   { key: 'b3', label: 'Day 3', shortLabel: 'D3' },
 110 |   { key: 'b4', label: 'Day 4', shortLabel: 'D4' },
 111 | ];
 112 | 
 113 | const SAMPLE_SERIES = [
 114 |   { id: 'fx', name: 'FX', tone: 'FX', values: [60, 70, 80, 90] },
 115 | ];
 116 | 
 117 | describe('scrubGestures', () => {
 118 |   it('maps pointer X coordinates accurately to seconds and chart bucket indices', () => {
 119 |     expect(timelineSecFromClientX(50, { left: 50, width: 200 }, 120)).toBe(0);
 120 |     expect(timelineSecFromClientX(150, { left: 50, width: 200 }, 120)).toBe(60);
 121 |     expect(timelineSecFromClientX(300, { left: 50, width: 200 }, 120)).toBe(120);
 122 |     expect(timelineSecFromClientX(0, { left: 50, width: 200 }, 120)).toBe(0);
 123 | 
 124 |     expect(indexFromClientX(0, { left: 0, width: 300 }, 4)).toBe(0);
 125 |     expect(indexFromClientX(100, { left: 0, width: 300 }, 4)).toBe(1);
 126 |     expect(indexFromClientX(200, { left: 0, width: 300 }, 4)).toBe(2);
 127 |     expect(indexFromClientX(300, { left: 0, width: 300 }, 4)).toBe(3);
 128 |   });
 129 | 
 130 |   it('scrubs CoachMusicStrip timeline smoothly and commits seek only on pointerup', () => {
 131 |     const { container } = render(<CoachMusicStrip />);
 132 |     const timeline = container.querySelector('[data-music-timeline]') as HTMLElement;
 133 |     expect(timeline).toBeTruthy();
 134 | 
 135 |     Object.defineProperty(timeline, 'getBoundingClientRect', {
 136 |       configurable: true,
 137 |       value: () => ({ left: 50, width: 200, top: 0, bottom: 32, right: 250, height: 32, x: 50, y: 0, toJSON: () => ({}) }),
 138 |     });
 139 | 
 140 |     // Initially displays 0:10
 141 |     expect(screen.getByText('0:10')).toBeTruthy();
 142 | 
 143 |     // Pointer down at 25% -> previews 0:30 without seeking yet
 144 |     act(() => {
 145 |       dispatchPointer(timeline, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 16 });
 146 |     });
 147 |     expect(screen.getByText('0:30')).toBeTruthy();
 148 |     expect(mockSeek).not.toHaveBeenCalled();
 149 | 
 150 |     // Drag to 75% -> previews 1:30 live
 151 |     act(() => {
 152 |       dispatchPointer(timeline, 'pointermove', { pointerId: 1, clientX: 200, clientY: 16 });
 153 |     });
 154 |     expect(screen.getByText('1:30')).toBeTruthy();
 155 |     expect(mockSeek).not.toHaveBeenCalled();
 156 | 
 157 |     // Release -> seeks to 90s and restores live readout
 158 |     act(() => {
 159 |       dispatchPointer(timeline, 'pointerup', { pointerId: 1, clientX: 200, clientY: 16 });
 160 |     });
 161 |     expect(mockSeek).toHaveBeenCalledTimes(1);
 162 |     expect(mockSeek).toHaveBeenCalledWith(90);
 163 |     expect(screen.getByText('0:10')).toBeTruthy();
 164 | 
 165 |     // Pointercancel clears preview without calling seek again
 166 |     act(() => {
 167 |       dispatchPointer(timeline, 'pointerdown', { pointerId: 2, clientX: 150, clientY: 16 });
 168 |     });
 169 |     expect(screen.getByText('1:00')).toBeTruthy();
 170 |     act(() => {
 171 |       dispatchPointer(timeline, 'pointercancel', { pointerId: 2, clientX: 150, clientY: 16 });
 172 |     });
 173 |     expect(screen.getByText('0:10')).toBeTruthy();
 174 |     expect(mockSeek).toHaveBeenCalledTimes(1);
 175 |   });
 176 | 
 177 |   it('supports tap-to-toggle on InteractiveLineChart', () => {
 178 |     render(
 179 |       <InteractiveLineChart
 180 |         label="Routine Rate"
 181 |         series={SAMPLE_SERIES}
 182 |         buckets={SAMPLE_BUCKETS}
 183 |         min={0}
 184 |         max={100}
 185 |       />,
 186 |     );
 187 | 
 188 |     const day2Slice = screen.getByRole('button', { name: /Day 2/ });
 189 |     fireEvent.click(day2Slice);
 190 |     expect(screen.getByText('Day 2')).toBeTruthy();
 191 |     expect(screen.getByText('70%')).toBeTruthy();
 192 | 
 193 |     // Tapping the same slice again clears selection
 194 |     fireEvent.click(day2Slice);
 195 |     expect(screen.queryByText('Day 2')).toBeNull();
 196 |   });
 197 | 
 198 |   it('activates hold-and-drag scrubbing at 150 ms on InteractiveLineChart and keeps selection on release', () => {
 199 |     vi.useFakeTimers();
 200 |     const { container } = render(
 201 |       <InteractiveLineChart
 202 |         label="Routine Rate"
 203 |         series={SAMPLE_SERIES}
 204 |         buckets={SAMPLE_BUCKETS}
 205 |         min={0}
 206 |         max={100}
 207 |       />,
 208 |     );
 209 | 
 210 |     const plot = container.querySelector('[data-chart-plot]') as HTMLElement;
 211 |     Object.defineProperty(plot, 'getBoundingClientRect', {
 212 |       configurable: true,
 213 |       value: () => ({ left: 0, width: 300, top: 0, bottom: 148, right: 300, height: 148, x: 0, y: 0, toJSON: () => ({}) }),
 214 |     });
 215 | 
 216 |     // Hold for 150ms at x=0 (Day 1)
 217 |     act(() => {
 218 |       dispatchPointer(plot, 'pointerdown', { pointerId: 1, clientX: 0, clientY: 70 });
 219 |       vi.advanceTimersByTime(150);
 220 |     });
 221 |     expect(screen.getByText('Day 1')).toBeTruthy();
 222 |     expect(screen.getByText('60%')).toBeTruthy();
 223 | 
 224 |     // Glide to x=100 (Day 2), x=200 (Day 3), x=300 (Day 4)
 225 |     act(() => {
 226 |       dispatchPointer(plot, 'pointermove', { pointerId: 1, clientX: 100, clientY: 70 });
 227 |     });
 228 |     expect(screen.getByText('Day 2')).toBeTruthy();
 229 |     expect(screen.getByText('70%')).toBeTruthy();
 230 | 
 231 |     act(() => {
 232 |       dispatchPointer(plot, 'pointermove', { pointerId: 1, clientX: 200, clientY: 70 });
 233 |     });
 234 |     expect(screen.getByText('Day 3')).toBeTruthy();
 235 |     expect(screen.getByText('80%')).toBeTruthy();
 236 | 
 237 |     act(() => {
 238 |       dispatchPointer(plot, 'pointermove', { pointerId: 1, clientX: 300, clientY: 70 });
 239 |     });
 240 |     expect(screen.getByText('Day 4')).toBeTruthy();
 241 |     expect(screen.getByText('90%')).toBeTruthy();
 242 | 
 243 |     // Release and synthetic click on slice 4 must NOT toggle selection off
 244 |     const day4Slice = screen.getByRole('button', { name: /Day 4/ });
 245 |     act(() => {
 246 |       dispatchPointer(plot, 'pointerup', { pointerId: 1, clientX: 300, clientY: 70 });
 247 |       fireEvent.click(day4Slice, { detail: 1 });
 248 |     });
 249 |     expect(screen.getByText('Day 4')).toBeTruthy();
 250 |     expect(screen.getByText('90%')).toBeTruthy();
 251 |   });
 252 | 
 253 |   it('cancels hold-to-scrub on InteractiveLineChart if pointer moves > 8 px before 150 ms', () => {
 254 |     vi.useFakeTimers();
 255 |     const { container } = render(
 256 |       <InteractiveLineChart
 257 |         label="Routine Rate"
 258 |         series={SAMPLE_SERIES}
 259 |         buckets={SAMPLE_BUCKETS}
 260 |         min={0}
 261 |         max={100}
 262 |       />,
 263 |     );
 264 | 
 265 |     const plot = container.querySelector('[data-chart-plot]') as HTMLElement;
 266 |     Object.defineProperty(plot, 'getBoundingClientRect', {
 267 |       configurable: true,
 268 |       value: () => ({ left: 0, width: 300, top: 0, bottom: 148, right: 300, height: 148, x: 0, y: 0, toJSON: () => ({}) }),
 269 |     });
 270 | 
 271 |     act(() => {
 272 |       dispatchPointer(plot, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 70 });
 273 |       dispatchPointer(plot, 'pointermove', { pointerId: 1, clientX: 120, clientY: 70 });
 274 |       vi.advanceTimersByTime(200);
 275 |     });
 276 | 
 277 |     expect(screen.queryByText('Day 1')).toBeNull();
 278 |     expect(screen.queryByText('Day 2')).toBeNull();
 279 |   });
 280 | });
 281 | 

=== tests/securityAndIntegrity.test.ts ===
   1 | import { readFileSync } from 'node:fs';
   2 | import { resolve } from 'node:path';
   3 | import { deflateRawSync } from 'node:zlib';
   4 | import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
   5 | import { emptyState } from '../src/context/appStorage';
   6 | import {
   7 |   deleteCoachAthlete,
   8 |   deleteCoachGroup,
   9 |   deleteCoachInjury,
  10 |   deleteCoachPerson,
  11 |   deleteMusicAssignment,
  12 |   deleteMusicFolder,
  13 | } from '../src/context/actions';
  14 | import {
  15 |   restoreCoachAthleteBundle,
  16 |   restoreCoachBlockDelete,
  17 |   restoreCoachGroupBundle,
  18 |   restoreCoachInjury,
  19 |   restoreCoachPersonBundle,
  20 |   restoreMusicAssignmentBundle,
  21 |   restoreMusicFolderBundle,
  22 |   snapshotCoachAthleteDelete,
  23 |   snapshotCoachBlockDelete,
  24 |   snapshotCoachGroupDelete,
  25 |   snapshotCoachPersonDelete,
  26 |   snapshotMusicAssignmentDelete,
  27 |   snapshotMusicFolderDelete,
  28 | } from '../src/context/coachUndoActions';
  29 | import { deleteProfileData, listProfiles, loadStateForProfile, saveProfileState, wipeStorage } from '../src/storage/repository';
  30 | import { readUiState, writeUiState } from '../src/storage/uiState';
  31 | import type { CoachGroup } from '../src/types';
  32 | import { applyUiPreferences, BACKUP_FORMAT, BACKUP_VERSION, collectUiPreferences, parseBackupJson } from '../src/utils/backup';
  33 | import { deleteCoachBlockFromDay } from '../src/utils/coachSchedule';
  34 | import { sanitizeLocalMediaPath } from '../src/utils/mediaPath';
  35 | import { buildZip, crc32, parseZip } from '../src/utils/zipStore';
  36 | 
  37 | function buildDeflateZip(name: string, plain: Uint8Array): ArrayBuffer {
  38 |   const compressed = new Uint8Array(deflateRawSync(plain));
  39 |   const nameBytes = new TextEncoder().encode(name);
  40 |   const crc = crc32(plain);
  41 | 
  42 |   const local = new Uint8Array(30 + nameBytes.length);
  43 |   const lv = new DataView(local.buffer);
  44 |   lv.setUint32(0, 0x04034b50, true);
  45 |   lv.setUint16(4, 20, true);
  46 |   lv.setUint16(8, 8, true); // DEFLATE
  47 |   lv.setUint32(14, crc, true);
  48 |   lv.setUint32(18, compressed.length, true);
  49 |   lv.setUint32(22, plain.length, true);
  50 |   lv.setUint16(26, nameBytes.length, true);
  51 |   local.set(nameBytes, 30);
  52 | 
  53 |   const centralOffset = local.length + compressed.length;
  54 |   const central = new Uint8Array(46 + nameBytes.length);
  55 |   const cv = new DataView(central.buffer);
  56 |   cv.setUint32(0, 0x02014b50, true);
  57 |   cv.setUint16(4, 20, true);
  58 |   cv.setUint16(6, 20, true);
  59 |   cv.setUint16(10, 8, true); // DEFLATE
  60 |   cv.setUint32(16, crc, true);
  61 |   cv.setUint32(20, compressed.length, true);
  62 |   cv.setUint32(24, plain.length, true);
  63 |   cv.setUint16(28, nameBytes.length, true);
  64 |   cv.setUint32(42, 0, true);
  65 |   central.set(nameBytes, 46);
  66 | 
  67 |   const eocd = new Uint8Array(22);
  68 |   const ev = new DataView(eocd.buffer);
  69 |   ev.setUint32(0, 0x06054b50, true);
  70 |   ev.setUint16(8, 1, true);
  71 |   ev.setUint16(10, 1, true);
  72 |   ev.setUint32(12, central.length, true);
  73 |   ev.setUint32(16, centralOffset, true);
  74 | 
  75 |   const out = new Uint8Array(centralOffset + central.length + eocd.length);
  76 |   out.set(local, 0);
  77 |   out.set(compressed, local.length);
  78 |   out.set(central, centralOffset);
  79 |   out.set(eocd, centralOffset + central.length);
  80 |   return out.buffer;
  81 | }
  82 | 
  83 | describe('zipStore hardening', () => {
  84 |   it('rejects Zip Slip path traversal, absolute paths, and backslashes', async () => {
  85 |     for (const badName of ['../evil.mp3', 'audio/../../evil.mp3', '/etc/passwd', 'audio\\evil.mp3']) {
  86 |       const zip = buildZip([{ name: badName, data: new Uint8Array([1, 2, 3]) }]);
  87 |       await expect(parseZip(zip.buffer as ArrayBuffer)).rejects.toThrow();
  88 |     }
  89 |   });
  90 | 
  91 |   it('rejects truncated or out-of-bounds ZIP headers cleanly', async () => {
  92 |     const valid = buildZip([{ name: 'manifest.json', data: new TextEncoder().encode('{}') }]);
  93 |     const truncated = valid.slice(0, 18);
  94 |     await expect(parseZip(truncated.buffer as ArrayBuffer)).rejects.toThrow();
  95 | 
  96 |     // Corrupt centralOffset in EOCD to point past buffer end
  97 |     const corrupted = valid.slice();
  98 |     const view = new DataView(corrupted.buffer);
  99 |     view.setUint32(corrupted.length - 6, corrupted.length + 500, true);
 100 |     await expect(parseZip(corrupted.buffer as ArrayBuffer)).rejects.toThrow();
 101 |   });
 102 | 
 103 |   it('enforces DEFLATE uncompressed-size cap incrementally', async () => {
 104 |     const bigPayload = new Uint8Array(2048).fill(65);
 105 |     const buf = buildDeflateZip('manifest.json', bigPayload);
 106 | 
 107 |     // Succeeds when within cap
 108 |     const ok = await parseZip(buf, { maxEntryBytes: 4096, maxTotalBytes: 4096 });
 109 |     expect(ok).toHaveLength(1);
 110 |     expect(ok[0].data.byteLength).toBe(2048);
 111 | 
 112 |     // Rejects when uncompressed stream exceeds cap
 113 |     await expect(parseZip(buf, { maxEntryBytes: 512, maxTotalBytes: 4096 })).rejects.toThrow(/exceeds maximum/);
 114 |   });
 115 | });
 116 | 
 117 | describe('backup validation, media path allowlist, and coach UI prefs', () => {
 118 |   beforeEach(() => {
 119 |     localStorage.clear();
 120 |   });
 121 | 
 122 |   it('sanitizes local media paths and rejects external/CSS-injection payloads', () => {
 123 |     expect(sanitizeLocalMediaPath('./cop-media/mag/fx/skill_1.svg')).toBe('./cop-media/mag/fx/skill_1.svg');
 124 |     expect(sanitizeLocalMediaPath('./cop-media/skills/wag/VT/VT_1.00.svg')).toBe('./cop-media/skills/wag/VT/VT_1.00.svg');
 125 |     expect(sanitizeLocalMediaPath('./cop-media/skills/wag/VT/VT_1.00.webp')).toBe('./cop-media/skills/wag/VT/VT_1.00.webp');
 126 |     expect(sanitizeLocalMediaPath('./cop-media/shorthands/wag/BB/BB_1.101.svg')).toBe('./cop-media/shorthands/wag/BB/BB_1.101.svg');
 127 |     expect(sanitizeLocalMediaPath('./cop-media/wag/.hidden.svg')).toBeNull();
 128 |     expect(sanitizeLocalMediaPath('./cop-media/./a.svg')).toBeNull();
 129 |     expect(sanitizeLocalMediaPath('https://evil.example/a.svg')).toBeNull();
 130 |     expect(sanitizeLocalMediaPath('data:image/svg+xml,<svg/>')).toBeNull();
 131 |     expect(sanitizeLocalMediaPath('./cop-media/../secret.svg')).toBeNull();
 132 |     expect(sanitizeLocalMediaPath('./cop-media/a");background:red;(".svg')).toBeNull();
 133 |     expect(sanitizeLocalMediaPath(null)).toBeNull();
 134 | 
 135 |     for (const file of ['public/data/cop-wag-2025.json', 'public/data/cop-mag-2025.json']) {
 136 |       const entries = JSON.parse(readFileSync(resolve(process.cwd(), file), 'utf-8')) as Array<{
 137 |         id: string;
 138 |         skillImagePath?: string | null;
 139 |         shorthandSvgPath?: string | null;
 140 |       }>;
 141 |       for (const entry of entries) {
 142 |         if (entry.skillImagePath) {
 143 |           expect(sanitizeLocalMediaPath(entry.skillImagePath), `${file} ${entry.id} skillImagePath`).toBe(entry.skillImagePath);
 144 |         }
 145 |         if (entry.shorthandSvgPath) {
 146 |           expect(sanitizeLocalMediaPath(entry.shorthandSvgPath), `${file} ${entry.id} shorthandSvgPath`).toBe(entry.shorthandSvgPath);
 147 |         }
 148 |       }
 149 |     }
 150 |   });
 151 | 
 152 |   it('filters malformed store records and strips unsafe skill media paths during parseBackupJson', () => {
 153 |     const base = emptyState();
 154 |     base.profile = {
 155 |       id: 'p1',
 156 |       role: 'GYMNAST',
 157 |       name: 'Alex',
 158 |       discipline: 'MAG',
 159 |       category: 'SENIOR',
 160 |       language: 'en',
 161 |       defaultNailedRule: 'NO_FALL',
 162 |       onboardingCompleted: true,
 163 |     };
 164 |     const envelope = {
 165 |       format: BACKUP_FORMAT,
 166 |       version: BACKUP_VERSION,
 167 |       schemaVersion: base.schemaVersion,
 168 |       exportedAt: new Date().toISOString(),
 169 |       state: {
 170 |         ...base,
 171 |         skills: [
 172 |           null,
 173 |           'bad',
 174 |           { name: 'Missing id' },
 175 |           {
 176 |             id: 'sk1',
 177 |             name: 'Valid',
 178 |             apparatus: 'FX',
 179 |             elementGroup: 1,
 180 |             difficultyLetter: 'A',
 181 |             difficultyValue: 0.1,
 182 |             shorthandSvgPath: 'https://evil.com/x.svg',
 183 |             skillImagePath: './cop-media/mag/fx/good_1.svg',
 184 |             customIconId: null,
 185 |             tags: [],
 186 |             createdAt: '2026-01-01T00:00:00Z',
 187 |           },
 188 |         ],
 189 |         dayMeta: [null, { note: 'missing date' }, { date: '2026-01-02', note: 'ok' }],
 190 |         weekPlans: [{ note: 'missing weekStart' }, { weekStart: '2026-01-05', goal: 'clean' }],
 191 |       },
 192 |     };
 193 | 
 194 |     const parsed = parseBackupJson(JSON.stringify(envelope));
 195 |     expect(parsed.ok).toBe(true);
 196 |     if (!parsed.ok) return;
 197 |     expect(parsed.state.skills).toHaveLength(1);
 198 |     expect(parsed.state.skills[0].id).toBe('sk1');
 199 |     expect(parsed.state.skills[0].shorthandSvgPath).toBeNull();
 200 |     expect(parsed.state.skills[0].skillImagePath).toBe('./cop-media/mag/fx/good_1.svg');
 201 |     expect(parsed.state.dayMeta).toHaveLength(1);
 202 |     expect(parsed.state.dayMeta[0].date).toBe('2026-01-02');
 203 |     expect(parsed.state.weekPlans).toHaveLength(1);
 204 |     expect(parsed.state.weekPlans[0].weekStart).toBe('2026-01-05');
 205 |   });
 206 | 
 207 |   it('preserves whitelisted Coach UI preferences in collectUiPreferences and applyUiPreferences', () => {
 208 |     writeUiState({
 209 |       activeTab: 'plan',
 210 |       coachQuickStartDismissed: true,
 211 |       seenCoachTours: ['plan', 'music'],
 212 |       coachFilters: {
 213 |         schedule: { scope: 'MY', groupFilterId: 'g1', placeFilterId: 'p1' },
 214 |         music: { query: 'floor', showArchived: false },
 215 |       },
 216 |     });
 217 |     const collected = collectUiPreferences();
 218 |     expect(collected.coachQuickStartDismissed).toBe(true);
 219 |     expect(collected.seenCoachTours).toEqual(['plan', 'music']);
 220 |     expect(collected.coachFilters?.schedule).toEqual({ scope: 'MY', groupFilterId: 'g1', placeFilterId: 'p1' });
 221 | 
 222 |     localStorage.clear();
 223 |     const ok = applyUiPreferences({
 224 |       ...collected,
 225 |       seenCoachTours: ['plan', 'not_a_real_tab'],
 226 |     });
 227 |     expect(ok).toBe(true);
 228 |     const restored = readUiState();
 229 |     expect(restored.coachQuickStartDismissed).toBe(true);
 230 |     expect(restored.seenCoachTours).toEqual(['plan']);
 231 |     expect(restored.coachFilters?.music).toEqual({ query: 'floor', showArchived: false });
 232 |   });
 233 | });
 234 | 
 235 | describe('repository REPLACE integrity & wipeStorage', () => {
 236 |   beforeEach(() => {
 237 |     localStorage.clear();
 238 |   });
 239 | 
 240 |   afterEach(() => {
 241 |     vi.restoreAllMocks();
 242 |   });
 243 | 
 244 |   it('removes the replaced profile and its records when REPLACE restores a different profile.id', async () => {
 245 |     const oldState = emptyState();
 246 |     oldState.profile = {
 247 |       id: 'old-prof',
 248 |       role: 'GYMNAST',
 249 |       name: 'Old',
 250 |       discipline: 'MAG',
 251 |       category: 'SENIOR',
 252 |       language: 'en',
 253 |       defaultNailedRule: 'NO_FALL',
 254 |       onboardingCompleted: true,
 255 |     };
 256 |     await saveProfileState(oldState, { setActive: true, replaceAll: true });
 257 | 
 258 |     const newState = emptyState();
 259 |     newState.profile = {
 260 |       id: 'new-prof',
 261 |       role: 'GYMNAST',
 262 |       name: 'New',
 263 |       discipline: 'MAG',
 264 |       category: 'SENIOR',
 265 |       language: 'en',
 266 |       defaultNailedRule: 'NO_FALL',
 267 |       onboardingCompleted: true,
 268 |     };
 269 |     await saveProfileState(newState, { setActive: true, replaceAll: true, replacedProfileId: 'old-prof' });
 270 | 
 271 |     const profiles = await listProfiles();
 272 |     expect(profiles.map((p) => p.id)).toEqual(['new-prof']);
 273 |     expect(await loadStateForProfile('old-prof')).toBeNull();
 274 | 
 275 |     await deleteProfileData('new-prof');
 276 |     expect(await listProfiles()).toEqual([]);
 277 |   });
 278 | 
 279 |   it('wipeStorage clears kohei-share-inbox and localStorage keys', async () => {
 280 |     localStorage.setItem('kohei_boot', 'x');
 281 |     localStorage.setItem('kohei_coach_widgets', 'y');
 282 |     const deletedDbs: string[] = [];
 283 |     const fakeIdb = {
 284 |       deleteDatabase: (name: string) => {
 285 |         deletedDbs.push(name);
 286 |         const req: { onsuccess: (() => void) | null } = { onsuccess: null };
 287 |         queueMicrotask(() => req.onsuccess?.());
 288 |         return req;
 289 |       },
 290 |     };
 291 |     vi.stubGlobal('indexedDB', fakeIdb);
 292 | 
 293 |     await wipeStorage();
 294 |     expect(localStorage.getItem('kohei_boot')).toBeNull();
 295 |     expect(localStorage.getItem('kohei_coach_widgets')).toBeNull();
 296 |     expect(deletedDbs).toContain('kohei-share-inbox');
 297 |     expect(deletedDbs).toContain('kohei');
 298 |   });
 299 | });
 300 | 
 301 | describe('targeted coach Undo inverse transitions preserve concurrent edits', () => {
 302 |   it('preserves concurrent edits across athlete, group, person, injury, music, and block undo', () => {
 303 |     const base = emptyState();
 304 |     const group: CoachGroup = {
 305 |       id: 'g1',
 306 |       name: 'Squad A',
 307 |       discipline: 'MAG',
 308 |       tone: 'FX',
 309 |       coachIds: ['p1'],
 310 |       subgroups: [{ id: 'sg1', name: 'Sub 1', short: 'S1', defaultCoachId: 'p1' }],
 311 |       weekdays: ['mon'],
 312 |       updatedAt: '2026-01-01T00:00:00Z',
 313 |     };
 314 |     base.coachPeople = [{ id: 'p1', name: 'Coach One', tone: 'FX', active: true, updatedAt: '2026-01-01T00:00:00Z' }];
 315 |     base.coachGroups = [group];
 316 |     base.coachAthletes = [
 317 |       {
 318 |         id: 'a1',
 319 |         name: 'Athlete One',
 320 |         discipline: 'MAG',
 321 |         groupIds: ['g1'],
 322 |         subgroupByGroup: { g1: 'sg1' },
 323 |         active: true,
 324 |         updatedAt: '2026-01-01T00:00:00Z',
 325 |       },
 326 |     ];
 327 |     base.coachInjuries = [
 328 |       {
 329 |         id: 'inj1',
 330 |         athleteId: 'a1',
 331 |         title: 'Ankle',
 332 |         bodyPart: 'Ankle',
 333 |         severity: 'MILD',
 334 |         restrictedApparatus: ['FX'],
 335 |         startDate: '2026-01-01',
 336 |         archived: false,
 337 |         updatedAt: '2026-01-01T00:00:00Z',
 338 |       },
 339 |     ];
 340 |     base.coachDayPlans = [
 341 |       {
 342 |         id: '2026-01-05:g1',
 343 |         date: '2026-01-05',
 344 |         groupId: 'g1',
 345 |         isRest: false,
 346 |         sessions: [
 347 |           {
 348 |             id: 's1',
 349 |             groupId: 'g1',
 350 |             startTime: '16:00',
 351 |             endTime: '18:00',
 352 |             blocks: [{ id: 'b1', kind: 'APPARATUS', activity: 'FX', startTime: '16:00', endTime: '17:00' }],
 353 |           },
 354 |         ],
 355 |         updatedAt: '2026-01-01T00:00:00Z',
 356 |       },
 357 |     ];
 358 |     base.coachMusicTracks = [
 359 |       {
 360 |         id: 't1',
 361 |         title: 'Track 1',
 362 |         filename: 't1.mp3',
 363 |         mimeType: 'audio/mpeg',
 364 |         durationSeconds: 60,
 365 |         trimStartSec: 0,
 366 |         trimEndSec: 60,
 367 |         leadInSilenceSec: 0,
 368 |         createdAt: '2026-01-01T00:00:00Z',
 369 |         updatedAt: '2026-01-01T00:00:00Z',
 370 |       },
 371 |     ];
 372 |     base.coachMusicFolders = [{ id: 'f1', name: 'Warmup', createdAt: '2026-01-01T00:00:00Z' }];
 373 |     base.coachMusicAssignments = [
 374 |       { id: 'ma1', trackId: 't1', targetType: 'GYMNAST', targetId: 'a1', isPrimary: true, order: 0, archived: false, assignedAt: '2026-01-01T00:00:00Z' },
 375 |       { id: 'ma2', trackId: 't1', targetType: 'FOLDER', targetId: 'f1', isPrimary: false, order: 0, archived: false, assignedAt: '2026-01-01T00:00:00Z' },
 376 |     ];
 377 | 
 378 |     // 1. Injury delete + concurrent note added + undo
 379 |     const deletedInjury = base.coachInjuries[0];
 380 |     const afterInj = deleteCoachInjury(base, 'inj1');
 381 |     const withConcurrentNote = {
 382 |       ...afterInj,
 383 |       coachNotes: [{ id: 'n-concurrent', date: '2026-01-05', text: 'Keep me', createdAt: '2026-01-05T00:00:00Z' }],
 384 |     };
 385 |     const undoneInj = restoreCoachInjury(withConcurrentNote, deletedInjury);
 386 |     expect(undoneInj.coachInjuries).toHaveLength(1);
 387 |     expect(undoneInj.coachNotes.some((n) => n.id === 'n-concurrent')).toBe(true);
 388 | 
 389 |     // 2. Athlete delete + concurrent group edit + undo
 390 |     const athSnap = snapshotCoachAthleteDelete(base, 'a1')!;
 391 |     const afterAth = deleteCoachAthlete(base, 'a1');
 392 |     const withConcurrentGroup = { ...afterAth, coachGroups: [{ ...group, name: 'Squad A Edited' }] };
 393 |     const undoneAth = restoreCoachAthleteBundle(withConcurrentGroup, athSnap);
 394 |     expect(undoneAth.coachAthletes).toHaveLength(1);
 395 |     expect(undoneAth.coachInjuries).toHaveLength(1);
 396 |     expect(undoneAth.coachGroups[0].name).toBe('Squad A Edited');
 397 | 
 398 |     // 3. Group delete + concurrent person added + undo
 399 |     const grpSnap = snapshotCoachGroupDelete(base, 'g1')!;
 400 |     const afterGrp = deleteCoachGroup(base, 'g1');
 401 |     const withConcurrentPerson = {
 402 |       ...afterGrp,
 403 |       coachPeople: [...afterGrp.coachPeople, { id: 'p2', name: 'Coach Two', tone: 'PH', active: true, updatedAt: '2026-01-05T00:00:00Z' }],
 404 |     };
 405 |     const undoneGrp = restoreCoachGroupBundle(withConcurrentPerson, grpSnap);
 406 |     expect(undoneGrp.coachGroups).toHaveLength(1);
 407 |     expect(undoneGrp.coachAthletes[0].groupIds).toContain('g1');
 408 |     expect(undoneGrp.coachPeople).toHaveLength(2);
 409 | 
 410 |     // 4. Person delete + concurrent edit + undo
 411 |     const personSnap = snapshotCoachPersonDelete(base, 'p1')!;
 412 |     const afterPerson = deleteCoachPerson(base, 'p1');
 413 |     const undonePerson = restoreCoachPersonBundle(afterPerson, personSnap);
 414 |     expect(undonePerson.coachPeople).toHaveLength(1);
 415 |     expect(undonePerson.coachGroups[0].coachIds).toContain('p1');
 416 |     expect(undonePerson.coachGroups[0].subgroups[0].defaultCoachId).toBe('p1');
 417 | 
 418 |     // 5. Block delete + concurrent athlete added + undo
 419 |     const blkSnap = snapshotCoachBlockDelete(base, 'g1', '2026-01-05', 'DAY');
 420 |     const afterBlk = deleteCoachBlockFromDay(base, group, '2026-01-05', 's1', 'b1', 'DAY');
 421 |     const undoneBlk = restoreCoachBlockDelete({ ...afterBlk, coachNotes: [{ id: 'n2', date: '2026-01-05', text: 'Concurrent', createdAt: '2026-01-05T00:00:00Z' }] }, blkSnap);
 422 |     expect(undoneBlk.coachDayPlans[0].sessions[0].blocks).toHaveLength(1);
 423 |     expect(undoneBlk.coachNotes).toHaveLength(1);
 424 | 
 425 |     // 6. Music assignment & folder delete + undo
 426 |     const { state: afterAssign, orphanedTracks: orphanA } = deleteMusicAssignment(base, 'ma1');
 427 |     const assignSnap = snapshotMusicAssignmentDelete(base, 'ma1', orphanA)!;
 428 |     const undoneAssign = restoreMusicAssignmentBundle(afterAssign, assignSnap);
 429 |     expect(undoneAssign.coachMusicAssignments.some((a) => a.id === 'ma1')).toBe(true);
 430 | 
 431 |     const { state: afterFolder, orphanedTracks: orphanF } = deleteMusicFolder(base, 'f1');
 432 |     const folderSnap = snapshotMusicFolderDelete(base, 'f1', orphanF)!;
 433 |     const undoneFolder = restoreMusicFolderBundle(afterFolder, folderSnap);
 434 |     expect(undoneFolder.coachMusicFolders).toHaveLength(1);
 435 |     expect(undoneFolder.coachMusicAssignments.some((a) => a.id === 'ma2')).toBe(true);
 436 |   });
 437 | });
 438 | 