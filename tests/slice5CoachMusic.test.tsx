// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveCoachActivity } from '../src/components/coach/CoachBlockTile';
import { CoachMusicView } from '../src/components/coach/CoachMusicView';
import { CoachPlacesManager } from '../src/components/coach/CoachPlacesManager';
import { CoachPlanDayEditor } from '../src/components/coach/CoachPlanDayEditor';
import { CoachScheduleWeekView } from '../src/components/coach/CoachScheduleWeekView';
import { CoachStatsView } from '../src/components/coach/CoachStatsView';
import { CoachTrainingView } from '../src/components/coach/CoachTrainingView';
import { AthleteProfileModal } from '../src/components/coach/modals/AthleteProfileModal';
import { CoachBlockModal } from '../src/components/coach/modals/CoachBlockModal';
import { CoachGroupModal } from '../src/components/coach/modals/CoachGroupModal';
import { CoachInjuryModal } from '../src/components/coach/modals/CoachInjuryModal';
import { ConfirmHost } from '../src/components/common/Modal';
import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
import { AddSongToFolderModal } from '../src/components/modals/AddSongToFolderModal';
import { CopyMusicModal } from '../src/components/modals/CopyMusicModal';
import { MusicImportModal } from '../src/components/modals/MusicImportModal';
import { NewFolderModal } from '../src/components/modals/NewFolderModal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { CoachMusicProvider } from '../src/context/CoachMusicContext';
import { CoachWidgetsProvider } from '../src/context/CoachWidgetsContext';
import { FocusProvider } from '../src/context/FocusContext';
import { en } from '../src/i18n/en';
import { COACH_WIDGETS_KEY } from '../src/storage/focusSession';
import type { AppState, CoachGroup, CoachPlannedSession } from '../src/types';
import { dismissRemoval, getRemovals } from '../src/utils/undoRemoval';

const clearRemovals = () => {
  for (const r of getRemovals()) dismissRemoval(r.id);
};

function makeCoachState(overrides: Partial<AppState> = {}): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'coach-prof',
      role: 'COACH',
      name: 'Coach Kohei',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    ...overrides,
  };
}

function renderWithCoachProviders(ui: ReactNode, state: AppState = makeCoachState()) {
  return render(
    <AppProvider initial={state}>
      <FocusProvider>
        <CoachWidgetsProvider>
          <CoachMusicProvider>
            {ui}
            <ConfirmHost />
            <UndoRemovalNotice />
          </CoachMusicProvider>
        </CoachWidgetsProvider>
      </FocusProvider>
    </AppProvider>,
  );
}

