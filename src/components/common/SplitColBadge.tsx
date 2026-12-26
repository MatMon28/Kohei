import type { ReactElement } from 'react';
import { cn } from '../../utils/cn';

/** Neutral split-pill badge (`tag` left + optional `value` right), matching Silver / Gold column badges. */
export function SplitColBadge({
  tag,
  value,
  highlighted = false,
  ariaLabel,
}: {
  tag: string;
  value?: string;
  highlighted?: boolean;
  ariaLabel?: string;
}): ReactElement {
  return (
    <span
      aria-label={ariaLabel}
      className={cn(
        'inline-flex flex-none items-stretch overflow-hidden rounded-lg border-[1.5px] text-xs leading-none tabular-nums',
        highlighted ? 'border-ink' : 'border-line',
      )}
    >
      <span
        className={cn(
          'grid min-h-6 min-w-6 place-items-center px-1.5 font-extrabold',
          highlighted ? 'bg-ink text-on-ink' : 'bg-inset text-muted',
        )}
      >
        {tag}
      </span>
      {value && (
        <span
          className={cn(
            'grid min-h-6 place-items-center px-2',
            highlighted ? 'bg-inset font-extrabold text-ink' : 'bg-card font-bold text-muted',
          )}
        >
          {value}
        </span>
      )}
    </span>
  );
}
