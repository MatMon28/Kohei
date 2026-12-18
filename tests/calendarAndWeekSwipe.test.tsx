import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachGroupsView } from '../src/components/coach/CoachGroupsView';
import { CoachMusicView } from '../src/components/coach/CoachMusicView';
import { CoachPlanView } from '../src/components/coach/CoachPlanView';
import { CoachScheduleView } from '../src/components/coach/CoachScheduleView';
import { CoachStatsView } from '../src/components/coach/CoachStatsView';
import { CoachTrainingView } from '../src/components/coach/CoachTrainingView';
import { MonthCalendarModal } from '../src/components/common/MonthCalendarModal';
import { PageSwiper } from '../src/components/common/PageSwiper';
import { PrepView } from '../src/components/prep/PrepView';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { CoachMusicProvider } from '../src/context/CoachMusicContext';
import { CoachWidgetsProvider } from '../src/context/CoachWidgetsContext';
import { FocusProvider } from '../src/context/FocusContext';
import type { AppState, CoachTabId } from '../src/types';
import { formatDay, formatMonth, shiftDay, todayKey } from '../src/utils/dates';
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
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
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
    const formatRange = (ws: string) => `${formatDay(ws, 'en', 'short')} – ${formatDay(shiftDay(ws, 6), 'en', 'short')}`;

    const initialSpan = screen.getByText(formatRange(currentWs));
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
});
