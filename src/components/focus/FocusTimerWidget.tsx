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
  clampEarlyStartSeconds,
  formatCountdownMs,
  formatPresetSeconds,
  formatStopwatchMs,
  getCountdownRemainingMs,
  getFlexTabataRemainingMs,
  getStopwatchElapsedMs,
  getTabataRemainingMs,
  type EarlyStartSeconds,
  type FocusTabataConfig,
  type FocusTimerMode,
  type FocusTimerState,
} from '../../utils/focusTimers';
import { fmt } from '../../utils/search';
import { Segmented, SwitchVisual } from '../common/Controls';
import { KeypadNumField } from '../modals/NumericKeypadModal';
import { FocusNumericKeypad } from './FocusNumericKeypad';
import { FocusWidgetHeader } from './FocusWidgetHeader';

type TabataFieldKey = 'workSeconds' | 'restSeconds' | 'rounds' | 'prepSeconds';
const TABATA_STEPS: TabataFieldKey[] = ['workSeconds', 'restSeconds', 'rounds', 'prepSeconds'];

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

  // Custom countdown preset inline editor
  const [addingPreset, setAddingPreset] = useState(false);
  const [customMin, setCustomMin] = useState<number | undefined>(undefined);
  const [customSec, setCustomSec] = useState<number | undefined>(45);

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

  const modeSwitcher = !isTimerRunning && !tabataSetupOpen ? (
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
  ) : null;

  // ---- HALF / FULL / COEXIST COMPACT VIEW ----
  return (
    <section
      data-tone={cardTone}
      {...widgetAttrs}
      style={{ containerType: 'size' }}
      className={cn(
        'kh-tile flex min-h-0 flex-col overflow-hidden',
        widgetScope === 'coach' && isFull ? 'min-h-[55dvh]' : 'h-full',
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
                  className={cn(
                    'kh-btn pressable flex-1 font-extrabold',
                    coexistCompact ? '!min-h-9 text-xs' : 'min-h-[clamp(2.5rem,13cqh,4rem)]',
                    isFull && 'text-lg',
                  )}
                >
                  {swRunning ? <Pause size={isFull ? 22 : 17} /> : <Play size={isFull ? 22 : 17} />}
                  {swRunning ? t.focus.pause : t.focus.start}
                </button>
                <button
                  type="button"
                  onClick={resetStopwatch}
                  className={cn(
                    'kh-btn pressable',
                    coexistCompact ? '!min-h-9 !px-3 text-xs' : 'min-h-[clamp(2.5rem,13cqh,4rem)]',
                    isFull && '!px-5 text-base',
                  )}
                  aria-label={t.focus.reset}
                >
                  <RotateCcw size={isFull ? 20 : 16} />
                  {!coexistCompact && t.focus.reset}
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
                      className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                      onClick={() => setAddingPreset((v) => !v)}
                      aria-expanded={addingPreset}
                    >
                      <Plus size={12} /> {t.focus.customPreset}
                    </button>
                  )}
                </div>

                {addingPreset && !coexistCompact && (
                  <div className="kh-inner flex flex-wrap items-end gap-2 p-2.5">
                    <div className="w-20">
                      <span className="kh-label !mb-1">{t.common.min}</span>
                      <KeypadNumField
                        label={t.common.min}
                        value={customMin}
                        onChange={setCustomMin}
                        min={0}
                        max={180}
                        placeholder="0"
                        size="sm"
                        tone={cardTone}
                      />
                    </div>
                    <div className="w-20">
                      <span className="kh-label !mb-1">{t.prep.secShort}</span>
                      <KeypadNumField
                        label={t.prep.secShort}
                        value={customSec}
                        onChange={setCustomSec}
                        min={0}
                        max={59}
                        placeholder="45"
                        size="sm"
                        tone={cardTone}
                      />
                    </div>
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      data-variant="solid"
                      onClick={() => {
                        const total = Math.round((customMin ?? 0) * 60 + (customSec ?? 0));
                        if (total > 0) {
                          addCountdownPreset(total);
                          selectCountdownPreset(total);
                          setAddingPreset(false);
                        }
                      }}
                    >
                      {t.common.add}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Readout & Primary Controls (responsive: buttons move beside readout only when vertical space is tight) */}
            <div className={cn('kh-timer-stage-wrap flex-1 min-h-0', coexistCompact && 'order-first')}>
              <div className="kh-timer-stage">
                <div className="kh-timer-readout-wrap">
                  <div
                    data-tone-ink
                    className={cn(
                      'font-extrabold tabular-nums tracking-tight leading-none',
                      coexistCompact ? 'text-[clamp(1.75rem,24cqh,3rem)]' : 'text-[clamp(2rem,19cqh,6.5rem)]',
                    )}
                  >
                    {formatCountdownMs(cdRemaining)}
                  </div>
                </div>

                <div className={cn('kh-timer-actions flex items-center gap-2', isFull && 'gap-3')}>
                  <button
                    type="button"
                    data-on-tile="true"
                    onClick={toggleCountdown}
                    className={cn(
                      'kh-btn pressable flex-1 font-extrabold',
                      coexistCompact ? '!min-h-9 text-xs' : 'min-h-[clamp(2.5rem,13cqh,4rem)]',
                      isFull && 'text-lg',
                    )}
                  >
                    {cdRunning ? <Pause size={isFull ? 22 : 17} /> : <Play size={isFull ? 22 : 17} />}
                    {cdRunning ? t.focus.pause : t.focus.start}
                  </button>
                  <button
                    type="button"
                    onClick={resetCountdown}
                    className={cn(
                      'kh-btn pressable',
                      coexistCompact ? '!min-h-9 !px-3 text-xs' : 'min-h-[clamp(2.5rem,13cqh,4rem)]',
                      isFull && '!px-5 text-base',
                    )}
                    aria-label={t.focus.reset}
                  >
                    <RotateCcw size={isFull ? 20 : 16} />
                    {!coexistCompact && t.focus.reset}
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
              /* Guided 4-step Keypad Setup (Work -> Rest -> Rounds -> Prep, no between-rounds) */
              <div className="kh-inner flex flex-1 flex-col justify-between gap-2.5 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-[0.06em]">{t.focus.tabataSetup}</span>
                  <button
                    type="button"
                    className="kh-mini-btn pressable !size-7"
                    onClick={() => setTabataSetupOpen(false)}
                    aria-label={t.common.close}
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1" role="tablist" aria-label={t.focus.tabataSetup}>
                  {TABATA_STEPS.map((key, idx) => {
                    const label =
                      key === 'workSeconds'
                        ? t.focus.tabataWork
                        : key === 'restSeconds'
                          ? t.focus.tabataRest
                          : key === 'rounds'
                            ? t.prep.rounds
                            : t.focus.tabataPrepShort;
                    const displayVal = idx === tabataStepIdx ? keypadText || '0' : String(tabataDraft[key]);
                    const unit = key === 'rounds' ? '×' : 's';
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={idx === tabataStepIdx}
                        onClick={() => selectTabataStep(idx)}
                        className={cn(
                          'pressable rounded-[var(--inner-radius)] px-1.5 py-1.5 text-center transition-colors',
                          idx === tabataStepIdx ? 'bg-ink text-on-ink' : 'bg-inset text-ink',
                        )}
                      >
                        <div className="truncate text-[0.625rem] font-extrabold uppercase opacity-80">{label}</div>
                        <div className="text-sm font-extrabold tabular-nums">
                          {displayVal}
                          {unit}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <FocusNumericKeypad
                  value={keypadText}
                  onChange={(next) => {
                    setKeypadDirty(true);
                    setKeypadText(next);
                  }}
                  onSubmit={handleKeypadSubmit}
                  submitLabel={tabataStepIdx < TABATA_STEPS.length - 1 ? t.common.next : t.common.done}
                  compact={!isFull}
                  tone={cardTone}
                  replaceOnNextKey={!keypadDirty}
                  fillHeight={isFull}
                />

                {/* Early-start bell lead (0 = Off, 1s, 2s, 3s) */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.05em] text-muted">
                    {t.focus.tabataEarlyStart}
                  </span>
                  <div className="flex items-center gap-1" role="group" aria-label={t.focus.tabataEarlyStart}>
                    {([0, 1, 2, 3] as EarlyStartSeconds[]).map((sec) => {
                      const active = clampEarlyStartSeconds(tabataDraft.earlyStartSeconds) === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setTabataDraft((d) => ({ ...d, earlyStartSeconds: sec }))}
                          aria-pressed={active}
                          className={cn(
                            'pressable kh-chip !min-h-7 !px-2.5 !py-0.5 !text-[0.6875rem] font-extrabold',
                            active && 'bg-ink text-on-ink',
                          )}
                        >
                          {sec === 0 ? t.focus.tabataEarlyStartOff : `${sec}s`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Save Tabata configuration (Focus Mode only) */}
                {showTabataPresets && (
                  <div className="flex items-center gap-1.5 border-t border-line pt-2">
                    <input
                      type="text"
                      className="kh-input !min-h-9 flex-1 !text-xs"
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder={t.focus.saveTabataPlaceholder}
                    />
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      disabled={!presetName.trim()}
                      onClick={handleSaveTabataPreset}
                    >
                      {t.common.save}
                    </button>
                  </div>
                )}
              </div>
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
                    </div>

                    {/* Primary Tabata controls (Reset/End visible whenever stopped or paused) */}
                    <div className={cn('kh-timer-actions flex flex-wrap items-center gap-2', isFull && 'gap-3')}>
                      <button
                        type="button"
                        data-on-tile="true"
                        onClick={isFlexMode ? toggleFlexibleTabata : toggleTabata}
                        className={cn(
                          'kh-btn pressable flex-1 font-extrabold',
                          coexistCompact ? '!min-h-9 !px-3 text-xs' : 'min-h-[clamp(2.5rem,13cqh,4rem)]',
                          isFull && 'text-lg',
                        )}
                      >
                        {tabRunning ? <Pause size={isFull ? 22 : 17} /> : <Play size={isFull ? 22 : 17} />}
                        {tabRunning ? t.focus.pause : t.focus.start}
                      </button>
                      {isTabataRunningOrPaused && isFlexMode && flex?.phase === 'WORK' && (
                        <button
                          type="button"
                          data-variant="tone"
                          data-tone="FAIL"
                          onClick={stopEarlyFlexibleTabata}
                          className={cn(
                            'kh-btn pressable font-extrabold',
                            coexistCompact ? '!min-h-9 !px-2.5 text-xs' : 'min-h-[clamp(2.5rem,13cqh,4rem)] !px-3',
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
                            coexistCompact ? '!min-h-9 !px-2.5 text-xs' : 'min-h-[clamp(2.5rem,13cqh,4rem)] !px-3',
                            isFull && '!px-4 text-base',
                          )}
                          aria-label={t.focus.skip}
                          title={t.focus.skip}
                        >
                          <SkipForward size={isFull ? 20 : 16} />
                          {!coexistCompact && <span>{t.focus.skip}</span>}
                        </button>
                      )}
                      {!tabRunning && (
                        <button
                          type="button"
                          onClick={isFlexMode ? clearFlexibleTabata : resetTabata}
                          className={cn(
                            'kh-btn pressable',
                            coexistCompact ? '!min-h-9 !px-2.5 text-xs' : 'min-h-[clamp(2.5rem,13cqh,4rem)] !px-3',
                            isFull && '!px-4 text-base',
                          )}
                          aria-label={t.focus.reset}
                          title={t.focus.reset}
                        >
                          <RotateCcw size={isFull ? 20 : 16} />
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
    </section>
  );
}
