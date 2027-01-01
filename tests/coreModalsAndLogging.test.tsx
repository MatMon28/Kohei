import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmHost } from '../src/components/common/Modal';
import { UndoRemovalNotice } from '../src/components/common/UndoRemovalNotice';
import { DeleteDataModal } from '../src/components/modals/DeleteDataModal';
import { DScoreWarningsList } from '../src/components/modals/FgiRoutineShared';
import { LogAttemptModal } from '../src/components/modals/LogAttemptModal';
import { MeetModal } from '../src/components/modals/MeetModal';
import { RestorePreviewModal } from '../src/components/modals/RestorePreviewModal';
import { RoutineBuilderModal } from '../src/components/modals/RoutineBuilderModal';
import { AppProvider, useApp } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { translations } from '../src/i18n/translations';
import type { AppState } from '../src/types';
import { createBackupJson, parseBackupJson } from '../src/utils/backup';

const en = translations.en;

function makeGymnastState(overrides?: Partial<AppState>): AppState {
  const base = emptyState();
  base.profile = {
    id: 'p-leo',
    role: 'GYMNAST',
    name: 'Leo',
    discipline: 'MAG',
    category: 'SENIOR',
    language: 'en',
    regionalProgram: 'NONE',
    onboardingCompleted: true,
  };
  return { ...base, ...overrides };
}

function renderWithInspector(ui: React.ReactElement, state: AppState) {
  let latest: AppState = state;
  function Spy() {
    const { state: s } = useApp();
    latest = s;
    return null;
  }
  const view = render(
    <AppProvider initial={state}>
      <FocusProvider>
        <Spy />
        {ui}
        <ConfirmHost />
        <UndoRemovalNotice />
      </FocusProvider>
    </AppProvider>,
  );
  return { ...view, getState: () => latest };
}

function enterKeypadDigits(value: string) {
  for (const ch of value) {
    fireEvent.click(screen.getByRole('button', { name: ch }));
  }
}

