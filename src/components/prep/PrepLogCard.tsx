import { Check, Crown, Hash, Maximize2, Pencil, SkipForward, Trash2, Trophy, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  deleteFocusChallengeLog,
  deleteFocusCounterLog,
  removeById,
  restoreFocusChallengeLog,
  restoreFocusCounterLog,
  restorePrepLog,
} from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { FocusChallengeLog, FocusCounterLog, PrepLog } from '../../types';
import { timeOf } from '../../utils/dates';
import { formatTimedSeconds } from '../../utils/focusChallenge';
import {
  computePrepCompletionPct,
  computePrepDurationMinutes,
  formatPrepDurationSeconds,
  formatPrepSet,
  formatPrepSetOutcome,
  isPrepSetMarked,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ExpandRow } from '../common/Tile';
import { PrepIcon } from '../common/PrepIcon';
import { PrepFullscreenSheet } from './PrepFullscreenSheet';

/** One logged Prep session, expandable to show items/sets, duration, notes, Edit and Delete + Undo. */
export function PrepLogCard({ log, showCategory = false }: { log: PrepLog; showCategory?: boolean }) {
  const { state, t, lang, mutate, openModal } = useApp();
  const [open, setOpen] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const category = state.prepCategories.find((c) => c.id === log.categoryId);
  const tone = category?.tone ?? 'COND';
  const duration = log.durationMinutes ?? computePrepDurationMinutes(log);
  const completionPct = computePrepCompletionPct(log.items);

  const summaryParts: string[] = [t.prep.modes[log.mode]];
  if (duration > 0) summaryParts.push(`${duration} ${t.common.min}`);
  if (log.items.length > 0 && log.mode !== 'DURATION_FOCUS') {
    summaryParts.push(log.items.length === 1 ? t.prep.oneItem : fmt(t.prep.itemsCount, { n: log.items.length }));
  }
  if (completionPct !== undefined) summaryParts.push(`${completionPct}%`);
  if (showCategory && category) summaryParts.unshift(prepCategoryName(category, lang));

  const remove = () => {
    mutate((s) => ({ ...s, prepLogs: removeById(s.prepLogs, log.id) }));
    offerRemovalUndo(() => mutate((s) => restorePrepLog(s, log)), { label: t.common.deleted });
  };

  const hasExpandableContent = log.items.length > 0
    || Boolean(log.notes?.trim())
    || (log.mode === 'TABATA' && Boolean(log.tabata))
    || (log.mode === 'CIRCUIT' && Boolean(log.circuit));

  return (
    <ExpandRow open={open} onToggle={() => setOpen(!open)} expandable={hasExpandableContent}
      header={(
        <>
          {showCategory && category && (
            <span className="flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-tone text-tone-ink" data-tone={tone}>
              <PrepIcon id={category.icon} size={15} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{log.title}</span>
            <span className="block break-words whitespace-normal text-[0.8125rem] font-semibold leading-snug text-muted tabular-nums">
              {summaryParts.join(' · ')}
            </span>
          </span>
          <span className="text-[0.75rem] font-bold text-muted tabular-nums">{timeOf(log.loggedAt)}</span>
        </>
      )}
      trailing={hasExpandableContent ? undefined : (
        <div className="flex flex-none items-center gap-0.5">
          <button
            type="button"
            className="kh-mini-btn pressable"
            onClick={() => openModal({ type: 'prepLog', logId: log.id })}
            aria-label={t.common.edit}
            title={t.common.edit}
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            className="kh-mini-btn pressable"
            onClick={remove}
            aria-label={t.common.delete}
            title={t.common.delete}
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}>
      <div className="space-y-2.5 border-t border-line pt-2.5">
        {((log.mode === 'TABATA' && log.tabata) || (log.mode === 'CIRCUIT' && log.circuit)) && (
          <div className="flex flex-wrap gap-1.5 text-xs font-bold text-muted tabular-nums">
            {log.mode === 'TABATA' && log.tabata && (
              <>
                <span className="kh-tag" data-tone={tone}>{log.tabata.workSeconds}s / {log.tabata.restSeconds}s</span>
                <span className="kh-tag" data-tone={tone}>{log.tabata.rounds} ×</span>
              </>
            )}
            {log.mode === 'CIRCUIT' && log.circuit && (
              <span className="kh-tag" data-tone={tone}>{log.circuit.rounds} ×</span>
            )}
          </div>
        )}
        {log.items.length > 0 && (
          <ul className="space-y-1.5">
            {log.items.map((item) => (
              <li key={item.id} className="rounded-xl bg-inset px-2.5 py-2 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="break-words whitespace-normal font-bold leading-snug">{item.name}</span>
                  <span className="text-xs font-semibold text-muted tabular-nums">
                    {[
                      item.reps ? `${item.reps} ${t.prep.repsShort}` : null,
                      item.durationSeconds ? formatPrepDurationSeconds(item.durationSeconds) : null,
                    ].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {item.sets && item.sets.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    <div className="flex flex-wrap gap-1.5">
                      {item.sets.map((set, index) => {
                        if (!isPrepSetMarked(set)) {
                          return (
                            <span key={index} className="kh-tag tabular-nums" data-tone={tone}>
                              {formatPrepSet(set)}
                            </span>
                          );
                        }
                        const outcome = formatPrepSetOutcome(set);
                        const weight = set.actualWeightKg !== undefined ? set.actualWeightKg : set.weightKg;
                        const weightStr = weight
                          ? ` ${weight > 0 ? `+${weight}` : weight}kg${set.actualWeightKg !== undefined && set.actualWeightKg !== set.weightKg ? '*' : ''}`
                          : '';
                        return (
                          <span
                            key={index}
                            className="kh-tag gap-1 tabular-nums"
                            data-tone={set.status === 'DONE' ? 'OK' : set.status === 'FAILED' ? 'FAIL' : 'NEUTRAL'}
                          >
                            {set.status === 'DONE'
                              ? <Check size={11} strokeWidth={3} />
                              : set.status === 'FAILED'
                                ? <X size={11} strokeWidth={3} />
                                : <SkipForward size={10} />}
                            {set.status === 'SKIPPED' ? t.prep.skipped : `${outcome || formatPrepSet(set)}${weightStr}`}
                          </span>
                        );
                      })}
                    </div>
                    {item.sets.some((s) => s.note) && (
                      <div className="space-y-0.5 text-[0.75rem] font-medium text-muted">
                        {item.sets.map((s, idx) => (s.note ? <p key={idx}>#{idx + 1}: {s.note}</p> : null))}
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {log.notes && <p className="break-words whitespace-pre-wrap text-[0.8125rem] font-medium text-muted">{log.notes}</p>}
        <div className="flex items-center justify-between border-t border-line pt-2">
          <button type="button" className="kh-mini-btn pressable flex-none" onClick={() => setFullscreenOpen(true)} aria-label={t.prep.expandList} title={t.prep.expandList}>
            <Maximize2 size={15} />
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              className="kh-mini-btn pressable"
              onClick={() => openModal({ type: 'prepLog', logId: log.id })}
              aria-label={t.common.edit}
              title={t.common.edit}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="kh-mini-btn pressable"
              onClick={remove}
              aria-label={t.common.delete}
              title={t.common.delete}
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      </div>
      <PrepFullscreenSheet
        open={fullscreenOpen}
        onClose={() => setFullscreenOpen(false)}
        title={log.title}
        subtitle={summaryParts.join(' · ')}
        icon={category?.icon ?? 'DUMBBELL'}
        tone={tone}
        mode={log.mode}
        items={log.items}
        tabata={log.tabata}
        circuit={log.circuit}
        notes={log.notes}
      />
    </ExpandRow>
  );
}

/** One logged Focus Counter session, expandable for SUM mode with instant delete + Undo. */
export function FocusCounterLogCard({ log }: { log: FocusCounterLog }) {
  const { t, mutate } = useApp();
  const [open, setOpen] = useState(false);
  const remove = () => {
    mutate((s) => deleteFocusCounterLog(s, log.id));
    offerRemovalUndo(() => mutate((s) => restoreFocusCounterLog(s, log)), { label: t.common.deleted });
  };

  if (log.mode === 'SUM' && log.entries?.length) {
    return (
      <ExpandRow open={open} onToggle={() => setOpen(!open)}
        header={(
          <>
            <span className="kh-tag flex-none font-extrabold tabular-nums" data-tone="DAILY"><Hash size={12} /> {log.count}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] font-bold leading-snug">{log.note || t.focus.counterTitle}</span>
              <span className="block text-[0.8125rem] font-semibold leading-snug text-muted tabular-nums">{fmt(t.focus.counterEntriesCount, { n: log.entries.length })}</span>
            </span>
            <span className="text-[0.75rem] font-bold text-muted tabular-nums">{timeOf(log.loggedAt)}</span>
          </>
        )}>
        <div className="space-y-2.5 border-t border-line pt-2.5">
          <div className="flex flex-wrap gap-1.5">
            {log.entries.map((entry, idx) => <span key={idx} className="kh-tag tabular-nums" data-tone="DAILY">#{idx + 1} {entry}</span>)}
          </div>
          <div className="flex items-center justify-end gap-0.5 border-t border-line pt-2">
            <button type="button" className="kh-mini-btn pressable" onClick={remove} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={15} /></button>
          </div>
        </div>
      </ExpandRow>
    );
  }

  return (
    <div className="kh-inner flex items-center gap-3 px-3 py-2.5">
      <span className="kh-tag flex-none font-extrabold tabular-nums" data-tone="DAILY"><Hash size={12} /> {log.count}</span>
      <div className="min-w-0 flex-1"><div className="truncate text-[0.9375rem] font-bold leading-snug">{log.note || t.focus.counterTitle}</div></div>
      <span className="text-[0.75rem] font-bold text-muted tabular-nums">{timeOf(log.loggedAt)}</span>
      <button type="button" className="kh-mini-btn pressable" onClick={remove} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={15} /></button>
    </div>
  );
}

/** One logged Focus Challenge session, expandable to show rankings and instant delete + Undo. */
export function FocusChallengeLogCard({ log }: { log: FocusChallengeLog }) {
  const { t, mutate } = useApp();
  const [open, setOpen] = useState(false);

  const winners = log.results.filter((r) => r.rank === 1 && r.metricValue !== null);
  const formatVal = (val: number | null) => {
    if (val === null) return '—';
    return log.mode === 'TIMED' && log.rankingRule !== 'FEWEST_ATTEMPTS' ? formatTimedSeconds(val) : String(val);
  };
  const winnerSummary = winners.length
    ? `${winners.map((w) => w.name).join(', ')} · ${formatVal(winners[0].metricValue)}`
    : t.focus.noScore;

  const remove = () => {
    mutate((s) => deleteFocusChallengeLog(s, log.id));
    offerRemovalUndo(() => mutate((s) => restoreFocusChallengeLog(s, log)), { label: t.common.deleted });
  };

  return (
    <ExpandRow
      open={open}
      onToggle={() => setOpen(!open)}
      header={(
        <>
          <span className="flex h-7 w-7 flex-none items-center justify-center rounded-lg bg-tone text-tone-ink" data-tone="PB">
            <Trophy size={15} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words whitespace-normal text-[0.9375rem] font-bold leading-snug">{log.title}</span>
            <span className="block break-words whitespace-normal text-[0.8125rem] font-semibold leading-snug text-muted tabular-nums">
              {winnerSummary} · {t.focus.rankingRules[log.rankingRule]}
            </span>
          </span>
          <span className="text-[0.75rem] font-bold text-muted tabular-nums">{timeOf(log.loggedAt)}</span>
        </>
      )}
    >
      <div className="space-y-2 border-t border-line pt-2.5">
        <div className="space-y-1.5">
          {log.results.map((r) => (
            <div key={r.participantId} className="flex items-center gap-2 rounded-xl bg-inset px-2.5 py-2">
              <span className="kh-tag flex-none font-extrabold tabular-nums" data-tone={r.rank === 1 && r.metricValue !== null ? 'PB' : undefined}>
                #{r.rank}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  {r.rank === 1 && r.metricValue !== null && <Crown size={13} className="flex-none text-tone-accent" />}
                  <span className="truncate text-sm font-bold">{r.name}</span>
                </div>
                {r.attempts.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {r.attempts.map((a, idx) => (
                      <span key={idx} className="kh-tag tabular-nums">
                        {log.mode === 'TIMED' ? formatTimedSeconds(a) : a}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <span className="text-sm font-extrabold tabular-nums">{formatVal(r.metricValue)}</span>
            </div>
          ))}
        </div>
        {log.note && <p className="break-words whitespace-pre-wrap text-[0.8125rem] font-medium text-muted">{log.note}</p>}
        <div className="flex items-center justify-end gap-0.5 border-t border-line pt-2">
          <button type="button" className="kh-mini-btn pressable" onClick={remove} aria-label={t.common.delete} title={t.common.delete}>
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </ExpandRow>
  );
}
