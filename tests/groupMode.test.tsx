import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from '../src/context/AppContext';
import { CoachGroupModeProvider, useCoachGroupMode } from '../src/context/CoachGroupModeContext';
import { CoachMusicProvider } from '../src/context/CoachMusicContext';
import { CoachWidgetsProvider, useCoachWidgets } from '../src/context/CoachWidgetsContext';
import { FocusProvider } from '../src/context/FocusContext';
import { defaultSettings, emptyState } from '../src/context/appStorage';
import { GroupPinModal } from '../src/components/coach/groupMode/GroupPinModal';
import { GroupPinRecoveryModal } from '../src/components/coach/groupMode/GroupPinRecoveryModal';
import { GroupRecapCard } from '../src/components/coach/GroupRecapCard';
import { CoachGroupModeShell } from '../src/components/coach/groupMode/CoachGroupModeShell';
import { clearGroupModeSession } from '../src/storage/focusSession';
import type { AppState, CoachAthlete, CoachGroup, CoachInjury } from '../src/types';
import { clearPinLockout, hashCoachPin, hashRecoveryAnswer } from '../src/utils/coachPin';
import {
  buildAthleteDayPlanFromCoach,
  computeGroupRecapMatrix,
  resolveGroupLiveBlocks,
  sortGroupAthletesForRoster,
} from '../src/utils/coachGroupMode';
import { todayKey } from '../src/utils/dates';

const TODAY = todayKey();
const NOW_ISO = `${TODAY}T10:00:00.000Z`;

