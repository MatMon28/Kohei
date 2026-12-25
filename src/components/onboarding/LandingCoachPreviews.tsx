import { AlertTriangle, Dumbbell, FileText, Flag, Music, NotebookPen, Pause, Play, Share2, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { APPARATUS } from '../../data/apparatus';
import type { Language } from '../../types';
import { cn } from '../../utils/cn';
import { fmt } from '../../utils/search';
import { useLocale } from '../../utils/useLocale';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { LandingSpotZone } from './LandingFeatureSection';

type AttStatus = 'PRESENT' | 'ABSENT' | 'LATE';

const fmtSec = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function shiftClock(hhmm: string, deltaMin: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const tot = h * 60 + m + deltaMin;
  return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
}

const WAVEFORM_BARS = [26, 44, 62, 38, 74, 88, 52, 68, 92, 48, 70, 82, 58, 42, 76, 90, 64, 50, 84, 72] as const;

/* ============================================================================
   1. COACH — TODAY'S SESSION (NOW/NEXT · Attendance + Injuries · Dock Tools)
   ============================================================================ */
export function CoachSessionPreview({
  language,
  slide,
  onSlideChange,
}: {
  language: Language;
  slide: number;
  onSlideChange: (s: number) => void;
}) {
  const t = useLocale(language);
  const ld = t.installGuide.landing;
  const dm = ld.demo;

  const [group, setGroup] = useState<'Senior MAG' | 'Junior WAG'>('Senior MAG');
  const [athletes, setAthletes] = useState<Array<{ name: string; status: AttStatus; injury: boolean }>>([
    { name: 'Liam Carter', status: 'PRESENT', injury: true },
    { name: 'Noah Brooks', status: 'PRESENT', injury: false },
    { name: 'Ethan Reed', status: 'LATE', injury: false },
  ]);
  const [widget, setWidget] = useState<'timer' | 'notes'>('timer');
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(95);
  const [notes, setNotes] = useState<string[]>([dm.noteSample]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const cycleAtt = (idx: number) => {
    const order: AttStatus[] = ['PRESENT', 'ABSENT', 'LATE'];
    setAthletes((prev) => prev.map((a, i) => (i === idx ? { ...a, status: order[(order.indexOf(a.status) + 1) % order.length] } : a)));
  };

  const statusTone = (s: AttStatus) => (s === 'PRESENT' ? 'OK' : s === 'ABSENT' ? 'FAIL' : 'PB');
  const statusLabel = (s: AttStatus) => (s === 'PRESENT' ? dm.present : s === 'ABSENT' ? dm.absent : dm.late);

  return (
    <div className="flex min-h-[354px] flex-col justify-between gap-2.5">
      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={0}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="-m-1 space-y-2 p-1"
      >
        <div className="flex items-center gap-1.5">
          {(['Senior MAG', 'Junior WAG'] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
              className={cn(
                'pressable rounded-full px-2.5 py-0.5 text-xs font-extrabold transition-colors',
                group === g ? 'bg-ink text-on-ink' : 'border border-line bg-card text-muted hover:text-ink',
              )}
            >
              {g}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div data-tone={group === 'Senior MAG' ? 'FX' : 'BB'} className="kh-tile !rounded-2xl p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[0.6875rem] font-extrabold uppercase tracking-wider opacity-80">{dm.now}</span>
              <span data-tone-ink=""><ApparatusIcon apparatus={group === 'Senior MAG' ? 'FX' : 'BB'} size={14} /></span>
            </div>
            <div data-tone-ink="" className="mt-1 truncate text-xs font-extrabold tabular-nums">
              {APPARATUS[group === 'Senior MAG' ? 'FX' : 'BB'].name[language]} · 16:30
            </div>
          </div>
          <div data-tone={group === 'Senior MAG' ? 'VT' : 'UB'} className="kh-tile !rounded-2xl p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[0.6875rem] font-extrabold uppercase tracking-wider opacity-80">{dm.next}</span>
              <span data-tone-ink=""><ApparatusIcon apparatus={group === 'Senior MAG' ? 'VT' : 'UB'} size={14} /></span>
            </div>
            <div data-tone-ink="" className="mt-1 truncate text-xs font-extrabold tabular-nums">
              {APPARATUS[group === 'Senior MAG' ? 'VT' : 'UB'].name[language]} · 17:15
            </div>
          </div>
        </div>
      </LandingSpotZone>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={1}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card space-y-1.5 p-2.5"
      >
        {athletes.map((a, i) => (
          <div key={a.name} className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-inset px-2.5 py-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-ink">{a.name}</span>
              {a.injury && (
                <span data-tone="FAIL" className="inline-flex items-center gap-1 rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink">
                  <AlertTriangle size={10} aria-hidden="true" />
                  <span data-tone-ink="">{dm.wristInjury}</span>
                </span>
              )}
            </div>
            <button
              type="button"
              data-tone={statusTone(a.status)}
              onClick={() => cycleAtt(i)}
              className="pressable shrink-0 rounded-full bg-tone px-2.5 py-0.5 text-xs font-extrabold text-tone-ink"
            >
              <span data-tone-ink="">{statusLabel(a.status)}</span>
            </button>
          </div>
        ))}
      </LandingSpotZone>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={2}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="-m-1 space-y-2 p-1"
      >
        {widget === 'timer' ? (
          <div data-tone="COND" className="kh-tile flex items-center justify-between gap-2 !rounded-2xl px-3 py-2">
            <div className="flex items-center gap-2">
              <span data-tone-ink=""><Timer size={15} aria-hidden="true" /></span>
              <span data-tone-ink="" className="text-xs font-extrabold">{dm.timer1}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold tabular-nums">{fmtSec(seconds)}</span>
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                aria-label={running ? dm.pause : dm.start}
                title={running ? dm.pause : dm.start}
                className="pressable grid size-7 place-items-center rounded-full bg-ink text-on-ink"
              >
                {running ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
              </button>
            </div>
          </div>
        ) : (
          <div className="kh-card space-y-1.5 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-ink">{dm.notes} ({notes.length})</span>
              <button
                type="button"
                data-tone="PB"
                onClick={() => setNotes((prev) => [dm.noteSample, ...prev.slice(0, 1)])}
                className="pressable rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink"
              >
                <span data-tone-ink="">{dm.quickNote}</span>
              </button>
            </div>
            <p className="truncate rounded-xl bg-inset px-2.5 py-1.5 text-xs font-medium text-muted">{notes[0]}</p>
          </div>
        )}

        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card p-1 shadow-sm">
            <button
              type="button"
              data-tone="DAILY"
              onClick={() => setWidget('notes')}
              aria-label={dm.notes}
              title={dm.notes}
              className="kh-dock-btn pressable !size-8"
            >
              <span data-tone-ink=""><NotebookPen size={14} aria-hidden="true" /></span>
            </button>
            <button
              type="button"
              data-tone="SR"
              onClick={() => setWidget('timer')}
              aria-label={dm.timer1}
              title={dm.timer1}
              className="kh-dock-btn pressable !size-8"
            >
              <span data-tone-ink=""><Timer size={14} aria-hidden="true" /></span>
            </button>
            <span data-tone="CORAL" className="kh-dock-btn !size-8 opacity-90" aria-hidden="true">
              <span data-tone-ink=""><Music size={14} aria-hidden="true" /></span>
            </span>
          </div>
        </div>
      </LandingSpotZone>
    </div>
  );
}

/* ============================================================================
   2. COACH — SCHEDULE & SHARING (Split Lanes · ±15m Shift · Link / A4 PDF)
   ============================================================================ */
export function CoachSchedulePreview({
  language,
  slide,
  onSlideChange,
}: {
  language: Language;
  slide: number;
  onSlideChange: (s: number) => void;
}) {
  const t = useLocale(language);
  const ld = t.installGuide.landing;
  const dm = ld.demo;

  const [shiftMin, setShiftMin] = useState(0);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const t1 = `${shiftClock('16:00', shiftMin)}–${shiftClock('16:30', shiftMin)}`;
  const t2 = `${shiftClock('16:30', shiftMin)}–${shiftClock('17:15', shiftMin)}`;

  return (
    <div className="flex min-h-[354px] flex-col justify-between gap-2.5">
      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={1}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-card px-3 py-1.5"
      >
        <div className="min-w-0">
          <div className="text-xs font-extrabold text-ink">Senior MAG</div>
          <div className="text-[0.6875rem] font-semibold text-muted">{dm.subgroupsLabel}</div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShiftMin((m) => Math.max(-30, m - 15))}
            className="kh-btn pressable !min-h-8 !px-2.5 !text-xs tabular-nums"
          >
            −15m
          </button>
          <button
            type="button"
            onClick={() => setShiftMin((m) => Math.min(60, m + 15))}
            className="kh-btn pressable !min-h-8 !px-2.5 !text-xs tabular-nums"
          >
            +15m
          </button>
        </div>
      </LandingSpotZone>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={0}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card space-y-2 p-2.5"
      >
        <div data-tone="COND" className="kh-tile flex items-center justify-between !rounded-2xl px-2.5 py-2">
          <span data-tone-ink="" className="flex items-center gap-1.5 text-xs font-extrabold">
            <Dumbbell size={13} aria-hidden="true" />
            <span>{dm.warmUp}</span>
          </span>
          <span className="text-xs font-bold tabular-nums opacity-80">{t1}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div data-tone="FX" className="kh-tile !rounded-2xl p-2.5">
            <div className="flex items-center justify-between">
              <span data-tone-ink=""><ApparatusIcon apparatus="FX" size={15} /></span>
              <span className="text-[0.6875rem] font-extrabold opacity-75">A</span>
            </div>
            <div data-tone-ink="" className="mt-1 truncate text-xs font-extrabold">{APPARATUS.FX.name[language]}</div>
            <div className="text-xs font-bold tabular-nums opacity-80">{t2}</div>
          </div>
          <div data-tone="PH" className="kh-tile !rounded-2xl p-2.5">
            <div className="flex items-center justify-between">
              <span data-tone-ink=""><ApparatusIcon apparatus="PH" size={15} /></span>
              <span className="text-[0.6875rem] font-extrabold opacity-75">B</span>
            </div>
            <div data-tone-ink="" className="mt-1 truncate text-xs font-extrabold">{APPARATUS.PH.name[language]}</div>
            <div className="text-xs font-bold tabular-nums opacity-80">{t2}</div>
          </div>
        </div>
      </LandingSpotZone>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={2}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="-m-1 space-y-1.5 p-1"
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-tone="FX"
            onClick={() => setShareNote(dm.shareLinkDone)}
            className="kh-tile pressable flex items-center gap-2 !rounded-2xl p-2.5 text-left"
          >
            <span data-tone-ink=""><Share2 size={14} aria-hidden="true" /></span>
            <span data-tone-ink="" className="truncate text-xs font-extrabold">{dm.shareLink}</span>
          </button>
          <button
            type="button"
            data-tone="SR"
            onClick={() => setShareNote(dm.exportPdfDone)}
            className="kh-tile pressable flex items-center gap-2 !rounded-2xl p-2.5 text-left"
          >
            <span data-tone-ink=""><FileText size={14} aria-hidden="true" /></span>
            <span data-tone-ink="" className="truncate text-xs font-extrabold">{dm.exportPdf}</span>
          </button>
        </div>
        {shareNote && (
          <p role="status" className="rounded-xl border border-line bg-card px-2.5 py-1.5 text-[0.6875rem] font-bold text-muted">
            {shareNote}
          </p>
        )}
      </LandingSpotZone>
    </div>
  );
}

/* ============================================================================
   3. COACH — FLOOR MUSIC (Queue · Waveform & Cue Marks · Start Beep)
   ============================================================================ */
export function CoachMusicPreview({
  language,
  slide,
  onSlideChange,
}: {
  language: Language;
  slide: number;
  onSlideChange: (s: number) => void;
}) {
  const t = useLocale(language);
  const ld = t.installGuide.landing;
  const dm = ld.demo;

  const tracks = [
    { name: 'Chloe Bennett', dur: '1:28' },
    { name: 'Maya Lin', dur: '1:24' },
    { name: 'Liam Carter', dur: '1:30' },
  ] as const;

  const [trackIdx, setTrackIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0.32);
  const [beep, setBeep] = useState(true);
  const [marks, setMarks] = useState<Array<{ id: number; pos: number }>>([
    { id: 1, pos: 0.18 },
    { id: 2, pos: 0.49 },
    { id: 3, pos: 0.78 },
  ]);
  const [activeMark, setActiveMark] = useState(1);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setPos((p) => (p > 0.94 ? 0.05 : +(p + 0.02).toFixed(2)));
    }, 600);
    return () => window.clearInterval(id);
  }, [playing]);

  const active = tracks[trackIdx];

  const addMark = () => {
    const nextId = marks.length + 1;
    setMarks((prev) => (prev.length >= 5 ? prev : [...prev, { id: nextId, pos }]));
    setActiveMark(nextId);
  };

  return (
    <div className="min-h-[354px] space-y-2.5">
      <div data-tone="CORAL" className="kh-tile space-y-2.5 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div data-tone-ink="" className="truncate text-[0.8125rem] font-extrabold">{active.name}</div>
            <div className="text-xs font-bold tabular-nums opacity-80">
              {fmtSec(Math.round(pos * 88))} / {active.dur}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? dm.pause : dm.start}
            title={playing ? dm.pause : dm.start}
            className="pressable grid size-8 shrink-0 place-items-center rounded-full bg-ink text-on-ink"
          >
            {playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
          </button>
        </div>

        <div className="kh-inner space-y-2 p-2.5">
          <LandingSpotZone
            slide={slide}
            pointCount={3}
            pointIndex={1}
            onSelectPoint={onSlideChange}
            pointAriaTemplate={ld.pointAria}
            className="-m-1 space-y-2 p-1"
          >
            <div className="flex h-10 items-end gap-[3px] pt-1">
              {beep && (
                <span data-tone="OK" className="grid h-full w-3 shrink-0 place-items-center rounded bg-tone text-[0.5625rem] font-extrabold text-tone-ink">
                  B
                </span>
              )}
              {WAVEFORM_BARS.map((h, i) => {
                const frac = i / (WAVEFORM_BARS.length - 1);
                const passed = frac <= pos;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setPos(frac)}
                    aria-label={fmtSec(Math.round(frac * 88))}
                    title={fmtSec(Math.round(frac * 88))}
                    data-tone={passed ? 'CORAL' : undefined}
                    className={cn(
                      'flex-1 rounded-full transition-colors',
                      passed ? 'bg-tone-accent' : 'bg-line',
                    )}
                    style={{ height: `${h}%` }}
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {marks.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => { setActiveMark(m.id); setPos(m.pos); }}
                  className={cn(
                    'pressable inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold tabular-nums',
                    activeMark === m.id ? 'bg-ink text-on-ink' : 'bg-inset text-ink',
                  )}
                >
                  <Flag size={10} aria-hidden="true" />
                  <span>M{m.id}</span>
                </button>
              ))}
              {marks.length < 5 && (
                <button
                  type="button"
                  data-tone="FX"
                  onClick={addMark}
                  className="pressable rounded-full bg-tone px-2 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink"
                >
                  <span data-tone-ink="">{dm.addMark}</span>
                </button>
              )}
            </div>
          </LandingSpotZone>

          <LandingSpotZone
            slide={slide}
            pointCount={3}
            pointIndex={2}
            onSelectPoint={onSlideChange}
            pointAriaTemplate={ld.pointAria}
            className="flex items-center justify-between border-t border-line px-1 pt-1.5"
          >
            <span className="text-xs font-bold text-muted">{dm.startBeep}</span>
            <button
              type="button"
              data-tone={beep ? 'OK' : undefined}
              aria-pressed={beep}
              onClick={() => setBeep((v) => !v)}
              className={cn(
                'pressable rounded-full px-2.5 py-0.5 text-xs font-extrabold',
                beep ? 'bg-tone text-tone-ink' : 'bg-inset text-muted',
              )}
            >
              <span data-tone-ink={beep ? '' : undefined}>{beep ? 'ON' : 'OFF'}</span>
            </button>
          </LandingSpotZone>
        </div>
      </div>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={0}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card space-y-1 p-2"
      >
        <div className="px-1.5 text-[0.6875rem] font-bold text-muted">{dm.queueHint}</div>
        {tracks.map((tr, i) => (
          <button
            key={tr.name}
            type="button"
            onClick={() => { setTrackIdx(i); setPos(0.06); }}
            className={cn(
              'flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors',
              i === trackIdx ? 'border border-line bg-inset font-extrabold text-ink' : 'font-semibold text-muted hover:text-ink',
            )}
          >
            <span className="truncate">{i + 1}. {tr.name}</span>
            <span className="shrink-0 font-bold tabular-nums">{tr.dur}</span>
          </button>
        ))}
      </LandingSpotZone>
    </div>
  );
}

