// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanItemsEditor } from '../src/components/common/PlanItemsEditor';
import { ApparatusDayTile } from '../src/components/training/ApparatusDayTile';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { ROUTINE_TYPES } from '../src/data/apparatus';
import { en } from '../src/i18n/en';
import { it as itLocale } from '../src/i18n/it';
import type {
  AppState,
  CoachAthlete,
  CoachAthleteDiary,
  CoachGroup,
  CoachPlannedBlock,
  PlannedBlock,
} from '../src/types';
import { buildAthleteDayPlanFromCoach } from '../src/utils/coachGroupModeDiary';
import { getCoachGroupPlanSuggestions } from '../src/utils/coachPlanSuggestions';
import {
  normalizeCoachBlockItems,
  sortPlanItems,
  type PlanItemEntry,
} from '../src/utils/planItems';

function makeState(overrides: Partial<AppState> = {}): AppState {
  const base = emptyState();
  return {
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
    ...overrides,
  };
}

function renderWithProviders(ui: ReactNode, state: AppState = makeState()) {
  return render(
    <AppProvider initial={state}>
      <FocusProvider>{ui}</FocusProvider>
    </AppProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe('ROUTINE_TYPES & legacy HALF support', () => {
  it('offers FULL, FIRST_HALF, SECOND_HALF, LONG and preserves legacy HALF display labels in EN & IT', () => {
    expect(ROUTINE_TYPES).toEqual(['FULL', 'FIRST_HALF', 'SECOND_HALF', 'LONG']);
    expect(ROUTINE_TYPES).not.toContain('HALF');

    expect(en.routineType.FULL).toBe('Full');
    expect(en.routineType.FIRST_HALF).toBe('1st half');
    expect(en.routineType.SECOND_HALF).toBe('2nd half');
    expect(en.routineType.LONG).toBe('Long');
    expect(en.routineType.HALF).toBe('Half');

    expect(itLocale.routineType.FULL).toBe('Intero');
    expect(itLocale.routineType.FIRST_HALF).toBe('1ª metà');
    expect(itLocale.routineType.SECOND_HALF).toBe('2ª metà');
    expect(itLocale.routineType.LONG).toBe('Lungo');
    expect(itLocale.routineType.HALF).toBe('Metà');
  });
});

describe('PlanItemsEditor UX & strict ordering', () => {
  it('renders and emits strictly Routine -> Skill -> Note regardless of insertion order, with static kind pills and 2× badges', () => {
    const unsorted: PlanItemEntry[] = [
      { id: 'n1', kind: 'NOTE', text: 'Warm up ankles' },
      { id: 's1', kind: 'SKILL', text: 'Double back', target: 3, countMode: 'ATTEMPTS', environmentTag: 'SOFT_MAT' },
      { id: 'r1', kind: 'ROUTINE', text: 'Comp routine', target: 2, countMode: 'NAILED', length: 'FIRST_HALF' },
      { id: 'n2', kind: 'NOTE', text: 'Check landings' },
      { id: 'r2', kind: 'ROUTINE', text: 'Legacy half', target: 1, countMode: 'ATTEMPTS', length: 'HALF' },
      { id: 's2', kind: 'SKILL', text: 'Front full', target: 4, countMode: 'ATTEMPTS' },
    ];

    expect(sortPlanItems(unsorted).map((i) => i.id)).toEqual(['r1', 'r2', 's1', 's2', 'n1', 'n2']);

    const onChange = vi.fn();
    renderWithProviders(
      <PlanItemsEditor
        items={unsorted}
        onChange={onChange}
        apparatus="FX"
        tone="FX"
      />,
    );

    const list = document.querySelector('[data-plan-items-list]') as HTMLElement;
    const rows = Array.from(list.children);
    expect(rows.map((el) => el.getAttribute('data-plan-item-kind'))).toEqual([
      'ROUTINE', 'ROUTINE', 'SKILL', 'SKILL', 'NOTE', 'NOTE',
    ]);

    // Kind pills are static spans (never buttons that switch kinds)
    const firstRow = rows[0] as HTMLElement;
    expect(within(firstRow).getByText('Routine').closest('button')).toBeNull();
    expect(firstRow.textContent).toContain('Comp routine');
    expect(firstRow.textContent).toContain('1st half');
    expect(within(firstRow).getByRole('button', { name: /Edit target for Comp routine/i }).textContent).toBe('2×');

    // Legacy HALF still renders cleanly
    expect(rows[1].textContent).toContain('Half');

    // Note rows have NO numeric badge button
    const firstNoteRow = rows[4] as HTMLElement;
    expect(firstNoteRow.querySelector('[data-plan-item-badge]')).toBeNull();
  });

  it('expands inline editor on 2× tap, switches directly in 1 tap to another row, and auto-collapses on outside interaction', () => {
    const items: PlanItemEntry[] = [
      { id: 'r1', kind: 'ROUTINE', text: 'Comp routine', target: 2, countMode: 'ATTEMPTS', length: 'FULL' },
      { id: 's1', kind: 'SKILL', text: 'Double back', target: 3, countMode: 'ATTEMPTS', environmentTag: 'SOFT_MAT' },
    ];
    const onChange = vi.fn();

    renderWithProviders(
      <div>
        <div data-testid="outside-space">Outside</div>
        <PlanItemsEditor items={items} onChange={onChange} apparatus="FX" tone="FX" />
      </div>,
    );

    const r1Badge = screen.getByRole('button', { name: /Edit target for Comp routine/i });
    const s1Badge = screen.getByRole('button', { name: /Edit target for Double back/i });

    // Initially collapsed
    expect(r1Badge.getAttribute('aria-expanded')).toBe('false');
    expect(s1Badge.getAttribute('aria-expanded')).toBe('false');

    // Tap r1 badge -> expands Routine editor
    fireEvent.click(r1Badge);
    expect(r1Badge.getAttribute('aria-expanded')).toBe('true');

    // Switch directly to s1 badge in 1 tap
    fireEvent.click(s1Badge);
    expect(r1Badge.getAttribute('aria-expanded')).toBe('false');
    expect(s1Badge.getAttribute('aria-expanded')).toBe('true');

    // Tap outside empty space -> collapses immediately
    fireEvent.pointerDown(screen.getByTestId('outside-space'));
    expect(s1Badge.getAttribute('aria-expanded')).toBe('false');

    // Expand again, then tap Note in the kind switcher -> collapses AND hides target panel
    fireEvent.click(r1Badge);
    expect(r1Badge.getAttribute('aria-expanded')).toBe('true');
    const kindGroup = screen.getByRole('group', { name: en.plan.itemKindLabel });
    fireEvent.click(within(kindGroup).getByRole('button', { name: en.plan.kindNote }));
    expect(r1Badge.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByPlaceholderText(en.plan.notePlaceholder)).toBeTruthy();
    expect(screen.queryByRole('group', { name: en.routineType.title })).toBeNull();
  });

  it('hides routine length tags on Vault (VT) and shows focus-only suggestions with 2× badges on Routine/Skill only', () => {
    const onChange = vi.fn();
    renderWithProviders(
      <PlanItemsEditor
        items={[]}
        onChange={onChange}
        apparatus="VT"
        tone="VT"
        suggestionsByKind={{
          ROUTINE: [
            { key: 'r1', kind: 'ROUTINE', text: 'Yurchenko layout', target: 4, countMode: 'NAILED', length: 'FULL' },
          ],
          NOTE: [
            { key: 'n1', kind: 'NOTE', text: 'Check runway steps' },
          ],
        }}
      />,
    );

    // Routine length chip group is hidden on Vault
    expect(screen.queryByRole('group', { name: en.routineType.title })).toBeNull();

    // Suggestions are NOT visible before input focus
    expect(screen.queryByRole('listbox')).toBeNull();

    const input = screen.getByPlaceholderText(en.plan.routineNamePlaceholder);
    fireEvent.focus(input);

    const listbox = screen.getByRole('listbox');
    const opt = within(listbox).getByRole('option');
    expect(opt.textContent).toContain('Yurchenko layout');
    expect(opt.textContent).toContain('4×');

    // Selecting suggestion via pointerDown fills text, pre-applies target/countMode, and closes popover
    fireEvent.pointerDown(opt);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect((input as HTMLInputElement).value).toBe('Yurchenko layout');

    // Submit adds the item with pre-applied 4× Nailed and no length on VT
    fireEvent.click(screen.getByRole('button', { name: en.common.add }));
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({
        kind: 'ROUTINE',
        text: 'Yurchenko layout',
        target: 4,
        countMode: 'NAILED',
      }),
    ]);
    expect(onChange.mock.calls[0][0][0].length).toBeUndefined();

    // Switch to Note -> suggestion has NO × badge
    const kindGroup = screen.getByRole('group', { name: en.plan.itemKindLabel });
    fireEvent.click(within(kindGroup).getByRole('button', { name: en.plan.kindNote }));
    const noteInput = screen.getByPlaceholderText(en.plan.notePlaceholder);
    fireEvent.focus(noteInput);
    const noteOpt = within(screen.getByRole('listbox')).getByRole('option');
    expect(noteOpt.textContent).toContain('Check runway steps');
    expect(noteOpt.textContent).not.toContain('×');
  });
});

