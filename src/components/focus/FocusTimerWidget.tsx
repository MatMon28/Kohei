import {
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
import { useState, type MouseEvent } from 'react';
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
  getStopwatchElapsedMs,
  getTabataRemainingMs,
  type FocusTabataConfig,
  type FocusTimerMode,
} from '../../utils/focusTimers';
import { NumField, Segmented, Switch } from '../common/Controls';
import { FocusNumericKeypad } from './FocusNumericKeypad';
import { FocusWidgetHeader } from './FocusWidgetHeader';

type TabataFieldKey = 'workSeconds' | 'restSeconds' | 'rounds' | 'prepSeconds';
const TABATA_STEPS: TabataFieldKey[] = ['workSeconds', 'restSeconds', 'rounds', 'prepSeconds'];

export function FocusTimerWidget({
  size,
  coexistCompact = false,
}: {
  size: FocusToolSize;
  coexistCompact?: boolean;
}) {
  const { state, t } = useApp();
  const {
    session,
    closeTool,
    setToolSize,
    setTimerMode,
    toggleMute,
    toggleAutoRest,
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
  } = useFocus();

  const now = useFocusClock();
  const timer = session.timer;
  const presets = state.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;
  const savedTabatas = state.settings.focusTabataPresets ?? [];

  // Custom countdown preset inline editor
  const [addingPreset, setAddingPreset] = useState(false);
  const [customMin, setCustomMin] = useState<number | undefined>(undefined);
  const [customSec, setCustomSec] = useState<number | undefined>(45);

  // Tabata guided keypad setup state
  const [tabataSetupOpen, setTabataSetupOpen] = useState(false);
  const [tabataDraft, setTabataDraft] = useState<FocusTabataConfig>(timer.tabataConfig);
  const [tabataStepIdx, setTabataStepIdx] = useState(0);
  const [keypadText, setKeypadText] = useState<string>(String(timer.tabataConfig.workSeconds));
  const [presetName, setPresetName] = useState('');

  const isTabataRunningOrPaused =
    timer.mode === 'TABATA' && (timer.tabataPhase === 'PREP' || timer.tabataPhase === 'WORK' || timer.tabataPhase === 'REST');

  // Dynamic semantic tone based on Tabata phase (all 9 styles stay WCAG AA compliant)
  const cardTone =
    timer.mode !== 'TABATA'
      ? 'COND'
      : timer.tabataPhase === 'PREP'
        ? 'PB'
        : timer.tabataPhase === 'WORK'
          ? 'OK'
          : timer.tabataPhase === 'REST'
            ? 'SR'
            : 'COND';

  const swElapsed = getStopwatchElapsedMs(timer, now);
  const swRunning = timer.swStartedAt !== null;

  const cdRemaining = getCountdownRemainingMs(timer, now);
  const cdRunning = timer.cdEndAt !== null;

  const tabRemaining = getTabataRemainingMs(timer, now);
  const tabRunning = timer.tabataEndAt !== null;

  const isStrip = size === 'STRIP';
  const isFull = size === 'FULL' && !coexistCompact;

  const openTabataSetup = () => {
    setTabataDraft({ ...timer.tabataConfig });
    setTabataStepIdx(0);
    setKeypadText(String(timer.tabataConfig.workSeconds));
    setPresetName('');
    setTabataSetupOpen(true);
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
  };

  const handleKeypadSubmit = () => {
    const committed = commitKeypadToField(tabataStepIdx, tabataDraft, keypadText);
    setTabataDraft(committed);
    if (tabataStepIdx < TABATA_STEPS.length - 1) {
      const nextIdx = tabataStepIdx + 1;
      setTabataStepIdx(nextIdx);
      setKeypadText(String(committed[TABATA_STEPS[nextIdx]]));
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

  // Stopwatch tap-anywhere handler (applies ONLY in Stopwatch mode, never on another button)
  const handleStopwatchCardClick = (e: MouseEvent<HTMLElement>) => {
    if (timer.mode !== 'STOPWATCH') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, [role="switch"]')) return;
    toggleStopwatch();
  };

  const tabataPhaseLabel =
    timer.tabataPhase === 'PREP'
      ? t.focus.tabataPrep
      : timer.tabataPhase === 'WORK'
        ? t.focus.tabataWork
        : timer.tabataPhase === 'REST'
          ? t.focus.tabataRest
          : timer.tabataPhase === 'DONE'
            ? t.focus.tabataDone
            : t.focus.tabataReady;

  const muteBtn = (
    <button
      type="button"
      className="kh-mini-btn pressable !size-7"
      onClick={toggleMute}
      aria-label={timer.muted ? t.focus.unmute : t.focus.mute}
      title={timer.muted ? t.focus.unmute : t.focus.mute}
      aria-pressed={timer.muted}
    >
      {timer.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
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
    const onToggle = timer.mode === 'STOPWATCH' ? toggleStopwatch : timer.mode === 'COUNTDOWN' ? toggleCountdown : toggleTabata;
    const onReset = timer.mode === 'STOPWATCH' ? resetStopwatch : timer.mode === 'COUNTDOWN' ? resetCountdown : resetTabata;

    return (
      <section
        data-tone={cardTone}
        data-focus-widget="timer"
        onClick={handleStopwatchCardClick}
        className={cn('kh-tile flex items-center gap-2 px-2.5 py-1.5', timer.mode === 'STOPWATCH' && 'cursor-pointer')}
      >
        <span className="grid size-7 flex-none place-items-center" data-tone-ink>
          <TimerIcon size={16} />
        </span>

        <button
          type="button"
          className="kh-tag flex-none pressable"
          data-tone={cardTone}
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
              : `${t.focus.tabata} · ${timer.tabataRound}/${timer.tabataConfig.rounds}`}
        </button>

        {timer.mode === 'COUNTDOWN' && timer.autoRest && (
          <span className="kh-tag flex-none" data-tone="OK">
            {t.focus.autoShort}
          </span>
        )}

        <div className="min-w-0 flex-1 text-center font-extrabold text-xl tabular-nums tracking-tight" data-tone-ink>
          {readout}
        </div>

        <div className="flex flex-none items-center gap-1">
          {muteBtn}
          <button
            type="button"
            className="kh-btn pressable !min-h-8 !px-2.5 !text-xs"
            data-variant="solid"
            onClick={onToggle}
            aria-label={running ? t.focus.pause : t.focus.start}
          >
            {running ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            onClick={onReset}
            aria-label={t.focus.reset}
            title={t.focus.reset}
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            onClick={() => setToolSize('timer', 'HALF')}
            aria-label={t.focus.layoutHalf}
            title={t.focus.layoutHalf}
          >
            <SlidersHorizontal size={13} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            onClick={() => closeTool('timer')}
            aria-label={t.common.close}
            title={t.common.close}
          >
            <X size={14} />
          </button>
        </div>
      </section>
    );
  }

  // ---- HALF / FULL / COEXIST COMPACT VIEW ----
  return (
    <section
      data-tone={cardTone}
      data-focus-widget="timer"
      onClick={handleStopwatchCardClick}
      className={cn(
        'kh-tile flex h-full min-h-0 flex-col overflow-hidden',
        timer.mode === 'STOPWATCH' && 'cursor-pointer',
      )}
    >
      <FocusWidgetHeader
        title={t.focus.timerTitle}
        icon={<TimerIcon size={15} />}
        size={size}
        onSizeChange={(next) => setToolSize('timer', next)}
        onClose={() => closeTool('timer')}
        extraActions={muteBtn}
        compact={coexistCompact}
      />

      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain',
          coexistCompact ? 'gap-2 px-2.5 pb-2.5' : isFull ? 'justify-between gap-4 px-4 pb-5' : 'gap-2.5 px-3 pb-3',
        )}
      >
        {/* Mode Switcher */}
        <Segmented
          value={timer.mode}
          onChange={(next) => {
            setTabataSetupOpen(false);
            setTimerMode(next);
          }}
          onTile
          label={t.focus.timerMode}
          className={cn(coexistCompact && 'text-xs')}
          options={[
            { value: 'STOPWATCH', label: t.focus.stopwatch },
            { value: 'COUNTDOWN', label: t.focus.countdown },
            { value: 'TABATA', label: t.focus.tabata },
          ]}
        />

        {/* MODE 1: STOPWATCH */}
        {timer.mode === 'STOPWATCH' && (
          <div className={cn('flex flex-1 flex-col items-center justify-center', isFull ? 'gap-6 py-4' : 'gap-3 py-1')}>
            <div className="text-center">
              <div
                data-tone-ink
                className={cn(
                  'font-extrabold tabular-nums tracking-tight select-none leading-none',
                  coexistCompact ? 'text-3xl' : isFull ? 'text-6xl sm:text-7xl' : 'text-4xl sm:text-5xl',
                )}
              >
                {formatStopwatchMs(swElapsed)}
              </div>
              {!coexistCompact && (
                <div className="mt-1.5 text-[0.6875rem] font-bold opacity-75">
                  {t.focus.tapAnywhereHint}
                </div>
              )}
            </div>

            <div className={cn('flex w-full max-w-sm items-center gap-2', isFull && 'gap-3')}>
              <button
                type="button"
                data-variant="solid"
                onClick={toggleStopwatch}
                className={cn(
                  'kh-btn pressable flex-1 font-extrabold',
                  isFull ? '!min-h-14 text-lg' : coexistCompact ? '!min-h-9 text-xs' : '!min-h-11',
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
                  isFull ? '!min-h-14 !px-5 text-base' : coexistCompact ? '!min-h-9 !px-3 text-xs' : '!min-h-11',
                )}
                aria-label={t.focus.reset}
              >
                <RotateCcw size={isFull ? 20 : 16} />
                {!coexistCompact && t.focus.reset}
              </button>
            </div>
          </div>
        )}

        {/* MODE 2: COUNTDOWN */}
        {timer.mode === 'COUNTDOWN' && (
          <div className={cn('flex flex-1 flex-col justify-between', coexistCompact ? 'gap-2' : isFull ? 'gap-4' : 'gap-2.5')}>
            {/* Preset Chips */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {presets.map((sec) => {
                  const active = timer.cdDurationMs === sec * 1000;
                  return (
                    <div
                      key={sec}
                      className={cn(
                        'inline-flex items-center rounded-full bg-card/80 text-ink ring-1 ring-line',
                        active && 'ring-2 ring-tone-border',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectCountdownPreset(sec)}
                        className={cn(
                          'pressable px-2.5 font-extrabold tabular-nums',
                          coexistCompact ? 'py-1 text-xs' : 'py-1.5 text-xs',
                        )}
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
                  <label className="w-20">
                    <span className="kh-label !mb-1">{t.common.min}</span>
                    <NumField value={customMin} onChange={setCustomMin} size="sm" placeholder="0" />
                  </label>
                  <label className="w-20">
                    <span className="kh-label !mb-1">{t.prep.secShort}</span>
                    <NumField value={customSec} onChange={setCustomSec} size="sm" placeholder="45" />
                  </label>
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

            {/* Readout & Primary Controls */}
            <div className="flex flex-col items-center gap-3 py-1">
              <div
                data-tone-ink
                className={cn(
                  'font-extrabold tabular-nums tracking-tight leading-none',
                  coexistCompact ? 'text-3xl' : isFull ? 'text-6xl sm:text-7xl' : 'text-4xl sm:text-5xl',
                )}
              >
                {formatCountdownMs(cdRemaining)}
              </div>

              <div className={cn('flex w-full max-w-sm items-center gap-2', isFull && 'gap-3')}>
                <button
                  type="button"
                  data-variant="solid"
                  onClick={toggleCountdown}
                  className={cn(
                    'kh-btn pressable flex-1 font-extrabold',
                    isFull ? '!min-h-14 text-lg' : coexistCompact ? '!min-h-9 text-xs' : '!min-h-11',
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
                    isFull ? '!min-h-14 !px-5 text-base' : coexistCompact ? '!min-h-9 !px-3 text-xs' : '!min-h-11',
                  )}
                  aria-label={t.focus.reset}
                >
                  <RotateCcw size={isFull ? 20 : 16} />
                  {!coexistCompact && t.focus.reset}
                </button>
              </div>
            </div>

            {/* Dedicated Auto-Rest section (Half & Full only, separated from preset chips, never collapsible) */}
            {!coexistCompact && (
              <div className="kh-inner flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold">{t.focus.autoRestTitle}</div>
                  <div className="text-[0.6875rem] font-medium text-muted leading-snug">{t.focus.autoRestHint}</div>
                </div>
                <Switch checked={timer.autoRest} onChange={toggleAutoRest} label={t.focus.autoRestTitle} />
              </div>
            )}
          </div>
        )}

        {/* MODE 3: TABATA */}
        {timer.mode === 'TABATA' && (
          <div className="flex flex-1 flex-col justify-between gap-2.5">
            {tabataSetupOpen && !isTabataRunningOrPaused ? (
              /* Guided 4-step Keypad Setup (Work -> Rest -> Rounds -> Prep, no between-rounds) */
              <div className="kh-inner space-y-2.5 p-2.5">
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
                          'pressable rounded-xl px-1.5 py-1.5 text-center transition-colors',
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
                  onChange={setKeypadText}
                  onSubmit={handleKeypadSubmit}
                  submitLabel={tabataStepIdx < TABATA_STEPS.length - 1 ? t.common.next : t.common.done}
                  compact
                  tone={cardTone}
                />

                {/* Save Tabata configuration (Focus Mode only) */}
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
                        data-variant="solid"
                        onClick={openTabataSetup}
                      >
                        <SlidersHorizontal size={14} /> {t.focus.setupBtn}
                      </button>
                      <span className="text-xs font-extrabold tabular-nums opacity-85">
                        {timer.tabataConfig.workSeconds}s / {timer.tabataConfig.restSeconds}s · {timer.tabataConfig.rounds}× ·{' '}
                        {t.focus.tabataPrepShort} {timer.tabataConfig.prepSeconds}s
                      </span>
                    </div>

                    {savedTabatas.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {savedTabatas.map((preset) => (
                          <div
                            key={preset.id}
                            className="inline-flex items-center rounded-full bg-card/85 text-ink ring-1 ring-line"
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

                {/* Readout + Phase label & Round indicator on the same line directly below */}
                <div className="flex flex-1 flex-col items-center justify-center py-1 text-center">
                  <div
                    data-tone-ink
                    className={cn(
                      'font-extrabold tabular-nums tracking-tight leading-none',
                      coexistCompact ? 'text-3xl' : isFull ? 'text-6xl sm:text-7xl' : 'text-4xl sm:text-5xl',
                    )}
                  >
                    {formatCountdownMs(tabRemaining)}
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-2 text-sm font-extrabold tabular-nums" data-tone-ink>
                    <span className="uppercase tracking-[0.06em]">{tabataPhaseLabel}</span>
                    <span className="opacity-60">·</span>
                    <span>
                      {t.focus.roundLabel} {timer.tabataRound}/{timer.tabataConfig.rounds}
                    </span>
                  </div>
                </div>

                {/* Primary Tabata controls */}
                <div className={cn('flex w-full max-w-md mx-auto items-center gap-2', isFull && 'gap-3')}>
                  <button
                    type="button"
                    data-variant="solid"
                    onClick={toggleTabata}
                    className={cn(
                      'kh-btn pressable flex-1 font-extrabold',
                      isFull ? '!min-h-14 text-lg' : coexistCompact ? '!min-h-9 text-xs' : '!min-h-11',
                    )}
                  >
                    {tabRunning ? <Pause size={isFull ? 22 : 17} /> : <Play size={isFull ? 22 : 17} />}
                    {tabRunning ? t.focus.pause : t.focus.start}
                  </button>
                  <button
                    type="button"
                    onClick={skipTabataPhase}
                    disabled={timer.tabataPhase === 'IDLE' || timer.tabataPhase === 'DONE'}
                    className={cn(
                      'kh-btn pressable',
                      isFull ? '!min-h-14 !px-4 text-base' : coexistCompact ? '!min-h-9 !px-2.5 text-xs' : '!min-h-11 !px-3',
                    )}
                    aria-label={t.focus.skip}
                    title={t.focus.skip}
                  >
                    <SkipForward size={isFull ? 20 : 16} />
                    {isFull && t.focus.skip}
                  </button>
                  <button
                    type="button"
                    onClick={resetTabata}
                    className={cn(
                      'kh-btn pressable',
                      isFull ? '!min-h-14 !px-4 text-base' : coexistCompact ? '!min-h-9 !px-2.5 text-xs' : '!min-h-11 !px-3',
                    )}
                    aria-label={t.focus.reset}
                    title={t.focus.reset}
                  >
                    <RotateCcw size={isFull ? 20 : 16} />
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
