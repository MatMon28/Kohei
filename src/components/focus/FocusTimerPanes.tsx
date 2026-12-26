import { Pause, Play, RotateCcw, SkipForward, SlidersHorizontal, Timer, X } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useApp } from '../../context/AppContext';
import type { FocusTabataPreset } from '../../types';
import { cn } from '../../utils/cn';
import {
  formatCountdownMs,
  formatStopwatchMs,
  sanitizeTimerStartDelay,
  type FocusTimerState,
  type TimerStartDelaySeconds,
} from '../../utils/focusTimers';
import { fmt } from '../../utils/search';
import { CountdownPresetStrip, TabataPresetStrip } from './FocusTimerPresetStrips';

const DELAY_OPTIONS: readonly TimerStartDelaySeconds[] = [0, 3, 5, 10];

function TimerDelayStrip({
  value,
  coexistCompact,
  onChange,
}: {
  value: TimerStartDelaySeconds;
  coexistCompact: boolean;
  onChange: (seconds: TimerStartDelaySeconds) => void;
}) {
  const { t } = useApp();
  return (
    <div
      role="group"
      aria-label={t.focus.delayedStart}
      className={cn(
        'flex flex-wrap items-center justify-center gap-1',
        coexistCompact && 'gap-0.5',
      )}
    >
      <span
        data-tone-ink
        className={cn(
          'inline-flex items-center gap-1 font-extrabold uppercase tracking-[0.05em] opacity-75',
          coexistCompact ? 'pr-0.5 text-[0.625rem]' : 'pr-1 text-[0.6875rem]',
        )}
      >
        <Timer size={coexistCompact ? 11 : 12} aria-hidden="true" />
        <span>{t.focus.delayedStart}</span>
      </span>
      {DELAY_OPTIONS.map((sec) => {
        const active = value === sec;
        return (
          <button
            key={sec}
            type="button"
            aria-pressed={active}
            data-active={active ? 'true' : undefined}
            onClick={() => onChange(sec)}
            className={cn(
              'kh-tile-pill pressable tabular-nums',
              coexistCompact ? '!min-h-6 !px-2 !text-[0.6875rem]' : '!min-h-7 !px-2.5 !text-xs',
            )}
          >
            {sec === 0 ? t.focus.delayOff : `${sec}s`}
          </button>
        );
      })}
    </div>
  );
}

