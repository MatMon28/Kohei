import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { cn } from '../../../utils/cn';
import { haptic } from '../../../utils/haptics';
import { Modal } from '../../common/Modal';
import { NumericKeypad } from '../../common/NumericKeypad';

export interface GroupPinModalProps {
  mode: 'verify' | 'create';
  title?: string;
  prompt?: string;
  expectedPin?: string;
  onVerified?: () => void;
  onCreated?: (pin: string) => void;
  onClose: () => void;
}

/**
 * Reusable 4-digit Coach PIN modal built on Kohei's tactile on-screen `NumericKeypad`
 * (supports leading zeros like `0420`, never opens the OS keyboard).
 */
export function GroupPinModal({
  mode,
  title,
  prompt,
  expectedPin,
  onVerified,
  onCreated,
  onClose,
}: GroupPinModalProps) {
  const { t } = useAppState();
  const gm = t.coach.groupMode;
  const [step, setStep] = useState<'FIRST' | 'CONFIRM'>('FIRST');
  const [firstPin, setFirstPin] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const resolvedTitle =
    title ??
    (mode === 'verify'
      ? gm.pinEnterTitle
      : step === 'CONFIRM'
        ? gm.pinConfirmTitle
        : gm.pinCreateTitle);

  const handleComplete = (code: string) => {
    if (code.length !== 4) return;
    if (mode === 'verify') {
      if (code === expectedPin) {
        haptic('success');
        onVerified?.();
      } else {
        haptic('light');
        setError(gm.pinWrongError);
        setValue('');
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
      onCreated?.(code);
    } else {
      haptic('light');
      setError(gm.pinMismatchError);
      setFirstPin('');
      setValue('');
      setStep('FIRST');
    }
  };

  const handleChange = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, 4);
    setError(null);
    setValue(clean);
    if (clean.length === 4) {
      handleComplete(clean);
    }
  };

  return (
    <Modal
      title={resolvedTitle}
      onClose={onClose}
      fitContent
      tone="COND"
      headerAction={
        <span className="kh-tile-icon" data-tone="COND" data-tone-ink aria-hidden="true">
          <Lock size={18} />
        </span>
      }
    >
      <div className="mx-auto max-w-[18rem] space-y-4">
        {prompt && (
          <p className="text-center text-xs font-semibold leading-relaxed text-muted">{prompt}</p>
        )}

        <div className="flex items-center justify-center gap-3 py-1" aria-label={`${value.length} / 4`}>
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < value.length;
            return (
              <span
                key={idx}
                data-tone={error ? 'FAIL' : 'COND'}
                className={cn(
                  'grid size-11 place-items-center rounded-2xl border transition-colors',
                  filled
                    ? 'border-tone-border bg-tone text-tone-ink'
                    : error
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

        {error && (
          <p className="text-center text-xs font-extrabold text-fail-accent" role="alert">
            {error}
          </p>
        )}

        <NumericKeypad
          value={value}
          onChange={handleChange}
          onSubmit={() => handleComplete(value)}
          preserveLeadingZeros
          maxLength={4}
          hideSubmit
          tone="COND"
        />
      </div>
    </Modal>
  );
}
