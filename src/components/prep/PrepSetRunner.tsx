import { Check, ChevronDown, Minus, Plus, SkipForward, Timer, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus, useFocusClock } from '../../context/FocusContext';
import type { PrepSet } from '../../types';
import { cn } from '../../utils/cn';
import { formatCountdownMs, getFlexTabataRemainingMs, type FlexibleTabataBlockTarget } from '../../utils/focusTimers';
import {
  applyPrepSetPatch,
  computePrepCompletionPct,
  formatPrepSet,
  formatPrepSetOutcome,
  hasPendingTimeOnlySets,
  isPrepSetMarked,
  isTimeOnlySet,
  markPrepSet,
  nextPendingPrepSet,
  prepRestAfterSet,
  prepSetAchieved,
  prepSetTarget,
  setPrepSetAchieved,
  type PrepRunnerItem,
  type PrepSetRef,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { Collapse } from '../common/Collapse';
import { KeypadNumField } from '../modals/NumericKeypadModal';

interface PrepSetRunnerProps {
  items: PrepRunnerItem[];
  onChange: (nextItems: PrepRunnerItem[]) => void;
  tone: string;
  sourceKey: string;
  blockTarget?: FlexibleTabataBlockTarget;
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

/**
 * Reusable apparatus-style per-set execution runner (`✓` / `✗`, inline failed/edit drawer,
 * auto-advance across exercises, Focus auto-rest, and Flexible Tabata launch/stop-early).
 */
export function PrepSetRunner({
  items,
  onChange,
  tone,
  sourceKey,
  blockTarget,
  compact = false,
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
    stopEarlyFlexibleTabata,
  } = useFocus();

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

  // Register local state updater for non-DayPlan callers (e.g. PrepLogModal).
  useEffect(() => {
    if (blockTarget) return undefined;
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
  }, [blockTarget, registerFlexRunner, sourceKey]);

  const nextPending = useMemo(() => nextPendingPrepSet(items), [items]);
  const completionPct = useMemo(() => computePrepCompletionPct(items), [items]);
  const hasPendingTime = useMemo(() => hasPendingTimeOnlySets(items), [items]);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [expandedMap, setExpandedMap] = useState<Record<number, boolean>>({});
  const [seenStopSeq, setSeenStopSeq] = useState<number | null>(null);

  // Sync Mixed Rep -> Time transition when rep sets finish while Flexible Tabata is paused for reps.
  useEffect(() => {
    if (!inTrainingFocus) return;
    syncFlexibleTabataAfterItemsChange(sourceKey, items, blockTarget);
  }, [inTrainingFocus, sourceKey, items, blockTarget, syncFlexibleTabataAfterItemsChange]);

  // Auto-open inline drawer when Flexible Tabata triggers Smart Stop-Early on this runner.
  if (lastStopEarly && lastStopEarly.sourceKey === sourceKey && lastStopEarly.seq !== seenStopSeq) {
    setSeenStopSeq(lastStopEarly.seq);
    const key = `${lastStopEarly.exerciseIndex}:${lastStopEarly.setIndex}`;
    setEditingKey(key);
    setExpandedMap((prev) => ({ ...prev, [lastStopEarly.exerciseIndex]: true }));
  }

  const flex = session.timer.flexTabata ?? null;
  const flexOwnedHere = Boolean(flex && flex.sourceKey === sourceKey);
  const flexRunningHere = Boolean(flexOwnedHere && flex && flex.phase !== 'IDLE' && flex.phase !== 'DONE' && flex.phase !== 'PAUSED_FOR_REPS');
  const flexActiveStep = flexRunningHere && flex ? flex.steps[flex.stepIndex] : undefined;
  const now = useFocusClock();

  const patchOneSet = (ref: PrepSetRef, updater: (set: PrepSet) => PrepSet): PrepRunnerItem[] => {
    const next = applyPrepSetPatch(items, ref, updater);
    onChange(next);
    return next;
  };

  const handleVerdict = (exIdx: number, setIdx: number, status: 'DONE' | 'FAILED') => {
    const item = items[exIdx];
    if (!item?.sets?.[setIdx]) return;
    const nextItems = patchOneSet({ exerciseIndex: exIdx, setIndex: setIdx }, (set) => markPrepSet(set, status));
    const key = `${exIdx}:${setIdx}`;

    if (status === 'FAILED') {
      setEditingKey(key);
      setExpandedMap((prev) => ({ ...prev, [exIdx]: true }));
    } else if (editingKey === key) {
      setEditingKey(null);
    }

    // Auto-advance across exercises when all sets of the current exercise are marked (unless drawer is staying open for a failure).
    const exSets = nextItems[exIdx]?.sets ?? [];
    if (status === 'DONE' && exSets.length > 0 && exSets.every(isPrepSetMarked)) {
      const next = nextPendingPrepSet(nextItems);
      setExpandedMap((prev) => ({
        ...prev,
        [exIdx]: false,
        ...(next && next.exerciseIndex !== exIdx ? { [next.exerciseIndex]: true } : {}),
      }));
    }

    if (inTrainingFocus) {
      triggerAutoRest(prepRestAfterSet(item, setIdx));
    }
  };

  const closeDrawer = (exIdx: number) => {
    setEditingKey(null);
    const exSets = items[exIdx]?.sets ?? [];
    if (exSets.length > 0 && exSets.every(isPrepSetMarked)) {
      const next = nextPendingPrepSet(items);
      setExpandedMap((prev) => ({
        ...prev,
        [exIdx]: false,
        ...(next && next.exerciseIndex !== exIdx ? { [next.exerciseIndex]: true } : {}),
      }));
    }
  };

  const isExerciseExpanded = (exIdx: number): boolean => {
    if (expandedMap[exIdx] !== undefined) return expandedMap[exIdx];
    if (editingKey && editingKey.startsWith(`${exIdx}:`)) return true;
    if (flexActiveStep && flexActiveStep.exerciseIndex === exIdx) return true;
    if (nextPending) return nextPending.exerciseIndex === exIdx;
    return false;
  };

  if (!items.length) return null;

  return (
    <div className="space-y-2">
      {(completionPct !== undefined || inTrainingFocus) && (
        <div className="flex flex-wrap items-center gap-1.5">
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
              onClick={toggleAutoRest}
            >
              <Timer size={12} /> {t.focus.autoRestTitle}
            </button>
          )}
          {inTrainingFocus && hasPendingTime && !flexRunningHere && (
            <button
              type="button"
              className="kh-btn pressable ml-auto"
              data-size="sm"
              data-variant="tone"
              data-tone={tone}
              onClick={() => startFlexibleTabata({ sourceKey, items, blockTarget, prepSeconds: 10 })}
            >
              <Timer size={14} /> {t.focus.startFlexTabata}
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
          const markedCount = sets.filter(isPrepSetMarked).length;
          const allMarked = sets.length > 0 && markedCount === sets.length;
          const open = isExerciseExpanded(exIdx);

          return (
            <div key={item.id} className="rounded-2xl bg-inset px-2.5 py-2">
              <button
                type="button"
                onClick={() => setExpandedMap((prev) => ({ ...prev, [exIdx]: !open }))}
                aria-expanded={open}
                className="flex w-full items-center gap-2 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className={cn('block break-words whitespace-normal text-sm font-extrabold leading-snug', allMarked && 'opacity-70')}>
                    <span className="mr-1.5 text-xs text-muted tabular-nums">{exIdx + 1}.</span>
                    {item.name}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.75rem] font-semibold text-muted tabular-nums">
                    <span>{markedCount}/{sets.length}</span>
                    {item.restAfterExerciseSeconds ? (
                      <span>· {t.prep.restAfterExercise} {item.restAfterExerciseSeconds}{t.prep.secShort}</span>
                    ) : null}
                    {!open && sets.some(isPrepSetMarked) && (
                      <span className="inline-flex items-center gap-1">
                        {sets.map((s, sIdx) => (
                          <span
                            key={sIdx}
                            className="kh-mark"
                            data-size="xs"
                            data-tone={s.status === 'DONE' ? 'OK' : s.status === 'FAILED' ? 'FAIL' : 'NEUTRAL'}
                          >
                            {s.status === 'DONE' ? <Check size={10} strokeWidth={3.5} /> : s.status === 'FAILED' ? <X size={10} strokeWidth={3.5} /> : '–'}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                </span>
                <ChevronDown
                  size={15}
                  className={cn('flex-none text-muted transition-transform duration-150', !open && '-rotate-90')}
                />
              </button>

              <Collapse open={open}>
                <div className="mt-2 space-y-1.5 border-t border-line pt-2">
                  {sets.map((set, setIdx) => {
                    const setKey = `${exIdx}:${setIdx}`;
                    const drawerOpen = editingKey === setKey;
                    const marked = isPrepSetMarked(set);
                    const isFocused = Boolean(
                      (flexActiveStep && flexActiveStep.exerciseIndex === exIdx && flexActiveStep.setIndex === setIdx) ||
                      (!flexActiveStep && nextPending?.exerciseIndex === exIdx && nextPending?.setIndex === setIdx),
                    );
                    const target = prepSetTarget(set);
                    const achieved = prepSetAchieved(set);
                    const timeOnly = isTimeOnlySet(set);
                    const outcome = formatPrepSetOutcome(set);
                    const weightText = effectiveWeightLabel(set);

                    return (
                      <div
                        key={setIdx}
                        className={cn(
                          'rounded-xl bg-card px-2.5 py-2 transition-shadow',
                          isFocused && 'ring-2 ring-tone-border',
                        )}
                        data-tone={isFocused ? tone : undefined}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingKey(drawerOpen ? null : setKey)}
                            aria-expanded={drawerOpen}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-extrabold text-muted tabular-nums">#{setIdx + 1}</span>
                              {marked ? (
                                <>
                                  <span
                                    className="kh-mark"
                                    data-size="xs"
                                    data-tone={set.status === 'DONE' ? 'OK' : set.status === 'FAILED' ? 'FAIL' : 'NEUTRAL'}
                                  >
                                    {set.status === 'DONE'
                                      ? <Check size={10} strokeWidth={3.5} />
                                      : set.status === 'FAILED'
                                        ? <X size={10} strokeWidth={3.5} />
                                        : <SkipForward size={9} />}
                                  </span>
                                  {set.status === 'SKIPPED' ? (
                                    <span className="text-xs font-bold text-muted">{t.prep.skipped}</span>
                                  ) : (
                                    <span className="text-sm font-extrabold tabular-nums">{outcome || formatPrepSet(set)}</span>
                                  )}
                                </>
                              ) : (
                                <span className="text-sm font-bold tabular-nums">{formatPrepSet(set)}</span>
                              )}
                              {marked && weightText && (
                                <span className="kh-tag !h-5 !px-1.5 !text-[0.6875rem] tabular-nums" data-tone={tone}>
                                  {weightText}
                                </span>
                              )}
                              {marked && set.restSeconds ? (
                                <span className="text-[0.6875rem] font-semibold text-muted tabular-nums">
                                  ({set.restSeconds}{t.prep.secShort})
                                </span>
                              ) : null}
                            </div>
                            {set.note && (
                              <p className="mt-0.5 truncate text-[0.75rem] font-medium text-muted">{set.note}</p>
                            )}
                          </button>

                          <button
                            type="button"
                            className={cn(
                              'kh-verdict pressable',
                              compact && '!size-9',
                              set.status === 'DONE' && 'ring-2 ring-tone-border',
                            )}
                            data-tone="OK"
                            onClick={() => handleVerdict(exIdx, setIdx, 'DONE')}
                            aria-label={`${fmt(t.prep.set, { n: setIdx + 1 })} · ✓`}
                          >
                            <Check size={compact ? 17 : 20} strokeWidth={3} />
                          </button>
                          <button
                            type="button"
                            className={cn(
                              'kh-verdict pressable',
                              compact && '!size-9',
                              set.status === 'FAILED' && 'ring-2 ring-tone-border',
                            )}
                            data-tone="FAIL"
                            onClick={() => handleVerdict(exIdx, setIdx, 'FAILED')}
                            aria-label={`${fmt(t.prep.set, { n: setIdx + 1 })} · ✗`}
                          >
                            <X size={compact ? 17 : 20} strokeWidth={3} />
                          </button>
                        </div>

                        <Collapse open={drawerOpen}>
                          <div className="kh-inner mt-2 space-y-2 p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
                                {t.prep.achieved}
                              </span>
                              <div className="inline-flex items-center gap-1 rounded-full bg-inset p-1">
                                <button
                                  type="button"
                                  className="kh-mini-btn pressable"
                                  disabled={(achieved ?? target) <= 0}
                                  onClick={() => patchOneSet({ exerciseIndex: exIdx, setIndex: setIdx }, (s) =>
                                    setPrepSetAchieved(s, Math.max(0, (prepSetAchieved(s) ?? prepSetTarget(s)) - 1)))}
                                  aria-label="−1"
                                >
                                  <Minus size={14} strokeWidth={2.5} />
                                </button>
                                <span className="min-w-[4rem] text-center text-sm font-extrabold tabular-nums">
                                  {set.status === 'SKIPPED' ? 0 : (achieved ?? target)}
                                  {timeOnly ? t.prep.secShort : ''}
                                  {target > 0 ? <span className="text-xs font-semibold text-muted">/{target}{timeOnly ? t.prep.secShort : ''}</span> : null}
                                </span>
                                <button
                                  type="button"
                                  className="kh-mini-btn pressable"
                                  onClick={() => patchOneSet({ exerciseIndex: exIdx, setIndex: setIdx }, (s) =>
                                    setPrepSetAchieved(s, (prepSetAchieved(s) ?? prepSetTarget(s)) + 1))}
                                  aria-label="+1"
                                >
                                  <Plus size={14} strokeWidth={2.5} />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr]">
                              <button
                                type="button"
                                className="kh-chip pressable !h-8 !px-3 !text-xs"
                                data-tone={set.status === 'SKIPPED' ? 'NEUTRAL' : undefined}
                                aria-pressed={set.status === 'SKIPPED'}
                                onClick={() => patchOneSet({ exerciseIndex: exIdx, setIndex: setIdx }, (s) => (
                                  s.status === 'SKIPPED' ? markPrepSet(s, 'FAILED') : markPrepSet(s, 'SKIPPED')
                                ))}
                              >
                                <SkipForward size={13} /> {t.prep.skipSet}
                              </button>

                              <div className="flex items-center gap-1.5">
                                <span className="text-[0.75rem] font-bold text-muted whitespace-nowrap">{t.prep.weightOverride}</span>
                                <KeypadNumField
                                  label={t.prep.weightOverride}
                                  value={set.actualWeightKg ?? set.weightKg}
                                  onChange={(v) => patchOneSet({ exerciseIndex: exIdx, setIndex: setIdx }, (s) => ({
                                    ...s,
                                    actualWeightKg: v,
                                  }))}
                                  signed
                                  allowDecimal
                                  placeholder="0"
                                  suffix="kg"
                                  max={500}
                                  size="sm"
                                  tone={tone}
                                  className="!w-24"
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                className="kh-input !min-h-8 flex-1 !py-1 !text-xs"
                                value={set.note ?? ''}
                                onChange={(e) => patchOneSet({ exerciseIndex: exIdx, setIndex: setIdx }, (s) => ({
                                  ...s,
                                  note: e.target.value || undefined,
                                }))}
                                placeholder={t.prep.setNotePlaceholder}
                              />
                              <button
                                type="button"
                                className="kh-btn pressable"
                                data-size="sm"
                                onClick={() => closeDrawer(exIdx)}
                              >
                                {t.common.done}
                              </button>
                            </div>
                          </div>
                        </Collapse>
                      </div>
                    );
                  })}
                  {item.notes && (
                    <p className="px-1 text-xs font-medium text-muted">{item.notes}</p>
                  )}
                </div>
              </Collapse>
            </div>
          );
        })}
      </div>
    </div>
  );
}
