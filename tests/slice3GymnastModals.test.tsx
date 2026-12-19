import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DatePickerField, TimePickerField } from '../src/components/common/DateTimeFields';
import { ConfirmHost } from '../src/components/common/Modal';
import { SearchSelectField, type SearchSelectOption } from '../src/components/common/SearchSelectField';
import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
import { MeetModal } from '../src/components/modals/MeetModal';
import { PlanTemplatesModal } from '../src/components/modals/PlanTemplatesModal';
import { PrepLogModal } from '../src/components/modals/PrepLogModal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { translations } from '../src/i18n/translations';
import type { AppState } from '../src/types';

const en = translations.en;

function makeBaseState(): AppState {
  const s = emptyState();
  s.profile = {
    id: 'p-leo',
    role: 'GYMNAST',
    name: 'Leo',
    discipline: 'MAG',
    category: 'JUNIOR',
    language: 'en',
    onboardingCompleted: true,
  };
  return s;
}

function renderWithProviders(ui: React.ReactElement, state: AppState = makeBaseState()) {
  return render(
    <AppProvider initial={state}>
      <FocusProvider>
        {ui}
        <ConfirmHost />
        <UndoRemovalNotice />
      </FocusProvider>
    </AppProvider>,
  );
}

describe('Pickers & gymnast modals', () => {
  it('DatePickerField (day & week) and TimePickerField open custom pickers and commit values', () => {
    function Harness() {
      const [day, setDay] = useState('2026-04-15');
      const [week, setWeek] = useState('2026-04-13');
      const [time, setTime] = useState('09:30');
      return (
        <div>
          <DatePickerField value={day} onChange={setDay} label="Pick day" />
          <DatePickerField value={week} onChange={setWeek} label="Pick week" mode="week" />
          <TimePickerField value={time} onChange={setTime} label="Pick time" />
          <span data-testid="day-val">{day}</span>
          <span data-testid="week-val">{week}</span>
          <span data-testid="time-val">{time}</span>
        </div>
      );
    }

    renderWithProviders(<Harness />);

    // Day mode: open MonthCalendarModal and pick day 20
    fireEvent.click(screen.getByRole('button', { name: /Pick day/i }));
    fireEvent.click(screen.getByRole('button', { name: /\b20 Apr\b/ }));
    expect(screen.getByTestId('day-val').textContent).toBe('2026-04-20');

    // Week mode: open MonthCalendarModal and pick a day in the next week (2026-04-22 -> week starting 2026-04-20)
    fireEvent.click(screen.getByRole('button', { name: /Pick week/i }));
    fireEvent.click(screen.getByRole('button', { name: /\b22 Apr\b/ }));
    expect(screen.getByTestId('week-val').textContent).toBe('2026-04-20');

    // TimePickerField: open TimeKeypadModal and commit 14:45
    fireEvent.click(screen.getByRole('button', { name: /Pick time/i }));
    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[1]);
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(screen.getByTestId('time-val').textContent).toBe('14:45');
  });

  it('SearchSelectField shows pre-typing choices + clear row, fuzzy-matches, and commits selection', () => {
    const options: SearchSelectOption[] = [
      { id: 's1', label: 'Yurchenko tucked', alt: 'Yurchenko raggruppato' },
      { id: 's2', label: 'Salto avanti raccolto', alt: 'Forward salto tucked' },
    ];

    function Harness() {
      const [val, setVal] = useState<string | undefined>('s2');
      return (
        <div>
          <SearchSelectField
            value={val}
            options={options}
            onChange={setVal}
            placeholder="Choose skill"
            emptyOptionLabel="None"
          />
          <span data-testid="selected">{val ?? 'NONE'}</span>
        </div>
      );
    }

    renderWithProviders(<Harness />);

    fireEvent.click(screen.getByRole('button', { name: 'Choose skill' }));
    expect(screen.getByRole('option', { name: /None/i }).textContent).toContain('None');
    expect(screen.getByRole('option', { name: /Yurchenko tucked/i }).textContent).toContain('Yurchenko tucked');

    // Fuzzy search with misspelled prefix
    fireEvent.change(screen.getByRole('searchbox', { name: 'Choose skill' }), { target: { value: 'yurchne' } });
    const matchOption = screen.getByRole('option', { name: /Yurchenko tucked/i });
    fireEvent.click(matchOption);
    expect(screen.getByTestId('selected').textContent).toBe('s1');
  });

  it('PrepLogModal deletes instantly with UndoRemovalNotice (no Confirm dialog)', () => {
    const s = makeBaseState();
    s.prepLogs = [
      {
        id: 'pl-1',
        date: '2026-04-15',
        loggedAt: '2026-04-15T10:00:00.000Z',
        categoryId: 'conditioning',
        title: 'Core circuit',
        mode: 'SIMPLE',
        items: [],
        durationMinutes: 25,
        notes: '',
      },
    ];

    renderWithProviders(<PrepLogModal logId="pl-1" onClose={() => {}} />, s);

    fireEvent.click(screen.getByRole('button', { name: en.common.delete }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getAllByRole('button', { name: en.common.undo }).length).toBeGreaterThan(0);
  });

  it('MeetModal opens MultiStepKeypadModal from score boxes', () => {
    const s = makeBaseState();
    s.competitions = [
      {
        id: 'c-1',
        name: 'Spring Cup',
        date: '2026-04-15',
        discipline: 'MAG',
        category: 'JUNIOR',
        competitionContext: 'INDIVIDUAL',
        allAroundTotal: 13.0,
        events: [{ apparatus: 'FX', fallCount: 0, routineMode: 'NONE', skillOverrides: [], dScore: 4.5, eScore: 8.5, finalScore: 13.0 }],
      },
    ];

    renderWithProviders(<MeetModal meetId="c-1" onClose={() => {}} />, s);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(en.comp.d, 'i') }));
    expect(screen.getByRole('tablist').getAttribute('role')).toBe('tablist');
  });

  it('PlanTemplatesModal delete confirms and offers UndoRemovalNotice', async () => {
    const s = makeBaseState();
    s.planTemplates = [
      {
        id: 'tpl-1',
        name: 'Base Week',
        discipline: 'MAG',
        shape: 'WEEKDAYS',
        days: [
          {
            label: 'Mon',
            weekday: 'mon',
            sessions: [{
              id: 'sess-1',
              name: 'PM',
              durationMinutes: 90,
              blocks: [{ id: 'b-1', kind: 'APPARATUS', apparatus: 'FX', minutes: 30, routines: [{ id: 'rt-1', isGeneric: true, label: 'Routine', length: 'FULL', countMode: 'ATTEMPTS', target: 1 }], skills: [] }],
            }],
          },
        ],
        updatedAt: '2026-04-15T10:00:00.000Z',
      },
    ];

    renderWithProviders(<PlanTemplatesModal onClose={() => {}} />, s);
    fireEvent.click(screen.getByRole('button', { name: en.common.delete }));
    const confirmButtons = screen.getAllByRole('button', { name: en.common.delete });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: en.common.undo }).length).toBeGreaterThan(0);
    });
  });
});
