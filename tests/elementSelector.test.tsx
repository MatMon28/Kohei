import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ElementSelectorModal } from '../src/components/modals/ElementSelectorModal';
import { toSkill } from '../src/data/copCatalog';
import { calculateDScore } from '../src/engine/dscore';
import { en } from '../src/i18n/en';
import type { CopCatalogSkill, Routine, Skill } from '../src/types';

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
];

const openModalMock = vi.fn();

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    t: en,
    lang: 'en',
    code: (ap: string) => ap,
    apparatusName: (ap: string) => ap,
    apparatusList: ['FX', 'PH', 'SR', 'VT', 'PB', 'HB'],
    allSkills: SAMPLE_COP.map(toSkill),
    skillName: (s: Skill) => s.nameEn,
    openModal: openModalMock,
  }),
}));

describe('CoP media & D-Score bug fixes', () => {
  it('toSkill preserves both shorthandSvgPath and skillImagePath', () => {
    const skill = toSkill(SAMPLE_COP[0]);
    expect(skill.shorthandSvgPath).toBe('./cop-media/shorthands/mag/FX/FX_GR1_001.svg');
    expect(skill.skillImagePath).toBe('./cop-media/skills/mag/FX/FX_GR1_001.svg');
  });

  it('downgradedTo letter and hasFall recalculate D-Score accurately', () => {
    const skills: Skill[] = SAMPLE_COP.map(toSkill);
    const dismount: Skill = {
      id: 'cop-wag-UB-6.401',
      source: 'COP_2025_2028',
      discipline: 'WAG',
      apparatus: 'UB',
      codeNumber: '6.401',
      elementGroup: 6,
      nameEn: 'Double salto backward stretched',
      nameIt: 'Doppio salto indietro teso',
      difficultyLetter: 'D',
      difficultyValue: 0.4,
      isDismount: true,
      hasLanding: true,
      shorthandSvgPath: null,
      skillImagePath: null,
      tags: [],
      createdAt: '',
    };

    const routine: Routine = {
      id: 'r1',
      name: 'UB Test',
      discipline: 'WAG',
      category: 'SENIOR',
      apparatus: 'UB',
      isVault: false,
      slots: [{ slotId: 's1', skillId: dismount.id, order: 0 }],
      notes: '',
      isArchived: false,
      updatedAt: '',
    };

    const base = calculateDScore(routine, [...skills, dismount], {
      discipline: 'WAG',
      category: 'SENIOR',
      overrides: [],
      hasFall: false,
    });
    const downgraded = calculateDScore(routine, [...skills, dismount], {
      discipline: 'WAG',
      category: 'SENIOR',
      overrides: [{ slotId: 's1', skillId: dismount.id, status: 'DOWNGRADED', downgradedTo: 'B' }],
      hasFall: false,
    });
    const withFall = calculateDScore(routine, [...skills, dismount], {
      discipline: 'WAG',
      category: 'SENIOR',
      overrides: [],
      hasFall: true,
    });

    expect(base.total).toBeGreaterThan(downgraded.total ?? 0);
    expect(downgraded.breakdown[0]?.difficultyValue).toBe(0.2);
    // In WAG, a fall prevents the dismount bonus on a D+ dismount
    expect(base.total).toBeGreaterThan(withFall.total ?? 0);
  });
});

describe('ElementSelectorModal', () => {
  it('shows all groups and difficulties by default, filters on toggle, and supports add/remove/duplicate', () => {
    const onAdd = vi.fn();
    const onRemove = vi.fn();
    const onClose = vi.fn();

    render(
      <ElementSelectorModal
        mode="routine"
        apparatus="FX"
        selectedCounts={new Map([['cop-mag-FX-I.1', 1]])}
        onAdd={onAdd}
        onRemove={onRemove}
        totalSelectedCount={1}
        shownDScore={0.1}
        onClose={onClose}
      />,
    );

    // All 3 skills visible initially
    expect(screen.getByText('Scale forward')).toBeTruthy();
    expect(screen.getByText('Salto forward tucked')).toBeTruthy();
    expect(screen.getByText('Double salto backward piked')).toBeTruthy();

    // Toggle on Group I (inclusive filter)
    const groupOneBtn = screen.getByRole('button', { name: 'I' });
    fireEvent.click(groupOneBtn);
    expect(groupOneBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Scale forward')).toBeTruthy();
    expect(screen.queryByText('Salto forward tucked')).toBeNull();

    // Reset filters
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('Salto forward tucked')).toBeTruthy();

    // Toggle on Difficulty D (inclusive filter)
    fireEvent.click(screen.getByRole('button', { name: 'D' }));
    expect(screen.getByText('Double salto backward piked')).toBeTruthy();
    expect(screen.queryByText('Scale forward')).toBeNull();

    // Search filters
    fireEvent.click(screen.getByRole('button', { name: 'D' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search elements…' }), { target: { value: 'Tsukahara' } });
    expect(screen.getByText('Double salto backward piked')).toBeTruthy();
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
});
