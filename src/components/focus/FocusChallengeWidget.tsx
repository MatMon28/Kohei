import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Flag,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trophy,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus, useFocusClock } from '../../context/FocusContext';
import type { FocusToolSize } from '../../storage/focusSession';
import type { FocusChallengeSetup } from '../../types';
import { cn } from '../../utils/cn';
import {
  evaluateChallengeStandings,
  formatTimedClockMs,
  formatTimedSeconds,
  getChallengeTimedElapsedMs,
  type FocusChallengeSessionState,
} from '../../utils/focusChallenge';
import { NumericKeypad } from '../common/NumericKeypad';
import { NumericKeypadModal } from '../modals/NumericKeypadModal';
import { ChallengeResultsStep, ChallengeSetupStep } from './FocusChallengeSubparts';
import { FocusWidgetHeader, FocusWidgetStrip } from './FocusWidgetHeader';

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
  const widgetAttrs: Record<string, string> =
    widgetScope === 'coach' ? { 'data-coach-widget': 'challenge' } : { 'data-focus-widget': 'challenge' };

  const { setup } = ch;
  const isStrip = size === 'STRIP';
  const isFull = size === 'FULL' && !coexistCompact;

  // Number keypad draft for FIXED_ATTEMPTS / TARGET_NUMBER
  const [numDraft, setNumDraft] = useState('');
  // Manual custom time keypad modal visibility in TIMED mode (opens when tapping pencil)
  const [timedKeypadOpen, setTimedKeypadOpen] = useState(false);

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

    const timedToggleLabel = ch.timedStartedAt !== null ? t.focus.pause : t.focus.start;

    return (
      <FocusWidgetStrip
        tone="PB"
        widgetAttrs={widgetAttrs}
        icon={<Trophy size={16} />}
        onExpandHalf={() => onSizeChange('HALF')}
        onExpandFull={coexistCompact ? undefined : () => onSizeChange('FULL')}
        onClose={onClose}
        actions={
          ch.step === 'LIVE' && setup.mode === 'TIMED' ? (
            <button
              type="button"
              className="kh-btn pressable !min-h-8 !px-2.5 !text-xs"
              data-on-tile="true"
              onClick={toggleChallengeTimed}
              aria-label={timedToggleLabel}
              title={timedToggleLabel}
            >
              {ch.timedStartedAt !== null ? <Pause size={13} /> : <Play size={13} />}
            </button>
          ) : undefined
        }
      >
        <div className="min-w-0 flex-1 truncate text-xs font-extrabold" data-tone-ink>
          {stripSummary}
        </div>
      </FocusWidgetStrip>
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
  const timedPrefillValue =
    isInspectingPastSlot && inspectedValue !== undefined
      ? inspectedValue
      : timedClockMs > 0
        ? Number((timedClockMs / 1000).toFixed(2))
        : undefined;

  return (
    <section
      data-tone="PB"
      {...widgetAttrs}
      style={{ containerType: 'size' }}
      className="kh-tile flex min-h-0 h-full flex-col overflow-hidden"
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
        {/* STEP 1: QUICK SETUP */}
        {ch.step === 'SETUP' && (
          <ChallengeSetupStep
            setup={setup}
            coexistCompact={coexistCompact}
            setupHeaderSlot={controller?.setupHeaderSlot}
            updateChallengeSetup={updateChallengeSetup}
            onStart={startChallenge}
          />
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
                    aria-pressed={isSelected}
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
                    title={t.common.undo}
                  >
                    <Undo2 size={14} /> {t.common.undo}
                  </button>
                </div>

                <NumericKeypad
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
                    onClick={() => setTimedKeypadOpen(true)}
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
                    title={t.focus.prevTime}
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
                    title={t.focus.nextTime}
                  >
                    {t.focus.nextShort} <ArrowRight size={14} />
                  </button>
                </div>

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
          <ChallengeResultsStep
            setup={setup}
            ranked={ranked}
            resultsTitle={ch.resultsTitle}
            resultsNote={ch.resultsNote}
            savedLogId={ch.savedLogId}
            formatMetric={formatMetric}
            setChallengeResultsMeta={setChallengeResultsMeta}
            onSave={saveChallengeResult}
            onRematch={() => void handleDiscardOrRun(rematchChallenge)}
            onNewSetup={() => void handleDiscardOrRun(newChallengeSetup)}
          />
        )}
      </div>

      {timedKeypadOpen && (
        <NumericKeypadModal
          title={t.focus.editTime}
          initialValue={timedPrefillValue}
          suffix={t.prep.secShort}
          allowDecimal
          allowEmpty={false}
          min={0}
          max={9999}
          tone="PB"
          onSave={(sec) => {
            if (typeof sec === 'number' && sec >= 0) editChallengeTimedSlot(sec);
          }}
          onClose={() => setTimedKeypadOpen(false)}
        />
      )}
    </section>
  );
}
