import { Clock, Hash, Music, Trophy } from 'lucide-react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { useCoachMusic } from '../../../context/CoachMusicContext';
import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import type { GroupWidgetId } from '../../../types';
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
  const { session, openWidget, toggleWidget, athleteCounter } = useCoachGroupMode();
  const { isTimer1Running, isTimer2Running, isChallengeActive } = useCoachWidgets();
  const { status: musicStatus } = useCoachMusic();

  const isMusicLive = musicStatus === 'playing' || musicStatus === 'lead-in' || musicStatus === 'delay';
  const counterState = athleteCounter.state;
  const counterNum =
    counterState.mode === 'SUM' ? Math.round(sumCounterEntries(counterState.entries)) : counterState.count;
  const counterHasValue =
    counterState.mode === 'SUM' ? counterState.entries.length > 0 : counterState.count > 0;

  const isVisuallyOpen = (id: GroupWidgetId) => session.openWidgets[id] && !session.widgetPanelCollapsed;
  const handleWidgetClick = (id: GroupWidgetId) => {
    if (session.openWidgets[id] && session.widgetPanelCollapsed) {
      openWidget(id, session.widgetSizes[id] === 'FULL' ? 'FULL' : 'HALF');
      return;
    }
    toggleWidget(id);
  };

  const timer1Open = isVisuallyOpen('timer1');
  const timer2Open = isVisuallyOpen('timer2');
  const counterOpen = isVisuallyOpen('counter');
  const musicOpen = isVisuallyOpen('music');
  const challengeOpen = isVisuallyOpen('challenge');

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
          data-active={timer1Open ? 'true' : undefined}
          aria-pressed={timer1Open}
          className={btnCls}
          onClick={() => handleWidgetClick('timer1')}
          aria-label={gm.timer1Btn}
          title={gm.timer1Btn}
        >
          <span data-tone-ink={timer1Open ? '' : undefined} className="grid place-items-center">
            <Clock size={iconSize} />
          </span>
        </button>
        <IconCornerBadge
          badge="1"
          dot={!timer1Open && isTimer1Running}
          tone={timer1Open || isTimer1Running ? 'COND' : 'NEUTRAL'}
          dotVariant="ok"
        />
      </span>

      {/* Timer 2 (Shared) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="timer2"
          data-tone="SR"
          data-active={timer2Open ? 'true' : undefined}
          aria-pressed={timer2Open}
          className={btnCls}
          onClick={() => handleWidgetClick('timer2')}
          aria-label={gm.timer2Btn}
          title={gm.timer2Btn}
        >
          <span data-tone-ink={timer2Open ? '' : undefined} className="grid place-items-center">
            <Clock size={iconSize} />
          </span>
        </button>
        <IconCornerBadge
          badge="2"
          dot={!timer2Open && isTimer2Running}
          tone={timer2Open || isTimer2Running ? 'SR' : 'NEUTRAL'}
          dotVariant="ok"
        />
      </span>

      {/* Counter (Individual per gymnast) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="counter"
          data-tone="DAILY"
          data-active={counterOpen ? 'true' : undefined}
          aria-pressed={counterOpen}
          className={btnCls}
          onClick={() => handleWidgetClick('counter')}
          aria-label={gm.counterBtn}
          title={gm.counterBtn}
        >
          <span data-tone-ink={counterOpen ? '' : undefined} className="grid place-items-center">
            <Hash size={iconSize} />
          </span>
        </button>
        <IconCornerBadge
          badge={!counterOpen && counterHasValue ? (counterNum > 99 ? '99+' : counterNum) : undefined}
          tone="DAILY"
        />
      </span>

      {/* Music (Shared) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="music"
          data-tone="PH"
          data-active={musicOpen ? 'true' : undefined}
          aria-pressed={musicOpen}
          className={btnCls}
          onClick={() => handleWidgetClick('music')}
          aria-label={gm.musicBtn}
          title={gm.musicBtn}
        >
          <span data-tone-ink={musicOpen ? '' : undefined} className="grid place-items-center">
            <Music size={iconSize} />
          </span>
        </button>
        <IconCornerBadge dot={!musicOpen && isMusicLive} tone="PH" dotVariant="ok" />
      </span>

      {/* Challenge (Shared) */}
      <span className="relative inline-flex">
        <button
          type="button"
          data-group-widget-toggle="challenge"
          data-tone="PB"
          data-active={challengeOpen ? 'true' : undefined}
          aria-pressed={challengeOpen}
          className={btnCls}
          onClick={() => handleWidgetClick('challenge')}
          aria-label={gm.challengeBtn}
          title={gm.challengeBtn}
        >
          <span data-tone-ink={challengeOpen ? '' : undefined} className="grid place-items-center">
            <Trophy size={iconSize} />
          </span>
        </button>
        <IconCornerBadge dot={!challengeOpen && isChallengeActive} tone="PB" dotVariant="tone" />
      </span>
    </div>
  );
}
