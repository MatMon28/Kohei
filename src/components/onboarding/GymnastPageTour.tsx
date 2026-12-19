import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { TAB_TONE } from '../../data/apparatus';
import { fmt } from '../../utils/search';
import { GymnastSpotlightOverlay, type SpotlightStep } from './GymnastSpotlightOverlay';
import {
  clearFocusModeTourRequest,
  markGymnastPageTourSeen,
  markTourChecklistItem,
  useFocusTourState,
  useGymnastPageTour,
  useGymnastTour,
} from './gymnastTourState';

const STEP_FALLBACKS: Record<string, string[]> = {
  'gymnast-plan-first-day': ['[data-tour-id="gymnast-plan-days"]', '[data-tour-id="gymnast-plan-header"]'],
  'gymnast-plan-day-builder': ['[data-tour-id="gymnast-plan-first-day"]', '[data-tour-id="gymnast-plan-days"]'],
  'gymnast-plan-weekly-builder': ['[data-tour-id="gymnast-plan-mode"]', '[data-tour-id="gymnast-plan-header"]'],
  'gymnast-prep-first-category': ['[data-tour-id="gymnast-prep-categories"]', '[data-tour-id="gymnast-prep-header"]'],
  'gymnast-prep-history-filters': ['[data-tour-id="gymnast-prep-header"]'],
  'gymnast-prep-dock': ['[data-dock]'],
  'gymnast-competition-dock': ['[data-dock]'],
};

export function GymnastPageTour({
  tab,
  onActiveStepChange,
}: {
  tab: 'plan' | 'prep' | 'competition';
  onActiveStepChange?: (stepIndex: number | null) => void;
}) {
  const { isCoach, t } = useAppState();
  const { activeTab } = useAppUi();
  const tour = useGymnastTour();
  const [stepIndex, setStepIndex] = useState(0);

  const enabled = !isCoach && activeTab === tab && tour?.phase !== 'INTRO';
  const { open, close } = useGymnastPageTour(tab, enabled);

  useEffect(() => {
    onActiveStepChange?.(open ? stepIndex : null);
  }, [open, stepIndex, onActiveStepChange]);

  const handleClose = useCallback(() => {
    setStepIndex(0);
    close();
  }, [close]);

  const steps = useMemo<SpotlightStep[]>(
    () =>
      t.gymnastTour.pageTours[tab].map((step) => ({
        targetId: step.targetId,
        targetSelector: step.targetId.endsWith('-dock') ? '[data-dock]' : undefined,
        fallbackSelectors: STEP_FALLBACKS[step.targetId],
        title: step.title,
        body: step.body,
      })),
    [t.gymnastTour.pageTours, tab],
  );

  return (
    <GymnastSpotlightOverlay
      key={tab}
      open={open}
      steps={steps}
      stepIndex={stepIndex}
      onStepChange={setStepIndex}
      onClose={handleClose}
      onSkip={handleClose}
      confirmSkip={t.gymnastTour.pageSkipConfirm}
      tone={TAB_TONE[tab]}
    />
  );
}

export function GymnastFocusTour() {
  const { isCoach, t } = useAppState();
  const { focusActive } = useFocus();
  const tour = useGymnastTour();
  const { armed, fromGrip } = useFocusTourState();
  const [stepIndex, setStepIndex] = useState(0);

  const enabled = !isCoach && focusActive && tour?.phase !== 'INTRO';
  const { open: inFocusOpen, close: closeInFocus } = useGymnastPageTour('focus', enabled);

  useEffect(() => {
    if (armed && focusActive) {
      markTourChecklistItem('focus');
      clearFocusModeTourRequest(true);
    }
  }, [armed, focusActive]);

  const handleSkipGrip = useCallback(() => {
    clearFocusModeTourRequest(false);
    markGymnastPageTourSeen('focus');
    markTourChecklistItem('focus');
  }, []);

  const handleCloseInFocus = useCallback(() => {
    setStepIndex(0);
    clearFocusModeTourRequest(false);
    closeInFocus();
  }, [closeInFocus]);

  const focusSteps = useMemo<SpotlightStep[]>(
    () =>
      t.gymnastTour.pageTours.focus.map((step) => ({
        targetId: step.targetId,
        title: step.title,
        body: step.body,
      })),
    [t.gymnastTour.pageTours.focus],
  );

  if (armed && !focusActive && !isCoach && tour?.phase !== 'INTRO') {
    const total = focusSteps.length + 1;
    return (
      <GymnastSpotlightOverlay
        key="focus-grip"
        open
        interactive
        tone="FX"
        progress={{ current: 1, total }}
        stepLabel={fmt(t.gymnastTour.stepOf, { n: 1, total })}
        steps={[{
          targetId: 'header-focus-btn',
          title: t.gymnastTour.focusGripStep.title,
          body: t.gymnastTour.focusGripStep.body,
        }]}
        confirmSkip={t.gymnastTour.pageSkipConfirm}
        onClose={handleSkipGrip}
        onSkip={handleSkipGrip}
        footer={({ requestSkip }) => (
          <div className="flex items-center justify-between gap-2 pt-1">
            <button type="button" onClick={requestSkip} className="kh-btn pressable" data-size="sm">
              {t.gymnastTour.skip}
            </button>
          </div>
        )}
      />
    );
  }

  const total = fromGrip ? focusSteps.length + 1 : focusSteps.length;
  const current = fromGrip ? stepIndex + 2 : stepIndex + 1;

  return (
    <GymnastSpotlightOverlay
      key="focus"
      open={inFocusOpen}
      steps={focusSteps}
      stepIndex={stepIndex}
      onStepChange={setStepIndex}
      progress={{ current, total }}
      stepLabel={fmt(t.gymnastTour.stepOf, { n: current, total })}
      onClose={handleCloseInFocus}
      onSkip={handleCloseInFocus}
      confirmSkip={t.gymnastTour.pageSkipConfirm}
      tone="FX"
    />
  );
}
