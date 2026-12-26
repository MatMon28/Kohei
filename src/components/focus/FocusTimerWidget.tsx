import { Pause, Play, SkipForward, SlidersHorizontal, Timer as TimerIcon, Volume2, VolumeX, X } from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus, useFocusClock } from '../../context/FocusContext';
import { DEFAULT_FOCUS_TIMER_PRESETS } from '../../context/appStorage';
import type { FocusToolSize } from '../../storage/focusSession';
import type { FocusTabataPreset } from '../../types';
import { cn } from '../../utils/cn';
import {
  formatCountdownMs,
  formatStopwatchMs,
  getCountdownRemainingMs,
  getFlexTabataRemainingMs,
  getStopwatchElapsedMs,
  getTabataRemainingMs,
  getTimerDelayRemainingMs,
  sanitizeTimerStartDelay,
  type FocusTabataConfig,
  type FocusTimerMode,
  type FocusTimerState,
  type TimerStartDelaySeconds,
} from '../../utils/focusTimers';
import { SwipeTabs } from '../common/SwipeTabs';
import { CountdownPane, StopwatchPane, TabataPane } from './FocusTimerPanes';
import { FocusTimerModals, TabataSetupModal } from './FocusTimerSubparts';
import { FocusWidgetHeader, FocusWidgetStrip } from './FocusWidgetHeader';

export interface TimerWidgetController {
  timer: FocusTimerState;
  now: number;
  title?: string;
  baseTone?: string;
  externallyMuted?: boolean;
  showAutoRest?: boolean;
  showTabataPresets?: boolean;
  widgetScope?: 'focus' | 'coach';
  coachSlot?: 'timer1' | 'timer2';
  onSizeChange: (next: FocusToolSize) => void;
  onClose: () => void;
  setTimerMode: (mode: FocusTimerMode) => void;
  toggleMute: () => void;
  setStartDelay: (seconds: TimerStartDelaySeconds) => void;
  toggleStopwatch: () => void;
  resetStopwatch: () => void;
  selectCountdownPreset: (seconds: number) => void;
  toggleCountdown: () => void;
  resetCountdown: () => void;
  addCountdownPreset: (seconds: number) => void;
  removeCountdownPreset: (seconds: number) => void;
  setTabataConfig: (cfg: FocusTabataConfig) => void;
  toggleTabata: () => void;
  skipTabataPhase: () => void;
  resetTabata: () => void;
  saveTabataPreset?: (name: string, config: FocusTabataConfig) => void;
  deleteTabataPreset?: (id: string) => void;
  applyTabataPreset?: (preset: FocusTabataPreset) => void;
}

