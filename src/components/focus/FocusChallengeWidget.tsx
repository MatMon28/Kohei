import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  Flag,
  Maximize2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus, useFocusClock } from '../../context/FocusContext';
import type { FocusToolSize } from '../../storage/focusSession';
import type { FocusChallengeMode, FocusChallengeSetup } from '../../types';
import { cn } from '../../utils/cn';
import {
  ALL_RANKING_RULES,
  defaultRankingRuleForMode,
  evaluateChallengeStandings,
  formatTimedClockMs,
  formatTimedSeconds,
  getChallengeTimedElapsedMs,
  type FocusChallengeSessionState,
} from '../../utils/focusChallenge';
import { uid } from '../../utils/ids';
import { Field, Segmented } from '../common/Controls';
import { KeypadNumField } from '../modals/NumericKeypadModal';
import { FocusNumericKeypad } from './FocusNumericKeypad';
import { FocusWidgetHeader } from './FocusWidgetHeader';

export interface ChallengeWidgetController {
  challenge: FocusChallengeSessionState;
  now: number;
  onSizeChange: (next: FocusToolSize) => void;
  onClose: () => void;
  updateChallengeSetup: (updater: (prev: FocusChallengeSetup) => FocusChallengeSetup) => void;
  startChallenge: () => void;
  selectChallengeParticipant: (index: number) => void;
  logChallengeValue: (value: number) => void;
  undoLastChallengeAttempt: () => void;
  toggleChallengeTimed: () => void;
  resetChallengeTimedClock: () => void;
  stepChallengeTimedCursor: (delta: -1 | 1) => void;
  editChallengeTimedSlot: (seconds: number) => void;
  endChallenge: () => void;
  setChallengeResultsMeta: (meta: { title?: string; note?: string }) => void;
  saveChallengeResult: () => void;
  rematchChallenge: () => void;
  newChallengeSetup: () => void;
  setupHeaderSlot?: ReactNode;
  widgetScope?: 'focus' | 'coach';
}