function buildCoachFixtureState(): AppState {
  const group: CoachGroup = {
    id: 'grp-1',
    name: 'WAG Senior',
    discipline: 'WAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: [],
    trainingDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [
      { id: 'sg-a', name: 'Subgroup A', short: 'A' },
      { id: 'sg-b', name: 'Subgroup B', short: 'B' },
    ],
    updatedAt: NOW_ISO,
  };

  const group2: CoachGroup = {
    id: 'grp-2',
    name: 'MAG Gold',
    discipline: 'MAG',
    categoryIds: ['senior'],
    tone: 'SR',
    coachIds: [],
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '17:00',
    endTime: '19:00',
    subgroups: [],
    updatedAt: NOW_ISO,
  };

  const athletes: CoachAthlete[] = [
    {
      id: 'ath-zoe',
      name: 'Zoe',
      discipline: 'WAG',
      groupIds: ['grp-1'],
      subgroupByGroup: { 'grp-1': 'sg-a' },
      skillsToLearn: [{ id: 'cs-1', apparatus: 'FX', name: 'Double Tuck', status: 'LEARNING' }],
      notes: '',
      updatedAt: NOW_ISO,
    },
    {
      id: 'ath-anna',
      name: 'Anna',
      discipline: 'WAG',
      groupIds: ['grp-1'],
      subgroupByGroup: { 'grp-1': 'sg-a' },
      skillsToLearn: [],
      notes: '',
      updatedAt: NOW_ISO,
    },
    {
      id: 'ath-clara',
      name: 'Clara',
      discipline: 'WAG',
      groupIds: ['grp-1'],
      subgroupByGroup: { 'grp-1': 'sg-b' },
      skillsToLearn: [],
      notes: '',
      updatedAt: NOW_ISO,
    },
    {
      id: 'ath-bea',
      name: 'Bea',
      discipline: 'WAG',
      groupIds: ['grp-1'],
      subgroupByGroup: { 'grp-1': 'sg-a' },
      skillsToLearn: [],
      notes: '',
      updatedAt: NOW_ISO,
    },
    {
      id: 'ath-leo',
      name: 'Leo',
      discipline: 'MAG',
      groupIds: ['grp-2'],
      subgroupByGroup: {},
      skillsToLearn: [],
      notes: '',
      updatedAt: NOW_ISO,
    },
  ];

  const injury: CoachInjury = {
    id: 'inj-anna',
    athleteId: 'ath-anna',
    title: 'Left wrist soreness',
    bodyParts: ['WRISTS'],
    restrictedApparatus: ['FX', 'VT'],
    fromDate: TODAY,
    archived: false,
    updatedAt: NOW_ISO,
  };

  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'coach-1',
      role: 'COACH',
      name: 'Coach Sara',
      discipline: 'WAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    settings: {
      ...defaultSettings('WAG'),
      coach: {
        enabledWidgets: ['timer1', 'timer2', 'counter', 'challenge'],
        defaultBlockMinutes: 30,
        groupMode: {
          pin: '0420',
          lockApparatusTab: true,
          keepScreenAwake: true,
          androidPinScreen: false,
          lastGroupId: 'grp-1',
        },
      },
    },
    coachGroups: [group, group2],
    coachAthletes: athletes,
    coachAttendance: [
      {
        id: `${TODAY}:grp-1:ath-bea`,
        date: TODAY,
        groupId: 'grp-1',
        athleteId: 'ath-bea',
        status: 'ABSENT',
        updatedAt: NOW_ISO,
      },
    ],
    coachInjuries: [injury],
    coachDayPlans: [
      {
        id: `${TODAY}:grp-1`,
        date: TODAY,
        groupId: 'grp-1',
        isRest: false,
        sessions: [
          {
            id: 'sess-1',
            groupId: 'grp-1',
            startTime: '16:00',
            endTime: '17:30',
            name: 'Afternoon',
            isRest: false,
            blocks: [
              {
                id: 'blk-1',
                kind: 'APPARATUS',
                startTime: '16:00',
                endTime: '16:45',
                minutes: 45,
                splitBySubgroup: true,
                activity: 'FX',
                bySubgroup: {
                  'sg-a': { kind: 'APPARATUS', activity: 'FX', notes: 'Tumbling passes' },
                  'sg-b': { kind: 'APPARATUS', activity: 'BB', notes: 'Acro series' },
                },
              },
              {
                id: 'blk-2',
                kind: 'APPARATUS',
                startTime: '16:45',
                endTime: '17:15',
                minutes: 30,
                splitBySubgroup: true,
                activity: 'UB',
                bySubgroup: {
                  'sg-a': { kind: 'APPARATUS', activity: 'VT' },
                  'sg-b': { kind: 'APPARATUS', activity: 'UB' },
                },
              },
              {
                id: 'blk-3',
                kind: 'PREP',
                startTime: '17:15',
                endTime: '17:30',
                minutes: 15,
                splitBySubgroup: false,
                activity: 'conditioning',
                title: 'Core circuit',
              },
            ],
          },
        ],
        updatedAt: NOW_ISO,
      },
    ],
    coachMusicTracks: [
      { id: 'tr-1', title: 'Floor Theme A', mimeType: 'audio/wav', durationSeconds: 90, sizeBytes: 1024, createdAt: NOW_ISO },
      { id: 'tr-2', title: 'Warmup Beat', mimeType: 'audio/wav', durationSeconds: 120, sizeBytes: 1024, createdAt: NOW_ISO },
    ],
    coachMusicFolders: [
      { id: 'fld-1', name: 'Competition Mix', tone: 'SR', createdAt: NOW_ISO, updatedAt: NOW_ISO },
    ],
    coachMusicAssignments: [
      {
        id: 'asg-1',
        trackId: 'tr-1',
        targetType: 'GYMNAST',
        targetId: 'ath-anna',
        trimStartSec: 0,
        trimEndSec: 90,
        leadInSilenceSec: 0,
        isPrimary: true,
        archived: false,
        order: 0,
        addedAt: NOW_ISO,
      },
      {
        id: 'asg-2',
        trackId: 'tr-2',
        targetType: 'FOLDER',
        targetId: 'fld-1',
        trimStartSec: 0,
        trimEndSec: 120,
        leadInSilenceSec: 0,
        archived: false,
        order: 0,
        addedAt: NOW_ISO,
      },
    ],
    coachAthleteDiaries: [
      {
        id: 'ath-anna',
        athleteId: 'ath-anna',
        skills: [
          {
            id: 'sk-fx-1',
            source: 'CUSTOM',
            discipline: 'WAG',
            apparatus: 'FX',
            nameEn: 'Full twist',
            hasLanding: true,
            shorthandSvgPath: null,
            tags: [],
            createdAt: NOW_ISO,
          },
        ],
        learningSkills: [{ id: 'ls-1', skillId: 'sk-fx-1', status: 'LEARNING', environmentTags: [], notes: '' }],
        routines: [
          {
            id: 'rt-fx-1',
            name: 'Floor Gold',
            discipline: 'WAG',
            category: 'SENIOR',
            apparatus: 'FX',
            isVault: false,
            slots: [],
            notes: '',
            isArchived: false,
            updatedAt: NOW_ISO,
          },
        ],
        routineAttempts: [
          { id: 'ra-1', date: TODAY, loggedAt: `${TODAY}T16:10:00.000Z`, apparatus: 'FX', routineId: 'rt-fx-1', routineType: 'FULL', nailed: true },
          { id: 'ra-2', date: TODAY, loggedAt: `${TODAY}T16:15:00.000Z`, apparatus: 'FX', routineId: 'rt-fx-1', routineType: 'FULL', nailed: false },
        ],
        vaultAttempts: [],
        skillAttempts: [
          { id: 'sa-1', date: TODAY, loggedAt: `${TODAY}T16:20:00.000Z`, apparatus: 'FX', skillId: 'sk-fx-1', nailed: true },
        ],
        prepLogs: [
          {
            id: 'pl-1',
            date: TODAY,
            loggedAt: `${TODAY}T17:20:00.000Z`,
            categoryId: 'conditioning',
            title: 'Core circuit',
            mode: 'SIMPLE',
            items: [{ id: 'i1', name: 'Plank', done: true }],
          },
        ],
        dayMeta: [],
        counter: { mode: 'TAP', count: 5, entries: [], note: '' },
        updatedAt: NOW_ISO,
      },
      {
        id: 'ath-clara',
        athleteId: 'ath-clara',
        skills: [
          {
            id: 'sk-bb-1',
            source: 'CUSTOM',
            discipline: 'WAG',
            apparatus: 'BB',
            nameEn: 'Back walkover',
            hasLanding: false,
            shorthandSvgPath: null,
            tags: [],
            createdAt: NOW_ISO,
          },
        ],
        learningSkills: [],
        routines: [],
        routineAttempts: [],
        vaultAttempts: [],
        skillAttempts: [
          { id: 'sa-c1', date: TODAY, loggedAt: `${TODAY}T16:12:00.000Z`, apparatus: 'BB', skillId: 'sk-bb-1', nailed: true },
        ],
        prepLogs: [],
        dayMeta: [],
        counter: { mode: 'TAP', count: 2, entries: [], note: '' },
        updatedAt: NOW_ISO,
      },
    ],
  };
}

