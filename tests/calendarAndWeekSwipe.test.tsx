import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachGroupsView } from '../src/components/coach/CoachGroupsView';
import { CoachMusicView } from '../src/components/coach/CoachMusicView';
import { CoachPlanView } from '../src/components/coach/CoachPlanView';
import { CoachScheduleGrid } from '../src/components/coach/CoachScheduleGrid';
import { CoachShiftSessionModal } from '../src/components/coach/modals/CoachShiftSessionModal';
import { CoachScheduleView } from '../src/components/coach/CoachScheduleView';
import { CoachStatsView } from '../src/components/coach/CoachStatsView';
import { CoachTrainingView } from '../src/components/coach/CoachTrainingView';
import { MonthCalendarModal } from '../src/components/common/MonthCalendarModal';
import { PageSwiper } from '../src/components/common/PageSwiper';
import { PlanView } from '../src/components/plan/PlanView';
import { PrepView } from '../src/components/prep/PrepView';
import { RoutinesView } from '../src/components/routines/RoutinesView';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { CoachMusicProvider } from '../src/context/CoachMusicContext';
import { CoachWidgetsProvider } from '../src/context/CoachWidgetsContext';
import { FocusProvider } from '../src/context/FocusContext';
import type { AppState, CoachTabId } from '../src/types';
import { formatDay, formatMonth, formatWeekRange, shiftDay, todayKey } from '../src/utils/dates';
import { weekStartOf } from '../src/utils/planning';

function dispatchPointer(
  el: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  pointerId: number,
  clientX: number,
  clientY: number,
) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
  Object.defineProperty(ev, 'pointerId', { value: pointerId });
  Object.defineProperty(ev, 'pointerType', { value: 'touch' });
  Object.defineProperty(ev, 'isPrimary', { value: true });
  el.dispatchEvent(ev);
}

function makeBaseState(role: 'GYMNAST' | 'COACH' = 'GYMNAST'): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'p1',
      role,
      name: 'Kohei',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    coachGroups: role === 'COACH'
      ? [{
          id: 'g1',
          name: 'Senior MAG',
          discipline: 'MAG',
          categoryIds: [],
          tone: 'FX',
          coachIds: [],
          trainingDays: ['mon', 'wed', 'fri'],
          startTime: '16:00',
          endTime: '19:00',
          subgroups: [],
          updatedAt: '2026-06-01T00:00:00.000Z',
        }]
      : [],
  };
}

