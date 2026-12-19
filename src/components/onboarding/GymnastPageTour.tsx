import { useMemo } from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { TAB_TONE } from '../../data/apparatus';
import { GymnastSpotlightOverlay, type SpotlightStep } from './GymnastSpotlightOverlay';
import { useGymnastPageTour, useGymnastTour } from './gymnastTourState';

export function GymnastPageTour({ tab }: { tab: 'plan' | 'prep' | 'competition' }) {
  const { isCoach, t } = useAppState();
  const { activeTab } = useAppUi();
  const tour = useGymnastTour();

  const enabled = !isCoach && activeTab === tab && tour?.phase !== 'INTRO';
  const { open, close } = useGymnastPageTour(tab, enabled);

  const steps = useMemo<SpotlightStep[]>(
    () =>
      t.gymnastTour.pageTours[tab].map((step) => ({
        targetId: step.targetId,
        targetSelector: step.targetId.endsWith('-dock') ? '[data-dock]' : undefined,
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
      onClose={close}
      tone={TAB_TONE[tab]}
    />
  );
}

export function GymnastFocusTour() {
  const { isCoach, t } = useAppState();
  const { focusActive } = useFocus();
  const tour = useGymnastTour();

  const enabled = !isCoach && focusActive && tour?.phase !== 'INTRO';
  const { open, close } = useGymnastPageTour('focus', enabled);

  const steps = useMemo<SpotlightStep[]>(
    () =>
      t.gymnastTour.pageTours.focus.map((step) => ({
        targetId: step.targetId,
        title: step.title,
        body: step.body,
      })),
    [t.gymnastTour.pageTours.focus],
  );

  return (
    <GymnastSpotlightOverlay
      key="focus"
      open={open}
      steps={steps}
      onClose={close}
      tone="FX"
    />
  );
}
