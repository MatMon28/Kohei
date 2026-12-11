import { Check } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { Modal } from './Modal';
import { NumericKeypad } from './NumericKeypad';

/**
 * Shared two-step `Hours -> Minutes -> Done` numeric keypad modal used by both
 * 24-hour clock pickers (`TimeKeypadModal`) and duration pickers (`DurationKeypadModal`).
 */
function TwoStepHourMinuteModal({
  title,
  initialHours,
  initialMinutes,
  initialStep = 'h',
  maxHours,
  hourDigits,
  hourLabel,
  padHours,
  tone = 'FX',
  onComplete,
  onClose,
}: {
  title: string;
  initialHours: number;
  initialMinutes: number;
  initialStep?: 'h' | 'min';
  maxHours: number;
  hourDigits: 1 | 2;
  hourLabel: string;
  padHours: boolean;
  tone?: string;
  onComplete: (hours: number, minutes: number) => void;
  onClose: () => void;
}) {
  const { t } = useApp();
  const [step, setStep] = useState<'h' | 'min'>(initialStep);
  const [hoursText, setHoursText] = useState(() =>
    padHours ? String(initialHours).padStart(2, '0') : String(initialHours),
  );
  const [minsText, setMinsText] = useState(() => String(initialMinutes).padStart(2, '0'));
  const [replaceOnNextKey, setReplaceOnNextKey] = useState(true);

  const parsedHours = Math.min(maxHours, Math.max(0, Number.parseInt(hoursText || '0', 10) || 0));
  const parsedMins = Math.min(59, Math.max(0, Number.parseInt(minsText || '0', 10) || 0));

  const switchStep = (nextStep: 'h' | 'min') => {
    setStep(nextStep);
    setReplaceOnNextKey(true);
  };

  const handleDigitChange = (next: string) => {
    setReplaceOnNextKey(false);
    if (step === 'h') {
      const cleaned = next.replace(/\D/g, '').slice(0, hourDigits);
      if (cleaned === '') {
        setHoursText('');
        return;
      }
      const num = Number.parseInt(cleaned, 10);
      setHoursText(String(Math.min(maxHours, num)));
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
    onComplete(parsedHours, parsedMins);
    onClose();
  };

  const displayHours = hoursText === '' ? '0' : hoursText;
  const displayMins = minsText === '' ? (padHours ? '0' : '00') : minsText;

  return (
    <Modal
      title={title}
      tone={tone}
      fitContent
      onClose={onClose}
      headerAction={(
        <button
          type="button"
          className="kh-btn pressable"
          data-size="sm"
          data-variant="tone"
          data-tone={tone}
          onClick={() => {
            onComplete(parsedHours, parsedMins);
            onClose();
          }}
        >
          <Check size={14} strokeWidth={2.8} /> {t.common.done}
        </button>
      )}
    >
      <div className="space-y-3">
        <div role="tablist" aria-label={title} className="grid grid-cols-2 gap-2">
          <button
            type="button"
            role="tab"
            onClick={() => switchStep('h')}
            aria-selected={step === 'h'}
            className={cn(
              'pressable flex flex-col items-center justify-center rounded-2xl border px-3 py-2.5 transition-colors',
              step === 'h'
                ? 'border-tone-border bg-tone text-tone-ink'
                : 'border-line bg-inset text-muted hover:bg-hover',
            )}
          >
            <span className="text-[11px] font-extrabold uppercase tracking-[0.06em]">{hourLabel}</span>
            <span className="text-2xl font-extrabold tabular-nums" data-tone-ink={step === 'h' ? '' : undefined}>
              {padHours ? displayHours.padStart(2, '0') : displayHours}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            onClick={() => switchStep('min')}
            aria-selected={step === 'min'}
            className={cn(
              'pressable flex flex-col items-center justify-center rounded-2xl border px-3 py-2.5 transition-colors',
              step === 'min'
                ? 'border-tone-border bg-tone text-tone-ink'
                : 'border-line bg-inset text-muted hover:bg-hover',
            )}
          >
            <span className="text-[11px] font-extrabold uppercase tracking-[0.06em]">{t.common.min}</span>
            <span className="text-2xl font-extrabold tabular-nums" data-tone-ink={step === 'min' ? '' : undefined}>
              {displayMins.padStart(2, '0')}
            </span>
          </button>
        </div>

        <NumericKeypad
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
  const [rawH, rawM] = value.split(':');
  const initH = Math.min(23, Math.max(0, Number.parseInt(rawH ?? '0', 10) || 0));
  const initM = Math.min(59, Math.max(0, Number.parseInt(rawM ?? '0', 10) || 0));

  return (
    <TwoStepHourMinuteModal
      title={title}
      initialHours={initH}
      initialMinutes={initM}
      maxHours={23}
      hourDigits={2}
      hourLabel="HH"
      padHours
      tone={tone}
      onComplete={(h, m) => onSave(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)}
      onClose={onClose}
    />
  );
}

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
  const safeInitial = Math.min(max, Math.max(min, Math.round(initialMinutes)));
  const maxHours = Math.max(0, Math.floor(max / 60));
  const hourDigits: 1 | 2 = maxHours >= 10 ? 2 : 1;
  return (
    <TwoStepHourMinuteModal
      title={title}
      initialHours={Math.floor(safeInitial / 60)}
      initialMinutes={safeInitial % 60}
      initialStep={maxHours === 0 ? 'min' : 'h'}
      maxHours={maxHours}
      hourDigits={hourDigits}
      hourLabel="h"
      padHours={false}
      tone={tone}
      onComplete={(h, m) => onSave(Math.min(max, Math.max(min, h * 60 + m)))}
      onClose={onClose}
    />
  );
}
