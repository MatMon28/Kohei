import { Clock, KeyRound, Lock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import type { CoachGroupModeSettings } from '../../../types';
import { cn } from '../../../utils/cn';
import {
  clearPinLockout,
  formatCooldownDuration,
  getRemainingCooldownMs,
  readPinLockout,
  recordFailedPinAttempt,
  verifyCoachPin,
} from '../../../utils/coachPin';
import { haptic } from '../../../utils/haptics';
import { fmt } from '../../../utils/search';
import { Modal } from '../../common/Modal';
import { NumericKeypad } from '../../common/NumericKeypad';
import { RecoveryQuestionForm } from './GroupPinRecoveryModal';

export interface GroupPinCreateResult {
  pin: string;
  recoveryQuestion: string;
  recoveryAnswer: string;
}

export interface GroupPinModalProps {
  mode: 'verify' | 'create';
  title?: string;
  prompt?: string;
  /** Stored Group Mode settings containing `pinHash` (or legacy `pin`). */
  settings?: Partial<CoachGroupModeSettings>;
  /** Legacy fallback for callers/tests passing a raw expected 4-digit PIN. */
  expectedPin?: string;
  /** When true in `create` mode, adds a Recovery Question step after confirming the 4-digit PIN. */
  requireRecovery?: boolean;
  initialRecoveryQuestion?: string;
  onVerified?: () => void;
  onCreated?: (pin: string) => void;
  onCreatedWithRecovery?: (result: GroupPinCreateResult) => void;
  /** When provided in `verify` mode, renders a "Forgot PIN?" action below the keypad. */
  onForgotPin?: () => void;
  onClose: () => void;
}

const PIN_COMMIT_DELAY_MS = 150;

/**
 * Reusable 4-digit Coach PIN modal built on Kohei's tactile on-screen `NumericKeypad`
 * (supports leading zeros like `0420`, never opens the OS keyboard), with persistent
 * retry cooldowns, optional recovery question setup, and a Forgot PIN trigger.
 */
export function GroupPinModal({
  mode,
  title,
  prompt,
  settings,
  expectedPin,
  requireRecovery = false,
  initialRecoveryQuestion = '',
  onVerified,
  onCreated,
  onCreatedWithRecovery,
  onForgotPin,
  onClose,
}: GroupPinModalProps) {
  const { t } = useAppState();
  const gm = t.coach.groupMode;
  const [step, setStep] = useState<'FIRST' | 'CONFIRM' | 'RECOVERY'>('FIRST');
  const [firstPin, setFirstPin] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | undefined>(() =>
    mode === 'verify' ? readPinLockout().pinLockedUntil : undefined,
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const commitTimerRef = useRef<number | null>(null);
  const committingRef = useRef(false);

  const clearCommitTimer = () => {
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    committingRef.current = false;
  };

  useEffect(() => clearCommitTimer, []);

  const effectiveSettings = useMemo<Partial<CoachGroupModeSettings>>(
    () => settings ?? (expectedPin ? { pin: expectedPin } : {}),
    [settings, expectedPin],
  );

  const cooldownMs = mode === 'verify' ? getRemainingCooldownMs(lockedUntil, nowMs) : 0;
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

  const resolvedTitle =
    step === 'RECOVERY'
      ? gm.recoverySetupTitle
      : title ??
        (mode === 'verify'
          ? gm.pinEnterTitle
          : step === 'CONFIRM'
            ? gm.pinConfirmTitle
            : gm.pinCreateTitle);

  const handleComplete = (code: string) => {
    if (code.length !== 4) return;
    if (mode === 'verify') {
      const tNow = Date.now();
      setNowMs(tNow);
      const currentLock = readPinLockout(tNow).pinLockedUntil;
      if (getRemainingCooldownMs(currentLock, tNow) > 0) {
        setLockedUntil(currentLock);
        setValue('');
        return;
      }

      if (verifyCoachPin(code, effectiveSettings)) {
        haptic('success');
        clearPinLockout();
        setLockedUntil(undefined);
        onVerified?.();
      } else {
        haptic('light');
        const result = recordFailedPinAttempt(tNow);
        setLockedUntil(result.state.pinLockedUntil);
        setValue('');
        if (result.cooldownMs > 0) {
          setError(null);
        } else if (result.attemptsUntilCooldown <= 2) {
          setError(fmt(gm.pinWrongAttemptsLeft, { n: result.attemptsUntilCooldown }));
        } else {
          setError(gm.pinWrongError);
        }
      }
      return;
    }

    if (step === 'FIRST') {
      haptic('light');
      setFirstPin(code);
      setValue('');
      setError(null);
      setStep('CONFIRM');
      return;
    }

    if (code === firstPin) {
      haptic('success');
      if (requireRecovery) {
        setError(null);
        setValue('');
        setStep('RECOVERY');
      } else {
        onCreated?.(code);
      }
    } else {
      haptic('light');
      setError(gm.pinMismatchError);
      setFirstPin('');
      setValue('');
      setStep('FIRST');
    }
  };

  const handleCompleteRef = useRef(handleComplete);
  useEffect(() => {
    handleCompleteRef.current = handleComplete;
  });

  const handleClose = () => {
    clearCommitTimer();
    onClose();
  };

  const handleChange = (next: string) => {
    if (isCoolingDown || committingRef.current) return;
    const clean = next.replace(/\D/g, '').slice(0, 4);
    setError(null);
    setValue(clean);
    if (clean.length === 4) {
      committingRef.current = true;
      commitTimerRef.current = window.setTimeout(() => {
        commitTimerRef.current = null;
        committingRef.current = false;
        handleCompleteRef.current(clean);
      }, PIN_COMMIT_DELAY_MS);
    }
  };

  return (
    <Modal
      title={resolvedTitle}
      onClose={handleClose}
      fitContent
      tone="COND"
      headerAction={
        <span className="kh-tile-icon" data-tone="COND" data-tone-ink aria-hidden="true">
          {step === 'RECOVERY' ? <KeyRound size={18} /> : <Lock size={18} />}
        </span>
      }
    >
      {step === 'RECOVERY' ? (
        <RecoveryQuestionForm
          initialQuestion={initialRecoveryQuestion}
          submitLabel={gm.recoverySaveBtn}
          onSubmit={({ question, answer }) => {
            onCreatedWithRecovery?.({
              pin: firstPin,
              recoveryQuestion: question,
              recoveryAnswer: answer,
            });
            if (!onCreatedWithRecovery) {
              onCreated?.(firstPin);
            }
          }}
        />
      ) : (
        <div className="mx-auto max-w-[18rem] space-y-4">
          {prompt && (
            <p className="text-center text-xs font-semibold leading-relaxed text-muted">{prompt}</p>
          )}

          <div className="flex items-center justify-center gap-3 py-1" aria-label={`${value.length} / 4`}>
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < value.length;
              const isErr = Boolean(error || isCoolingDown);
              return (
                <span
                  key={idx}
                  data-tone={isErr ? 'FAIL' : 'COND'}
                  className={cn(
                    'grid size-11 place-items-center rounded-2xl border transition-colors',
                    filled
                      ? 'border-tone-border bg-tone text-tone-ink'
                      : isErr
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

          {isCoolingDown && (
            <div
              role="alert"
              data-tone="FAIL"
              className="flex items-center justify-center gap-2 rounded-2xl border border-fail-border bg-fail/40 px-3 py-2 text-center text-xs font-extrabold text-fail-accent tabular-nums"
            >
              <Clock size={15} className="shrink-0" aria-hidden="true" />
              <span>{fmt(gm.pinCooldownNotice, { time: formatCooldownDuration(cooldownMs) })}</span>
            </div>
          )}

          {!isCoolingDown && error && (
            <p className="text-center text-xs font-extrabold text-fail-accent" role="alert">
              {error}
            </p>
          )}

          <div className={cn(isCoolingDown && 'pointer-events-none opacity-45')} aria-disabled={isCoolingDown || undefined}>
            <NumericKeypad
              value={value}
              onChange={handleChange}
              onSubmit={() => {
                if (!committingRef.current) handleComplete(value);
              }}
              preserveLeadingZeros
              maxLength={4}
              hideSubmit
              tone="COND"
            />
          </div>

          {mode === 'verify' && onForgotPin && (
            <div className="text-center">
              <button
                type="button"
                className="text-xs font-bold text-muted underline-offset-2 hover:text-ink hover:underline"
                onClick={() => {
                  clearCommitTimer();
                  onForgotPin();
                }}
              >
                {gm.pinForgotBtn}
              </button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
