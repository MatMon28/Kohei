import {
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Timer as TimerIcon,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus, useFocusClock } from '../../context/FocusContext';
import { DEFAULT_FOCUS_TIMER_PRESETS } from '../../context/appStorage';
import type { FocusToolSize } from '../../storage/focusSession';
import { cn } from '../../utils/cn';
import {
  formatCountdownMs,
  formatPresetSeconds,
  formatStopwatchMs,
  getCountdownRemainingMs,
  getFlexTabataRemainingMs,
  getStopwatchElapsedMs,
  getTabataRemainingMs,
  type FocusTabataConfig,
  type FocusTimerMode,
  type FocusTimerState,
} from '../../utils/focusTimers';
import { fmt } from '../../utils/search';
import { Segmented, SwitchVisual } from '../common/Controls';
import { FocusTimerModals, TABATA_STEPS, TabataSetupPanel } from './FocusTimerSubparts';
import { FocusWidgetHeader } from './FocusWidgetHeader';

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
}

export function FocusTimerWidget({
  size,
  coexistCompact = false,
  controller,
}: {
  size: FocusToolSize;
  coexistCompact?: boolean;
  controller?: TimerWidgetController;
}) {
  const { state, t } = useApp();
  const focus = useFocus();
  const focusNow = useFocusClock();

  const [localTabataSetupOpen, setLocalTabataSetupOpen] = useState(false);

  const timer = controller ? controller.timer : focus.session.timer;
  const now = controller ? controller.now : focusNow;
  const onSizeChange = controller ? controller.onSizeChange : (next: FocusToolSize) => focus.setToolSize('timer', next);
  const onClose = controller ? controller.onClose : () => focus.closeTool('timer');
  const setTimerMode = controller ? controller.setTimerMode : focus.setTimerMode;
  const toggleMute = controller ? controller.toggleMute : focus.toggleMute;
  const toggleAutoRest = focus.toggleAutoRest;
  const toggleStopwatch = controller ? controller.toggleStopwatch : focus.toggleStopwatch;
  const resetStopwatch = controller ? controller.resetStopwatch : focus.resetStopwatch;
  const selectCountdownPreset = controller ? controller.selectCountdownPreset : focus.selectCountdownPreset;
  const toggleCountdown = controller ? controller.toggleCountdown : focus.toggleCountdown;
  const resetCountdown = controller ? controller.resetCountdown : focus.resetCountdown;
  const addCountdownPreset = controller ? controller.addCountdownPreset : focus.addCountdownPreset;
  const removeCountdownPreset = controller ? controller.removeCountdownPreset : focus.removeCountdownPreset;
  const setTabataConfig = controller ? controller.setTabataConfig : focus.setTabataConfig;
  const tabataSetupOpen = controller ? localTabataSetupOpen : focus.tabataSetupOpen;
  const setTabataSetupOpen = controller ? setLocalTabataSetupOpen : focus.setTabataSetupOpen;
  const toggleTabata = controller ? controller.toggleTabata : focus.toggleTabata;
  const skipTabataPhase = controller ? controller.skipTabataPhase : focus.skipTabataPhase;
  const resetTabata = controller ? controller.resetTabata : focus.resetTabata;
  const saveTabataPreset = focus.saveTabataPreset;
  const deleteTabataPreset = focus.deleteTabataPreset;
  const applyTabataPreset = focus.applyTabataPreset;
  const toggleFlexibleTabata = focus.toggleFlexibleTabata;
  const skipFlexibleTabataPhase = focus.skipFlexibleTabataPhase;
  const stopEarlyFlexibleTabata = focus.stopEarlyFlexibleTabata;
  const clearFlexibleTabata = focus.clearFlexibleTabata;

  const showAutoRest = controller?.showAutoRest ?? true;
  const showTabataPresets = controller?.showTabataPresets ?? true;
  const showMuted = timer.muted || Boolean(controller?.externallyMuted);
  const baseTone = controller?.baseTone ?? 'COND';
  const widgetScope = controller?.widgetScope ?? 'focus';
  const widgetAttrs =
    widgetScope === 'coach'
      ? { 'data-coach-widget': controller?.coachSlot ?? 'timer1' }
      : { 'data-focus-widget': 'timer' };

  const presets = state.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;
  const savedTabatas = state.settings.focusTabataPresets ?? [];

  // Custom countdown preset & direct-edit modal state
  const [addingPreset, setAddingPreset] = useState(false);
  const [cdEditStep, setCdEditStep] = useState<'min' | 'sec' | null>(null);
  const [tabataDirectStep, setTabataDirectStep] = useState<'workSeconds' | 'restSeconds' | null>(null);
  const [tabataRoundsModalOpen, setTabataRoundsModalOpen] = useState(false);

  // Tabata guided keypad setup state
  const [tabataDraft, setTabataDraft] = useState<FocusTabataConfig>(timer.tabataConfig);
  const [tabataStepIdx, setTabataStepIdx] = useState(0);
  const [keypadText, setKeypadText] = useState<string>(String(timer.tabataConfig.workSeconds));
  const [keypadDirty, setKeypadDirty] = useState(false);
  const [presetName, setPresetName] = useState('');

  // Horizontal swipe-to-switch-mode state (disabled while running; prevents Stopwatch click toggle on swipe)
  const swipeTrackRef = useRef<HTMLDivElement>(null);
  const swipeStartRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  const flex = timer.flexTabata ?? null;
  const isFlexMode = Boolean(!controller && flex && flex.phase !== 'IDLE' && flex.phase !== 'PAUSED_FOR_REPS');
  const flexStep = flex && isFlexMode ? flex.steps[flex.stepIndex] : undefined;

  const isTabataRunningOrPaused =
    timer.mode === 'TABATA' && (
      isFlexMode
        ? flex!.phase !== 'DONE'
        : (timer.tabataPhase === 'PREP' || timer.tabataPhase === 'WORK' || timer.tabataPhase === 'REST')
    );
  const isSwActive = timer.swStartedAt !== null || timer.swAccumMs > 0;
  const isCdActive = timer.cdEndAt !== null || timer.cdRemainingMs < timer.cdDurationMs;
  const isTimerActive =
    (timer.mode === 'STOPWATCH' && isSwActive) ||
    (timer.mode === 'COUNTDOWN' && isCdActive) ||
    isTabataRunningOrPaused;

  // Dynamic semantic tone based on Tabata phase (all 9 styles stay WCAG AA compliant)
  const activeTabPhase = isFlexMode ? flex!.phase : timer.tabataPhase;
  const cardTone =
    timer.mode !== 'TABATA'
      ? baseTone
      : activeTabPhase === 'PREP'
        ? 'PB'
        : activeTabPhase === 'WORK'
          ? 'OK'
          : activeTabPhase === 'REST'
            ? 'SR'
            : baseTone;

  const swElapsed = getStopwatchElapsedMs(timer, now);
  const swRunning = timer.swStartedAt !== null;

  const cdRemaining = getCountdownRemainingMs(timer, now);
  const cdRunning = timer.cdEndAt !== null;

  const tabRemaining = isFlexMode ? getFlexTabataRemainingMs(flex, now) : getTabataRemainingMs(timer, now);
  const tabRunning = isFlexMode ? flex!.endAt !== null : timer.tabataEndAt !== null;
  const isTimerRunning =
    (timer.mode === 'STOPWATCH' && swRunning) ||
    (timer.mode === 'COUNTDOWN' && cdRunning) ||
    (timer.mode === 'TABATA' && tabRunning);

  const isStrip = size === 'STRIP';
  const isFull = size === 'FULL' && !coexistCompact;

  const openTabataSetup = () => {
    setTabataDraft({ ...timer.tabataConfig });
    setTabataStepIdx(0);
    setKeypadText(String(timer.tabataConfig.workSeconds));
    setKeypadDirty(false);
    setPresetName('');
    setTabataSetupOpen(true);
    if (!coexistCompact && size !== 'FULL') {
      onSizeChange('FULL');
    }
  };

  const commitKeypadToField = (stepIdx: number, draft: FocusTabataConfig, raw: string): FocusTabataConfig => {
    const field = TABATA_STEPS[stepIdx];
    const parsed = parseInt(raw, 10);
    let nextVal = Number.isFinite(parsed) ? parsed : draft[field];
    if (field === 'workSeconds' || field === 'rounds') nextVal = Math.max(1, nextVal || 1);
    else nextVal = Math.max(0, nextVal || 0);
    return { ...draft, [field]: nextVal };
  };

  const selectTabataStep = (nextIdx: number) => {
    const committed = commitKeypadToField(tabataStepIdx, tabataDraft, keypadText);
    setTabataDraft(committed);
    setTabataStepIdx(nextIdx);
    setKeypadText(String(committed[TABATA_STEPS[nextIdx]]));
    setKeypadDirty(false);
  };

  const handleKeypadSubmit = () => {
    const committed = commitKeypadToField(tabataStepIdx, tabataDraft, keypadText);
    setTabataDraft(committed);
    if (tabataStepIdx < TABATA_STEPS.length - 1) {
      const nextIdx = tabataStepIdx + 1;
      setTabataStepIdx(nextIdx);
      setKeypadText(String(committed[TABATA_STEPS[nextIdx]]));
      setKeypadDirty(false);
    } else {
      setTabataConfig(committed);
      setTabataSetupOpen(false);
    }
  };

  const handleSaveTabataPreset = () => {
    const committed = commitKeypadToField(tabataStepIdx, tabataDraft, keypadText);
    setTabataDraft(committed);
    const trimmed = presetName.trim();
    if (!trimmed) return;
    saveTabataPreset(trimmed, committed);
    setPresetName('');
  };

  const handleBodyPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    swipedRef.current = false;
    if (isTimerRunning || tabataSetupOpen) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, [role="switch"]')) return;
    swipeStartRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const handleBodyPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      swipedRef.current = true;
      const order: FocusTimerMode[] = ['STOPWATCH', 'COUNTDOWN', 'TABATA'];
      const curIdx = order.indexOf(timer.mode);
      const atEdge = (curIdx === 0 && dx > 0) || (curIdx === order.length - 1 && dx < 0);
      const offset = atEdge ? dx * 0.22 : Math.max(-120, Math.min(120, dx * 0.85));
      const track = swipeTrackRef.current;
      if (track) {
        track.style.transition = 'none';
        track.style.transform = `translate3d(${offset}px, 0, 0)`;
      }
    }
  };

  const resetSwipeTrack = (fromX = 0) => {
    const track = swipeTrackRef.current;
    if (!track) return;
    if (fromX !== 0) {
      track.style.transition = 'none';
      track.style.transform = `translate3d(${fromX}px, 0, 0)`;
      window.requestAnimationFrame(() => {
        if (!swipeTrackRef.current) return;
        swipeTrackRef.current.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
        swipeTrackRef.current.style.transform = 'translate3d(0, 0, 0)';
      });
    } else {
      track.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
      track.style.transform = 'translate3d(0, 0, 0)';
    }
  };

  const handleBodyPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.pointerId !== e.pointerId || isTimerRunning || tabataSetupOpen) {
      resetSwipeTrack(0);
      return;
    }
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const order: FocusTimerMode[] = ['STOPWATCH', 'COUNTDOWN', 'TABATA'];
    const curIdx = order.indexOf(timer.mode);
    const nextIdx = dx < 0 ? Math.min(order.length - 1, curIdx + 1) : Math.max(0, curIdx - 1);
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.25 && nextIdx !== curIdx) {
      swipedRef.current = true;
      setTabataSetupOpen(false);
      setTimerMode(order[nextIdx]);
      resetSwipeTrack(dx < 0 ? 28 : -28);
    } else {
      resetSwipeTrack(0);
    }
  };

  // Stopwatch tap-anywhere handler (applies ONLY in Stopwatch body, never on another button or after a swipe)
  const handleStopwatchCardClick = (e: MouseEvent<HTMLElement>) => {
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    if (timer.mode !== 'STOPWATCH') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, [role="switch"]')) return;
    toggleStopwatch();
  };

  const tabataPhaseLabel =
    activeTabPhase === 'PREP'
      ? t.focus.tabataPrep
      : activeTabPhase === 'WORK'
        ? t.focus.tabataWork
        : activeTabPhase === 'REST'
          ? t.focus.tabataRest
          : activeTabPhase === 'DONE'
            ? t.focus.tabataDone
            : t.focus.tabataReady;

  const muteBtn = (
    <button
      type="button"
      className="kh-tile-btn pressable !size-7"
      onClick={toggleMute}
      aria-label={showMuted ? t.focus.unmute : t.focus.mute}
      title={showMuted ? t.focus.unmute : t.focus.mute}
      aria-pressed={showMuted}
    >
      {showMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
    </button>
  );

  // ---- STRIP VIEW ----
  if (isStrip) {
    const readout =
      timer.mode === 'STOPWATCH'
        ? formatStopwatchMs(swElapsed)
        : timer.mode === 'COUNTDOWN'
          ? formatCountdownMs(cdRemaining)
          : formatCountdownMs(tabRemaining);
    const running = timer.mode === 'STOPWATCH' ? swRunning : timer.mode === 'COUNTDOWN' ? cdRunning : tabRunning;
    const onToggle = timer.mode === 'STOPWATCH'
      ? toggleStopwatch
      : timer.mode === 'COUNTDOWN'
        ? toggleCountdown
        : isFlexMode
          ? toggleFlexibleTabata
          : toggleTabata;

    return (
      <section
        data-tone={cardTone}
        {...widgetAttrs}
        className="kh-tile flex items-center gap-2 px-2.5 py-1.5"
      >
        <span className="grid size-7 flex-none place-items-center" data-tone-ink>
          <TimerIcon size={16} />
        </span>

        <button
          type="button"
          className="kh-chip !min-h-7 !px-2.5 !py-0.5 !text-xs flex-none pressable"
          onClick={() => {
            const order: FocusTimerMode[] = ['STOPWATCH', 'COUNTDOWN', 'TABATA'];
            setTimerMode(order[(order.indexOf(timer.mode) + 1) % order.length]);
          }}
          title={t.focus.switchTimerMode}
        >
          {timer.mode === 'STOPWATCH'
            ? t.focus.stopwatch
            : timer.mode === 'COUNTDOWN'
              ? t.focus.countdown
              : isFlexMode
                ? `${flexStep?.exerciseName || t.focus.flexTabataLabel} · ${flex!.stepIndex + 1}/${flex!.steps.length}`
                : `${t.focus.tabata} · ${timer.tabataRound}/${timer.tabataConfig.rounds}`}
        </button>

        {showAutoRest && timer.mode === 'COUNTDOWN' && timer.autoRest && (
          <span className="kh-tag flex-none" data-tone="OK">
            {t.focus.autoShort}
          </span>
        )}

        {timer.mode === 'STOPWATCH' ? (
          <button
            type="button"
            onClick={toggleStopwatch}
            aria-label={`${readout} · ${swRunning ? t.focus.pause : t.focus.start}`}
            className="pressable min-w-0 flex-1 rounded-[var(--inner-radius)] py-0.5 text-center font-extrabold text-xl tabular-nums tracking-tight"
            data-tone-ink
          >
            {readout}
          </button>
        ) : (
          <div className="min-w-0 flex-1 text-center font-extrabold text-xl tabular-nums tracking-tight" data-tone-ink>
            {readout}
          </div>
        )}

        <div className="flex flex-none items-center gap-1">
          <button
            type="button"
            className="kh-btn pressable !min-h-8 !px-2.5 !text-xs"
            data-on-tile="true"
            onClick={onToggle}
            aria-label={running ? t.focus.pause : t.focus.start}
          >
            {running ? <Pause size={13} /> : <Play size={13} />}
          </button>
          {isTabataRunningOrPaused && isFlexMode && flex?.phase === 'WORK' && (
            <button
              type="button"
              className="kh-btn pressable !min-h-8 !px-2 !text-xs"
              data-variant="tone"
              data-tone="FAIL"
              onClick={stopEarlyFlexibleTabata}
              aria-label={t.focus.stopEarlyFail}
              title={t.focus.stopEarlyFail}
            >
              <X size={13} strokeWidth={3} />
            </button>
          )}
          {isTabataRunningOrPaused && (
            <button
              type="button"
              className="kh-btn pressable !min-h-8 !px-2 !text-xs"
              onClick={isFlexMode ? skipFlexibleTabataPhase : skipTabataPhase}
              aria-label={t.focus.skip}
              title={t.focus.skip}
            >
              <SkipForward size={13} />
            </button>
          )}
          <button
            type="button"
            className="kh-tile-btn pressable !size-7"
            onClick={() => onSizeChange('HALF')}
            aria-label={t.focus.layoutHalf}
            title={t.focus.layoutHalf}
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            className="kh-tile-btn pressable !size-7"
            onClick={onClose}
            aria-label={t.common.close}
            title={t.common.close}
          >
            <X size={14} />
          </button>
        </div>
      </section>
    );
  }

  const activeModeLabel =
    timer.mode === 'STOPWATCH'
      ? t.focus.stopwatch
      : timer.mode === 'COUNTDOWN'
        ? t.focus.countdown
        : t.focus.tabata;

  const modeSwitcher = !tabataSetupOpen ? (
    <div
      className={cn(isTimerRunning && 'invisible pointer-events-none')}
      aria-hidden={isTimerRunning || undefined}
    >
      <Segmented
        value={timer.mode}
        onChange={(next) => {
          setTabataSetupOpen(false);
          setTimerMode(next);
        }}
        onTile
        className={(!isFull || coexistCompact) ? '!py-0.5' : undefined}
        label={t.focus.timerMode}
        options={[
          { value: 'STOPWATCH', label: t.focus.stopwatch },
          { value: 'COUNTDOWN', label: t.focus.countdown },
          { value: 'TABATA', label: t.focus.tabata },
        ]}
      />
    </div>
  ) : null;

  const isCdReset = !cdRunning && timer.cdRemainingMs === timer.cdDurationMs;
  const totalCdSec = Math.max(0, Math.ceil(cdRemaining / 1000));
  const cdMins = Math.floor(totalCdSec / 60);
  const cdSecs = totalCdSec % 60;
  const cdMmText = String(cdMins).padStart(2, '0');
  const cdSsText = String(cdSecs).padStart(2, '0');
  const isTabataStopped = !isFlexMode && (timer.tabataPhase === 'IDLE' || timer.tabataPhase === 'DONE');

  // ---- HALF / FULL / COEXIST COMPACT VIEW ----
  return (
    <section
      data-tone={cardTone}
      {...widgetAttrs}
      style={widgetScope === 'coach' ? undefined : { containerType: 'size' }}
      className={cn(
        'kh-tile flex min-h-0 flex-col overflow-hidden',
        widgetScope === 'coach'
          ? isFull
            ? 'min-h-[55dvh]'
            : 'min-h-[18rem] h-auto'
          : 'h-full',
      )}
    >
      <FocusWidgetHeader
        title={controller?.title ?? (isFull ? t.focus.timerTitle : activeModeLabel)}
        icon={<TimerIcon size={15} />}
        size={size}
        onSizeChange={onSizeChange}
        onClose={onClose}
        extraActions={isTimerActive ? undefined : muteBtn}
        compact={coexistCompact}
      />

      <div
        onPointerDown={handleBodyPointerDown}
        onPointerMove={handleBodyPointerMove}
        onPointerUp={handleBodyPointerUp}
        onPointerCancel={() => {
          swipeStartRef.current = null;
          resetSwipeTrack(0);
        }}
        style={{ touchAction: 'pan-y' }}
        className={cn(
          'flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain',
          coexistCompact ? 'px-2.5 pb-2.5' : isFull ? 'px-4 pb-5' : 'px-3 pb-3',
        )}
      >
        <div
          ref={swipeTrackRef}
          className={cn(
            'flex min-h-0 flex-1 flex-col will-change-transform',
            coexistCompact ? 'gap-2' : isFull ? 'justify-between gap-4' : 'gap-2.5',
          )}
        >
        {/* Mode Switcher (Full view only, hidden while running) */}
        {modeSwitcher}

        {/* MODE 1: STOPWATCH */}
        {timer.mode === 'STOPWATCH' && (
          <div
            onClick={handleStopwatchCardClick}
            className="kh-timer-stage-wrap flex-1 min-h-0 cursor-pointer"
          >
            <div className="kh-timer-stage">
              <div className="kh-timer-readout-wrap">
                <div
                  data-tone-ink
                  className={cn(
                    'font-extrabold tabular-nums tracking-tight select-none leading-none',
                    coexistCompact ? 'text-[clamp(1.75rem,24cqh,3rem)]' : 'text-[clamp(2rem,19cqh,6.5rem)]',
                  )}
                >
                  {formatStopwatchMs(swElapsed)}
                </div>
              </div>

              <div className={cn('kh-timer-actions flex items-center gap-2', isFull && 'gap-3')}>
                <button
                  type="button"
                  data-on-tile="true"
                  onClick={toggleStopwatch}
                  aria-label={swRunning ? t.focus.pause : t.focus.start}
                  title={swRunning ? t.focus.pause : t.focus.start}
                  className={cn(
                    'kh-btn pressable flex-1 font-extrabold',
                    coexistCompact ? '!min-h-9' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)]',
                  )}
                >
                  {swRunning ? <Pause size={isFull ? 24 : coexistCompact ? 16 : 20} /> : <Play size={isFull ? 24 : coexistCompact ? 16 : 20} />}
                </button>
                <button
                  type="button"
                  onClick={resetStopwatch}
                  className={cn(
                    'kh-btn pressable',
                    coexistCompact ? '!min-h-9 !px-3' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-4',
                    isFull && '!px-5',
                  )}
                  aria-label={t.focus.reset}
                  title={t.focus.reset}
                >
                  <RotateCcw size={isFull ? 22 : coexistCompact ? 15 : 18} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODE 2: COUNTDOWN */}
        {timer.mode === 'COUNTDOWN' && (
          <div className={cn('flex flex-1 flex-col justify-between', coexistCompact ? 'gap-2' : isFull ? 'gap-4' : 'gap-2.5')}>
            {flex?.phase === 'PAUSED_FOR_REPS' && (
              <div className="kh-inner flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-extrabold">
                <span className="truncate">{t.focus.flexTabataWaitingReps}</span>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-6 flex-none"
                  onClick={clearFlexibleTabata}
                  aria-label={t.common.cancel}
                  title={t.common.cancel}
                >
                  <X size={12} />
                </button>
              </div>
            )}
            {/* Auto-Rest + Preset Chips (hidden while running or paused) */}
            {!isCdActive && (
              <div className="space-y-2">
                {showAutoRest && !coexistCompact && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={timer.autoRest}
                    onClick={toggleAutoRest}
                    className="kh-inner pressable flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left"
                  >
                    <span className="text-xs font-extrabold">{t.focus.autoRestTitle}</span>
                    <SwitchVisual on={timer.autoRest} />
                  </button>
                )}

                {!addingPreset && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {presets.map((sec) => {
                      const active = timer.cdDurationMs === sec * 1000;
                      return (
                        <div
                          key={sec}
                          className={cn(
                            'kh-chip !min-h-7 !px-0 !py-0 overflow-hidden',
                            active && 'ring-2 ring-tone-border',
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => selectCountdownPreset(sec)}
                            className="pressable px-2.5 py-1 text-xs font-extrabold tabular-nums"
                          >
                            {formatPresetSeconds(sec)}
                          </button>
                          {!coexistCompact && (
                            <button
                              type="button"
                              onClick={() => removeCountdownPreset(sec)}
                              aria-label={`${t.common.remove} ${formatPresetSeconds(sec)}`}
                              className="pr-2 pl-0.5 py-1 text-muted hover:text-ink"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {!coexistCompact && (
                      <button
                        type="button"
                        className="kh-chip pressable !min-h-7 !px-2"
                        onClick={() => setAddingPreset(true)}
                        aria-label={t.focus.customPreset}
                        title={t.focus.customPreset}
                        aria-expanded={addingPreset}
                      >
                        <Plus size={13} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Readout & Primary Controls (responsive: buttons move beside readout only when vertical space is tight) */}
            <div className={cn('kh-timer-stage-wrap flex-1 min-h-0', coexistCompact && 'order-first')}>
              <div className="kh-timer-stage">
                <div className="kh-timer-readout-wrap">
                  {isCdReset ? (
                    <div
                      data-tone-ink
                      className={cn(
                        'inline-flex items-center justify-center gap-[0.08em] font-extrabold tabular-nums tracking-tight leading-none',
                        coexistCompact ? 'text-[clamp(1.75rem,24cqh,3rem)]' : 'text-[clamp(2rem,19cqh,6.5rem)]',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setCdEditStep('min')}
                        aria-label={`${t.common.min}: ${cdMmText}`}
                        className="pressable rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] px-[0.26em] py-[0.1em] leading-none"
                      >
                        {cdMmText}
                      </button>
                      <span aria-hidden="true">:</span>
                      <button
                        type="button"
                        onClick={() => setCdEditStep('sec')}
                        aria-label={`${t.prep.secShort}: ${cdSsText}`}
                        className="pressable rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] px-[0.26em] py-[0.1em] leading-none"
                      >
                        {cdSsText}
                      </button>
                    </div>
                  ) : (
                    <div
                      data-tone-ink
                      className={cn(
                        'font-extrabold tabular-nums tracking-tight leading-none',
                        coexistCompact ? 'text-[clamp(1.75rem,24cqh,3rem)]' : 'text-[clamp(2rem,19cqh,6.5rem)]',
                      )}
                    >
                      {formatCountdownMs(cdRemaining)}
                    </div>
                  )}
                </div>

                <div className={cn('kh-timer-actions flex items-center gap-2', isFull && 'gap-3')}>
                  <button
                    type="button"
                    data-on-tile="true"
                    onClick={toggleCountdown}
                    aria-label={cdRunning ? t.focus.pause : t.focus.start}
                    title={cdRunning ? t.focus.pause : t.focus.start}
                    className={cn(
                      'kh-btn pressable flex-1 font-extrabold',
                      coexistCompact ? '!min-h-9' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)]',
                    )}
                  >
                    {cdRunning ? <Pause size={isFull ? 24 : coexistCompact ? 16 : 20} /> : <Play size={isFull ? 24 : coexistCompact ? 16 : 20} />}
                  </button>
                  <button
                    type="button"
                    onClick={resetCountdown}
                    className={cn(
                      'kh-btn pressable',
                      coexistCompact ? '!min-h-9 !px-3' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-4',
                      isFull && '!px-5',
                    )}
                    aria-label={t.focus.reset}
                    title={t.focus.reset}
                  >
                    <RotateCcw size={isFull ? 22 : coexistCompact ? 15 : 18} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODE 3: TABATA */}
        {timer.mode === 'TABATA' && (
          <div className="flex flex-1 flex-col justify-between gap-2.5">
            {tabataSetupOpen && !isTabataRunningOrPaused ? (
              <TabataSetupPanel
                isFull={isFull}
                cardTone={cardTone}
                tabataDraft={tabataDraft}
                setTabataDraft={setTabataDraft}
                tabataStepIdx={tabataStepIdx}
                keypadText={keypadText}
                setKeypadText={setKeypadText}
                keypadDirty={keypadDirty}
                setKeypadDirty={setKeypadDirty}
                selectTabataStep={selectTabataStep}
                handleKeypadSubmit={handleKeypadSubmit}
                showTabataPresets={showTabataPresets}
                presetName={presetName}
                setPresetName={setPresetName}
                handleSaveTabataPreset={handleSaveTabataPreset}
                onClose={() => setTabataSetupOpen(false)}
              />
            ) : (
              <>
                {/* Stopped controls: High-visibility Setup button + Focus-only saved Tabata setups (hidden while running/active) */}
                {!isTabataRunningOrPaused && !coexistCompact && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        className="kh-btn pressable"
                        data-size="sm"
                        data-on-tile="true"
                        onClick={openTabataSetup}
                      >
                        <SlidersHorizontal size={14} /> {t.focus.setupBtn}
                      </button>
                      <span className="text-xs font-extrabold tabular-nums opacity-85">
                        {timer.tabataConfig.workSeconds}s / {timer.tabataConfig.restSeconds}s · {timer.tabataConfig.rounds}× ·{' '}
                        {t.focus.tabataPrepShort} {timer.tabataConfig.prepSeconds}s
                      </span>
                    </div>

                    {showTabataPresets && savedTabatas.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {savedTabatas.map((preset) => (
                          <div
                            key={preset.id}
                            className="kh-chip !min-h-7 !px-0 !py-0 overflow-hidden"
                          >
                            <button
                              type="button"
                              className="pressable px-2.5 py-1 text-xs font-bold"
                              onClick={() => applyTabataPreset(preset)}
                            >
                              {preset.name}
                            </button>
                            <button
                              type="button"
                              className="pr-2 pl-0.5 py-1 text-muted hover:text-ink"
                              onClick={() => deleteTabataPreset(preset.id)}
                              aria-label={`${t.common.delete} ${preset.name}`}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Readout + Controls (responsive: buttons move beside readout only when vertical space is tight) */}
                <div className="kh-timer-stage-wrap flex-1 min-h-0">
                  <div className="kh-timer-stage">
                    <div className="kh-timer-readout-wrap">
                      {isTabataStopped ? (
                        <div className="flex flex-col items-center justify-center gap-2" data-tone-ink>
                          <div className="flex items-center justify-center gap-2 sm:gap-3">
                            <button
                              type="button"
                              onClick={() => setTabataDirectStep('workSeconds')}
                              aria-label={`${t.focus.tabataWork}: ${timer.tabataConfig.workSeconds}s`}
                              className="pressable flex flex-col items-center rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] px-3.5 py-1.5 leading-none"
                            >
                              <span className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] opacity-75">
                                {t.focus.tabataWork}
                              </span>
                              <span
                                className={cn(
                                  'mt-0.5 font-extrabold tabular-nums tracking-tight',
                                  coexistCompact ? 'text-xl' : 'text-[clamp(1.5rem,11cqh,3.25rem)]',
                                )}
                              >
                                {timer.tabataConfig.workSeconds}s
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setTabataDirectStep('restSeconds')}
                              aria-label={`${t.focus.tabataRest}: ${timer.tabataConfig.restSeconds}s`}
                              className="pressable flex flex-col items-center rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] px-3.5 py-1.5 leading-none"
                            >
                              <span className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] opacity-75">
                                {t.focus.tabataRest}
                              </span>
                              <span
                                className={cn(
                                  'mt-0.5 font-extrabold tabular-nums tracking-tight',
                                  coexistCompact ? 'text-xl' : 'text-[clamp(1.5rem,11cqh,3.25rem)]',
                                )}
                              >
                                {timer.tabataConfig.restSeconds}s
                              </span>
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setTabataRoundsModalOpen(true)}
                            aria-label={`${t.prep.rounds}: ${timer.tabataConfig.rounds}×`}
                            className="pressable inline-flex items-center gap-1.5 rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] px-3 py-1 text-xs font-extrabold tabular-nums"
                          >
                            <span className="uppercase tracking-[0.05em] opacity-75">{t.prep.rounds}</span>
                            <span>{timer.tabataConfig.rounds}×</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          <div
                            data-tone-ink
                            className={cn(
                              'font-extrabold tabular-nums tracking-tight leading-none',
                              coexistCompact ? 'text-[clamp(1.75rem,24cqh,3rem)]' : 'text-[clamp(2rem,19cqh,6.5rem)]',
                            )}
                          >
                            {formatCountdownMs(tabRemaining)}
                          </div>
                          <div
                            className={cn(
                              'flex flex-wrap items-center gap-1.5 font-extrabold tabular-nums',
                              coexistCompact ? 'mt-1 text-xs' : 'mt-2 justify-center gap-2 text-sm',
                            )}
                            data-tone-ink
                          >
                            <span className="uppercase tracking-[0.06em]">{tabataPhaseLabel}</span>
                            <span className="opacity-60">·</span>
                            {isFlexMode ? (
                              <span className="truncate">
                                {flexStep?.exerciseName ? `${flexStep.exerciseName} · ` : ''}
                                {fmt(t.focus.flexTabataStep, { a: flex!.stepIndex + 1, b: flex!.steps.length })}
                              </span>
                            ) : (
                              <span>
                                {t.focus.roundLabel} {timer.tabataRound}/{timer.tabataConfig.rounds}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Primary Tabata controls (Reset/End visible whenever stopped or paused) */}
                    <div className={cn('kh-timer-actions flex flex-wrap items-center gap-2', isFull && 'gap-3')}>
                      <button
                        type="button"
                        data-on-tile="true"
                        onClick={isFlexMode ? toggleFlexibleTabata : toggleTabata}
                        aria-label={tabRunning ? t.focus.pause : t.focus.start}
                        title={tabRunning ? t.focus.pause : t.focus.start}
                        className={cn(
                          'kh-btn pressable flex-1 font-extrabold',
                          coexistCompact ? '!min-h-9 !px-3' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)]',
                        )}
                      >
                        {tabRunning ? <Pause size={isFull ? 24 : coexistCompact ? 16 : 20} /> : <Play size={isFull ? 24 : coexistCompact ? 16 : 20} />}
                      </button>
                      {isTabataRunningOrPaused && isFlexMode && flex?.phase === 'WORK' && (
                        <button
                          type="button"
                          data-variant="tone"
                          data-tone="FAIL"
                          onClick={stopEarlyFlexibleTabata}
                          className={cn(
                            'kh-btn pressable font-extrabold',
                            coexistCompact ? '!min-h-9 !px-2.5 text-xs' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-3',
                            isFull && '!px-4 text-base',
                          )}
                          aria-label={t.focus.stopEarlyFail}
                          title={t.focus.stopEarlyFail}
                        >
                          <X size={isFull ? 20 : 16} strokeWidth={3} />
                          <span>{t.focus.stopEarlyFail}</span>
                        </button>
                      )}
                      {isTabataRunningOrPaused && (
                        <button
                          type="button"
                          onClick={isFlexMode ? skipFlexibleTabataPhase : skipTabataPhase}
                          className={cn(
                            'kh-btn pressable',
                            coexistCompact ? '!min-h-9 !px-2.5' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-3.5',
                            isFull && '!px-4',
                          )}
                          aria-label={t.focus.skip}
                          title={t.focus.skip}
                        >
                          <SkipForward size={isFull ? 22 : coexistCompact ? 15 : 18} />
                        </button>
                      )}
                      {!tabRunning && (
                        <button
                          type="button"
                          onClick={isFlexMode ? clearFlexibleTabata : resetTabata}
                          className={cn(
                            'kh-btn pressable',
                            coexistCompact ? '!min-h-9 !px-2.5' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-3.5',
                            isFull && '!px-4',
                          )}
                          aria-label={t.focus.reset}
                          title={t.focus.reset}
                        >
                          <RotateCcw size={isFull ? 22 : coexistCompact ? 15 : 18} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        </div>
      </div>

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
        onSaveTabataDirect={(workSeconds, restSeconds) => {
          setTabataConfig({ ...timer.tabataConfig, workSeconds, restSeconds });
        }}
        tabataRoundsModalOpen={tabataRoundsModalOpen}
        onCloseTabataRounds={() => setTabataRoundsModalOpen(false)}
        onSaveTabataRounds={(rounds) => {
          setTabataConfig({ ...timer.tabataConfig, rounds });
        }}
      />
    </section>
  );
}
