import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  GamA1CompulsoryCard,
  GamBonusToggleList,
  GamDScoreBar,
  GamMtPairEditor,
  GamVaultEditor,
} from '../src/components/modals/GamRoutineParts';
import { GamSkillCard, GamSourceControls } from '../src/components/modals/GamSelectorParts';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { GAM_SILVER_BONUSES, getGamSilverSkillById } from '../src/data/gamSilverCatalog';
import { calculateGamSilverDScore } from '../src/engine/dscore/gamSilver';
import { en } from '../src/i18n/en';
import type { AppState, Routine } from '../src/types';

function makeGamState(): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'p-gam',
      role: 'GYMNAST',
      name: 'Marco',
      discipline: 'MAG',
      category: 'ALLIEVE',
      track: 'SILVER',
      gamSilverLevel: 'LA',
      gamSilverAgeGroup: 'A1',
      language: 'en',
      onboardingCompleted: true,
    },
  };
}

describe('GAM Routine & Selector UI Parts', () => {
  it('displays computed D-score and handles bonus toggles, compulsory load, and A1 bonus switch interactions', () => {
    const routine: Routine = {
      id: 'r-fx',
      name: 'FX Silver LA',
      discipline: 'MAG',
      category: 'ALLIEVE',
      apparatus: 'FX',
      isVault: false,
      track: 'SILVER',
      gamSilverLevel: 'LA',
      gamBonusIds: ['gam-silver:bonus:fx-gb1-staccata'],
      slots: [
        { slotId: 's1', skillId: 'gam-silver:2026:P:fx-g1-staccata-a', order: 0 },
      ],
      notes: '',
      isArchived: false,
      updatedAt: '',
    };
    const skill = getGamSilverSkillById('gam-silver:2026:P:fx-g1-staccata-a')!;
    const dResult = calculateGamSilverDScore(routine, [skill], { discipline: 'MAG', category: 'ALLIEVE' });
    const onBonusChange = vi.fn();
    const onLoadA1 = vi.fn();
    const onToggleA1 = vi.fn();

    render(
      <AppProvider initial={makeGamState()}>
        <GamDScoreBar apparatus="FX" dResult={dResult} shownD={dResult.total ?? undefined} useManualDScore={false} />
        <GamBonusToggleList
          apparatus="FX"
          bonuses={GAM_SILVER_BONUSES.filter((b) => b.apparatus === 'FX' && b.allowedLevels.includes('LA'))}
          selectedIds={['gam-silver:bonus:fx-gb1-staccata']}
          onChange={onBonusChange}
        />
        <GamA1CompulsoryCard
          apparatus="FX"
          hasLoadedAll={false}
          onLoadCompulsory={onLoadA1}
          a1BonusEnabled={false}
          onToggleA1Bonus={onToggleA1}
        />
      </AppProvider>,
    );

    expect(screen.getByText('0.60').textContent).toBe('0.60');

    // Deselecting an active bonus emits updated bonus ID array
    const pressedBonus = screen.getAllByRole('button', { pressed: true })[0];
    fireEvent.click(pressedBonus);
    expect(onBonusChange).toHaveBeenCalledWith([]);

    // Loading compulsory slots and toggling A1 bonus switch
    fireEvent.click(screen.getByText(en.gamDscore.loadA1Compulsory));
    expect(onLoadA1).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('switch'));
    expect(onToggleA1).toHaveBeenCalledWith(true);
  });

  it('handles vault/MT editors, source/bonus-only filters, and skill card add/remove interactions', () => {
    const vtSkill = getGamSilverSkillById('gam-silver:2026:VT:vt-p-flic-avanti')!;
    const vtResult = calculateGamSilverDScore(
      {
        id: 'r-vt',
        name: 'VT LA',
        discipline: 'MAG',
        category: 'ALLIEVE',
        apparatus: 'VT',
        isVault: true,
        track: 'SILVER',
        gamSilverLevel: 'LA',
        slots: [{ slotId: 's1', skillId: vtSkill.id, order: 0 }],
        notes: '',
        isArchived: false,
        updatedAt: '',
      },
      [vtSkill],
      { discipline: 'MAG', category: 'ALLIEVE' },
    );

    const mt1 = getGamSilverSkillById('gam-silver:2026:MT:mt-m1-flic-avanti')!;
    const mt2 = getGamSilverSkillById('gam-silver:2026:MT:mt-m2-tuffo')!;
    const mtResult = calculateGamSilverDScore(
      {
        id: 'r-mt',
        name: 'MT LA',
        discipline: 'MAG',
        category: 'ALLIEVE',
        apparatus: 'MT',
        isVault: false,
        track: 'SILVER',
        gamSilverLevel: 'LA',
        gamSilverAgeGroup: 'A1',
        slots: [
          { slotId: 'm1', skillId: mt1.id, order: 0 },
          { slotId: 'm2', skillId: mt2.id, order: 1 },
        ],
        notes: '',
        isArchived: false,
        updatedAt: '',
      },
      [mt1, mt2],
      { discipline: 'MAG', category: 'ALLIEVE' },
    );

    const onToggleManual = vi.fn();
    const onChangeSource = vi.fn();
    const onToggleBonusOnly = vi.fn();
    const onAdd = vi.fn();
    const onRemove = vi.fn();

    render(
      <AppProvider initial={makeGamState()}>
        <GamVaultEditor
          gamSilverLevel="LA"
          vault1Id={vtSkill.id}
          vault2Id={undefined}
          onChangeVault1={vi.fn()}
          onChangeVault2={vi.fn()}
          dResult={vtResult}
          shownD={vtResult.total ?? undefined}
          useManualDScore={false}
          onToggleManual={onToggleManual}
          manualDScore={undefined}
          onChangeManualD={vi.fn()}
        />
        <GamMtPairEditor
          level="LA"
          ageGroup="A1"
          jump1Id={mt1.id}
          jump2Id={mt2.id}
          onChangeJump1={vi.fn()}
          onChangeJump2={vi.fn()}
          dResult={mtResult}
          shownD={mtResult.total ?? undefined}
          useManualDScore={false}
          onToggleManual={vi.fn()}
          manualDScore={undefined}
          onChangeManualD={vi.fn()}
        />
        <GamSourceControls
          apparatus="FX"
          source="PREP"
          onChangeSource={onChangeSource}
          bonusOnly={false}
          onToggleBonusOnly={onToggleBonusOnly}
        />
        <GamSkillCard
          skill={mt1}
          apparatus="MT"
          mode="routine"
          count={1}
          isBonus
          onOpenDetail={vi.fn()}
          onAdd={onAdd}
          onRemove={onRemove}
        />
      </AppProvider>,
    );

    expect(screen.getByText('2.10').textContent).toBe('2.10');
    expect(screen.getByText('1.25').textContent).toBe('1.25');

    // Toggle manual D-score switch on GamVaultEditor
    fireEvent.click(screen.getAllByRole('switch')[0]);
    expect(onToggleManual).toHaveBeenCalledWith(true);

    // Switch source to COP and toggle bonus-only filter
    fireEvent.click(screen.getByRole('button', { name: en.selector.silverSourceCop }));
    expect(onChangeSource).toHaveBeenCalledWith('COP');
    fireEvent.click(screen.getByRole('button', { name: new RegExp(en.selector.gamBonusOnly, 'i') }));
    expect(onToggleBonusOnly).toHaveBeenCalledWith(true);

    // GamSkillCard remove & duplicate callbacks
    fireEvent.click(screen.getByRole('button', { name: 'Added' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Add another copy' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
