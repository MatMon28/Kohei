// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { resolveCoachActivity } from '../src/components/coach/CoachBlockTile';
import { CoachMusicView } from '../src/components/coach/CoachMusicView';
import { CoachPlacesManager } from '../src/components/coach/CoachPlacesManager';
import { CoachPlanDayEditor } from '../src/components/coach/CoachPlanDayEditor';
import { CoachScheduleWeekView } from '../src/components/coach/CoachScheduleWeekView';
import { CoachTrainingView } from '../src/components/coach/CoachTrainingView';
import { ConfirmHost } from '../src/components/common/Modal';
import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
import { MusicImportModal } from '../src/components/modals/MusicImportModal';
import { AppProvider, useApp } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { CoachMusicProvider } from '../src/context/CoachMusicContext';
import { CoachWidgetsProvider } from '../src/context/CoachWidgetsContext';
import { FocusProvider } from '../src/context/FocusContext';
import { en } from '../src/i18n/en';
import { COACH_WIDGETS_KEY } from '../src/storage/focusSession';
import { writeUiState } from '../src/storage/uiState';
import type { AppState, CoachGroup, CoachPlannedSession } from '../src/types';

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

describe('Coach & Music UI flows', () => {
  it('CoachScheduleWeekView passes Wednesday exact date on recurring Mon+Wed block click', () => {
    const group: CoachGroup = {
      id: 'g1',
      name: 'Squad A',
      discipline: 'MAG',
      categoryIds: [],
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
          name: 'PM',
          isRest: false,
          startTime: '16:00',
          endTime: '17:00',
          blocks: [
            {
              id: blockId,
              kind: 'APPARATUS' as const,
              activity,
              startTime: '16:00',
              endTime: '17:00',
              minutes: 60,
              splitBySubgroup: false,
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

  it('CoachPlanDayEditor deletes a block immediately without confirm and Undo restores it', () => {
    const group: CoachGroup = {
      id: 'g1',
      name: 'Squad A',
      discipline: 'MAG',
      categoryIds: [],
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
        name: 'PM',
        isRest: false,
        startTime: '16:00',
        endTime: '17:00',
        blocks: [
          {
            id: 'b1',
            kind: 'PREP',
            activity: 'conditioning',
            title: 'Tumbling Drill',
            startTime: '16:00',
            endTime: '17:00',
            minutes: 60,
            splitBySubgroup: false,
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

    expect(screen.getByText('Tumbling Drill').textContent).toBe('Tumbling Drill');
    const deleteBtns = screen.getAllByRole('button', { name: en.common.delete });
    const blockDeleteBtn = deleteBtns[deleteBtns.length - 1];
    fireEvent.click(blockDeleteBtn);

    expect(screen.queryByText(en.confirm.deleteTitle)).toBeNull();
    expect(screen.queryByText('Tumbling Drill')).toBeNull();

    const undoBtn = screen.getByRole('button', { name: en.common.undo });
    fireEvent.click(undoBtn);
    expect(screen.getByText('Tumbling Drill').textContent).toBe('Tumbling Drill');
  });

  it('CoachPlacesManager confirm-delete removes place and UndoRemovalNotice restores it', async () => {
    const state = makeCoachState({
      coachPlaces: [{ id: 'pl1', name: 'North Hall', tone: 'FX', order: 0, updatedAt: '2026-06-15T00:00:00Z' }],
    });

    renderWithCoachProviders(<CoachPlacesManager />, state);

    expect(screen.getByText('North Hall').textContent).toBe('North Hall');
    fireEvent.click(screen.getByRole('button', { name: en.common.delete }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: en.common.delete }));

    await waitFor(() => {
      expect(screen.queryByText('North Hall')).toBeNull();
    });

    const undoBtn = await screen.findByRole('button', { name: en.common.undo });
    fireEvent.click(undoBtn);
    expect(screen.getByText('North Hall').textContent).toBe('North Hall');
  });

  it('CoachMusicView AssignmentRow Archive button asks for confirmation before archiving and fuzzy search matches typos', async () => {
    const now = '2026-06-15T00:00:00Z';
    const state = makeCoachState({
      coachGroups: [
        {
          id: 'g1',
          name: 'Squad A',
          discipline: 'MAG',
          categoryIds: [],
          tone: 'FX',
          coachIds: [],
          subgroups: [],
          trainingDays: ['mon'],
          startTime: '16:00',
          endTime: '18:00',
          updatedAt: now,
        },
      ],
      coachAthletes: [
        {
          id: 'a1',
          name: 'Marco Rossi',
          discipline: 'MAG',
          groupIds: ['g1'],
          subgroupByGroup: {},
          skillsToLearn: [],
          notes: '',
          updatedAt: now,
        },
      ],
      coachMusicTracks: [
        {
          id: 't1',
          title: 'Bohemian Rhapsody',
          mimeType: 'audio/mpeg',
          durationSeconds: 120,
          sizeBytes: 1024,
          createdAt: now,
        },
      ],
      coachMusicAssignments: [
        {
          id: 'ma1',
          trackId: 't1',
          targetType: 'GYMNAST',
          targetId: 'a1',
          trimStartSec: 0,
          trimEndSec: 120,
          leadInSilenceSec: 0,
          isPrimary: true,
          order: 0,
          archived: false,
          addedAt: now,
        },
      ],
    });

    renderWithCoachProviders(<CoachMusicView />, state);

    const gymTile = document.getElementById('coach-music-gymnasts');
    expect(gymTile).not.toBeNull();
    const expandTileBtn = within(gymTile!).queryByRole('button', { expanded: false });
    if (expandTileBtn) fireEvent.click(expandTileBtn);

    const searchInput = screen.getByPlaceholderText(en.music.searchPlaceholder);
    fireEvent.change(searchInput, { target: { value: 'Bohemain' } });
    expect(screen.getAllByText('Bohemian Rhapsody').length).toBeGreaterThan(0);

    if (screen.queryAllByRole('button', { name: en.music.archive }).length === 0) {
      fireEvent.click(screen.getAllByText('Marco Rossi')[0]);
    }

    const archiveBtn = screen.getAllByRole('button', { name: en.music.archive })[0];
    fireEvent.click(archiveBtn);

    // Confirmation dialog appears; cancelling keeps the song active
    const cancelDialog = await screen.findByRole('dialog');
    expect(within(cancelDialog).getByText(en.music.archiveConfirmTitle)).toBeTruthy();
    fireEvent.click(within(cancelDialog).getByRole('button', { name: en.common.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Confirming archives the song
    fireEvent.click(screen.getAllByRole('button', { name: en.music.archive })[0]);
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: en.music.archive }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(screen.getAllByText(en.music.archivedCount.replace('{n}', '1')).length).toBeGreaterThan(0);
  });

  it('MusicImportModal allows creating a new gymnast inline and assigning the imported song to them', async () => {
    const now = '2026-06-15T00:00:00Z';
    const state = makeCoachState({
      coachGroups: [
        {
          id: 'g1',
          name: 'Squad A',
          discipline: 'WAG',
          categoryIds: [],
          tone: 'FX',
          coachIds: [],
          subgroups: [],
          trainingDays: ['mon'],
          startTime: '16:00',
          endTime: '18:00',
          updatedAt: now,
        },
      ],
    });
    const onClose = vi.fn();
    function Probe() {
      const app = useApp();
      return (
        <>
          <div data-testid="athletes-json">{JSON.stringify(app.state.coachAthletes)}</div>
          <div data-testid="assignments-json">{JSON.stringify(app.state.coachMusicAssignments)}</div>
          <MusicImportModal
            initialItems={[
              {
                tempId: 'tmp-1',
                filename: 'floor-song.mp3',
                title: 'Floor Song',
                mimeType: 'audio/mpeg',
                sizeBytes: 1024,
                durationSeconds: 90,
                assignMode: 'gymnast',
                groupId: '',
                groupExplicitlySet: false,
                athleteId: '',
                prepPlanId: '',
              },
            ]}
            onClose={onClose}
          />
        </>
      );
    }

    renderWithCoachProviders(<Probe />, state);

    fireEvent.click(screen.getByRole('button', { name: en.music.newGymnast }));
    fireEvent.change(screen.getByPlaceholderText(en.music.newGymnastNamePlaceholder), {
      target: { value: 'Sofia Bianchi' },
    });
    fireEvent.click(screen.getByRole('button', { name: en.music.createAndAssign }));

    // Save import
    fireEvent.click(screen.getByRole('button', { name: en.music.saveImport.replace('{n}', '1') }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const athletes = JSON.parse(screen.getByTestId('athletes-json').textContent || '[]');
    const assignments = JSON.parse(screen.getByTestId('assignments-json').textContent || '[]');
    expect(athletes).toHaveLength(1);
    expect(athletes[0].name).toBe('Sofia Bianchi');
    expect(assignments).toHaveLength(1);
    expect(assignments[0].targetType).toBe('GYMNAST');
    expect(assignments[0].targetId).toBe(athletes[0].id);
  });

  it('AppProvider always opens on the main tab even if another tab was previously stored in uiState', () => {
    writeUiState({ activeTab: 'stats' });
    function TabProbe() {
      const { activeTab } = useApp();
      return <div data-testid="active-tab">{activeTab}</div>;
    }
    renderWithCoachProviders(<TabProbe />, makeCoachState());
    expect(screen.getByTestId('active-tab').textContent).toBe('training');
  });

  it('CoachTrainingView Widgets Picker shows SUM counter badge total (25, not 0)', () => {
    localStorage.setItem(
      COACH_WIDGETS_KEY,
      JSON.stringify({
        counter: {
          mode: 'SUM',
          count: 0,
          entries: [
            { id: 'e1', value: 10 },
            { id: 'e2', value: 15 },
          ],
          note: '',
        },
      }),
    );

    renderWithCoachProviders(<CoachTrainingView />, makeCoachState());

    const moreWidgetsBtn = screen.getByRole('button', { name: new RegExp(en.coach.widgets.moreWidgets, 'i') });
    fireEvent.click(moreWidgetsBtn);

    const counterRow = screen.getByRole('menuitem', { name: new RegExp(en.focus.counterTitle, 'i') });
    expect(within(counterRow).getByText('25').textContent).toBe('25');
    expect(within(counterRow).queryByText('0')).toBeNull();
  });
});