describe('Slice 5 Coach & Music regression suite', () => {
  beforeEach(() => {
    localStorage.clear();
    clearRemovals();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    clearRemovals();
    cleanup();
    vi.restoreAllMocks();
  });

  it('1. Zero native <select> or <input type="date"> in Coach/Music editors & modals', () => {
    const group: CoachGroup = {
      id: 'g1',
      name: 'Squad A',
      discipline: 'MAG',
      tone: 'FX',
      coachIds: ['p1'],
      subgroups: [],
      trainingDays: ['mon', 'wed'],
      startTime: '16:00',
      endTime: '18:00',
      updatedAt: '2026-06-15T00:00:00Z',
    };
    const state = makeCoachState({
      coachPeople: [{ id: 'p1', name: 'Coach One', tone: 'FX', active: true, updatedAt: '2026-06-15T00:00:00Z' }],
      coachPlaces: [{ id: 'pl1', name: 'Main Gym', tone: 'FX', order: 0, updatedAt: '2026-06-15T00:00:00Z' }],
      coachGroups: [group],
      coachAthletes: [
        {
          id: 'a1',
          name: 'Alex',
          discipline: 'MAG',
          groupIds: ['g1'],
          subgroupByGroup: {},
          skillsToLearn: [],
          active: true,
          updatedAt: '2026-06-15T00:00:00Z',
        },
      ],
      coachMusicTracks: [
        {
          id: 't1',
          title: 'Floor Waltz',
          filename: 'floor-waltz.mp3',
          mimeType: 'audio/mpeg',
          durationSeconds: 90,
          trimStartSec: 0,
          trimEndSec: 90,
          leadInSilenceSec: 0,
          createdAt: '2026-06-15T00:00:00Z',
          updatedAt: '2026-06-15T00:00:00Z',
        },
      ],
      coachMusicFolders: [{ id: 'f1', name: 'Meet Mix', createdAt: '2026-06-15T00:00:00Z' }],
      coachMusicAssignments: [
        {
          id: 'ma1',
          trackId: 't1',
          targetType: 'GYMNAST',
          targetId: 'a1',
          isPrimary: true,
          order: 0,
          archived: false,
          assignedAt: '2026-06-15T00:00:00Z',
        },
      ],
    });

    const noop = () => undefined;
    const views: Array<{ name: string; element: ReactNode }> = [
      {
        name: 'CoachPlanDayEditor',
        element: (
          <CoachPlanDayEditor
            group={group}
            date="2026-06-15"
            sessions={[]}
            isOverride={false}
            expandedBlockId={null}
            onToggleBlock={noop}
            onExpandBlock={noop}
            onSaveSessions={noop}
            onResetToRecurring={noop}
            onApplyToRecurring={noop}
            onOpenBlockModal={noop}
          />
        ),
      },
      { name: 'CoachStatsView', element: <CoachStatsView /> },
      { name: 'CoachBlockModal', element: <CoachBlockModal groupId="g1" date="2026-06-15" onClose={noop} /> },
      { name: 'CoachInjuryModal', element: <CoachInjuryModal athleteId="a1" onClose={noop} /> },
      { name: 'AthleteProfileModal', element: <AthleteProfileModal athleteId="a1" onClose={noop} /> },
      { name: 'CoachGroupModal', element: <CoachGroupModal groupId="g1" onClose={noop} /> },
      { name: 'CopyMusicModal', element: <CopyMusicModal sourceAssignmentId="ma1" onClose={noop} /> },
      { name: 'AddSongToFolderModal', element: <AddSongToFolderModal targetType="FOLDER" targetId="f1" onClose={noop} /> },
      { name: 'NewFolderModal', element: <NewFolderModal onClose={noop} /> },
      {
        name: 'MusicImportModal',
        element: (
          <MusicImportModal
            initialItems={[
              {
                tempId: 'tmp1',
                filename: 'song.mp3',
                title: 'Song',
                mimeType: 'audio/mpeg',
                sizeBytes: 1024,
                durationSeconds: 60,
                assignMode: 'GYMNAST',
                groupId: 'g1',
                targetId: 'a1',
              },
            ]}
            onClose={noop}
          />
        ),
      },
    ];

    for (const view of views) {
      const { container } = renderWithCoachProviders(view.element, state);
      expect(container.querySelector('select'), `${view.name} container <select>`).toBeNull();
      expect(container.querySelector('input[type="date"]'), `${view.name} container input[type="date"]`).toBeNull();
      expect(document.body.querySelector('select'), `${view.name} document.body <select>`).toBeNull();
      expect(document.body.querySelector('input[type="date"]'), `${view.name} document.body input[type="date"]`).toBeNull();
      cleanup();
    }
  });

  it('2. CoachScheduleWeekView passes Wednesday exact date on recurring Mon+Wed block click', () => {
    const group: CoachGroup = {
      id: 'g1',
      name: 'Squad A',
      discipline: 'MAG',
      tone: 'FX',
      coachIds: [],
      subgroups: [],
      trainingDays: ['mon', 'wed'],
      startTime: '16:00',
      endTime: '18:00',
      updatedAt: '2026-06-15T00:00:00Z',
    };
    const makeRecPlan = (weekday: 'mon' | 'wed', blockId: string, activity: 'FX' | 'PH') => ({
      id: `g1:${weekday}`,
      groupId: 'g1',
      weekday,
      isRest: false,
      sessions: [
        {
          id: `s-${weekday}`,
          groupId: 'g1',
          startTime: '16:00',
          endTime: '17:00',
          blocks: [
            {
              id: blockId,
              kind: 'APPARATUS' as const,
              activity,
              startTime: '16:00',
              endTime: '17:00',
            },
          ],
        },
      ],
      updatedAt: '2026-06-15T00:00:00Z',
    });

    const state = makeCoachState({
      coachGroups: [group],
      coachRecurringPlans: [
        makeRecPlan('mon', 'b-mon', 'FX'),
        makeRecPlan('wed', 'b-wed', 'PH'),
      ],
    });

    const onOpenBlockDetail = vi.fn();
    renderWithCoachProviders(
      <CoachScheduleWeekView
        weekStart="2026-06-15"
        groups={[group]}
        layoutMode="TIMELINE"
        placeIds={[]}
        coachIds={[]}
        onSelectDay={vi.fn()}
        onOpenBlockDetail={onOpenBlockDetail}
        onAddBlock={vi.fn()}
      />,
      state,
    );

    const wedBlock = screen.getByRole('button', { name: /PH 16:00–17:00/i });
    expect(wedBlock.closest('[data-no-swipe]')).toBeNull();
    fireEvent.click(wedBlock);
    expect(onOpenBlockDetail).toHaveBeenCalledTimes(1);
    expect(onOpenBlockDetail.mock.calls[0][0].date).toBe('2026-06-17');
    expect(onOpenBlockDetail.mock.calls[0][0].block.id).toBe('b-wed');
    expect(resolveCoachActivity('APPARATUS', 'PH', undefined, new Map(), (ap) => ap, 'en')).toEqual({
      tone: 'PH',
      label: 'PH',
      cat: undefined,
    });
  });

  it('3. CoachPlanDayEditor deletes a block immediately without confirm and Undo restores it', () => {
    const group: CoachGroup = {
      id: 'g1',
      name: 'Squad A',
      discipline: 'MAG',
      tone: 'FX',
      coachIds: [],
      subgroups: [],
      trainingDays: ['mon'],
      startTime: '16:00',
      endTime: '18:00',
      updatedAt: '2026-06-15T00:00:00Z',
    };
    const initialSessions: CoachPlannedSession[] = [
      {
        id: 's1',
        groupId: 'g1',
        startTime: '16:00',
        endTime: '17:00',
        blocks: [
          {
            id: 'b1',
            kind: 'CUSTOM',
            title: 'Tumbling Drill',
            startTime: '16:00',
            endTime: '17:00',
          },
        ],
      },
    ];

    function Harness() {
      const [sessions, setSessions] = useState<CoachPlannedSession[]>(initialSessions);
      const [expandedId, setExpandedId] = useState<string | null>('b1');
      return (
        <CoachPlanDayEditor
          group={group}
          date="2026-06-15"
          sessions={sessions}
          isOverride={false}
          expandedBlockId={expandedId}
          onToggleBlock={(id) => setExpandedId((cur) => (cur === id ? null : id))}
          onExpandBlock={setExpandedId}
          onSaveSessions={setSessions}
          onResetToRecurring={vi.fn()}
          onApplyToRecurring={vi.fn()}
          onOpenBlockModal={vi.fn()}
        />
      );
    }

    renderWithCoachProviders(<Harness />, makeCoachState({ coachGroups: [group] }));

    expect(screen.getByText('Tumbling Drill')).toBeTruthy();
    const deleteBtns = screen.getAllByRole('button', { name: en.common.delete });
    // Session delete button is first (on header); block delete button is inside the expanded block
    const blockDeleteBtn = deleteBtns[deleteBtns.length - 1];
    fireEvent.click(blockDeleteBtn);

    expect(screen.queryByText(en.confirm.deleteTitle)).toBeNull();
    expect(screen.queryByText('Tumbling Drill')).toBeNull();

    const undoBtn = screen.getByRole('button', { name: en.common.undo });
    fireEvent.click(undoBtn);
    expect(screen.getByText('Tumbling Drill')).toBeTruthy();
  });

  it('4. CoachPlacesManager confirm-delete removes place and UndoRemovalNotice restores it', async () => {
    const state = makeCoachState({
      coachPlaces: [{ id: 'pl1', name: 'North Hall', tone: 'FX', order: 0, updatedAt: '2026-06-15T00:00:00Z' }],
    });

    renderWithCoachProviders(<CoachPlacesManager />, state);

    expect(screen.getByText('North Hall')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.common.delete }));

    // Confirm modal appears
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: en.common.delete }));

    await waitFor(() => {
      expect(screen.queryByText('North Hall')).toBeNull();
    });

    const undoBtn = await screen.findByRole('button', { name: en.common.undo });
    fireEvent.click(undoBtn);
    expect(screen.getByText('North Hall')).toBeTruthy();
  });

  it('5. CoachMusicView AssignmentRow Archive button toggles archived directly and fuzzy search matches typos', () => {
    const state = makeCoachState({
      coachGroups: [
        {
          id: 'g1',
          name: 'Squad A',
          discipline: 'MAG',
          tone: 'FX',
          coachIds: [],
          subgroups: [],
          trainingDays: ['mon'],
          startTime: '16:00',
          endTime: '18:00',
          updatedAt: '2026-06-15T00:00:00Z',
        },
      ],
      coachAthletes: [
        {
          id: 'a1',
          name: 'Marco Rossi',
          discipline: 'MAG',
          groupIds: ['g1'],
          subgroupByGroup: {},
          active: true,
          updatedAt: '2026-06-15T00:00:00Z',
        },
      ],
      coachMusicTracks: [
        {
          id: 't1',
          title: 'Bohemian Rhapsody',
          filename: 'bohemian.mp3',
          mimeType: 'audio/mpeg',
          durationSeconds: 120,
          trimStartSec: 0,
          trimEndSec: 120,
          leadInSilenceSec: 0,
          createdAt: '2026-06-15T00:00:00Z',
          updatedAt: '2026-06-15T00:00:00Z',
        },
      ],
      coachMusicAssignments: [
        {
          id: 'ma1',
          trackId: 't1',
          targetType: 'GYMNAST',
          targetId: 'a1',
          isPrimary: true,
          order: 0,
          archived: false,
          assignedAt: '2026-06-15T00:00:00Z',
        },
      ],
    });

    renderWithCoachProviders(<CoachMusicView />, state);

    // Expand the Gymnasts StoredTile first if collapsed
    const gymTile = document.getElementById('coach-music-gymnasts');
    expect(gymTile).toBeTruthy();
    const expandTileBtn = within(gymTile!).queryByRole('button', { expanded: false });
    if (expandTileBtn) fireEvent.click(expandTileBtn);

    // Fuzzy search with a minor typo ("Bohemain") should match "Bohemian Rhapsody"
    const searchInput = screen.getByPlaceholderText(en.music.searchPlaceholder);
    fireEvent.change(searchInput, { target: { value: 'Bohemain' } });

    expect(screen.getAllByText('Bohemian Rhapsody').length).toBeGreaterThan(0);

    // Expand athlete row if AssignmentRow isn't already visible
    if (screen.queryAllByRole('button', { name: en.music.archive }).length === 0) {
      fireEvent.click(screen.getAllByText('Marco Rossi')[0]);
    }

    const archiveBtn = screen.getAllByRole('button', { name: en.music.archive })[0];
    expect(archiveBtn.className).toContain('kh-mini-btn');
    fireEvent.click(archiveBtn);

    // Confirm dialog should NOT appear; item is archived immediately
    expect(screen.queryByText(en.confirm.deleteTitle)).toBeNull();
    // Clear search so archived-only gymnast entry remains visible, then verify Archived (1) strip
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(screen.getAllByText(en.music.archivedCount.replace('{n}', '1')).length).toBeGreaterThan(0);
  });

  it('6. CoachTrainingView Widgets Picker shows SUM counter badge total (25, not 0)', () => {
    localStorage.setItem(
      COACH_WIDGETS_KEY,
      JSON.stringify({
        counter: {
          mode: 'SUM',
          count: 0,
          entries: [
            { id: 'e1', value: 10, createdAt: '2026-06-15T10:00:00Z' },
            { id: 'e2', value: 15, createdAt: '2026-06-15T10:05:00Z' },
          ],
          note: '',
        },
      }),
    );

    renderWithCoachProviders(<CoachTrainingView />, makeCoachState());

    const moreWidgetsBtn = screen.getByRole('button', { name: new RegExp(en.coach.widgets.moreWidgets, 'i') });
    fireEvent.click(moreWidgetsBtn);

    const counterRow = screen.getByRole('menuitem', { name: new RegExp(en.focus.counterTitle, 'i') });
    expect(within(counterRow).getByText('25')).toBeTruthy();
    expect(within(counterRow).queryByText('0')).toBeNull();
  });
});
