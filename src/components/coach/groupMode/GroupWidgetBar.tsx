import { Clock, Hash, Music, Trophy } from 'lucide-react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { useCoachMusic } from '../../../context/CoachMusicContext';
import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import { cn } from '../../../utils/cn';
import { sumCounterEntries } from '../../../utils/focusChallengeRunner';
import { IconCornerBadge } from '../../common/Controls';

/**
 * Circular icon-only widget toggles (`Timer 1`, `Timer 2`, `Counter`, `Music`, `Challenge`)
 * using `IconCornerBadge` (`1` / `2` / counter count badges and live running/playing dots).
 * Closing a running timer or playing track keeps it running in the background with its live dot visible.
 */
export function GroupWidgetBar({ compact = false }: { compact?: boolean }) {
  const { t } = useAppState();
  const gm = t.coach.groupMode;
  const { session, toggleWidget, athleteCounter } = useCoachGroupMode();
  const { isTimer1Running, isTimer2Running, isChallengeActive } = useCoachWidgets();
  const { status: musicStatus } = useCoachMusic();

  const isMusicLive = musicStatus === 'playing' || musicStatus === 'lead-in' || musicStatus === 'delay';
  const counterState = athleteCounter.state;
  const counterNum =
    counterState.mode === 'SUM' ? Math.round(sumCounterEntries(counterState.entries)) : counterState.count;
  const counterHasValue =
    counterState.mode === 'SUM' ? counterState.entries.length > 0 : counterState.count > 0;

  const btnCls = cn('kh-icon-btn pressable', compact && '!size-9');
  const iconSize = compact ? 17 : 19;

  return (
    <div className={cn('flex items-center', compact ? 'gap-1' : 'gap-1.5')} data-no-swipe>
      {/* Timer 1 (Shared) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="timer1"
          data-tone="COND"
          data-active={session.openWidgets.timer1 ? 'true' : undefined}
          aria-pressed={session.openWidgets.timer1}
          className={btnCls}
          onClick={() => toggleWidget('timer1')}
          aria-label={gm.timer1Btn}
          title={gm.timer1Btn}
        >
          <span data-tone-ink={session.openWidgets.timer1 ? '' : undefined} className="grid place-items-center">
            <Clock size={iconSize} />
          </span>
        </button>
        <IconCornerBadge badge="1" dot={isTimer1Running} tone="COND" dotVariant="ok" />
      </span>

      {/* Timer 2 (Shared) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="timer2"
          data-tone="SR"
          data-active={session.openWidgets.timer2 ? 'true' : undefined}
          aria-pressed={session.openWidgets.timer2}
          className={btnCls}
          onClick={() => toggleWidget('timer2')}
          aria-label={gm.timer2Btn}
          title={gm.timer2Btn}
        >
          <span data-tone-ink={session.openWidgets.timer2 ? '' : undefined} className="grid place-items-center">
            <Clock size={iconSize} />
          </span>
        </button>
        <IconCornerBadge badge="2" dot={isTimer2Running} tone="SR" dotVariant="ok" />
      </span>

      {/* Counter (Individual per gymnast) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="counter"
          data-tone="DAILY"
          data-active={session.openWidgets.counter ? 'true' : undefined}
          aria-pressed={session.openWidgets.counter}
          className={btnCls}
          onClick={() => toggleWidget('counter')}
          aria-label={gm.counterBtn}
          title={gm.counterBtn}
        >
          <span data-tone-ink={session.openWidgets.counter ? '' : undefined} className="grid place-items-center">
            <Hash size={iconSize} />
          </span>
        </button>
        <IconCornerBadge
          badge={counterHasValue ? (counterNum > 99 ? '99+' : counterNum) : undefined}
          tone="DAILY"
        />
      </span>

      {/* Music (Shared) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="music"
          data-tone="PH"
          data-active={session.openWidgets.music ? 'true' : undefined}
          aria-pressed={session.openWidgets.music}
          className={btnCls}
          onClick={() => toggleWidget('music')}
          aria-label={gm.musicBtn}
          title={gm.musicBtn}
        >
          <span data-tone-ink={session.openWidgets.music ? '' : undefined} className="grid place-items-center">
            <Music size={iconSize} />
          </span>
        </button>
        <IconCornerBadge dot={isMusicLive} tone="PH" dotVariant="ok" />
      </span>

      {/* Challenge (Shared) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="challenge"
          data-tone="PB"
          data-active={session.openWidgets.challenge ? 'true' : undefined}
          aria-pressed={session.openWidgets.challenge}
          className={btnCls}
          onClick={() => toggleWidget('challenge')}
          aria-label={gm.challengeBtn}
          title={gm.challengeBtn}
        >
          <span data-tone-ink={session.openWidgets.challenge ? '' : undefined} className="grid place-items-center">
            <Trophy size={iconSize} />
          </span>
        </button>
        <IconCornerBadge dot={isChallengeActive} tone="PB" dotVariant="tone" />
      </span>
    </div>
  );
}
