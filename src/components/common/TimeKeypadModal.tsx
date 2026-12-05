import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { FocusNumericKeypad } from '../focus/FocusNumericKeypad';
import { Modal } from './Modal';

/**
 * Guided 24-hour `Hours (00–23) -> Minutes (00–59) -> Done` numeric keypad modal.
 */
export function TimeKeypadModal({
  title,
  value,
  tone = 'FX',
  onSave,
  onClose,
}: {
  title: string;
  value: string;
  tone?: string;
  onSave: (hhmm: string) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const [rawH, rawM] = value.split(':');
  const initH = Math.min(23, Math.max(0, Number.parseInt(rawH ?? '0', 10) || 0));
  const initM = Math.min(59, Math.max(0, Number.parseInt(rawM ?? '0', 10) || 0));

  const [step, setStep] = useState<'h' | 'min'>('h');
  const [hoursText, setHoursText] = useState(() => String(initH).padStart(2, '0'));
  const [minsText, setMinsText] = useState(() => String(initM).padStart(2, '0'));
  const [replaceOnNextKey, setReplaceOnNextKey] = useState(true);

  const parsedHours = Math.min(23, Math.max(0, Number.parseInt(hoursText || '0', 10) || 0));
  const parsedMins = Math.min(59, Math.max(0, Number.parseInt(minsText || '0', 10) || 0));

  const switchStep = (nextStep: 'h' | 'min') => {
    setStep(nextStep);
    setReplaceOnNextKey(true);
  };

  const handleDigitChange = (next: string) => {
    setReplaceOnNextKey(false);
    const cleaned = next.replace(/\D/g, '').slice(0, 2);
    if (cleaned === '') {
      if (step === 'h') setHoursText('');
      else setMinsText('');
      return;
    }
    const num = Number.parseInt(cleaned, 10);
    if (step === 'h') {
      setHoursText(String(Math.min(23, num)));
    } else {
      setMinsText(String(Math.min(59, num)));
    }
  };

  const handleSubmit = () => {
    if (step === 'h') {
      switchStep('min');
      return;
    }
    const formatted = `${String(parsedHours).padStart(2, '0')}:${String(parsedMins).padStart(2, '0')}`;
    onSave(formatted);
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
            <span className="text-[11px] font-extrabold uppercase tracking-[0.06em]">HH</span>
            <span className="text-2xl font-extrabold tabular-nums" data-tone-ink={step === 'h' ? '' : undefined}>
              {(hoursText === '' ? '0' : hoursText).padStart(2, '0')}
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
              {(minsText === '' ? '0' : minsText).padStart(2, '0')}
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
