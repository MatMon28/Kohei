import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ModalHost } from '../src/components/modals/ModalHost';
import { PlanView } from '../src/components/plan/PlanView';
import { AppProvider, useAppState } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import type { AppState } from '../src/types';
import { todayKey } from '../src/utils/dates';
import { weekDaysOf, weekStartOf } from '../src/utils/planning';

function makePlanState(): { state: AppState } {
  const base = emptyState();
  const monday = weekStartOf(todayKey(), true);
  const week = weekDaysOf(monday);
  const plannedDate = week[0];
  const restDate = week[1];

  return {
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

function TemplateCountProbe() {
  const { state } = useAppState();
  return <output data-testid="tpl-names">{state.planTemplates.map((t) => t.name).join(',')}</output>;
}

describe('PlanView single-day save flow', () => {
  it('shows Save day as plan only on non-empty, non-rest days and saves a 1-day template via SaveWeekAsPlanModal', async () => {
    const { state } = makePlanState();
    render(
      <AppProvider initial={state}>
        <FocusProvider>
          <PlanView />
          <ModalHost />
          <TemplateCountProbe />
        </FocusProvider>
      </AppProvider>,
    );

    const saveButtons = screen.getAllByRole('button', { name: 'Save day as plan' });
    expect(saveButtons).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Toggle rest day' })).toHaveLength(7);

    // Clicking Save day as plan opens SaveWeekAsPlanModal and saves into state.planTemplates
    fireEvent.click(saveButtons[0]);
    const dialog = await screen.findByRole('dialog');
    const nameInput = dialog.querySelector<HTMLInputElement>('input[type="text"], input:not([type])')!;
    fireEvent.change(nameInput, { target: { value: 'Floor Monday' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByTestId('tpl-names').textContent).toBe('Floor Monday');
    });
  });

  it('renders 7 Mon–Sun day cards in a 2-column dynamic grid without month names and re-spans on expand', () => {
    const { state } = makePlanState();
    const { container } = render(
      <AppProvider initial={state}>
        <FocusProvider>
          <PlanView />
        </FocusProvider>
      </AppProvider>,
    );

    const grid = container.querySelector('[data-tour-id="gymnast-plan-days"]')!;
    expect(grid.className).toContain('grid-cols-2');
    const cards = Array.from(grid.querySelectorAll<HTMLElement>(':scope > section'));
    expect(cards).toHaveLength(7);

    // Default collapsed: Mon–Sat col-span-1 (3 pairs), Sun col-span-2 (lone full-width)
    for (let i = 0; i < 6; i += 1) {
      expect(cards[i].className).toContain('col-span-1');
    }
    expect(cards[6].className).toContain('col-span-2');
    expect(cards[6].getAttribute('data-day-layout')).toBe('lone');

    // Today's card carries the crisp Today border marker
    const todayCards = cards.filter((c) => c.getAttribute('data-today') === 'true');
    expect(todayCards).toHaveLength(1);
    expect(todayCards[0].className).toContain('kh-plan-day-today');

    // Day cards show weekday + day number without month abbreviations
    expect(cards[0].textContent).toContain('Monday');
    expect(cards[0].textContent).not.toMatch(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/);

    // Expand Monday -> Monday becomes col-span-2 and Sunday pairs as col-span-1
    fireEvent.click(cards[0].querySelector('button[aria-expanded="false"]')!);
    expect(cards[0].className).toContain('col-span-2');
    expect(cards[0].getAttribute('data-day-layout')).toBe('expanded');
    expect(cards[6].className).toContain('col-span-1');
    expect(cards[6].getAttribute('data-day-layout')).toBe('grid');

    // Expand Wednesday (index 2, non-rest; index 1 is rest) -> Mon+Tue stay paired, Wed expanded, Sun pairs
    fireEvent.click(cards[2].querySelector('button[aria-expanded="false"]')!);
    expect(cards[0].className).toContain('col-span-1');
    expect(cards[1].className).toContain('col-span-1');
    expect(cards[2].className).toContain('col-span-2');
    expect(cards[6].className).toContain('col-span-1');
  });
});
