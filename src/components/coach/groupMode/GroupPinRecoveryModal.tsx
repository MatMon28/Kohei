import { AlertTriangle, CheckCircle2, Clock, Download, KeyRound, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { loadStateForProfile } from '../../../storage/repository';
import type { CoachGroupModeSettings } from '../../../types';
import { backupFilename, buildScopedBackupPayload } from '../../../utils/backup';
import { cn } from '../../../utils/cn';
import {
  clearPinLockout,
  formatCooldownDuration,
  getRemainingCooldownMs,
  hasCoachRecovery,
  normalizeRecoveryAnswer,
  readPinLockout,
  recordFailedRecoveryAttempt,
  verifyRecoveryAnswer,
} from '../../../utils/coachPin';
import { canShareFile, saveLocalFile, shareLocalFile, withSize } from '../../../utils/fileExport';
import { haptic } from '../../../utils/haptics';
import { fmt } from '../../../utils/search';
import { Field } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { NumericKeypad } from '../../common/NumericKeypad';
import { SaveOrShareModal } from '../../modals/SaveOrShareModal';

const PIN_COMMIT_DELAY_MS = 150;

export interface RecoveryQuestionDraft {
  question: string;
  answer: string;
}

/**
 * Reusable recovery question + answer form shared between first-time PIN setup
 * (`GroupPinModal`) and standalone editing (`GroupRecoverySetupModal`).
 */
export function RecoveryQuestionForm({
  initialQuestion = '',
  submitLabel,
  onSubmit,
}: {
  initialQuestion?: string;
  submitLabel: string;
  onSubmit: (draft: RecoveryQuestionDraft) => void;
}) {
  const { t } = useAppState();
  const gm = t.coach.groupMode;
  const [question, setQuestion] = useState(initialQuestion);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);

  const presets = [gm.recoveryPreset1, gm.recoveryPreset2, gm.recoveryPreset3];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQ = question.trim();
    const cleanA = normalizeRecoveryAnswer(answer);
    if (cleanQ.length < 3) {
      setError(gm.recoveryQuestionRequired);
      return;
    }
    if (cleanA.length < 2) {
      setError(gm.recoveryAnswerRequired);
      return;
    }
    haptic('success');
    onSubmit({ question: cleanQ, answer: answer.trim() });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <p className="text-xs font-medium leading-relaxed text-muted">{gm.recoverySetupPrompt}</p>

      <div className="space-y-1.5">
        <div className="kh-label">{gm.recoveryPresetsLabel}</div>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const active = question.trim() === preset;
            return (
              <button
                key={preset}
                type="button"
                data-tone="COND"
                aria-pressed={active}
                onClick={() => {
                  setQuestion(preset);
                  setError(null);
                }}
                className={cn(
                  'pressable rounded-xl border px-2.5 py-1 text-left text-xs font-bold transition-colors',
                  active
                    ? 'border-tone-border bg-tone text-tone-ink'
                    : 'border-line bg-inset text-muted hover:bg-hover hover:text-ink',
                )}
              >
                {preset}
              </button>
            );
          })}
        </div>
      </div>

      <Field label={gm.recoveryQuestionLabel}>
        <input
          type="text"
          className="kh-input"
          value={question}
          maxLength={160}
          placeholder={gm.recoveryQuestionPlaceholder}
          onChange={(e) => {
            setQuestion(e.target.value);
            setError(null);
          }}
        />
      </Field>

      <Field label={gm.recoveryAnswerLabel} hint={gm.recoveryAnswerHint}>
        <input
          type="text"
          className="kh-input"
          value={answer}
          maxLength={120}
          autoComplete="off"
          placeholder={gm.recoveryAnswerPlaceholder}
          onChange={(e) => {
            setAnswer(e.target.value);
            setError(null);
          }}
        />
      </Field>

      {error && (
        <p className="text-xs font-extrabold text-fail-accent" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="kh-btn pressable w-full" data-variant="tone" data-tone="COND" data-size="lg">
        <KeyRound size={16} />
        {submitLabel}
      </button>
    </form>
  );
}

/**
 * Standalone modal for creating or updating the Coach PIN recovery question & answer.
 */
export function GroupRecoverySetupModal({
  initialQuestion = '',
  onSave,
  onClose,
}: {
  initialQuestion?: string;
  onSave: (draft: RecoveryQuestionDraft) => void;
  onClose: () => void;
}) {
  const { t } = useAppState();
  const gm = t.coach.groupMode;
  return (
    <Modal
      title={gm.recoverySetupTitle}
      onClose={onClose}
      fitContent
      tone="COND"
      headerAction={
        <span className="kh-tile-icon" data-tone="COND" data-tone-ink aria-hidden="true">
          <KeyRound size={18} />
        </span>
      }
    >
      <RecoveryQuestionForm
        initialQuestion={initialQuestion}
        submitLabel={gm.recoveryUpdateBtn}
        onSubmit={onSave}
      />
    </Modal>
  );
}