export function FocusChallengeWidget({
  size,
  coexistCompact = false,
  controller,
}: {
  size: FocusToolSize;
  coexistCompact?: boolean;
  controller?: ChallengeWidgetController;
}) {
  const { t, confirm } = useApp();
  const focus = useFocus();
  const focusNow = useFocusClock();

  const ch = controller ? controller.challenge : focus.session.challenge;
  const now = controller ? controller.now : focusNow;
  const onSizeChange = controller ? controller.onSizeChange : (next: FocusToolSize) => focus.setToolSize('challenge', next);
  const onClose = controller ? controller.onClose : () => focus.closeTool('challenge');
  const updateChallengeSetup = controller ? controller.updateChallengeSetup : focus.updateChallengeSetup;
  const startChallenge = controller ? controller.startChallenge : focus.startChallenge;
  const selectChallengeParticipant = controller ? controller.selectChallengeParticipant : focus.selectChallengeParticipant;
  const logChallengeValue = controller ? controller.logChallengeValue : focus.logChallengeValue;
  const undoLastChallengeAttempt = controller ? controller.undoLastChallengeAttempt : focus.undoLastChallengeAttempt;
  const toggleChallengeTimed = controller ? controller.toggleChallengeTimed : focus.toggleChallengeTimed;
  const resetChallengeTimedClock = controller ? controller.resetChallengeTimedClock : focus.resetChallengeTimedClock;
  const stepChallengeTimedCursor = controller ? controller.stepChallengeTimedCursor : focus.stepChallengeTimedCursor;
  const editChallengeTimedSlot = controller ? controller.editChallengeTimedSlot : focus.editChallengeTimedSlot;
  const endChallenge = controller ? controller.endChallenge : focus.endChallenge;
  const setChallengeResultsMeta = controller ? controller.setChallengeResultsMeta : focus.setChallengeResultsMeta;
  const saveChallengeResult = controller ? controller.saveChallengeResult : focus.saveChallengeResult;
  const rematchChallenge = controller ? controller.rematchChallenge : focus.rematchChallenge;
  const newChallengeSetup = controller ? controller.newChallengeSetup : focus.newChallengeSetup;
  const widgetScope = controller?.widgetScope ?? 'focus';
  const widgetAttrs = widgetScope === 'coach' ? { 'data-coach-widget': 'challenge' } : { 'data-focus-widget': 'challenge' };

  const { setup } = ch;
  const isStrip = size === 'STRIP';
  const isFull = size === 'FULL' && !coexistCompact;

  // Number keypad draft for FIXED_ATTEMPTS / TARGET_NUMBER
  const [numDraft, setNumDraft] = useState('');
  // Manual custom time keypad visibility & draft in TIMED mode (only opens when tapping pencil!)
  const [timedKeypadOpen, setTimedKeypadOpen] = useState(false);
  const [timedDraft, setTimedDraft] = useState('');

  const { inSetupOrder, ranked, leaderIds } = evaluateChallengeStandings(
    setup.participants,
    ch.attemptsByParticipant,
    setup.rankingRule,
    setup.mode,
    setup.targetNumber,
  );

  const activeParticipant = setup.participants[ch.activeParticipantIndex] ?? setup.participants[0];
  const leaderNames = ranked
    .filter((r) => leaderIds.has(r.participantId))
    .map((r) => r.name);

  const formatMetric = (val: number | null) => {
    if (val === null) return '—';
    if (setup.mode === 'TIMED' && setup.rankingRule !== 'FEWEST_ATTEMPTS') {
      return formatTimedSeconds(val);
    }
    return String(val);
  };

  // ---- STRIP VIEW ----
  if (isStrip) {
    const stripSummary =
      ch.step === 'SETUP'
        ? t.focus.challengeSetupTitle
        : ch.step === 'RESULTS'
          ? `${t.focus.resultsTitle}${leaderNames.length ? ` · ${leaderNames.join(', ')}` : ''}`
          : `${activeParticipant?.name ?? ''}${leaderNames.length ? ` · 1st: ${leaderNames[0]}` : ''}`;

    return (
      <section data-tone="PB" {...widgetAttrs} className="kh-tile flex items-center gap-2 px-2.5 py-1.5">
        <span className="grid size-7 flex-none place-items-center" data-tone-ink>
          <Trophy size={16} />
        </span>
        <div className="min-w-0 flex-1 truncate text-xs font-extrabold" data-tone-ink>
          {stripSummary}
        </div>
        {ch.step === 'LIVE' && setup.mode === 'TIMED' && (
          <button
            type="button"
            className="kh-btn pressable !min-h-8 !px-2.5 !text-xs"
            data-on-tile="true"
            onClick={toggleChallengeTimed}
          >
            {ch.timedStartedAt !== null ? <Pause size={13} /> : <Play size={13} />}
          </button>
        )}
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={() => onSizeChange('HALF')}
          aria-label={t.focus.layoutHalf}
          title={t.focus.layoutHalf}
        >
          <Maximize2 size={13} />
        </button>
        <button
          type="button"
          className="kh-tile-btn pressable !size-7"
          onClick={onClose}
          aria-label={t.common.close}
          title={t.common.close}
        >
          <X size={14} />
        </button>
      </section>
    );
  }

  const hasAnyAttempts = Object.values(ch.attemptsByParticipant).some((arr) => arr.length > 0);

  const handleEndChallenge = async () => {
    if (hasAnyAttempts) {
      const ok = await confirm({
        title: t.focus.endChallengeConfirmTitle,
        message: t.focus.endChallengeConfirmMsg,
        confirmLabel: t.focus.endChallenge,
      });
      if (!ok) return;
    }
    endChallenge();
  };

  const handleDiscardOrRun = async (action: () => void) => {
    if (!ch.savedLogId && hasAnyAttempts) {
      const ok = await confirm({
        title: t.focus.discardResultsTitle,
        message: t.focus.discardResultsMsg,
        confirmLabel: t.confirm.discard,
        danger: true,
      });
      if (!ok) return;
    }
    action();
  };

  // Timed slot inspection info
  const isInspectingPastSlot = setup.mode === 'TIMED' && ch.timedCursor < ch.timedEntries.length;
  const inspectedEntry = isInspectingPastSlot ? ch.timedEntries[ch.timedCursor] : null;
  const inspectedAthlete = inspectedEntry
    ? setup.participants.find((p) => p.id === inspectedEntry.participantId)
    : null;
  const inspectedValue = inspectedEntry
    ? ch.attemptsByParticipant[inspectedEntry.participantId]?.[inspectedEntry.attemptIndex]
    : undefined;
  const timedClockMs = getChallengeTimedElapsedMs(ch, now);
  const timedRunning = ch.timedStartedAt !== null;

  const openTimedEditKeypad = () => {
    const prefill =
      isInspectingPastSlot && inspectedValue !== undefined
        ? String(inspectedValue)
        : timedClockMs > 0
          ? (timedClockMs / 1000).toFixed(2)
          : '';
    setTimedDraft(prefill);
    setTimedKeypadOpen(true);
  };

  return (
    <section
      data-tone="PB"
      {...widgetAttrs}
      style={widgetScope === 'coach' ? undefined : { containerType: 'size' }}
      className={cn(
        'kh-tile flex min-h-0 flex-col overflow-hidden',
        widgetScope === 'coach'
          ? isFull
            ? 'min-h-[55dvh]'
            : 'min-h-[22rem] h-auto'
          : 'h-full',
      )}
    >
      <FocusWidgetHeader
        title={t.focus.challengeTitle}
        icon={<Trophy size={15} />}
        size={size}
        onSizeChange={onSizeChange}
        onClose={onClose}
        compact={coexistCompact}
      />

      <div
        className={cn(
          'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain',
          coexistCompact ? 'gap-2 px-2.5 pb-2.5' : isFull ? 'gap-3.5 px-4 pb-5' : 'gap-2.5 px-3 pb-3',
        )}
      >
        {/* STEP 1: QUICK SETUP (inside .kh-inner so labels sit on --bg-card) */}
        {ch.step === 'SETUP' && (
          <div className={cn('kh-inner flex min-h-0 flex-1 flex-col gap-3 p-3', coexistCompact && 'flex-none')}>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
              {controller?.setupHeaderSlot}
              <Field label={t.focus.challengeMode}>
              <Segmented
                value={setup.mode}
                label={t.focus.challengeMode}
                onChange={(nextMode: FocusChallengeMode) =>
                  updateChallengeSetup((prev) => ({
                    ...prev,
                    mode: nextMode,
                    rankingRule: defaultRankingRuleForMode(nextMode),
                  }))
                }
                options={[
                  { value: 'FIXED_ATTEMPTS', label: t.focus.modeFixed },
                  { value: 'TARGET_NUMBER', label: t.focus.modeTarget },
                  { value: 'TIMED', label: t.focus.modeTimed },
                ]}
              />
            </Field>

            {setup.mode === 'FIXED_ATTEMPTS' && (
              <Field label={t.focus.attemptsPerAthlete}>
                <KeypadNumField
                  label={t.focus.attemptsPerAthlete}
                  value={setup.fixedAttemptsCount ?? 5}
                  onChange={(v) =>
                    updateChallengeSetup((prev) => ({
                      ...prev,
                      fixedAttemptsCount: Math.max(1, Math.round(v ?? 1)),
                    }))
                  }
                  min={1}
                  max={999}
                  allowEmpty={false}
                  tone="PB"
                  size="sm"
                />
              </Field>
            )}

            {setup.mode === 'TARGET_NUMBER' && (
              <Field label={t.focus.targetValue}>
                <KeypadNumField
                  label={t.focus.targetValue}
                  value={setup.targetNumber ?? 50}
                  onChange={(v) =>
                    updateChallengeSetup((prev) => ({
                      ...prev,
                      targetNumber: Math.max(1, v ?? 1),
                    }))
                  }
                  min={1}
                  max={9999}
                  allowEmpty={false}
                  tone="PB"
                  size="sm"
                />
              </Field>
            )}

            <Field label={t.focus.turnOrder}>
              <Segmented
                value={setup.orderMode}
                label={t.focus.turnOrder}
                onChange={(orderMode) => updateChallengeSetup((prev) => ({ ...prev, orderMode }))}
                options={[
                  { value: 'TURN_BASED', label: t.focus.orderTurnBased },
                  { value: 'FREE', label: t.focus.orderFree },
                ]}
              />
            </Field>

            <Field label={t.focus.rankingRule}>
              <div className="flex flex-wrap gap-1.5">
                {ALL_RANKING_RULES.map((rule) => (
                  <button
                    key={rule}
                    type="button"
                    className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                    data-tone="PB"
                    aria-pressed={setup.rankingRule === rule}
                    onClick={() => updateChallengeSetup((prev) => ({ ...prev, rankingRule: rule }))}
                  >
                    {t.focus.rankingRules[rule]}
                  </button>
                ))}
              </div>
            </Field>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="kh-label !mb-0">{t.focus.participants}</span>
                <button
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                  onClick={() =>
                    updateChallengeSetup((prev) => ({
                      ...prev,
                      participants: [
                        ...prev.participants,
                        { id: uid(), name: `${t.focus.athleteN.replace('{n}', String(prev.participants.length + 1))}` },
                      ],
                    }))
                  }
                >
                  <Plus size={12} /> {t.common.add}
                </button>
              </div>
              <div className="space-y-1.5">
                {setup.participants.map((p, idx) => (
                  <div key={p.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      className="kh-input !min-h-9 flex-1 !text-sm"
                      value={p.name}
                      onChange={(e) =>
                        updateChallengeSetup((prev) => ({
                          ...prev,
                          participants: prev.participants.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item,
                          ),
                        }))
                      }
                      aria-label={`${t.focus.participants} ${idx + 1}`}
                    />
                    {setup.participants.length > 1 && (
                      <button
                        type="button"
                        className="kh-mini-btn pressable !size-9"
                        onClick={() =>
                          updateChallengeSetup((prev) => ({
                            ...prev,
                            participants: prev.participants.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={t.common.remove}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            </div>

            <button
              type="button"
              data-variant="solid"
              onClick={startChallenge}
              className="kh-btn pressable w-full flex-none"
              data-size="lg"
            >
              <Play size={17} /> {t.focus.startChallenge}
            </button>
          </div>
        )}

        {/* STEP 2: LIVE SCOREBOARD (Fixed setup order, Crown on 1st place(s)) */}
        {ch.step === 'LIVE' && (
          <div className={cn('flex min-h-0 flex-1 flex-col', coexistCompact ? 'gap-1.5' : 'gap-2.5')}>
            {/* Scoreboard Rows (never reordered while competing) */}
            <div className={cn('min-h-0 space-y-1.5 overflow-y-auto pr-0.5', coexistCompact ? 'max-h-24' : 'flex-1')}>
              {inSetupOrder.map((row, idx) => {
                const isSelected = idx === ch.activeParticipantIndex;
                const isLeader = leaderIds.has(row.participantId);
                return (
                  <button
                    key={row.participantId}
                    type="button"
                    disabled={setup.mode === 'TIMED' && timedRunning}
                    onClick={() => {
                      setNumDraft('');
                      selectChallengeParticipant(idx);
                    }}
                    className={cn(
                      'kh-inner pressable flex w-full items-center gap-2 px-2.5 py-2 text-left transition-shadow',
                      isSelected && 'shadow-[inset_0_0_0_2px_var(--text-primary)]',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isLeader && (
                          <Crown
                            size={14}
                            className="flex-none text-tone-accent"
                            aria-label={t.focus.leaderBadge}
                          />
                        )}
                        <span className="truncate text-sm font-extrabold">{row.name}</span>
                        {isSelected && (
                          <span className="kh-tag flex-none" data-tone="PB">
                            {t.focus.turnBadge}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {row.attempts.length > 0 ? (
                          row.attempts.map((val, aIdx) => (
                            <span key={aIdx} className="kh-tag tabular-nums">
                              {setup.mode === 'TIMED' ? formatTimedSeconds(val) : val}
                            </span>
                          ))
                        ) : (
                          <span className="text-[0.6875rem] font-semibold text-muted">—</span>
                        )}
                      </div>
                    </div>
                    <div className="flex-none text-right">
                      <div className="text-base font-extrabold tabular-nums">{formatMetric(row.metricValue)}</div>
                      {setup.mode === 'FIXED_ATTEMPTS' && (
                        <div className="text-[0.6875rem] font-bold text-muted tabular-nums">
                          {row.attempts.length}/{setup.fixedAttemptsCount ?? 5}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Number Entry Modes: Tactile Numeric Keypad */}
            {setup.mode !== 'TIMED' ? (
              <div className="kh-inner mt-auto space-y-2 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-muted">
                      {activeParticipant?.name}
                    </div>
                    <div className="text-2xl font-extrabold tabular-nums leading-tight">
                      {numDraft || '0'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="sm"
                    onClick={undoLastChallengeAttempt}
                    aria-label={t.common.undo}
                  >
                    <Undo2 size={14} /> {t.common.undo}
                  </button>
                </div>

                <FocusNumericKeypad
                  value={numDraft}
                  onChange={setNumDraft}
                  onSubmit={() => {
                    const n = parseFloat(numDraft);
                    if (!Number.isFinite(n)) return;
                    logChallengeValue(n);
                    setNumDraft('');
                  }}
                  allowDecimal
                  compact={coexistCompact || !isFull}
                  tone="PB"
                />
              </div>
            ) : (
              /* TIMED Mode: Zero-drift stopwatch + Pencil modify icon + Prev/Next below timer */
              <div className="kh-inner mt-auto flex flex-col items-center gap-2 p-3">
                <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
                  {isInspectingPastSlot && inspectedAthlete
                    ? `${inspectedAthlete.name} · #${inspectedEntry!.attemptIndex + 1}`
                    : activeParticipant?.name}
                </div>

                {/* Readout + Modify (Pencil) icon right next to the time readout */}
                <div className="flex items-center justify-center gap-2">
                  <div
                    className={cn(
                      'font-extrabold tabular-nums tracking-tight leading-none',
                      coexistCompact ? 'text-2xl' : 'text-[clamp(2rem,16cqh,5rem)]',
                    )}
                  >
                    {timedRunning
                      ? formatTimedClockMs(timedClockMs)
                      : isInspectingPastSlot && inspectedValue !== undefined
                        ? formatTimedSeconds(inspectedValue)
                        : formatTimedClockMs(timedClockMs)}
                  </div>
                  <button
                    type="button"
                    className="kh-mini-btn pressable"
                    onClick={() => (timedKeypadOpen ? setTimedKeypadOpen(false) : openTimedEditKeypad())}
                    aria-label={t.focus.editTime}
                    title={t.focus.editTime}
                    disabled={timedRunning}
                  >
                    <Pencil size={16} />
                  </button>
                </div>

                {/* Previous (<-) & Next (->) navigation directly below the timer */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="sm"
                    disabled={timedRunning || ch.timedCursor <= 0}
                    onClick={() => stepChallengeTimedCursor(-1)}
                    aria-label={t.focus.prevTime}
                  >
                    <ArrowLeft size={14} /> {t.focus.prevShort}
                  </button>
                  <span className="text-xs font-bold text-muted tabular-nums">
                    {isInspectingPastSlot
                      ? `${ch.timedCursor + 1}/${ch.timedEntries.length}`
                      : `${ch.timedEntries.length + 1}`}
                  </span>
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-size="sm"
                    disabled={timedRunning || ch.timedCursor >= ch.timedEntries.length}
                    onClick={() => stepChallengeTimedCursor(1)}
                    aria-label={t.focus.nextTime}
                  >
                    {t.focus.nextShort} <ArrowRight size={14} />
                  </button>
                </div>

                {/* Numeric keypad with decimal `.` opens ONLY when user taps the modify pencil icon */}
                {timedKeypadOpen ? (
                  <div className="w-full space-y-2 border-t border-line pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-extrabold tabular-nums">
                        {timedDraft || '0'} {t.prep.secShort}
                      </span>
                      <button
                        type="button"
                        className="kh-mini-btn pressable !size-7"
                        onClick={() => setTimedKeypadOpen(false)}
                        aria-label={t.common.close}
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <FocusNumericKeypad
                      value={timedDraft}
                      onChange={setTimedDraft}
                      onSubmit={() => {
                        const sec = parseFloat(timedDraft);
                        if (Number.isFinite(sec) && sec >= 0) {
                          editChallengeTimedSlot(sec);
                          setTimedKeypadOpen(false);
                        }
                      }}
                      allowDecimal
                      compact
                      tone="PB"
                    />
                  </div>
                ) : (
                  <div className="flex w-full max-w-sm items-center gap-2">
                    <button
                      type="button"
                      data-variant="solid"
                      onClick={toggleChallengeTimed}
                      className={cn(
                        'kh-btn pressable flex-1 font-extrabold',
                        isFull ? '!min-h-14 text-lg' : coexistCompact ? '!min-h-9 text-xs' : '!min-h-11',
                      )}
                    >
                      {timedRunning ? <Pause size={isFull ? 22 : 17} /> : <Play size={isFull ? 22 : 17} />}
                      {timedRunning
                        ? t.focus.stopAndRecord
                        : isInspectingPastSlot
                          ? t.focus.reRecord
                          : t.focus.start}
                    </button>
                    {timedRunning && (
                      <button
                        type="button"
                        onClick={resetChallengeTimedClock}
                        className={cn(
                          'kh-btn pressable',
                          isFull ? '!min-h-14 !px-4 text-base' : coexistCompact ? '!min-h-9 !px-2.5 text-xs' : '!min-h-11 !px-3',
                        )}
                        aria-label={t.common.cancel}
                        title={t.common.cancel}
                      >
                        <RotateCcw size={isFull ? 20 : 16} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Live Footer Action Bar (End Challenge moved out of header to prevent accidental taps) */}
            <div className="flex items-center justify-end pt-0.5">
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                onClick={() => void handleEndChallenge()}
              >
                <Flag size={13} /> {t.focus.endChallenge}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: RESULTS VIEW (explicit Save only) */}
        {ch.step === 'RESULTS' && (
          <div className="flex flex-1 min-h-0 flex-col gap-3">
            <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-0.5">
              {ranked.map((row) => (
                <div key={row.participantId} className="kh-inner flex items-center gap-2.5 px-3 py-2.5">
                  <span
                    data-tone={row.rank === 1 && row.metricValue !== null ? 'PB' : undefined}
                    className="kh-tag flex-none font-extrabold tabular-nums"
                  >
                    #{row.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {row.rank === 1 && row.metricValue !== null && (
                        <Crown size={14} className="flex-none text-tone-accent" />
                      )}
                      <span className="truncate text-sm font-extrabold">{row.name}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {row.attempts.map((val, i) => (
                        <span key={i} className="kh-tag tabular-nums">
                          {setup.mode === 'TIMED' ? formatTimedSeconds(val) : val}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="text-base font-extrabold tabular-nums">{formatMetric(row.metricValue)}</div>
                </div>
              ))}
            </div>

            <div className="kh-inner space-y-2 p-2.5">
              <input
                type="text"
                className="kh-input !min-h-9 !text-sm"
                value={ch.resultsTitle}
                onChange={(e) => setChallengeResultsMeta({ title: e.target.value })}
                placeholder={t.focus.challengeTitlePlaceholder}
                disabled={Boolean(ch.savedLogId)}
              />
              <input
                type="text"
                className="kh-input !min-h-9 !text-sm"
                value={ch.resultsNote}
                onChange={(e) => setChallengeResultsMeta({ note: e.target.value })}
                placeholder={t.focus.counterNotePlaceholder}
                disabled={Boolean(ch.savedLogId)}
              />
              <button
                type="button"
                data-variant="solid"
                disabled={Boolean(ch.savedLogId)}
                onClick={saveChallengeResult}
                className="kh-btn pressable w-full"
              >
                {ch.savedLogId ? <Check size={16} /> : <Save size={16} />}
                {ch.savedLogId ? t.focus.savedToHistory : t.common.save}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="kh-btn pressable" onClick={() => void handleDiscardOrRun(rematchChallenge)}>
                <RotateCcw size={15} /> {t.focus.rematch}
              </button>
              <button type="button" className="kh-btn pressable" onClick={() => void handleDiscardOrRun(newChallengeSetup)}>
                <Plus size={15} /> {t.focus.newChallenge}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
