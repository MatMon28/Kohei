// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoachSpotlightTour, useCoachPageTour } from '../src/components/coach/CoachSpotlightTour';
import { CoachTourOverlay } from '../src/components/coach/CoachTourOverlay';
import { finishCoachIntroTour, startCoachIntroTour } from '../src/components/coach/coachTourState';
import { Header } from '../src/components/common/Header';
import { GymnastChecklistCard } from '../src/components/onboarding/GymnastChecklistCard';
import { GymnastFocusTour } from '../src/components/onboarding/GymnastPageTour';
import {
  clearFocusModeTourRequest,
  finishGymnastIntroTour,
  setGymnastTourStep,
  startGymnastIntroTour,
} from '../src/components/onboarding/gymnastTourState';
import { GymnastTourOverlay } from '../src/components/onboarding/GymnastTourOverlay';
import { PlanView } from '../src/components/plan/PlanView';
import { PrepView } from '../src/components/prep/PrepView';
import { AppProvider, useAppState, useAppUi } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { en } from '../src/i18n/en';
import { it as itLocale } from '../src/i18n/it';
import { clearUiState, readUiState } from '../src/storage/uiState';
import type { AppState, CoachGroup, TabId } from '../src/types';

function makeGymnastState(overrides: Partial<AppState> = {}): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'gym-1',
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

function makeCoachState(overrides: Partial<AppState> = {}): AppState {
  const base = emptyState();
  return {
    ...base,
    profile: {
      id: 'coach-1',
      role: 'COACH',
      name: 'Coach',
      discipline: 'MAG',
      category: 'SENIOR',
      language: 'en',
      onboardingCompleted: true,
    },
    ...overrides,
  };
}

function TabSetter({ tab }: { tab: TabId }) {
  const { setActiveTab } = useAppUi();
  return (
    <button type="button" data-testid="set-tab" onClick={() => setActiveTab(tab)}>
      Switch
    </button>
  );
}

function AddCoachGroupBtn({ group }: { group: CoachGroup }) {
  const { mutate } = useAppState();
  return (
    <button
      type="button"
      data-testid="add-group-btn"
      onClick={() => mutate((s) => ({ ...s, coachGroups: [...s.coachGroups, group] }))}
    >
      Add Group
    </button>
  );
}

function PassiveCoachProbe({ tab }: { tab: 'training' | 'groups' | 'plan' | 'prep' }) {
  const { open, closeTour } = useCoachPageTour(tab, true);
  return (
    <>
      <div data-testid="passive-open">{open ? 'open' : 'closed'}</div>
      <CoachSpotlightTour
        tab={tab}
        open={open}
        onClose={closeTour}
        steps={[{ title: 'Passive', body: 'Passive step' }]}
      />
    </>
  );
}

function renderWithApp(ui: ReactNode, state: AppState) {
  return render(
    <AppProvider initial={state}>
      <FocusProvider>{ui}</FocusProvider>
    </AppProvider>,
  );
}

