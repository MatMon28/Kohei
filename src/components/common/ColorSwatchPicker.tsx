import { Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { PrepTone } from '../../types';

export function ColorSwatchPicker({
  tones,
  value,
  onChange,
  ariaLabel,
}: {
  tones: PrepTone[];
  value: PrepTone;
  onChange: (tone: PrepTone) => void;
  ariaLabel?: string;
}) {
  const { t } = useApp();

  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={ariaLabel}>
      {tones.map((tn) => {
        const selected = value === tn;
        const label = t.colors[tn] ?? tn;
        return (
          <button
            key={tn}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label}
            title={label}
            data-tone={tn}
            data-tone-ink
            onClick={() => onChange(tn)}
            className={`pressable relative grid h-9 w-9 place-items-center rounded-full border-2 transition-transform ${
              selected
                ? 'scale-105 border-tone-border bg-tone text-tone-ink ring-2 ring-tone-accent ring-offset-1 ring-offset-card'
                : 'border-tone-border/70 bg-tone text-tone-ink opacity-90 hover:opacity-100'
            }`}
          >
            {selected ? (
              <Check size={16} strokeWidth={3} />
            ) : (
              <span className="size-3.5 rounded-full bg-tone-accent" aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}
