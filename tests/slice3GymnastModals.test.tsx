import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DatePickerField, TimePickerField } from '../src/components/common/DateTimeFields';
import { ConfirmHost } from '../src/components/common/Modal';
import { SearchSelectField, type SearchSelectOption } from '../src/components/common/SearchSelectField';
import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
import { ApplyPlanModal } from '../src/components/modals/ApplyPlanModal';
import { MeetModal } from '../src/components/modals/MeetModal';
import { PlanTemplatesModal } from '../src/components/modals/PlanTemplatesModal';
import { PrepLogModal } from '../src/components/modals/PrepLogModal';
import { QuickStatsModal } from '../src/components/modals/QuickStatsModal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { translations } from '../src/i18n/translations';
import type { AppState } from '../src/types';
import { matches, rankSkillCandidates } from '../src/utils/search';

const en = translations.en;

function makeBaseState(): AppState {
  const s = emptyState();
  s.profile = { name: 'Leo', discipline: 'MAG', level: 'JUNIOR', createdAt: '2026-01-01T00:00:00.000Z' };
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

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('Slice 3 + 3B: smart search, pickers & gymnast modals', () => {
  it('1. smart fuzzy search handles transpositions, 2-edit typos, incomplete prefixes, and relaxed multi-word fallback', () => {
    const candidates = [
      { id: 'salto', label: 'Salto avanti raccolto', alt: 'Forward salto tucked', recency: '' },
      { id: 'yurchenko', label: 'Yurchenko tucked', alt: 'Yurchenko raggruppato', eponym: 'Yurchenko', recency: '' },
      { id: 'twist', label: 'Salto avanti con 1 avvitamento', alt: 'Forward salto with 1 twist', recency: '' },
    ];

    // Adjacent transpositions
    expect(rankSkillCandidates('satlo', candidates).map((c) => c.id)).toContain('salto');
    expect(rankSkillCandidates('yurchneko', candidates).map((c) => c.id)).toContain('yurchenko');
    expect(matches('satlo', 'Salto avanti raccolto')).toBe(true);
    expect(matches('yurchneko', 'Yurchenko tucked')).toBe(true);

    // 1-2 edit typos on long words
    expect(rankSkillCandidates('avvitamnto', candidates).map((c) => c.id)).toContain('twist');
    expect(rankSkillCandidates('avvitamntoo', candidates).map((c) => c.id)).toContain('twist');
    expect(rankSkillCandidates('raggrupato', candidates).map((c) => c.id)).toContain('yurchenko');

    // Incomplete misspelled prefix
    expect(rankSkillCandidates('yurchne', candidates).map((c) => c.id)).toContain('yurchenko');

    // Relaxed multi-word fallback when one word has a heavy typo
    const relaxed = rankSkillCandidates('salto avanti zzzzzzz', candidates);
    expect(relaxed.length).toBeGreaterThan(0);
    expect(relaxed.map((c) => c.id)).toContain('salto');
  });

  it('2. DatePickerField (day & week) and TimePickerField render buttons (no native date/time inputs) and commit values', () => {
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

    const { container } = renderWithProviders(<Harness />);
    expect(container.querySelectorAll('input[type="date"], input[type="time"]').length).toBe(0);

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
    // Switch to minutes tab and enter 45
    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[1]);
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(screen.getByTestId('time-val').textContent).toBe('14:45');
  });

  it('3. SearchSelectField renders no <select>, shows pre-typing choices + clear row, fuzzy-matches, and commits selection', () => {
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

    const { container } = renderWithProviders(<Harness />);
    expect(container.querySelectorAll('select').length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Choose skill' }));
    expect(screen.getByRole('option', { name: /None/i })).toBeTruthy();
    expect(screen.getByRole('option', { name: /Yurchenko tucked/i })).toBeTruthy();

    // Fuzzy search with misspelled prefix
    fireEvent.change(screen.getByRole('searchbox', { name: 'Choose skill' }), { target: { value: 'yurchne' } });
    const matchOption = screen.getByRole('option', { name: /Yurchenko tucked/i });
    fireEvent.click(matchOption);
    expect(screen.getByTestId('selected').textContent).toBe('s1');
  });

  it('4. PrepLogModal uses DatePickerField + KeypadNumField and deletes instantly with UndoRemovalNotice (no Confirm dialog)', () => {
    const s = makeBaseState();
    s.prepLogs = [
      {
        id: 'pl-1',
        date: '2026-04-15',
        categoryId: 'conditioning',
        title: 'Core circuit',
        mode: 'SIMPLE',
        items: [],
        durationMinutes: 25,
        notes: '',
        createdAt: '2026-04-15T10:00:00.000Z',
        updatedAt: '2026-04-15T10:00:00.000Z',
      },
    ];

    const { container } = renderWithProviders(
      <PrepLogModal logId="pl-1" onClose={() => {}} />,
      s,
    );

    expect(container.querySelectorAll('input[type="date"], input[type="time"], select').length).toBe(0);

    // Instant delete: no Confirm dialog, UndoRemovalNotice appears immediately
    fireEvent.click(screen.getByRole('button', { name: en.common.delete }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getAllByRole('button', { name: en.common.undo }).length).toBeGreaterThan(0);
  });

  it('5. MeetModal uses DatePickerField, zero <select>, and opens MultiStepKeypadModal from score boxes', () => {
    const s = makeBaseState();
    s.competitions = [
      {
        id: 'c-1',
        name: 'Spring Cup',
        date: '2026-04-15',
        discipline: 'MAG',
        events: [{ apparatus: 'FX', fallCount: 0, routineMode: 'NONE', skillOverrides: [], dScore: 4.5, eScore: 8.5, finalScore: 13.0 }],
        createdAt: '2026-04-15T10:00:00.000Z',
        updatedAt: '2026-04-15T10:00:00.000Z',
      },
    ];

    const { container } = renderWithProviders(
      <MeetModal meetId="c-1" onClose={() => {}} />,
      s,
    );

    expect(container.querySelectorAll('input[type="date"], select').length).toBe(0);

    // Tapping D score box opens MultiStepKeypadModal with tabs for D / E / ND / Final
    fireEvent.click(screen.getByRole('button', { name: new RegExp(en.comp.d, 'i') }));
    expect(screen.getByRole('tablist')).toBeTruthy();
  });

  it('6. ApplyPlanModal has zero native date/select inputs, and PlanTemplatesModal delete offers UndoRemovalNotice', async () => {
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
            weekday: 'MON',
            sessions: [{
              id: 'sess-1',
              name: 'PM',
              durationMinutes: 90,
              blocks: [{ id: 'b-1', kind: 'APPARATUS', apparatus: 'FX', minutes: 30, routines: [{ isGeneric: true, label: 'Routine', length: 'FULL', targetCount: 1 }], skills: [] }],
            }],
          },
        ],
        createdAt: '2026-04-15T10:00:00.000Z',
        updatedAt: '2026-04-15T10:00:00.000Z',
      },
    ];

    const applyRender = renderWithProviders(
      <ApplyPlanModal templateId="tpl-1" defaultStartDate="2026-04-13" onClose={() => {}} />,
      s,
    );
    expect(applyRender.container.querySelectorAll('input[type="date"], select').length).toBe(0);
    cleanup();

    renderWithProviders(<PlanTemplatesModal onClose={() => {}} />, s);
    fireEvent.click(screen.getByRole('button', { name: en.common.delete }));
    // ConfirmHost opens a confirm dialog; clicking Delete confirms removal and surfaces UndoRemovalNotice
    const confirmButtons = screen.getAllByRole('button', { name: en.common.delete });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: en.common.undo }).length).toBeGreaterThan(0);
    });
  });

  it('7. QuickStatsModal renders no native date inputs and no extra active-filter dot inside FilterToggleButton', () => {
    const s = makeBaseState();
    const { container } = renderWithProviders(
      <QuickStatsModal kind="prep" targetId="conditioning" onClose={() => {}} />,
      s,
    );

    expect(container.querySelectorAll('input[type="date"]').length).toBe(0);
    const filterBtn = screen.getByRole('button', { name: en.common.filters });
    expect(filterBtn.querySelector('.rounded-full')).toBeNull();
  });
});