export function StopwatchPane(p: {
  coexistCompact: boolean;
  isFull: boolean;
  isSwActive: boolean;
  startDelaySeconds: TimerStartDelaySeconds;
  swDelaying: boolean;
  delayRemaining: number;
  swElapsed: number;
  swRunning: boolean;
  onChangeStartDelay: (seconds: TimerStartDelaySeconds) => void;
  onCardClick: (e: MouseEvent<HTMLElement>) => void;
  onToggle: () => void;
  onReset: () => void;
}) {
  const { t } = useApp();
  const { coexistCompact, isFull, isSwActive, startDelaySeconds, swDelaying, delayRemaining, swElapsed, swRunning } = p;

  return (
    <div onClick={p.onCardClick} className={cn('flex h-full min-h-0 cursor-pointer flex-col justify-between overflow-y-auto overscroll-contain', coexistCompact ? 'gap-1.5' : 'gap-2.5')}>
      {!isSwActive && (
        <TimerDelayStrip
          value={sanitizeTimerStartDelay(startDelaySeconds)}
          coexistCompact={coexistCompact}
          onChange={p.onChangeStartDelay}
        />
      )}

      <div className="kh-timer-stage-wrap flex-1 min-h-0">
        <div className="kh-timer-stage">
          <div className="kh-timer-readout-wrap">
            {swDelaying ? (
              <>
                <div
                  data-tone-ink
                  className={cn(
                    'font-extrabold tabular-nums tracking-tight select-none leading-none',
                    coexistCompact ? 'text-[clamp(1.875rem,26cqh,3.25rem)]' : 'text-[clamp(2.5rem,min(23cqh,21cqw),7rem)]',
                  )}
                >
                  {formatCountdownMs(delayRemaining)}
                </div>
                <div className={cn('font-extrabold uppercase tracking-[0.06em] opacity-80', coexistCompact ? 'mt-1 text-xs' : 'mt-2 text-sm')} data-tone-ink>
                  {t.focus.startingIn}
                </div>
              </>
            ) : (
              <div
                data-tone-ink
                className={cn(
                  'font-extrabold tabular-nums tracking-tight select-none leading-none',
                  coexistCompact ? 'text-[clamp(1.875rem,26cqh,3.25rem)]' : 'text-[clamp(2.25rem,min(22cqh,18cqw),6.5rem)]',
                )}
              >
                {formatStopwatchMs(swElapsed)}
              </div>
            )}
          </div>

          <div className={cn('kh-timer-actions flex items-center gap-2', isFull && 'gap-3')}>
            <button
              type="button"
              data-on-tile="true"
              onClick={p.onToggle}
              aria-label={swDelaying ? t.common.cancel : swRunning ? t.focus.pause : t.focus.start}
              title={swDelaying ? t.common.cancel : swRunning ? t.focus.pause : t.focus.start}
              className={cn('kh-btn pressable flex-1 font-extrabold', coexistCompact ? '!min-h-9' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)]')}
            >
              {swDelaying ? <X size={isFull ? 24 : coexistCompact ? 16 : 20} /> : swRunning ? <Pause size={isFull ? 24 : coexistCompact ? 16 : 20} /> : <Play size={isFull ? 24 : coexistCompact ? 16 : 20} />}
            </button>
            <button
              type="button"
              onClick={p.onReset}
              className={cn('kh-btn pressable', coexistCompact ? '!min-h-9 !px-3' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-4', isFull && '!px-5')}
              aria-label={t.focus.reset}
              title={t.focus.reset}
            >
              <RotateCcw size={isFull ? 22 : coexistCompact ? 15 : 18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CountdownPane(p: {
  timer: FocusTimerState;
  coexistCompact: boolean;
  isFull: boolean;
  isCdActive: boolean;
  addingPreset: boolean;
  showAutoRest: boolean;
  presets: number[];
  cdPresetsExpanded: boolean;
  cdDelaying: boolean;
  delayRemaining: number;
  cdRemaining: number;
  cdRunning: boolean;
  onChangeStartDelay: (seconds: TimerStartDelaySeconds) => void;
  onClearFlexibleTabata: () => void;
  onToggleAutoRest: () => void;
  onExpandPresets: () => void;
  onCollapsePresets: () => void;
  onSelectPreset: (seconds: number) => void;
  onRemovePreset: (seconds: number) => void;
  onAddCustomPreset: () => void;
  onEditStep: (step: 'min' | 'sec') => void;
  onToggle: () => void;
  onReset: () => void;
}) {
  const { t } = useApp();
  const { timer, coexistCompact, isFull, isCdActive, addingPreset, showAutoRest, cdDelaying, delayRemaining, cdRemaining, cdRunning } = p;
  const isCdReset = !cdRunning && !cdDelaying && timer.cdRemainingMs === timer.cdDurationMs;
  const totalCdSec = Math.max(0, Math.ceil(cdRemaining / 1000));
  const cdMmText = String(Math.floor(totalCdSec / 60)).padStart(2, '0');
  const cdSsText = String(totalCdSec % 60).padStart(2, '0');

  return (
    <div className={cn('flex h-full min-h-0 flex-col justify-between overflow-y-auto overscroll-contain', coexistCompact ? 'gap-2' : isFull ? 'gap-4' : 'gap-2.5')}>
      {timer.flexTabata?.phase === 'PAUSED_FOR_REPS' && (
        <div className="kh-inner flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-extrabold">
          <span className="truncate">{t.focus.flexTabataWaitingReps}</span>
          <button type="button" className="kh-mini-btn pressable !size-6 flex-none" onClick={p.onClearFlexibleTabata} aria-label={t.common.cancel} title={t.common.cancel}>
            <X size={12} />
          </button>
        </div>
      )}

      {!isCdActive && !addingPreset && (
        <div className="space-y-1.5">
          <div className="flex w-full items-center gap-2">
            {showAutoRest && !coexistCompact && (
              <button
                type="button"
                role="switch"
                aria-checked={timer.autoRest}
                data-active={timer.autoRest ? 'true' : undefined}
                onClick={p.onToggleAutoRest}
                className="kh-tile-pill pressable w-auto flex-none shrink-0 !px-2.5 gap-1.5"
                aria-label={t.focus.autoRestTitle}
                title={t.focus.autoRestTitle}
              >
                <span className="truncate">{t.focus.autoRestShort}</span>
                <span className="flex-none text-[0.625rem] font-extrabold uppercase tracking-[0.06em] opacity-85">
                  {timer.autoRest ? t.focus.autoRestOn : t.focus.autoRestOff}
                </span>
              </button>
            )}
            <div className={cn('min-w-0', showAutoRest && !coexistCompact ? 'flex-1' : 'w-full')}>
              <CountdownPresetStrip
                presets={p.presets}
                activeDurationMs={timer.cdDurationMs}
                coexistCompact={coexistCompact}
                expanded={p.cdPresetsExpanded}
                alignRight={showAutoRest && !coexistCompact}
                moreLabel={t.focus.morePresets}
                collapseLabel={t.focus.collapsePresets}
                removeLabel={t.common.remove}
                customPresetLabel={t.focus.customPreset}
                onExpand={p.onExpandPresets}
                onCollapse={p.onCollapsePresets}
                onSelect={p.onSelectPreset}
                onRemove={p.onRemovePreset}
                onAddCustom={p.onAddCustomPreset}
              />
            </div>
          </div>
          <TimerDelayStrip
            value={sanitizeTimerStartDelay(timer.startDelaySeconds)}
            coexistCompact={coexistCompact}
            onChange={p.onChangeStartDelay}
          />
        </div>
      )}

      <div className={cn('kh-timer-stage-wrap flex-1 min-h-0', coexistCompact && 'order-first')}>
        <div className="kh-timer-stage">
          <div className="kh-timer-readout-wrap">
            {cdDelaying ? (
              <>
                <div
                  data-tone-ink
                  className={cn(
                    'font-extrabold tabular-nums tracking-tight leading-none',
                    coexistCompact ? 'text-[clamp(1.875rem,26cqh,3.25rem)]' : 'text-[clamp(2.5rem,min(23cqh,21cqw),7rem)]',
                  )}
                >
                  {formatCountdownMs(delayRemaining)}
                </div>
                <div className={cn('font-extrabold uppercase tracking-[0.06em] opacity-80', coexistCompact ? 'mt-1 text-xs' : 'mt-2 text-sm')} data-tone-ink>
                  {t.focus.startingIn}
                </div>
              </>
            ) : isCdReset ? (
              <div
                data-tone-ink
                className={cn(
                  'inline-flex items-center justify-center gap-[0.08em] font-extrabold tabular-nums tracking-tight leading-none',
                  coexistCompact ? 'text-[clamp(1.875rem,26cqh,3.25rem)]' : 'text-[clamp(2.5rem,min(23cqh,21cqw),7rem)]',
                )}
              >
                <button
                  type="button"
                  onClick={() => p.onEditStep('min')}
                  aria-label={`${t.common.min}: ${cdMmText}`}
                  className="pressable rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] px-[0.26em] py-[0.1em] leading-none"
                >
                  {cdMmText}
                </button>
                <span aria-hidden="true">:</span>
                <button
                  type="button"
                  onClick={() => p.onEditStep('sec')}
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
                  coexistCompact ? 'text-[clamp(1.875rem,26cqh,3.25rem)]' : 'text-[clamp(2.5rem,min(23cqh,21cqw),7rem)]',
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
              onClick={p.onToggle}
              aria-label={cdDelaying ? t.common.cancel : cdRunning ? t.focus.pause : t.focus.start}
              title={cdDelaying ? t.common.cancel : cdRunning ? t.focus.pause : t.focus.start}
              className={cn('kh-btn pressable flex-1 font-extrabold', coexistCompact ? '!min-h-9' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)]')}
            >
              {cdDelaying ? <X size={isFull ? 24 : coexistCompact ? 16 : 20} /> : cdRunning ? <Pause size={isFull ? 24 : coexistCompact ? 16 : 20} /> : <Play size={isFull ? 24 : coexistCompact ? 16 : 20} />}
            </button>
            <button
              type="button"
              onClick={p.onReset}
              className={cn('kh-btn pressable', coexistCompact ? '!min-h-9 !px-3' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-4', isFull && '!px-5')}
              aria-label={t.focus.reset}
              title={t.focus.reset}
            >
              <RotateCcw size={isFull ? 22 : coexistCompact ? 15 : 18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TabataPane(p: {
  timer: FocusTimerState;
  coexistCompact: boolean;
  isFull: boolean;
  isTabataRunningOrPaused: boolean;
  isFlexMode: boolean;
  tabRemaining: number;
  tabRunning: boolean;
  tabataPhaseLabel: string;
  showTabataPresets: boolean;
  savedTabatas: FocusTabataPreset[];
  tabataPresetsExpanded: boolean;
  onOpenSetup: () => void;
  onExpandPresets: () => void;
  onCollapsePresets: () => void;
  onApplyPreset: (preset: FocusTabataPreset) => void;
  onDeletePreset: (id: string) => void;
  onDirectStep: (step: 'workSeconds' | 'restSeconds') => void;
  onOpenRoundsModal: () => void;
  onToggle: () => void;
  onStopEarly: () => void;
  onSkip: () => void;
  onReset: () => void;
}) {
  const { t } = useApp();
  const { timer, coexistCompact, isFull, isTabataRunningOrPaused, isFlexMode, tabRemaining, tabRunning } = p;
  const flex = timer.flexTabata ?? null;
  const flexStep = flex && isFlexMode ? flex.steps[flex.stepIndex] : undefined;
  const isTabataStopped = !isFlexMode && (timer.tabataPhase === 'IDLE' || timer.tabataPhase === 'DONE');
  const { tabataConfig, tabataRound } = timer;

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-2.5 overflow-y-auto overscroll-contain">
      {!isTabataRunningOrPaused && !coexistCompact && (
        <div className="flex w-full items-center gap-1.5">
          <button type="button" className="kh-tile-pill pressable flex-none !px-2.5" onClick={p.onOpenSetup} aria-label={t.focus.tabataSetup} title={t.focus.tabataSetup}>
            <SlidersHorizontal size={15} />
          </button>
          {p.showTabataPresets && p.savedTabatas.length > 0 && (
            <div className="min-w-0 flex-1">
              <TabataPresetStrip
                presets={p.savedTabatas}
                activeConfig={tabataConfig}
                expanded={p.tabataPresetsExpanded}
                moreLabel={t.focus.morePresets}
                collapseLabel={t.focus.collapsePresets}
                deleteLabel={t.common.delete}
                onExpand={p.onExpandPresets}
                onCollapse={p.onCollapsePresets}
                onApply={p.onApplyPreset}
                onDelete={p.onDeletePreset}
              />
            </div>
          )}
        </div>
      )}

      <div className="kh-timer-stage-wrap flex-1 min-h-0">
        <div className="kh-timer-stage">
          <div className="kh-timer-readout-wrap">
            {isTabataStopped ? (
              <div className="flex flex-col items-center justify-center gap-2" data-tone-ink>
                <div className="flex items-center justify-center gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => p.onDirectStep('workSeconds')}
                    aria-label={`${t.focus.tabataWork}: ${tabataConfig.workSeconds}s`}
                    className="pressable flex flex-col items-center rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] px-4 py-2 leading-none"
                  >
                    <span className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] opacity-75">{t.focus.tabataWork}</span>
                    <span className={cn('mt-0.5 font-extrabold tabular-nums tracking-tight', coexistCompact ? 'text-2xl' : 'text-[clamp(1.875rem,14cqh,3.75rem)]')}>
                      {tabataConfig.workSeconds}s
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => p.onDirectStep('restSeconds')}
                    aria-label={`${t.focus.tabataRest}: ${tabataConfig.restSeconds}s`}
                    className="pressable flex flex-col items-center rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] px-4 py-2 leading-none"
                  >
                    <span className="text-[0.625rem] font-extrabold uppercase tracking-[0.06em] opacity-75">{t.focus.tabataRest}</span>
                    <span className={cn('mt-0.5 font-extrabold tabular-nums tracking-tight', coexistCompact ? 'text-2xl' : 'text-[clamp(1.875rem,14cqh,3.75rem)]')}>
                      {tabataConfig.restSeconds}s
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={p.onOpenRoundsModal}
                  aria-label={`${t.prep.rounds}: ${tabataConfig.rounds}×`}
                  className={cn(
                    'pressable inline-flex items-center gap-1.5 rounded-2xl border border-[color-mix(in_srgb,var(--tone-ink)_14%,transparent)] bg-[color-mix(in_srgb,var(--tone-ink)_7%,transparent)] font-extrabold tabular-nums',
                    coexistCompact ? 'px-3 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
                  )}
                >
                  <span className="uppercase tracking-[0.05em] opacity-75">{t.prep.rounds}</span>
                  <span>{tabataConfig.rounds}×</span>
                </button>
              </div>
            ) : (
              <>
                <div
                  data-tone-ink
                  className={cn(
                    'font-extrabold tabular-nums tracking-tight leading-none',
                    coexistCompact ? 'text-[clamp(1.875rem,26cqh,3.25rem)]' : 'text-[clamp(2.5rem,min(23cqh,21cqw),7rem)]',
                  )}
                >
                  {formatCountdownMs(tabRemaining)}
                </div>
                <div className={cn('flex flex-wrap items-center gap-1.5 font-extrabold tabular-nums', coexistCompact ? 'mt-1 text-xs' : 'mt-2 justify-center gap-2 text-sm')} data-tone-ink>
                  <span className="uppercase tracking-[0.06em]">{p.tabataPhaseLabel}</span>
                  <span className="opacity-60">·</span>
                  {isFlexMode && flex ? (
                    <span className="truncate">
                      {flexStep?.exerciseName ? `${flexStep.exerciseName} · ` : ''}
                      {fmt(t.focus.flexTabataStep, { a: flex.stepIndex + 1, b: flex.steps.length })}
                    </span>
                  ) : (
                    <span>{t.focus.roundLabel} {tabataRound}/{tabataConfig.rounds}</span>
                  )}
                </div>
              </>
            )}
          </div>

          <div className={cn('kh-timer-actions flex flex-wrap items-center gap-2', isFull && 'gap-3')}>
            <button
              type="button"
              data-on-tile="true"
              onClick={p.onToggle}
              aria-label={tabRunning ? t.focus.pause : t.focus.start}
              title={tabRunning ? t.focus.pause : t.focus.start}
              className={cn('kh-btn pressable flex-1 font-extrabold', coexistCompact ? '!min-h-9 !px-3' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)]')}
            >
              {tabRunning ? <Pause size={isFull ? 24 : coexistCompact ? 16 : 20} /> : <Play size={isFull ? 24 : coexistCompact ? 16 : 20} />}
            </button>
            {isTabataRunningOrPaused && isFlexMode && flex?.phase === 'WORK' && (
              <button
                type="button"
                data-variant="tone"
                data-tone="FAIL"
                onClick={p.onStopEarly}
                className={cn('kh-btn pressable font-extrabold', coexistCompact ? '!min-h-9 !px-2.5 text-xs' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-3', isFull && '!px-4 text-base')}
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
                onClick={p.onSkip}
                className={cn('kh-btn pressable', coexistCompact ? '!min-h-9 !px-2.5' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-3.5', isFull && '!px-4')}
                aria-label={t.focus.skip}
                title={t.focus.skip}
              >
                <SkipForward size={isFull ? 22 : coexistCompact ? 15 : 18} />
              </button>
            )}
            {!tabRunning && (
              <button
                type="button"
                onClick={p.onReset}
                className={cn('kh-btn pressable', coexistCompact ? '!min-h-9 !px-2.5' : 'min-h-[clamp(2.75rem,14cqh,4.25rem)] !px-3.5', isFull && '!px-4')}
                aria-label={t.focus.reset}
                title={t.focus.reset}
              >
                <RotateCcw size={isFull ? 22 : coexistCompact ? 15 : 18} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
