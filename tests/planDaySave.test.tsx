import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanView } from '../src/components/plan/PlanView';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import type { AppState } from '../src/types';
import { todayKey } from '../src/utils/dates';
import { weekDaysOf, weekStartOf } from '../src/utils/planning';

function makePlanState(): { state: AppState; plannedDate: string; restDate: string; emptyDate: string } {
  const base = emptyState();
  const monday = weekStartOf(todayKey(), true);
  const week = weekDaysOf(monday);
  const plannedDate = week[0];
  const restDate = week[1];
  const emptyDate = week[2];

  return {
    plannedDate,
    restDate,
    emptyDate,
    state: {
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
      dayPlans: [
        {
          date: plannedDate,
          isRest: false,
          sessions: [{
            id: 's1',
            name: 'Morning',
            durationMinutes: 90,
            blocks: [{
              id: 'b1',
              kind: 'APPARATUS',
              apparatus: 'FX',
              minutes: 30,
              routines: [],
              skills: [],
            }],
          }],
        },
        {
          date: restDate,
          isRest: true,
          sessions: [],
        },
      ],
    },
  };
}

describe('PlanView single-day save button', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders Save day as plan to the left of the Rest button only on non-empty, non-rest days', () => {
    const { state } = makePlanState();
    render(
      <AppProvider initial={state}>
        <PlanView />
      </AppProvider>,
    );

    const saveButtons = screen.getAllByRole('button', { name: 'Save day as plan' });
    expect(saveButtons).toHaveLength(1);

    const restButtons = screen.getAllByRole('button', { name: 'Toggle rest day' });
    expect(restButtons).toHaveLength(7);

    // The save-day button is placed immediately before the rest button on the planned day row
    expect(saveButtons[0].nextElementSibling).toBe(restButtons[0]);
  });
});
