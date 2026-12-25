import { Check, Dumbbell, Link2, Moon, Pause, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { APPARATUS } from '../../data/apparatus';
import type { Apparatus, Discipline, Language } from '../../types';
import { cn } from '../../utils/cn';
import { useLocale } from '../../utils/useLocale';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { GymnasticsGripIcon } from '../common/GymnasticsGripIcon';
import { LandingSpotZone } from './LandingFeatureSection';

type DemoProgram = 'COP' | 'FGI_GOLD' | 'FGI_SILVER';

interface DemoElement {
  id: string;
  code: string;
  gr: number;
  letter: string;
  dv: number;
  en: string;
  it: string;
  dmt?: boolean;
}

const ROUTINE_POOL: Record<Discipline, readonly DemoElement[]> = {
  MAG: [
    { id: 'm1', code: 'I.2', gr: 1, letter: 'B', dv: 0.2, en: 'V-sit (2 s.)', it: 'Squadra gambe verticali' },
    { id: 'm2', code: 'II.14', gr: 2, letter: 'B', dv: 0.2, en: 'Salto forward straight', it: 'Salto avanti teso' },
    { id: 'm3', code: 'III.3', gr: 3, letter: 'C', dv: 0.3, en: 'Double back tucked', it: 'Doppio dietro raccolto' },
    { id: 'm4', code: 'III.4', gr: 3, letter: 'D', dv: 0.4, en: 'Double back 1/1 (DMT)', it: 'Doppio dietro 1 avv. (Usc.)', dmt: true },
    { id: 'm5', code: 'I.3', gr: 1, letter: 'C', dv: 0.3, en: 'Manna (2 s.)', it: 'Manna (2 s.)' },
  ],
  WAG: [
    { id: 'w1', code: '1.201', gr: 1, letter: 'B', dv: 0.2, en: 'Split leap (180°)', it: 'Enjambée (180°)' },
    { id: 'w2', code: '5.204', gr: 5, letter: 'B', dv: 0.2, en: 'Flic-flac step-out', it: 'Flic-flac smezzato' },
    { id: 'w3', code: '5.304', gr: 5, letter: 'C', dv: 0.3, en: 'Flic-flac 1/2 twist', it: 'Flic-flac 1/2 avv.' },
    { id: 'w4', code: '6.301', gr: 6, letter: 'C', dv: 0.3, en: 'Aerial 1½ twist (DMT)', it: 'Rovesciata 1½ (Usc.)', dmt: true },
    { id: 'w5', code: '3.302', gr: 3, letter: 'C', dv: 0.3, en: '1/1 turn attitude', it: '1 giro in attitude' },
  ],
};

const MAG_APS: readonly Apparatus[] = ['FX', 'PH', 'SR', 'VT', 'PB', 'HB'];
const WAG_APS: readonly Apparatus[] = ['VT', 'UB', 'BB', 'FX'];

const fmtSec = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function DisciplineSwitch({
  discipline,
  onChange,
  language,
}: {
  discipline: Discipline;
  onChange: (d: Discipline) => void;
  language: Language;
}) {
  const t = useLocale(language);
  return (
    <div role="group" aria-label={t.discipline.title} className="inline-flex rounded-full border border-line bg-card p-0.5">
      {(['MAG', 'WAG'] as const).map((d) => {
        const active = discipline === d;
        return (
          <button
            key={d}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(d)}
            className={cn(
              'rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold transition-colors',
              active ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink',
            )}
          >
            {t.discipline[d]}
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
   1. GYMNAST — DAILY TRAINING (Dock -> Quick Log Sheet -> Focus Timers)
   ============================================================================ */
export function GymnastTrainingPreview({
  language,
  discipline,
  onDisciplineChange,
  slide,
  onSlideChange,
}: {
  language: Language;
  discipline: Discipline;
  onDisciplineChange: (d: Discipline) => void;
  slide: number;
  onSlideChange: (s: number) => void;
}) {
  const t = useLocale(language);
  const ld = t.installGuide.landing;
  const dm = ld.demo;
  const aps = discipline === 'MAG' ? MAG_APS : WAG_APS;
  const isFull = slide >= 3;

  const [activeAp, setActiveAp] = useState<Apparatus>(() => (discipline === 'MAG' ? 'FX' : 'BB'));
  const [logKind, setLogKind] = useState<'r' | 's'>('r');
  const [rating, setRating] = useState(4);
  const [envComp, setEnvComp] = useState(true);
  const [fullSheetOpen, setFullSheetOpen] = useState(false);
  const [fullFocusOpen, setFullFocusOpen] = useState(false);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusSec, setFocusSec] = useState(42);
  const [focusCount, setFocusCount] = useState(7);
  const [attempts, setAttempts] = useState<Record<Discipline, Record<string, { r: boolean[]; s: boolean[] }>>>({
    MAG: {
      FX: { r: [true, true, false, true], s: [true, true, false] },
      PH: { r: [true, false], s: [true, true] },
      SR: { r: [true, true], s: [true] },
      VT: { r: [true, true, true], s: [true] },
      PB: { r: [true], s: [true, true] },
      HB: { r: [false, true], s: [true] },
    },
    WAG: {
      VT: { r: [true, true, true], s: [true] },
      UB: { r: [true, false, true], s: [true, true] },
      BB: { r: [true, true, false, true], s: [true, true] },
      FX: { r: [true, true], s: [true, false] },
    },
  });

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => setFocusSec((prev) => prev + 1), 1000);
    return () => window.clearInterval(id);
  }, [focusRunning]);

  const currentAp: Apparatus = aps.includes(activeAp) ? activeAp : aps[0];
  const entry = attempts[discipline][currentAp] ?? { r: [true], s: [true] };
  const list = entry[logKind];
  const okCount = list.filter(Boolean).length;

  const showSheet = slide === 1 || (isFull && fullSheetOpen);
  const showFocus = slide === 2 || (isFull && fullFocusOpen);

  const appendVerdict = (ok: boolean, kind: 'r' | 's' = logKind) => {
    setAttempts((prev) => ({
      ...prev,
      [discipline]: {
        ...prev[discipline],
        [currentAp]: {
          ...prev[discipline][currentAp],
          [kind]: [...prev[discipline][currentAp][kind], ok],
        },
      },
    }));
  };

  const handleDockTap = (ap: Apparatus) => {
    setActiveAp(ap);
    if (isFull) setFullSheetOpen(true);
    else onSlideChange(1);
  };

  const handleFocusToggle = () => {
    if (isFull) setFullFocusOpen((v) => !v);
    else onSlideChange(slide === 2 ? 0 : 2);
  };

  return (
    <div className="flex min-h-[354px] flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <LandingSpotZone
          slide={slide}
          pointCount={3}
          pointIndex={2}
          onSelectPoint={onSlideChange}
          pointAriaTemplate={ld.pointAria}
          className="-m-1 flex items-center gap-1.5 p-1"
        >
          <button
            type="button"
            onClick={handleFocusToggle}
            aria-label={dm.focusMode}
            title={dm.focusMode}
            className={cn(
              'kh-icon-btn pressable !size-8',
              showFocus && '!border-transparent !bg-ink !text-on-ink',
            )}
          >
            <GymnasticsGripIcon size={16} />
          </button>
          <span className="text-xs font-extrabold text-muted">{ld.todayLabel}</span>
        </LandingSpotZone>
        <DisciplineSwitch discipline={discipline} onChange={onDisciplineChange} language={language} />
      </div>

      {showFocus && (
        <LandingSpotZone
          slide={slide}
          pointCount={3}
          pointIndex={2}
          onSelectPoint={onSlideChange}
          pointAriaTemplate={ld.pointAria}
        >
          <div data-tone="COND" className="kh-tile space-y-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <span data-tone-ink="" className="text-xs font-extrabold uppercase tracking-wider">{dm.focusMode}</span>
              {isFull ? (
                <button
                  type="button"
                  onClick={() => setFullFocusOpen(false)}
                  aria-label={t.common.close}
                  title={t.common.close}
                  className="kh-mini-btn !size-6 text-tone-ink"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              ) : (
                <span className="text-[0.6875rem] font-bold opacity-80">{dm.stopwatch} · {dm.counter}</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="kh-inner flex flex-col justify-between gap-1.5 p-2.5">
                <div className="text-lg font-extrabold leading-none tabular-nums text-ink">{fmtSec(focusSec)}</div>
                <button
                  type="button"
                  onClick={() => setFocusRunning((r) => !r)}
                  className="kh-btn pressable"
                  data-variant="solid"
                  data-size="sm"
                >
                  {focusRunning ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
                  <span>{focusRunning ? dm.pause : dm.start}</span>
                </button>
              </div>
              <div className="kh-inner flex flex-col justify-between gap-1.5 p-2.5">
                <div className="text-lg font-extrabold leading-none tabular-nums text-ink">
                  {focusCount} <span className="text-xs font-bold text-muted">{dm.reps}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFocusCount((c) => c + 1)}
                  className="kh-btn pressable"
                  data-variant="tone"
                  data-tone="DAILY"
                  data-size="sm"
                >
                  <span data-tone-ink="">+1</span>
                </button>
              </div>
            </div>
          </div>
        </LandingSpotZone>
      )}

      {showSheet ? (
        <LandingSpotZone
          slide={slide}
          pointCount={3}
          pointIndex={1}
          onSelectPoint={onSlideChange}
          pointAriaTemplate={ld.pointAria}
        >
          <div className="kh-card space-y-2.5 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span data-tone={currentAp} className="grid size-7 shrink-0 place-items-center rounded-xl bg-tone text-tone-ink">
                  <span data-tone-ink=""><ApparatusIcon apparatus={currentAp} size={15} /></span>
                </span>
                <span className="truncate text-sm font-extrabold text-ink">{APPARATUS[currentAp].name[language]}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold tabular-nums text-muted">{okCount}/{list.length}</span>
                {isFull && (
                  <button
                    type="button"
                    onClick={() => setFullSheetOpen(false)}
                    aria-label={t.common.close}
                    title={t.common.close}
                    className="kh-mini-btn !size-6"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-full border border-line bg-inset p-0.5">
              {(['r', 's'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={logKind === k}
                  onClick={() => setLogKind(k)}
                  className={cn(
                    'rounded-full py-1 text-xs font-extrabold transition-colors',
                    logKind === k ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink',
                  )}
                >
                  {k === 'r' ? dm.routine : dm.skill}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-tone="OK"
                onClick={() => appendVerdict(true)}
                className="kh-verdict-lg pressable !min-h-12 !text-sm"
              >
                <span data-tone-ink=""><Check size={16} strokeWidth={2.8} aria-hidden="true" /></span>
                <span data-tone-ink="">{dm.nailed}</span>
              </button>
              <button
                type="button"
                data-tone="FAIL"
                onClick={() => appendVerdict(false)}
                className="kh-verdict-lg pressable !min-h-12 !text-sm"
              >
                <span data-tone-ink=""><X size={16} strokeWidth={2.6} aria-hidden="true" /></span>
                <span data-tone-ink="">{dm.missed}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {list.slice(-6).map((ok, i) => (
                  <span
                    key={`${i}-${ok ? '1' : '0'}`}
                    data-tone={ok ? 'OK' : 'FAIL'}
                    className="kh-mark !size-5 text-[0.6875rem] font-extrabold"
                  >
                    <span data-tone-ink="">{ok ? '✓' : '✗'}</span>
                  </span>
                ))}
              </div>
              <div role="group" aria-label={dm.execScore} className="flex shrink-0 items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    data-tone="PB"
                    aria-pressed={rating === n}
                    onClick={() => setRating(n)}
                    className={cn(
                      'size-6 rounded-full text-xs font-extrabold tabular-nums transition-colors',
                      rating === n ? 'bg-tone text-tone-ink' : 'bg-inset text-muted hover:text-ink',
                    )}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setEnvComp((v) => !v)}
                  className="ml-0.5 rounded-full border border-line bg-inset px-2 py-0.5 text-[0.6875rem] font-extrabold text-ink"
                >
                  {envComp ? dm.compSurface : dm.foamPit}
                </button>
              </div>
            </div>
          </div>
        </LandingSpotZone>
      ) : (!showFocus || isFull) ? (
        <LandingSpotZone
          slide={slide}
          pointCount={3}
          pointIndex={1}
          onSelectPoint={onSlideChange}
          pointAriaTemplate={ld.pointAria}
          className="space-y-2"
        >
          <div data-tone={currentAp} className="kh-tile space-y-2 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span data-tone-ink=""><ApparatusIcon apparatus={currentAp} size={17} /></span>
                <span data-tone-ink="" className="truncate text-[0.8125rem] font-extrabold">{APPARATUS[currentAp].name[language]}</span>
              </div>
              <span className="shrink-0 text-xs font-extrabold tabular-nums">
                {language === 'it' ? 'Es' : 'R'} {entry.r.filter(Boolean).length}/{entry.r.length}
              </span>
            </div>
            <div className="kh-inner flex items-center justify-between gap-2 px-2.5 py-2">
              <div className="flex items-center gap-1">
                {entry.r.slice(-5).map((ok, i) => (
                  <span key={`${i}-${ok ? '1' : '0'}`} data-tone={ok ? 'OK' : 'FAIL'} className="kh-mark !size-5 text-[0.6875rem] font-extrabold">
                    <span data-tone-ink="">{ok ? '✓' : '✗'}</span>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-tone="OK"
                  onClick={() => appendVerdict(true, 'r')}
                  aria-label={dm.nailed}
                  title={dm.nailed}
                  className="kh-verdict pressable !size-8"
                >
                  <span data-tone-ink=""><Check size={14} strokeWidth={2.8} aria-hidden="true" /></span>
                </button>
                <button
                  type="button"
                  data-tone="FAIL"
                  onClick={() => appendVerdict(false, 'r')}
                  aria-label={dm.missed}
                  title={dm.missed}
                  className="kh-verdict pressable !size-8"
                >
                  <span data-tone-ink=""><X size={14} strokeWidth={2.6} aria-hidden="true" /></span>
                </button>
              </div>
            </div>
          </div>

          {aps
            .filter((ap) => ap !== currentAp)
            .slice(0, isFull && showFocus ? 1 : 2)
            .map((ap) => {
              const row = attempts[discipline][ap] ?? { r: [], s: [] };
              return (
                <button
                  key={ap}
                  type="button"
                  data-tone={ap}
                  onClick={() => handleDockTap(ap)}
                  className="kh-tile pressable flex w-full items-center justify-between px-3 py-2 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span data-tone-ink=""><ApparatusIcon apparatus={ap} size={15} /></span>
                    <span data-tone-ink="" className="truncate text-xs font-extrabold">{APPARATUS[ap].name[language]}</span>
                  </div>
                  <span className="shrink-0 text-xs font-bold tabular-nums opacity-80">
                    {language === 'it' ? 'Es' : 'R'} {row.r.filter(Boolean).length}/{row.r.length}
                  </span>
                </button>
              );
            })}
        </LandingSpotZone>
      ) : null}

      {/* Floating Bottom Apparatus Dock */}
      <div className="flex justify-center pt-0.5">
        <LandingSpotZone
          slide={slide}
          pointCount={3}
          pointIndex={0}
          onSelectPoint={onSlideChange}
          pointAriaTemplate={ld.pointAria}
          className="!rounded-full"
        >
          <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card p-1.5 shadow-sm">
            {aps.map((ap) => (
              <button
                key={ap}
                type="button"
                data-tone={ap}
                onClick={() => handleDockTap(ap)}
                aria-label={APPARATUS[ap].name[language]}
                title={APPARATUS[ap].name[language]}
                className="kh-dock-btn pressable !size-9"
              >
                <span data-tone-ink=""><ApparatusIcon apparatus={ap} size={16} /></span>
              </button>
            ))}
          </div>
        </LandingSpotZone>
      </div>
    </div>
  );
}

/* ============================================================================
   2. GYMNAST — ROUTINES & AUTOMATIC D-SCORE (MAG & WAG · Program-aware)
   ============================================================================ */
export function GymnastDScorePreview({
  language,
  discipline,
  onDisciplineChange,
  slide,
  onSlideChange,
}: {
  language: Language;
  discipline: Discipline;
  onDisciplineChange: (d: Discipline) => void;
  slide: number;
  onSlideChange: (s: number) => void;
}) {
  const t = useLocale(language);
  const ld = t.installGuide.landing;
  const dm = ld.demo;
  const isMag = discipline === 'MAG';
  const ap: Apparatus = isMag ? 'FX' : 'BB';
  const pool = ROUTINE_POOL[discipline];

  const [program, setProgram] = useState<DemoProgram>('COP');
  const [selected, setSelected] = useState<Record<Discipline, string[]>>({
    MAG: ['m1', 'm2', 'm3', 'm4'],
    WAG: ['w1', 'w2', 'w3', 'w4'],
  });
  const [cvLinked, setCvLinked] = useState(true);

  const ids = selected[discipline];
  const els = ids.map((id) => pool.find((x) => x.id === id)).filter((x): x is DemoElement => Boolean(x));
  const rawDv = els.reduce((acc, el) => acc + el.dv, 0);
  const groups = new Set(els.map((e) => e.gr));
  const hasDmt = els.some((e) => e.dmt);

  const dv = program === 'FGI_SILVER' ? Math.min(rawDv, 1.0) : rawDv;
  const eg = program === 'FGI_SILVER'
    ? Math.min(groups.size, 3) * 0.5
    : Math.min(groups.size, 3) * 0.5 + (hasDmt ? 0.5 : 0);
  const cv = cvLinked && els.length >= 2
    ? (program === 'FGI_SILVER' ? 0.1 : program === 'FGI_GOLD' || !isMag ? 0.2 : 0.1)
    : 0;
  const total = (dv + eg + cv).toFixed(2);
  const groupKeys = isMag ? [1, 2, 3] : [1, 5, 6];

  const toggleEl = (id: string) => {
    setSelected((prev) => {
      const list = prev[discipline];
      if (list.includes(id) && list.length > 1) return { ...prev, [discipline]: list.filter((x) => x !== id) };
      if (!list.includes(id)) return { ...prev, [discipline]: [...list, id] };
      return prev;
    });
  };

  return (
    <div className="min-h-[354px] space-y-2.5">
      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={0}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="-m-1 space-y-2 p-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div role="group" aria-label={t.onboarding.regionalProgram} className="inline-flex rounded-full border border-line bg-card p-0.5">
            {([
              ['COP', dm.programCop],
              ['FGI_GOLD', dm.programFgiGold],
              ['FGI_SILVER', dm.programFgiSilver],
            ] as const).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                aria-pressed={program === id}
                onClick={() => setProgram(id)}
                className={cn(
                  'rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold transition-colors',
                  program === id ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink',
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
          <DisciplineSwitch discipline={discipline} onChange={onDisciplineChange} language={language} />
        </div>

        <div data-tone={ap} className="kh-tile space-y-2 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span data-tone-ink=""><ApparatusIcon apparatus={ap} size={18} /></span>
              <div className="min-w-0">
                <div data-tone-ink="" className="truncate text-xs font-extrabold">{APPARATUS[ap].name[language]}</div>
                <div className="text-[0.6875rem] font-bold tabular-nums opacity-80">
                  {t.dscore.dv} {dv.toFixed(2)} · {isMag ? t.dscore.eg : t.dscore.cr} {eg.toFixed(2)}
                  {cv > 0 ? ` · ${t.dscore.cv} +${cv.toFixed(2)}` : ''}
                </div>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[0.6875rem] font-bold leading-none opacity-75">{dm.dScore}</div>
              <div data-tone-ink="" className="text-2xl font-extrabold leading-tight tabular-nums">{total}</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {groupKeys.map((g, idx) => {
              const met = groups.has(g);
              return (
                <span
                  key={g}
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold tabular-nums',
                    met ? 'bg-ink text-on-ink' : 'bg-card/55 text-tone-ink',
                  )}
                >
                  {met ? '✓ ' : ''}{(['I', 'II', 'III'] as const)[idx]}
                </span>
              );
            })}
          </div>
        </div>
      </LandingSpotZone>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={1}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card space-y-1 p-2"
      >
        {pool.map((el, idx) => {
          const added = ids.includes(el.id);
          return (
            <div key={el.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleEl(el.id)}
                className={cn(
                  'pressable flex w-full items-center justify-between gap-2 rounded-xl border px-2 py-1.5 text-left transition-opacity',
                  added ? 'border-line bg-inset' : 'border-transparent bg-inset/50 opacity-55',
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span data-tone={ap} className="grid size-6 shrink-0 place-items-center rounded-lg bg-tone text-xs font-extrabold text-tone-ink">
                    <span data-tone-ink="">{el.letter}</span>
                  </span>
                  <span className="truncate text-xs font-extrabold text-ink">{language === 'it' ? el.it : el.en}</span>
                </div>
                <span
                  data-tone={added ? 'OK' : undefined}
                  className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold',
                    added ? 'bg-tone text-tone-ink' : 'bg-card text-muted',
                  )}
                >
                  {added ? '✓' : '+'}
                </span>
              </button>

              {idx === 1 && (
                <LandingSpotZone
                  slide={slide}
                  pointCount={3}
                  pointIndex={2}
                  onSelectPoint={onSlideChange}
                  pointAriaTemplate={ld.pointAria}
                  className="flex justify-center !rounded-full py-0.5"
                >
                  <button
                    type="button"
                    data-tone={cvLinked ? 'OK' : undefined}
                    onClick={() => setCvLinked((v) => !v)}
                    className={cn(
                      'pressable inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold',
                      cvLinked ? 'bg-tone text-tone-ink' : 'border border-line bg-inset text-muted',
                    )}
                  >
                    <Link2 size={12} aria-hidden="true" />
                    <span data-tone-ink={cvLinked ? '' : undefined}>
                      {cvLinked ? `${t.dscore.cv} +${(program === 'FGI_SILVER' ? 0.1 : program === 'FGI_GOLD' || !isMag ? 0.2 : 0.1).toFixed(1)}` : dm.linkNext}
                    </span>
                  </button>
                </LandingSpotZone>
              )}
            </div>
          );
        })}
      </LandingSpotZone>
    </div>
  );
}

/* ============================================================================
   3. GYMNAST — WEEKLY PLAN & PHYSICAL PREP
   ============================================================================ */
export function GymnastPlanPrepPreview({
  language,
  discipline,
  slide,
  onSlideChange,
}: {
  language: Language;
  discipline: Discipline;
  slide: number;
  onSlideChange: (s: number) => void;
}) {
  const t = useLocale(language);
  const ld = t.installGuide.landing;
  const dm = ld.demo;
  const isMag = discipline === 'MAG';

  const [restDays, setRestDays] = useState<Record<'mon' | 'tue' | 'wed', boolean>>({ mon: false, tue: false, wed: true });
  const [prepSets, setPrepSets] = useState<boolean[]>([true, true, false]);
  const [restRunning, setRestRunning] = useState(false);
  const [restSec, setRestSec] = useState(45);

  useEffect(() => {
    if (!restRunning) return;
    const id = window.setInterval(() => {
      setRestSec((prev) => (prev > 1 ? prev - 1 : 45));
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRunning]);

  const rows: Array<{ key: 'mon' | 'tue' | 'wed'; label: string; blocks: Array<Apparatus | 'COND'> }> = [
    { key: 'mon', label: t.plan.weekdaysShort.mon, blocks: isMag ? ['FX', 'PH', 'COND'] : ['VT', 'UB', 'COND'] },
    { key: 'tue', label: t.plan.weekdaysShort.tue, blocks: isMag ? ['SR', 'VT', 'PB'] : ['BB', 'FX'] },
    { key: 'wed', label: t.plan.weekdaysShort.wed, blocks: isMag ? ['FX', 'HB', 'COND'] : ['UB', 'BB', 'COND'] },
  ];

  return (
    <div className="min-h-[354px] space-y-2.5">
      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={0}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card space-y-1.5 p-2.5"
      >
        {rows.map((row) => {
          const rest = restDays[row.key];
          return (
            <div
              key={row.key}
              data-tone={rest ? 'SR' : undefined}
              className={cn(
                'flex items-center justify-between gap-2 rounded-2xl px-2.5 py-2 transition-colors',
                rest ? 'bg-tone text-tone-ink' : 'border border-line bg-inset text-ink',
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="w-8 shrink-0 text-xs font-extrabold">{row.label}</span>
                {rest ? (
                  <span data-tone-ink="" className="truncate text-xs font-extrabold">{dm.restDay}</span>
                ) : (
                  <div className="flex items-center gap-1">
                    {row.blocks.map((b) => (
                      <span key={b} data-tone={b} className="grid size-6 place-items-center rounded-lg bg-tone text-tone-ink">
                        <span data-tone-ink="">
                          {b === 'COND' ? <Dumbbell size={12} aria-hidden="true" /> : <ApparatusIcon apparatus={b} size={13} />}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setRestDays((prev) => ({ ...prev, [row.key]: !prev[row.key] }))}
                className={cn(
                  'pressable inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold',
                  rest ? 'bg-ink text-on-ink' : 'bg-card text-muted hover:text-ink',
                )}
              >
                <Moon size={11} aria-hidden="true" />
                <span>{dm.restShort}</span>
              </button>
            </div>
          );
        })}
      </LandingSpotZone>

      <div data-tone="COND" className="kh-tile space-y-2 p-3">
        <div className="flex items-center justify-between gap-2">
          <span data-tone-ink="" className="flex items-center gap-1.5 text-xs font-extrabold">
            <Dumbbell size={14} aria-hidden="true" />
            <span>{dm.prepName}</span>
          </span>
          <span className="text-xs font-extrabold tabular-nums">{prepSets.filter(Boolean).length}/3</span>
        </div>

        <LandingSpotZone
          slide={slide}
          pointCount={3}
          pointIndex={1}
          onSelectPoint={onSlideChange}
          pointAriaTemplate={ld.pointAria}
          className="kh-inner flex items-center justify-between px-2.5 py-2"
        >
          <span className="text-xs font-extrabold text-ink">{dm.setsReps}</span>
          <div className="flex items-center gap-1.5">
            {prepSets.map((done, i) => (
              <button
                key={i}
                type="button"
                data-tone={done ? 'OK' : undefined}
                aria-pressed={done}
                onClick={() => setPrepSets((prev) => prev.map((v, idx) => (idx === i ? !v : v)))}
                className={cn(
                  'pressable grid size-7 place-items-center rounded-full text-xs font-extrabold tabular-nums',
                  done ? 'bg-tone text-tone-ink' : 'bg-inset text-muted',
                )}
              >
                {done ? '✓' : i + 1}
              </button>
            ))}
          </div>
        </LandingSpotZone>

        <LandingSpotZone
          slide={slide}
          pointCount={3}
          pointIndex={2}
          onSelectPoint={onSlideChange}
          pointAriaTemplate={ld.pointAria}
          className="kh-inner flex items-center justify-between px-2.5 py-2"
        >
          <span className="text-xs font-extrabold tabular-nums text-ink">{dm.restTimer} · {fmtSec(restSec)}</span>
          <button
            type="button"
            onClick={() => setRestRunning((r) => !r)}
            className="kh-btn pressable"
            data-variant="solid"
            data-size="sm"
          >
            {restRunning ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
            <span>{restRunning ? dm.pause : dm.start}</span>
          </button>
        </LandingSpotZone>
      </div>
    </div>
  );
}

/* ============================================================================
   4. GYMNAST — COMPETITIONS & STATS
   ============================================================================ */
export function GymnastCompStatsPreview({
  language,
  discipline,
  slide,
  onSlideChange,
}: {
  language: Language;
  discipline: Discipline;
  slide: number;
  onSlideChange: (s: number) => void;
}) {
  const t = useLocale(language);
  const ld = t.installGuide.landing;
  const dm = ld.demo;
  const isMag = discipline === 'MAG';

  const events: Array<{ ap: Apparatus; d: number; e: number }> = isMag
    ? [{ ap: 'FX', d: 4.6, e: 8.5 }, { ap: 'PH', d: 4.2, e: 8.1 }, { ap: 'SR', d: 4.4, e: 8.35 }, { ap: 'VT', d: 4.4, e: 8.8 }]
    : [{ ap: 'VT', d: 4.2, e: 8.75 }, { ap: 'UB', d: 4.5, e: 8.2 }, { ap: 'BB', d: 4.7, e: 8.15 }, { ap: 'FX', d: 4.4, e: 8.45 }];

  const [selectedAp, setSelectedAp] = useState<Apparatus>('FX');
  const [credited, setCredited] = useState(true);
  const [period, setPeriod] = useState<'week' | 'month'>('week');

  const activeEv = events.find((ev) => ev.ap === selectedAp) ?? events[0];
  const effD = credited ? activeEv.d : +(activeEv.d - 0.3).toFixed(2);
  const effFinal = (effD + activeEv.e).toFixed(2);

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
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-extrabold text-ink">{dm.meetName}</span>
          <span className="text-xs font-bold tabular-nums text-muted">
            D {effD.toFixed(2)} · E {activeEv.e.toFixed(2)} · <strong className="text-ink">{effFinal}</strong>
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {events.map((ev) => {
            const sel = ev.ap === activeEv.ap;
            const score = (sel ? Number(effFinal) : ev.d + ev.e).toFixed(2);
            return (
              <button
                key={ev.ap}
                type="button"
                data-tone={ev.ap}
                aria-pressed={sel}
                onClick={() => setSelectedAp(ev.ap)}
                className={cn(
                  'kh-tile pressable !rounded-2xl p-2 text-left',
                  sel && 'ring-2 ring-ink',
                )}
              >
                <span data-tone-ink=""><ApparatusIcon apparatus={ev.ap} size={14} /></span>
                <div className="mt-1 text-xs font-extrabold tabular-nums">{score}</div>
              </button>
            );
          })}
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
        <span className="truncate text-xs font-extrabold text-ink">{dm.doubleBack}</span>
        <button
          type="button"
          data-tone={credited ? 'OK' : 'FAIL'}
          onClick={() => setCredited((v) => !v)}
          className="pressable shrink-0 rounded-full bg-tone px-2.5 py-1 text-xs font-extrabold text-tone-ink"
        >
          <span data-tone-ink="">{credited ? dm.credited : dm.notRecognized}</span>
        </button>
      </LandingSpotZone>

      <LandingSpotZone
        slide={slide}
        pointCount={3}
        pointIndex={2}
        onSelectPoint={onSlideChange}
        pointAriaTemplate={ld.pointAria}
        className="kh-card space-y-2 p-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-xs font-extrabold text-muted">{dm.routinesPct}</span>
            <span className="text-base font-extrabold text-ink">{period === 'week' ? '80%' : '74%'}</span>
            <span data-tone="OK" className="rounded-full bg-tone px-1.5 py-0.5 text-[0.6875rem] font-extrabold text-tone-ink">
              <span data-tone-ink="">{period === 'week' ? '+6%' : '+11%'}</span>
            </span>
          </div>
          <div className="inline-flex rounded-full border border-line bg-inset p-0.5">
            {(['week', 'month'] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={period === p}
                onClick={() => setPeriod(p)}
                className={cn(
                  'rounded-full px-2 py-0.5 text-[0.6875rem] font-extrabold transition-colors',
                  period === p ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink',
                )}
              >
                {p === 'week' ? dm.week : dm.month}
              </button>
            ))}
          </div>
        </div>
        <svg viewBox="0 0 260 44" className="h-11 w-full overflow-visible text-ok-accent" aria-hidden="true">
          <path
            d={period === 'week' ? 'M 8 34 L 58 26 L 108 30 L 158 16 L 208 14 L 252 8' : 'M 8 38 L 58 32 L 108 24 L 158 22 L 208 14 L 252 10'}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </LandingSpotZone>
    </div>
  );
}