function Providers({ initial, children }: { initial: AppState; children: React.ReactNode }) {
  return (
    <AppProvider initial={initial} ephemeral>
      <FocusProvider>
        <CoachWidgetsProvider>
          <CoachMusicProvider>
            <CoachGroupModeProvider>{children}</CoachGroupModeProvider>
          </CoachMusicProvider>
        </CoachWidgetsProvider>
      </FocusProvider>
    </AppProvider>
  );
}

describe('Multi-Gymnast (Group) Mode domain logic', () => {
  it('sorts athletes in fixed subgroup order and places ABSENT gymnasts immediately at the bottom', () => {
    const state = buildCoachFixtureState();
    const roster = sortGroupAthletesForRoster(state.coachGroups[0], state.coachAthletes, state.coachAttendance, TODAY);

    expect(roster.sections.map((s) => s.id)).toEqual(['sg-a', 'sg-b']);
    expect(roster.sections[0].athletes.map((a) => a.name)).toEqual(['Anna', 'Zoe']);
    expect(roster.sections[1].athletes.map((a) => a.name)).toEqual(['Clara']);
    expect(roster.absent.map((a) => a.name)).toEqual(['Bea']);
    expect(roster.presentAthletes.map((a) => a.name)).toEqual(['Anna', 'Zoe', 'Clara']);
    expect(roster.allOrdered.map((a) => a.name)).toEqual(['Anna', 'Zoe', 'Clara', 'Bea']);
  });

  it('resolves paired subgroup NOW and NEXT activities and per-subgroup athlete DayPlans', () => {
    const state = buildCoachFixtureState();
    const group = state.coachGroups[0];

    // 16:15 -> blk-1 is NOW (sg-a=FX, sg-b=BB), blk-2 is NEXT (sg-a=VT, sg-b=UB)
    const live = resolveGroupLiveBlocks(state, group, TODAY, 16 * 60 + 15);
    expect(live.nowActivities.map((a) => a.activity)).toEqual(['FX', 'BB']);
    expect(live.nextActivities.map((a) => a.activity)).toEqual(['VT', 'UB']);
    expect(live.activityBySubgroupId.get('sg-a')?.activity).toBe('FX');
    expect(live.activityBySubgroupId.get('sg-b')?.activity).toBe('BB');

    const anna = state.coachAthletes.find((a) => a.id === 'ath-anna')!;
    const clara = state.coachAthletes.find((a) => a.id === 'ath-clara')!;
    const annaPlan = buildAthleteDayPlanFromCoach(state, group, anna, TODAY);
    const claraPlan = buildAthleteDayPlanFromCoach(state, group, clara, TODAY);

    const annaFirst = annaPlan.dayPlan?.sessions[0].blocks[0];
    const claraFirst = claraPlan.dayPlan?.sessions[0].blocks[0];
    expect(annaFirst?.kind === 'APPARATUS' && annaFirst.apparatus).toBe('FX');
    expect(claraFirst?.kind === 'APPARATUS' && claraFirst.apparatus).toBe('BB');
  });

  it('aggregates Group Recap Matrix with fixed subgroup order, Absent at bottom, Squad Hit Rate & Prep Completion', () => {
    const state = buildCoachFixtureState();
    const matrix = computeGroupRecapMatrix(state, state.coachGroups[0], 'TODAY', TODAY);

    expect(matrix.apparatusColumns).toEqual(['VT', 'UB', 'BB', 'FX']);
    expect(matrix.sections.map((s) => s.label)).toEqual(['Subgroup A', 'Subgroup B']);
    expect(matrix.sections[0].rows.map((r) => r.athlete.name)).toEqual(['Anna', 'Zoe']);
    expect(matrix.sections[1].rows.map((r) => r.athlete.name)).toEqual(['Clara']);
    expect(matrix.absentRows.map((r) => r.athlete.name)).toEqual(['Bea']);

    // Anna: FX 2/3 (67%), Prep 1/1; Clara: BB 1/1 (100%)
    const annaRow = matrix.sections[0].rows[0];
    expect(annaRow.cells.FX?.nailed).toBe(2);
    expect(annaRow.cells.FX?.total).toBe(3);
    expect(annaRow.prep.loggedCount).toBe(1);
    expect(annaRow.prep.plannedCount).toBe(1);

    // Squad total: 3 nailed / 4 total = 75%
    expect(matrix.squadTotal).toEqual({ nailed: 3, total: 4, pct: 75 });
    // Squad prep: 3 present athletes * 1 planned prep block each = 3 expected, 1 completed -> 33%
    expect(matrix.squadPrep.completed).toBe(1);
    expect(matrix.squadPrep.expected).toBe(3);
    expect(matrix.squadPrep.pct).toBe(33);
  });
});

