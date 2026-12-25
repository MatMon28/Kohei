// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CoachPlanView } from '../src/components/coach/CoachPlanView';
import { CoachCopyWeekModal } from '../src/components/coach/modals/CoachCopyWeekModal';
import { CoachSchedulePdfModal } from '../src/components/coach/modals/CoachSchedulePdfModal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { patchUiState } from '../src/storage/uiState';
import type { AppState, CoachAthlete, CoachGroup } from '../src/types';
import { saveCoachAthleteDayOverride, saveCoachRecurringDay } from '../src/utils/coachSchedule';
import { todayKey } from '../src/utils/dates';
import { weekDaysOf, weekStartOf } from '../src/utils/planning';

function SeededApp({
  initialState,
  children,
}: {
  initialState: AppState;
  children: React.ReactNode;
}) {
  return (
    <AppProvider initial={initialState} ephemeral>
      {children}
    </AppProvider>
  );
}

function buildCoachUiState(): {
  state: AppState;
  group: CoachGroup;
  alice: CoachAthlete;
  beatrice: CoachAthlete;
  weekStart: string;
  monDate: string;
} {
  const today = todayKey();
  const weekStart = weekStartOf(today, true);
  const monDate = weekDaysOf(weekStart)[0];
  const group: CoachGroup = {
    id: 'grp-1',
    name: 'WAG Gold',
    discipline: 'WAG',
    categoryIds: ['senior'],
    tone: 'FX',
    coachIds: [],
    trainingDays: ['mon', 'wed', 'fri'],
    startTime: '16:00',
    endTime: '18:00',
    subgroups: [{ id: 'sg-a', name: 'A', short: 'A' }],
    updatedAt: '2026-12-20T10:00:00.000Z',
  };
  const alice: CoachAthlete = {
    id: 'ath-alice',
    name: 'Alice',
    discipline: 'WAG',
    groupIds: ['grp-1'],
    subgroupByGroup: { 'grp-1': 'sg-a' },
    skillsToLearn: [],
    notes: '',
    updatedAt: '2026-12-20T10:00:00.000Z',
  };
  const beatrice: CoachAthlete = {
    id: 'ath-beatrice',
    name: 'Beatrice',
    discipline: 'WAG',
    groupIds: ['grp-1'],
    subgroupByGroup: {},
    skillsToLearn: [],
    notes: '',
    updatedAt: '2026-12-20T10:00:00.000Z',
  };

  let state: AppState = {
    ...emptyState(),
    profile: {
      id: 'coach-ui-1',
      role: 'COACH',
      name: 'Coach Elena',
      discipline: 'WAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    coachGroups: [group],
    coachAthletes: [alice, beatrice],
    coachInjuries: [
      {
        id: 'inj-wrist',
        athleteId: alice.id,
        title: 'Wrist soreness',
        restrictedApparatus: ['VT'],
        fromDate: '2026-01-01',
        archived: false,
        updatedAt: '2026-12-20T10:00:00.000Z',
      },
    ],
  };

  state = saveCoachRecurringDay(state, group.id, 'mon', false, [
    {
      id: 'sess-grp-mon',
      groupId: group.id,
      startTime: '16:00',
      endTime: '17:00',
      name: 'WAG Gold',
      isRest: false,
      blocks: [
        {
          id: 'blk-vt',
          kind: 'APPARATUS',
          startTime: '16:00',
          endTime: '17:00',
          minutes: 60,
          splitBySubgroup: false,
          activity: 'VT',
        },
      ],
    },
  ]);

  // Give Beatrice an override so her dot indicator appears in the picker
  state = saveCoachAthleteDayOverride(state, group.id, beatrice.id, monDate, false, [
    {
      id: 'sess-bea-mon',
      groupId: group.id,
      startTime: '16:00',
      endTime: '17:00',
      name: 'WAG Gold',
      isRest: false,
      blocks: [
        {
          id: 'blk-bb',
          kind: 'APPARATUS',
          startTime: '16:00',
          endTime: '17:00',
          minutes: 60,
          splitBySubgroup: false,
          activity: 'BB',
        },
      ],
    },
  ]);

  return { state, group, alice, beatrice, weekStart, monDate };
}

describe('Coach individual gymnast overrides UI', () => {
  beforeEach(() => {
    patchUiState({ seenCoachTours: ['training', 'schedule', 'plan', 'prep', 'groups', 'music', 'stats'] });
  });

  it('opens inline per-person picker on active group chip tap, shows injury warning pill, hides Split, and resets to group', async () => {
    const { state, group } = buildCoachUiState();

    const { container } = render(
      <SeededApp initialState={state}>
        <CoachPlanView />
      </SeededApp>,
    );

    const groupChip = await screen.findByRole('button', { name: group.name });
    expect(groupChip.getAttribute('aria-pressed')).toBe('true');

    // Tap active group chip -> opens inline per-person picker with Whole group + athletes + dot on Beatrice
    fireEvent.click(groupChip);
    const picker = container.querySelector('[data-plan-person-picker]') as HTMLElement;
    expect(picker).toBeTruthy();
    const beatriceBtn = within(picker).getByRole('button', { name: /Beatrice/ });
    expect(beatriceBtn.querySelector('[data-override-dot]')).toBeTruthy();

    // Select Alice -> active chip updates to "WAG Gold · Alice"
    const aliceBtn = within(picker).getByRole('button', { name: /Alice/ });
    fireEvent.click(aliceBtn);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'WAG Gold · Alice' })).toBeTruthy();
    });

    // Expand Monday (first day card) -> sees "From WAG Gold", Vault block with "Wrist soreness" restriction badge
    const dayCards = container.querySelectorAll('[data-tour-id="coach-plan-days"] > section');
    const monHeaderBtn = within(dayCards[0] as HTMLElement).getAllByRole('button')[0];
    fireEvent.click(monHeaderBtn);

    expect(await screen.findByText('From WAG Gold')).toBeTruthy();
    expect(screen.getByText('Wrist soreness')).toBeTruthy();

    // Expand the Vault block -> Split button must NOT be rendered for an individual athlete
    const vaultBtn = screen.getByRole('button', { name: /Vault.*Wrist soreness/ });
    fireEvent.click(vaultBtn);
    expect(screen.queryByRole('button', { name: 'Split' })).toBeNull();

    // Switch to Beatrice (who has an override on Monday) -> sees "This week" + "Reset to group"
    fireEvent.click(screen.getByRole('button', { name: 'WAG Gold · Alice' }));
    const picker2 = container.querySelector('[data-plan-person-picker]') as HTMLElement;
    fireEvent.click(within(picker2).getByRole('button', { name: /Beatrice/ }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'WAG Gold · Beatrice' })).toBeTruthy();
    });

    const monHeaderBtn2 = within(dayCards[0] as HTMLElement).getAllByRole('button')[0];
    fireEvent.click(monHeaderBtn2);
    expect(await screen.findByText('This week')).toBeTruthy();
    const resetBtn = screen.getByRole('button', { name: 'Reset to group' });
    fireEvent.click(resetBtn);

    await waitFor(() => {
      expect(screen.getByText('From WAG Gold')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Reset to group' })).toBeNull();
    });
  });

  it('shows Past week | Another gymnast tabs in CoachCopyWeekModal and minimal athlete mode in CoachSchedulePdfModal', async () => {
    const { state, group, alice, weekStart, monDate } = buildCoachUiState();

    const { unmount } = render(
      <SeededApp initialState={state}>
        <CoachCopyWeekModal groupId={group.id} toWeekStart={weekStart} athleteId={alice.id} onClose={() => {}} />
      </SeededApp>,
    );

    expect(await screen.findByText('WAG Gold · Alice')).toBeTruthy();
    const gymnastTab = screen.getByRole('button', { name: 'Another gymnast' });
    fireEvent.click(gymnastTab);
    expect(await screen.findByText('Beatrice')).toBeTruthy();
    expect(screen.getByText('Custom plan')).toBeTruthy();

    unmount();

    render(
      <SeededApp initialState={state}>
        <CoachSchedulePdfModal
          initialMode="DAY"
          initialDate={monDate}
          initialGroupIds={[group.id]}
          athleteId={alice.id}
          onClose={() => {}}
        />
      </SeededApp>,
    );

    expect(await screen.findByText('WAG Gold · Alice')).toBeTruthy();
    // Multi-group picker is hidden in individual athlete PDF export
    expect(screen.queryByRole('group', { name: 'Groups' })).toBeNull();
  });
});