/* ============================================================================
   4. COACH — GROUPS, ATTENDANCE GRID, INJURIES & HOURS
   ============================================================================ */
const ATT_GRID: readonly ('OK' | 'PB' | 'FAIL')[] = [
  'OK', 'OK', 'OK', 'PB', 'OK', 'OK', 'OK',
  'OK', 'FAIL', 'OK', 'OK', 'OK', 'OK', 'OK',
];

export function CoachGroupsPreview({
  language,
  slide,
  onSlideChange,
}: {
  language: Language;
  slide: number;
  onSlideChange: (s: number) => void;
}) {
  const t = useLocale(language);
  const ld = t.installGuide.landing;
  const dm = ld.demo;

  const [selectedDay, setSelectedDay] = useState(8);
  const selTone = ATT_GRID[selectedDay];
  const summaryText = selTone === 'OK'
    ? dm.daySummaryPresent
    : selTone === 'PB'
      ? dm.daySummaryLate
      : dm.daySummaryAbsent;

  return (
    <div className="min-h-[354px] space-y-2.5">
      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={0}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card space-y-2 p-2.5"
      >
        <div className="flex items-center justify-between text-xs">
          <span className="font-extrabold text-ink">Senior MAG · {dm.april}</span>
          <span className="font-extrabold tabular-nums text-ink">92% · 22/24</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {ATT_GRID.map((tone, i) => (
            <button
              key={i}
              type="button"
              data-tone={tone}
              aria-pressed={selectedDay === i}
              onClick={() => setSelectedDay(i)}
              className={cn(
                'pressable grid h-7 place-items-center rounded-lg bg-tone text-xs font-extrabold tabular-nums text-tone-ink',
                selectedDay === i && 'ring-2 ring-ink',
              )}
            >
              <span data-tone-ink="">{i + 1}</span>
            </button>
          ))}
        </div>
        <div className="text-right text-xs font-bold text-muted tabular-nums">
          {fmt(dm.dayLabel, { n: selectedDay + 1 })} · {summaryText}
        </div>
      </LandingSpotZone>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={1}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card flex items-center justify-between gap-2 px-3 py-2.5"
      >
        <div className="min-w-0">
          <div className="text-xs font-extrabold text-ink">Liam Carter</div>
          <div className="truncate text-xs font-medium text-muted">{dm.wristDetail}</div>
        </div>
        <span data-tone="FAIL" className="shrink-0 rounded-full bg-tone px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-tone-ink">
          <span data-tone-ink="">04 Apr →</span>
        </span>
      </LandingSpotZone>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={2}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card flex items-center justify-between gap-2 px-3 py-2.5"
      >
        <div>
          <div className="text-xs font-bold text-muted">{dm.coachedHours}</div>
          <div className="text-base font-extrabold tabular-nums text-ink">46h 30m</div>
        </div>
        <span data-tone="SR" className="rounded-full bg-tone px-2.5 py-1 text-xs font-extrabold text-tone-ink">
          <span data-tone-ink="">{dm.recurring}</span>
        </span>
      </LandingSpotZone>
    </div>
  );
}
