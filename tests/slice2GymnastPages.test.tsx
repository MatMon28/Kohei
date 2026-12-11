// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DateRangePills } from '../src/components/common/DateRangePills';
import { PeriodNavigator } from '../src/components/common/PeriodNavigator';
import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
import { EventScoreGrid } from '../src/components/competition/EventScoreGrid';
import { PlanApparatusBlockBody } from '../src/components/plan/PlanApparatusBlockBody';
import { PlanDayEditor } from '../src/components/plan/PlanDayEditor';
import { PrepLogCard } from '../src/components/prep/PrepLogCard';
import { RoutinesView } from '../src/components/routines/RoutinesView';
import { DailyLogEditor } from '../src/components/training/DailyLogEditor';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { en } from '../src/i18n/en';
import type { Apparatus, AppState, PlannedBlock, PlannedSession, PrepLog, Skill } from '../src/types';
import { formatDay } from '../src/utils/dates';
import { dismissRemoval, getRemovals } from '../src/utils/undoRemoval';

const clearRemovals = () => {
  for (const r of getRemovals()) dismissRemoval(r.id);
};

function makeBaseState(overrides: Partial<AppState> = {}): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'p1',
      role: 'GYMNAST',
      name: 'Kohei',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    ...overrides,
  };
}

function renderWithProviders(ui: ReactNode, state: AppState = makeBaseState()) {
  return render(
    <AppProvider initial={state}>
      <FocusProvider>
        {ui}
        <UndoRemovalNotice />
      </FocusProvider>
    </AppProvider>,
  );
}