export function FocusTimerWidget({ size, coexistCompact = false, controller }: { size: FocusToolSize; coexistCompact?: boolean; controller?: TimerWidgetController }) {
  const { state, t } = useApp();
  const focus = useFocus();
  const focusNow = useFocusClock();

  const [tabataSetupOpen, setTabataSetupOpen] = useState(false);
  const [addingPreset, setAddingPreset] = useState(false);
  const [cdEditStep, setCdEditStep] = useState<'min' | 'sec' | null>(null);
  const [tabataDirectStep, setTabataDirectStep] = useState<'workSeconds' | 'restSeconds' | null>(null);
  const [tabataRoundsModalOpen, setTabataRoundsModalOpen] = useState(false);
  const [cdPresetsExpanded, setCdPresetsExpanded] = useState(false);
  const [tabataPresetsExpanded, setTabataPresetsExpanded] = useState(false);

  const timer = controller ? controller.timer : focus.session.timer;
  const now = controller ? controller.now : focusNow;
  const onSizeChange = controller ? controller.onSizeChange : (next: FocusToolSize) => focus.setToolSize('timer', next);
  const onClose = controller ? controller.onClose : () => focus.closeTool('timer');
  const setTimerMode = controller ? controller.setTimerMode : focus.setTimerMode;
  const toggleMute = controller ? controller.toggleMute : focus.toggleMute;
  const setStartDelay = controller ? controller.setStartDelay : focus.setStartDelay;
  const toggleStopwatch = controller ? controller.toggleStopwatch : focus.toggleStopwatch;
  const resetStopwatch = controller ? controller.resetStopwatch : focus.resetStopwatch;
  const selectCountdownPreset = controller ? controller.selectCountdownPreset : focus.selectCountdownPreset;
  const toggleCountdown = controller ? controller.toggleCountdown : focus.toggleCountdown;
  const resetCountdown = controller ? controller.resetCountdown : focus.resetCountdown;
  const addCountdownPreset = controller ? controller.addCountdownPreset : focus.addCountdownPreset;
  const removeCountdownPreset = controller ? controller.removeCountdownPreset : focus.removeCountdownPreset;
  const setTabataConfig = controller ? controller.setTabataConfig : focus.setTabataConfig;
  const toggleTabata = controller ? controller.toggleTabata : focus.toggleTabata;
  const skipTabataPhase = controller ? controller.skipTabataPhase : focus.skipTabataPhase;
  const resetTabata = controller ? controller.resetTabata : focus.resetTabata;
  const saveTabataPreset = controller?.saveTabataPreset ?? focus.saveTabataPreset;
  const deleteTabataPreset = controller?.deleteTabataPreset ?? focus.deleteTabataPreset;
  const applyTabataPreset = controller?.applyTabataPreset ?? focus.applyTabataPreset;

  const showAutoRest = controller?.showAutoRest ?? true;
  const showTabataPresets = controller?.showTabataPresets ?? true;
  const showMuted = timer.muted || Boolean(controller?.externallyMuted);
  const baseTone = controller?.baseTone ?? 'COND';
  const widgetAttrs: Record<string, string> =
    (controller?.widgetScope ?? 'focus') === 'coach'
      ? { 'data-coach-widget': controller?.coachSlot ?? 'timer1' }
      : { 'data-focus-widget': 'timer' };

  const presets = state.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;
  const savedTabatas = state.settings.focusTabataPresets ?? [];

  const flex = timer.flexTabata ?? null;
  const isFlexMode = Boolean(!controller && flex && flex.phase !== 'IDLE' && flex.phase !== 'PAUSED_FOR_REPS');
  const flexStep = flex && isFlexMode ? flex.steps[flex.stepIndex] : undefined;

  const swDelaying = timer.delayEndAt != null && timer.delayTarget === 'STOPWATCH';
  const cdDelaying = timer.delayEndAt != null && timer.delayTarget === 'COUNTDOWN';
  const delayRemaining = getTimerDelayRemainingMs(timer, now);
  const startDelaySeconds = sanitizeTimerStartDelay(timer.startDelaySeconds);

  const isTabataRunningOrPaused =
    timer.mode === 'TABATA' && (isFlexMode ? flex!.phase !== 'DONE' : (timer.tabataPhase === 'PREP' || timer.tabataPhase === 'WORK' || timer.tabataPhase === 'REST'));
  const isSwActive = timer.swStartedAt !== null || timer.swAccumMs > 0 || swDelaying;
  const isCdActive = timer.cdEndAt !== null || timer.cdRemainingMs < timer.cdDurationMs || cdDelaying;
  const isTimerActive = (timer.mode === 'STOPWATCH' && isSwActive) || (timer.mode === 'COUNTDOWN' && isCdActive) || isTabataRunningOrPaused;

  const activeTabPhase = isFlexMode ? flex!.phase : timer.tabataPhase;
  const isModeDelaying = (timer.mode === 'STOPWATCH' && swDelaying) || (timer.mode === 'COUNTDOWN' && cdDelaying);
  const cardTone = isModeDelaying ? 'PB' : timer.mode !== 'TABATA' ? baseTone : activeTabPhase === 'PREP' ? 'PB' : activeTabPhase === 'WORK' ? 'OK' : activeTabPhase === 'REST' ? 'SR' : baseTone;

  const swElapsed = getStopwatchElapsedMs(timer, now);
  const swRunning = timer.swStartedAt !== null;
  const cdRemaining = getCountdownRemainingMs(timer, now);
  const cdRunning = timer.cdEndAt !== null;
  const tabRemaining = isFlexMode ? getFlexTabataRemainingMs(flex, now) : getTabataRemainingMs(timer, now);
  const tabRunning = isFlexMode ? flex!.endAt !== null : timer.tabataEndAt !== null;
  const isTimerRunning = (timer.mode === 'STOPWATCH' && (swRunning || swDelaying)) || (timer.mode === 'COUNTDOWN' && (cdRunning || cdDelaying)) || (timer.mode === 'TABATA' && tabRunning);
  const isFull = size === 'FULL' && !coexistCompact;

  const handleStopwatchCardClick = (e: MouseEvent<HTMLElement>) => {
    if (timer.mode !== 'STOPWATCH') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, [role="switch"]')) return;
    toggleStopwatch();
  };

  const tabataPhaseLabel =
    activeTabPhase === 'PREP' ? t.focus.tabataPrep : activeTabPhase === 'WORK' ? t.focus.tabataWork : activeTabPhase === 'REST' ? t.focus.tabataRest : activeTabPhase === 'DONE' ? t.focus.tabataDone : t.focus.tabataReady;

  if (size === 'STRIP') {
    const readout = isModeDelaying
      ? formatCountdownMs(delayRemaining)
      : timer.mode === 'STOPWATCH'
        ? formatStopwatchMs(swElapsed)
        : timer.mode === 'COUNTDOWN'
          ? formatCountdownMs(cdRemaining)
          : formatCountdownMs(tabRemaining);
    const running = timer.mode === 'STOPWATCH' ? swRunning : timer.mode === 'COUNTDOWN' ? cdRunning : tabRunning;
    const onToggle = timer.mode === 'STOPWATCH' ? toggleStopwatch : timer.mode === 'COUNTDOWN' ? toggleCountdown : isFlexMode ? focus.toggleFlexibleTabata : toggleTabata;

    return (
      <FocusWidgetStrip
        tone={cardTone}
        widgetAttrs={widgetAttrs}
        icon={<TimerIcon size={16} />}
        onExpandHalf={() => onSizeChange('HALF')}
        onExpandFull={coexistCompact ? undefined : () => onSizeChange('FULL')}
        onClose={onClose}
        actions={(
          <>
            <button type="button" className="kh-btn pressable !min-h-8 !px-2.5 !text-xs" data-on-tile="true" onClick={onToggle} aria-label={isModeDelaying ? t.common.cancel : running ? t.focus.pause : t.focus.start} title={isModeDelaying ? t.common.cancel : running ? t.focus.pause : t.focus.start}>
              {isModeDelaying ? <X size={13} /> : running ? <Pause size={13} /> : <Play size={13} />}
            </button>
            {isTabataRunningOrPaused && isFlexMode && flex?.phase === 'WORK' && (
              <button type="button" className="kh-btn pressable !min-h-8 !px-2 !text-xs" data-variant="tone" data-tone="FAIL" onClick={focus.stopEarlyFlexibleTabata} aria-label={t.focus.stopEarlyFail} title={t.focus.stopEarlyFail}>
                <X size={13} strokeWidth={3} />
              </button>
            )}
            {isTabataRunningOrPaused && (
              <button type="button" className="kh-btn pressable !min-h-8 !px-2 !text-xs" onClick={isFlexMode ? focus.skipFlexibleTabataPhase : skipTabataPhase} aria-label={t.focus.skip} title={t.focus.skip}>
                <SkipForward size={13} />
              </button>
            )}
          </>
        )}
      >
        <button
          type="button"
          className="kh-chip !min-h-7 !px-2.5 !py-0.5 !text-xs flex-none pressable"
          onClick={() => {
            const order: FocusTimerMode[] = ['STOPWATCH', 'COUNTDOWN', 'TABATA'];
            setTimerMode(order[(order.indexOf(timer.mode) + 1) % order.length]);
          }}
          aria-label={t.focus.switchTimerMode}
          title={t.focus.switchTimerMode}
        >
          {timer.mode === 'STOPWATCH' ? t.focus.stopwatch : timer.mode === 'COUNTDOWN' ? t.focus.countdown : isFlexMode ? `${flexStep?.exerciseName || t.focus.flexTabataLabel} · ${flex!.stepIndex + 1}/${flex!.steps.length}` : `${t.focus.tabata} · ${timer.tabataRound}/${timer.tabataConfig.rounds}`}
        </button>

        {isModeDelaying && (
          <span className="kh-tag flex-none" data-tone="PB">{t.focus.startingIn}</span>
        )}

        {showAutoRest && !isModeDelaying && timer.mode === 'COUNTDOWN' && timer.autoRest && (
          <span className="kh-tag flex-none" data-tone="OK">{t.focus.autoShort}</span>
        )}

        {timer.mode === 'STOPWATCH' ? (
          <button type="button" onClick={toggleStopwatch} aria-label={`${readout} · ${swRunning ? t.focus.pause : t.focus.start}`} className="pressable min-w-0 flex-1 rounded-[var(--inner-radius)] py-0.5 text-center font-extrabold text-xl tabular-nums tracking-tight" data-tone-ink>
            {readout}
          </button>
        ) : (
          <div className="min-w-0 flex-1 text-center font-extrabold text-xl tabular-nums tracking-tight" data-tone-ink>{readout}</div>
        )}
      </FocusWidgetStrip>
    );
  }

  const activeModeLabel = timer.mode === 'STOPWATCH' ? t.focus.stopwatch : timer.mode === 'COUNTDOWN' ? t.focus.countdown : t.focus.tabata;
  const totalCdSec = Math.max(0, Math.ceil(cdRemaining / 1000));
  const cdMins = Math.floor(totalCdSec / 60);
  const cdSecs = totalCdSec % 60;

  const muteBtn = (
    <button type="button" className="kh-tile-btn pressable !size-7" onClick={toggleMute} aria-label={showMuted ? t.focus.unmute : t.focus.mute} title={showMuted ? t.focus.unmute : t.focus.mute} data-toggle-hold-label={showMuted ? t.focus.unmute : t.focus.mute} aria-pressed={showMuted}>
      {showMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
    </button>
  );

  const setupHeaderBtn = coexistCompact && timer.mode === 'TABATA' && !isTabataRunningOrPaused ? (
    <button type="button" className="kh-tile-btn pressable !size-7" onClick={() => setTabataSetupOpen(true)} aria-label={t.focus.tabataSetup} title={t.focus.tabataSetup}>
      <SlidersHorizontal size={14} />
    </button>
  ) : null;

  return (
    <section data-tone={cardTone} {...widgetAttrs} style={{ containerType: 'size' }} className="kh-tile flex min-h-0 h-full flex-col overflow-hidden">
      <FocusWidgetHeader
        title={controller?.title ?? (isFull ? t.focus.timerTitle : activeModeLabel)}
        icon={<TimerIcon size={15} />}
        size={size}
        onSizeChange={onSizeChange}
        onClose={onClose}
        extraActions={isTimerActive ? undefined : setupHeaderBtn ? <div className="flex items-center gap-0.5">{setupHeaderBtn}{muteBtn}</div> : muteBtn}
        compact={coexistCompact}
      />

      <SwipeTabs<FocusTimerMode>
        options={[{ value: 'STOPWATCH', label: t.focus.stopwatch }, { value: 'COUNTDOWN', label: t.focus.countdown }, { value: 'TABATA', label: t.focus.tabata }]}
        value={timer.mode}
        onChange={(next) => {
          setTabataSetupOpen(false);
          setCdPresetsExpanded(false);
          setTabataPresetsExpanded(false);
          setTimerMode(next);
        }}
        label={t.focus.timerMode}
        onTile
        fillHeight
        compactPill
        disabled={isTimerRunning}
        pillHiddenVisual={isTimerRunning}
        className={cn('min-h-0 flex-1', coexistCompact ? 'gap-2 px-2.5 pb-2.5' : isFull ? 'gap-4 px-4 pb-6' : 'gap-2.5 px-3 pb-4')}
        renderPane={(mode) => {
          if (mode === 'STOPWATCH') {
            return (
              <StopwatchPane
                coexistCompact={coexistCompact}
                isFull={isFull}
                isSwActive={isSwActive}
                startDelaySeconds={startDelaySeconds}
                swDelaying={swDelaying}
                delayRemaining={delayRemaining}
                swElapsed={swElapsed}
                swRunning={swRunning}
                onChangeStartDelay={setStartDelay}
                onCardClick={handleStopwatchCardClick}
                onToggle={toggleStopwatch}
                onReset={resetStopwatch}
              />
            );
          }
          if (mode === 'COUNTDOWN') {
            return (
              <CountdownPane
                timer={timer}
                coexistCompact={coexistCompact}
                isFull={isFull}
                isCdActive={isCdActive}
                addingPreset={addingPreset}
                showAutoRest={showAutoRest}
                presets={presets}
                cdPresetsExpanded={cdPresetsExpanded}
                cdDelaying={cdDelaying}
                delayRemaining={delayRemaining}
                cdRemaining={cdRemaining}
                cdRunning={cdRunning}
                onChangeStartDelay={setStartDelay}
                onClearFlexibleTabata={focus.clearFlexibleTabata}
                onToggleAutoRest={focus.toggleAutoRest}
                onExpandPresets={() => setCdPresetsExpanded(true)}
                onCollapsePresets={() => setCdPresetsExpanded(false)}
                onSelectPreset={selectCountdownPreset}
                onRemovePreset={removeCountdownPreset}
                onAddCustomPreset={() => setAddingPreset(true)}
                onEditStep={setCdEditStep}
                onToggle={() => {
                  if (!cdRunning) setCdPresetsExpanded(false);
                  toggleCountdown();
                }}
                onReset={() => {
                  setCdPresetsExpanded(false);
                  resetCountdown();
                }}
              />
            );
          }
          return (
            <TabataPane
              timer={timer}
              coexistCompact={coexistCompact}
              isFull={isFull}
              isTabataRunningOrPaused={isTabataRunningOrPaused}
              isFlexMode={isFlexMode}
              tabRemaining={tabRemaining}
              tabRunning={tabRunning}
              tabataPhaseLabel={tabataPhaseLabel}
              showTabataPresets={showTabataPresets}
              savedTabatas={savedTabatas}
              tabataPresetsExpanded={tabataPresetsExpanded}
              onOpenSetup={() => setTabataSetupOpen(true)}
              onExpandPresets={() => setTabataPresetsExpanded(true)}
              onCollapsePresets={() => setTabataPresetsExpanded(false)}
              onApplyPreset={applyTabataPreset}
              onDeletePreset={deleteTabataPreset}
              onDirectStep={setTabataDirectStep}
              onOpenRoundsModal={() => setTabataRoundsModalOpen(true)}
              onToggle={() => {
                if (!tabRunning) setTabataPresetsExpanded(false);
                if (isFlexMode) focus.toggleFlexibleTabata();
                else toggleTabata();
              }}
              onStopEarly={focus.stopEarlyFlexibleTabata}
              onSkip={isFlexMode ? focus.skipFlexibleTabataPhase : skipTabataPhase}
              onReset={() => {
                setTabataPresetsExpanded(false);
                if (isFlexMode) focus.clearFlexibleTabata();
                else resetTabata();
              }}
            />
          );
        }}
      />

      {tabataSetupOpen && (
        <TabataSetupModal cardTone={cardTone} tabataConfig={timer.tabataConfig} showTabataPresets={showTabataPresets} onSaveConfig={setTabataConfig} onSavePreset={saveTabataPreset} onClose={() => setTabataSetupOpen(false)} />
      )}

      <FocusTimerModals
        cardTone={cardTone}
        addingPreset={addingPreset}
        onCloseAddingPreset={() => setAddingPreset(false)}
        onAddCountdownPreset={(total) => {
          addCountdownPreset(total);
          selectCountdownPreset(total);
        }}
        cdEditStep={cdEditStep}
        cdMins={cdMins}
        cdSecs={cdSecs}
        onCloseCdEdit={() => setCdEditStep(null)}
        onSaveCdEdit={(total) => selectCountdownPreset(total)}
        tabataDirectStep={tabataDirectStep}
        tabataConfig={timer.tabataConfig}
        onCloseTabataDirect={() => setTabataDirectStep(null)}
        onSaveTabataDirect={(workSeconds, restSeconds) => setTabataConfig({ ...timer.tabataConfig, workSeconds, restSeconds })}
        tabataRoundsModalOpen={tabataRoundsModalOpen}
        onCloseTabataRounds={() => setTabataRoundsModalOpen(false)}
        onSaveTabataRounds={(rounds) => setTabataConfig({ ...timer.tabataConfig, rounds })}
      />
    </section>
  );
}
