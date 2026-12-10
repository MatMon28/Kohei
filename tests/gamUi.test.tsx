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
import { GAM_SILVER_BONUSES, getGamSilverSkillById } from '../src/data/gamSilverCatalog';
import { calculateGamSilverDScore } from '../src/engine/dscore/gamSilver';
import { en } from '../src/i18n/en';
import type { Routine, Skill } from '../src/types';

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    t: en,
    lang: 'en',
    code: (ap: string) => ap,
    apparatusName: (ap: string) => ap,
    apparatusList: ['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'MT'],
    allSkills: [],
    skillName: (s: Skill) => s.nameEn,
    openModal: vi.fn(),
  }),
}));

describe('GAM Routine & Selector UI Parts', () => {
  it('renders GamDScoreBar, GamBonusToggleList, and GamA1CompulsoryCard', () => {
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
      <>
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
      </>,
    );

    expect(screen.getByText('0.60')).toBeTruthy();
    fireEvent.click(screen.getByText(en.gamDscore.loadA1Compulsory));
    expect(onLoadA1).toHaveBeenCalledTimes(1);
  });

  it('renders GamVaultEditor, GamMtPairEditor, GamSourceControls, and GamSkillCard', () => {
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

    render(
      <>
        <GamVaultEditor
          gamSilverLevel="LA"
          vault1Id={vtSkill.id}
          vault2Id={undefined}
          onChangeVault1={vi.fn()}
          onChangeVault2={vi.fn()}
          dResult={vtResult}
          shownD={vtResult.total ?? undefined}
          useManualDScore={false}
          onToggleManual={vi.fn()}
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
          onChangeSource={vi.fn()}
          bonusOnly={false}
          onToggleBonusOnly={vi.fn()}
        />
        <GamSkillCard
          skill={mt1}
          apparatus="MT"
          mode="routine"
          count={1}
          isBonus
          onOpenDetail={vi.fn()}
          onAdd={vi.fn()}
          onRemove={vi.fn()}
        />
      </>,
    );

    expect(screen.getByText('2.10')).toBeTruthy();
    expect(screen.getByText('1.25')).toBeTruthy();
  });
});
