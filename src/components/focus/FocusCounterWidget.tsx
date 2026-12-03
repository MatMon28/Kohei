import { Check, Hash, Minus, Plus, RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import type { FocusToolSize } from '../../storage/focusSession';
import { cn } from '../../utils/cn';
import { FocusWidgetHeader } from './FocusWidgetHeader';

export function FocusCounterWidget({
  size,
  coexistCompact = false,
}: {
  size: FocusToolSize;
  coexistCompact?: boolean;
}) {
  const { t } = useApp();
  const {
    session,
    closeTool,
    setToolSize,
    incrementCounter,
    resetCounter,
    setCounterNote,
    saveAndNewCounter,
  } = useFocus();

  const [savingNote, setSavingNote] = useState(false);
  const { count, note } = session.counter;
  const isStrip = size === 'STRIP';
  const isFull = size === 'FULL' && !coexistCompact;

  const confirmSave = () => {
    saveAndNewCounter(note);
    setSavingNote(false);
  };

  // ---- STRIP VIEW ----
  if (isStrip) {
    return (
      <section data-tone="DAILY" data-focus-widget="counter" className="kh-tile flex flex-col gap-1.5 px-2.5 py-1.5">
        <div className="flex items-center gap-2">
          <span className="grid size-7 flex-none place-items-center" data-tone-ink>
            <Hash size={16} />
          </span>

          <button
            type="button"
            onClick={() => incrementCounter(1)}
            className="kh-btn pressable flex-1 !min-h-9 justify-between !px-3"
            data-variant="tone"
            data-tone="DAILY"
            aria-label={`${t.focus.counterTapPlusOne} (${count})`}
          >
            <span className="text-xs font-extrabold uppercase tracking-[0.05em] opacity-80">+1</span>
            <span className="text-xl font-extrabold tabular-nums" data-tone-ink>
              {count}
            </span>
          </button>

          <button
            type="button"
            className="kh-mini-btn pressable !size-8"
            onClick={() => incrementCounter(-1)}
            disabled={count <= 0}
            aria-label={t.focus.minusOne}
            title={t.focus.minusOne}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable !size-8"
            onClick={resetCounter}
            disabled={count <= 0}
            aria-label={t.focus.reset}
            title={t.focus.reset}
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            className="kh-btn pressable !min-h-8 !px-2.5 !text-xs"
            data-variant="solid"
            onClick={() => setSavingNote((v) => !v)}
          >
            <Save size={13} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            onClick={() => setToolSize('counter', 'HALF')}
            aria-label={t.focus.layoutHalf}
            title={t.focus.layoutHalf}
          >
            <SlidersHorizontal size={13} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable !size-7"
            onClick={() => closeTool('counter')}
            aria-label={t.common.close}
            title={t.common.close}
          >
            <X size={14} />
          </button>
        </div>

        {savingNote && (
          <div className="flex items-center gap-1.5 pt-0.5">
            <input
              type="text"
              className="kh-input !min-h-8 flex-1 !text-xs"
              value={note}
              onChange={(e) => setCounterNote(e.target.value)}
              placeholder={t.focus.counterNotePlaceholder}
            />
            <button type="button" className="kh-btn pressable !min-h-8 !px-2.5 !text-xs" data-variant="solid" onClick={confirmSave}>
              <Check size={13} /> {t.common.save}
            </button>
            <button type="button" className="kh-mini-btn pressable !size-8" onClick={() => setSavingNote(false)} aria-label={t.common.cancel}>
              <X size={13} />
            </button>
          </div>
        )}
      </section>
    );
  }

  // ---- HALF / FULL / COEXIST COMPACT VIEW ----
  return (
    <section data-tone="DAILY" data-focus-widget="counter" className="kh-tile flex h-full min-h-0 flex-col overflow-hidden">
      <FocusWidgetHeader
        title={t.focus.counterTitle}
        icon={<Hash size={15} />}
        size={size}
        onSizeChange={(next) => setToolSize('counter', next)}
        onClose={() => closeTool('counter')}
        compact={coexistCompact}
      />

      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col',
          coexistCompact ? 'gap-1.5 px-2.5 pb-2.5' : isFull ? 'gap-4 px-4 pb-5' : 'gap-2.5 px-3 pb-3',
        )}
      >
        {/* Big +1 Tap Zone */}
        <button
          type="button"
          onClick={() => incrementCounter(1)}
          aria-label={`${t.focus.counterTapPlusOne} (${count})`}
          className={cn(
            'kh-inner pressable flex min-h-0 flex-1 flex-col items-center justify-center border border-line text-center transition-transform active:scale-[0.985]',
            coexistCompact ? 'py-2' : isFull ? 'py-8' : 'py-3',
          )}
        >
          <span
            data-tone-ink
            className={cn(
              'font-extrabold tabular-nums tracking-tight leading-none select-none',
              coexistCompact ? 'text-4xl' : isFull ? 'text-7xl sm:text-8xl' : 'text-5xl sm:text-6xl',
            )}
          >
            {count}
          </span>
          <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
            <Plus size={13} strokeWidth={3} /> {t.focus.counterTapHint}
          </span>
        </button>

        {/* Save & New Note Prompt OR Action Row */}
        {savingNote ? (
          <div className="kh-inner flex flex-none flex-wrap items-center gap-1.5 p-2">
            <input
              type="text"
              className="kh-input !min-h-9 min-w-[8rem] flex-1 !text-sm"
              value={note}
              onChange={(e) => setCounterNote(e.target.value)}
              placeholder={t.focus.counterNotePlaceholder}
              autoFocus
            />
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => setSavingNote(false)}>
              {t.common.cancel}
            </button>
            <button type="button" className="kh-btn pressable" data-size="sm" data-variant="solid" onClick={confirmSave}>
              <Check size={14} /> {t.focus.confirmSaveCounter}
            </button>
          </div>
        ) : (
          <div className="flex flex-none items-center gap-2">
            <button
              type="button"
              onClick={() => incrementCounter(-1)}
              disabled={count <= 0}
              className={cn(
                'kh-btn pressable',
                isFull ? '!min-h-12 !px-5 text-base' : coexistCompact ? '!min-h-9 !px-3 text-xs' : '!min-h-10 !px-3.5 text-sm',
              )}
              aria-label={t.focus.minusOne}
            >
              <Minus size={15} /> 1
            </button>
            <button
              type="button"
              onClick={resetCounter}
              disabled={count <= 0}
              className={cn(
                'kh-btn pressable',
                isFull ? '!min-h-12 !px-4 text-base' : coexistCompact ? '!min-h-9 !px-2.5 text-xs' : '!min-h-10 !px-3 text-sm',
              )}
              aria-label={t.focus.reset}
              title={t.focus.reset}
            >
              <RotateCcw size={15} />
              {!coexistCompact && t.focus.reset}
            </button>
            <button
              type="button"
              data-variant="solid"
              onClick={() => setSavingNote(true)}
              className={cn(
                'kh-btn pressable flex-1 font-extrabold',
                isFull ? '!min-h-12 text-base' : coexistCompact ? '!min-h-9 !px-2 text-xs' : '!min-h-10 text-sm',
              )}
            >
              <Save size={15} />
              {t.focus.saveAndNew}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
