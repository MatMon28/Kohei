import { useApp } from '../../../context/AppContext';
import { useCoachMusic } from '../../../context/CoachMusicContext';
import { useCoachWidgets, useCoachWidgetsClock, type CoachTimerSlot } from '../../../context/CoachWidgetsContext';
import { FocusTimerWidget } from '../../focus/FocusTimerWidget';

export function CoachTimerCard({ slot }: { slot: CoachTimerSlot }) {
  const { t } = useApp();
  const { status: musicStatus } = useCoachMusic();
  const {
    sizes,
    setWidgetSize,
    timer1,
    timer2,
    closeWidget,
    setTimerMode,
    toggleMute,
    setStartDelay,
    toggleStopwatch,
    resetStopwatch,
    selectCountdownPreset,
    toggleCountdown,
    resetCountdown,
    addCountdownPreset,
    removeCountdownPreset,
    setTabataConfig,
    toggleTabata,
    resetTabata,
    skipTabataPhase,
    saveTabataPreset,
    deleteTabataPreset,
    applyTabataPreset,
  } = useCoachWidgets();

  const now = useCoachWidgetsClock();
  const timer = slot === 'timer1' ? timer1 : timer2;
  const title = slot === 'timer1' ? t.coach.widgets.timer1 : t.coach.widgets.timer2;
  const externallyMuted = musicStatus === 'playing' || musicStatus === 'lead-in';

  return (
    <FocusTimerWidget
      size={sizes[slot] ?? 'STRIP'}
      controller={{
        timer,
        now,
        title,
        baseTone: slot === 'timer1' ? 'COND' : 'SR',
        externallyMuted,
        showAutoRest: false,
        showTabataPresets: true,
        widgetScope: 'coach',
        coachSlot: slot,
        onSizeChange: (next) => setWidgetSize(slot, next),
        onClose: () => closeWidget(slot),
        setTimerMode: (mode) => setTimerMode(slot, mode),
        toggleMute: () => toggleMute(slot),
        setStartDelay: (seconds) => setStartDelay(slot, seconds),
        toggleStopwatch: () => toggleStopwatch(slot),
        resetStopwatch: () => resetStopwatch(slot),
        selectCountdownPreset: (seconds) => selectCountdownPreset(slot, seconds),
        toggleCountdown: () => toggleCountdown(slot),
        resetCountdown: () => resetCountdown(slot),
        addCountdownPreset,
        removeCountdownPreset,
        setTabataConfig: (cfg) => setTabataConfig(slot, cfg),
        toggleTabata: () => toggleTabata(slot),
        skipTabataPhase: () => skipTabataPhase(slot),
        resetTabata: () => resetTabata(slot),
        saveTabataPreset,
        deleteTabataPreset,
        applyTabataPreset: (preset) => applyTabataPreset(slot, preset),
      }}
    />
  );
}
