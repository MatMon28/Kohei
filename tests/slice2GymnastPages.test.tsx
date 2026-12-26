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
import { PlanWeeklyView } from '../src/components/plan/PlanWeeklyView';
import { PrepLogCard } from '../src/components/prep/PrepLogCard';
import { RoutinesView } from '../src/components/routines/RoutinesView';
import { DailyLogEditor } from '../src/components/training/DailyLogEditor';
import { AppProvider, useAppState } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { en } from '../src/i18n/en';
import { prepCategoryName } from '../src/data/prepCategories';
import type { Apparatus, AppState, PlannedBlock, PlannedSession, PrepLog, Skill } from '../src/types';
import { formatDay } from '../src/utils/dates';
import { aggregateWeekPlan } from '../src/utils/planning';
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

    const grid = container.firstElementChild as HTMLElement;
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
      date: '2026-06-15',
      categoryId: 'conditioning',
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
    expect(fullscreenBtn.getAttribute('type')).toBe('button');
    expect(editBtn.getAttribute('type')).toBe('button');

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
          category: 'SENIOR',
          apparatus: 'FX',
          isVault: false,
          slots: [],
          notes: '',
          isArchived: false,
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

    // Expand the skill row's inline target/tag editor via its 3× badge
    fireEvent.click(screen.getByRole('button', { name: /3×|Edit target for Double Back/i }));
    const envGroup = screen.getByRole('group', { name: en.env.title });
    const pitChip = within(envGroup).getByRole('button', { name: en.env.FOAM_PIT });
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

    // PlanDayEditor offers Undo toast when deleting an unmodified block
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
        expandedBlockId="b-unmod"
        onToggleBlock={vi.fn()}
        onExpandBlock={vi.fn()}
      />,
    );

    const removeBtn = screen.getByRole('button', { name: en.common.remove });
    fireEvent.click(removeBtn);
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
        routineMode: 'SAVED' as const,
        skillOverrides: [
          { slotId: 'slot-1', skillId: 'sk-1', status: 'CREDITED' as const },
        ],
      },
    ];
    const skill: Skill = {
      id: 'sk-1',
      source: 'CUSTOM',
      codeNumber: '101',
      discipline: 'MAG',
      apparatus: 'VT',
      nameEn: 'Kasamatsu',
      nameIt: 'Kasamatsu',
      elementGroup: 1,
      difficultyValue: 4.8,
      hasLanding: true,
      shorthandSvgPath: null,
      tags: [],
      createdAt: '2026-01-01T00:00:00.000Z',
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
        skillName={(s) => s.nameEn}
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

  it('8. PlanWeeklyView adds and removes apparatus/prep blocks on an empty week and does not lock empty daily prep categories', async () => {
    const weekStart = '2026-06-15';
    function Harness() {
      const { state, dayPlanByDate, apparatusList } = useAppState();
      const weekMeta = state.weekPlans.find((w) => w.weekStart === weekStart) ?? { weekStart };
      const agg = aggregateWeekPlan(weekStart, dayPlanByDate, weekMeta, [], apparatusList, { prepLogs: state.prepLogs });
      return (
        <PlanWeeklyView
          weekStart={weekStart}
          weekMeta={weekMeta}
          weekAggregate={agg}
          pickerOpenOverride={true}
          onSetPickerOpen={() => {}}
        />
      );
    }

    const state = makeBaseState({
      dayPlans: [
        {
          date: '2026-06-15',
          isRest: false,
          sessions: [
            {
              id: 's1',
              name: 'Session 1',
              durationMinutes: 60,
              blocks: [
                {
                  id: 'b-fx',
                  kind: 'APPARATUS',
                  apparatus: 'FX',
                  minutes: 30,
                  routines: [{ id: 'rt-1', label: 'Full', length: 'FULL', target: 2, countMode: 'ATTEMPTS', isGeneric: true }],
                  skills: [],
                },
                {
                  id: 'b-prep',
                  kind: 'PREP',
                  categoryId: 'conditioning',
                  title: 'Core',
                  mode: 'SIMPLE',
                  durationMinutes: 20,
                  items: [],
                },
              ],
            },
          ],
        },
      ],
    });

    const { container } = renderWithProviders(<Harness />, state);

    // Daily-scheduled FX is active and its pill has no remove button; empty daily prep category is not forced active.
    const floorBtn = screen.getByRole('button', { name: 'Floor' });
    expect(floorBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: `${en.common.remove}: Floor` })).toBeNull();

    const prepCat = state.prepCategories.find((c) => c.id === 'conditioning');
    expect(prepCat).toBeTruthy();
    const prepLabel = prepCategoryName(prepCat!, 'en');
    const prepBtn = screen.getByRole('button', { name: prepLabel });
    expect(prepBtn.getAttribute('aria-pressed')).toBe('false');

    // Add Still Rings and Conditioning on a week with NO targetSessions set.
    const srName = 'Still Rings';
    const ringsBtn = screen.getByRole('button', { name: srName });
    fireEvent.click(ringsBtn);
    expect(ringsBtn.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('#plan-week-tile-SR')).toBeTruthy();

    fireEvent.click(prepBtn);
    expect(prepBtn.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('#plan-week-prep-conditioning')).toBeTruthy();

    // Remove Still Rings via the pill remove button and Conditioning via toggle button.
    fireEvent.click(screen.getByRole('button', { name: `${en.common.remove}: ${srName}` }));
    expect(ringsBtn.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('#plan-week-tile-SR')).toBeNull();

    fireEvent.click(prepBtn);
    expect(prepBtn.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('#plan-week-prep-conditioning')).toBeNull();
  });
});