describe('Slice 2 Gymnast Pages regression suite', () => {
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

  it('1. DateRangePills renders 2 tappable buttons in a 2-col grid, opens MonthCalendarModal, picks a day, and supports Clear', () => {
    const onFromChange = vi.fn();
    const onToChange = vi.fn();
    const { container } = renderWithProviders(
      <DateRangePills
        from="2026-06-10"
        to="2026-06-20"
        fromLabel="From"
        toLabel="To"
        onFromChange={onFromChange}
        onToChange={onToChange}
        clearable
      />,
    );

    expect(container.querySelector('input[type="date"]')).toBeNull();
    const grid = container.firstElementChild as HTMLElement;
    expect(grid.className).toContain('grid-cols-2');
    const buttons = within(grid).getAllByRole('button');
    expect(buttons).toHaveLength(2);

    // Open "From" calendar modal and select June 12
    fireEvent.click(buttons[0]);
    const day12Btn = screen.getByRole('button', { name: formatDay('2026-06-12', 'en') });
    fireEvent.click(day12Btn);
    expect(onFromChange).toHaveBeenCalledWith('2026-06-12');

    // Open "To" calendar modal and click Clear
    fireEvent.click(buttons[1]);
    const clearBtn = screen.getByRole('button', { name: en.common.clear });
    fireEvent.click(clearBtn);
    expect(onToChange).toHaveBeenCalledWith('');
  });

  it('2. PeriodNavigator renders prev/next buttons with title, center pill, and ReturnToTodayButton when showReturn is true', () => {
    const onStep = vi.fn();
    const onPick = vi.fn();
    const onReturn = vi.fn();

    renderWithProviders(
      <PeriodNavigator
        periodKey="2026-06-15"
        label="Mon, Jun 15"
        pickLabel="Choose a day"
        prevLabel="Previous day"
        nextLabel="Next day"
        onStep={onStep}
        onPick={onPick}
        showReturn
        returnLabel="Go to today"
        onReturn={onReturn}
      />,
    );

    const prevBtn = screen.getByRole('button', { name: 'Previous day' });
    const nextBtn = screen.getByRole('button', { name: 'Next day' });
    const pickBtn = screen.getByRole('button', { name: 'Choose a day' });
    const returnBtn = screen.getByRole('button', { name: 'Go to today' });

    expect(prevBtn.getAttribute('title')).toBe('Previous day');
    expect(nextBtn.getAttribute('title')).toBe('Next day');
    expect(within(pickBtn).getByText('Mon, Jun 15')).toBeTruthy();

    fireEvent.click(prevBtn);
    expect(onStep).toHaveBeenCalledWith(-1);
    fireEvent.click(nextBtn);
    expect(onStep).toHaveBeenCalledWith(1);
    fireEvent.click(pickBtn);
    expect(onPick).toHaveBeenCalledTimes(1);
    fireEvent.click(returnBtn);
    expect(onReturn).toHaveBeenCalledTimes(1);
  });

  it('3. PrepLogCard deletes immediately with UndoRemovalNotice and places Maximize2 left and Edit/Delete right when expanded', () => {
    const log: PrepLog = {
      id: 'pl-1',
      categoryId: 'strength',
      title: 'Core Circuit',
      mode: 'SIMPLE',
      loggedAt: '2026-06-15T10:00:00.000Z',
      items: [{ id: 'i1', name: 'Hollow Hold', reps: 10 }],
      notes: 'Keep lower back pressed',
    };
    const state = makeBaseState({ prepLogs: [log] });
    renderWithProviders(<PrepLogCard log={log} />, state);

    // Expand the card
    const expandBtn = screen.getByRole('button', { name: /Core Circuit/i });
    fireEvent.click(expandBtn);

    const fullscreenBtn = screen.getByRole('button', { name: en.prep.expandList });
    const editBtn = screen.getByRole('button', { name: en.common.edit });
    const deleteBtn = screen.getByRole('button', { name: en.common.delete });

    // Footer layout: Maximize2 on left, Edit + Delete grouped on right
    const footer = fullscreenBtn.parentElement as HTMLElement;
    expect(footer.className).toContain('justify-between');
    expect(footer.firstElementChild).toBe(fullscreenBtn);
    expect(editBtn.parentElement).toBe(deleteBtn.parentElement);
    expect(editBtn.parentElement?.parentElement).toBe(footer);

    // Delete removes immediately (no confirm dialog) and shows Undo toast
    fireEvent.click(deleteBtn);
    expect(screen.queryByText(en.confirm.deleteTitle)).toBeNull();
    expect(screen.getByRole('button', { name: en.common.undo })).toBeTruthy();
  });

  it('4. RoutinesView History renders expanded day headings, expanded apparatus groups, and collapsible target rows', () => {
    const state = makeBaseState({
      routines: [
        {
          id: 'r1',
          name: 'Floor Routine A',
          discipline: 'MAG',
          apparatus: 'FX',
          slots: [],
          updatedAt: '2026-06-15T00:00:00.000Z',
        },
      ],
      routineAttempts: [
        {
          id: 'a1',
          routineId: 'r1',
          routineType: 'FULL',
          apparatus: 'FX',
          date: '2026-06-15',
          loggedAt: '2026-06-15T10:00:00.000Z',
          nailed: true,
        },
      ],
    });

    renderWithProviders(<RoutinesView />, state);

    // Switch to History subtab
    fireEvent.click(screen.getByRole('button', { name: en.routinesTab.subHistory }));

    // Day heading is directly visible (not a collapsed ExpandRow)
    const dayHeading = screen.getByText(formatDay('2026-06-15', 'en'));
    expect(dayHeading.closest('button')).toBeNull();

    // Apparatus group is directly expanded, showing the collapsible routine ExpandRow inside
    const targetRowBtn = screen.getByRole('button', { name: /Floor Routine A/i });
    expect(targetRowBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(targetRowBtn);
    expect(targetRowBtn.getAttribute('aria-expanded')).toBe('true');
  });

  it('5. PlanApparatusBlockBody uses ChipChoice for environment and DurationKeypadModal, and PlanDayEditor offers Undo when deleting a block', () => {
    const block: Extract<PlannedBlock, { kind: 'APPARATUS' }> = {
      id: 'b1',
      kind: 'APPARATUS',
      apparatus: 'FX',
      minutes: 30,
      routines: [],
      skills: [
        {
          id: 'sk1',
          label: 'Double Back',
          target: 3,
          countMode: 'ATTEMPTS',
          isGeneric: true,
          environmentTag: 'COMP_SURFACE',
        },
      ],
    };

    const onChangeBlock = vi.fn();
    const { unmount } = renderWithProviders(
      <PlanApparatusBlockBody
        block={block}
        onChange={onChangeBlock}
        onDelete={vi.fn()}
      />,
    );

    // ChipChoice for environment (no <select>)
    expect(document.querySelector('select')).toBeNull();
    const envGroup = screen.getByRole('group', { name: en.env.title });
    const pitChip = within(envGroup).getByRole('button', { name: en.env.FOAM_PIT, exact: true });
    fireEvent.click(pitChip);
    expect(onChangeBlock).toHaveBeenCalledWith(expect.objectContaining({
      skills: [expect.objectContaining({ environmentTag: 'FOAM_PIT' })],
    }));

    // Tapping duration value opens DurationKeypadModal
    const durationBtn = screen.getByRole('button', { name: 'Floor Planned time' });
    fireEvent.click(durationBtn);
    expect(screen.getByRole('dialog')).toBeTruthy();

    unmount();
    cleanup();

    // PlanDayEditor offers Undo toast when deleting an unmodified block via apparatus chip
    const sessions: PlannedSession[] = [
      {
        id: 's1',
        name: 'Morning',
        durationMinutes: 30,
        blocks: [
          {
            id: 'b-unmod',
            kind: 'APPARATUS',
            apparatus: 'FX',
            minutes: 30,
            routines: [],
            skills: [],
          },
        ],
      },
    ];
    const onSessionsChange = vi.fn();
    renderWithProviders(
      <PlanDayEditor
        sessions={sessions}
        defaultSessionMinutes={90}
        onChange={onSessionsChange}
        expandedBlockId={null}
        onToggleBlock={vi.fn()}
        onExpandBlock={vi.fn()}
      />,
    );

    const fxChip = screen.getByRole('button', { name: 'Floor' });
    fireEvent.click(fxChip);
    expect(onSessionsChange).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: en.common.undo })).toBeTruthy();
  });

  it('6. EventScoreGrid expanded scorecard does not nest ul or p inside button, and clicking header collapses it', () => {
    const onToggleApparatus = vi.fn();
    const events = [
      {
        apparatus: 'VT' as Apparatus,
        dScore: 4.8,
        eScore: 8.9,
        neutralDeduction: 0,
        finalScore: 13.7,
        fallCount: 0,
        notes: 'Clean stick',
        skillOverrides: [
          { slotId: 'slot-1', skillId: 'sk-1', status: 'CREDITED' as const },
        ],
      },
    ];
    const skill: Skill = {
      id: 'sk-1',
      code: '101',
      discipline: 'MAG',
      apparatus: 'VT',
      name: { en: 'Kasamatsu', it: 'Kasamatsu' },
      group: '1',
      dv: 4.8,
    };

    const { container } = renderWithProviders(
      <EventScoreGrid
        events={events}
        pbApparatusSet={new Set()}
        meetExpanded={false}
        expandedApparatus="VT"
        onToggleApparatus={onToggleApparatus}
        routines={[]}
        profile={null}
        lang="en"
        t={en}
        code={(ap) => ap}
        apparatusName={(ap) => ap}
        skillName={(s) => s.name.en}
        resolveSkill={(id) => (id === 'sk-1' ? skill : undefined)}
      />,
    );

    expect(container.querySelector('button ul')).toBeNull();
    expect(container.querySelector('button p')).toBeNull();
    expect(screen.getByText('Kasamatsu')).toBeTruthy();
    expect(screen.getByText('Clean stick')).toBeTruthy();

    const headerBtn = screen.getByRole('button', { expanded: true });
    fireEvent.click(headerBtn);
    expect(onToggleApparatus).toHaveBeenCalledWith('VT');
  });

  it('7. DailyLogEditor total duration keypad accepts up to 600 min (10h) and per-apparatus duration opens DurationKeypadModal', () => {
    const date = '2026-06-15';
    const state = makeBaseState({
      dayMeta: [
        {
          date,
          totalDurationMinutes: 90,
          apparatusDurations: { FX: 30 },
        },
      ],
    });

    renderWithProviders(<DailyLogEditor date={date} />, state);

    // Open total duration keypad and enter 10h 00m (600 min)
    fireEvent.click(screen.getByRole('button', { name: en.daily.totalDuration }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: '1' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '0' }));
    fireEvent.click(within(dialog).getByRole('button', { name: en.common.next }));
    fireEvent.click(within(dialog).getAllByRole('button', { name: en.common.done })[0]);

    expect(screen.getByRole('button', { name: en.daily.totalDuration }).textContent).toContain('10h');

    // Expand per-apparatus section and open FX DurationKeypadModal
    fireEvent.click(screen.getByRole('button', { name: new RegExp(en.daily.perApparatus, 'i') }));
    fireEvent.click(screen.getByRole('button', { name: 'Floor' }));
    const apDialog = screen.getByRole('dialog');
    expect(within(apDialog).getByText('Floor')).toBeTruthy();
  });
});
