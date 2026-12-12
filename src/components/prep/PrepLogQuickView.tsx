import { Check, ChevronLeft, ChevronRight, Pencil, Plus, SkipForward, Timer, Trash2, X } from 'lucide-react';
import { useEffect, useRef, type ReactElement } from 'react';
import { useApp } from '../../context/AppContext';
import type { PrepExerciseItem, PrepIconId, PrepPlan, PrepPlanMode, PrepSet, PrepTabataConfig } from '../../types';
import { cn } from '../../utils/cn';
import { formatDay } from '../../utils/dates';
import { haptic } from '../../utils/haptics';
import {
  computePrepCompletionPct,
  computePrepDurationMinutes,
  formatPrepDurationSeconds,
  formatPrepSet,
  formatPrepSetOutcome,
  hasPendingTimeOnlySets,
  isPrepSetMarked,
} from '../../utils/prep';
import { fmt } from '../../utils/search';
import { SearchInput } from '../common/Controls';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';
import { TaskCheckBox } from '../common/TaskCheckBox';
import { EmptyHint } from '../common/Tile';
import { PrepSetDetailEditor } from './PrepSetDetailEditor';

interface PrepLogQuickViewProps {
  showPicker: boolean;
  setShowPicker: (show: boolean) => void;
  pickerQuery: string;
  setPickerQuery: (query: string) => void;
  categoryPlans: PrepPlan[];
  catName: string;
  categoryIcon: PrepIconId;
  tone: string;
  targetDay: string;
  dockId?: string;
  focusCoexist: boolean;
  onClose: () => void;
  onPickPlan: (plan: PrepPlan) => void;
  onCreateNewOneOff: () => void;
  onSwitchToFullForm: () => void;
  quickTitle: string;
  quickMode: PrepPlanMode;
  quickDuration?: number;
  quickItems: Array<PrepExerciseItem & { done?: boolean }>;
  quickDone: boolean;
  quickTabata?: PrepTabataConfig;
  activeExIdx: number;
  onSelectExercise: (idx: number) => void;
  selectedSetIdx: number | null;
  onSelectSet: (idx: number | null) => void;
  inTrainingFocus: boolean;
  flexRunningOnActive: boolean;
  flexCountdownLabel?: string;
  onLaunchFlexTabata: () => void;
  onStopEarlyFlexTabata: () => void;
  onLaunchTabataInFocus: () => void;
  onVerdict: (status: 'DONE' | 'FAILED') => void;
  onPatchSet: (setIdx: number, updater: (set: PrepSet) => PrepSet) => void;
  onClearSet: (setIdx: number) => void;
  onToggleItemDone: (itemId: string) => void;
  onCompleteNonSetPlan: () => void;
  moreOptionsOpen: boolean;
  onToggleMoreOptions: () => void;
}

/**
 * Gymnast quick-log UI for `PrepLogModal`: plan preset picker and live set/checklist logger.
 */