describe('Core modals & logging workflows', () => {
  it('LogAttemptModal logs nailed/missed attempts immediately, deletes with Undo, and switches to Skill mode', async () => {
    const state = makeGymnastState({
      routines: [
        {
          id: 'r-fx',
          apparatus: 'FX',
          discipline: 'MAG',
          category: 'SENIOR',
          name: 'Floor A',
          isVault: false,
          slots: [],
          useManualDScore: true,
          manualDScore: 5.2,
          notes: '',
          updatedAt: '2026-04-15T00:00:00.000Z',
          isArchived: false,
        },
      ],
    });
    state.settings.lastLogPreferences = {
      byApparatus: { FX: { kind: 'ROUTINE', targetId: 'r-fx' } },
      byTarget: {},
    };

    const { getState } = renderWithInspector(
      <LogAttemptModal apparatus="FX" date="2026-04-15" onClose={() => {}} />,
      state,
    );

    expect(screen.getByText('Floor A')).toBeTruthy();
    const nailedButtons = screen.getAllByRole('button', { name: en.log.success });
    const missedButtons = screen.getAllByRole('button', { name: en.log.fail });

    // Tap Nailed then Missed on the active Routine pane
    fireEvent.click(nailedButtons[0]);
    fireEvent.click(missedButtons[0]);

    expect(getState().routineAttempts).toHaveLength(2);
    expect(getState().routineAttempts.map((a) => a.nailed)).toEqual([true, false]);
    expect(screen.getByText('1/2')).toBeTruthy();

    // Newest attempt (Missed) is auto-selected; delete it and verify Undo restores it
    fireEvent.click(screen.getByRole('button', { name: en.log.deleteAttempt }));
    expect(getState().routineAttempts).toHaveLength(1);
    expect(screen.getByText('1/1')).toBeTruthy();

    const undoButtons = screen.getAllByRole('button', { name: en.common.undo });
    fireEvent.click(undoButtons[undoButtons.length - 1]);
    await waitFor(() => {
      expect(getState().routineAttempts).toHaveLength(2);
    });

    // Switch to Skill tab -> picker opens without a selected skill yet
    fireEvent.click(screen.getByRole('tab', { name: en.terms.skill }));
    expect(screen.getAllByPlaceholderText(en.log.searchSkill).length).toBeGreaterThan(0);
  });

  it('MeetModal computes D+E-ND, averages 2 vaults with same-group warning, and saves All-Around total', () => {
    const state = makeGymnastState({
      routines: [
        {
          id: 'vt-1',
          apparatus: 'VT',
          discipline: 'MAG',
          category: 'SENIOR',
          name: 'Handspring Double Front',
          isVault: true,
          vaultGroup: 1,
          slots: [],
          useManualDScore: true,
          manualDScore: 5.0,
          notes: '',
          updatedAt: '2026-04-15T00:00:00.000Z',
          isArchived: false,
        },
        {
          id: 'vt-2',
          apparatus: 'VT',
          discipline: 'MAG',
          category: 'SENIOR',
          name: 'Handspring 2/1',
          isVault: true,
          vaultGroup: 1,
          slots: [],
          useManualDScore: true,
          manualDScore: 4.8,
          notes: '',
          updatedAt: '2026-04-15T00:00:00.000Z',
          isArchived: false,
        },
      ],
      competitions: [
        {
          id: 'meet-1',
          name: 'Regional Final',
          date: '2026-04-15',
          discipline: 'MAG',
          category: 'SENIOR',
          competitionContext: 'INDIVIDUAL',
          allAroundTotal: 0,
          events: [
            { apparatus: 'FX', fallCount: 0, routineMode: 'NONE', skillOverrides: [] },
            { apparatus: 'VT', fallCount: 0, routineMode: 'NONE', skillOverrides: [], vaults: [{}] },
          ],
        },
      ],
    });

    const onClose = vi.fn();
    const { getState } = renderWithInspector(
      <MeetModal meetId="meet-1" onClose={onClose} />,
      state,
    );

    const sections = document.querySelectorAll('section');
    const fxSection = Array.from(sections).find((el) => el.getAttribute('data-tone') === 'FX') as HTMLElement;
    const vtSection = Array.from(sections).find((el) => el.getAttribute('data-tone') === 'VT') as HTMLElement;
    expect(fxSection).toBeTruthy();
    expect(vtSection).toBeTruthy();

    // FX: enter D=5.4, E=8.5, ND=0.3 -> Final = 13.600
    fireEvent.click(within(fxSection).getByRole('button', { name: en.comp.d }));
    enterKeypadDigits('5.4');
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${en.comp.e}`, 'i') }));
    enterKeypadDigits('8.5');
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^${en.comp.ndShort}`, 'i') }));
    enterKeypadDigits('0.3');
    fireEvent.click(screen.getByRole('button', { name: en.common.done }));
    expect(within(fxSection).getByText('13.600')).toBeTruthy();

    // VT: switch to 2 vaults, pick two Group I vaults -> triggers VT_SAME_GROUP_WARNING
    fireEvent.click(within(vtSection).getByRole('button', { name: en.comp.twoVaults }));

    const vaultSearchInputs = within(vtSection).getAllByPlaceholderText(en.comp.searchVault);
    expect(vaultSearchInputs).toHaveLength(2);
    fireEvent.focus(vaultSearchInputs[0]);
    fireEvent.click(screen.getByText('Handspring Double Front'));

    const remainingSearch = within(vtSection).getByPlaceholderText(en.comp.searchVault);
    fireEvent.focus(remainingSearch);
    fireEvent.click(screen.getByText('Handspring 2/1'));

    const warningPill = within(vtSection).getByRole('button', { name: en.dscore.warningOne });
    expect(warningPill).toBeTruthy();
    fireEvent.click(warningPill);
    const warningsDialog = screen.getByRole('dialog', { name: en.dscore.warningsModalTitle });
    expect(within(warningsDialog).getByText(en.dscore.warnings.VT_SAME_GROUP_WARNING)).toBeTruthy();
    fireEvent.click(within(warningsDialog).getByRole('button', { name: en.common.done }));
    expect(screen.queryByRole('dialog', { name: en.dscore.warningsModalTitle })).toBeNull();

    // Enter E=9.0 for Vault 1 (D=5.0 auto -> 14.000) and E=8.8 for Vault 2 (D=4.8 auto -> 13.600)
    const vtEButtons = within(vtSection).getAllByRole('button', { name: en.comp.e });
    fireEvent.click(vtEButtons[0]);
    enterKeypadDigits('9.0');
    fireEvent.click(screen.getByRole('button', { name: en.common.done }));

    fireEvent.click(vtEButtons[1]);
    enterKeypadDigits('8.8');
    fireEvent.click(screen.getByRole('button', { name: en.common.done }));

    // Average of 14.000 and 13.600 is 13.800; All-Around total = 13.600 + 13.800 = 27.400
    expect(within(vtSection).getAllByText('13.800').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('27.400')).toBeTruthy();

    // Save meet and verify persisted values
    fireEvent.click(screen.getByRole('button', { name: en.common.save }));
    expect(onClose).toHaveBeenCalledTimes(1);
    const saved = getState().competitions.find((c) => c.id === 'meet-1');
    expect(saved?.allAroundTotal).toBe(27.4);
    expect(saved?.events.find((e) => e.apparatus === 'FX')?.finalScore).toBe(13.6);
    expect(saved?.events.find((e) => e.apparatus === 'VT')?.finalScore).toBe(13.8);
  });

  it('RestorePreviewModal gates MERGE on conflict resolution and alerts on discipline mismatch', () => {
    const localState = makeGymnastState({
      routines: [
        {
          id: 'r-conflict',
          apparatus: 'FX',
          discipline: 'MAG',
          category: 'SENIOR',
          name: 'Local Routine',
          isVault: false,
          slots: [],
          useManualDScore: true,
          manualDScore: 4.5,
          notes: '',
          updatedAt: '2026-04-15T00:00:00.000Z',
          isArchived: false,
        },
      ],
    });

    const backupState = makeGymnastState({
      profile: {
        id: 'p-elena',
        role: 'GYMNAST',
        name: 'Elena',
        discipline: 'WAG',
        category: 'SENIOR',
        language: 'en',
        onboardingCompleted: true,
      },
      routines: [
        {
          id: 'r-conflict',
          apparatus: 'FX',
          discipline: 'WAG',
          category: 'SENIOR',
          name: 'Backup Routine',
          isVault: false,
          slots: [],
          useManualDScore: true,
          manualDScore: 5.3,
          notes: '',
          updatedAt: '2026-04-15T00:00:00.000Z',
          isArchived: false,
        },
      ],
    });

    const parsed = parseBackupJson(createBackupJson(backupState));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const onApply = vi.fn();
    renderWithInspector(
      <RestorePreviewModal envelope={parsed.envelope} onApply={onApply} onClose={() => {}} />,
      localState,
    );

    const applyBtn = screen.getByRole('button', { name: en.backup.applyRestore }) as HTMLButtonElement;
    // REPLACE mode does not require conflict priority selection
    expect(applyBtn.disabled).toBe(false);

    // Switching to MERGE surfaces discipline mismatch alert and disables Apply until conflict priority is chosen
    fireEvent.click(screen.getByRole('button', { name: new RegExp(en.backup.modeMerge, 'i') }));
    expect(screen.getByRole('alert').textContent).toContain(en.backup.disciplineMismatch);
    expect(applyBtn.disabled).toBe(true);

    // Choose "Prefer backup" -> Apply enables and passes ('MERGE', 'backup', 'GYMNAST')
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(en.backup.preferBackup, 'i') }));
    expect(applyBtn.disabled).toBe(false);
    fireEvent.click(applyBtn);

    expect(onApply).toHaveBeenCalledWith('MERGE', 'backup', 'GYMNAST');
  });

  it('DeleteDataModal disables non-dated categories in Date range mode while keeping dated ones selectable', () => {
    const state = makeGymnastState({
      routines: [
        {
          id: 'r-1',
          apparatus: 'FX',
          discipline: 'MAG',
          category: 'SENIOR',
          name: 'Floor A',
          isVault: false,
          slots: [],
          useManualDScore: false,
          notes: '',
          updatedAt: '2026-04-15T00:00:00.000Z',
          isArchived: false,
        },
      ],
      routineAttempts: [
        {
          id: 'ra-1',
          routineId: 'r-1',
          apparatus: 'FX',
          date: '2026-04-15',
          loggedAt: '2026-04-15T10:00:00.000Z',
          routineType: 'FULL',
          nailed: true,
        },
      ],
    });

    renderWithInspector(
      <DeleteDataModal onClose={() => {}} onDeleted={() => {}} onResetAll={async () => {}} />,
      state,
    );

    const routinesCheckbox = screen.getByRole('checkbox', { name: new RegExp(en.deleteData.categories.routines.label, 'i') }) as HTMLButtonElement;
    const attemptsCheckbox = screen.getByRole('checkbox', { name: new RegExp(en.deleteData.categories.attempts.label, 'i') }) as HTMLButtonElement;
    expect(routinesCheckbox.disabled).toBe(false);
    expect(attemptsCheckbox.disabled).toBe(false);

    // Switch to Date range -> non-dated categories become disabled with "All dates only" badge
    fireEvent.click(screen.getByRole('button', { name: en.deleteData.dateRange }));
    expect(routinesCheckbox.disabled).toBe(true);
    expect(attemptsCheckbox.disabled).toBe(false);
    expect(screen.getAllByText(en.deleteData.allDatesOnly).length).toBeGreaterThanOrEqual(1);

    // Select all only checks dated categories, leaving non-dated categories unchecked
    fireEvent.click(screen.getByRole('button', { name: en.common.selectAll }));
    expect(attemptsCheckbox.getAttribute('aria-checked')).toBe('true');
    expect(routinesCheckbox.getAttribute('aria-checked')).toBe('false');
  });

  it('RoutineBuilderModal guards unsaved changes (disabling Save when unnamed) and persists manual D-score routine', () => {
    const state = makeGymnastState();
    const onSaved = vi.fn();
    const onClose = vi.fn();

    const { getState } = renderWithInspector(
      <RoutineBuilderModal apparatus="FX" onSaved={onSaved} onClose={onClose} />,
      state,
    );

    // Dirty the draft by setting a manual D-score via the D-Score tile without typing a title
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${en.routinesTab.dScore}`, 'i') }));
    enterKeypadDigits('5.8');
    fireEvent.click(screen.getByRole('button', { name: en.common.done }));
    fireEvent.click(screen.getByRole('button', { name: en.common.close }));

    // Unsaved-changes dialog opens with Save disabled (title is empty)
    const unsavedDialog = screen.getByRole('dialog', { name: en.confirm.discardTitle });
    const dialogSaveBtn = within(unsavedDialog).getByRole('button', { name: en.common.save }) as HTMLButtonElement;
    expect(dialogSaveBtn.disabled).toBe(true);

    // Cancel closing, enter title, and save
    fireEvent.click(within(unsavedDialog).getByRole('button', { name: en.common.cancel }));
    expect(screen.queryByRole('dialog', { name: en.confirm.discardTitle })).toBeNull();

    fireEvent.change(screen.getByLabelText(en.routinesTab.routineName), { target: { value: 'Nationals FX' } });

    fireEvent.click(screen.getByRole('button', { name: en.common.save }));
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    const savedId = onSaved.mock.calls[0][0] as string;
    const saved = getState().routines.find((r) => r.id === savedId);
    expect(saved?.name).toBe('Nationals FX');
    expect(saved?.apparatus).toBe('FX');
    expect(saved?.useManualDScore).toBe(true);
    expect(saved?.manualDScore).toBe(5.8);
  });

  it('DScoreWarningsList renders a compact clickable pill, opens modal with affected element names, and closes on Done', () => {
    const state = makeGymnastState({
      skills: [
        {
          id: 'sk-dup',
          apparatus: 'FX',
          discipline: 'MAG',
          nameEn: 'Double Layout',
          source: 'CUSTOM',
          difficultyLetter: 'E',
          difficultyValue: 0.5,
          elementGroup: 3,
          hasLanding: true,
          shorthandSvgPath: null,
          tags: [],
          createdAt: '2026-04-15T00:00:00.000Z',
        },
      ],
    });

    renderWithInspector(
      <DScoreWarningsList
        warnings={['DUPLICATE_ELEMENT', 'MISSING_DISMOUNT']}
        breakdown={[
          {
            slotId: 'slot-1',
            skillId: 'sk-dup',
            counted: false,
            difficultyValue: 0.5,
            connectionValue: 0,
            autoConnectionBonus: 0,
            effectiveConnectionBonus: 0,
            excludedReason: 'DUPLICATE_ELEMENT',
          },
        ]}
      />,
      state,
    );

    const pill = screen.getByRole('button', { name: '2 warnings' });
    expect(pill).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: en.dscore.warningsModalTitle })).toBeNull();

    fireEvent.click(pill);
    const dialog = screen.getByRole('dialog', { name: en.dscore.warningsModalTitle });
    expect(within(dialog).getByText(en.dscore.warnings.DUPLICATE_ELEMENT)).toBeTruthy();
    expect(within(dialog).getByText(en.dscore.warnings.MISSING_DISMOUNT)).toBeTruthy();
    expect(within(dialog).getByText('Affected: Double Layout')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: en.common.done }));
    expect(screen.queryByRole('dialog', { name: en.dscore.warningsModalTitle })).toBeNull();
  });
});
