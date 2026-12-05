import { Users } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { useCoachWidgets, useCoachWidgetsClock } from '../../../context/CoachWidgetsContext';
import type { CoachAthlete } from '../../../types';
import { FocusChallengeWidget } from '../../focus/FocusChallengeWidget';

export function CoachChallengeCard({ groupAthletes }: { groupAthletes: CoachAthlete[] }) {
  const { t } = useApp();
  const {
    sizes,
    setWidgetSize,
    challenge,
    closeWidget,
    updateChallengeSetup,
    loadChallengeFromGroup,
    startChallenge,
    selectChallengeParticipant,
    logChallengeValue,
    undoLastChallengeAttempt,
    toggleChallengeTimed,
    resetChallengeTimedClock,
    stepChallengeTimedCursor,
    editChallengeTimedSlot,
    endChallenge,
    setChallengeResultsMeta,
    saveChallengeResult,
    rematchChallenge,
    newChallengeSetup,
  } = useCoachWidgets();

  const now = useCoachWidgetsClock();

  return (
    <FocusChallengeWidget
      size={sizes.challenge ?? 'HALF'}
      controller={{
        challenge,
        now,
        onSizeChange: (next) => setWidgetSize('challenge', next),
        onClose: () => closeWidget('challenge'),
        updateChallengeSetup,
        startChallenge,
        selectChallengeParticipant,
        logChallengeValue,
        undoLastChallengeAttempt,
        toggleChallengeTimed,
        resetChallengeTimedClock,
        stepChallengeTimedCursor,
        editChallengeTimedSlot,
        endChallenge,
        setChallengeResultsMeta,
        saveChallengeResult,
        rematchChallenge,
        newChallengeSetup,
        widgetScope: 'coach',
        setupHeaderSlot: groupAthletes.length > 0 ? (
          <button
            type="button"
            className="kh-btn pressable w-full"
            data-size="sm"
            data-on-tile="true"
            onClick={() => loadChallengeFromGroup(groupAthletes)}
          >
            <Users size={14} />
            <span>{t.coach.widgets.loadFromGroup} ({groupAthletes.length})</span>
          </button>
        ) : undefined,
      }}
    />
  );
}
