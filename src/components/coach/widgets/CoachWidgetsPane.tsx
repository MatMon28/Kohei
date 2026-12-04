import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import type { CoachAthlete } from '../../../types';
import { CoachChallengeCard } from './CoachChallengeCard';
import { CoachCounterCard } from './CoachCounterCard';
import { CoachTimerCard } from './CoachTimerCard';

export function CoachWidgetsPane({ groupAthletes }: { groupAthletes: CoachAthlete[] }) {
  const { open } = useCoachWidgets();
  const anyOpen = open.timer1 || open.timer2 || open.counter || open.challenge;
  if (!anyOpen) return null;

  return (
    <aside className="space-y-3" data-no-swipe>
      {open.timer1 && <CoachTimerCard slot="timer1" />}
      {open.timer2 && <CoachTimerCard slot="timer2" />}
      {open.counter && <CoachCounterCard />}
      {open.challenge && <CoachChallengeCard groupAthletes={groupAthletes} />}
    </aside>
  );
}
