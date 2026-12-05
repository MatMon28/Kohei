import { Check, Hash, Maximize2, Minus, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import { FocusWidgetHeader } from '../../focus/FocusWidgetHeader';

export function CoachCounterCard() {
  const { t } = useApp();
  const {
    sizes,
    setWidgetSize,
    counter,
    closeWidget,
    incrementCounter,
    resetCounter,
    setCounterNote,
    saveAndNewCounter,
  } = useCoachWidgets();

  const size = sizes.counter ?? 'STRIP';
  const [savingNote, setSavingNote] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
  }, []);

  const confirmSave = () => {
    if (counter.count <= 0) return;
    saveAndNewCounter(counter.note);
    setSavingNote(false);
    setJustSaved(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setJustSaved(false), 1600);
  };

  if (size === 'STRIP') {
    return (
      <section data-tone="DAILY" data-coach-widget="counter" className="kh-tile flex items-center gap-2 px-2.5 py-1.5">
        <span className="grid size-7 flex-none place-items-center" data-tone-ink>
          <Hash size={16} />
        </span>

        <button
          type="button"
          onClick={() => incrementCounter(1)}
          className="kh-btn pressable flex-1 !min-h-9 justify-between !px-3"
          aria-label={`${t.focus.counterTapPlusOne} (${counter.count})`}
        >
          <span className="text-xs font-extrabold uppercase tracking-[0.05em] opacity-80">+1</span>
          <span className="text-xl font-extrabold tabular-nums">{counter.count}</span>
        </button>

        <button
          type="button"
          className="kh-tile-btn pressable !size-8"
          onClick={() => incrementCounter(-1)}
          disabled={counter.count <= 0}
          aria-label={t.focus.minusOne}
          title={t.focus.minusOne}
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          className="kh-tile-btn pressable !size-8"
          onClick={resetCounter}
          disabled={counter.count <= 0}
          aria-label={t.focus.reset}
          title={t.focus.reset}
        >
          <RotateCcw size={14} />
        </button>
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={() => setWidgetSize('counter', 'HALF')}
          aria-label={t.focus.layoutHalf}
          title={t.focus.layoutHalf}
        >
          <Maximize2 size={13} />
        </button>
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={() => closeWidget('counter')}
          aria-label={t.common.close}
          title={t.common.close}
        >
          <X size={14} />
        </button>
      </section>
    );
  }

  return (
    <section
      data-tone="DAILY"
      data-coach-widget="counter"
      className={size === 'FULL' ? 'kh-tile flex min-h-[55dvh] flex-col overflow-hidden' : 'kh-tile overflow-hidden'}
    >
      <FocusWidgetHeader
        title={t.focus.counterTitle}
        icon={<Hash size={16} />}
        size={size}
        onSizeChange={(next) => setWidgetSize('counter', next)}
        onClose={() => closeWidget('counter')}
      />

      <div className="flex flex-1 flex-col justify-between space-y-2.5 px-3 pb-3">
        <button
          type="button"
          onClick={() => incrementCounter(1)}
          aria-label={`${t.focus.counterTapPlusOne} (${counter.count})`}
          className={`kh-inner pressable flex w-full flex-col items-center justify-center text-center ${size === 'FULL' ? 'flex-1 py-8' : 'py-5'}`}
        >
          <span className={`${size === 'FULL' ? 'text-6xl' : 'text-4xl'} font-extrabold tabular-nums`} data-tone-ink>
            {counter.count}
          </span>
          <span className="mt-1 text-xs font-bold uppercase tracking-[0.06em] text-muted">{t.focus.counterTapPlusOne}</span>
        </button>

        <div className="flex gap-2">
          <button
            type="button"
            className="kh-btn pressable"
            onClick={() => incrementCounter(-1)}
            disabled={counter.count <= 0}
            aria-label={t.focus.minusOne}
          >
            <Minus size={16} />
          </button>
          <button
            type="button"
            className="kh-btn pressable"
            onClick={resetCounter}
            disabled={counter.count <= 0}
            aria-label={t.focus.reset}
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-on-tile="true"
            disabled={counter.count <= 0}
            onClick={() => setSavingNote((v) => !v)}
          >
            {justSaved ? <Check size={16} /> : <Save size={16} />}
            <span>{t.common.save}</span>
          </button>
        </div>

        {savingNote && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              className="kh-input !min-h-9 flex-1 !text-xs"
              value={counter.note}
              onChange={(e) => setCounterNote(e.target.value)}
              placeholder={t.focus.counterNotePlaceholder}
            />
            <button type="button" className="kh-btn pressable" data-size="sm" data-on-tile="true" onClick={confirmSave}>
              <Check size={14} /> {t.common.save}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