interface PendingEmergencyBackup {
  content: string;
  name: string;
}

export interface GroupPinRecoveryModalProps {
  settings: Partial<CoachGroupModeSettings>;
  /** Called after the recovery answer is verified and the coach chooses a new 4-digit PIN. */
  onRecovered: (newPin: string) => void;
  /** Called when the coach confirms a full emergency reset (after optionally exporting a backup). */
  onEmergencyReset: () => Promise<void>;
  onClose: () => void;
}

/**
 * Multi-step Coach PIN recovery dialog:
 * 1. Answer recovery question (with persistent retry cooldowns) -> choose new 4-digit PIN.
 * 2. If the coach cannot remember the answer (or none was set), export a PIN-free JSON backup
 *    before performing a guarded full reset.
 */
export function GroupPinRecoveryModal({
  settings,
  onRecovered,
  onEmergencyReset,
  onClose,
}: GroupPinRecoveryModalProps) {
  const { state, isCoach, profiles, t } = useAppState();
  const gm = t.coach.groupMode;
  const hasRecovery = hasCoachRecovery(settings);

  const [stage, setStage] = useState<'ANSWER' | 'NEW_PIN' | 'EMERGENCY'>(
    hasRecovery ? 'ANSWER' : 'EMERGENCY',
  );
  const [answer, setAnswer] = useState('');
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | undefined>(() => readPinLockout().recoveryLockedUntil);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // New PIN creation after recovery verification
  const [pinStep, setPinStep] = useState<'FIRST' | 'CONFIRM'>('FIRST');
  const [firstPin, setFirstPin] = useState('');
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const commitTimerRef = useRef<number | null>(null);
  const committingRef = useRef(false);

  const clearPinCommitTimer = () => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    committingRef.current = false;
  };

  useEffect(() => clearPinCommitTimer, []);
  useEffect(() => {
    if (stage !== 'NEW_PIN') clearPinCommitTimer();
  }, [stage]);

  // Emergency backup & reset state
  const [exporting, setExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [pendingBackup, setPendingBackup] = useState<PendingEmergencyBackup | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);

  const cooldownMs = getRemainingCooldownMs(lockedUntil, nowMs);
  const isCoolingDown = cooldownMs > 0;

  useEffect(() => {
    if (!isCoolingDown) return;
    const id = window.setInterval(() => {
      const tNow = Date.now();
      setNowMs(tNow);
      if (getRemainingCooldownMs(lockedUntil, tNow) === 0) {
        setLockedUntil(undefined);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [isCoolingDown, lockedUntil]);

  const handleVerifyAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    const tNow = Date.now();
    setNowMs(tNow);
    const currentLock = readPinLockout(tNow).recoveryLockedUntil;
    if (getRemainingCooldownMs(currentLock, tNow) > 0) {
      setLockedUntil(currentLock);
      return;
    }

    if (verifyRecoveryAnswer(answer, settings)) {
      haptic('success');
      clearPinLockout();
      setLockedUntil(undefined);
      setAnswerError(null);
      setStage('NEW_PIN');
      return;
    }

    haptic('light');
    const result = recordFailedRecoveryAttempt(tNow);
    setLockedUntil(result.state.recoveryLockedUntil);
    if (result.cooldownMs > 0) {
      setAnswerError(null);
    } else if (result.attemptsUntilCooldown <= 1) {
      setAnswerError(fmt(gm.recoveryWrongAttemptsLeft, { n: result.attemptsUntilCooldown }));
    } else {
      setAnswerError(gm.recoveryWrongError);
    }
  };

  const handlePinComplete = (code: string) => {
    if (code.length !== 4) return;
    if (pinStep === 'FIRST') {
      haptic('light');
      setFirstPin(code);
      setPinValue('');
      setPinError(null);
      setPinStep('CONFIRM');
      return;
    }
    if (code === firstPin) {
      haptic('success');
      clearPinLockout();
      onRecovered(code);
    } else {
      haptic('light');
      setPinError(gm.pinMismatchError);
      setFirstPin('');
      setPinValue('');
      setPinStep('FIRST');
    }
  };

  const handlePinCompleteRef = useRef(handlePinComplete);
  useEffect(() => {
    handlePinCompleteRef.current = handlePinComplete;
  });

  const handleClose = () => {
    clearPinCommitTimer();
    onClose();
  };

  const handlePinChange = (next: string) => {
    if (committingRef.current) return;
    const clean = next.replace(/\D/g, '').slice(0, 4);
    setPinError(null);
    setPinValue(clean);
    if (clean.length === 4) {
      committingRef.current = true;
      commitTimerRef.current = window.setTimeout(() => {
        commitTimerRef.current = null;
        committingRef.current = false;
        handlePinCompleteRef.current(clean);
      }, PIN_COMMIT_DELAY_MS);
    }
  };

  const runEmergencySave = async (action: () => Promise<{ cancelled?: boolean; bytes?: number }>, filename: string) => {
    setExportError(null);
    try {
      const res = await action();
      if (res.cancelled || typeof res.bytes !== 'number') return;
      haptic('success');
      setExportSuccess(withSize(fmt(gm.emergencyExportSuccess, { name: filename }), res.bytes));
    } catch {
      setExportError(t.backup.exportError);
    }
  };

  const handleExportBackup = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const hasBoth = profiles.length > 1;
      const content = await buildScopedBackupPayload({
        activeState: state,
        profiles,
        isCoach,
        scope: hasBoth ? 'BOTH' : 'COACH',
        loadProfileState: loadStateForProfile,
      });
      const name = backupFilename();
      if (canShareFile(content, name)) {
        setPendingBackup({ content, name });
      } else {
        await runEmergencySave(() => saveLocalFile(content, name), name);
      }
    } catch {
      setExportError(t.backup.exportError);
    } finally {
      setExporting(false);
    }
  };

  const confirmWord = gm.emergencyConfirmWord;
  const canConfirmReset = !resetting && confirmText.trim().toUpperCase() === confirmWord.toUpperCase();

  const handleEmergencyReset = async () => {
    if (!canConfirmReset) return;
    setResetting(true);
    try {
      await onEmergencyReset();
    } finally {
      setResetting(false);
    }
  };

  const title =
    stage === 'EMERGENCY'
      ? gm.emergencyTitle
      : stage === 'NEW_PIN'
        ? pinStep === 'CONFIRM'
          ? gm.pinConfirmTitle
          : gm.pinCreateTitle
        : gm.recoveryModalTitle;

  const modalTone = stage === 'EMERGENCY' ? 'FAIL' : 'COND';

  return (
    <>
      <Modal
        title={title}
        onClose={handleClose}
        fitContent
        tone={modalTone}
        headerAction={
          <span className="kh-tile-icon" data-tone={modalTone} data-tone-ink aria-hidden="true">
            {stage === 'EMERGENCY' ? <ShieldAlert size={18} /> : <KeyRound size={18} />}
          </span>
        }
      >
        {stage === 'ANSWER' && (
          <form onSubmit={handleVerifyAnswer} className="space-y-4">
            <p className="text-xs font-medium leading-relaxed text-muted">{gm.recoveryAnswerPrompt}</p>

            <div className="kh-card p-3" data-tone="COND">
              <div className="kh-label">{gm.recoveryQuestionLabel}</div>
              <p className="mt-1 text-sm font-extrabold text-ink">{settings.recoveryQuestion}</p>
            </div>

            <Field label={gm.recoveryAnswerLabel} hint={gm.recoveryAnswerHint}>
              <input
                type="text"
                className="kh-input"
                value={answer}
                maxLength={120}
                autoComplete="off"
                disabled={isCoolingDown}
                placeholder={gm.recoveryAnswerPlaceholder}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  setAnswerError(null);
                }}
              />
            </Field>

            {isCoolingDown && (
              <div
                role="alert"
                data-tone="FAIL"
                className="flex items-center gap-2 rounded-2xl border border-fail-border bg-fail/40 px-3 py-2 text-xs font-extrabold text-fail-accent tabular-nums"
              >
                <Clock size={15} className="shrink-0" aria-hidden="true" />
                <span>{fmt(gm.pinCooldownNotice, { time: formatCooldownDuration(cooldownMs) })}</span>
              </div>
            )}

            {!isCoolingDown && answerError && (
              <p className="text-xs font-extrabold text-fail-accent" role="alert">
                {answerError}
              </p>
            )}

            <button
              type="submit"
              disabled={isCoolingDown || !answer.trim()}
              className="kh-btn pressable w-full"
              data-variant="tone"
              data-tone="COND"
              data-size="lg"
            >
              {gm.recoveryVerifyBtn}
            </button>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                className="text-xs font-bold text-muted underline-offset-2 hover:text-ink hover:underline"
                onClick={handleClose}
              >
                {gm.emergencyBackBtn}
              </button>
              <button
                type="button"
                className="text-xs font-bold text-fail-accent underline-offset-2 hover:underline"
                onClick={() => setStage('EMERGENCY')}
              >
                {gm.recoveryCantRememberBtn}
              </button>
            </div>
          </form>
        )}

        {stage === 'NEW_PIN' && (
          <div className="mx-auto max-w-[18rem] space-y-4">
            <p className="text-center text-xs font-semibold leading-relaxed text-muted">
              {gm.recoveryNewPinPrompt}
            </p>

            <div className="flex items-center justify-center gap-3 py-1" aria-label={`${pinValue.length} / 4`}>
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pinValue.length;
                return (
                  <span
                    key={idx}
                    data-tone={pinError ? 'FAIL' : 'COND'}
                    className={cn(
                      'grid size-11 place-items-center rounded-2xl border transition-colors',
                      filled
                        ? 'border-tone-border bg-tone text-tone-ink'
                        : pinError
                          ? 'border-fail-border bg-fail/40'
                          : 'border-line bg-inset',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'size-3 rounded-full transition-transform',
                        filled ? 'scale-100 bg-ink' : 'scale-0 bg-muted',
                      )}
                    />
                  </span>
                );
              })}
            </div>

            {pinError && (
              <p className="text-center text-xs font-extrabold text-fail-accent" role="alert">
                {pinError}
              </p>
            )}

            <NumericKeypad
              value={pinValue}
              onChange={handlePinChange}
              onSubmit={() => {
                if (!committingRef.current) handlePinComplete(pinValue);
              }}
              preserveLeadingZeros
              maxLength={4}
              hideSubmit
              tone="COND"
            />
          </div>
        )}

        {stage === 'EMERGENCY' && (
          <div className="space-y-4">
            {!hasRecovery && (
              <p className="text-xs font-bold text-fail-accent">{gm.emergencyNoRecoveryHint}</p>
            )}
            <p className="text-xs font-medium leading-relaxed text-muted">{gm.emergencyBody}</p>

            {/* Step 1: Export PIN-free JSON backup */}
            <div className="kh-card space-y-2.5 p-3">
              <div className="text-sm font-extrabold text-ink">{gm.emergencyStep1Title}</div>
              <p className="text-xs font-medium text-muted">{gm.emergencyStep1Hint}</p>
              <button
                type="button"
                disabled={exporting}
                className="kh-btn pressable w-full"
                data-variant="tone"
                data-tone="FX"
                onClick={() => void handleExportBackup()}
              >
                <Download size={16} />
                {gm.emergencyExportBtn}
              </button>
              {exportSuccess && (
                <div
                  data-tone="OK"
                  className="flex items-start gap-2 rounded-xl border border-tone-border bg-tone px-2.5 py-2 text-xs font-bold"
                >
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0" data-tone-ink aria-hidden="true" />
                  <span data-tone-ink>{exportSuccess}</span>
                </div>
              )}
              {exportError && (
                <p className="text-xs font-extrabold text-fail-accent" role="alert">
                  {exportError}
                </p>
              )}
            </div>

            {/* Step 2: Guarded full reset */}
            <div className="kh-card space-y-2.5 border-fail-border p-3">
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-fail-accent">
                <AlertTriangle size={15} aria-hidden="true" />
                <span>{gm.emergencyStep2Title}</span>
              </div>
              <p className="text-xs font-medium text-muted">{gm.emergencyStep2Hint}</p>
              {!exportSuccess && (
                <p className="text-xs font-semibold text-muted">{gm.emergencyBackupReminder}</p>
              )}

              <Field label={fmt(gm.emergencyConfirmLabel, { word: confirmWord })}>
                <input
                  type="text"
                  className="kh-input"
                  value={confirmText}
                  autoComplete="off"
                  placeholder={confirmWord}
                  onChange={(e) => setConfirmText(e.target.value)}
                />
              </Field>

              <button
                type="button"
                disabled={!canConfirmReset}
                className="kh-btn pressable w-full"
                data-variant="danger"
                onClick={() => void handleEmergencyReset()}
              >
                <Trash2 size={16} />
                {gm.emergencyResetBtn}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                className="text-xs font-bold text-muted underline-offset-2 hover:text-ink hover:underline"
                onClick={hasRecovery ? () => setStage('ANSWER') : handleClose}
              >
                {gm.emergencyBackBtn}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {pendingBackup && (
        <SaveOrShareModal
          filename={pendingBackup.name}
          bytes={new Blob([pendingBackup.content]).size}
          onSave={() => {
            const { content, name } = pendingBackup;
            setPendingBackup(null);
            void runEmergencySave(() => saveLocalFile(content, name), name);
          }}
          onShare={() => {
            const { content, name } = pendingBackup;
            setPendingBackup(null);
            void runEmergencySave(() => shareLocalFile(content, name, 'Kohei'), name);
          }}
          onClose={() => setPendingBackup(null)}
        />
      )}
    </>
  );
}
