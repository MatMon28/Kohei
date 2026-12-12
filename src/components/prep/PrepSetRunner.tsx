import { Check, Pause, Play, SkipForward, Timer, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus, useFocusClock } from '../../context/FocusContext';
import type { PrepSet } from '../../types';
import { cn } from '../../utils/cn';
import { formatCountdownMs, getFlexTabataRemainingMs, type FlexibleTabataBlockTarget } from '../../utils/focusTimers';
import {
  applyPrepSetPatch,
  clearPrepSetResult,
  computePrepCompletionPct,
  formatPrepSet,
  formatPrepSetOutcome,
  hasPendingTimeOnlySets,
  isPrepSetMarked,
  markPrepSet,
  prepRestAfterSet,
  prepSetTarget,
  type PrepRunnerItem,
  type PrepSetRef,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { Collapse } from '../common/Collapse';
import { ExpandRow } from '../common/Tile';
import { useRemovalScope } from '../common/UndoRemovalNotice';
import { PrepSetDetailEditor } from './PrepSetDetailEditor';

interface PrepSetRunnerProps {
  items: PrepRunnerItem[];
  onChange: (nextItems: PrepRunnerItem[]) => void;
  tone: string;
  sourceKey: string;
  blockTarget?: FlexibleTabataBlockTarget;
  logId?: string;
  onEnsureLogId?: () => string;
  compact?: boolean;
}

function effectiveWeightLabel(set: PrepSet): string | null {
  const w = set.actualWeightKg !== undefined ? set.actualWeightKg : set.weightKg;
  if (w === undefined || w === 0) return null;
  const base = w > 0 ? `+${w}kg` : `${w}kg`;
  if (set.actualWeightKg !== undefined && set.actualWeightKg !== set.weightKg) {
    return `${base}*`;
  }
  return base;
}

function exerciseTargetSummary(sets: PrepSet[]): string {
  const ref = sets.find((s) => !isPrepSetMarked(s)) ?? sets[0];
  if (!ref) return '';
  return formatPrepSet(ref);
}

/**
 * Apparatus-style flat exercise runner (`ExpandRow` + `MarkStrip` + inline `✓` / `✗` +
 * `AttemptLine`-style set list + auto-expand on inline `✗` + Training-Mode-only Flexible Tabata trigger).
 */
export function PrepSetRunner({
  items,
  onChange,
  tone,
  sourceKey,
  blockTarget,
  logId,
  onEnsureLogId,
}: PrepSetRunnerProps) {
  const { isCoach, state, t } = useApp();
  const {
    focusActive,
    session,
    lastStopEarly,
    triggerAutoRest,
    toggleAutoRest,
    registerFlexRunner,
    startFlexibleTabata,
    syncFlexibleTabataAfterItemsChange,
    toggleFlexibleTabata,
    skipFlexibleTabataPhase,
    stopEarlyFlexibleTabata,
  } = useFocus();
  const removalScope = useRemovalScope();

  const timerEnabled = (state.settings.focusMode?.enabledWidgets ?? ['timer', 'counter', 'challenge']).includes('timer');
  const inTrainingFocus = focusActive && !isCoach && timerEnabled;

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Register local state updater for non-persisted modal drafts.
  useEffect(() => {
    if (blockTarget || logId) return undefined;
    return registerFlexRunner(sourceKey, {
      onMarkStep: (ref, status, achievedHoldSeconds) => {
        const next = applyPrepSetPatch(itemsRef.current, ref, (set) => {
          if (status === 'DONE') return markPrepSet(set, 'DONE');
          const target = prepSetTarget(set);
          const achieved = achievedHoldSeconds ?? Math.max(0, target - 1);
          return { ...markPrepSet(set, 'FAILED'), achievedHoldSeconds: achieved };
        });
        itemsRef.current = next;
        onChangeRef.current(next);
      },
    });
  }, [blockTarget, logId, registerFlexRunner, sourceKey]);

  const completionPct = useMemo(() => computePrepCompletionPct(items), [items]);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [moreOptionsMap, setMoreOptionsMap] = useState<Record<string, boolean>>({});
  const [expandedMap, setExpandedMap] = useState<Record<number, boolean>>({});
  const [seenStopSeq, setSeenStopSeq] = useState<number | null>(null);

  // Sync Mixed Rep -> Time transition when rep sets finish while Flexible Tabata is paused for reps.
  useEffect(() => {
    if (!inTrainingFocus) return;
    syncFlexibleTabataAfterItemsChange(sourceKey, items, blockTarget, logId);
  }, [inTrainingFocus, sourceKey, items, blockTarget, logId, syncFlexibleTabataAfterItemsChange]);

  // Auto-open inline drawer when Flexible Tabata triggers Smart Stop-Early on this runner.
  if (lastStopEarly && lastStopEarly.sourceKey === sourceKey && lastStopEarly.seq !== seenStopSeq) {
    setSeenStopSeq(lastStopEarly.seq);
    const key = `${lastStopEarly.exerciseIndex}:${lastStopEarly.setIndex}`;
    setEditingKey(key);
    setExpandedMap((prev) => ({ ...prev, [lastStopEarly.exerciseIndex]: true }));
  }

  const flex = session.timer.flexTabata ?? null;
  const flexOwnedHere = Boolean(flex && (flex.sourceKey === sourceKey || (logId && flex.logId === logId)));
  const flexRunningHere = Boolean(flexOwnedHere && flex && flex.phase !== 'IDLE' && flex.phase !== 'DONE' && flex.phase !== 'PAUSED_FOR_REPS');
  const flexActiveStep = flexRunningHere && flex ? flex.steps[flex.stepIndex] : undefined;
  const now = useFocusClock();

  const patchOneSet = (ref: PrepSetRef, updater: (set: PrepSet) => PrepSet): PrepRunnerItem[] => {
    const next = applyPrepSetPatch(items, ref, updater);
    onChange(next);
    return next;
  };

  const handleInlineVerdict = (exIdx: number, status: 'DONE' | 'FAILED') => {
    const item = items[exIdx];
    const sets = item?.sets ?? [];
    const nextSetIdx = sets.findIndex((s) => !isPrepSetMarked(s));
    if (nextSetIdx === -1) return;

    const nextItems = patchOneSet({ exerciseIndex: exIdx, setIndex: nextSetIdx }, (set) => markPrepSet(set, status));
    const key = `${exIdx}:${nextSetIdx}`;

    if (status === 'FAILED') {
      setExpandedMap((prev) => ({ ...prev, [exIdx]: true }));
      setEditingKey(key);
    } else {
      if (editingKey === key) setEditingKey(null);
      const exSets = nextItems[exIdx]?.sets ?? [];
      if (exSets.length > 0 && exSets.every(isPrepSetMarked)) {
        setExpandedMap((prev) => ({ ...prev, [exIdx]: false }));
      }
    }

    if (inTrainingFocus) {
      triggerAutoRest(prepRestAfterSet(item, nextSetIdx));
    }
  };

  const launchFlexOnExercise = (exIdx: number) => {
    if (!inTrainingFocus) return;
    const ensuredLogId = logId ?? onEnsureLogId?.();
    startFlexibleTabata({
      sourceKey,
      items,
      blockTarget,
      logId: ensuredLogId,
      startExerciseIndex: exIdx,
      prepSeconds: 10,
    });
  };

  if (!items.length) return null;

  return (
    <div className="space-y-1.5">
      {(completionPct !== undefined || inTrainingFocus) && (
        <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
          {completionPct !== undefined && (
            <span
              className="kh-tag tabular-nums font-extrabold"
              data-tone={completionPct >= 80 ? 'OK' : tone}
            >
              {fmt(t.prep.completionPct, { n: completionPct })}
            </span>
          )}
          {inTrainingFocus && (
            <button
              type="button"
              className="kh-chip pressable !h-7 !px-2.5 !text-xs"
              data-tone={session.timer.autoRest ? 'OK' : undefined}
              aria-pressed={session.timer.autoRest}
              title={t.focus.autoRestTitle}
              onClick={toggleAutoRest}
            >
              <Timer size={12} /> {t.focus.autoRestTitle}
            </button>
          )}
          {inTrainingFocus && flexRunningHere && flex && (
            <div className="ml-auto flex items-center gap-1.5">
              <span
                className="kh-tag tabular-nums font-extrabold"
                data-tone={flex.phase === 'WORK' ? 'OK' : flex.phase === 'REST' ? 'SR' : 'PB'}
              >
                {flex.phase === 'PREP' ? t.focus.tabataPrep : flex.phase === 'WORK' ? t.focus.tabataWork : t.focus.tabataRest}
                {' · '}
                {formatCountdownMs(getFlexTabataRemainingMs(flex, now))}
              </span>
              <button
                type="button"
                className="kh-mini-btn pressable !size-7"
                onClick={toggleFlexibleTabata}
                aria-label={flex.endAt !== null ? t.focus.pause : t.focus.start}
                title={flex.endAt !== null ? t.focus.pause : t.focus.start}
              >
                {flex.endAt !== null ? <Pause size={14} /> : <Play size={14} />}
              </button>
              <button
                type="button"
                className="kh-mini-btn pressable !size-7"
                onClick={skipFlexibleTabataPhase}
                aria-label={t.focus.skip}
                title={t.focus.skip}
              >
                <SkipForward size={14} />
              </button>
              {flex.phase === 'WORK' && (
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  data-variant="tone"
                  data-tone="FAIL"
                  onClick={stopEarlyFlexibleTabata}
                >
                  <X size={14} strokeWidth={3} /> {t.focus.stopEarlyFail}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        {items.map((item, exIdx) => {
          const sets = item.sets ?? [];
          const markedSets = sets.filter(isPrepSetMarked);
          const markedCount = markedSets.length;
          const allMarked = sets.length > 0 && markedCount === sets.length;
          const open = Boolean(expandedMap[exIdx]);
          const targetSummary = exerciseTargetSummary(sets);
          const hasPendingTimeHere = inTrainingFocus && hasPendingTimeOnlySets(items, exIdx);
          const flexRunningOnThis = Boolean(flexRunningHere && flexActiveStep?.exerciseIndex === exIdx);

          const maxMarks = 8;
          const shownMarks = markedSets.slice(-maxMarks);

          return (
            <ExpandRow
              key={item.id}
              open={open}
              onToggle={() => setExpandedMap((prev) => ({ ...prev, [exIdx]: !open }))}
              header={(
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-1.5">
                    <span className={cn('break-words whitespace-normal text-[0.9375rem] font-bold leading-snug', allMarked && 'opacity-70')}>
                      {item.name}
                    </span>
                    {targetSummary && (
                      <span className="text-xs font-semibold text-muted tabular-nums">{targetSummary}</span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className="text-[0.8125rem] font-extrabold tabular-nums">
                      {markedCount}/{sets.length}
                    </span>
                    {markedSets.length > 0 && (
                      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                        {markedSets.length > maxMarks && (
                          <span className="mr-0.5 text-[0.625rem] font-bold text-muted">+{markedSets.length - maxMarks}</span>
                        )}
                        {shownMarks.map((s, idx) => (
                          <span
                            key={idx}
                            className="kh-mark"
                            data-size="xs"
                            data-tone={s.status === 'DONE' ? 'OK' : s.status === 'FAILED' ? 'FAIL' : 'NEUTRAL'}
                          >
                            {s.status === 'DONE'
                              ? <Check size={10} strokeWidth={3.5} />
                              : s.status === 'FAILED'
                                ? <X size={10} strokeWidth={3.5} />
                                : <SkipForward size={9} />}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                </span>
              )}
              trailing={(
                <>
                  {inTrainingFocus && flexRunningOnThis && flex?.phase === 'WORK' ? (
                    <button
                      type="button"
                      className="kh-verdict pressable"
                      data-tone="FAIL"
                      onClick={stopEarlyFlexibleTabata}
                      aria-label={t.focus.stopEarlyFail}
                      title={t.focus.stopEarlyFail}
                    >
                      <X size={18} strokeWidth={3} />
                    </button>
                  ) : hasPendingTimeHere && !flexRunningHere ? (
                    <button
                      type="button"
                      className="kh-verdict pressable"
                      data-tone={tone}
                      onClick={() => launchFlexOnExercise(exIdx)}
                      aria-label={`${t.focus.startFlexTabata}: ${item.name}`}
                      title={t.focus.startFlexTabata}
                    >
                      <Timer size={18} strokeWidth={2.5} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="kh-verdict pressable"
                    data-tone="OK"
                    disabled={allMarked}
                    onClick={() => handleInlineVerdict(exIdx, 'DONE')}
                    aria-label={`${item.name} · ✓`}
                    title={t.training.quickNailed}
                  >
                    <Check size={20} strokeWidth={3} />
                  </button>
                  <button
                    type="button"
                    className="kh-verdict pressable"
                    data-tone="FAIL"
                    disabled={allMarked}
                    onClick={() => handleInlineVerdict(exIdx, 'FAILED')}
                    aria-label={`${item.name} · ✗`}
                    title={t.training.quickMissed}
                  >
                    <X size={20} strokeWidth={3} />
                  </button>
                </>
              )}
            >
              <div className="kh-divide border-t border-line">
                {sets.map((set, setIdx) => {
                  const setKey = `${exIdx}:${setIdx}`;
                  const drawerOpen = editingKey === setKey;
                  const marked = isPrepSetMarked(set);
                  const outcome = formatPrepSetOutcome(set);
                  const weightText = effectiveWeightLabel(set);

                  return (
                    <div key={setIdx} className="py-1.5">
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingKey(drawerOpen ? null : setKey)}
                          aria-expanded={drawerOpen}
                          className="flex min-w-0 flex-1 items-start gap-2 py-0.5 text-left"
                        >
                          <span className="w-6 flex-none pt-0.5 text-right text-xs font-bold tabular-nums text-muted">
                            #{setIdx + 1}
                          </span>
                          <span
                            className="kh-mark mt-px"
                            data-tone={!marked ? 'NEUTRAL' : set.status === 'DONE' ? 'OK' : set.status === 'FAILED' ? 'FAIL' : 'NEUTRAL'}
                          >
                            {!marked ? (
                              <span className="text-[0.625rem] font-extrabold">·</span>
                            ) : set.status === 'DONE' ? (
                              <Check size={12} strokeWidth={3.2} />
                            ) : set.status === 'FAILED' ? (
                              <X size={12} strokeWidth={3.2} />
                            ) : (
                              <SkipForward size={11} />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className={cn('text-[0.8125rem] font-extrabold tabular-nums', !marked && 'text-muted font-bold')}>
                                {marked
                                  ? (set.status === 'SKIPPED' ? t.prep.skipped : (outcome || formatPrepSet(set)))
                                  : formatPrepSet(set)}
                              </span>
                              {weightText && (
                                <span className="kh-tag" data-tone={tone}>{weightText}</span>
                              )}
                              {set.restSeconds ? (
                                <span className="kh-tag" data-tone="NEUTRAL">{set.restSeconds}{t.prep.secShort}</span>
                              ) : null}
                            </div>
                            {set.note && (
                              <p className="mt-0.5 whitespace-pre-wrap break-words text-[0.8125rem] leading-snug text-muted">{set.note}</p>
                            )}
                          </div>
                        </button>
                        {marked && (
                          <button
                            type="button"
                            className="kh-mini-btn pressable"
                            onClick={() => {
                              const prevSet = { ...set };
                              patchOneSet({ exerciseIndex: exIdx, setIndex: setIdx }, clearPrepSetResult);
                              if (editingKey === setKey) setEditingKey(null);
                              offerRemovalUndo(() => {
                                const restored = applyPrepSetPatch(
                                  itemsRef.current,
                                  { exerciseIndex: exIdx, setIndex: setIdx },
                                  () => prevSet,
                                );
                                itemsRef.current = restored;
                                onChangeRef.current(restored);
                              }, !logId && !blockTarget ? { scope: removalScope } : undefined);
                            }}
                            aria-label={t.common.delete}
                            title={t.common.delete}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      <Collapse open={drawerOpen}>
                        <div className="kh-inner mt-1.5 p-2.5">
                          <PrepSetDetailEditor
                            set={set}
                            tone={tone}
                            moreOpen={Boolean(moreOptionsMap[setKey])}
                            onToggleMore={() => setMoreOptionsMap((m) => ({ ...m, [setKey]: !m[setKey] }))}
                            onPatchSet={(updater) => patchOneSet({ exerciseIndex: exIdx, setIndex: setIdx }, updater)}
                            onDone={() => setEditingKey(null)}
                          />
                        </div>
                      </Collapse>
                    </div>
                  );
                })}
                {item.notes && (
                  <p className="py-1.5 text-xs font-medium text-muted">{item.notes}</p>
                )}
              </div>
            </ExpandRow>
          );
        })}
      </div>
    </div>
  );
}
