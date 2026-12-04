import {
  ChevronDown,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Timer as TimerIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { DEFAULT_FOCUS_TIMER_PRESETS } from '../../../context/appStorage';
import { useCoachWidgets, useCoachWidgetsClock, type CoachTimerSlot } from '../../../context/CoachWidgetsContext';
import { cn } from '../../../utils/cn';
import {
  clampEarlyStartSeconds,
  formatCountdownMs,
  formatPresetSeconds,
  formatStopwatchMs,
  getCountdownRemainingMs,
  getStopwatchElapsedMs,
  getTabataRemainingMs,
  type EarlyStartSeconds,
  type FocusTabataConfig,
} from '../../../utils/focusTimers';
import { Collapse } from '../../common/Collapse';
import { NumField, Segmented } from '../../common/Controls';
import { FocusNumericKeypad } from '../../focus/FocusNumericKeypad';

type TabataFieldKey = 'workSeconds' | 'restSeconds' | 'rounds' | 'prepSeconds';
const TABATA_STEPS: TabataFieldKey[] = ['workSeconds', 'restSeconds', 'rounds', 'prepSeconds'];

export function CoachTimerCard({ slot }: { slot: CoachTimerSlot }) {
  const { state, t } = useApp();
  const {
    timer1,
    timer2,
    closeWidget,
    setTimerMode,
    toggleMute,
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
  } = useCoachWidgets();

  const now = useCoachWidgetsClock();
  const timer = slot === 'timer1' ? timer1 : timer2;
  const title = slot === 'timer1' ? t.coach.widgets.timer1 : t.coach.widgets.timer2;
  const presets = state.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;

  const [collapsed, setCollapsed] = useState(false);
  const [addingPreset, setAddingPreset] = useState(false);
  const [customMin, setCustomMin] = useState<number | undefined>(undefined);
  const [customSec, setCustomSec] = useState<number | undefined>(45);

  const [tabataSetupOpen, setTabataSetupOpen] = useState(false);
  const [tabataDraft, setTabataDraft] = useState<FocusTabataConfig>(timer.tabataConfig);
  const [tabataStepIdx, setTabataStepIdx] = useState(0);
  const [keypadText, setKeypadText] = useState<string>(String(timer.tabataConfig.workSeconds));
  const [keypadDirty, setKeypadDirty] = useState(false);

  const swElapsed = getStopwatchElapsedMs(timer, now);
  const swRunning = timer.swStartedAt !== null;
  const cdRemaining = getCountdownRemainingMs(timer, now);
  const cdRunning = timer.cdEndAt !== null;
  const tabRemaining = getTabataRemainingMs(timer, now);
  const tabRunning = timer.tabataEndAt !== null;

  const isTabataActive =
    timer.mode === 'TABATA' && (timer.tabataPhase === 'PREP' || timer.tabataPhase === 'WORK' || timer.tabataPhase === 'REST');
  const isTimerRunning =
    (timer.mode === 'STOPWATCH' && swRunning) ||
    (timer.mode === 'COUNTDOWN' && cdRunning) ||
    (timer.mode === 'TABATA' && tabRunning);

  const cardTone =
    timer.mode !== 'TABATA'
      ? slot === 'timer1' ? 'COND' : 'SR'
      : timer.tabataPhase === 'PREP'
        ? 'PB'
        : timer.tabataPhase === 'WORK'
          ? 'OK'
          : timer.tabataPhase === 'REST'
            ? 'SR'
            : slot === 'timer1' ? 'COND' : 'SR';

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
      setTabataConfig(slot, committed);
      setTabataSetupOpen(false);
    }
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

  const compactReadout =
    timer.mode === 'STOPWATCH'
      ? formatStopwatchMs(swElapsed)
      : timer.mode === 'COUNTDOWN'
        ? formatCountdownMs(cdRemaining)
        : formatCountdownMs(tabRemaining);

  return (
    <section data-tone={cardTone} data-coach-widget={slot} className="kh-tile overflow-hidden">
      <div className="flex items-center gap-1.5 px-3 py-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          aria-expanded={!collapsed}
        >
          <span className="grid size-7 flex-none place-items-center" data-tone-ink>
            <TimerIcon size={16} />
          </span>
          <span className="truncate text-xs font-extrabold uppercase tracking-[0.06em]" data-tone-ink>
            {title}
          </span>
          {collapsed && (
            <span className="ml-auto font-extrabold tabular-nums text-sm" data-tone-ink>
              {compactReadout}
            </span>
          )}
          <ChevronDown size={15} className={cn('flex-none text-muted transition-transform', !collapsed && 'rotate-180')} />
        </button>

        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={() => toggleMute(slot)}
          aria-label={timer.muted ? t.focus.unmute : t.focus.mute}
          title={timer.muted ? t.focus.unmute : t.focus.mute}
          aria-pressed={timer.muted}
        >
          {timer.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={() => closeWidget(slot)}
          aria-label={t.common.close}
          title={t.common.close}
        >
          <X size={14} />
        </button>
      </div>

      <Collapse open={!collapsed}>
        <div className="space-y-3 px-3 pb-3">
          {!isTimerRunning && (
            <Segmented
              value={timer.mode}
              onTile
              label={t.focus.timerMode}
              onChange={(next) => {
                setTabataSetupOpen(false);
                setTimerMode(slot, next);
              }}
              options={[
                { value: 'STOPWATCH', label: t.focus.stopwatch },
                { value: 'COUNTDOWN', label: t.focus.countdown },
                { value: 'TABATA', label: t.focus.tabata },
              ]}
            />
          )}

          {timer.mode === 'STOPWATCH' && (
            <div className="kh-inner space-y-2.5 p-3 text-center">
              <div data-tone-ink className="text-4xl font-extrabold tabular-nums tracking-tight">
                {formatStopwatchMs(swElapsed)}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-on-tile="true"
                  onClick={() => toggleStopwatch(slot)}
                  className="kh-btn pressable flex-1 font-extrabold"
                >
                  {swRunning ? <Pause size={16} /> : <Play size={16} />}
                  {swRunning ? t.focus.pause : t.focus.start}
                </button>
                <button
                  type="button"
                  onClick={() => resetStopwatch(slot)}
                  className="kh-btn pressable"
                  aria-label={t.focus.reset}
                >
                  <RotateCcw size={16} />
                </button>
              </div>
            </div>
          )}

          {timer.mode === 'COUNTDOWN' && (
            <div className="space-y-2.5">
              {!cdRunning && cdRemaining === timer.cdDurationMs && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {presets.map((sec) => {
                      const active = timer.cdDurationMs === sec * 1000;
                      return (
                        <div key={sec} className={cn('kh-chip !min-h-7 !px-0 !py-0 overflow-hidden', active && 'ring-2 ring-tone-border')}>
                          <button
                            type="button"
                            onClick={() => selectCountdownPreset(slot, sec)}
                            className="pressable px-2.5 py-1 text-xs font-extrabold tabular-nums"
                          >
                            {formatPresetSeconds(sec)}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCountdownPreset(sec)}
                            aria-label={`${t.common.remove} ${formatPresetSeconds(sec)}`}
                            className="pr-2 pl-0.5 py-1 text-muted hover:text-ink"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                      onClick={() => setAddingPreset((v) => !v)}
                    >
                      <Plus size={12} /> {t.focus.customPreset}
                    </button>
                  </div>

                  {addingPreset && (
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
                            selectCountdownPreset(slot, total);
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

              <div className="kh-inner space-y-2.5 p-3 text-center">
                <div data-tone-ink className="text-4xl font-extrabold tabular-nums tracking-tight">
                  {formatCountdownMs(cdRemaining)}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    data-on-tile="true"
                    onClick={() => toggleCountdown(slot)}
                    className="kh-btn pressable flex-1 font-extrabold"
                  >
                    {cdRunning ? <Pause size={16} /> : <Play size={16} />}
                    {cdRunning ? t.focus.pause : t.focus.start}
                  </button>
                  <button
                    type="button"
                    onClick={() => resetCountdown(slot)}
                    className="kh-btn pressable"
                    aria-label={t.focus.reset}
                  >
                    <RotateCcw size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {timer.mode === 'TABATA' && (
            <div className="space-y-2.5">
              {tabataSetupOpen && !isTabataActive ? (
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
                  <div className="grid grid-cols-4 gap-1" role="tablist">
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
                          <div className="text-sm font-extrabold tabular-nums">{displayVal}{unit}</div>
                        </button>
                      );
                    })}
                  </div>
                  <FocusNumericKeypad
                    value={keypadText}
                    onChange={(next) => { setKeypadDirty(true); setKeypadText(next); }}
                    onSubmit={handleKeypadSubmit}
                    submitLabel={tabataStepIdx < TABATA_STEPS.length - 1 ? t.common.next : t.common.done}
                    compact
                    tone={cardTone}
                    replaceOnNextKey={!keypadDirty}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.05em] text-muted">
                      {t.focus.tabataEarlyStart}
                    </span>
                    <div className="flex items-center gap-1">
                      {([0, 1, 2, 3] as EarlyStartSeconds[]).map((sec) => {
                        const active = clampEarlyStartSeconds(tabataDraft.earlyStartSeconds) === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setTabataDraft((d) => ({ ...d, earlyStartSeconds: sec }))}
                            aria-pressed={active}
                            className={cn('pressable kh-chip !min-h-7 !px-2.5 !py-0.5 !text-[0.6875rem] font-extrabold', active && 'bg-ink text-on-ink')}
                          >
                            {sec === 0 ? t.focus.tabataEarlyStartOff : `${sec}s`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {!isTabataActive && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        className="kh-btn pressable"
                        data-size="sm"
                        data-on-tile="true"
                        onClick={() => {
                          setTabataDraft({ ...timer.tabataConfig });
                          setTabataStepIdx(0);
                          setKeypadText(String(timer.tabataConfig.workSeconds));
                          setKeypadDirty(false);
                          setTabataSetupOpen(true);
                        }}
                      >
                        <SlidersHorizontal size={14} /> {t.focus.setupBtn}
                      </button>
                      <span className="text-xs font-extrabold tabular-nums opacity-85">
                        {timer.tabataConfig.workSeconds}s / {timer.tabataConfig.restSeconds}s · {timer.tabataConfig.rounds}×
                      </span>
                    </div>
                  )}
                  <div className="kh-inner space-y-2.5 p-3 text-center">
                    <div className="flex items-center justify-between text-xs font-extrabold uppercase">
                      <span data-tone-ink>{tabataPhaseLabel}</span>
                      <span className="tabular-nums text-muted">{timer.tabataRound}/{timer.tabataConfig.rounds}</span>
                    </div>
                    <div data-tone-ink className="text-4xl font-extrabold tabular-nums tracking-tight">
                      {formatCountdownMs(tabRemaining)}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        data-on-tile="true"
                        onClick={() => toggleTabata(slot)}
                        className="kh-btn pressable flex-1 font-extrabold"
                      >
                        {tabRunning ? <Pause size={16} /> : <Play size={16} />}
                        {tabRunning ? t.focus.pause : t.focus.start}
                      </button>
                      {isTabataActive && (
                        <button
                          type="button"
                          onClick={() => skipTabataPhase(slot)}
                          className="kh-btn pressable"
                          aria-label={t.focus.skip}
                        >
                          <SkipForward size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => resetTabata(slot)}
                        className="kh-btn pressable"
                        aria-label={t.focus.reset}
                      >
                        <RotateCcw size={16} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </Collapse>
    </section>
  );
}
