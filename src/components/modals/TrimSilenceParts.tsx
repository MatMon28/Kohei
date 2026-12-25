import {
  Crosshair, Plus, Scissors, Trash2, Volume2,
} from 'lucide-react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import type { CoachMusicMark } from '../../types';
import { playFloorMusicBeep } from '../../utils/focusAudio';
import { formatAudioTenths } from '../../utils/musicQueue';
import { Switch } from '../common/Controls';

export type EditToolTab = 'intro' | 'trim' | 'marks';
export type TrimEndTarget = 'start' | 'end';

const SILENCE_PRESETS = [0, 0.5, 1, 1.5, 2, 3] as const;
const TRIM_NUDGES = [-0.5, -0.1, 0.1, 0.5] as const;

const roundTenth = (value: number): number => Math.round(value * 10) / 10;
const formatNudge = (step: number): string => `${step > 0 ? '+' : ''}${step.toFixed(1)}s`;

export function TrimHeroTimeline({
  beepPct,
  leadPct,
  songPct,
  songTrimStartPct,
  songActivePct,
  songTrimRightPct,
  leadIn,
  trimStart,
  trimEnd,
  trimTail,
  maxDur,
  effectiveActive,
  effectiveDur,
  playheadSec,
  playheadVisualPos,
  waveformPeaks,
  marks,
  activeTab,
  isStartTrim,
  effToVisualPct,
  onJumpToMark,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onLostPointerCapture,
  onKeyDown,
}: {
  beepPct: number;
  leadPct: number;
  songPct: number;
  songTrimStartPct: number;
  songActivePct: number;
  songTrimRightPct: number;
  leadIn: number;
  trimStart: number;
  trimEnd: number;
  trimTail: number;
  maxDur: number;
  effectiveActive: number;
  effectiveDur: number;
  playheadSec: number;
  playheadVisualPos: number;
  waveformPeaks: readonly number[];
  marks: CoachMusicMark[];
  activeTab: EditToolTab;
  isStartTrim: boolean;
  effToVisualPct: (effSec: number) => number;
  onJumpToMark: (timeSec: number) => void;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onLostPointerCapture: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
}) {
  const { t } = useApp();

  return (
    <div className="relative pt-3">
      <div
        role="slider"
        tabIndex={0}
        aria-label={t.music.scrubTimeline}
        aria-valuemin={0}
        aria-valuemax={roundTenth(effectiveDur)}
        aria-valuenow={roundTenth(playheadSec)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onLostPointerCapture}
        onKeyDown={onKeyDown}
        className="relative flex h-16 w-full cursor-pointer touch-none select-none overflow-hidden rounded-xl border border-line bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tone-accent"
        data-tone="PH"
      >
        {beepPct > 0 && (
          <div
            className="kh-music-zone-beep flex h-full min-w-0 shrink-0 items-center justify-center border-r border-line text-[11px] font-extrabold"
            style={{ width: `${beepPct}%` }}
            title={`${t.music.zoneBeep} · 1.5s`}
          >
            {beepPct >= 5 ? '♪' : null}
          </div>
        )}
        {leadPct > 0 && (
          <div
            className="kh-music-zone-silence h-full min-w-0 shrink-0 border-r border-line"
            style={{ width: `${leadPct}%` }}
            title={`${t.music.zoneSilence} · ${leadIn.toFixed(1)}s`}
          />
        )}

        <div className="relative h-full min-w-0 overflow-hidden" style={{ width: `${songPct}%` }}>
          <div className="pointer-events-none absolute inset-0 flex items-center gap-[1.5px] px-1">
            {waveformPeaks.map((amp, idx) => {
              const barSec = ((idx + 0.5) / waveformPeaks.length) * maxDur;
              const inActive = barSec >= trimStart && barSec <= trimEnd;
              return (
                <div
                  key={idx}
                  className={inActive ? 'flex-1 rounded-full bg-tone-accent/65' : 'flex-1 rounded-full bg-muted/25'}
                  data-tone="PH"
                  style={{ height: `${Math.round(amp * 82)}%` }}
                />
              );
            })}
          </div>

          {songTrimStartPct > 0 && (
            <div
              className="kh-music-zone-cut pointer-events-none absolute top-0 bottom-0 left-0 flex items-center justify-center opacity-85"
              style={{ width: `${songTrimStartPct}%` }}
              title={`${t.music.zoneTrimmed} · ${trimStart.toFixed(1)}s`}
            >
              {songTrimStartPct * (songPct / 100) >= 7 && <Scissors size={11} aria-hidden="true" />}
            </div>
          )}

          <div
            className="pointer-events-none absolute top-0 bottom-0 border-x-2 border-tone-border bg-tone-soft/35"
            data-tone="PH"
            style={{ left: `${songTrimStartPct}%`, width: `${songActivePct}%` }}
            title={`${t.music.zoneActive} · ${formatAudioTenths(effectiveActive)}`}
          >
            <div
              className={`absolute top-0 bottom-0 left-0 rounded-r ${
                activeTab === 'trim' && isStartTrim ? 'w-1.5 bg-ink' : 'w-1 bg-tone-border'
              }`}
              data-tone="PH"
            />
            <div
              className={`absolute top-0 bottom-0 right-0 rounded-l ${
                activeTab === 'trim' && !isStartTrim ? 'w-1.5 bg-ink' : 'w-1 bg-tone-border'
              }`}
              data-tone="PH"
            />
          </div>

          {songTrimRightPct > 0 && (
            <div
              className="kh-music-zone-cut pointer-events-none absolute top-0 bottom-0 right-0 flex items-center justify-center opacity-85"
              style={{ width: `${songTrimRightPct}%` }}
              title={`${t.music.zoneTrimmed} · ${trimTail.toFixed(1)}s`}
            >
              {songTrimRightPct * (songPct / 100) >= 7 && <Scissors size={11} aria-hidden="true" />}
            </div>
          )}
        </div>

        <div
          className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-ink"
          style={{ left: `${playheadVisualPos}%` }}
        >
          <div className="-ml-[4px] -mt-0.5 h-2.5 w-2.5 rounded-full bg-ink" />
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-3 bottom-0 z-[12]">
        {marks.map((mark, idx) => {
          const pos = Math.min(98.5, Math.max(1.5, effToVisualPct(mark.timeSec)));
          return (
            <button
              key={mark.id}
              type="button"
              onClick={() => onJumpToMark(mark.timeSec)}
              style={{ left: `${pos}%` }}
              className="pointer-events-auto absolute -top-2.5 bottom-0 z-[12] flex -translate-x-1/2 flex-col items-center"
              aria-label={`${mark.label} (${formatAudioTenths(mark.timeSec)})`}
              title={`${mark.label} · ${formatAudioTenths(mark.timeSec)}`}
            >
              <span
                className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-tone px-1 text-[10px] font-extrabold leading-none text-tone-ink ring-1 ring-card shadow-sm"
                data-tone="PH"
              >
                {idx + 1}
              </span>
              <span className="w-0.5 flex-1 bg-tone-accent ring-[0.5px] ring-card/75" data-tone="PH" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TrimIntroInspector({
  startBeep,
  leadIn,
  onChangeStartBeep,
  onChangeLeadIn,
}: {
  startBeep: boolean;
  leadIn: number;
  onChangeStartBeep: (next: boolean) => void;
  onChangeLeadIn: (next: number) => void;
}) {
  const { t } = useApp();

  return (
    <div className="kh-inner space-y-3 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-extrabold text-ink">{t.music.startBeepLabel}</div>
          <div className="text-[11px] font-semibold text-muted">{t.music.startBeepHint}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            className="kh-btn pressable"
            data-size="sm"
            onClick={() => playFloorMusicBeep(true)}
          >
            <Volume2 size={13} aria-hidden="true" />
            <span>{t.music.testBeep}</span>
          </button>
          <Switch checked={startBeep} onChange={onChangeStartBeep} label={t.music.startBeepLabel} />
        </div>
      </div>

      <div className="space-y-2.5 border-t border-line pt-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-ink">{t.music.leadInLabel}</div>
            <div className="text-[11px] font-semibold text-muted">{t.music.leadInHint}</div>
          </div>
          <span className="kh-tag shrink-0 tabular-nums" data-tone={leadIn > 0 ? 'PH' : undefined}>
            {leadIn > 0 ? `+${leadIn.toFixed(1)}s` : t.music.silenceOff}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SILENCE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="kh-chip pressable !min-h-8 !px-2.5 !text-xs tabular-nums"
              data-tone="PH"
              aria-pressed={leadIn === preset}
              onClick={() => onChangeLeadIn(preset)}
            >
              {preset}s
            </button>
          ))}
        </div>

        <div className="space-y-0.5">
          <input
            type="range"
            aria-label={t.music.leadInLabel}
            min={0}
            max={15}
            step={0.5}
            value={leadIn}
            onChange={(e) => onChangeLeadIn(Number(e.target.value))}
            className="kh-music-range"
            data-tone="PH"
          />
          <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums text-muted">
            <span>0s</span>
            <span>15s</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TrimCutInspector({
  trimTarget,
  trimStart,
  trimEnd,
  halfDur,
  maxDur,
  maxStart,
  minEnd,
  onChangeTarget,
  onChangeStart,
  onChangeEnd,
  onSnap,
}: {
  trimTarget: TrimEndTarget;
  trimStart: number;
  trimEnd: number;
  halfDur: number;
  maxDur: number;
  maxStart: number;
  minEnd: number;
  onChangeTarget: (target: TrimEndTarget) => void;
  onChangeStart: (next: number) => void;
  onChangeEnd: (next: number) => void;
  onSnap: () => void;
}) {
  const { t } = useApp();
  const isStart = trimTarget === 'start';
  const curVal = isStart ? trimStart : trimEnd;
  const minBound = isStart ? 0 : minEnd;
  const maxBound = isStart ? maxStart : maxDur;
  const applyVal = isStart ? onChangeStart : onChangeEnd;

  return (
    <div className="kh-inner space-y-2.5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="kh-chip pressable !min-h-8 !px-2.5 !text-xs tabular-nums"
            data-tone="PH"
            aria-pressed={isStart}
            onClick={() => onChangeTarget('start')}
          >
            {t.music.trimIn} · {formatAudioTenths(trimStart)}
          </button>
          <button
            type="button"
            className="kh-chip pressable !min-h-8 !px-2.5 !text-xs tabular-nums"
            data-tone="PH"
            aria-pressed={!isStart}
            onClick={() => onChangeTarget('end')}
          >
            {t.music.trimOut} · {formatAudioTenths(trimEnd)}
          </button>
        </div>
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          onClick={onSnap}
          title={t.music.snapToPlayheadTitle}
        >
          <Crosshair size={13} aria-hidden="true" />
          <span>{t.music.snapToPlayhead}</span>
        </button>
      </div>

      <div className="space-y-0.5">
        <input
          type="range"
          aria-label={isStart ? t.music.trimStartLabel : t.music.trimEndLabel}
          min={minBound}
          max={maxBound}
          step={0.1}
          value={Math.max(minBound, Math.min(maxBound, curVal))}
          onChange={(e) => applyVal(Number(e.target.value))}
          className="kh-music-range"
          data-tone="PH"
        />
        <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums text-muted">
          <span>{formatAudioTenths(minBound)}</span>
          <span>
            {isStart
              ? t.music.trimFirstHalfHint.replace('{max}', formatAudioTenths(halfDur))
              : t.music.trimSecondHalfHint
                  .replace('{min}', formatAudioTenths(halfDur))
                  .replace('{max}', formatAudioTenths(maxDur))}
          </span>
          <span>{formatAudioTenths(maxBound)}</span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {TRIM_NUDGES.map((step) => (
          <button
            key={step}
            type="button"
            className="kh-btn pressable !px-1 tabular-nums"
            data-size="sm"
            disabled={step < 0 ? curVal <= minBound : curVal >= maxBound}
            onClick={() => applyVal(curVal + step)}
          >
            {formatNudge(step)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TrimMarksInspector({
  marks,
  playheadSec,
  draftLabel,
  onChangeDraftLabel,
  onStamp,
  onJump,
  onNudge,
  onDelete,
}: {
  marks: CoachMusicMark[];
  playheadSec: number;
  draftLabel: string;
  onChangeDraftLabel: (next: string) => void;
  onStamp: () => void;
  onJump: (timeSec: number) => void;
  onNudge: (markId: string, delta: number) => void;
  onDelete: (markId: string) => void;
}) {
  const { t } = useApp();

  return (
    <div className="kh-inner space-y-2.5 p-3">
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          onStamp();
        }}
      >
        <input
          type="text"
          className="kh-input !h-9 !min-h-9 min-w-0 flex-1 !rounded-xl !px-3 !py-0 !text-xs"
          placeholder={t.music.markPlaceholder}
          aria-label={t.music.markPlaceholder}
          value={draftLabel}
          onChange={(e) => onChangeDraftLabel(e.target.value)}
        />
        <button
          type="submit"
          className="kh-btn pressable !inline-flex !h-9 !min-h-9 shrink-0 items-center justify-center !gap-1 !px-3 !text-xs whitespace-nowrap tabular-nums"
          data-size="sm"
          data-variant="tone"
          data-tone="PH"
          aria-label={t.music.addMark}
          title={t.music.addMark}
        >
          <Plus size={13} className="shrink-0" aria-hidden="true" />
          <span className="leading-none">{formatAudioTenths(playheadSec)}</span>
        </button>
      </form>

      {marks.length === 0 ? (
        <p className="py-2 text-center text-xs font-semibold text-muted">{t.music.noMarksYet}</p>
      ) : (
        <div className="space-y-1.5">
          {marks.map((mark, idx) => (
            <div
              key={mark.id}
              className="flex items-center gap-2 rounded-xl border border-line bg-card px-2 py-1.5"
            >
              <button
                type="button"
                className="pressable grid size-6 shrink-0 place-items-center rounded-full bg-tone text-xs font-extrabold text-tone-ink"
                data-tone="PH"
                onClick={() => onJump(mark.timeSec)}
                aria-label={`${t.music.jumpToMark}: ${mark.label}`}
                title={t.music.jumpToMark}
              >
                {idx + 1}
              </button>
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => onJump(mark.timeSec)}
                title={t.music.jumpToMark}
              >
                <div className="truncate text-xs font-extrabold text-ink">{mark.label}</div>
                <div className="text-[11px] font-semibold tabular-nums text-muted">
                  {formatAudioTenths(mark.timeSec)}
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  className="kh-mini-btn pressable !w-auto !px-1.5 !text-[11px] font-bold tabular-nums"
                  onClick={() => onNudge(mark.id, -0.5)}
                  aria-label={t.music.nudgeMarkBack}
                  title={t.music.nudgeMarkBack}
                >
                  -0.5
                </button>
                <button
                  type="button"
                  className="kh-mini-btn pressable !w-auto !px-1.5 !text-[11px] font-bold tabular-nums"
                  onClick={() => onNudge(mark.id, 0.5)}
                  aria-label={t.music.nudgeMarkForward}
                  title={t.music.nudgeMarkForward}
                >
                  +0.5
                </button>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-7"
                  onClick={() => onDelete(mark.id)}
                  aria-label={t.music.deleteMark}
                  title={t.music.deleteMark}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
