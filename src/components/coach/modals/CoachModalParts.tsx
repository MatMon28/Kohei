import { ChevronDown } from 'lucide-react';
import { useState, type ReactElement, type ReactNode } from 'react';
import { cn } from '../../../utils/cn';
import { Collapse } from '../../common/Collapse';

export function AdvancedDisclosure({
  label,
  defaultOpen = false,
  children,
}: {
  label: string;
  defaultOpen?: boolean;
  children: ReactNode;
}): ReactElement {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-2xl border border-line bg-inset/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-extrabold uppercase tracking-[0.06em] text-muted"
      >
        <span>{label}</span>
        <ChevronDown
          size={15}
          className={cn('opacity-55 transition-transform duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      <Collapse open={open}>
        <div className="space-y-3 border-t border-line p-3">{children}</div>
      </Collapse>
    </div>
  );
}
