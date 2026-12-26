import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal } from '../src/components/common/Modal';
import { MonthCalendarModal } from '../src/components/common/MonthCalendarModal';
import { ReturnToTodayButton } from '../src/components/common/ReturnToTodayButton';
import { SearchPicker } from '../src/components/common/SearchPicker';
import { ExpandRow, Tile } from '../src/components/common/Tile';
import { DurationKeypadModal, TimeKeypadModal } from '../src/components/common/TimeKeypadModal';
import { MultiStepKeypadModal, NumericKeypadModal } from '../src/components/modals/NumericKeypadModal';
import { AppProvider, useAppUi } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { TAB_TONE } from '../src/data/apparatus';
import { translations } from '../src/i18n/translations';
import { useUnsavedGuard } from '../src/utils/useUnsavedGuard';

const en = translations.en;

function renderWithApp(ui: React.ReactElement) {
  return render(<AppProvider initial={emptyState()}>{ui}</AppProvider>);
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('Slice 1 primitives', () => {
  it('useUnsavedGuard tracks dirty state and resets baseline with or without explicit next value', () => {
    function Harness() {
      const [draft, setDraft] = useState({ name: 'Alpha', reps: 3 });
      const { dirty, resetBaseline } = useUnsavedGuard(draft);
      return (
        <div>
          <span data-testid="dirty">{String(dirty)}</span>
          <button type="button" onClick={() => setDraft({ name: 'Beta', reps: 3 })}>edit</button>
          <button type="button" onClick={() => resetBaseline()}>reset-current</button>
          <button type="button" onClick={() => resetBaseline({ name: 'Gamma', reps: 5 })}>reset-explicit</button>
        </div>
      );
    }

    render(<Harness />);
    expect(screen.getByTestId('dirty').textContent).toBe('false');

    fireEvent.click(screen.getByText('edit'));
    expect(screen.getByTestId('dirty').textContent).toBe('true');

    fireEvent.click(screen.getByText('reset-current'));
    expect(screen.getByTestId('dirty').textContent).toBe('false');

    fireEvent.click(screen.getByText('reset-explicit'));
    expect(screen.getByTestId('dirty').textContent).toBe('true');
  });

  it('Modal unsaved guard routes Back -> Discard to onBack and Close -> Discard to onClose', () => {
    const onBack = vi.fn();
    const onClose = vi.fn();
    const onSave = vi.fn();

    renderWithApp(
      <Modal
        title="Edit Item"
        onBack={onBack}
        onClose={onClose}
        unsaved={{ dirty: true, onSave }}
      >
        <p>Body</p>
      </Modal>,
    );

    fireEvent.click(screen.getByRole('button', { name: en.common.back }));
    expect(screen.getByText(en.confirm.discardTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.confirm.discard }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: en.common.close }));
    expect(screen.getByText(en.confirm.discardTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.confirm.discard }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('Tile and ExpandRow keep trailing chevrons out of tab order, toggle on click, and omit empty summary', () => {
    const onTileToggle = vi.fn();
    const onRowToggle = vi.fn();

    const { container } = renderWithApp(
      <div>
        <Tile
          tone="FX"
          icon={<span>I</span>}
          code="FX"
          label="Floor Exercise"
          expanded={false}
          onToggle={onTileToggle}
        >
          <p>Tile body</p>
        </Tile>
        <ExpandRow
          header={<span>Row header</span>}
          open={false}
          onToggle={onRowToggle}
        >
          <p>Row body</p>
        </ExpandRow>
      </div>,
    );

    expect(screen.queryAllByRole('button', { name: en.common.expand })).toHaveLength(0);
    const tileChevron = container.querySelector('.kh-tile-chevron') as HTMLElement;
    const rowChevron = container.querySelector('.kh-mini-btn[aria-hidden="true"]') as HTMLElement;
    expect(tileChevron.getAttribute('aria-hidden')).toBe('true');
    expect(rowChevron).toBeTruthy();

    fireEvent.click(tileChevron);
    fireEvent.click(rowChevron);
    expect(onTileToggle).toHaveBeenCalledTimes(1);
    expect(onRowToggle).toHaveBeenCalledTimes(1);

    const tileSection = container.querySelector('section.kh-tile');
    expect(tileSection).not.toBeNull();
    const summaryEl = tileSection?.querySelector('span.mt-0\\.5');
    expect(summaryEl).toBeNull();
  });

  it('Tile renders paired compact grid cards, lone full-width collapsed tiles, and expands in place', () => {
    const onToggle = vi.fn();
    const onAdd = vi.fn();

    const paired = renderWithApp(
      <Tile
        tone="FX"
        icon={<svg width="22" height="22" />}
        code="Floor"
        label="Floor"
        compact
        spanFull={false}
        empty
        compactSummary="No logs yet"
        summary="No logs yet"
        expanded={false}
        onToggle={onToggle}
        onAdd={onAdd}
        addLabel="Log Floor"
      >
        <p>Expanded body</p>
      </Tile>,
    );

    const pairedSection = paired.container.querySelector('section.kh-tile')!;
    expect(pairedSection.className).toContain('col-span-1');
    expect(pairedSection.getAttribute('data-compact-layout')).toBe('grid');
    expect(pairedSection.textContent).toContain('Floor');
    expect(pairedSection.textContent).toContain('No logs yet');
    expect(pairedSection.querySelector('.kh-tile-icon-lg')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Log Floor' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledTimes(0);

    fireEvent.click(pairedSection.querySelector('button[aria-expanded="false"]')!);
    expect(onToggle).toHaveBeenCalledTimes(1);
    paired.unmount();

    const lone = renderWithApp(
      <Tile
        tone="FX"
        icon={<svg width="22" height="22" />}
        code="Floor"
        label="Floor"
        compact
        spanFull
        compactSummary="R 2/3"
        summary="R 2/3 · S 1/2"
        expanded={false}
        onToggle={onToggle}
        onAdd={onAdd}
        addLabel="Log Floor"
      >
        <p>Expanded body</p>
      </Tile>,
    );

    const loneSection = lone.container.querySelector('section.kh-tile')!;
    expect(loneSection.className).toContain('col-span-2');
    expect(loneSection.getAttribute('data-compact-layout')).toBe('lone');
    expect(loneSection.querySelector('.kh-tile-icon-lone')).not.toBeNull();
    expect(loneSection.textContent).toContain('R 2/3 · S 1/2');
    lone.unmount();

    const expandedTile = renderWithApp(
      <Tile
        tone="FX"
        icon={<svg width="22" height="22" />}
        code="Floor"
        label="Floor"
        compact
        spanFull={false}
        compactSummary="R 2/3"
        summary="R 2/3 · S 1/2"
        expanded
        onToggle={onToggle}
        onAdd={onAdd}
        addLabel="Log Floor"
      >
        <p>Expanded body</p>
      </Tile>,
    );

    const expandedSection = expandedTile.container.querySelector('section.kh-tile')!;
    expect(expandedSection.className).toContain('col-span-2');
    expect(expandedSection.getAttribute('data-compact-layout')).toBeNull();
    expect(expandedSection.textContent).toContain('Expanded body');
  });

  it('SearchPicker reveals the clear button when typing and clears the query on click', () => {
    renderWithApp(
      <SearchPicker
        items={[
          { id: '1', label: 'Back Handspring', recency: '2026-01-01T00:00:00Z', isPersonal: true },
        ]}
        onPick={vi.fn()}
        placeholder="Search skills"
      />,
    );

    const input = screen.getByRole('searchbox', { name: 'Search skills' }) as HTMLInputElement;
    expect(screen.queryByRole('button', { name: en.common.clear })).toBeNull();

    fireEvent.change(input, { target: { value: 'Back' } });
    expect(input.value).toBe('Back');

    const clearBtn = screen.getByRole('button', { name: en.common.clear });
    fireEvent.click(clearBtn);
    expect(input.value).toBe('');
    expect(screen.queryByRole('button', { name: en.common.clear })).toBeNull();
  });

  it('ReturnToTodayButton defaults data-tone to TAB_TONE[activeTab] and honors an explicit tone override', () => {
    function Harness() {
      const { activeTab, setActiveTab } = useAppUi();
      return (
        <div>
          <span data-testid="tab">{activeTab}</span>
          <button type="button" onClick={() => setActiveTab('plan')}>go-plan</button>
          <ReturnToTodayButton label="Today" onClick={vi.fn()} />
          <ReturnToTodayButton label="Override" onClick={vi.fn()} tone="VT" />
        </div>
      );
    }

    renderWithApp(<Harness />);

    const activeTab = screen.getByTestId('tab').textContent as keyof typeof TAB_TONE;
    const defaultBtn = screen.getByRole('button', { name: 'Today' });
    const overrideBtn = screen.getByRole('button', { name: 'Override' });

    expect(defaultBtn.getAttribute('data-tone')).toBe(TAB_TONE[activeTab]);
    expect(overrideBtn.getAttribute('data-tone')).toBe('VT');

    act(() => {
      fireEvent.click(screen.getByText('go-plan'));
    });
    expect(defaultBtn.getAttribute('data-tone')).toBe(TAB_TONE.plan);
    expect(overrideBtn.getAttribute('data-tone')).toBe('VT');
  });

  it('MonthCalendarModal week mode renders max-w-12 day buttons and appends markedAriaSuffix on marked dates', () => {
    renderWithApp(
      <MonthCalendarModal
        mode="week"
        title="Pick week"
        anchorDate="2026-06-15"
        selectedWeekStart="2026-06-15"
        markedDates={new Set(['2026-06-16'])}
        markedAriaSuffix="Planned"
        prevLabel="Prev"
        nextLabel="Next"
        footerLabel="This week"
        onFooterClick={vi.fn()}
        onSelectDay={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const markedBtn = screen.getByRole('button', { name: /Planned$/ });
    expect(markedBtn.className).toContain('max-w-12');
    expect(markedBtn.getAttribute('aria-label')).toContain(' · Planned');

    const unmarkedBtn = screen.getByRole('button', { name: /15/ });
    expect(unmarkedBtn.className).toContain('max-w-12');
    expect(unmarkedBtn.getAttribute('aria-label')).not.toContain('Planned');
  });

  it('TimeKeypadModal and DurationKeypadModal expose tablist/tabs, commit via header Done, support 2-digit hours, and open on minutes when maxHours is 0', () => {
    const onSaveTime = vi.fn();
    const onCloseTime = vi.fn();

    renderWithApp(
      <TimeKeypadModal
        title="Start time"
        value="09:30"
        onSave={onSaveTime}
        onClose={onCloseTime}
      />,
    );

    const tablist = screen.getByRole('tablist', { name: 'Start time' });
    expect(tablist).toBeTruthy();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');

    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(onSaveTime).toHaveBeenCalledWith('09:30');
    expect(onCloseTime).toHaveBeenCalledTimes(1);

    cleanup();

    const onSaveDurLong = vi.fn();
    renderWithApp(
      <DurationKeypadModal
        title="Long duration"
        initialMinutes={90}
        min={15}
        max={600}
        onSave={onSaveDurLong}
        onClose={vi.fn()}
      />,
    );

    const longTabs = screen.getAllByRole('tab');
    expect(longTabs[0].getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '0' }));
    expect(longTabs[0].textContent).toContain('10');
    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(onSaveDurLong).toHaveBeenCalledWith(600);

    cleanup();

    const onSaveDurShort = vi.fn();
    renderWithApp(
      <DurationKeypadModal
        title="Short duration"
        initialMinutes={20}
        min={5}
        max={45}
        onSave={onSaveDurShort}
        onClose={vi.fn()}
      />,
    );

    const shortTabs = screen.getAllByRole('tab');
    expect(shortTabs[0].getAttribute('aria-selected')).toBe('false');
    expect(shortTabs[1].getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(onSaveDurShort).toHaveBeenCalledWith(35);
  });

  it('NumericKeypadModal commits decimals, negative signs, clamping, and empty-as-undefined', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    renderWithApp(
      <NumericKeypadModal
        title="Delta"
        initialValue={undefined}
        allowDecimal
        allowSign
        allowEmpty
        min={-50}
        max={25}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    // Negative decimal: -12.34
    fireEvent.click(screen.getByRole('button', { name: '±' }));
    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '.' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(onSave).toHaveBeenLastCalledWith(-12.34);

    cleanup();

    // Clamping above max (99 -> 25)
    renderWithApp(
      <NumericKeypadModal
        title="Clamped"
        initialValue={undefined}
        allowDecimal
        allowSign
        allowEmpty
        min={-50}
        max={25}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(onSave).toHaveBeenLastCalledWith(25);

    cleanup();

    // Empty-as-undefined
    renderWithApp(
      <NumericKeypadModal
        title="Empty"
        initialValue={10}
        allowDecimal
        allowSign
        allowEmpty
        min={0}
        max={25}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: en.common.clear }));
    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(onSave).toHaveBeenLastCalledWith(undefined);
  });

  it('MultiStepKeypadModal advances via Next, supports direct tab jump and clamping, and commits all values on Done', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    renderWithApp(
      <MultiStepKeypadModal
        title="Tabata"
        tone="COND"
        initialStepKey="work"
        steps={[
          { key: 'work', label: 'Work (s)', value: 40, suffix: 's', min: 1, max: 600, allowEmpty: false },
          { key: 'rest', label: 'Rest (s)', value: 20, suffix: 's', min: 0, max: 60, allowEmpty: false },
        ]}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    // Replace initial 40 with 45 on step 1
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));

    // Primary button says Next on step 1 and advances without closing
    fireEvent.click(screen.getByRole('button', { name: en.common.next }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    // Enter 95 on step 2 (exceeds max 60 -> clamped to 60 on commit)
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));

    // Jump back to tab 1 and verify draft 45 was preserved
    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[0]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    // Commit from header Done
    fireEvent.click(screen.getAllByRole('button', { name: en.common.done })[0]);
    expect(onSave).toHaveBeenCalledWith({ work: 45, rest: 60 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