describe('getCoachGroupPlanSuggestions (group-scoped isolation)', () => {
  it('isolates Senior from Junior, filters by kind & apparatus, and dedupes case-insensitively most recent first', () => {
    const state = makeState({
      coachDayPlans: [
        {
          id: '2026-05-01:senior',
          date: '2026-05-01',
          groupId: 'senior',
          isRest: false,
          updatedAt: '2026-05-01T10:00:00.000Z',
          sessions: [
            {
              id: 's-old',
              groupId: 'senior',
              startTime: '16:00',
              endTime: '17:00',
              name: 'Senior',
              isRest: false,
              blocks: [
                {
                  id: 'b-old',
                  kind: 'APPARATUS',
                  startTime: '16:00',
                  endTime: '16:30',
                  minutes: 30,
                  splitBySubgroup: false,
                  activity: 'FX',
                  items: [
                    { id: 'i1', kind: 'ROUTINE', text: 'Comp Routine', target: 1, countMode: 'ATTEMPTS', length: 'FULL' },
                    { id: 'i2', kind: 'SKILL', text: 'Double back', target: 3, countMode: 'ATTEMPTS', environmentTag: 'FOAM_PIT' },
                    { id: 'i3', kind: 'NOTE', text: 'Stick landings' },
                  ],
                },
                {
                  id: 'b-hb',
                  kind: 'APPARATUS',
                  startTime: '16:30',
                  endTime: '17:00',
                  minutes: 30,
                  splitBySubgroup: false,
                  activity: 'HB',
                  items: [
                    { id: 'i-hb', kind: 'SKILL', text: 'Tkatchev', target: 5, countMode: 'ATTEMPTS' },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: '2026-05-05:senior',
          date: '2026-05-05',
          groupId: 'senior',
          isRest: false,
          updatedAt: '2026-05-05T10:00:00.000Z',
          sessions: [
            {
              id: 's-new',
              groupId: 'senior',
              startTime: '16:00',
              endTime: '16:30',
              name: 'Senior',
              isRest: false,
              blocks: [
                {
                  id: 'b-new',
                  kind: 'APPARATUS',
                  startTime: '16:00',
                  endTime: '16:30',
                  minutes: 30,
                  splitBySubgroup: false,
                  activity: 'FX',
                  items: [
                    { id: 'i4', kind: 'ROUTINE', text: 'comp routine', target: 3, countMode: 'NAILED', length: 'SECOND_HALF' },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: '2026-05-06:junior',
          date: '2026-05-06',
          groupId: 'junior',
          isRest: false,
          updatedAt: '2026-05-06T10:00:00.000Z',
          sessions: [
            {
              id: 's-jun',
              groupId: 'junior',
              startTime: '15:00',
              endTime: '16:00',
              name: 'Junior',
              isRest: false,
              blocks: [
                {
                  id: 'b-jun',
                  kind: 'APPARATUS',
                  startTime: '15:00',
                  endTime: '16:00',
                  minutes: 60,
                  splitBySubgroup: false,
                  activity: 'FX',
                  items: [
                    { id: 'j1', kind: 'ROUTINE', text: 'Junior Compulsory', target: 2, countMode: 'ATTEMPTS', length: 'FULL' },
                    { id: 'j2', kind: 'SKILL', text: 'Back handspring', target: 5, countMode: 'ATTEMPTS' },
                    { id: 'j3', kind: 'NOTE', text: 'Junior note only' },
                  ],
                },
              ],
            },
          ],
        },
      ],
      coachAthleteDayPlans: [
        {
          id: '2026-05-04:senior:ath-1',
          date: '2026-05-04',
          groupId: 'senior',
          athleteId: 'ath-1',
          isRest: false,
          updatedAt: '2026-05-04T10:00:00.000Z',
          sessions: [
            {
              id: 's-ath',
              groupId: 'senior',
              startTime: '16:00',
              endTime: '16:30',
              name: 'Senior',
              isRest: false,
              blocks: [
                {
                  id: 'b-ath',
                  kind: 'APPARATUS',
                  startTime: '16:00',
                  endTime: '16:30',
                  minutes: 30,
                  splitBySubgroup: false,
                  activity: 'FX',
                  items: [
                    { id: 'a1', kind: 'SKILL', text: 'Double Back', target: 5, countMode: 'NAILED', environmentTag: 'COMP_SURFACE' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });

    // Senior FX Routines: deduped case-insensitively with newest (2026-05-05) winning, never includes Junior
    const seniorFxRoutines = getCoachGroupPlanSuggestions(state, 'senior', 'ROUTINE', 'FX');
    expect(seniorFxRoutines).toHaveLength(1);
    expect(seniorFxRoutines[0]).toMatchObject({
      text: 'comp routine',
      target: 3,
      countMode: 'NAILED',
      length: 'SECOND_HALF',
    });

    // Senior FX Skills: athlete override (2026-05-04) wins over older day plan (2026-05-01); excludes HB Tkatchev and Junior
    const seniorFxSkills = getCoachGroupPlanSuggestions(state, 'senior', 'SKILL', 'FX');
    expect(seniorFxSkills).toHaveLength(1);
    expect(seniorFxSkills[0]).toMatchObject({
      text: 'Double Back',
      target: 5,
      countMode: 'NAILED',
      environmentTag: 'COMP_SURFACE',
    });

    // Senior Notes: excludes Junior note
    const seniorNotes = getCoachGroupPlanSuggestions(state, 'senior', 'NOTE', 'FX');
    expect(seniorNotes.map((n) => n.text)).toEqual(['Stick landings']);

    // Junior FX Routines: isolated to Junior
    const juniorFxRoutines = getCoachGroupPlanSuggestions(state, 'junior', 'ROUTINE', 'FX');
    expect(juniorFxRoutines.map((r) => r.text)).toEqual(['Junior Compulsory']);
  });
});

describe('buildAthleteDayPlanFromCoach & ApparatusDayTile notes', () => {
  const group: CoachGroup = {
    id: 'g-1',
    name: 'Senior MAG',
    discipline: 'MAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: [],
    trainingDays: ['mon'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [],
    updatedAt: '2026-05-01T00:00:00.000Z',
  };

  const athlete: CoachAthlete = {
    id: 'ath-1',
    name: 'Alex',
    discipline: 'MAG',
    groupIds: ['g-1'],
    subgroupByGroup: {},
    skillsToLearn: [
      { id: 'cs-1', apparatus: 'FX', name: 'Double Layout', status: 'LEARNING' },
    ],
    notes: '',
    updatedAt: '2026-05-01T00:00:00.000Z',
  };

  const diary: CoachAthleteDiary = {
    id: 'ath-1',
    athleteId: 'ath-1',
    skills: [
      {
        id: 'sk-diary-1',
        source: 'CUSTOM',
        discipline: 'MAG',
        apparatus: 'FX',
        nameEn: 'Triple Full',
        hasLanding: true,
        shorthandSvgPath: null,
        tags: [],
        createdAt: '2026-05-01T00:00:00.000Z',
      },
    ],
    learningSkills: [],
    routines: [
      {
        id: 'r-diary-1',
        apparatus: 'FX',
        discipline: 'MAG',
        category: 'SENIOR',
        isVault: false,
        name: 'Competition Floor',
        slots: [],
        notes: '',
        isArchived: false,
        updatedAt: '2026-05-01T00:00:00.000Z',
      },
    ],
    routineAttempts: [],
    vaultAttempts: [],
    skillAttempts: [],
    prepLogs: [],
    dayMeta: [],
    updatedAt: '2026-05-01T00:00:00.000Z',
  };

  it('maps ROUTINE -> routines[], SKILL -> skills[] (binding diary/coach-skill matches), NOTE -> blockMeta.notes, and preserves legacy notes-only blocks', () => {
    const fxNormalized = normalizeCoachBlockItems(
      [
        { id: 'n1', kind: 'NOTE', text: 'Stay tight on landings' },
        { id: 'r1', kind: 'ROUTINE', text: 'Competition Floor', target: 2, countMode: 'NAILED', length: 'FIRST_HALF' },
        { id: 'r2', kind: 'ROUTINE', text: 'Unmatched Routine', target: 1, countMode: 'ATTEMPTS', length: 'FULL' },
        { id: 's1', kind: 'SKILL', text: 'Triple Full', target: 3, countMode: 'ATTEMPTS', environmentTag: 'COMP_SURFACE' },
        { id: 's2', kind: 'SKILL', text: 'Double Layout', target: 4, countMode: 'NAILED', environmentTag: 'SOFT_MAT' },
        { id: 's3', kind: 'SKILL', text: 'Generic Drill', target: 5, countMode: 'ATTEMPTS' },
      ],
      'FX',
    );

    const blocks: CoachPlannedBlock[] = [
      {
        id: 'blk-fx',
        kind: 'APPARATUS',
        startTime: '16:00',
        endTime: '16:45',
        minutes: 45,
        splitBySubgroup: false,
        activity: 'FX',
        items: fxNormalized.items,
        notes: fxNormalized.notes,
      },
      {
        id: 'blk-legacy',
        kind: 'APPARATUS',
        startTime: '16:45',
        endTime: '17:15',
        minutes: 30,
        splitBySubgroup: false,
        activity: 'HB',
        notes: 'Legacy swing drill\nLegacy dismount note',
      },
    ];

    const state: AppState = makeState({
      coachDayPlans: [
        {
          id: '2026-05-04:g-1',
          date: '2026-05-04',
          groupId: 'g-1',
          isRest: false,
          updatedAt: '2026-05-04T08:00:00.000Z',
          sessions: [
            {
              id: 'sess-1',
              groupId: 'g-1',
              startTime: '16:00',
              endTime: '17:15',
              name: 'Senior MAG',
              isRest: false,
              blocks,
            },
          ],
        },
      ],
    });

    const adapted = buildAthleteDayPlanFromCoach(state, group, athlete, '2026-05-04', diary);
    const fxBlock = adapted.dayPlan?.sessions[0].blocks[0];
    const hbBlock = adapted.dayPlan?.sessions[0].blocks[1];

    expect(fxBlock?.kind).toBe('APPARATUS');
    if (fxBlock?.kind === 'APPARATUS') {
      expect(fxBlock.routines).toEqual([
        {
          id: 'r1',
          routineId: 'r-diary-1',
          label: 'Competition Floor',
          length: 'FIRST_HALF',
          target: 2,
          countMode: 'NAILED',
          isGeneric: false,
        },
        {
          id: 'r2',
          label: 'Unmatched Routine',
          length: 'FULL',
          target: 1,
          countMode: 'ATTEMPTS',
          isGeneric: true,
        },
      ]);
      expect(fxBlock.skills).toEqual([
        {
          id: 's1',
          skillId: 'sk-diary-1',
          label: 'Triple Full',
          environmentTag: 'COMP_SURFACE',
          target: 3,
          countMode: 'ATTEMPTS',
          isGeneric: false,
        },
        {
          id: 's2',
          skillId: 'coach-skill:cs-1',
          label: 'Double Layout',
          environmentTag: 'SOFT_MAT',
          target: 4,
          countMode: 'NAILED',
          isGeneric: false,
        },
        {
          id: 's3',
          label: 'Generic Drill',
          target: 5,
          countMode: 'ATTEMPTS',
          isGeneric: true,
        },
      ]);
    }

    // Only NOTE items go to blockMeta.notes (routines/skills are NOT duplicated into notes)
    expect(adapted.blockMeta['blk-fx']?.notes).toBe('Stay tight on landings');

    // Legacy notes-only block treats lines as read-only NOTE items with empty routines/skills
    expect(hbBlock?.kind).toBe('APPARATUS');
    if (hbBlock?.kind === 'APPARATUS') {
      expect(hbBlock.routines).toEqual([]);
      expect(hbBlock.skills).toEqual([]);
    }
    expect(adapted.blockMeta['blk-legacy']?.notes).toBe('Legacy swing drill\nLegacy dismount note');
  });

  it('renders personal Athlete Plan notes as read-only numbered notes in ApparatusDayTile', () => {
    const personalBlock: Extract<PlannedBlock, { kind: 'APPARATUS' }> = {
      id: 'b-personal',
      kind: 'APPARATUS',
      apparatus: 'FX',
      minutes: 30,
      routines: [],
      skills: [],
      notes: ['Focus on straight arms', 'Hold final pose'],
    };

    renderWithProviders(
      <ApparatusDayTile
        apparatus="FX"
        attempts={[]}
        date="2026-05-04"
        expandedOverride
        plannedEntries={[{ sessionId: 's1', sessionName: 'Training', block: personalBlock }]}
      />,
    );

    expect(screen.getByText('Focus on straight arms')).toBeTruthy();
    expect(screen.getByText('Hold final pose')).toBeTruthy();
    expect(screen.getByText('1.')).toBeTruthy();
    expect(screen.getByText('2.')).toBeTruthy();
  });
});