describe('MonthCalendarModal & CoachPlanView swipe parity', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('swipes left to advance a month and swipes right to go back a month without selecting a day', () => {
    const onSelectDay = vi.fn();
    const onClose = vi.fn();

    render(
      <AppProvider initial={makeBaseState()}>
        <MonthCalendarModal
          mode="day"
          title="Pick day"
          anchorDate="2026-06-15"
          selectedDate="2026-06-15"
          markedDates={new Set()}
          prevLabel="Previous month"
          nextLabel="Next month"
          footerLabel="Today"
          onFooterClick={vi.fn()}
          onSelectDay={onSelectDay}
          onClose={onClose}
        />
      </AppProvider>,
    );

    const juneLabel = formatMonth(2026, 5, 'en');
    const julyLabel = formatMonth(2026, 6, 'en');
    expect(screen.getByText(juneLabel)).toBeTruthy();

    // Start swipe on a day button and swipe left -> advances to July, suppresses trailing click
    const day15Btn = screen.getByRole('button', { name: formatDay('2026-06-15', 'en') });
    act(() => {
      dispatchPointer(day15Btn, 'pointerdown', 1, 220, 140);
      dispatchPointer(day15Btn, 'pointermove', 1, 200, 141);
      dispatchPointer(day15Btn, 'pointermove', 1, 150, 142);
      dispatchPointer(day15Btn, 'pointerup', 1, 150, 142);
    });
    // Browser may emit a click on the button/grid right after pointerup
    fireEvent.click(day15Btn);

    expect(screen.getByText(julyLabel)).toBeTruthy();
    expect(onSelectDay).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    const julyGrid = screen.getByRole('button', { name: formatDay('2026-07-10', 'en') }).closest('.anim-day-next');
    expect(julyGrid).toBeTruthy();

    // Swipe right on July grid -> returns to June with anim-day-prev
    const julyDayBtn = screen.getByRole('button', { name: formatDay('2026-07-10', 'en') });
    act(() => {
      dispatchPointer(julyDayBtn, 'pointerdown', 2, 120, 140);
      dispatchPointer(julyDayBtn, 'pointermove', 2, 140, 141);
      dispatchPointer(julyDayBtn, 'pointermove', 2, 190, 141);
      dispatchPointer(julyDayBtn, 'pointerup', 2, 190, 141);
    });
    fireEvent.click(julyDayBtn);

    expect(screen.getByText(juneLabel)).toBeTruthy();
    expect(onSelectDay).not.toHaveBeenCalled();
    const backJuneGrid = screen.getByRole('button', { name: formatDay('2026-06-15', 'en') }).closest('.anim-day-prev');
    expect(backJuneGrid).toBeTruthy();
  });

  it('allows normal tap on a day in MonthCalendarModal to select the day and close', () => {
    const onSelectDay = vi.fn();
    const onClose = vi.fn();

    render(
      <AppProvider initial={makeBaseState()}>
        <MonthCalendarModal
          mode="day"
          title="Pick day"
          anchorDate="2026-06-15"
          selectedDate="2026-06-15"
          markedDates={new Set()}
          prevLabel="Previous month"
          nextLabel="Next month"
          footerLabel="Today"
          onFooterClick={vi.fn()}
          onSelectDay={onSelectDay}
          onClose={onClose}
        />
      </AppProvider>,
    );

    const day20Btn = screen.getByRole('button', { name: formatDay('2026-06-20', 'en') });
    act(() => {
      dispatchPointer(day20Btn, 'pointerdown', 3, 100, 100);
      dispatchPointer(day20Btn, 'pointerup', 3, 101, 100);
    });
    fireEvent.click(day20Btn);

    expect(onSelectDay).toHaveBeenCalledTimes(1);
    expect(onSelectDay).toHaveBeenCalledWith('2026-06-20');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('swipes CoachPlanView week pill left/right to step weeks with directional animations', () => {
    const state = makeBaseState('COACH');
    render(
      <AppProvider initial={state}>
        <CoachPlanView />
      </AppProvider>,
    );

    const currentWs = weekStartOf(todayKey(), state.settings.weekStartsOnMonday);
    const nextWs = shiftDay(currentWs, 7);
    const formatRange = (ws: string) => formatWeekRange(ws, shiftDay(ws, 6), 'en');

    const initialSpan = screen.getByText(formatRange(currentWs));
    expect(initialSpan.textContent).not.toMatch(/\b\d{4}\b/);
    const pill = initialSpan.closest('button') as HTMLElement;
    expect(pill.style.touchAction).toBe('pan-y');

    // Drag left live follow clamped and step forward 7 days
    act(() => {
      dispatchPointer(pill, 'pointerdown', 1, 200, 50);
      dispatchPointer(pill, 'pointermove', 1, 180, 51);
    });
    expect(pill.style.transform).toContain('translate3d(-9px');

    act(() => {
      dispatchPointer(pill, 'pointermove', 1, 0, 51);
    });
    expect(pill.style.transform).toContain('translate3d(-36px');

    act(() => {
      dispatchPointer(pill, 'pointerup', 1, 0, 51);
    });

    const nextSpan = screen.getByText(formatRange(nextWs));
    expect((nextSpan.parentElement as HTMLElement).className).toContain('anim-day-next');
    expect(pill.style.transform).toBe('');

    // Return to today's week sets anim-day-prev when jumping back from a future week
    const todayWeekBtn = screen.getByRole('button', { name: /Today.?s week/i });
    fireEvent.click(todayWeekBtn);
    expect((screen.getByText(formatRange(currentWs)).parentElement as HTMLElement).className).toContain('anim-day-prev');

    // Arrow buttons set anim-day-next / anim-day-prev
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect((screen.getByText(formatRange(nextWs)).parentElement as HTMLElement).className).toContain('anim-day-next');

    // Swipe right steps back 7 days with anim-day-prev
    act(() => {
      dispatchPointer(pill, 'pointerdown', 2, 120, 50);
      dispatchPointer(pill, 'pointermove', 2, 140, 50);
      dispatchPointer(pill, 'pointermove', 2, 190, 50);
      dispatchPointer(pill, 'pointerup', 2, 190, 50);
    });

    const backSpan = screen.getByText(formatRange(currentWs));
    expect((backSpan.parentElement as HTMLElement).className).toContain('anim-day-prev');
  });

  it('supports horizontal swipe in MonthCalendarModal week mode without triggering onSelectDay', () => {
    const onSelectDay = vi.fn();
    const onClose = vi.fn();

    render(
      <AppProvider initial={makeBaseState()}>
        <MonthCalendarModal
          mode="week"
          title="Pick week"
          anchorDate="2026-06-15"
          selectedWeekStart="2026-06-15"
          markedDates={new Set()}
          prevLabel="Previous month"
          nextLabel="Next month"
          footerLabel="This week"
          onFooterClick={vi.fn()}
          onSelectDay={onSelectDay}
          onClose={onClose}
        />
      </AppProvider>,
    );

    expect(screen.getByText(formatMonth(2026, 5, 'en'))).toBeTruthy();

    const day15Btn = screen.getByRole('button', { name: formatDay('2026-06-15', 'en') });
    const gridWrapper = day15Btn.closest('[style*="touch-action"]') as HTMLElement;
    expect(gridWrapper).toBeTruthy();

    act(() => {
      dispatchPointer(day15Btn, 'pointerdown', 4, 240, 120);
      dispatchPointer(day15Btn, 'pointermove', 4, 40, 120);
    });
    expect(gridWrapper.style.transform).toContain('translate3d(-48px');

    act(() => {
      dispatchPointer(day15Btn, 'pointerup', 4, 40, 120);
    });
    fireEvent.click(day15Btn);

    expect(screen.getByText(formatMonth(2026, 6, 'en'))).toBeTruthy();
    expect(onSelectDay).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('allows PageSwiper horizontal swipes starting on Coach Mode group, day/week, filter, and action buttons', () => {
    const base = makeBaseState('COACH');
    const state: AppState = {
      ...base,
      coachGroups: [
        ...base.coachGroups,
        {
          id: 'g2',
          name: 'Junior MAG',
          discipline: 'MAG',
          categoryIds: [],
          tone: 'PB',
          coachIds: [],
          trainingDays: ['tue', 'thu'],
          startTime: '15:00',
          endTime: '18:00',
          subgroups: [],
          updatedAt: '2026-06-01T00:00:00.000Z',
        },
      ],
    };

    const tabs: CoachTabId[] = ['training', 'schedule', 'plan', 'prep', 'groups', 'music', 'stats'];
    function CoachSwipeHarness() {
      const [tab, setTab] = useState<CoachTabId>('training');
      return (
        <main>
          <div data-testid="coach-active-tab">{tab}</div>
          <PageSwiper<CoachTabId>
            tabs={tabs}
            active={tab}
            onChange={setTab}
            render={(t) => {
              if (t === 'training') return <CoachTrainingView />;
              if (t === 'schedule') return <CoachScheduleView />;
              if (t === 'plan') return <CoachPlanView />;
              if (t === 'prep') return <PrepView />;
              if (t === 'groups') return <CoachGroupsView />;
              if (t === 'music') return <CoachMusicView />;
              return <CoachStatsView />;
            }}
          />
        </main>
      );
    }

    const { container } = render(
      <AppProvider initial={state}>
        <FocusProvider>
          <CoachWidgetsProvider>
            <CoachMusicProvider>
              <CoachSwipeHarness />
            </CoachMusicProvider>
          </CoachWidgetsProvider>
        </FocusProvider>
      </AppProvider>,
    );

    const viewport = container.querySelector('[data-page-viewport]') as HTMLElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });

    const swipeLeftOn = (el: Element, pointerId: number) => {
      act(() => {
        dispatchPointer(el, 'pointerdown', pointerId, 260, 100);
        dispatchPointer(el, 'pointermove', pointerId, 160, 100);
        dispatchPointer(el, 'pointerup', pointerId, 160, 100);
      });
    };

    const activeButtons = (name: string | RegExp) =>
      screen.getAllByRole('button', { name }).filter((b) => !b.closest('[inert]'));

    // 1. Training: swipe left starting on group switcher button -> moves to schedule
    const trainingGroupBtn = activeButtons('Senior MAG')[0];
    expect(trainingGroupBtn.closest('[data-no-swipe]')).toBeNull();
    swipeLeftOn(trainingGroupBtn, 10);
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('schedule');

    // 2. Schedule: DayNavigator prev/next buttons are swipeable, while center pill keeps data-no-swipe
    const prevDayBtn = activeButtons('Previous day')[0];
    const pickDayBtn = activeButtons('Choose a day')[0];
    expect(prevDayBtn.closest('[data-no-swipe]')).toBeNull();
    expect(pickDayBtn.closest('[data-no-swipe]')).toBe(pickDayBtn);
    swipeLeftOn(prevDayBtn, 11);
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('plan');

    // 3. Plan: action chips, group chips, and week nav arrows/Today's week are swipeable (center pill keeps data-no-swipe)
    const planNextWeekBtn = activeButtons('Next week')[0];
    const planPickWeekBtn = activeButtons('Pick a week')[0];
    const planActionBtn = activeButtons('My plans')[0];
    const planGroupBtn = activeButtons('Junior MAG')[0];
    expect(planNextWeekBtn.closest('[data-no-swipe]')).toBeNull();
    expect(planPickWeekBtn.closest('[data-no-swipe]')).toBe(planPickWeekBtn);
    expect(planActionBtn.closest('[data-no-swipe]')).toBeNull();
    expect(planGroupBtn.closest('[data-no-swipe]')).toBeNull();
    swipeLeftOn(planGroupBtn, 12);
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('prep');

    // 4. Prep (Coach mode): group filter chips are swipeable -> moves to groups
    const prepAllBtn = activeButtons('All')[0];
    expect(prepAllBtn.closest('[data-no-swipe]')).toBeNull();
    swipeLeftOn(prepAllBtn, 13);
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('groups');

    // 5. Groups -> Athletes subtab: filter card group buttons are NOT inside [data-no-swipe]
    fireEvent.click(screen.getAllByRole('tab', { name: 'Athletes' }).find((t) => !t.closest('[inert]'))!);
    const athletesFilterToggle = activeButtons('Filters')[0];
    fireEvent.click(athletesFilterToggle);
    const allGroupsBtn = activeButtons('All groups')[0];
    expect(allGroupsBtn.closest('[data-no-swipe]')).toBeNull();
    // Swipe left from Athletes subtab moves to Coaches subtab, then next left swipe hands off to music
    swipeLeftOn(allGroupsBtn, 14);
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('groups');
    const coachesSubtab = screen.getAllByRole('tab', { name: 'Coaches' }).find((t) => !t.closest('[inert]'))!;
    expect(coachesSubtab.getAttribute('aria-selected')).toBe('true');
    const coachesHint = screen.getAllByText(/No coaches|Add coach/i).find((el) => !el.closest('[inert]'))!;
    swipeLeftOn(coachesHint, 15);
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('music');

    // 6. Music: filter toggle and group filter chips inside SwipeTabs between-slot are NOT inside [data-no-swipe]
    const musicFiltersBtn = activeButtons('Filters')[0];
    expect(musicFiltersBtn.closest('[data-no-swipe]')).toBeNull();
    fireEvent.click(musicFiltersBtn);
    const showArchivedBtn = activeButtons('Show archived')[0];
    expect(showArchivedBtn.closest('[data-no-swipe]')).toBeNull();

    // Switch to last music subtab ('Folders') and swipe left on music button -> hands off to stats
    fireEvent.click(screen.getAllByRole('tab', { name: 'Folders' }).find((t) => !t.closest('[inert]'))!);
    swipeLeftOn(showArchivedBtn, 16);
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('stats');

    // 7. Stats: Week/Month/Custom controls and group filter card are NOT inside [data-no-swipe]
    const monthBtn = activeButtons('Month')[0];
    expect(monthBtn.closest('[data-no-swipe]')).toBeNull();
    const statsFiltersBtn = activeButtons('Filters')[0];
    fireEvent.click(statsFiltersBtn);
    const statsAllGroupsBtn = activeButtons('All groups')[0];
    expect(statsAllGroupsBtn.closest('[data-no-swipe]')).toBeNull();
    swipeLeftOn(monthBtn, 17);
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('stats'); // rightmost tab resists
    act(() => {
      dispatchPointer(monthBtn, 'pointerdown', 18, 160, 100);
      dispatchPointer(monthBtn, 'pointermove', 18, 260, 100);
      dispatchPointer(monthBtn, 'pointerup', 18, 260, 100);
    });
    expect(screen.getByTestId('coach-active-tab').textContent).toBe('music');
  });

  it('omits the bottom ActionDock on Prep and Apparatus, and opens a Routine/Skill chooser on Apparatus +', () => {
    const state = makeBaseState('GYMNAST');
    const { unmount } = render(
      <AppProvider initial={state}>
        <PrepView />
      </AppProvider>,
    );
    expect(document.querySelector('[data-dock]')).toBeNull();
    unmount();

    render(
      <AppProvider initial={state}>
        <RoutinesView />
      </AppProvider>,
    );
    expect(document.querySelector('[data-dock]')).toBeNull();

    const addFxBtn = screen.getByRole('button', { name: 'Add · Floor' });
    fireEvent.click(addFxBtn);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New routine' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New skill' })).toBeTruthy();

    // Closing and opening VT offers New routine + New skill
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add · Vault' }));
    expect(screen.getByRole('button', { name: 'New routine' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New skill' })).toBeTruthy();
  });

  it('omits the year in PlanView top week header while showing it when the calendar modal opens', () => {
    const state = makeBaseState('GYMNAST');
    render(
      <AppProvider initial={state}>
        <PlanView />
      </AppProvider>,
    );
    const currentWs = weekStartOf(todayKey(), state.settings.weekStartsOnMonday);
    const weekLabel = formatWeekRange(currentWs, shiftDay(currentWs, 6), 'en');
    const pillBtn = screen.getByText(weekLabel).closest('button') as HTMLElement;
    expect(pillBtn.textContent).not.toMatch(/\b\d{4}\b/);

    fireEvent.click(pillBtn);
    const [year, month] = currentWs.split('-').map(Number);
    expect(screen.getByText(formatMonth(year, month - 1, 'en'))).toBeTruthy();
  });

  it('widens timeline columns containing subgroup splits so mobile split tiles stay readable with horizontal scroll', () => {
    const state = makeBaseState('COACH');
    const splitGroup = {
      id: 'g-split',
      name: 'Senior',
      discipline: 'MAG' as const,
      categoryIds: [],
      tone: 'FX' as const,
      subgroups: [
        { id: 'sg-a', name: 'Group A', short: 'A' },
        { id: 'sg-b', name: 'Group B', short: 'B' },
      ],
      coachIds: [],
      trainingDays: ['mon' as const],
      startTime: '16:00',
      endTime: '18:00',
      updatedAt: '2026-06-01T00:00:00.000Z',
    };
    const plainGroup = {
      ...splitGroup,
      id: 'g-plain',
      name: 'Junior',
      tone: 'SR' as const,
      subgroups: [],
    };
    const entries = [
      {
        group: splitGroup,
        sessions: [{
          id: 's-1',
          groupId: splitGroup.id,
          name: 'Session 1',
          isRest: false,
          startTime: '16:00',
          endTime: '17:00',
          blocks: [{
            id: 'b-split',
            startTime: '16:00',
            endTime: '16:45',
            minutes: 45,
            kind: 'APPARATUS' as const,
            activity: 'FX',
            splitBySubgroup: true,
            bySubgroup: {
              'sg-a': { kind: 'APPARATUS' as const, activity: 'FX' },
              'sg-b': { kind: 'APPARATUS' as const, activity: 'PH' },
            },
          }],
        }],
      },
      {
        group: plainGroup,
        sessions: [{
          id: 's-2',
          groupId: plainGroup.id,
          name: 'Session 1',
          isRest: false,
          startTime: '16:00',
          endTime: '17:00',
          blocks: [{
            id: 'b-plain',
            startTime: '16:00',
            endTime: '16:45',
            minutes: 45,
            kind: 'APPARATUS' as const,
            activity: 'SR',
            splitBySubgroup: false,
          }],
        }],
      },
    ];

    const { container } = render(
      <AppProvider initial={state}>
        <CoachScheduleGrid entries={entries} date="2026-06-15" layoutMode="TIMELINE" />
      </AppProvider>,
    );

    const headerGrid = container.querySelector('.kh-schedule-sticky-head') as HTMLElement;
    expect(headerGrid.style.gridTemplateColumns).toBe('3.5rem minmax(14rem, 14fr) minmax(8.5rem, 8.5fr)');
    const matrixInner = headerGrid.parentElement as HTMLElement;
    expect(matrixInner.style.minWidth).toBe('max(100%, 27rem)');

    const stickyTime = container.querySelector('.kh-schedule-sticky-time') as HTMLElement;
    expect(stickyTime).not.toBeNull();
    expect(stickyTime.classList.contains('relative')).toBe(false);
    expect(stickyTime.classList.contains('-ml-3')).toBe(false);
  });

  it('CoachShiftSessionModal lets the user tap the top time range directly to change start time', () => {
    const state = emptyState();
    const group = {
      id: 'g-shift',
      name: 'Senior MAG',
      discipline: 'MAG' as const,
      tone: 'FX' as const,
      categoryIds: [],
      coachIds: [],
      trainingDays: ['mon' as const],
      startTime: '16:00',
      endTime: '17:30',
      subgroups: [],
      updatedAt: '2026-06-01T00:00:00.000Z',
    };
    const session = {
      id: 's-shift',
      groupId: group.id,
      name: 'Session 1',
      isRest: false,
      startTime: '16:00',
      endTime: '17:30',
      blocks: [{
        id: 'b-shift',
        startTime: '16:00',
        endTime: '17:30',
        minutes: 90,
        kind: 'APPARATUS' as const,
        activity: 'FX',
        splitBySubgroup: false,
      }],
    };
    state.coachGroups = [group];

    render(
      <AppProvider initial={state}>
        <CoachShiftSessionModal group={group} date="2026-06-15" session={session} onClose={vi.fn()} />
      </AppProvider>,
    );

    const timeBtn = screen.getByRole('button', { name: /16:00–17:30/ });
    expect(timeBtn).toBeTruthy();
    expect(screen.queryByText('Current')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '+15′' }));
    expect(screen.getByRole('button', { name: /16:15–17:45/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /16:15–17:45/ }));
    expect(screen.getByRole('heading', { name: 'New start time' })).toBeTruthy();
  });
});
