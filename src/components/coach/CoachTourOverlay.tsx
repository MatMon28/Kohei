import { ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { TAB_TONE } from '../../data/apparatus';
import type { CoachTourStepId } from '../../storage/uiState';
import { fmt } from '../../utils/search';
import { closeTopModal } from '../common/Modal';
import { GymnastSpotlightOverlay, type SpotlightStep } from '../onboarding/GymnastSpotlightOverlay';
import { finishCoachIntroTour, setCoachTourStep, useCoachTour } from './coachTourState';

const POLL_MS = 180;

const STEP_ORDER: readonly CoachTourStepId[] = [
  'coach-welcome',
  'coach-go-to-groups',
  'coach-groups-tap-add',
  'coach-groups-fill',
  'coach-go-to-plan',
  'coach-plan-days',
  'coach-go-to-training',
  'coach-training-rotations',
  'coach-training-attendance',
  'coach-training-dock',
  'coach-ready',
];

interface StepConfig {
  interactive?: boolean;
  pulseTarget?: boolean;
  positionHint?: 'top' | 'bottom' | 'center' | 'auto';
  tone: string;
  spotlight: SpotlightStep;
  primaryLabel?: string;
  primarySolid?: boolean;
  onPrimary?: () => void;
}

export function CoachTourOverlay() {
  const { state, isCoach, t } = useAppState();
  const { activeTab, setActiveTab } = useAppUi();
  const tour = useCoachTour();

  const activeStep = isCoach && tour?.phase === 'INTRO' ? tour.step : null;
  const isGroupsAddPhase =
    activeStep === 'coach-groups-tap-add' || activeStep === 'coach-groups-fill';
  const groupCount = state.coachGroups.length;

  const [groupBaseline, setGroupBaseline] = useState<number | null>(null);

  if (isGroupsAddPhase && groupBaseline === null) {
    setGroupBaseline(groupCount);
  } else if (!isGroupsAddPhase && groupBaseline !== null) {
    setGroupBaseline(null);
  }

  const groupCreated = isGroupsAddPhase && groupBaseline !== null && groupCount > groupBaseline;

  useEffect(() => {
    if (!activeStep) return;

    if (activeStep === 'coach-go-to-groups') {
      if (activeTab === 'groups') {
        setCoachTourStep('coach-groups-tap-add');
      }
      return;
    }

    if (activeStep === 'coach-groups-tap-add') {
      if (groupCreated) {
        closeTopModal();
        setCoachTourStep('coach-go-to-plan');
        return;
      }
      const checkModal = () => {
        if (document.querySelector('[data-dialog-scroll]')) {
          setCoachTourStep('coach-groups-fill');
        }
      };
      checkModal();
      const id = window.setInterval(checkModal, POLL_MS);
      return () => window.clearInterval(id);
    }

    if (activeStep === 'coach-groups-fill') {
      if (groupCreated) {
        closeTopModal();
        setCoachTourStep('coach-go-to-plan');
        return;
      }
      let missingCount = 0;
      const checkStillOpen = () => {
        if (document.querySelector('[data-sheet-panel]') || document.querySelector('[data-dialog-scroll]')) {
          missingCount = 0;
        } else {
          missingCount += 1;
          if (missingCount >= 2) {
            setCoachTourStep('coach-groups-tap-add');
          }
        }
      };
      const id = window.setInterval(checkStillOpen, POLL_MS);
      return () => window.clearInterval(id);
    }

    if (activeStep === 'coach-go-to-plan') {
      if (activeTab === 'plan') {
        setCoachTourStep('coach-plan-days');
      }
      return;
    }

    if (activeStep === 'coach-go-to-training') {
      if (activeTab === 'training') {
        setCoachTourStep('coach-training-rotations');
      }
    }
  }, [activeStep, activeTab, groupCreated]);

  const handleFinish = useCallback(() => {
    closeTopModal();
    setActiveTab('training');
    finishCoachIntroTour();
  }, [setActiveTab]);

  if (!isCoach || tour?.phase !== 'INTRO') return null;

  const { onboarding } = t.coach;
  const { steps } = onboarding;
  const totalSteps = STEP_ORDER.length;
  const stepIndex = Math.max(0, STEP_ORDER.indexOf(tour.step));
  const stepNum = stepIndex + 1;
  const stepLabel = fmt(onboarding.stepOf, { n: stepNum, total: totalSteps });
  const progress = { current: stepNum, total: totalSteps };

  if (tour.step === 'coach-ready') {
    return (
      <GymnastSpotlightOverlay
        open
        positionHint="center"
        tone="FX"
        progress={progress}
        stepLabel={stepLabel}
        steps={[{ title: steps.ready.title, body: steps.ready.body }]}
        onClose={handleFinish}
        onSkip={handleFinish}
        footer={
          <div className="pt-1">
            <button
              type="button"
              onClick={handleFinish}
              className="kh-btn pressable w-full justify-center"
              data-size="sm"
              data-variant="tone"
              data-tone="FX"
            >
              {steps.ready.cta}
            </button>
          </div>
        }
      />
    );
  }

  let config: StepConfig;
  switch (tour.step) {
    case 'coach-welcome':
      config = {
        positionHint: 'center',
        tone: TAB_TONE.training,
        spotlight: {
          title: steps.welcome.title,
          body: steps.welcome.body,
        },
        primaryLabel: steps.welcome.cta,
        primarySolid: true,
        onPrimary: () => setCoachTourStep('coach-go-to-groups'),
      };
      break;
    case 'coach-go-to-groups':
      config = {
        interactive: true,
        tone: TAB_TONE.groups,
        spotlight: {
          targetSelector: '[data-tab-id="groups"]',
          title: steps.goToGroups.title,
          body: steps.goToGroups.body,
        },
      };
      break;
    case 'coach-groups-tap-add':
      config = {
        interactive: true,
        tone: TAB_TONE.groups,
        spotlight: {
          targetSelector: '[data-dock-action="add-group"]',
          fallbackSelectors: ['[data-dock]'],
          title: steps.groupsTapAdd.title,
          body: steps.groupsTapAdd.body,
        },
      };
      break;
    case 'coach-groups-fill':
      config = {
        interactive: true,
        pulseTarget: false,
        positionHint: 'top',
        tone: TAB_TONE.groups,
        spotlight: {
          targetSelector: '[data-sheet-panel]',
          fallbackSelectors: ['[data-dialog-scroll]'],
          matchLast: true,
          title: steps.groupsFill.title,
          body: steps.groupsFill.body,
        },
      };
      break;
    case 'coach-go-to-plan':
      config = {
        interactive: true,
        tone: TAB_TONE.plan,
        spotlight: {
          targetSelector: '[data-tab-id="plan"]',
          title: steps.goToPlan.title,
          body: steps.goToPlan.body,
        },
      };
      break;
    case 'coach-plan-days':
      config = {
        tone: TAB_TONE.plan,
        spotlight: {
          targetId: 'coach-plan-days',
          fallbackSelectors: ['[data-tour-id="coach-plan-week"]'],
          title: steps.planDays.title,
          body: steps.planDays.body,
        },
        primaryLabel: onboarding.next,
        primarySolid: true,
        onPrimary: () => setCoachTourStep('coach-go-to-training'),
      };
      break;
    case 'coach-go-to-training':
      config = {
        interactive: true,
        tone: TAB_TONE.training,
        spotlight: {
          targetSelector: '[data-tab-id="training"]',
          title: steps.goToTraining.title,
          body: steps.goToTraining.body,
        },
      };
      break;
    case 'coach-training-rotations':
      config = {
        tone: TAB_TONE.training,
        spotlight: {
          targetId: 'coach-training-rotations',
          fallbackSelectors: ['[data-tour-id="coach-training-groups"]'],
          title: steps.trainingRotations.title,
          body: steps.trainingRotations.body,
        },
        primaryLabel: onboarding.next,
        primarySolid: true,
        onPrimary: () => setCoachTourStep('coach-training-attendance'),
      };
      break;
    case 'coach-training-attendance':
      config = {
        tone: TAB_TONE.training,
        spotlight: {
          targetId: 'coach-training-attendance',
          fallbackSelectors: ['[data-dock-action="attendance"]', '[data-dock]'],
          title: steps.trainingAttendance.title,
          body: steps.trainingAttendance.body,
        },
        primaryLabel: onboarding.next,
        primarySolid: true,
        onPrimary: () => setCoachTourStep('coach-training-dock'),
      };
      break;
    case 'coach-training-dock':
      config = {
        tone: TAB_TONE.training,
        spotlight: {
          targetSelector: '[data-dock]',
          title: steps.trainingDock.title,
          body: steps.trainingDock.body,
        },
        primaryLabel: onboarding.next,
        primarySolid: true,
        onPrimary: () => setCoachTourStep('coach-ready'),
      };
      break;
  }

  return (
    <GymnastSpotlightOverlay
      open
      interactive={config.interactive}
      pulseTarget={config.pulseTarget}
      positionHint={config.positionHint}
      tone={config.tone}
      progress={progress}
      stepLabel={stepLabel}
      steps={[config.spotlight]}
      onClose={handleFinish}
      onSkip={handleFinish}
      confirmSkip={onboarding.skipConfirm}
      footer={({ requestSkip }) => (
        <div className="flex items-center justify-between gap-2 pt-1">
          <button type="button" onClick={requestSkip} className="kh-btn pressable" data-size="sm">
            {onboarding.skip}
          </button>
          {config.onPrimary && config.primaryLabel && (
            <button
              type="button"
              onClick={config.onPrimary}
              className="kh-btn pressable"
              data-size="sm"
              data-variant={config.primarySolid ? 'solid' : undefined}
            >
              <span>{config.primaryLabel}</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      )}
    />
  );
}
