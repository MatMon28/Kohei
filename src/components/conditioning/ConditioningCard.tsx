import { Dumbbell, Music2, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { removeById, restoreConditioningLog } from '../../context/actions';
import type { ConditioningLog, ConditioningSet } from '../../types';
import { cn } from '../../utils/cn';
import { timeOf } from '../../utils/dates';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ExpandRow } from '../common/Tile';

const signed = (kg: number) => `${kg > 0 ? '+' : '−'}${Math.abs(kg)} kg`;

/** "3 × 10", "10 / 8 / 6", "3 × 20s", plus the weight when every set uses the same one. */
export function summarizeSets(sets: ConditioningSet[]): string {
  if (!sets.length) return '';
  const values = sets.map((set) => (set.holdSeconds !== undefined ? `${set.holdSeconds}s` : set.reps !== undefined ? String(set.reps) : '–'));
  const same = values.every((value) => value === values[0]);
  const body = same ? `${sets.length} × ${values[0]}` : values.join(' / ');
  const weights = sets.map((set) => set.weightKg ?? 0);
  const weight = weights.every((kg) => kg === weights[0]) && weights[0] !== 0 ? ` · ${signed(weights[0])}` : '';
  return body + weight;
}

/** One conditioning session: compressed summary, expands to the set rows / duration, notes and edit / delete. */
export function ConditioningCard({ log, inner }: { log: ConditioningLog; inner?: boolean }) {
  const { t, mutate, openModal } = useApp();
  const [open, setOpen] = useState(false);
  const strength = log.mode === 'STRENGTH';
  const summary = strength
    ? summarizeSets(log.sets) || (log.sets.length === 1 ? t.cond.oneSet : fmt(t.cond.setsCount, { n: log.sets.length }))
    : log.durationMinutes !== undefined ? `${log.durationMinutes} ${t.common.min}` : t.cond.ARTISTIC_CHOREO;

  const remove = () => {
    mutate((s) => ({ ...s, conditioningLogs: removeById(s.conditioningLogs, log.id) }));
    offerRemovalUndo(() => mutate((s) => restoreConditioningLog(s, log)), { label: t.common.deleted });
  };

  return (
    <div data-tone="COND">
      <ExpandRow open={open} onToggle={() => setOpen(!open)} className={cn(!inner && '!rounded-[20px] border border-line')}
        header={(
          <>
            <span className="grid size-10 flex-none place-items-center rounded-xl bg-tone-soft text-tone-ink">
              {strength ? <Dumbbell size={19} /> : <Music2 size={19} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] font-bold">{log.exerciseName}</span>
              <span className="block truncate text-[0.8125rem] font-semibold tabular-nums text-muted">{summary}</span>
            </span>
            <span className="flex-none text-xs font-bold tabular-nums text-muted">{timeOf(log.loggedAt)}</span>
          </>
        )}>
        <div className="space-y-3 border-t border-line pt-3">
          <div className="flex flex-wrap gap-1.5">
            <span className="kh-tag" data-tone="COND">{t.cond[log.mode]}</span>
            {log.durationMinutes !== undefined && <span className="kh-tag">{log.durationMinutes} {t.common.min}</span>}
          </div>
          {strength && log.sets.length > 0 && (
            <ol className="kh-divide rounded-2xl bg-inset px-3">
              {log.sets.map((set, index) => (
                <li key={index} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2 text-[0.8125rem] font-semibold tabular-nums">
                  <span className="w-14 flex-none text-xs font-extrabold uppercase tracking-wide text-muted">{fmt(t.cond.set, { n: index + 1 })}</span>
                  <span className="font-extrabold">{set.holdSeconds !== undefined ? `${set.holdSeconds} ${t.cond.holdUnit} ${t.cond.hold.toLowerCase()}` : `${set.reps ?? '–'} ${t.cond.reps.toLowerCase()}`}</span>
                  {set.weightKg ? <span>{signed(set.weightKg)} <span className="text-muted">{set.weightKg > 0 ? t.cond.added : t.cond.assisted}</span></span> : null}
                  {set.restSeconds !== undefined && <span className="text-muted">{t.cond.rest} {set.restSeconds}{t.cond.restUnit}</span>}
                </li>
              ))}
            </ol>
          )}
          {log.notes && <p className="whitespace-pre-wrap break-words text-[0.875rem] leading-snug text-muted">{log.notes}</p>}
          <div className="flex gap-2">
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => openModal({ type: 'conditioning', logId: log.id })}><Pencil size={14} /> {t.common.edit}</button>
            <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={() => void remove()}><Trash2 size={14} /> {t.common.delete}</button>
          </div>
        </div>
      </ExpandRow>
    </div>
  );
}
