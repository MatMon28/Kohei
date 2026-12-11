import { Check } from 'lucide-react';
import type { ReactElement } from 'react';
import { cn } from '../../utils/cn';

export function TaskCheckBox({ checked }: { checked: boolean }): ReactElement {
  return (
    <span
      data-tone={checked ? 'OK' : undefined}
      className={cn(
        'grid size-6 flex-none place-items-center rounded-lg border-2 transition-colors',
        checked
          ? 'border-tone-border bg-tone text-tone-ink'
          : 'border-line bg-card',
      )}
    >
      {checked && <Check size={14} strokeWidth={3.5} />}
    </span>
  );
}
