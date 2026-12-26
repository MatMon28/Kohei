import { AlertTriangle, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { deleteAttempt } from '../../context/actions/training';
import { useAppState, useAppUi } from '../../context/AppContext';
import { TAB_TONE } from '../../data/apparatus';
import type { GymnastTourStepId } from '../../storage/uiState';
import type { Apparatus, LearningSkill, Routine, TabId } from '../../types';
import { fmt } from '../../utils/search';
import { closeTopModal } from '../common/Modal';
import { GymnastSpotlightOverlay, type SpotlightStep } from './GymnastSpotlightOverlay';
import {
  finishGymnastIntroTour,
  setGymnastTourStep,
  setTourPickedApparatus,
  useGymnastTour,
} from './gymnastTourState';

const OPTIONAL_PAGES: TabId[] = ['plan', 'prep', 'competition'];
const POLL_MS = 180;

const STEP_ORDER: readonly GymnastTourStepId[] = [
  'welcome-date',
  'welcome-tiles',
  'go-to-routines',
  'routines-tap-add-skill',
  'routines-pick-skill',
  'back-to-training',
  'log-tap-dock',
  'log-select-target',
  'log-tap-nailed',
  'log-tap-missed',
  'log-see-strip',
  'stats-filters',
  'stats-card',
  'ready',
];

interface RoutinesBaseline {
  count: number;
  skillIds: Set<string>;
  routineIds: Set<string>;
}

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

function detectAddedApparatus(
  baseline: RoutinesBaseline | null,
  learningSkills: LearningSkill[],
  routines: Routine[],
  resolveSkill: (id: string) => { apparatus: Apparatus } | undefined,
): Apparatus | undefined {
  if (baseline) {
    const newSkill = learningSkills.find((s) => !baseline.skillIds.has(s.id));
    if (newSkill) return resolveSkill(newSkill.skillId)?.apparatus;
    const newRoutine = routines.find((r) => !baseline.routineIds.has(r.id));
    if (newRoutine) return newRoutine.apparatus;
  }
  const latestSkill = learningSkills[learningSkills.length - 1];
  if (latestSkill) return resolveSkill(latestSkill.skillId)?.apparatus;
  return routines[routines.length - 1]?.apparatus;
}

export function GymnastTourOverlay() {
  const { state, isCoach, mutate, t, resolveSkill } = useAppState();
  const { activeTab, setActiveTab } = useAppUi();
  const tour = useGymnastTour();

  const itemCount = state.learningSkills.length + state.routines.length;
  const activeStep = !isCoach && tour?.phase === 'INTRO' ? tour.step : null;
  const isRoutinesAddPhase =
    activeStep === 'routines-tap-add-skill' || activeStep === 'routines-pick-skill';

  const [routinesBaseline, setRoutinesBaseline] = useState<RoutinesBaseline | null>(null);

  if (isRoutinesAddPhase && routinesBaseline === null) {
    setRoutinesBaseline({
      count: itemCount,
      skillIds: new Set(state.learningSkills.map((s) => s.id)),
      routineIds: new Set(state.routines.map((r) => r.id)),
    });
  } else if (!isRoutinesAddPhase && routinesBaseline !== null) {
    setRoutinesBaseline(null);
  }

  const routinesAddedDone =
    isRoutinesAddPhase && routinesBaseline !== null && itemCount > routinesBaseline.count;

  useEffect(() => {
    if (!activeStep) return;

    if (activeStep === 'go-to-routines') {
      if (activeTab === 'routines') {
        setGymnastTourStep('routines-tap-add-skill');
      }
      return;
    }

    if (activeStep === 'routines-tap-add-skill') {
      if (routinesAddedDone) {
        const ap = detectAddedApparatus(
          routinesBaseline,
          state.learningSkills,
          state.routines,
          resolveSkill,
        );
        if (ap) setTourPickedApparatus(ap);
        closeTopModal();
        setGymnastTourStep('back-to-training');
        return;
      }
      const checkModal = () => {
        if (document.querySelector('[data-dialog-scroll]')) {
          setGymnastTourStep('routines-pick-skill');
        }
      };
      checkModal();
      const id = window.setInterval(checkModal, POLL_MS);
      return () => window.clearInterval(id);
    }

    if (activeStep === 'routines-pick-skill') {
      if (routinesAddedDone) {
        const ap = detectAddedApparatus(
          routinesBaseline,
          state.learningSkills,
          state.routines,
          resolveSkill,
        );
        if (ap) setTourPickedApparatus(ap);
        closeTopModal();
        setGymnastTourStep('back-to-training');
        return;
      }
      let missingCount = 0;
      const checkStillOpen = () => {
        if (document.querySelector('[data-sheet-panel]') || document.querySelector('[data-dialog-scroll]')) {
          missingCount = 0;
        } else {
          missingCount += 1;
          if (missingCount >= 2) {
            setGymnastTourStep('routines-tap-add-skill');
          }
        }
      };
      const id = window.setInterval(checkStillOpen, POLL_MS);
      return () => window.clearInterval(id);
    }

    if (activeStep === 'back-to-training') {
      if (activeTab === 'training') {
        closeTopModal();
        setGymnastTourStep('log-tap-dock');
      }
      return;
    }

    if (activeStep === 'log-tap-dock') {
      const checkLogModal = () => {
        if (document.querySelector('[data-tour-id="log-nailed-btn"]:not(:disabled)')) {
          setGymnastTourStep('log-tap-nailed');
        } else if (document.querySelector('[data-tour-id="log-mode-tabs"]')) {
          setGymnastTourStep('log-select-target');
        }
      };
      checkLogModal();
      const id = window.setInterval(checkLogModal, POLL_MS);
      return () => window.clearInterval(id);
    }

    if (activeStep === 'log-select-target') {
      let missingCount = 0;
      const checkTargetSelected = () => {
        if (document.querySelector('[data-tour-id="log-nailed-btn"]:not(:disabled)')) {
          setGymnastTourStep('log-tap-nailed');
          return;
        }
        if (document.querySelector('[data-tour-id="log-mode-tabs"]')) {
          missingCount = 0;
        } else {
          missingCount += 1;
          if (missingCount >= 2) {
            setGymnastTourStep('log-tap-dock');
          }
        }
      };
      checkTargetSelected();
      const id = window.setInterval(checkTargetSelected, POLL_MS);
      return () => window.clearInterval(id);
    }

    if (activeStep === 'log-tap-nailed' || activeStep === 'log-tap-missed') {
      let missingCount = 0;
      const checkLogStillValid = () => {
        if (!document.querySelector('[data-tour-id="log-mode-tabs"]')) {
          missingCount += 1;
          if (missingCount >= 2) {
            setGymnastTourStep('log-tap-dock');
          }
          return;
        }
        missingCount = 0;
        if (document.querySelector('[data-tour-id="log-nailed-btn"]:disabled')) {
          setGymnastTourStep('log-select-target');
        }
      };
      const id = window.setInterval(checkLogStillValid, POLL_MS);
      return () => window.clearInterval(id);
    }
  }, [
    activeStep,
    activeTab,
    routinesAddedDone,
    routinesBaseline,
    state.learningSkills,
    state.routines,
    resolveSkill,
  ]);

  const cleanupAndFinish = useCallback(
    (unlockPages: boolean, pagesPromptAnswered: boolean) => {
      const trials = tour?.trialAttempts ?? [];
      if (trials.length > 0 || unlockPages) {
        mutate((s) => {
          let next = s;
          for (const ref of trials) {
            next = deleteAttempt(next, ref.kind, ref.id);
          }
          if (unlockPages) {
            const toUnlock = new Set<TabId>(OPTIONAL_PAGES);
            const hiddenPages = (next.settings.hiddenPages ?? []).filter((tab) => !toUnlock.has(tab));
            next = { ...next, settings: { ...next.settings, hiddenPages } };
          }
          return next;
        });
      }
      closeTopModal();
      setActiveTab('training');
      finishGymnastIntroTour(pagesPromptAnswered);
    },
    [tour?.trialAttempts, mutate, setActiveTab],
  );

  const handleSkip = useCallback(() => {
    cleanupAndFinish(false, false);
  }, [cleanupAndFinish]);

  if (isCoach || tour?.phase !== 'INTRO') return null;

  const { steps } = t.gymnastTour;
  const totalSteps = STEP_ORDER.length;
  const stepIndex = Math.max(0, STEP_ORDER.indexOf(tour.step));
  const stepNum = stepIndex + 1;
  const stepLabel = fmt(t.gymnastTour.stepOf, { n: stepNum, total: totalSteps });
  const progress = { current: stepNum, total: totalSteps };

  if (tour.step === 'ready') {
    return (
      <GymnastSpotlightOverlay
        open
        positionHint="center"
        tone="FX"
        progress={progress}
        stepLabel={stepLabel}
        steps={[{ title: steps.ready.title, body: steps.ready.body }]}
        onClose={() => cleanupAndFinish(false, true)}
        onSkip={() => cleanupAndFinish(false, true)}
        footer={
          <div className="space-y-2.5 pt-1">
            <div
              data-tone="PB"
              className="flex items-center gap-2 rounded-xl border border-tone-border bg-tone-soft px-3 py-2 text-xs font-semibold text-tone-ink"
            >
              <AlertTriangle size={15} className="flex-none" data-tone-ink />
              <span data-tone-ink>{steps.ready.warning}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => cleanupAndFinish(true, true)}
                className="kh-btn pressable w-full justify-center"
                data-size="sm"
                data-variant="tone"
                data-tone="FX"
              >
                {steps.ready.unlockCta}
              </button>
              <button
                type="button"
                onClick={() => cleanupAndFinish(false, true)}
                className="kh-btn pressable w-full justify-center"
                data-size="sm"
              >
                {steps.ready.essentialCta}
              </button>
            </div>
          </div>
        }
      />
    );
  }

  const pickedDockSelector = tour.pickedApparatus
    ? `[data-dock-action="${tour.pickedApparatus}"]`
    : '[data-dock] button:first-child';
  const pickedDockFallbacks = tour.pickedApparatus
    ? ['[data-dock] button:first-child', '[data-dock]']
    : ['[data-dock]'];

  let config: StepConfig;
  switch (tour.step) {
    case 'welcome-date':
      config = {
        tone: TAB_TONE.training,
        spotlight: {
          targetId: 'training-day-nav',
          title: steps.welcomeDate.title,
          body: steps.welcomeDate.body,
        },
        primaryLabel: t.gymnastTour.next,
        primarySolid: true,
        onPrimary: () => setGymnastTourStep('welcome-tiles'),
      };
      break;
    case 'welcome-tiles':
      config = {
        tone: TAB_TONE.training,
        spotlight: {
          targetId: 'training-apparatus-list',
          title: steps.welcomeTiles.title,
          body: steps.welcomeTiles.body,
        },
        primaryLabel: t.gymnastTour.next,
        primarySolid: true,
        onPrimary: () => setGymnastTourStep('go-to-routines'),
      };
      break;
    case 'go-to-routines':
      config = {
        interactive: true,
        tone: TAB_TONE.routines,
        spotlight: {
          targetSelector: '[data-tab-id="routines"]',
          title: steps.goToRoutines.title,
          body: steps.goToRoutines.body,
        },
      };
      break;
    case 'routines-tap-add-skill':
      config = {
        interactive: true,
        tone: TAB_TONE.routines,
        spotlight: {
          targetSelector: '[data-tour-id="routines-first-tile"] [data-tile-add]',
          fallbackSelectors: ['[data-tour-id="routines-first-tile"]'],
          title: steps.routinesTapAddSkill.title,
          body: steps.routinesTapAddSkill.body,
        },
      };
      break;
    case 'routines-pick-skill':
      config = {
        interactive: true,
        pulseTarget: false,
        positionHint: 'top',
        tone: TAB_TONE.routines,
        spotlight: {
          targetSelector: '[data-sheet-panel]',
          fallbackSelectors: ['[data-dialog-scroll]'],
          matchLast: true,
          title: steps.routinesPickSkill.title,
          body: steps.routinesPickSkill.body,
        },
      };
      break;
    case 'back-to-training':
      config = {
        interactive: true,
        tone: 'OK',
        spotlight: {
          targetSelector: '[data-tab-id="training"]',
          title: steps.backToTraining.title,
          body: steps.backToTraining.body,
        },
      };
      break;
    case 'log-tap-dock':
      config = {
        interactive: true,
        tone: TAB_TONE.training,
        spotlight: {
          targetSelector: pickedDockSelector,
          fallbackSelectors: pickedDockFallbacks,
          title: steps.logTapDock.title,
          body: steps.logTapDock.body,
        },
      };
      break;
    case 'log-select-target':
      config = {
        interactive: true,
        tone: TAB_TONE.training,
        spotlight: {
          targetId: 'log-picker',
          title: steps.logSelectTarget.title,
          body: steps.logSelectTarget.body,
        },
      };
      break;
    case 'log-tap-nailed':
      config = {
        interactive: true,
        tone: 'OK',
        spotlight: {
          targetId: 'log-nailed-btn',
          title: steps.logTapNailed.title,
          body: steps.logTapNailed.body,
        },
      };
      break;
    case 'log-tap-missed':
      config = {
        interactive: true,
        tone: 'FAIL',
        spotlight: {
          targetId: 'log-missed-btn',
          title: steps.logTapMissed.title,
          body: steps.logTapMissed.body,
        },
      };
      break;
    case 'log-see-strip':
      config = {
        interactive: false,
        tone: 'OK',
        spotlight: {
          targetId: 'log-attempt-strip',
          title: steps.logSeeStrip.title,
          body: steps.logSeeStrip.body,
        },
        primaryLabel: steps.logSeeStrip.cta,
        primarySolid: true,
        onPrimary: () => {
          closeTopModal();
          setActiveTab('stats');
          setGymnastTourStep('stats-filters');
        },
      };
      break;
    case 'stats-filters':
      config = {
        tone: TAB_TONE.stats,
        spotlight: {
          targetId: 'stats-filters',
          title: steps.statsFilters.title,
          body: steps.statsFilters.body,
        },
        primaryLabel: t.gymnastTour.next,
        primarySolid: true,
        onPrimary: () => setGymnastTourStep('stats-card'),
      };
      break;
    case 'stats-card':
      config = {
        tone: TAB_TONE.stats,
        spotlight: {
          targetId: 'stats-primary-card',
          title: steps.statsCard.title,
          body: steps.statsCard.body,
        },
        primaryLabel: t.gymnastTour.next,
        primarySolid: true,
        onPrimary: () => setGymnastTourStep('ready'),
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
      onClose={handleSkip}
      onSkip={handleSkip}
      confirmSkip={t.gymnastTour.skipConfirm}
      footer={({ requestSkip }) => (
        <div className="flex items-center justify-between gap-2 pt-1">
          <button type="button" onClick={requestSkip} className="kh-btn pressable" data-size="sm">
            {t.gymnastTour.skip}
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
