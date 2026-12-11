import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachPlanView } from '../src/components/coach/CoachPlanView';
import { MonthCalendarModal } from '../src/components/common/MonthCalendarModal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import type { AppState } from '../src/types';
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
    expect(pill.style.transform).toContain('translate3d(-11px');

    act(() => {
      dispatchPointer(pill, 'pointermove', 1, 0, 51);
    });
    expect(pill.style.transform).toContain('translate3d(-44px');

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
});
