import { AlertTriangle, ChevronRight } from 'lucide-react';
import { useCallback, useState } from 'react';
import { deleteAttempt } from '../../context/actions/training';
import { useAppState, useAppUi } from '../../context/AppContext';
import { TAB_TONE } from '../../data/apparatus';
import type { TabId } from '../../types';
import { fmt } from '../../utils/search';
import { closeTopModal } from '../common/Modal';
import { GymnastSpotlightOverlay } from './GymnastSpotlightOverlay';
import {
  finishGymnastIntroTour,
  setGymnastTourStep,
  useGymnastTour,
} from './gymnastTourState';

const OPTIONAL_PAGES: TabId[] = ['plan', 'prep', 'competition'];

export function GymnastTourOverlay() {
  const { state, isCoach, mutate, t } = useAppState();
  const { setActiveTab } = useAppUi();
  const tour = useGymnastTour();

  const itemCount = state.learningSkills.length + state.routines.length;
  const [routinesBaseline, setRoutinesBaseline] = useState<number | null>(null);
  const isRoutinesAddStep = !isCoach && tour?.phase === 'INTRO' && tour.step === 'routines-add';

  if (isRoutinesAddStep && routinesBaseline === null) {
    setRoutinesBaseline(itemCount);
  } else if (!isRoutinesAddStep && routinesBaseline !== null) {
    setRoutinesBaseline(null);
  }

  const routinesAddedDone = isRoutinesAddStep && routinesBaseline !== null && itemCount > routinesBaseline;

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

  if (tour.step === 'training-intro') {
    return (
      <GymnastSpotlightOverlay
        open
        tone={TAB_TONE.training}
        stepLabel={fmt(t.gymnastTour.stepOf, { n: 1, total: 5 })}
        steps={[
          {
            targetId: 'training-apparatus-list',
            title: steps.trainingIntro.title,
            body: steps.trainingIntro.body,
          },
        ]}
        onClose={handleSkip}
        onSkip={handleSkip}
        footer={
          <div className="flex items-center justify-between gap-2 pt-1">
            <button type="button" onClick={handleSkip} className="kh-btn pressable" data-size="sm">
              {t.gymnastTour.skip}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('routines');
                setGymnastTourStep('routines-add');
              }}
              className="kh-btn pressable"
              data-size="sm"
              data-variant="solid"
            >
              <span>{steps.trainingIntro.cta}</span>
              <ChevronRight size={14} />
            </button>
          </div>
        }
      />
    );
  }

  if (tour.step === 'routines-add') {
    const goToLogStep = () => {
      closeTopModal();
      setActiveTab('training');
      setGymnastTourStep('training-log-nailed');
    };
    return (
      <GymnastSpotlightOverlay
        open
        interactive
        positionHint="top"
        tone={routinesAddedDone ? 'OK' : TAB_TONE.routines}
        stepLabel={fmt(t.gymnastTour.stepOf, { n: 2, total: 5 })}
        steps={[
          {
            targetSelector: '[data-dock]',
            title: routinesAddedDone ? steps.routinesAdded.title : steps.routinesAdd.title,
            body: routinesAddedDone ? steps.routinesAdded.body : steps.routinesAdd.body,
          },
        ]}
        onClose={handleSkip}
        onSkip={handleSkip}
        footer={
          <div className="flex items-center justify-between gap-2 pt-1">
            <button type="button" onClick={handleSkip} className="kh-btn pressable" data-size="sm">
              {t.gymnastTour.skip}
            </button>
            <button
              type="button"
              onClick={goToLogStep}
              className="kh-btn pressable"
              data-size="sm"
              data-variant={routinesAddedDone ? 'solid' : undefined}
            >
              <span>{routinesAddedDone ? steps.routinesAdded.cta : t.gymnastTour.continue}</span>
              <ChevronRight size={14} />
            </button>
          </div>
        }
      />
    );
  }

  if (tour.step === 'training-log-nailed') {
    return (
      <GymnastSpotlightOverlay
        open
        interactive
        positionHint="top"
        tone={TAB_TONE.training}
        stepLabel={fmt(t.gymnastTour.stepOf, { n: 3, total: 5 })}
        steps={[
          {
            targetSelector: '[data-dock]',
            title: steps.logNailed.title,
            body: steps.logNailed.body,
          },
        ]}
        onClose={handleSkip}
        onSkip={handleSkip}
        footer={
          <div className="flex items-center justify-between gap-2 pt-1">
            <button type="button" onClick={handleSkip} className="kh-btn pressable" data-size="sm">
              {t.gymnastTour.skip}
            </button>
            <button
              type="button"
              onClick={() => setGymnastTourStep('training-log-missed')}
              className="kh-btn pressable"
              data-size="sm"
            >
              <span>{t.gymnastTour.continue}</span>
              <ChevronRight size={14} />
            </button>
          </div>
        }
      />
    );
  }

  if (tour.step === 'training-log-missed') {
    const bothLogged = Boolean(
      tour.loggedMissed || (tour.trialAttempts.length >= 2 && tour.loggedNailed && tour.loggedMissed),
    );
    const goToStats = () => {
      closeTopModal();
      setActiveTab('stats');
      setGymnastTourStep('stats-intro');
    };
    return (
      <GymnastSpotlightOverlay
        open
        interactive
        positionHint="top"
        tone={bothLogged ? 'OK' : TAB_TONE.training}
        stepLabel={fmt(t.gymnastTour.stepOf, { n: 4, total: 5 })}
        steps={[
          {
            title: bothLogged ? steps.logBothDone.title : steps.logMissed.title,
            body: bothLogged ? steps.logBothDone.body : steps.logMissed.body,
          },
        ]}
        onClose={handleSkip}
        onSkip={handleSkip}
        footer={
          <div className="flex items-center justify-between gap-2 pt-1">
            <button type="button" onClick={handleSkip} className="kh-btn pressable" data-size="sm">
              {t.gymnastTour.skip}
            </button>
            <button
              type="button"
              onClick={goToStats}
              className="kh-btn pressable"
              data-size="sm"
              data-variant={bothLogged ? 'solid' : undefined}
            >
              <span>{bothLogged ? steps.logBothDone.cta : t.gymnastTour.continue}</span>
              <ChevronRight size={14} />
            </button>
          </div>
        }
      />
    );
  }

  if (tour.step === 'stats-intro') {
    return (
      <GymnastSpotlightOverlay
        open
        tone={TAB_TONE.stats}
        stepLabel={fmt(t.gymnastTour.stepOf, { n: 5, total: 5 })}
        steps={[
          {
            targetId: 'stats-overview',
            title: steps.statsIntro.title,
            body: steps.statsIntro.body,
          },
        ]}
        onClose={handleSkip}
        onSkip={handleSkip}
        footer={
          <div className="flex items-center justify-between gap-2 pt-1">
            <button type="button" onClick={handleSkip} className="kh-btn pressable" data-size="sm">
              {t.gymnastTour.skip}
            </button>
            <button
              type="button"
              onClick={() => setGymnastTourStep('ready')}
              className="kh-btn pressable"
              data-size="sm"
              data-variant="solid"
            >
              <span>{steps.statsIntro.cta}</span>
              <ChevronRight size={14} />
            </button>
          </div>
        }
      />
    );
  }

  return (
    <GymnastSpotlightOverlay
      open
      positionHint="center"
      tone="FX"
      stepLabel={fmt(t.gymnastTour.stepOf, { n: 5, total: 5 })}
      steps={[
        {
          title: steps.ready.title,
          body: steps.ready.body,
        },
      ]}
      onClose={handleSkip}
      onSkip={handleSkip}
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
