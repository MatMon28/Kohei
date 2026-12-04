import { Check, ChevronDown, Hash, Minus, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { useCoachWidgets } from '../../../context/CoachWidgetsContext';
import { cn } from '../../../utils/cn';
import { Collapse } from '../../common/Collapse';

export function CoachCounterCard() {
  const { t } = useApp();
  const {
    counter,
    closeWidget,
    incrementCounter,
    resetCounter,
    setCounterNote,
    saveAndNewCounter,
  } = useCoachWidgets();

  const [collapsed, setCollapsed] = useState(false);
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

  return (
    <section data-tone="DAILY" data-coach-widget="counter" className="kh-tile overflow-hidden">
      <div className="flex items-center gap-1.5 px-3 py-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          aria-expanded={!collapsed}
        >
          <span className="grid size-7 flex-none place-items-center" data-tone-ink>
            <Hash size={16} />
          </span>
          <span className="truncate text-xs font-extrabold uppercase tracking-[0.06em]" data-tone-ink>
            {t.focus.counterTitle}
          </span>
          {collapsed && (
            <span className="ml-auto font-extrabold tabular-nums text-sm" data-tone-ink>
              {counter.count}
            </span>
          )}
          <ChevronDown size={15} className={cn('flex-none text-muted transition-transform', !collapsed && 'rotate-180')} />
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
      </div>

      <Collapse open={!collapsed}>
        <div className="space-y-2.5 px-3 pb-3">
          <button
            type="button"
            onClick={() => incrementCounter(1)}
            aria-label={`${t.focus.counterTapPlusOne} (${counter.count})`}
            className="kh-inner pressable flex w-full flex-col items-center justify-center py-5 text-center"
          >
            <span className="text-4xl font-extrabold tabular-nums" data-tone-ink>{counter.count}</span>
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
      </Collapse>
    </section>
  );
}