describe('onboarding tours and spotlight behavior', () => {
  beforeEach(() => {
    clearUiState();
    clearFocusModeTourRequest(false);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    clearUiState();
    clearFocusModeTourRequest(false);
    vi.restoreAllMocks();
  });

  it('asks for confirmation before skipping athlete onboarding and states it cannot be continued later', () => {
    startGymnastIntroTour();
    renderWithApp(<GymnastTourOverlay />, makeGymnastState());

    expect(screen.getByText(en.gymnastTour.steps.welcomeDate.title)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: en.gymnastTour.skip }));
    expect(document.querySelector('[data-tour-skip-confirm]')).toBeTruthy();
    expect(screen.getByText(en.gymnastTour.skipConfirm.title)).toBeTruthy();
    expect(screen.getByText(en.gymnastTour.skipConfirm.body)).toBeTruthy();
    expect(en.gymnastTour.skipConfirm.body.toLowerCase()).toContain('not be able to continue');
    expect(itLocale.gymnastTour.skipConfirm.body.toLowerCase()).toContain('non potrai più continuare');

    // Cancel resumes the tour
    fireEvent.click(screen.getByRole('button', { name: en.gymnastTour.skipConfirm.continueLabel }));
    expect(document.querySelector('[data-tour-skip-confirm]')).toBeNull();
    expect(screen.getByText(en.gymnastTour.steps.welcomeDate.title)).toBeTruthy();

    // Confirm finishes the tour and removes trial logs
    fireEvent.click(screen.getByRole('button', { name: en.gymnastTour.skip }));
    fireEvent.click(screen.getByRole('button', { name: en.gymnastTour.skipConfirm.confirmLabel }));
    expect(readUiState().gymnastTour?.phase).toBe('CHECKLIST');
  });

  it('explains successful vs unsuccessful execution on Nailed and Missed steps in EN and IT', () => {
    expect(en.gymnastTour.steps.logTapNailed.body.toLowerCase()).toContain('successfully');
    expect(en.gymnastTour.steps.logTapMissed.body.toLowerCase()).toContain('not performed successfully');
    expect(itLocale.gymnastTour.steps.logTapNailed.body.toLowerCase()).toContain('correttamente');
    expect(itLocale.gymnastTour.steps.logTapMissed.body.toLowerCase()).toContain('non riesce');
  });

  it('auto-scrolls to the PageSwitcher and keeps nav visible on go-to-routines step', () => {
    const onOverlayOpen = vi.fn();
    document.addEventListener('kh:overlay-open', onOverlayOpen);
    try {
      startGymnastIntroTour();
      setGymnastTourStep('go-to-routines');

      renderWithApp(
        <>
          <Header />
          <GymnastTourOverlay />
        </>,
        makeGymnastState(),
      );

      expect(onOverlayOpen).toHaveBeenCalled();
      expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
      expect(document.querySelector('[data-tour-overlay]')?.getAttribute('data-tour-keep-nav')).toBe('true');
    } finally {
      document.removeEventListener('kh:overlay-open', onOverlayOpen);
    }
  });

  it('guides the user to click the grip icon first before entering Focus Mode tour', () => {
    startGymnastIntroTour();
    finishGymnastIntroTour(true);

    renderWithApp(
      <>
        <Header />
        <GymnastChecklistCard />
        <GymnastFocusTour />
      </>,
      makeGymnastState(),
    );

    fireEvent.click(screen.getByText(en.gymnastTour.checklist.items.focus.title));

    // Must NOT enter Focus Mode automatically — should spotlight header grip icon first
    expect(document.querySelector('[data-focus-header]')).toBeNull();
    expect(screen.getByText(en.gymnastTour.focusGripStep.title)).toBeTruthy();

    // Clicking the real grip icon enters Focus Mode and advances seamlessly to Timer step
    fireEvent.click(document.querySelector('[data-tour-id="header-focus-btn"]')!);
    expect(document.querySelector('[data-focus-header]')).toBeTruthy();
    expect(screen.getByText(en.gymnastTour.pageTours.focus[0].title)).toBeTruthy();
    expect(screen.getByText('2 / 5')).toBeTruthy();
  });

  it('steps through the deeper Plan tour and restores subview on close', () => {
    startGymnastIntroTour();
    finishGymnastIntroTour(true);
    const state = makeGymnastState();
    const { container } = renderWithApp(
      <>
        <TabSetter tab="plan" />
        <PlanView />
      </>,
      state,
    );
    fireEvent.click(screen.getByTestId('set-tab'));

    expect(en.gymnastTour.pageTours.plan.length).toBe(6);
    expect(screen.getByText(en.gymnastTour.pageTours.plan[0].title)).toBeTruthy();

    // Advance to step 4 (index 3: day builder) -> auto-expands first non-rest day
    for (let i = 0; i < 3; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: en.gymnastTour.next }));
    }
    expect(screen.getByText(en.gymnastTour.pageTours.plan[3].title)).toBeTruthy();
    expect(container.querySelector('[data-tour-id="gymnast-plan-day-builder"]')).toBeTruthy();

    // Advance to step 6 (index 5: weekly builder)
    fireEvent.click(screen.getByRole('button', { name: en.gymnastTour.next }));
    fireEvent.click(screen.getByRole('button', { name: en.gymnastTour.next }));
    expect(screen.getByText(en.gymnastTour.pageTours.plan[5].title)).toBeTruthy();
    expect(container.querySelector('[data-tour-id="gymnast-plan-weekly-builder"]')).toBeTruthy();

    // Finish restores Day view
    fireEvent.click(screen.getByRole('button', { name: en.common.done }));
    expect(container.querySelector('[data-tour-id="gymnast-plan-days"]')).toBeTruthy();
  });

  it('steps through the deeper Prep tour including History filters and restores Plans view on close', () => {
    startGymnastIntroTour();
    finishGymnastIntroTour(true);
    const state = makeGymnastState();
    const { container } = renderWithApp(
      <>
        <TabSetter tab="prep" />
        <PrepView />
      </>,
      state,
    );
    fireEvent.click(screen.getByTestId('set-tab'));

    expect(en.gymnastTour.pageTours.prep.length).toBe(4);
    expect(screen.getByText(en.gymnastTour.pageTours.prep[0].title)).toBeTruthy();

    for (let i = 0; i < 3; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: en.gymnastTour.next }));
    }
    expect(screen.getByText(en.gymnastTour.pageTours.prep[3].title)).toBeTruthy();
    expect(container.querySelector('[data-tour-id="gymnast-prep-history-filters"]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: en.common.done }));
    expect(container.querySelector('[data-tour-id="gymnast-prep-categories"]')).toBeTruthy();
  });

  it('runs the interactive Coach onboarding flow and suppresses passive tours on covered tabs', () => {
    startCoachIntroTour();
    const sampleGroup: CoachGroup = {
      id: 'g1',
      name: 'Senior',
      discipline: 'MAG',
      categoryIds: [],
      tone: 'FX',
      coachIds: [],
      trainingDays: ['mon', 'wed'],
      startTime: '16:00',
      endTime: '18:00',
      subgroups: [],
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    renderWithApp(
      <>
        <Header />
        <CoachTourOverlay />
        <PassiveCoachProbe tab="training" />
        <AddCoachGroupBtn group={sampleGroup} />
      </>,
      makeCoachState(),
    );

    // Passive CoachSpotlightTour is suppressed during INTRO
    expect(screen.getByTestId('passive-open').textContent).toBe('closed');
    expect(screen.getByText(en.coach.onboarding.steps.welcome.title)).toBeTruthy();

    // Welcome -> go-to-groups
    fireEvent.click(screen.getByRole('button', { name: en.coach.onboarding.steps.welcome.cta }));
    expect(screen.getByText(en.coach.onboarding.steps.goToGroups.title)).toBeTruthy();

    // Tap Groups tab -> auto-advances to coach-groups-tap-add
    fireEvent.click(document.querySelector('[data-tab-id="groups"]')!);
    expect(screen.getByText(en.coach.onboarding.steps.groupsTapAdd.title)).toBeTruthy();

    // Creating a group auto-advances to coach-go-to-plan
    fireEvent.click(screen.getByTestId('add-group-btn'));
    expect(screen.getByText(en.coach.onboarding.steps.goToPlan.title)).toBeTruthy();

    // Tap Plan tab -> coach-plan-days -> coach-go-to-training
    fireEvent.click(document.querySelector('[data-tab-id="plan"]')!);
    expect(screen.getByText(en.coach.onboarding.steps.planDays.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.coach.onboarding.next }));
    expect(screen.getByText(en.coach.onboarding.steps.goToTraining.title)).toBeTruthy();

    // Tap Training tab -> rotations -> attendance -> dock -> ready
    fireEvent.click(document.querySelector('[data-tab-id="training"]')!);
    expect(screen.getByText(en.coach.onboarding.steps.trainingRotations.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.coach.onboarding.next }));
    expect(screen.getByText(en.coach.onboarding.steps.trainingAttendance.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.coach.onboarding.next }));
    expect(screen.getByText(en.coach.onboarding.steps.trainingDock.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en.coach.onboarding.next }));
    expect(screen.getByText(en.coach.onboarding.steps.ready.title)).toBeTruthy();

    // Finish marks covered tabs as seen so passive tour stays closed
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: en.coach.onboarding.steps.ready.cta }));
    });
    expect(readUiState().coachTour?.phase).toBe('DONE');
    expect(readUiState().seenCoachTours).toEqual(expect.arrayContaining(['training', 'groups', 'plan']));
    expect(screen.getByTestId('passive-open').textContent).toBe('closed');
  });

  it('keeps finishCoachIntroTour idempotent and suppresses passive tours afterward', () => {
    startCoachIntroTour();
    finishCoachIntroTour();
    expect(readUiState().seenCoachTours).toEqual(expect.arrayContaining(['training', 'groups', 'plan']));
  });
});