export function PrepLogQuickView(props: PrepLogQuickViewProps): ReactElement {
  const {
    showPicker, setShowPicker, pickerQuery, setPickerQuery, categoryPlans, catName, categoryIcon,
    tone, targetDay, dockId, focusCoexist, onClose, onPickPlan, onCreateNewOneOff, onSwitchToFullForm,
    quickTitle, quickMode, quickDuration, quickItems, quickDone, quickTabata, activeExIdx,
    onSelectExercise, selectedSetIdx, onSelectSet, inTrainingFocus, flexRunningOnActive,
    flexCountdownLabel, onLaunchFlexTabata, onStopEarlyFlexTabata, onLaunchTabataInFocus,
    onVerdict, onPatchSet, onClearSet, onToggleItemDone, onCompleteNonSetPlan,
    moreOptionsOpen, onToggleMoreOptions,
  } = props;
  const { t, lang } = useApp();
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedSetIdx !== null) {
      stripRef.current?.scrollTo({ left: stripRef.current.scrollWidth, behavior: 'smooth' });
    }
  }, [selectedSetIdx, activeExIdx]);

  const filteredPlans = pickerQuery.trim()
    ? categoryPlans.filter((p) => p.name.toLowerCase().includes(pickerQuery.trim().toLowerCase()))
    : categoryPlans;

  if (showPicker) {
    return (
      <Modal
        title={catName}
        eyebrow={`${t.prep.pickPresetTitle} · ${formatDay(targetDay, lang)}`}
        onClose={onClose}
        tone={tone}
        dockId={dockId}
        focusCoexist={focusCoexist}
        headerAction={<span className="kh-tile-icon" aria-hidden="true"><PrepIcon id={categoryIcon} size={20} /></span>}
      >
        <div className="space-y-3">
          {categoryPlans.length > 4 && (
            <SearchInput value={pickerQuery} onChange={setPickerQuery} onClear={() => setPickerQuery('')} clearLabel={t.common.clear} placeholder={t.prep.historySearch} />
          )}
          <div className="space-y-2">
            {filteredPlans.map((plan) => {
              const dur = plan.durationMinutes ?? computePrepDurationMinutes(plan);
              const totalSets = plan.mode === 'SETS_REPS'
                ? plan.items.reduce((sum, it) => sum + (it.sets?.length ?? 0), 0)
                : 0;
              const summaryParts = [
                plan.mode === 'SETS_REPS' && totalSets > 0 ? `${totalSets} ${t.prep.sets.toLowerCase()}` : null,
                plan.items.length > 0 && plan.mode !== 'DURATION_FOCUS'
                  ? (plan.items.length === 1 ? t.prep.oneItem : fmt(t.prep.itemsCount, { n: plan.items.length }))
                  : null,
                dur > 0 ? `${dur} ${t.common.min}` : null,
              ].filter(Boolean);

              return (
                <button
                  key={plan.id}
                  type="button"
                  className="kh-inner pressable flex w-full items-center gap-2.5 p-3 text-left hover:bg-hover"
                  onClick={() => onPickPlan(plan)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="break-words whitespace-normal text-sm font-extrabold leading-snug">{plan.name}</span>
                      <span className="kh-tag" data-tone={tone}>{t.prep.modes[plan.mode]}</span>
                    </div>
                    {summaryParts.length > 0 && (
                      <div className="mt-0.5 text-xs font-semibold text-muted tabular-nums">
                        {summaryParts.join(' · ')}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
            {filteredPlans.length === 0 && (
              <EmptyHint variant="inset">{t.prep.emptyCategory}</EmptyHint>
            )}
          </div>

          <button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={onCreateNewOneOff}>
            <Plus size={16} strokeWidth={2.8} /> {t.prep.createNewOneOff}
          </button>
        </div>
      </Modal>
    );
  }

  const activeExercise = quickItems[activeExIdx];
  const activeSets = activeExercise?.sets ?? [];
  const totalPlanSets = quickItems.reduce((sum, it) => sum + (it.sets?.length ?? 0), 0);
  const donePlanSets = quickItems.reduce((sum, it) => sum + (it.sets?.filter(isPrepSetMarked).length ?? 0), 0);
  const completionPct = computePrepCompletionPct(quickItems);
  const hasSetTracking = quickMode === 'SETS_REPS' && totalPlanSets > 0;
  const nextPendingIdx = activeSets.findIndex((s) => !isPrepSetMarked(s));
  const activeTargetSet = nextPendingIdx !== -1 ? activeSets[nextPendingIdx] : undefined;
  const selectedSet = selectedSetIdx !== null ? activeSets[selectedSetIdx] : undefined;
  const activeHasPendingTime = hasPendingTimeOnlySets(quickItems, activeExIdx);

  return (
    <Modal
      title={catName}
      eyebrow={formatDay(targetDay, lang)}
      onClose={onClose}
      tone={tone}
      dockId={dockId}
      focusCoexist={focusCoexist}
      headerAction={<span className="kh-tile-icon" aria-hidden="true"><PrepIcon id={categoryIcon} size={20} /></span>}
    >
      <div className="space-y-4">
        {/* 1. Compact .kh-soft active plan header */}
        <div className="kh-soft space-y-2.5 p-3">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-base font-extrabold">{quickTitle || catName}</span>
                {hasSetTracking ? (
                  <span className="kh-tag tabular-nums" data-tone={completionPct !== undefined && completionPct >= 80 ? 'OK' : tone}>
                    {donePlanSets}/{totalPlanSets}
                  </span>
                ) : quickDone ? (
                  <span className="kh-tag" data-tone="OK">{t.prep.loggedBadge}</span>
                ) : null}
              </div>
              <div className="truncate text-xs font-semibold opacity-80 tabular-nums">
                {t.prep.modes[quickMode]}
                {quickDuration ? ` · ${quickDuration} ${t.common.min}` : ''}
              </div>
            </div>
            <button type="button" className="kh-mini-btn pressable" onClick={onSwitchToFullForm} aria-label={t.common.edit} title={t.common.edit}>
              <Pencil size={15} />
            </button>
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => setShowPicker(true)}>
              {t.common.change}
            </button>
          </div>

          {hasSetTracking && activeExercise && (
            <div className="flex items-center gap-2 border-t border-line pt-2">
              {quickItems.length > 1 && (
                <button
                  type="button"
                  className="kh-mini-btn pressable"
                  onClick={() => {
                    onSelectExercise((activeExIdx - 1 + quickItems.length) % quickItems.length);
                    onSelectSet(null);
                  }}
                  aria-label={t.common.back}
                  title={t.common.back}
                >
                  <ChevronLeft size={16} />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-extrabold">
                  <span className="mr-1 text-xs opacity-75 tabular-nums">{activeExIdx + 1}/{quickItems.length}.</span>
                  {activeExercise.name}
                </div>
                <div className="truncate text-xs font-semibold opacity-80 tabular-nums">
                  {activeTargetSet
                    ? `${fmt(t.prep.set, { n: nextPendingIdx + 1 })}/${activeSets.length} · ${formatPrepSet(activeTargetSet)}`
                    : `${activeSets.filter(isPrepSetMarked).length}/${activeSets.length} · ${t.prep.allSetsComplete}`}
                </div>
              </div>
              {inTrainingFocus && activeHasPendingTime && !flexRunningOnActive && (
                <button type="button" className="kh-btn pressable flex-none" data-size="sm" data-variant="tone" data-tone={tone} onClick={onLaunchFlexTabata} aria-label={t.focus.startFlexTabata} title={t.focus.startFlexTabata}>
                  <Timer size={14} /> {t.focus.startFlexTabata}
                </button>
              )}
              {inTrainingFocus && flexRunningOnActive && flexCountdownLabel && (
                <button type="button" className="kh-btn pressable flex-none" data-size="sm" data-variant="tone" data-tone="FAIL" onClick={onStopEarlyFlexTabata}>
                  <X size={14} strokeWidth={3} /> {flexCountdownLabel}
                </button>
              )}
              {quickItems.length > 1 && (
                <button
                  type="button"
                  className="kh-mini-btn pressable"
                  onClick={() => {
                    onSelectExercise((activeExIdx + 1) % quickItems.length);
                    onSelectSet(null);
                  }}
                  aria-label={t.common.next}
                  title={t.common.next}
                >
                  <ChevronRight size={16} />
                </button>
              )}
            </div>
          )}
        </div>

        {hasSetTracking ? (
          <>
            {/* 2. Big ✓ / ✗ buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" className="kh-verdict-lg pressable" data-tone="OK" disabled={!activeTargetSet} onClick={() => { haptic('success'); onVerdict('DONE'); }}>
                <Check size={30} strokeWidth={3.2} /> {t.log.success}
              </button>
              <button type="button" className="kh-verdict-lg pressable" data-tone="FAIL" disabled={!activeTargetSet} onClick={() => { haptic('light'); onVerdict('FAILED'); }}>
                <X size={30} strokeWidth={3.2} /> {t.log.fail}
              </button>
            </div>

            {/* 3. Live horizontal strip of set marks */}
            {activeSets.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <span className="kh-label !mb-0">{t.prep.sets}</span>
                  <span className="text-[0.8125rem] font-extrabold tabular-nums">
                    {activeSets.filter((s) => s.status === 'DONE').length}/{activeSets.length}
                  </span>
                </div>
                <div ref={stripRef} className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1.5" role="group" aria-label={t.prep.sets}>
                  {activeSets.map((set, idx) => {
                    const marked = isPrepSetMarked(set);
                    const isSelected = selectedSetIdx === idx;
                    const markTone = !marked
                      ? 'NEUTRAL'
                      : set.status === 'DONE'
                        ? 'OK'
                        : set.status === 'FAILED'
                          ? 'FAIL'
                          : 'NEUTRAL';
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!marked}
                        onClick={() => onSelectSet(idx)}
                        aria-pressed={isSelected}
                        aria-label={`${fmt(t.prep.set, { n: idx + 1 })}`}
                        className="pressable flex-none rounded-full disabled:opacity-45"
                      >
                        <span
                          className={cn('kh-mark', isSelected && 'anim-pop')}
                          data-size="lg"
                          data-tone={markTone}
                          data-selected={isSelected ? 'true' : undefined}
                        >
                          {!marked ? (
                            <span className="text-xs font-extrabold tabular-nums">{idx + 1}</span>
                          ) : set.status === 'DONE' ? (
                            <Check size={16} strokeWidth={3.2} />
                          ) : set.status === 'FAILED' ? (
                            <X size={16} strokeWidth={3.2} />
                          ) : (
                            <SkipForward size={14} />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. Selected set details card */}
            {selectedSet && selectedSetIdx !== null && isPrepSetMarked(selectedSet) ? (
              <div className="space-y-3 rounded-[20px] border border-line p-3.5">
                <div className="flex items-center gap-2">
                  <span
                    className="kh-mark"
                    data-tone={selectedSet.status === 'DONE' ? 'OK' : selectedSet.status === 'FAILED' ? 'FAIL' : 'NEUTRAL'}
                  >
                    {selectedSet.status === 'DONE'
                      ? <Check size={13} strokeWidth={3.2} />
                      : selectedSet.status === 'FAILED'
                        ? <X size={13} strokeWidth={3.2} />
                        : <SkipForward size={12} />}
                  </span>
                  <div className="min-w-0 flex-1 text-[0.9375rem] font-extrabold tabular-nums">
                    {fmt(t.prep.set, { n: selectedSetIdx + 1 })}
                    {' · '}
                    <span className="font-semibold text-muted">
                      {selectedSet.status === 'SKIPPED' ? t.prep.skipped : (formatPrepSetOutcome(selectedSet) || formatPrepSet(selectedSet))}
                    </span>
                  </div>
                  <button type="button" className="kh-mini-btn pressable" aria-label={t.common.delete} title={t.common.delete} onClick={() => onClearSet(selectedSetIdx)}>
                    <Trash2 size={18} />
                  </button>
                </div>

                <PrepSetDetailEditor
                  set={selectedSet}
                  tone={tone}
                  moreOpen={moreOptionsOpen}
                  onToggleMore={onToggleMoreOptions}
                  onPatchSet={(updater) => onPatchSet(selectedSetIdx, updater)}
                />
              </div>
            ) : activeSets.some(isPrepSetMarked) ? (
              <p className="text-center text-[0.8125rem] font-medium text-muted">{t.log.detailsHint}</p>
            ) : null}
          </>
        ) : (
          /* Compact immediate-log view for non-SETS_REPS modes */
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="kh-verdict-lg pressable flex-1" data-tone="OK" onClick={() => { haptic('success'); onCompleteNonSetPlan(); }}>
                <Check size={28} strokeWidth={3.2} /> {quickDone ? t.prep.loggedBadge : t.prep.quickLogAction}
              </button>
              {inTrainingFocus && quickMode === 'TABATA' && quickTabata && (
                <button type="button" className="kh-btn pressable" data-size="lg" data-variant="tone" data-tone="COND" onClick={onLaunchTabataInFocus}>
                  <Timer size={18} /> {t.focus.launchTabata}
                </button>
              )}
            </div>

            {quickItems.length > 0 && (
              <div className="space-y-1.5">
                {quickItems.map((item) => {
                  const checked = Boolean(item.done || quickDone);
                  const meta = [
                    item.reps ? `${item.reps} ${t.prep.repsShort}` : null,
                    item.durationSeconds ? formatPrepDurationSeconds(item.durationSeconds) : null,
                    item.restSeconds ? `${t.prep.rest} ${item.restSeconds}${t.prep.secShort}` : null,
                  ].filter(Boolean).join(' · ');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onToggleItemDone(item.id)}
                      aria-pressed={checked}
                      className="flex w-full items-center gap-2.5 rounded-xl bg-inset px-3 py-2 text-left hover:bg-hover"
                    >
                      <TaskCheckBox checked={checked} />
                      <span className="min-w-0 flex-1">
                        <span className={cn('block break-words whitespace-normal text-sm font-bold leading-snug', checked && 'line-through opacity-65')}>
                          {item.name}
                        </span>
                        {meta && <span className="text-xs font-semibold text-muted tabular-nums">{meta}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
