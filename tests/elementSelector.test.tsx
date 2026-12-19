import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementSelectorModal } from '../src/components/modals/ElementSelectorModal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { seedCopCatalogCache } from '../src/data/copCatalog';
import { en } from '../src/i18n/en';
import type { AppState, CopCatalogSkill } from '../src/types';

const SAMPLE_COP: CopCatalogSkill[] = [
  {
    id: 'cop-mag-FX-I.1',
    source: 'COP_2025_2028',
    discipline: 'MAG',
    apparatus: 'FX',
    codeNumber: 'I.1',
    elementGroup: 1,
    nameEn: 'Scale forward',
    nameIt: 'Bilancia avanti',
    difficultyLetter: 'A',
    difficultyValue: 0.1,
    isDismount: false,
    hasLanding: false,
    shorthandSvgPath: './cop-media/shorthands/mag/FX/FX_GR1_001.svg',
    skillImagePath: './cop-media/skills/mag/FX/FX_GR1_001.svg',
  },
  {
    id: 'cop-mag-FX-II.1',
    source: 'COP_2025_2028',
    discipline: 'MAG',
    apparatus: 'FX',
    codeNumber: 'II.1',
    elementGroup: 2,
    nameEn: 'Salto forward tucked',
    nameIt: 'Salto avanti raccolto',
    difficultyLetter: 'A',
    difficultyValue: 0.1,
    isDismount: false,
    hasLanding: true,
    shorthandSvgPath: './cop-media/shorthands/mag/FX/FX_GR2_001.svg',
    skillImagePath: './cop-media/skills/mag/FX/FX_GR2_001.svg',
  },
  {
    id: 'cop-mag-FX-III.12',
    source: 'COP_2025_2028',
    discipline: 'MAG',
    apparatus: 'FX',
    codeNumber: 'III.12',
    elementGroup: 3,
    nameEn: 'Double salto backward piked',
    nameIt: 'Doppio salto indietro carpiato',
    eponym: 'Tsukahara',
    difficultyLetter: 'D',
    difficultyValue: 0.4,
    isDismount: false,
    hasLanding: true,
    shorthandSvgPath: './cop-media/shorthands/mag/FX/FX_GR3_012.svg',
    skillImagePath: './cop-media/skills/mag/FX/FX_GR3_012.svg',
  },
  {
    id: 'cop-mag-VT-3.01',
    source: 'COP_2025_2028',
    discipline: 'MAG',
    apparatus: 'VT',
    codeNumber: '3.01',
    elementGroup: 3,
    nameEn: 'Tsukahara tucked',
    nameIt: 'Tsukahara raccolto',
    difficultyValue: 3.6,
    isDismount: false,
    hasLanding: true,
    shorthandSvgPath: null,
    skillImagePath: null,
    copMeta: { vaultGroup: 3 },
  },
];

function makeMagState(): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'p-el-sel',
      role: 'GYMNAST',
      name: 'Kohei',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
  };
}

describe('ElementSelectorModal', () => {
  beforeEach(() => {
    seedCopCatalogCache('MAG', SAMPLE_COP);
  });

  afterEach(() => {
    seedCopCatalogCache('MAG', []);
  });

  it('shows all groups and difficulties by default, filters on toggle/search, and supports add/remove/duplicate', () => {
    const onAdd = vi.fn();
    const onRemove = vi.fn();
    const onClose = vi.fn();

    render(
      <AppProvider initial={makeMagState()}>
        <ElementSelectorModal
          mode="routine"
          apparatus="FX"
          selectedCounts={new Map([['cop-mag-FX-I.1', 1]])}
          onAdd={onAdd}
          onRemove={onRemove}
          totalSelectedCount={1}
          shownDScore={0.1}
          onClose={onClose}
        />
      </AppProvider>,
    );

    // All 3 FX skills visible initially (VT excluded)
    expect(screen.getByText('Scale forward').textContent).toBe('Scale forward');
    expect(screen.getByText('Salto forward tucked').textContent).toBe('Salto forward tucked');
    expect(screen.getByText('Double salto backward piked').textContent).toBe('Double salto backward piked');
    expect(screen.queryByText('Tsukahara tucked')).toBeNull();

    // Toggle on Group I (inclusive filter)
    const groupOneBtn = screen.getByRole('button', { name: 'I' });
    fireEvent.click(groupOneBtn);
    expect(groupOneBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('Salto forward tucked')).toBeNull();

    // Reset filters
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('Salto forward tucked').textContent).toBe('Salto forward tucked');

    // Toggle on Difficulty D (inclusive filter)
    fireEvent.click(screen.getByRole('button', { name: 'D' }));
    expect(screen.getByText('Double salto backward piked').textContent).toBe('Double salto backward piked');
    expect(screen.queryByText('Scale forward')).toBeNull();

    // Search filters by eponym
    fireEvent.click(screen.getByRole('button', { name: 'D' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search elements…' }), { target: { value: 'Tsukahara' } });
    expect(screen.getByText('Double salto backward piked').textContent).toBe('Double salto backward piked');
    expect(screen.queryByText('Scale forward')).toBeNull();

    // Clear search and test add / remove / duplicate
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search elements…' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Added' }));
    expect(onRemove).toHaveBeenCalledWith('cop-mag-FX-I.1');

    fireEvent.click(screen.getByRole('button', { name: 'Add another copy' }));
    expect(onAdd).toHaveBeenCalledWith('cop-mag-FX-I.1');

    fireEvent.click(screen.getAllByRole('button', { name: 'Add element' })[0]);
    expect(onAdd).toHaveBeenCalledWith('cop-mag-FX-II.1');
  });

  it('supports vault selection mode and custom skill creation callback', () => {
    const onSelectVault = vi.fn();
    const onCreateCustom = vi.fn();

    render(
      <AppProvider initial={makeMagState()}>
        <ElementSelectorModal
          mode="vault"
          apparatus="VT"
          selectedCounts={new Map()}
          onAdd={onSelectVault}
          onRemove={vi.fn()}
          onCreateCustom={onCreateCustom}
          onClose={vi.fn()}
        />
      </AppProvider>,
    );

    expect(screen.getByText('Tsukahara tucked').textContent).toBe('Tsukahara tucked');
    expect(screen.queryByText('Scale forward')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: en.selector.selectVault }));
    expect(onSelectVault).toHaveBeenCalledWith('cop-mag-VT-3.01');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'My Vault' } });
    fireEvent.click(screen.getByRole('button', { name: /My Vault/i }));
    expect(onCreateCustom).toHaveBeenCalledWith('My Vault');
  });
});
