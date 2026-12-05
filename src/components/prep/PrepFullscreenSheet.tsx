import { Check, SkipForward, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import type { PrepCircuitConfig, PrepExerciseItem, PrepIconId, PrepPlanMode, PrepTabataConfig } from '../../types';
import { cn } from '../../utils/cn';
import type { FlexibleTabataBlockTarget } from '../../utils/focusTimers';
import {
  computePrepCompletionPct,
  formatPrepDurationSeconds,
  formatPrepSet,
  formatPrepSetOutcome,
  isPrepSetMarked,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { PrepIcon } from '../common/PrepIcon';
import { PrepSetRunner } from './PrepSetRunner';

export interface PrepFullscreenItem extends PrepExerciseItem {
  done?: boolean;
}

interface PrepFullscreenSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon: PrepIconId;
  tone: string;
  mode: PrepPlanMode;
  items: PrepFullscreenItem[];
  tabata?: PrepTabataConfig;
  circuit?: PrepCircuitConfig;
  notes?: string;
  /** When provided, items render interactive checkboxes (used for planned Prep blocks in Training). */
  onToggleItem?: (itemId: string) => void;
  /** When provided on SETS_REPS, renders interactive PrepSetRunner. */
  onUpdateItems?: (nextItems: PrepFullscreenItem[]) => void;
  sourceKey?: string;
  blockTarget?: FlexibleTabataBlockTarget;
  allDone?: boolean;
}

/**
 * Full-screen (`100dvh`) expanded view for Prep plans, Prep logs, and planned Prep blocks.
 * Gives long exercise/task lists generous vertical breathing room without nested scrollbars.
 */
export function PrepFullscreenSheet({
  open,
  onClose,
  title,
  subtitle,
  icon,
  tone,
  mode,
  items,
  tabata,
  circuit,
  notes,
  onToggleItem,
  onUpdateItems,
  sourceKey,
  blockTarget,
  allDone = false,
}: PrepFullscreenSheetProps) {
  const { isCoach, t } = useApp();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-no-swipe
      className="fixed inset-0 z-[70] flex h-[100dvh] w-full flex-col bg-canvas text-ink"
    >
      <header className="flex flex-none items-center gap-3 border-b border-line bg-card px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span data-tone={tone} className="grid size-9 flex-none place-items-center rounded-xl bg-tone text-tone-ink" data-tone-ink>
          <PrepIcon id={icon} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-extrabold leading-tight">{title}</h2>
          {subtitle && (
            <p className="truncate text-xs font-semibold text-muted tabular-nums">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="kh-icon-btn pressable"
          aria-label={t.common.close}
          title={t.common.close}
        >
          <X size={20} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-2xl space-y-3">
          {mode === 'TABATA' && tabata && (
            <div className="flex flex-wrap gap-1.5 text-xs font-bold tabular-nums">
              <span className="kh-tag" data-tone={tone}>{tabata.workSeconds}s / {tabata.restSeconds}s</span>
              <span className="kh-tag" data-tone={tone}>{tabata.rounds} {t.prep.rounds}</span>
              {tabata.restBetweenRoundsSeconds ? (
                <span className="kh-tag" data-tone="NEUTRAL">{tabata.restBetweenRoundsSeconds}s</span>
              ) : null}
            </div>
          )}

          {mode === 'CIRCUIT' && circuit && (
            <div className="flex flex-wrap gap-1.5 text-xs font-bold tabular-nums">
              <span className="kh-tag" data-tone={tone}>{circuit.rounds} {t.prep.rounds}</span>
              {circuit.restBetweenRoundsSeconds ? (
                <span className="kh-tag" data-tone="NEUTRAL">{circuit.restBetweenRoundsSeconds}s</span>
              ) : null}
            </div>
          )}

          {mode === 'SETS_REPS' && !isCoach && onUpdateItems && items.some((it) => (it.sets?.length ?? 0) > 0) ? (
            <PrepSetRunner
              items={items}
              onChange={onUpdateItems}
              tone={tone}
              sourceKey={sourceKey ?? 'fullscreen-prep'}
              blockTarget={blockTarget}
            />
          ) : items.length > 0 ? (
            <div className="space-y-2.5">
              {(() => {
                const pct = computePrepCompletionPct(items);
                return pct !== undefined ? (
                  <div className="flex items-center">
                    <span className="kh-tag tabular-nums font-extrabold" data-tone={pct >= 80 ? 'OK' : tone}>
                      {fmt(t.prep.completionPct, { n: pct })}
                    </span>
                  </div>
                ) : null;
              })()}
              <ul className="space-y-2.5">
                {items.map((item, idx) => {
                  const checked = Boolean(item.done || allDone);
                  const meta = [
                    item.reps ? `${item.reps} ${t.prep.repsShort}` : null,
                    item.durationSeconds ? formatPrepDurationSeconds(item.durationSeconds) : null,
                    item.restSeconds ? `${t.prep.rest} ${item.restSeconds}s` : null,
                    item.restAfterExerciseSeconds ? `${t.prep.restAfterExercise} ${item.restAfterExerciseSeconds}s` : null,
                  ].filter(Boolean).join(' · ');

                  const body = (
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className={cn('min-w-0 flex-1 break-words whitespace-normal text-sm font-bold leading-snug', onToggleItem && checked && 'line-through opacity-65')}>
                          <span className="mr-1.5 text-xs font-extrabold text-muted tabular-nums">{idx + 1}.</span>
                          {item.name}
                        </span>
                        {meta && (
                          <span className="text-xs font-semibold text-muted tabular-nums">{meta}</span>
                        )}
                      </div>
                      {item.sets && item.sets.length > 0 && (
                        <div className="space-y-1">
                          <div className="flex flex-wrap gap-1.5">
                            {item.sets.map((set, sIdx) => {
                              if (!isPrepSetMarked(set)) {
                                return (
                                  <span key={sIdx} className="kh-tag tabular-nums" data-tone={tone}>
                                    {formatPrepSet(set)}
                                  </span>
                                );
                              }
                              const outcome = formatPrepSetOutcome(set);
                              const weight = set.actualWeightKg !== undefined ? set.actualWeightKg : set.weightKg;
                              const weightTag = weight ? ` ${weight > 0 ? `+${weight}` : weight}kg` : '';
                              return (
                                <span
                                  key={sIdx}
                                  className="kh-tag gap-1 tabular-nums"
                                  data-tone={set.status === 'DONE' ? 'OK' : set.status === 'FAILED' ? 'FAIL' : 'NEUTRAL'}
                                >
                                  {set.status === 'DONE'
                                    ? <Check size={11} strokeWidth={3} />
                                    : set.status === 'FAILED'
                                      ? <X size={11} strokeWidth={3} />
                                      : <SkipForward size={10} />}
                                  {set.status === 'SKIPPED' ? t.prep.skipped : `${outcome || formatPrepSet(set)}${weightTag}`}
                                </span>
                              );
                            })}
                          </div>
                          {item.sets.some((s) => s.note) && (
                            <div className="space-y-0.5 text-xs font-medium text-muted">
                              {item.sets.map((s, sIdx) => s.note ? (
                                <p key={sIdx}>#{sIdx + 1}: {s.note}</p>
                              ) : null)}
                            </div>
                          )}
                        </div>
                      )}
                      {item.notes && (
                        <p className="break-words whitespace-pre-wrap text-xs font-medium text-muted">{item.notes}</p>
                      )}
                    </div>
                  );

                  return (
                    <li key={item.id}>
                      {onToggleItem ? (
                        <button
                          type="button"
                          onClick={() => onToggleItem(item.id)}
                          aria-pressed={checked}
                          className="kh-card flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors hover:bg-hover"
                        >
                          <span
                            data-tone={checked ? 'OK' : undefined}
                            className={cn(
                              'mt-0.5 grid size-6 flex-none place-items-center rounded-lg border-2 transition-colors',
                              checked ? 'border-tone-border bg-tone text-tone-ink' : 'border-line bg-inset',
                            )}
                          >
                            {checked && <Check size={14} strokeWidth={3.5} />}
                          </span>
                          {body}
                        </button>
                      ) : (
                        <div className="kh-card px-3.5 py-3">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="py-8 text-center text-sm font-medium text-muted">{t.prep.emptyDay}</p>
          )}

          {notes && (
            <div className="kh-inner p-3.5">
              <p className="break-words whitespace-pre-wrap text-sm font-medium text-muted">{notes}</p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