describe('Multi-Gymnast (Group) Mode UI flows', () => {
  beforeEach(() => {
    clearGroupModeSession();
    clearPinLockout();
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 800 });
  });

  afterEach(() => {
    cleanup();
    clearGroupModeSession();
    clearPinLockout();
  });

  it('keeps Timer 1/2 & Challenge shared across gymnast switches while isolating individual Counter per gymnast', () => {
    const state = buildCoachFixtureState();

    function Harness() {
      const gm = useCoachGroupMode();
      const widgets = useCoachWidgets();
      return (
        <div>
          <button
            type="button"
            onClick={() =>
              gm.launchGroupMode({
                groupId: 'grp-1',
                pin: '0420',
                lockApparatusTab: true,
                keepScreenAwake: false,
                androidPinScreen: false,
              })
            }
          >
            launch
          </button>
          <button type="button" onClick={() => widgets.toggleStopwatch('timer1')}>
            toggle-t1
          </button>
          <button type="button" onClick={() => widgets.toggleStopwatch('timer2')}>
            toggle-t2
          </button>
          <button type="button" onClick={() => gm.athleteCounter.incrementCounter(1)}>
            inc-counter
          </button>
          <button type="button" onClick={() => gm.selectAthlete('ath-clara')}>
            pick-clara
          </button>
          <button type="button" onClick={() => gm.selectAthlete('ath-anna')}>
            pick-anna
          </button>
          <div data-testid="athlete">{gm.selectedAthlete?.name ?? 'none'}</div>
          <div data-testid="counter">{gm.athleteCounter.state.count}</div>
          <div data-testid="t1">{String(widgets.isTimer1Running)}</div>
          <div data-testid="t2">{String(widgets.isTimer2Running)}</div>
        </div>
      );
    }

    render(
      <Providers initial={state}>
        <Harness />
      </Providers>,
    );

    fireEvent.click(screen.getByText('launch'));
    expect(screen.getByTestId('athlete').textContent).toBe('Anna');
    expect(screen.getByTestId('counter').textContent).toBe('5');

    // Start Timer 1 & Timer 2, increment Anna's counter to 6
    fireEvent.click(screen.getByText('toggle-t1'));
    fireEvent.click(screen.getByText('toggle-t2'));
    fireEvent.click(screen.getByText('inc-counter'));
    expect(screen.getByTestId('t1').textContent).toBe('true');
    expect(screen.getByTestId('t2').textContent).toBe('true');
    expect(screen.getByTestId('counter').textContent).toBe('6');

    // Switch to Clara: timers stay running, counter swaps to Clara's own value (2)
    fireEvent.click(screen.getByText('pick-clara'));
    expect(screen.getByTestId('athlete').textContent).toBe('Clara');
    expect(screen.getByTestId('t1').textContent).toBe('true');
    expect(screen.getByTestId('t2').textContent).toBe('true');
    expect(screen.getByTestId('counter').textContent).toBe('2');

    // Increment Clara to 3, switch back to Anna -> Anna is still 6!
    fireEvent.click(screen.getByText('inc-counter'));
    expect(screen.getByTestId('counter').textContent).toBe('3');
    fireEvent.click(screen.getByText('pick-anna'));
    expect(screen.getByTestId('counter').textContent).toBe('6');
  });

  it('verifies leading-zero 4-digit Coach PINs, renders the 4th filled dot before committing, and rejects wrong codes', () => {
    vi.useFakeTimers();
    try {
      const state = buildCoachFixtureState();
      let verifiedCount = 0;
      const { container } = render(
        <Providers initial={state}>
          <GroupPinModal
            mode="verify"
            expectedPin="0420"
            onVerified={() => { verifiedCount += 1; }}
            onClose={() => {}}
          />
        </Providers>,
      );

      // Wrong PIN: 1234 — 4th dot must render filled immediately before the commit delay resolves
      for (const d of ['1', '2', '3', '4']) {
        fireEvent.click(screen.getByRole('button', { name: d }));
      }
      expect(screen.getByLabelText('4 / 4')).toBeTruthy();
      expect(verifiedCount).toBe(0);
      act(() => { vi.advanceTimersByTime(200); });
      expect(verifiedCount).toBe(0);
      expect(screen.getByRole('alert')).toBeTruthy();

      // Correct PIN with leading zero: 0420
      for (const d of ['0', '4', '2', '0']) {
        fireEvent.click(screen.getByRole('button', { name: d }));
      }
      expect(screen.getByLabelText('4 / 4')).toBeTruthy();
      act(() => { vi.advanceTimersByTime(200); });
      expect(verifiedCount).toBe(1);
      void container;
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces retry cooldown after 5 wrong PIN attempts and blocks keypad entry during cooldown', () => {
    vi.useFakeTimers();
    try {
      const state = buildCoachFixtureState();
      const settings = { pinHash: hashCoachPin('0420') };
      let verifiedCount = 0;
      render(
        <Providers initial={state}>
          <GroupPinModal
            mode="verify"
            settings={settings}
            onVerified={() => { verifiedCount += 1; }}
            onClose={() => {}}
          />
        </Providers>,
      );

      // 5 wrong attempts trigger 30s cooldown
      for (let attempt = 0; attempt < 5; attempt += 1) {
        for (const d of ['1', '2', '3', '4']) {
          fireEvent.click(screen.getByRole('button', { name: d }));
        }
        act(() => { vi.advanceTimersByTime(200); });
      }
      expect(screen.getByRole('alert').textContent).toMatch(/Too many wrong attempts/i);

      // Even entering the correct PIN while cooling down must NOT unlock
      for (const d of ['0', '4', '2', '0']) {
        fireEvent.click(screen.getByRole('button', { name: d }));
      }
      act(() => { vi.advanceTimersByTime(200); });
      expect(verifiedCount).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('walks through PIN + recovery question creation, verifies recovery answer, and supports emergency reset guard', async () => {
    vi.useFakeTimers();
    const state = buildCoachFixtureState();
    let created: { pin: string; recoveryQuestion: string; recoveryAnswer: string } | null = null;
    try {
      const { unmount } = render(
        <Providers initial={state}>
          <GroupPinModal
            mode="create"
            requireRecovery
            onCreatedWithRecovery={(res) => { created = res; }}
            onClose={() => {}}
          />
        </Providers>,
      );

      // Enter & confirm PIN 0420
      for (const d of ['0', '4', '2', '0']) fireEvent.click(screen.getByRole('button', { name: d }));
      act(() => { vi.advanceTimersByTime(200); });
      for (const d of ['0', '4', '2', '0']) fireEvent.click(screen.getByRole('button', { name: d }));
      act(() => { vi.advanceTimersByTime(200); });

      // Step 3: pick a preset question and type answer
      fireEvent.click(screen.getByRole('button', { name: /First gym where I coached/i }));
      fireEvent.change(screen.getByPlaceholderText(/Type your answer/i), { target: { value: 'Palestra Città' } });
      fireEvent.click(screen.getByRole('button', { name: /Save PIN & recovery/i }));
      expect(created).toEqual({
        pin: '0420',
        recoveryQuestion: 'First gym where I coached',
        recoveryAnswer: 'Palestra Città',
      });
      unmount();

      // Now test recovery modal: answer question (case/accent insensitive) -> set new PIN 9876
      const recoverySettings = {
        pinHash: hashCoachPin('0420'),
        recoveryQuestion: 'First gym where I coached',
        recoveryAnswerHash: hashRecoveryAnswer('Palestra Città'),
      };
      let recoveredPin = '';
      const r1 = render(
        <Providers initial={state}>
          <GroupPinRecoveryModal
            settings={recoverySettings}
            onRecovered={(pin) => { recoveredPin = pin; }}
            onEmergencyReset={async () => {}}
            onClose={() => {}}
          />
        </Providers>,
      );
      expect(screen.getByText('First gym where I coached')).toBeTruthy();
      fireEvent.change(screen.getByPlaceholderText(/Type your answer/i), { target: { value: 'palestra citta' } });
      fireEvent.click(screen.getByRole('button', { name: /Verify answer/i }));
      for (const d of ['9', '8', '7', '6']) fireEvent.click(screen.getByRole('button', { name: d }));
      act(() => { vi.advanceTimersByTime(200); });
      for (const d of ['9', '8', '7', '6']) fireEvent.click(screen.getByRole('button', { name: d }));
      act(() => { vi.advanceTimersByTime(200); });
      expect(recoveredPin).toBe('9876');
      r1.unmount();

      vi.useRealTimers();

      // Test emergency fallback: "Can't remember the answer?" -> Export backup button present & RESET keyword guards reset
      let resetCalled = 0;
      render(
        <Providers initial={state}>
          <GroupPinRecoveryModal
            settings={recoverySettings}
            onRecovered={() => {}}
            onEmergencyReset={async () => { resetCalled += 1; }}
            onClose={() => {}}
          />
        </Providers>,
      );
      fireEvent.click(screen.getByRole('button', { name: /Can’t remember the answer/i }));
      expect(screen.getByRole('button', { name: /Export backup/i })).toBeTruthy();
      const resetBtn = screen.getByRole('button', { name: /Reset app data/i }) as HTMLButtonElement;
      expect(resetBtn.disabled).toBe(true);
      fireEvent.change(screen.getByPlaceholderText('RESET'), { target: { value: 'reset' } });
      expect(resetBtn.disabled).toBe(false);
      fireEvent.click(resetBtn);
      await waitFor(() => {
        expect(resetCalled).toBe(1);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces read-only Apparatus lock, shows non-blocking Injury reminders, and keeps sidebar uncovered in Full widget view', async () => {
    const state = buildCoachFixtureState();

    function AutoLauncher() {
      const gm = useCoachGroupMode();
      return gm.groupModeActive ? (
        <CoachGroupModeShell />
      ) : (
        <button
          type="button"
          onClick={() =>
            gm.launchGroupMode({
              groupId: 'grp-1',
              pin: '0420',
              lockApparatusTab: true,
              keepScreenAwake: false,
              androidPinScreen: false,
            })
          }
        >
          start-session
        </button>
      );
    }

    render(
      <Providers initial={state}>
        <AutoLauncher />
      </Providers>,
    );

    fireEvent.click(screen.getByText('start-session'));

    // Non-blocking injury reminder for Anna renders on Training tab while Floor logging remains enabled on both tile + ActionDock
    expect(screen.getAllByText(/Left wrist soreness/i).length).toBeGreaterThan(0);
    const fxLogBtns = screen.getAllByRole('button', { name: /Log FX/i });
    expect(fxLogBtns.length).toBeGreaterThanOrEqual(2);
    for (const btn of fxLogBtns) {
      expect((btn as HTMLButtonElement).disabled).toBe(false);
    }

    // Open LogAttemptModal on FX -> injury reminder appears inside modal and logging is never disabled
    fireEvent.click(fxLogBtns[0]);
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });
    expect(screen.getAllByText(/Left wrist soreness/i).length).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    // Switch to Apparatus tab -> shows read-only lock banner and hides "+ New routine" dock
    fireEvent.click(screen.getByRole('button', { name: 'Apparatus' }));
    await waitFor(() => {
      expect(screen.getByText(/Read-only Apparatus/i)).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: /New routine/i })).toBeNull();

    // Open Music widget -> defaults to active group's floor music and offers queue picker
    fireEvent.click(screen.getByRole('button', { name: /Music \(shared\)/i }));
    expect(screen.getByText(/Floor Theme A/i)).toBeTruthy();

    // Expand Timer 1 to Full -> full overlay renders inside Zone 2 while left sidebar remains mounted & interactive!
    fireEvent.click(screen.getByRole('button', { name: /Timer 1 \(shared\)/i }));
    const fullBtns = screen.getAllByRole('button', { name: /Full view/i });
    fireEvent.click(fullBtns[fullBtns.length - 1]);
    expect(document.querySelector('[data-group-full-overlay]')).toBeTruthy();
    expect(document.querySelector('[data-group-sidebar="full"]')).toBeTruthy();
  });

  it('renders simplified Group Recap Matrix in Coach Stats without Check-in, % legend, or Active on tablet card, and opens inspect modal on tap', () => {
    const state = buildCoachFixtureState();
    render(
      <Providers initial={state}>
        <GroupRecapCard defaultGroupId="grp-1" />
      </Providers>,
    );

    expect(screen.getByText('Group Recap')).toBeTruthy();
    expect(screen.getByText(/Squad Hit Rate/i)).toBeTruthy();
    expect(screen.getByText(/Prep Completion/i)).toBeTruthy();
    expect(screen.getByText('Squad Avg')).toBeTruthy();
    expect(screen.queryByText(/Check-in/i)).toBeNull();
    expect(screen.queryByText(/Active on tablet/i)).toBeNull();

    // Tap Anna's FX cell (2/3) -> opens inspect modal showing her attempts
    const annaFxCell = screen.getByRole('button', { name: /Anna · Floor.*2\/3/i });
    fireEvent.click(annaFxCell);
    expect(screen.getByText(/Anna · Floor/i)).toBeTruthy();
    expect(screen.getAllByText('Floor Gold').length).toBeGreaterThan(0);
  });

  it('supports PIN-less launch/exit, Focus Mode page blocking, landscape sidebar collapse, and per-athlete tab/tile/modal preservation', async () => {
    const baseState = buildCoachFixtureState();
    const state: AppState = {
      ...baseState,
      settings: {
        ...baseState.settings,
        coach: {
          ...baseState.settings.coach!,
          groupMode: {
            lockApparatusTab: false,
            keepScreenAwake: false,
            androidPinScreen: false,
            lastGroupId: 'grp-1',
          },
        },
      },
    };

    function Launcher({ hideApparatusTab = false, hideStatsTab = false }: { hideApparatusTab?: boolean; hideStatsTab?: boolean }) {
      const gm = useCoachGroupMode();
      return gm.groupModeActive ? (
        <CoachGroupModeShell />
      ) : (
        <button
          type="button"
          onClick={() =>
            gm.launchGroupMode({
              groupId: 'grp-1',
              lockApparatusTab: false,
              hideApparatusTab,
              hideStatsTab,
              keepScreenAwake: false,
              androidPinScreen: false,
            })
          }
        >
          launch-pinless
        </button>
      );
    }

    const r1 = render(
      <Providers initial={state}>
        <Launcher />
      </Providers>,
    );

    // Launch without PIN
    fireEvent.click(screen.getByText('launch-pinless'));
    expect(document.querySelector('[data-group-sidebar="full"]')).toBeTruthy();

    // Collapse people selection sidebar in horizontal orientation & reopen it
    fireEvent.click(screen.getByRole('button', { name: /Collapse gymnast list/i }));
    expect(document.querySelector('[data-group-sidebar="full"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Expand gymnast list/i }));
    expect(document.querySelector('[data-group-sidebar="full"]')).toBeTruthy();

    // Expand Anna's Floor tile, open LogAttemptModal for Anna, then switch directly to Beatrice while modal is open
    const fxLogBtn = screen.getAllByRole('button', { name: /Log FX/i })[0];
    fireEvent.click(fxLogBtn);
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    // Switch to Zoe while Anna's modal is open (sidebar stays interactive!)
    const zoeBtn = document.querySelector<HTMLButtonElement>('[data-group-athlete-id="ath-zoe"]');
    expect(zoeBtn).toBeTruthy();
    fireEvent.click(zoeBtn!);

    // Zoe starts on Training with no open visible dialog
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    // Switch Zoe to Stats tab
    fireEvent.click(screen.getByRole('button', { name: 'Stats' }));

    // Switch back to Anna -> Anna's open modal is still open!
    const annaBtn = document.querySelector<HTMLButtonElement>('[data-group-athlete-id="ath-anna"]');
    expect(annaBtn).toBeTruthy();
    fireEvent.click(annaBtn!);
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    // Switch back to Zoe -> Zoe is still on Stats!
    fireEvent.click(zoeBtn!);
    await waitFor(() => {
      const statsTab = screen.getByRole('button', { name: 'Stats' });
      expect(statsTab.getAttribute('aria-current')).toBe('page');
    });

    // Exit Group Mode without PIN -> returns immediately with no PIN prompt
    fireEvent.click(screen.getByRole('button', { name: /Exit Group Mode/i }));
    expect(screen.getByText('launch-pinless')).toBeTruthy();
    r1.unmount();

    // Focus mode: hiding both Apparatus and Stats hides the nav pill completely
    render(
      <Providers initial={state}>
        <Launcher hideApparatusTab hideStatsTab />
      </Providers>,
    );
    fireEvent.click(screen.getByText('launch-pinless'));
    expect(document.querySelector('.kh-nav-pill')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Apparatus' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stats' })).toBeNull();
  });
});
