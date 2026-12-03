import { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { cn } from '../../../utils/cn';
import { Modal } from '../../common/Modal';
import { FocusNumericKeypad } from '../../focus/FocusNumericKeypad';

/**
 * Guided `Hours -> Minutes -> Done` numeric keypad modal for editing schedule durations.
 */
export function DurationKeypadModal({
  title,
  initialMinutes,
  min,
  max,
  tone = 'FX',
  onSave,
  onClose,
}: {
  title: string;
  initialMinutes: number;
  min: number;
  max: number;
  tone?: string;
  onSave: (minutes: number) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const safeInitial = Math.min(max, Math.max(min, Math.round(initialMinutes)));
  const [step, setStep] = useState<'h' | 'min'>('h');
  const [hoursText, setHoursText] = useState(() => String(Math.floor(safeInitial / 60)));
  const [minsText, setMinsText] = useState(() => String(safeInitial % 60).padStart(2, '0'));
  const [replaceOnNextKey, setReplaceOnNextKey] = useState(true);

  const parsedHours = Math.min(8, Math.max(0, Number.parseInt(hoursText || '0', 10) || 0));
  const parsedMins = Math.min(59, Math.max(0, Number.parseInt(minsText || '0', 10) || 0));

  const switchStep = (nextStep: 'h' | 'min') => {
    setStep(nextStep);
    setReplaceOnNextKey(true);
  };

  const handleDigitChange = (next: string) => {
    setReplaceOnNextKey(false);
    if (step === 'h') {
      const cleaned = next.replace(/\D/g, '').slice(0, 1);
      setHoursText(cleaned);
    } else {
      const cleaned = next.replace(/\D/g, '').slice(0, 2);
      if (cleaned === '') {
        setMinsText('');
        return;
      }
      const num = Number.parseInt(cleaned, 10);
      setMinsText(String(Math.min(59, num)));
    }
  };

  const handleSubmit = () => {
    if (step === 'h') {
      switchStep('min');
      return;
    }
    const total = Math.min(max, Math.max(min, parsedHours * 60 + parsedMins));
    onSave(total);
    onClose();
  };

  return (
    <Modal title={title} tone={tone} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => switchStep('h')}
            aria-pressed={step === 'h'}
            className={cn(
              'pressable flex flex-col items-center justify-center rounded-2xl border px-3 py-2.5 transition-colors',
              step === 'h'
                ? 'border-tone-border bg-tone text-tone-ink'
                : 'border-line bg-inset text-muted hover:bg-hover',
            )}
          >
            <span className="text-[11px] font-extrabold uppercase tracking-[0.06em]">h</span>
            <span className="text-2xl font-extrabold tabular-nums" data-tone-ink={step === 'h' ? '' : undefined}>
              {hoursText === '' ? '0' : hoursText}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchStep('min')}
            aria-pressed={step === 'min'}
            className={cn(
              'pressable flex flex-col items-center justify-center rounded-2xl border px-3 py-2.5 transition-colors',
              step === 'min'
                ? 'border-tone-border bg-tone text-tone-ink'
                : 'border-line bg-inset text-muted hover:bg-hover',
            )}
          >
            <span className="text-[11px] font-extrabold uppercase tracking-[0.06em]">{t.common.min}</span>
            <span className="text-2xl font-extrabold tabular-nums" data-tone-ink={step === 'min' ? '' : undefined}>
              {minsText === '' ? '00' : minsText.padStart(2, '0')}
            </span>
          </button>
        </div>

        <FocusNumericKeypad
          value={step === 'h' ? hoursText : minsText}
          onChange={handleDigitChange}
          onSubmit={handleSubmit}
          submitLabel={step === 'h' ? t.common.next : t.common.done}
          tone={tone}
          replaceOnNextKey={replaceOnNextKey}
        />
      </div>
    </Modal>
  );
}
